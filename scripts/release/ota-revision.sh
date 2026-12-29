#!/usr/bin/env bash
set -euo pipefail

# Match the mobile release push paths, including files renamed out of them.
# GitHub returns at most 300 files, so a full list cannot prove an unrelated push.
decision=$(gh api "repos/$GITHUB_REPOSITORY/compare/$GITHUB_SHA...main" | jq -er '
  def mobile: test("^(apps/mobile/|packages/|patches/|package[.]json$|pnpm-(lock|workspace)[.]yaml$)");
  if .status == "identical" then "current"
  elif .status == "ahead" and (.files | type) == "array" then
    if any(.files[] | (.filename, .previous_filename // empty); mobile) then "superseded"
    elif (.files | length) < 300 then "current"
    else error("Comparison may be truncated") end
  else error("Unexpected revision comparison") end
') || { echo "::error::Cannot confirm this is the latest mobile revision"; exit 1; }

case "$decision" in
  current) echo "current=true" >> "$GITHUB_OUTPUT" ;;
  superseded)
    echo "current=false" >> "$GITHUB_OUTPUT"
    echo "::notice::Skipping OTA because main has newer mobile changes."
    echo "OTA skipped because main has newer mobile changes." >> "$GITHUB_STEP_SUMMARY"
    ;;
  *) echo "::error::Invalid revision decision"; exit 1 ;;
esac
