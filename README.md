# Tawerna Discord Bot

Node.js 22, discord.js, npm lockfile, built-in Node tests.
This is a minimal development scaffold, not a feature-complete bot.

- Install dependencies: npm ci
- Verify: npm run verify
- Development: npm run dev
- Local config: copy .env.example to .env and set DISCORD_TOKEN privately.
- Never commit .env or bot data.
- Production: systemd unit in deploy/discord-bot.service; install and enable only after configuring the token and testing login.
- Logs: journalctl -u discord-bot.service
- GitHub CI runs checks and tests without a Discord token.
- No automatic production deploy is enabled yet.
