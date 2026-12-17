#!/usr/bin/env bash
# Pulls new commits from GitHub, rebuilds and restarts Lasauge. Does nothing if there's nothing new.
# Runs every 10 minutes from lasauge-update.timer; run it by hand any time:  bash deploy/pi/update.sh
# Add --force to rebuild even without new commits.
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
OWNER="$(stat -c %U "$APP_DIR")"
BRANCH="${BRANCH:-main}"

# Git and the build run as the app's owner; only the restart needs root.
as_owner() { if [ "$(id -un)" = "$OWNER" ]; then "$@"; else runuser -u "$OWNER" -- "$@"; fi; }
restart() { if [ "$(id -u)" = 0 ]; then systemctl restart lasauge; else sudo systemctl restart lasauge; fi; }
build() { as_owner env -C "$APP_DIR" bash -c 'pnpm install --frozen-lockfile && NODE_OPTIONS=--max-old-space-size=2048 pnpm build'; }

cd "$APP_DIR"
as_owner git -C "$APP_DIR" fetch -q origin "$BRANCH"
OLD="$(as_owner git -C "$APP_DIR" rev-parse HEAD)"
NEW="$(as_owner git -C "$APP_DIR" rev-parse "origin/$BRANCH")"
if [ "$OLD" = "$NEW" ] && [ "${1:-}" != --force ]; then exit 0; fi
# Don't retry a version that already failed to build, every 10 minutes, until something newer arrives.
FAILED="$APP_DIR/.next-failed-build"
if [ "${1:-}" != --force ] && [ -f "$FAILED" ] && [ "$(cat "$FAILED")" = "$NEW" ]; then exit 0; fi

echo "Updating Lasauge ${OLD:0:7} -> ${NEW:0:7}"
as_owner git -C "$APP_DIR" merge -q --ff-only "origin/$BRANCH"
if build; then
  restart
  rm -f "$FAILED"
  echo "Updated."
else
  echo "The new version didn't build; going back to ${OLD:0:7}." >&2
  echo "$NEW" > "$FAILED"
  as_owner git -C "$APP_DIR" reset -q --hard "$OLD"
  build && restart
  exit 1
fi
