#!/usr/bin/env bash
# Pause between sequential CI batches to spread traffic to the public practice site.
# This lives in CI only; test code never uses fixed sleeps.
# PAUSE_SECONDS comes from the workflow input; anything that is not 0-600 falls back to 120.
set -euo pipefail
secs="${PAUSE_SECONDS:-120}"
if ! [[ "$secs" =~ ^[0-9]+$ ]] || [ "$secs" -gt 600 ]; then
  echo "Invalid PAUSE_SECONDS='$secs'; using 120."
  secs=120
fi
echo "Pausing ${secs}s before the next batch."
sleep "$secs"
