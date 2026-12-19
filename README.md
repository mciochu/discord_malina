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

## Platforma Malina (VPS Tawerna)
- Panel administracyjny: `http://127.0.0.1:8787`, wyłącznie przez tunel SSH. Nie wystawiać do internetu bez HTTPS i uwierzytelniania.
- Z komputera: `ssh -N -L 8787:127.0.0.1:8787 ubuntu@147.135.210.145`, następnie otwórz panel w przeglądarce.
- Kod źródłowy: GitHub `main`. Usługa malina-deploy.timer sprawdza aktualizacje co ok. 60 sekund; deploy pobiera commit, instaluje zależności w osobnym katalogu, uruchamia testy, następnie atomowo przełącza aktywne wydanie. Nie zmienia lokalnego checkoutu.
- Moduły: `src/modules/manifest.json` + `src/modules/<id>.js`, eksport `async run({client,guildId})`. Bez efektów ubocznych podczas importu i bez własnych stałych timerów/listenerów. Host sprawdza nowe wydanie co 10 sekund; moduły działają według manifestu. Obecnie obsługuje zadania okresowe, nie dynamiczną rejestrację komend Discord.
- Zmiana rdzenia, skryptów wdrożeniowych i usług wymaga osobnego kontrolowanego wdrożenia. Nie ma gwarancji zero downtime dla aktualizacji rdzenia, systemu lub awarii Discorda.
- Panel i moduły aktualizują się bez restartu połączenia z Discordem. Dane i ustawienia pozostają w lokalnym katalogu `data/`; nie trafiają do repozytorium. Zachowywane są dwa ostatnie wydania; rollback ręczny przez administratora (należy również wstrzymać timer).
- Testy: `npm run verify`. Status: `systemctl status discord-bot malina-dashboard malina-deploy.timer`. Logi: `journalctl -u malina-deploy`.
