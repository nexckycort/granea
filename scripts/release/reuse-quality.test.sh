#!/usr/bin/env bash
set -euo pipefail

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
export GITHUB_OUTPUT="$dir/output" GITHUB_SHA=abc GITHUB_REPOSITORY=owner/repo

# Keep the real response parser and simulate the API without network or delays.
gh() { cat "$dir/response"; }
sleep() { cp "$dir/next" "$dir/response"; }
export -f gh sleep
export dir

run_case() {
  local expected=$1 response=$2
  echo "$response" > "$dir/response"
  echo "${3:-$response}" > "$dir/next"
  : > "$GITHUB_OUTPUT"
  bash "$(dirname "$0")/reuse-quality.sh" 2>"$dir/errors" || true
  [[ $(cat "$GITHUB_OUTPUT") == "$expected" ]] || { echo "Unexpected result for $response"; exit 1; }
}

ok='{"workflow_runs":[{"head_sha":"abc","head_repository":{"full_name":"owner/repo"},"head_branch":"main","event":"push","path":".github/workflows/quality.yml","status":"completed","conclusion":"success"}]}'
running=${ok/completed/in_progress}
run_case passed=true "$ok"
run_case passed=true "$running" "$ok"
run_case '' "$running"
run_case '' '{"workflow_runs":[]}'
run_case '' 'unavailable'
for change in completed abc owner main push quality.yml success; do
  run_case '' "${ok/$change/other}"
done
