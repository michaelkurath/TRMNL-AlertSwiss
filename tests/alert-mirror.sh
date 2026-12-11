#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
normalize() { jq -cesS -f .github/scripts/normalize-alerts.jq; }

count=0
accept() {
  local input="$1" expected="$2" actual
  actual="$(printf '%s' "$input" | normalize)"
  [[ "$actual" == "$expected" ]] || { echo "Unexpected normalized result" >&2; exit 1; }
  count=$((count + 1))
}
reject() {
  if printf '%s' "$1" | normalize >/dev/null 2>&1; then
    echo "Accepted malformed feed: $1" >&2
    exit 1
  fi
  count=$((count + 1))
}

accept '{"alerts":[],"meta":"ignored"}' '{"alerts":[]}'
accept '{"alerts":[{"title":{"title":"Notice"},"allClear":false}]}' '{"alerts":[{"allClear":false,"title":{"title":"Notice"}}]}'
accept '{"alerts":[{"headline":"Notice"},{"message":{"text":"Notice"}},{"text":"Notice"}]}' '{"alerts":[{"headline":"Notice"},{"message":{"text":"Notice"}},{"text":"Notice"}]}'
reject ''
reject 'not JSON'
reject '{"alerts":['
reject '{"error":"maintenance"}'
reject '{"alerts":null}'
reject '{"alerts":false}'
reject '{"alerts":{}}'
reject '{"alerts":[null]}'
reject '{"alerts":[{"title":" " }]}'
reject '{"alerts":[{"title":"Notice"},{}]}'
reject '[]'
reject 'null'
reject '{"alerts":[]} {"alerts":[]}'

normalize < data/alerts.json >/dev/null
count=$((count + 1))
printf '%s mirror normalization checks passed\n' "$count"
