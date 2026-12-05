#!/usr/bin/env bash
# Check that the WASM a dApp's contracts run on-chain is the WASM an auditor pinned in Tansu.
#
#   tools/audit-pins/check.sh listing.json
#
# Needs bash, jq and the stellar CLI. Exits 1 when a listed contract runs code nobody pinned,
# so it can gate a listing or run on a schedule.
set -euo pipefail

list=${1:?usage: check.sh listing.json}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
q() { jq -r "$1" "$list"; }

sha() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }

# a read on the registry: a simulation, nothing is sent and no key is needed. A failed read
# stops the run, so an unreachable registry never reads as "no audit".
tansu() {
  stellar contract invoke --id "$(q .registry.contract)" --rpc-url "$(q .registry.rpc)" \
    --network-passphrase "$(q .registry.passphrase)" --source-account "$(q .registry.reader)" \
    -- "$@" 2>"$tmp/err" | tail -1 || { echo "registry read failed: $(tail -1 "$tmp/err")" >&2; exit 2; }
}

# one line per listed contract; the $ are jq variables, not shell ones
# shellcheck disable=SC2016
contracts='.dapps[] | .name as $n | .rpc as $r | .passphrase as $p | .contracts[] | [$n, $r, $p, (if type == "string" then . else .id end), (if type == "string" then "" else .listed // "" end)] | @tsv'

missing=0
while IFS=$'\t' read -r dapp rpc pass id listed; do
  stellar contract fetch --id "$id" --rpc-url "$rpc" --network-passphrase "$pass" \
    --out-file "$tmp/wasm" >/dev/null 2>&1 || { printf '%-14s %s  not a WASM contract\n' "$dapp" "${id:0:8}"; continue; }
  hash=$(sha "$tmp/wasm")
  verdict="NO AUDIT PINNED FOR THIS CODE"
  while IFS=$'\t' read -r auditor key; do
    cid=$(tansu get_evidence --project_key "$key" --commit_hash "$hash" --kind Attestation | jq -r 'last.cid // empty')
    [ -n "$cid" ] || continue
    fin=$(tansu get_attestation_finality --project_key "$key" --commit_hash "$hash" \
      --target "{\"Evidence\":[\"Attestation\",\"$cid\"]}")
    signed=$(jq -r '"\(.attested)/\(.total) signed"' <<<"$fin")
    if [ "$(jq -r .is_final <<<"$fin")" = true ]; then verdict="AUDITED by $auditor, report $cid ($signed)"
    else verdict="PENDING at $auditor, report $cid ($signed, not final)"; fi
    break
  done < <(q ".auditors[] | [.name, .project] | @tsv")
  [[ $verdict == AUDITED* ]] || missing=1
  [[ -n $listed && $listed != "$hash" ]] && verdict="CHANGED since listing (was ${listed:0:8}): $verdict" && missing=1
  printf '%-14s %s  %s  %s\n' "$dapp" "${id:0:8}" "${hash:0:8}" "$verdict"
done < <(q "$contracts")
exit $missing
