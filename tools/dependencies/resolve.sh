#!/usr/bin/env bash
# Resolve in the container's disposable snapshot and export only dependency files.
set -euo pipefail
mkdir -p /tmp/source "$HOME"
tar -xf /input/source.tar -C /tmp/source
cd /tmp/source
git init --quiet
git add .
git -c user.name='Dependency resolver' -c user.email=resolver@localhost \
    commit --quiet --no-verify -m Snapshot

timeout 30m cargo update
files=(Cargo.lock)
for project in dapp website dapp/workers/ipfs-delegation; do
    (
        cd "$project"
        timeout 30m bun update --ignore-scripts --lockfile-only --minimum-release-age 604800
    )
    files+=("$project/package.json" "$project/bun.lock")
done

# Bun can update workspace manifests; bindings must be regenerated from WASM instead.
if ! git diff --quiet -- dapp/packages/tansu/package.json; then
    git restore -- dapp/packages/tansu/package.json
    (cd dapp && timeout 30m bun install --ignore-scripts --lockfile-only --minimum-release-age 604800)
fi
git diff --binary -- "${files[@]}" > /output/updates.patch
git diff --stat -- "${files[@]}" > /output/summary.txt
if [[ ! -s /output/updates.patch ]]; then
    echo 'No compatible dependency updates.' > /output/summary.txt
fi
