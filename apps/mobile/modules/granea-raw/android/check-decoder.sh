#!/usr/bin/env bash
# Checks the DNG decoder on the JVM with synthetic files. Needs kotlinc and java, not a device.
# The heap limit proves that development does not load whole photos.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
main=src/main/java/cc/evuo/granea/raw
"${KOTLINC:-kotlinc}" -include-runtime -d "$out/check.jar" \
  "$main"/{Tiff,WhiteBalance,DngColor,GainMap,CanonDecoder,SensorImage,DngImage,DngDeveloper,DngPreview}.kt src/test/java
java -Xmx48m -cp "$out/check.jar" cc.evuo.granea.raw.DngCheckKt
