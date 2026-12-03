#!/usr/bin/env bash
# Lint and check the contracts, the dApp, the website and the upload worker: every pre-commit
# hook on all files, then what the hooks do not cover. `make radicle_ci` runs it after the
# contracts' checks. It works on the working tree and the hooks rewrite what they fix: commit first.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# clippy compiles the registry manager, which imports the Tansu WASM
rustup target add wasm32v1-none
stellar contract build --package tansu
for dir in dapp website dapp/workers/ipfs-delegation; do
    (cd "$dir" && bun install --frozen-lockfile)
done
# The dApp reads its settings when it builds; the example's testnet ones do here
set -a
. dapp/.env.example
set +a

pre-commit run --all-files --show-diff-on-failure
# The website serves a copy of the legal texts
for file in terms-of-service privacy-policy impressum; do
    diff legal/$file.md website/static/legal/$file.md
done
(cd dapp && bun run test:unit && bun run build:lighthouse)
(cd website && bun run build)
(cd dapp/workers/ipfs-delegation && bunx tsc --noEmit -p tsconfig.json && bun run test)
