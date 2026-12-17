#!/usr/bin/env bash
# Sets up Lasauge on a Raspberry Pi: Raspberry Pi OS 64-bit, Pi 4 or Pi 5, 4 GB of memory or more.
# Run it from inside the cloned repo, as your normal user (not root):
#   bash deploy/pi/setup.sh
# Safe to run again: it skips what's already done and never overwrites .env.local.
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
PORT="${PORT:-3000}"
ME="$(id -un)"
say() { printf '\n\033[1;33m== %s\033[0m\n' "$*"; }

[ "$ME" != root ] || { echo "Run this as your normal user, not root (it asks for sudo when needed)."; exit 1; }
[ "$(uname -m)" = aarch64 ] || { echo "This needs the 64-bit Raspberry Pi OS (uname -m says $(uname -m))."; exit 1; }

say "System packages"
sudo apt-get update -qq
sudo apt-get install -y -qq git curl ca-certificates postgresql

say "Node.js"
if ! node -v 2>/dev/null | grep -qE '^v(2[2-9]|[3-9][0-9])\.'; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
  sudo apt-get install -y -qq nodejs
fi
sudo corepack enable
node -v

say "Claude Code and Gemini CLI (the apps you sign in to)"
export PATH="$HOME/.local/bin:$PATH"
command -v claude >/dev/null || curl -fsSL https://claude.ai/install.sh | bash
command -v gemini >/dev/null || sudo npm install -g @google/gemini-cli
claude --version
gemini --version

say "Database"
if [ ! -f "$APP_DIR/.env.local" ]; then
  DBPW="$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"
  sudo -u postgres psql -qtc "SELECT 1 FROM pg_roles WHERE rolname='lasauge'" | grep -q 1 \
    && sudo -u postgres psql -qc "ALTER ROLE lasauge WITH LOGIN PASSWORD '$DBPW'" \
    || sudo -u postgres psql -qc "CREATE ROLE lasauge WITH LOGIN PASSWORD '$DBPW'"
  sudo -u postgres psql -qtc "SELECT 1 FROM pg_database WHERE datname='lasauge'" | grep -q 1 \
    || sudo -u postgres createdb -O lasauge lasauge
  cat > "$APP_DIR/.env.local" <<ENV
# Lasauge on this Raspberry Pi. Edit, then: sudo systemctl restart lasauge
DATABASE_URL=postgres://lasauge:$DBPW@localhost:5432/lasauge

# Use your signed-in Claude and Gemini apps instead of API keys.
CLAUDE_LOGIN=1
GEMINI_LOGIN=1
CLAUDE_BIN=$HOME/.local/bin/claude
GEMINI_BIN=$(command -v gemini)

# Optional: API keys for the other models, and for Gemini pictures (the Gemini login can't draw).
# GOOGLE_GENERATIVE_AI_API_KEY=
# OPENAI_API_KEY=
# XAI_API_KEY=
# MISTRAL_API_KEY=
# DEEPSEEK_API_KEY=
# GROQ_API_KEY=

# Optional: let Lasauge open pull requests to change its own code.
# GITHUB_TOKEN=
# GITHUB_REPO=Kuaksi/Lasauge
ENV
  chmod 600 "$APP_DIR/.env.local"
  echo "Wrote $APP_DIR/.env.local"
else
  echo ".env.local already exists; leaving it alone."
fi

say "Memory for the build"
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ "$MEM_MB" -lt 3500 ] && [ -f /etc/dphys-swapfile ]; then
  sudo sed -i 's/^#\?CONF_SWAPSIZE=.*/CONF_SWAPSIZE=2048/' /etc/dphys-swapfile
  sudo dphys-swapfile setup && sudo dphys-swapfile swapon
  echo "Only ${MEM_MB} MB of memory: added 2 GB of swap so the build fits."
fi

say "Installing and building Lasauge (a few minutes on a Pi)"
cd "$APP_DIR"
pnpm install --frozen-lockfile
NODE_OPTIONS=--max-old-space-size=2048 pnpm build

say "Starting it as a service"
NODE_BIN="$(command -v node)"
sudo tee /etc/systemd/system/lasauge.service >/dev/null <<UNIT
[Unit]
Description=Lasauge
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
User=$ME
WorkingDirectory=$APP_DIR
Environment=NODE_ENV=production
Environment=PATH=$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin
ExecStart=$NODE_BIN $APP_DIR/node_modules/next/dist/bin/next start -p $PORT -H 0.0.0.0
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT

# Checks GitHub every 10 minutes and deploys new commits on main, like Vercel did.
sudo tee /etc/systemd/system/lasauge-update.service >/dev/null <<UNIT
[Unit]
Description=Update Lasauge from GitHub

[Service]
Type=oneshot
ExecStart=/bin/bash $APP_DIR/deploy/pi/update.sh
UNIT
sudo tee /etc/systemd/system/lasauge-update.timer >/dev/null <<UNIT
[Unit]
Description=Update Lasauge from GitHub every 10 minutes

[Timer]
OnBootSec=5min
OnUnitActiveSec=10min

[Install]
WantedBy=timers.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now lasauge lasauge-update.timer
sudo systemctl restart lasauge

say "Done"
cat <<MSG
Lasauge is running at http://$(hostname).local:$PORT  (or http://$(hostname -I | awk '{print $1}'):$PORT)
The password is 123 until you change it in Settings.

Next, sign in to the two apps once (as $ME):
  claude                      # sign in with your Claude account, then type /exit
  NO_BROWSER=true gemini      # choose "Sign in with Google", then type /quit
MSG
