import { Client, Events, GatewayIntentBits } from 'discord.js';
import { readConfig } from './config.js';

const { token } = readConfig();
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
client.once(Events.ClientReady, ready => console.log('Bot ready: ' + ready.user.tag));
client.on(Events.Error, () => console.error('Discord client error'));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => { client.destroy(); process.exit(0); });
}
try {
  await client.login(token);
} catch {
  console.error('Discord login failed. Check the token and connectivity.');
  client.destroy();
  process.exitCode = 1;
}
