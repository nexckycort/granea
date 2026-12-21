#!/usr/bin/env bash
# Run in apps/mobile. Only a successful store submission can create a compatibility tag.
set -euo pipefail
case "$PLATFORM" in
  all) platforms=(android ios) ;;
  android|ios) platforms=("$PLATFORM") ;;
  *) exit 2 ;;
esac
case "$MODE" in auto|build|update) ;; *) exit 2 ;; esac

decision=update
for os in "${platforms[@]}"; do
  file="$RUNNER_TEMP/fingerprint-$os.json"
  eas fingerprint:generate --platform "$os" --environment production --json --non-interactive | sed -n '/^{/,$p' > "$file"
  reason=expoAutolinkingAndroid
  if [[ "$os" == ios ]]; then reason=expoAutolinkingIos; fi
  hash=$(jq -er --arg reason "$reason" '
    select(any(.sources[]; .id=="expoConfig") and
           any(.sources[]; .id=="updateClientPatch") and
           any(.sources[]; (.reasons // []) | index($reason))) |
    .hash | select(test("^[0-9a-f]{40,64}$"))' "$file")
  echo "$os=$hash" >> "$GITHUB_OUTPUT"
  if ! git show-ref --verify --quiet "refs/tags/mobile-$os-build/$hash"; then
    echo "No submitted $os build for $hash" >> "$GITHUB_STEP_SUMMARY"
    decision=build
  fi
done
if [[ "$MODE" == update && "$decision" == build ]]; then
  echo "::error::Cannot publish an OTA without a compatible submitted binary."
  exit 1
fi
if [[ "$MODE" == build ]]; then decision=build; fi
echo "decision=$decision" >> "$GITHUB_OUTPUT"
echo "Release $PLATFORM via $decision" >> "$GITHUB_STEP_SUMMARY"
