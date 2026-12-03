#!/usr/bin/env bash
# Deploys this branch's contracts (target/, built by make e2e) and the Stellar
# Registry on the local network at localhost:$1, for a fresh admin, and
# writes the e2e configuration, tests/.env.e2e.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST=http://localhost:$1
# The network runs locally with the Testnet passphrase (see make e2e_network).
PASSPHRASE="Test SDF Network ; September 2015"
WASM=../target/wasm32v1-none/release
read -r SECRET ADMIN < <(bun -e 'import { Keypair } from "@stellar/stellar-sdk"; const k = Keypair.random(); console.log(k.secret(), k.publicKey())')

# Friendbot answers once Horizon caught up, after RPC.
curl -sf --retry 60 --retry-all-errors --retry-delay 2 "$HOST/friendbot?addr=$ADMIN" >/dev/null
N=(--rpc-url "$HOST/rpc" --network-passphrase "$PASSPHRASE" --source-account "$SECRET")

# The native asset's contract, the collateral: deployed once per network.
stellar contract asset deploy --asset native "${N[@]}" 2>/dev/null || true
XLM=$(stellar contract id asset --asset native --rpc-url "$HOST/rpc" --network-passphrase "$PASSPHRASE")
EXECUTOR=$(stellar contract deploy --wasm $WASM/tansu_executor.wasm "${N[@]}")
# The network applies the testnet limits a few ledgers after friendbot answers; until
# then, Tansu's deploy exceeds the default ones. A minute at most.
for _ in {1..30}; do
  TANSU=$(stellar contract deploy --wasm $WASM/tansu.wasm "${N[@]}" -- --admin "$ADMIN" --collateral "$XLM" --executor "$EXECUTOR") && break
  sleep 2
done
stellar contract invoke --id "$TANSU" "${N[@]}" -- pause --admin "$ADMIN" --paused false
# The root Registry resolves its own name, `registry`, as on testnet.
REGISTRY=$(stellar contract deploy --wasm ../target/stellar-registry.wasm "${N[@]}" -- --admin "$ADMIN" --manager "\"$ADMIN\"" --is_root true)

cat > tests/.env.e2e <<EOF
PUBLIC_SOROBAN_NETWORK_PASSPHRASE="$PASSPHRASE"
PUBLIC_SOROBAN_RPC_URL="$HOST/rpc"
PUBLIC_HORIZON_URL="$HOST"
PUBLIC_TANSU_CONTRACT_ID="$TANSU"
PUBLIC_TANSU_OWNER_ID="$ADMIN"
PUBLIC_STELLAR_REGISTRY_CONTRACT_ID="$REGISTRY"
PUBLIC_DELEGATION_API_URL="http://localhost:8787"
EOF
