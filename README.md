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

## Read-only server discovery
The bot uses the Guilds gateway intent to inspect one server: channels, categories, roles, bot access permissions and aggregate member count. It does not collect messages, member profiles or voice activity. The snapshot is stored privately in `data/server-inventory.json` and refreshed every five minutes during normal operation. If the bot is on multiple servers, configure `DISCORD_GUILD_ID` in the local `.env`. Run `node --env-file=.env src/index.js --inventory-once` for a one-time discovery when the service is stopped. The bot must first be installed on a Discord server using a Guild Install invitation.
