import { Client, Events, GatewayIntentBits } from 'discord.js';
import { readConfig } from './config.js';
import { inspect } from './inventory.js';

const { token } = readConfig();
const guildId = process.env.DISCORD_GUILD_ID?.trim() || null;
const once = process.argv.includes('--inventory-once');
const client = new Client({ intents: [GatewayIntentBits.Guilds] });
let timer, busy = false, stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  clearInterval(timer);
  client.destroy();
  process.exitCode = code;
}
async function scan() {
  if (busy || stopping) return;
  busy = true;
  try {
    const s = await inspect(client, guildId);
    console.log('Inventory: %d channels, %d roles, %d members', s.channels.length, s.roles.length, s.server.memberCount);
    if (once) stop(0);
  } catch (e) {
    console.error('Discovery failed: ' + (e.message.startsWith('Set DISCORD_GUILD_ID') || e.message === 'Configured guild unavailable' ? e.message : 'check guild access and network'));
    if (once) stop(1);
  } finally { busy = false; }
}
client.once(Events.ClientReady, async ready => {
  console.log('Bot ready: %s; guilds: %d', ready.user.tag, ready.guilds.cache.size);
  await scan();
  if (!once && !stopping) timer = setInterval(scan, 300_000);
});
client.on(Events.Error, () => console.error('Discord client error'));
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => stop(0));
try { await client.login(token); }
catch { console.error('Discord login failed'); stop(1); }
