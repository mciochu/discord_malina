// Isolated, explicit opt-in gateway: no unsolicited channel publishing or event automation,
// role changes, generic message logging, schedulers or administration IPC.
import { Client, Events, GatewayIntentBits } from 'discord.js';
import { readConfig } from './config.js';
import { openStore } from './store.js';
import { snowflake } from './policy.js';
import { genshinCommand, streamCommand } from '../web/command-catalog.js';
import { registerGenshin, handleGenshin, forgetGenshin } from './genshin.js';
import { registerStream, handleStream, forgetStream } from './stream-studio.js';

import { communityAction, handleCommunityComponent, bindPartyMessage } from './genshin-community.js';
import { roomFor } from '../web/genshin-channels.js';
import { offerUid } from './genshin-tools.js';
import { handleQuizText } from './genshin-quiz-live.js';
const target = process.env.MALINA_COMMAND_GUILD;
if (!snowflake(target)) throw Error('Explicit command guild required');
const { token } = readConfig();
const store = openStore('commands.sqlite');
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
  allowedMentions: { parse: [] },
});
const host = {
  preview: false,
  configured: (g) =>
    g === target
      ? [
          { id: 'genshin', enabled: true },
          { id: 'stream-studio', enabled: true },
        ]
      : [],
};
let stopping = false,
  ready = false;
async function stop(code) {
  if (stopping) return;
  stopping = true;
  ready = false;
  await client.destroy();
  store.close();
  process.exitCode = code;
}
async function register() {
  if (stopping || ready) return;
  try {
    const guild = client.guilds.cache.get(target);
    if (!guild?.available) throw Error('Target guild unavailable');
    const before = await guild.commands.fetch();
    await registerGenshin(guild, before);
    await registerStream(guild, before);
    const after = await guild.commands.fetch();
    for (const def of [genshinCommand, streamCommand]) {
      const { name } = def,
        count = def.options.length;
      const c = after.find(
        (c) => c.name === name && c.applicationId === client.user.id && c.guildId === target && c.type === 1
      );
      if (
        c?.description !== def.description ||
        c?.options?.length !== count ||
        !c.options.every((o, j) => o.type === 1 && o.name === def.options[j].name)
      )
        throw Error('Registration not verified: ' + name);
      console.log('Registered /' + name + ' (' + count + ' subcommands)');
    }
    ready = true;
    console.log('COMMAND ONLY READY — no unsolicited channel posts');
  } catch (e) {
    console.error('Command registration failed:', e.code ?? e.message);
    await stop(1);
  }
}
client.once(Events.ClientReady, register);
client.on(Events.GuildDelete, (g) => {
  if (g.id === target) {
    forgetGenshin(target);
    forgetStream(target);
    ready = false;
  }
});
client.on(Events.InteractionCreate, async (i) => {
  if (!ready || stopping || i.applicationId !== client.user.id || i.guildId !== target || !i.inCachedGuild())
    return;
  if (i.isButton() || i.isModalSubmit() || i.isStringSelectMenu()) {
    await handleCommunityComponent(i, store);
    return;
  }
  if (!i.isChatInputCommand()) return;
  if (i.commandName === 'genshin')
    await handleGenshin(i, host, store, { communityAction, bindPartyMessage, roomFor });
  if (i.commandName === 'stream') await handleStream(i, host, store);
});
// Only exact answers on the designated Genshin channel during a user-started quiz.
client.on(Events.MessageCreate, (m) => {
  if (!ready || stopping || m.guildId !== target) return;
  const key = roomFor(m.guildId, m.channelId)?.key;
  if (key === 'genshin') handleQuizText(m, store).catch(() => console.error('Quiz answer failed'));
  if (key === 'uid') offerUid(m, store).catch(() => {});
});
client.on(Events.Error, () => console.error('Command gateway connection error'));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop(0));
try {
  await client.login(token);
} catch {
  console.error('Command gateway login failed');
  await stop(1);
}
