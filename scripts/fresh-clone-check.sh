#!/usr/bin/env bash
# Run CI's steps against a fresh clone of HEAD, to catch failures that only
# show up on a clean install (stale node_modules/.bin links, unbuilt dist/).
set -euo pipefail

root=$(git rev-parse --show-toplevel)
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT

if [ -n "$(git -C "$root" status --porcelain)" ]; then
  echo "warning: uncommitted changes are not included; checking HEAD only" >&2
fi

git clone -q "$root" "$dir/repo"
cd "$dir/repo"

# Keep these in step with .github/workflows/ci.yml.
bun install --frozen-lockfile
bun run check
bun run typecheck
bun run test
