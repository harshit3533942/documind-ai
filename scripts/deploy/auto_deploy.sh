#!/usr/bin/env bash
# Pull-based continuous deployment for the single-VM setup (docs/deployment.md).
#
# Run every 5 minutes by a systemd timer (documind-deploy@.timer):
#   1. fetch origin/main - nothing new -> exit
#   2. CI gate: deploy only if EVERY GitHub check run on that commit succeeded
#      (still running -> try again next time; failed -> skip that commit)
#   3. fast-forward, rebuild and restart the stack (data volumes and .env are kept)
#   4. health check through the public URL; if it fails -> roll back to the
#      previous commit and rebuild
#
# Pull, not push: the VM needs no inbound SSH from GitHub and GitHub holds no
# key to the server. Logs: journalctl -u documind-deploy@$USER
set -euo pipefail

REPO_DIR="${REPO_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)}"
BRANCH="${BRANCH:-main}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-600}"   # seconds to wait for /health/ready after a deploy
STATE_DIR="${STATE_DIR:-$HOME/.documind-deploy}"

log() { echo "[deploy] $*"; }

cd "$REPO_DIR"
mkdir -p "$STATE_DIR"
exec 9>"$STATE_DIR/lock"
flock -n 9 || { log "another deploy is still running"; exit 0; }

git fetch --quiet origin "$BRANCH"
current=$(git rev-parse HEAD)
target=$(git rev-parse "origin/$BRANCH")
[ "$current" = "$target" ] && exit 0
short=${target:0:7}

# --- CI gate ----------------------------------------------------------------
# owner/repo from the remote URL (https://github.com/owner/repo(.git) or git@github.com:owner/repo)
repo=$(git remote get-url origin | sed -E 's#^(https://github\.com/|git@github\.com:)##; s#\.git$##')
checks=$(curl -fsS --max-time 20 -H "Accept: application/vnd.github+json" \
  "https://api.github.com/repos/$repo/commits/$target/check-runs?per_page=100") || {
  log "GitHub API not reachable - will retry"; exit 0; }
read -r total completed succeeded < <(python3 -c '
import json, sys
runs = json.load(sys.stdin)["check_runs"]
ok = sum(r["conclusion"] in ("success", "skipped", "neutral") for r in runs)
print(len(runs), sum(r["status"] == "completed" for r in runs), ok)' <<<"$checks")

if [ "$total" -eq 0 ] || [ "$completed" -lt "$total" ]; then
  log "$short: CI still running ($completed/$total checks done) - waiting"; exit 0
fi
if [ "$succeeded" -lt "$total" ]; then
  if [ "$(cat "$STATE_DIR/failed" 2>/dev/null)" != "$target" ]; then
    log "$short: CI FAILED ($succeeded/$total checks passed) - not deploying this commit"
    echo "$target" >"$STATE_DIR/failed"
  fi
  exit 0
fi

# --- deploy -------------------------------------------------------------------
log "deploying $short (was ${current:0:7})"
git merge --ff-only --quiet "origin/$BRANCH"   # refuses if the VM has local commits
docker compose up -d --build --remove-orphans

domain=$(sed -n 's/^SITE_DOMAIN=//p' .env | tail -n 1)
url="https://${domain:-localhost}/health/ready"
deadline=$((SECONDS + HEALTH_TIMEOUT))
until curl -fsS --max-time 10 "$url" >/dev/null 2>&1; do
  if [ "$SECONDS" -ge "$deadline" ]; then
    log "$short: NOT healthy after ${HEALTH_TIMEOUT}s - rolling back to ${current:0:7}"
    git reset --hard --quiet "$current"   # tracked files only: .env and data volumes are untouched
    docker compose up -d --build --remove-orphans
    echo "$target" >"$STATE_DIR/failed"
    exit 1
  fi
  sleep 10
done

docker image prune -f >/dev/null   # old image layers fill the 30 GB disk otherwise
log "$short deployed and healthy"
