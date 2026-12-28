import { songRequestGateway, songRequestCommand, songRequestError } from './song-request.js';
import { communityGuild } from '../web/genshin-channels.js';
import { discordLive } from './live/discord.js';
import { liveAnnouncementGateway } from './live/live-announcement-discord.js';
// Isolated, explicit opt-in gateway: no unsolicited channel publishing or event automation,
// role changes, generic message logging, schedulers or administration IPC.
import { Client, Events, GatewayIntentBits, Partials, PermissionFlagsBits as P } from 'discord.js';
import { readConfig } from './config.js';
import { openStore } from './store.js';
import { snowflake } from './policy.js';
import { genshinCommand, streamCommand } from '../web/command-catalog.js';
import { registerGenshin, handleGenshin, forgetGenshin } from './genshin.js';
import { registerStream, handleStream, forgetStream } from './stream-studio.js';

import { startEnkaSync } from './enka-sync.js';
import { communityAction, handleCommunityComponent, publishPartyReply } from './genshin-community.js';
import { roomFor, applyChannels } from '../web/genshin-channels.js';
import { createNatural, canPost } from './natural-live.js';
import { configService, listenConfig, memberDirectory } from './natural-config.js';
const target = process.env.MALINA_COMMAND_GUILD;
if (!snowflake(target)) throw Error('Explicit command guild required');
const { token } = readConfig();
const store = openStore('commands.sqlite');
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
  ],
  partials: [Partials.Message, Partials.Reaction],

  allowedMentions: { parse: [] },
});
const live = discordLive(client,undefined,target,() => mapping);
const songRequest = songRequestGateway({ guild: target });
const notices=liveAnnouncementGateway(client,target);
let mapping, control;
const natural = createNatural({ store, guild: target, config: () => mapping });
const host = {
  preview: false,
  refreshPoll: () => natural.refreshPoll(client),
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
  live.close();
  await notices.stop();
  natural.close();
  control?.close();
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
    await songRequest.register(guild, before);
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
    if (target === communityGuild) {
      const c = after.find(
        (c) =>
          c.name === songRequestCommand.name &&
          c.applicationId === client.user.id &&
          c.guildId === target &&
          c.type === 1
      );
      if (c?.description !== songRequestCommand.description || c.options?.length)
        throw Error('Registration not verified: songrequest');
      console.log('Registered /songrequest (viewer link)');
    }
    const service = configService(
      store,
      target,
      (id) => canPost(guild.channels.cache.get(id)),
      (next) => {
        mapping = next;
        applyChannels(next.channels);
      }
    );
    control = await listenConfig(
      service,
      undefined,
      async (actor) => {
        const member = await guild.members.fetch({ user: actor, force: true }).catch(() => null);
        return (
          member && !member.user.bot && (actor === guild.ownerId || member.permissions.has(P.Administrator))
        );
      },
      memberDirectory(guild)
    );
    console.log(
      'Chat channels ready:',
      Object.entries(mapping.channels)
        .filter(([k, id]) => id && canPost(guild.channels.cache.get(id)))
        .map(([k]) => k)
        .join(', ')
    );
    ready = true;
    live.start();
    notices.start();
    console.log('COMMAND ONLY READY — no unsolicited channel posts');
  } catch (e) {
    console.error('Command registration failed:', e.code ?? e.message);
    await stop(1);
  }
}
client.once(Events.ClientReady, register);
client.on(Events.GuildDelete, (g) => {
  if (g.id === target) {
    void notices.stop();
    forgetGenshin(target);
    forgetStream(target);
    songRequest.forget();
    ready = false;
  }
});
client.on(Events.InteractionCreate, async (i) => {
  if (
    ready &&
    !stopping &&
    (await songRequest.interaction(i).catch((e) => {
      songRequestError(e);
      return true;
    }))
  )
    return;
  if (ready && !stopping && (await live.interaction(i).catch(() => true))) return;
  if (!ready || stopping || i.applicationId !== client.user.id || i.guildId !== target || !i.inCachedGuild())
    return;
  if (i.isButton() || i.isModalSubmit() || i.isStringSelectMenu()) {
    if (!(await natural.component(i))) await handleCommunityComponent(i, store);
    return;
  }
  if (!i.isChatInputCommand()) return;
  if (i.commandName === 'genshin')
    await handleGenshin(i, host, store, { communityAction, publishPartyReply, roomFor });
  if (i.commandName === 'stream') await handleStream(i, host, store);
});
client.on(Events.MessageCreate, (m) => {
  if (ready && !stopping) {
    // Observe receipt order even if SR or LIVE consumes this message or awaits I/O.
    natural.observe(m);
    songRequest
      .message(m)
      .then((handled) => handled || live.message(m))
      .then((handled) => handled || natural.message(m))
      .catch(() => console.error('Natural response unavailable'));
  }
});
client.on(Events.MessageReactionAdd, (r, user) => {
  if (ready && !stopping) natural.reaction(r, user).catch(() => {});
});
client.on(Events.Error, () => console.error('Command gateway connection error'));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop(0));
try {
  startEnkaSync();
  await client.login(token);
} catch {
  console.error('Command gateway login failed');
  await stop(1);
}
