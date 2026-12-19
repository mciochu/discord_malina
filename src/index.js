import { Client, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { mkdirSync } from 'node:fs';
import { readConfig } from './config.js';
import { inspect } from './inventory.js';
import { ModuleHost } from './module-host.js';
import { openStore } from './store.js';
import { Expiring, LoginCodes } from './policy.js';
import { administrator, operations } from './operations.js';
import { serveBot } from './ipc.js';

process.umask(0o077);
mkdirSync('data', { recursive: true, mode: 0o700 });
const { token } = readConfig();
const client = new Client({ intents: [GatewayIntentBits.Guilds], allowedMentions: { parse: [] } });
const store = openStore();
const host = new ModuleHost(client, store);
const codes = new LoginCodes();
const limits = new Expiring();
const timers = [];
let server,
  stopping = false;

async function stop(code) {
  if (stopping) return;
  stopping = true;
  timers.forEach(clearInterval);
  server?.close();
  await client.destroy();
  store.close();
  process.exitCode = code;
}
const command = {
  name: 'malina',
  description: 'Pobierz prywatny kod do panelu tego serwera',
  defaultMemberPermissions: PermissionFlagsBits.Administrator,
};
async function register(guild) {
  try {
    if (!guild.available || !process.env.PUBLIC_ORIGIN) return;
    const commands = await guild.commands.fetch();
    const old = commands.find((c) => c.name === command.name);
    if (!old) await guild.commands.create(command);
    else if (old.description !== command.description) console.warn('Existing command name is in use');
  } catch {
    console.error('Panel command unavailable');
  }
}
client.on(Events.InteractionCreate, async (interaction) => {
  if (
    !process.env.PUBLIC_ORIGIN ||
    !interaction.isChatInputCommand() ||
    interaction.commandName !== command.name ||
    !interaction.inCachedGuild()
  )
    return;
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const actor = interaction.user.id;
    limits.hit(actor, 5);
    await administrator(interaction.guild, actor);
    const app = await client.application.fetch().catch(() => null);
    const code = codes.issue({
      actor,
      guild: interaction.guildId,
      username: interaction.user.username,
      owner: (app?.owner?.ownerId ?? app?.owner?.id) === actor,
    });
    const origin = process.env.PUBLIC_ORIGIN;
    await interaction.editReply(
      'Panel Maliny • ' +
        origin +
        '\nJednorazowy kod na 90 sekund: \x60' +
        code +
        '\x60\nWpisz go tylko na tej stronie. Nie udostępniaj kodu nikomu.'
    );
  } catch {
    if (interaction.deferred)
      await interaction
        .editReply('Nie można wydać kodu. Sprawdź uprawnienia administratora lub spróbuj później.')
        .catch(() => {});
  }
});
client.on(Events.GuildCreate, register);
client.on(Events.GuildDelete, (g) => host.invalidate(g.id));
for (const type of ['channelCreate', 'channelDelete', 'roleCreate', 'roleDelete'])
  client.on(type, (item) => host.event(type, item).catch(() => console.error('Event failed')));
client.once(Events.ClientReady, async (ready) => {
  try {
    console.log('Bot ready. Guilds:', ready.guilds.cache.size);
    if (process.argv.includes('--inventory-once')) {
      const s = await inspect(client, process.env.DISCORD_GUILD_ID || null);
      console.log('Inventory:', s.channels.length, s.roles.length);
      return stop(0);
    }
    await host.tick();
    server = serveBot(operations(client, host, store, codes));
    const backup = () => store.snapshot().catch(() => console.error('Backup failed'));
    await backup();
    timers.push(
      setInterval(() => host.tick(), 10000),
      setInterval(backup, 86400000),
      setInterval(() => {
        codes.codes.prune();
        codes.active.prune();
        limits.prune();
      }, 60000)
    );
    if (process.env.PUBLIC_ORIGIN) for (const guild of ready.guilds.cache.values()) await register(guild);
  } catch {
    console.error('Bot startup failed');
    await stop(1);
  }
});
client.on(Events.Error, () => console.error('Discord connection error'));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop(0));
try {
  await client.login(token);
} catch {
  console.error('Login failed');
  await stop(1);
}
