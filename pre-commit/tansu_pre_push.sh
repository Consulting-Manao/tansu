#!/usr/bin/env bash
# Pre-push hook, which pre-commit runs on a push that sends new commits: records
# HEAD on the Tansu contract with the Stellar CLI, before the push goes out. It
# does so while TANSU_BRANCH is checked out, whatever is pushed.
#
#   TANSU_PROJECT_KEY  the key of the project: the Keccak-256 hash of its name,
#                      in hexadecimal
#   TANSU_MAINTAINER   a maintainer of the project, as an identity of the
#                      Stellar CLI: it signs
#   TANSU_CONTRACT_ID  the Tansu contract, mainnet's by default
#   TANSU_BRANCH       main by default
#
# The network is the Stellar CLI's: STELLAR_NETWORK, or STELLAR_RPC_URL and
# STELLAR_NETWORK_PASSPHRASE. Name it: with none the CLI uses testnet, and it has
# no RPC server of its own for mainnet.
set -euo pipefail

[ "$(git branch --show-current)" = "${TANSU_BRANCH:-main}" ] || exit 0

stellar contract invoke \
  --id "${TANSU_CONTRACT_ID:-CDXINK2T3P46M4LWK35FVIXXHJ2XHAS4FOVCGVPJ63YV5OVTM24IY5BI}" \
  --source-account "$TANSU_MAINTAINER" \
  -- \
  commit \
  --maintainer "$TANSU_MAINTAINER" \
  --project_key "$TANSU_PROJECT_KEY" \
  --hash "$(git rev-parse HEAD)"
