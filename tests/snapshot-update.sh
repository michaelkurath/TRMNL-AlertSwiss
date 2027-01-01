#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin"
output="$tmp/snapshot.json"
export FIXTURE="$tmp/input.json" MOCK_FETCH_EXIT=0 MOCK_FETCH_TIME='2026-12-06T11:00:00Z'
# Offline test doubles: curl can return a valid-looking partial document
# before reporting failure. The prior snapshot must still survive.
cat > "$tmp/bin/curl" <<'MOCK'
#!/usr/bin/env bash
cat "$FIXTURE"
exit "$MOCK_FETCH_EXIT"
MOCK
cat > "$tmp/bin/date" <<'MOCK'
#!/usr/bin/env bash
printf '%s\n' "$MOCK_FETCH_TIME"
MOCK
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH"
run() { bash .github/scripts/update-alerts.sh "$output"; }
check() {
  local expected="$1"
  actual="$(cat "$output")"
  [[ "$actual" == "$expected" ]] || { echo "Expected $expected but got $actual" >&2; exit 1; }
}
printf '%s' '{"alerts":[{"title":"Notice"}],"checked_at":"malicious upstream value"}' > "$FIXTURE"
run
check '{"alerts":[{"title":"Notice"}],"checked_at":"2026-12-06T11:00:00Z"}'
export MOCK_FETCH_TIME='2026-12-06T11:15:00Z'
run
check '{"alerts":[{"title":"Notice"}],"checked_at":"2026-12-06T11:15:00Z"}'
# Valid-looking response but unsuccessful HTTP transaction.
export MOCK_FETCH_EXIT=18 MOCK_FETCH_TIME='2026-12-06T11:30:00Z'
printf '%s' '{"alerts":[]}' > "$FIXTURE"
if run; then echo "Accepted failed fetch" >&2; exit 1; fi
check '{"alerts":[{"title":"Notice"}],"checked_at":"2026-12-06T11:15:00Z"}'
# Successful HTTP transaction with an invalid or incomplete document.
export MOCK_FETCH_EXIT=0
for invalid in '{"error":"maintenance"}' '{"alerts":[' '{"alerts":[null]}' '{"alerts":[]} {"alerts":[]}'; do
  printf '%s' "$invalid" > "$FIXTURE"
  if run; then echo "Accepted invalid snapshot" >&2; exit 1; fi
  check '{"alerts":[{"title":"Notice"}],"checked_at":"2026-12-06T11:15:00Z"}'
done
# Only a complete, valid empty snapshot clears the prior notices.
printf '%s' '{"alerts":[]}' > "$FIXTURE"
run
check '{"alerts":[],"checked_at":"2026-12-06T11:30:00Z"}'
export MOCK_FETCH_TIME='2026-12-06T11:45:00Z'
run
check '{"alerts":[],"checked_at":"2026-12-06T11:45:00Z"}'
[[ "$(find "$tmp" -maxdepth 1 -type f | wc -l)" -eq 2 ]]
echo 'Snapshot update checks passed (new, unchanged, failed, malformed, empty, repeated empty)'
