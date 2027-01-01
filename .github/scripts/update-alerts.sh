#!/usr/bin/env bash
# Fetch and verify the entire response before atomically replacing the mirror.
# The timestamp belongs to this successful fetch, never to the upstream payload.
set -euo pipefail
cd "$(dirname "$0")/../.."
output="${1:-data/alerts.json}"
mkdir -p "$(dirname "$output")"
raw="$(mktemp "$(dirname "$output")/.alerts.raw.XXXXXX")"
normalized=""
trap 'rm -f "$raw" "${normalized:-}"' EXIT
normalized="$(mktemp "$(dirname "$output")/.alerts.XXXXXX")"

curl --fail --silent --show-error --location \
  --retry 3 --retry-delay 5 --max-time 45 \
  --header 'Accept: application/json' \
  --header 'Accept-Language: de-CH,de;q=0.9' \
  --header 'User-Agent: Mozilla/5.0 (compatible; TRMNL-AlertSwiss/1.0; +https://github.com/michaelkurath/TRMNL-AlertSwiss)' \
  'https://www.alert.swiss/content/alertswiss-internet/de/home/_jcr_content/polyalert.alertswiss_alerts.actual.json' \
  > "$raw"

# Slurp validation rejects incomplete, malformed, or multiple documents.
# Capture the clock only after HTTP success and validation.
snapshot="$(jq -cesS -f .github/scripts/normalize-alerts.jq "$raw")"
checked_at="$(date -u +'%Y-%m-%dT%H:%M:%SZ')"
printf '%s\n' "$snapshot" | jq -ceS --arg checked_at "$checked_at" '. + {checked_at: $checked_at}' > "$normalized"
mv "$normalized" "$output"
