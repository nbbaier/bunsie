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

# `bun run` puts the original checkout's node_modules/.bin on PATH; drop it so
# a tool missing from the fresh install fails here as it would in CI.
PATH=$(printf '%s' "$PATH" | tr ':' '\n' | grep -v '/node_modules/\.bin/*$' | paste -sd: -)
export PATH

# Keep these in step with .github/workflows/ci.yml.
bun install --frozen-lockfile
bun run check
bun run typecheck
bun run test
