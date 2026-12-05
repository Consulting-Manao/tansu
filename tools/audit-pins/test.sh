#!/usr/bin/env bash
# Offline test of check.sh: a fake `stellar` answers from canned data, so no network is needed.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/bin"
printf 'wasm-a' >"$tmp/a.wasm"
hash_a=$(printf 'wasm-a' | { sha256sum 2>/dev/null || shasum -a 256; } | cut -d' ' -f1)

cat >"$tmp/bin/stellar" <<FAKE
#!/usr/bin/env bash
case "\$*" in
  *"contract fetch"*"--id CFAIL"*) exit 1 ;;
  *"contract fetch"*) cp "$tmp/a.wasm" "\${@: -1}" ;;
  *get_evidence*) [ "\${FAKE_EVIDENCE:-1}" = 1 ] && echo '[{"cid":"bafyreport","created_at":1}]' || echo '[]' ;;
  *get_attestation_finality*) echo "{\"attested\":\${FAKE_SIGNED:-2},\"total\":2,\"is_final\":\${FAKE_FINAL:-true}}" ;;
  *) exit 1 ;;
esac
FAKE
chmod +x "$tmp/bin/stellar"

mk() { # contracts json
  cat >"$tmp/l.json" <<JSON
{"registry":{"contract":"CREG","rpc":"r","passphrase":"p","reader":"GREAD"},
 "auditors":[{"name":"firm","project":"abcd"}],
 "dapps":[{"name":"dapp","rpc":"r","passphrase":"p","contracts":$1}]}
JSON
}
run() { PATH="$tmp/bin:$PATH" "$here/check.sh" "$tmp/l.json" 2>&1 || echo "exit=$?"; }
expect() { grep -q "$2" <<<"$1" || { echo "FAIL: wanted '$2' in: $1"; exit 1; }; }

mk '["CAAA"]'
expect "$(run)" "AUDITED by firm"
expect "$(FAKE_FINAL=false FAKE_SIGNED=1 run)" "PENDING at firm.*1/2 signed, not final"
expect "$(FAKE_EVIDENCE=0 run)" "NO AUDIT PINNED FOR THIS CODE"
expect "$(FAKE_EVIDENCE=0 run)" "exit=1"
mk "[{\"id\":\"CAAA\",\"listed\":\"${hash_a:0:63}0\"}]"
expect "$(run)" "CHANGED since listing"
mk "[{\"id\":\"CAAA\",\"listed\":\"$hash_a\"}]"
expect "$(run)" "AUDITED by firm"
mk '["CFAIL"]'
expect "$(run)" "not a WASM contract"
echo "audit-pins: all checks passed"
