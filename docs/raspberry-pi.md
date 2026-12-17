# Lasauge on a Raspberry Pi

Run Lasauge on your own Raspberry Pi instead of Vercel. On the Pi, Claude and Gemini can use **your own
Claude and Google sign-ins** (your Pro plans) instead of API keys: Lasauge runs the official Claude Code
(`claude`) and Gemini CLI (`gemini`) apps that you sign in to once.

**You need:** a Raspberry Pi 4 or 5 with 4 GB of memory or more (8 GB is comfortable), a 32 GB+ microSD
card or USB SSD, and the 64-bit Raspberry Pi OS.

## 1. Prepare the Pi

1. On your computer, open **Raspberry Pi Imager**, pick your Pi, **Raspberry Pi OS Lite (64-bit)**, and your card.
2. In the settings (gear / "Edit settings"): set a username and password, your Wi-Fi, and turn on **SSH**.
3. Put the card in the Pi and power it on. After a minute, from your computer:

```bash
ssh YOUR-USERNAME@raspberrypi.local
```

## 2. Install Lasauge

On the Pi:

```bash
sudo apt-get install -y git
```

```bash
git config --global credential.helper store
```

```bash
git clone https://github.com/Kuaksi/Lasauge.git lasauge
```

If the repo is private, GitHub asks for your username and a password: use a
[personal access token](https://github.com/settings/tokens) as the password. It's saved so the Pi can pull
updates later.

```bash
cd lasauge && bash deploy/pi/setup.sh
```

This takes 10–20 minutes. It installs Node.js, Postgres, Claude Code and Gemini CLI, builds Lasauge, and
starts it as a service that comes back after a reboot.

## 3. Sign in to Claude and Gemini (once)

Still on the Pi:

```bash
claude
```

Pick "Claude account with subscription", open the link it shows on your phone or computer, sign in, paste
the code back. Then type `/exit`.

```bash
NO_BROWSER=true gemini
```

Pick "Sign in with Google", open the link, sign in with the Google account that has Gemini Pro, paste the
code back. Then type `/quit`.

## 4. Open it

On the same Wi-Fi: **http://raspberrypi.local:3000**. The password is **123**. Change it right away in
**Settings → Password**.

## 5. Use it from anywhere (optional)

The simplest private way is [Tailscale](https://tailscale.com) (free for personal use):

```bash
curl -fsSL https://tailscale.com/install.sh | sh && sudo tailscale up
```

```bash
sudo tailscale serve --bg 3000
```

Install the Tailscale app on your phone and sign in with the same account. Lasauge is then at
`https://raspberrypi.YOUR-TAILNET.ts.net` from anywhere, and nobody outside your Tailscale can reach it.

To open it from devices without Tailscale, use `sudo tailscale funnel --bg 3000` instead. That makes it
public on the internet, protected only by your password, so use a strong one.

## Everyday things

| What | Command (on the Pi) |
|---|---|
| Change settings or add API keys | `nano ~/lasauge/.env.local`, then `sudo systemctl restart lasauge` |
| See what it's doing | `journalctl -u lasauge -f` |
| Update now | `bash ~/lasauge/deploy/pi/update.sh` |
| Restart | `sudo systemctl restart lasauge` |

**Updates:** every 10 minutes the Pi checks GitHub and deploys new commits on `main`, like Vercel did. When
Lasauge opens a pull request to change itself and you merge it, the Pi picks it up within 10 minutes. If a
new version doesn't build, the Pi keeps running the old one.

## What works through the logins

| Feature | Through your login | Needs an API key |
|---|---|---|
| Claude in the team, writing answers | ✓ | |
| Gemini in the team | ✓ | |
| Web search | ✓ (Claude or Gemini searches) | |
| Settings changes from chat | ✓ | |
| Code changes as pull requests | ✓ with Claude (also needs `GITHUB_TOKEN` + `GITHUB_REPO`) | |
| Gemini pictures and character art | | `GOOGLE_GENERATIVE_AI_API_KEY` |
| ChatGPT, Grok, Mistral, DeepSeek, Llama | | their own keys |

Usage counts against your Claude and Gemini plan limits. Each answer starts the app fresh, so answers take a
few seconds longer than with API keys. Only 2 run at the same time per app (`LOGIN_MAX_AT_ONCE` in
`.env.local`) so the Pi doesn't run out of memory.

## Leaving Vercel

Once the Pi works, you can delete the project in Vercel, or just stop using its link. Settings and art saved
in Vercel's database don't move over by themselves; set them again on the Pi.
