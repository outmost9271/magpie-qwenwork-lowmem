# Magpie QwenWork low-memory provider

A standalone replacement for the `qwenwork` provider in Magpie. It leaves the upstream Qoder plugin installed and unchanged. Only the public `qwenwork` provider is exported; Qoder, Qoder CN, Qoder Teams and QwenWork Enterprise are not registered by this package.

The implementation is built from the public `@magpie-community/opencode-qoder-auth` 0.2.84 package, verified against a pinned SHA-512 digest, with a small encoder patch. The custom Base64 alphabet, padding and byte ordering are preserved. No account data, configuration, logs, or real request bodies are included. This is not an official upstream package.

## Build and verify

On Linux with GNU tar, `curl`, `openssl`, `patch` and `sha256sum`:

```sh
sh build.sh
(cd dist && sha256sum -c magpie-qwenwork-lowmem-0.2.84.tgz.sha256)
```

The release contains the same archive and checksum. `bench.mjs` exercises the QwenWork request path with generated inputs and a simulated upstream on Linux with Bun 1.4.5. Pass the built package's absolute `index.mjs` path and one of `single`, `parallel` or `repeat`; set `ENFORCE_RSS=1` to enforce the benchmark threshold.

## Install and roll back

1. Verify the release checksum and extract the archive to a persistent directory accessible to Magpie. For Docker, use a directory visible inside the container. The path given to Magpie must point to the extracted `package` directory, not to the archive or this source repository.
2. Register the package: `magpie plugin add /absolute/path/to/package`.
3. Select it for QwenWork: `magpie plugin use /absolute/path/to/package qwenwork`. The Plugins page also shows which plugin serves `qwenwork` and lets you switch.
4. Check the QwenWork account list, model catalog and a small authorized request. Do not replay production request bodies to test the patch.

To switch back, run `magpie plugin use @magpie-community/opencode-qoder-auth qwenwork`. To remove this alternative from routing without deleting any files, run `magpie plugin off /absolute/path/to/package`. Changing the preferred provider restarts the shared plugin host and can interrupt in-flight plugin calls.

The original plugin and this package use the same `qwenwork` provider ID. Gateway rules remain under Magpie. The published assets contain no credentials. Update this package separately from upstream and reassess it once the official encoder is fixed.

Upstream source: [magpie-community/plugins](https://github.com/magpie-community/plugins). The MIT and bundled third-party license notices are included in the release.
