#!/usr/bin/env bash
# Installs a checkout's dependencies and writes its `edgefit check --format json` report.
# Usage: check.sh <checkout> <report.json>, with the inputs in the environment set by action.yml.
set -euo pipefail

checkout=$1
report=$2
cd "$checkout"

if [ -n "$INSTALL_COMMAND" ]; then
  bash -c "$INSTALL_COMMAND"
elif [ -f pnpm-lock.yaml ]; then
  corepack pnpm install --frozen-lockfile
elif [ -f yarn.lock ]; then
  corepack yarn install
elif [ -f bun.lock ] || [ -f bun.lockb ]; then
  bun install --frozen-lockfile
elif [ -f package-lock.json ]; then
  npm ci
fi

args=(check --format json --root "$WORKING_DIRECTORY")
for target in ${TARGETS//,/ }; do
  args+=(--target "$target")
done
while IFS= read -r entry; do
  if [ -n "$entry" ]; then
    args+=(--entry "$entry")
  fi
done <<< "$ENTRY"
# One argument with `=`, so a name that starts with a dash stays a value.
if [ -n "${ENVIRONMENT:-}" ]; then
  args+=("--env=$ENVIRONMENT")
fi

# Exit code 1 only means the report has errors; `edgefit diff` decides whether they fail the run.
# With 2 (bad input) or 3 (a bug in edgefit) the file holds an error, or with 2 a report that lacks
# a target that could not be checked. Neither can be compared, so stop.
status=0
node "$EDGEFIT" "${args[@]}" > "$report" || status=$?
if [ "$status" -gt 1 ]; then
  exit "$status"
fi
