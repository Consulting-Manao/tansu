#!/usr/bin/env bash
# Run after reviewing and applying the update patch; never deploy or sign transactions.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
make contract_build
cargo test --locked
cargo clippy --locked --all-targets --all-features -- -Dwarnings
cargo fmt --check
(
    cd dapp
    bun install --frozen-lockfile
    bun run lint
    bun run check
    bun run test:unit
    bun run build:lighthouse
)
(
    cd website
    bun install --frozen-lockfile
    bun run linter
    bun run typecheck
    bun run build
)
(
    cd dapp/workers/ipfs-delegation
    bun install --frozen-lockfile
    bunx --no-install tsc --noEmit -p tsconfig.json
    bun run test
)
trivy fs --exit-code 1 --ignore-unfixed --severity CRITICAL,HIGH \
    --skip-dirs '**/node_modules,**/target,release,.claude,dependency-update-*' .
