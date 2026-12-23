#!/usr/bin/env bash
# Checks the color conversion and the edges of HEIF tiles on the JVM. Needs kotlinc and java, not a device.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
main=src/main/java/cc/evuo/granea/encoder
"${KOTLINC:-kotlinc}" -include-runtime -d "$out/check.jar" "$main"/{Pixels,YuvTile}.kt src/test/java
java -cp "$out/check.jar" cc.evuo.granea.encoder.YuvCheckKt
