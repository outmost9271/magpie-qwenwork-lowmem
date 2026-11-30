#!/bin/sh
set -eu
umask 022
cd -- "$(dirname -- "$0")"
root=$PWD
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT HUP INT TERM
upstream='https://registry.npmjs.org/@magpie-community/opencode-qoder-auth/-/opencode-qoder-auth-0.2.84.tgz'
integrity='wmR+fgHGUlf0AXqdstXh5GjnG+acFEiOXfcM45o8yyI31a8Pe3qyLc/ABCr135+HfqkWbtvKok/qhMCNVgjJpg=='
curl --proto '=https' --fail --silent --show-error --location --connect-timeout 10 --max-time 60 "$upstream" -o "$work/upstream.tgz"
actual=$(openssl dgst -sha512 -binary "$work/upstream.tgz" | openssl base64 -A)
[ "$actual" = "$integrity" ] || { echo 'Upstream package integrity mismatch' >&2; exit 1; }
mkdir "$work/package"
for file in index.mjs opencode2.mjs LICENSE-CLIProxyAPI; do
  tar -xOzf "$work/upstream.tgz" "package/$file" > "$work/package/$file"
done
patch --batch --fuzz=0 "$work/package/index.mjs" "$root/encoding.patch"
cp package.json opencode.mjs LICENSE README.md "$work/package/"
mkdir -p dist
archive=magpie-qwenwork-lowmem-0.2.84.tgz
(cd "$work" && tar --sort=name --format=ustar --owner=0 --group=0 --mtime='UTC 1970-01-01' -cf - package) | gzip -n > "$root/dist/$archive"
(cd dist && sha256sum "$archive" > "$archive.sha256")
printf '%s\n' "dist/$archive"
