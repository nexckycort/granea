#!/usr/bin/env bash
set -euo pipefail

platform=$1
mode=$2
fingerprint=$3
case "$platform" in
  android) reason=expoAutolinkingAndroid ;;
  ios) reason=expoAutolinkingIos ;;
  *) exit 1 ;;
esac
hash=$(jq -er --arg reason "$reason" '
  select(any(.sources[]; .id == "expoConfig"))
  | select(any(.sources[]; (.reasons // []) | index($reason)))
  | select((["plugins","modules","../../patches"] - [.sources[] | select(.hash) | .filePath]) == [])
  | .hash | select(test("^[a-f0-9]{40,64}$"))
' "$fingerprint") || { echo "Invalid native fingerprint for $platform" >&2; exit 1; }
tag="mobile-$platform-build/$hash"
refs=$(gh api "repos/$GITHUB_REPOSITORY/git/matching-refs/tags/$tag")
if jq -e --arg ref "refs/tags/$tag" 'any(.[]; .ref == $ref)' <<< "$refs" >/dev/null; then
  action=update
  tag=''
else
  action=build
fi
case "$mode" in
  auto) ;;
  build) action=build ;;
  update) [[ $action == update ]] || { echo "Missing compatible build for $platform" >&2; exit 1; } ;;
  *) exit 1 ;;
esac
echo "$platform=$action"
echo "${platform}_tag=$tag"
