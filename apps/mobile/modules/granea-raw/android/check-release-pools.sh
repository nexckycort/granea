#!/usr/bin/env bash
# Generate the actual Android Ninja graph with the pools supplied by with-cmake-job-pools.cjs.
set -euo pipefail
cd "$(dirname "$0")"
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
for abi in arm64-v8a armeabi-v7a; do
  cmake -S . -B "$out/$abi" -G Ninja \
    -DCMAKE_TOOLCHAIN_FILE="${ANDROID_NDK_HOME:?Set ANDROID_NDK_HOME}/build/cmake/android.toolchain.cmake" \
    -DANDROID_ABI="$abi" -DANDROID_PLATFORM=android-28 -DCMAKE_BUILD_TYPE=RelWithDebInfo \
    '-DCMAKE_JOB_POOLS=compile=2;link=1' -DCMAKE_JOB_POOL_COMPILE=compile -DCMAKE_JOB_POOL_LINK=link
  # CMake can generate an invalid graph successfully. Ninja rejects it before compilation.
  ninja -C "$out/$abi" -n granea_cr2 > /dev/null
  grep -q 'pool = link$' "$out/$abi/build.ninja"
  grep -q 'pool = compile$' "$out/$abi/build.ninja"
  echo "$abi: release compile and link pools verified"
done
