#!/usr/bin/env bash
# Deploys the bot backend to Cloudflare Workers and connects it to Telegram and the site.
# Needs: `npx wrangler login` done once, and bot/.dev.vars (git-ignored) with
# BOT_TOKEN, ADMIN_KEY, WEBHOOK_SECRET.
set -euo pipefail
cd "$(dirname "$0")"
[ -f .dev.vars ] || { echo "bot/.dev.vars is missing"; exit 1; }
set -a; . ./.dev.vars; set +a

npm install --no-fund --no-audit
out=$(npx wrangler deploy 2>&1 | tee /dev/stderr)
url=$(grep -oE 'https://[a-z0-9.-]+\.workers\.dev' <<<"$out" | head -1)
[ -n "$url" ] || { echo "Could not find the worker URL in the deploy output"; exit 1; }
npx wrangler secret bulk .dev.vars

api="https://api.telegram.org/bot$BOT_TOKEN"
curl -fsS "$api/setWebhook" -d "url=$url/tg" -d "secret_token=$WEBHOOK_SECRET" -d 'allowed_updates=["message"]' -d drop_pending_updates=true; echo
curl -fsS "$api/setMyCommands" -H 'Content-Type: application/json' \
  -d '{"commands":[{"command":"export","description":"Все заявки в Excel"},{"command":"stats","description":"Сколько заявок"}]}'; echo

sed -i "s#^const FORM_ENDPOINT = .*#const FORM_ENDPOINT = '$url/apply';#" ../script.js
bot=$(curl -fsS "$api/getMe" | grep -oE '"username":"[^"]+"' | cut -d'"' -f4)
echo
echo "Worker:      $url"
echo "Admin link:  https://t.me/$bot?start=$ADMIN_KEY   (open it once from each admin's Telegram)"
echo "script.js now posts to $url/apply — commit and push to update the site."
