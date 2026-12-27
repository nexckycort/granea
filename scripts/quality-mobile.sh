#!/usr/bin/env bash
set -euo pipefail

bun test tests --shard=1/2 &
first=$!
bun test tests --shard=2/2 &
second=$!

# Always collect both results, even when the first shard fails.
status=0
wait "$first" || status=$?
wait "$second" || status=$?
echo "Mobile tests took ${SECONDS}s across both shards"
exit "$status"
