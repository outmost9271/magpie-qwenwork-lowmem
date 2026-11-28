// Offline benchmark for the QwenWork plugin request path on Linux with Bun.
// Usage: bun bench.mjs /absolute/path/to/packages/qoder/index.mjs single|parallel|repeat
import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const [entry, mode] = process.argv.slice(2)
const cases = {
  single: { bytes: 12_269_619, requests: 1, concurrency: 1, limit: 384 },
  parallel: { bytes: 4 * 1024 * 1024, requests: 4, concurrency: 4, limit: 512 },
  repeat: { bytes: 2 * 1024 * 1024, requests: 16, concurrency: 1, limit: 512 },
}
assert.ok(entry?.startsWith("/") && Object.hasOwn(cases, mode), "expected an absolute module path and a known case")
const { bytes, requests, concurrency, limit } = cases[mode]
const { QwenWorkAuthPlugin } = await import(pathToFileURL(entry).href)

const peakMiB = () => Number(/^VmHWM:\s+(\d+)/m.exec(readFileSync("/proc/self/status", "utf8"))[1]) / 1024
const chunk = { model: "flash", choices: [{ delta: { content: "LAB_OK" }, finish_reason: "stop" }], usage: { prompt_tokens: 1, completion_tokens: 1 } }
const sse = `data: ${JSON.stringify({ body: JSON.stringify(chunk) })}\n\ndata: ${JSON.stringify({ body: "[DONE]" })}\n\n`
let reached = 0
let inFlight = 0
let maxInFlight = 0
let wireMin = Infinity
let wireMax = 0
const pending = []

globalThis.fetch = async (input, init) => {
  const url = new URL(String(input))
  assert.equal(url.hostname, "gateway.qwenwork.cn")
  if (url.pathname.endsWith("/model/list")) {
    return Response.json({ qwork: [{ key: "flash", display_name: "Lab", is_vl: false, is_reasoning: false, max_input_tokens: 8_000_000 }] })
  }
  assert.ok(url.pathname.includes("/agent_chat_generation"), `unexpected mocked path ${url.pathname}`)
  assert.equal(typeof init.body, "string")
  assert.ok(init.body.length >= bytes * 4 / 3, "large message must actually reach the codec and upstream")
  assert.equal(init.body.length % 4, 0)
  wireMin = Math.min(wireMin, init.body.length)
  wireMax = Math.max(wireMax, init.body.length)
  reached++
  inFlight++
  maxInFlight = Math.max(maxInFlight, inFlight)
  // Keep every request in the batch pending together, even if encoding is slow.
  await new Promise((resolve) => {
    pending.push(resolve)
    if (pending.length === concurrency) setTimeout(() => pending.splice(0).forEach((ready) => ready()), 100)
  })
  assert.ok(init.body.length >= bytes)
  inFlight--
  return new Response(sse, { headers: { "Content-Type": "text/event-stream" } })
}
const plugin = await QwenWorkAuthPlugin({ client: { auth: { set: async () => {} }, app: { log: async () => {} } } })
const auth = { type: "oauth", uid: "lab", email: "a@example.invalid", name: "Lab", machineId: "lab", access: "fixture", refresh: "fixture", expires: Date.now() + 3_600_000, deviceChat: true, deviceToken: "fixture", deviceRefresh: "fixture" }
const loader = await plugin.auth.loader(async () => auth)
const baseline = peakMiB()
const start = performance.now()
async function request(i) {
  const res = await loader.fetch("https://gateway.qwenwork.cn/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "flash", stream: i % 2 === 0, messages: [{ role: "user", content: `实验${i}:` + "x".repeat(bytes) }], max_tokens: 5 }),
  })
  assert.equal(res.status, 200)
  assert.match(await res.text(), /LAB_OK/)
}
for (let i = 0; i < requests; i += concurrency) {
  await Promise.all(Array.from({ length: concurrency }, (_, j) => request(i + j)))
}
assert.equal(reached, requests)
assert.equal(maxInFlight, concurrency)
const peak = peakMiB()
console.log(JSON.stringify({ mode, bytes, requests, maxInFlight, wireMin, wireMax, baselineMiB: +baseline.toFixed(1), peakMiB: +peak.toFixed(1), elapsedMs: Math.round(performance.now() - start) }))
if (process.env.ENFORCE_RSS === "1") assert.ok(peak <= limit, `${mode} peak ${peak.toFixed(1)} MiB exceeds ${limit} MiB`)
