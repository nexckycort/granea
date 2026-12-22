#!/usr/bin/env bash
# Run from a developer machine with a JDK, CMake, Ninja, Kotlin and a local Bayer CR2.
set -euo pipefail
input=$(realpath "${1:?Provide a local Canon Bayer CR2 path}")
cd "$(dirname "$0")"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
cmake -S . -B "$out/native" -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build "$out/native" -j2
main=src/main/java/cc/evuo/granea/raw
"${KOTLINC:-kotlinc}" -include-runtime -d "$out/check.jar" \
  "$main"/{Tiff,WhiteBalance,DngColor,GainMap,CanonDecoder,SensorImage,DngImage,DngDeveloper,DngPreview}.kt src/test/java
java -Xmx48m -Djava.library.path="$out/native" -cp "$out/check.jar" cc.evuo.granea.raw.CanonCheckKt "$input"
