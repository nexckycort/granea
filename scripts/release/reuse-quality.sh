#!/usr/bin/env bash
set -euo pipefail

# A dispatch often races the push. Only wait for an existing run, and
# leave the full workspace check enabled unless that exact push passed.
endpoint="repos/$GITHUB_REPOSITORY/actions/workflows/quality.yml/runs"
for attempt in {0..18}; do
  if ((attempt)); then sleep 10; fi
  state=$(gh api "$endpoint?branch=main&event=push&head_sha=$GITHUB_SHA&per_page=1" |
    jq -er --arg sha "$GITHUB_SHA" --arg repo "$GITHUB_REPOSITORY" '
      .workflow_runs[0] |
      select(.head_sha == $sha and .head_repository.full_name == $repo and
             .head_branch == "main" and .event == "push" and
             .path == ".github/workflows/quality.yml") |
      if .status == "completed" and .conclusion == "success" then "passed"
      elif .status == "queued" or .status == "in_progress" then "pending"
      else "fallback" end')
  case "$state" in
    passed)
      echo "Quality passed for $GITHUB_SHA"
      echo "passed=true" >> "$GITHUB_OUTPUT"
      exit 0 ;;
    pending) ;;
    *) exit 1 ;;
  esac
done
exit 1
