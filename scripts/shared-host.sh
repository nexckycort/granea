#!/usr/bin/env bash
# Opt-in Linux queue shared by this user's Granea worktrees.
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  check) command=(pnpm run check) ;;
  arm64-v8a|armeabi-v7a|x86_64|x86)
    cd apps/mobile/android
    command=(./gradlew :app:assembleRelease --no-daemon --max-workers=2
      -Dorg.gradle.parallel=false -Dgranea.cmakeJobs=2 "-PreactNativeArchitectures=$1")
    ;;
  *) echo "Usage: $0 check|arm64-v8a|armeabi-v7a|x86_64|x86" >&2; exit 2 ;;
esac
queue="${XDG_CACHE_HOME:-$HOME/.cache}/granea"
mkdir -p "$queue"
echo "Waiting for the Granea build lock in $queue" >&2
exec flock --close "$queue/build.lock" "${command[@]}"
