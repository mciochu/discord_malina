import { ChannelType, PermissionFlagsBits as P } from 'discord.js';
import { Expiring } from './policy.js';
import { slashRegistry } from './slash-registry.js';
import { communityGuild } from '../web/genshin-channels.js';
import { songRequestUrl, songRequestDescription, fold } from '../web/natural.js';

export const songRequestCommand = {
  name: 'songrequest',
  description: 'Otwórz Song Request i dodaj piosenkę do kolejki streama',
  type: 1,
};
export function songRequestPanel() {
  return {
    allowedMentions: { parse: [], repliedUser: false },
    embeds: [
      {
        color: 0xe23856,
        title: '🎵 Malina LIVE • Song Request',
        description: songRequestDescription,
        footer: { text: 'Na czacie LIVE lub kanale muzycznym: np. !sr tytuł lub link (jeśli włączone).' },
      },
    ],
    components: [
      {
        type: 1,
        components: [
          {
            type: 2,
            style: 5,
            label: 'Dodaj piosenkę / Zobacz kolejkę',
            url: songRequestUrl,
          },
        ],
      },
    ],
  };
}
// Public viewer cards may be posted in announcement, text, voice/stage
// text chat and writable threads. Never create a thread or alter permissions.
const publicTypes = new Set([
  ChannelType.GuildText,
  ChannelType.GuildAnnouncement,
  ChannelType.GuildVoice,
  ChannelType.GuildStageVoice,
  ChannelType.AnnouncementThread,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
]);
const threadTypes = new Set([
  ChannelType.AnnouncementThread,
  ChannelType.PublicThread,
  ChannelType.PrivateThread,
]);
function publicPermissions(channel, permissions, history = false) {
  if (!channel || !publicTypes.has(channel.type) || channel.archived || channel.locked) return false;
  const required = [
    P.ViewChannel,
    P.EmbedLinks,
    threadTypes.has(channel.type) ? P.SendMessagesInThreads : P.SendMessages,
  ];
  if (history) required.push(P.ReadMessageHistory);
  return !!permissions?.has(required);
}
export function canPostSongRequest(channel) {
  const me = channel?.guild?.members.me;
  return !!me && publicPermissions(channel, channel.permissionsFor(me), true);
}
export function canShareSongRequest(i, allowed = canPostSongRequest) {
  // The actual interaction permission snapshot is authoritative even when
  // the bot's channel/member cache is stale. No administrator-only gate.
  if (i.appPermissions && i.channel) {
    return publicPermissions(i.channel, i.appPermissions);
  }
  return allowed(i.channel);
}
// Slash responses are not ordinary channel messages. Even if a public
// embed is unavailable, acknowledge the user's request privately. Never
// change channel permissions or send a message elsewhere.
export async function replySongRequest(i, allowed) {
  let publicCard = false;
  try {
    publicCard = !!canShareSongRequest(i, allowed);
  } catch {}
  const privateLink = {
    content: 'Song Request: ' + songRequestUrl,
    flags: 64,
    allowedMentions: { parse: [] },
    components: songRequestPanel().components,
  };
  try {
    await i.reply(publicCard ? songRequestPanel() : privateLink);
  } catch (e) {
    // Do not retry expired or already acknowledged interactions. Retry only
    // definite rejection before acknowledgement, without embeds.
    if (publicCard && !i.replied && !i.deferred && [50001, 50013, 50035].includes(Number(e?.code))) {
      await i.reply(privateLink);
    } else throw e;
  }
}
export function songRequestError(e) {
  const code = Number(e?.code);
  console.warn('Song Request interaction failed:', Number.isInteger(code) ? code : 'internal');
}
// One explicitly requested, read-only guild command. No permissions changes,
// no access to the studio, no requests submitted on behalf of the viewer.
export function songRequestGateway({ guild, allowed = canPostSongRequest }) {
  const registry = slashRegistry(songRequestCommand, songRequestCommand.description);
  const seen = new Expiring(2000),
    limits = new Expiring(2000);
  function permitted(m) {
    return guild === communityGuild && m.guildId === guild && allowed(m.channel);
  }
  function limit(user, channel) {
    limits.hit('u:' + user, 3, 30000);
    limits.hit('c:' + channel, 8, 30000);
  }
  return {
    async register(g, commands) {
      if (guild === communityGuild && g.id === guild) await registry.register(g, commands);
    },
    forget() {
      registry.forget(guild);
    },
    async interaction(i) {
      const application = i.client?.user?.id ?? i.guild?.client?.user?.id;
      if (
        guild !== communityGuild ||
        i.guildId !== guild ||
        !application ||
        i.applicationId !== application ||
        !i.isChatInputCommand() ||
        i.commandName !== songRequestCommand.name
      )
        return false;
      // This is our own explicit viewer command. All branches acknowledge it,
      // including a stale registration or an uncached channel.
      if (!registry.accepts(i) && i.inCachedGuild()) {
        await i.reply({
          content: 'Odśwież listę komend i wybierz /songrequest ponownie. Strona: ' + songRequestUrl,
          components: songRequestPanel().components,
          flags: 64,
          allowedMentions: { parse: [] },
        });
        return true;
      }
      if (i.user?.bot || i.member?.isCommunicationDisabled?.()) {
        await i.reply({ content: 'Nie można teraz użyć tej komendy.', flags: 64 });
        return true;
      }
      try {
        limit(i.user.id, i.channelId);
      } catch {
        await i.reply({
          content: 'Panel był niedawno wyświetlany. Strona: ' + songRequestUrl,
          flags: 64,
          allowedMentions: { parse: [] },
        });
        return true;
      }
      await replySongRequest(i, allowed);
      return true;
    },
    async message(m) {
      if (
        !permitted(m) ||
        !m.id ||
        !m.author?.id ||
        m.author.bot ||
        m.webhookId ||
        m.system ||
        m.author.system ||
        m.member?.isCommunicationDisabled?.() ||
        typeof m.content !== 'string' ||
        m.content.length > 32 ||
        !/^!song[ -]?request$/.test(fold(m.content))
      )
        return false;
      if (seen.get(m.id)) return true;
      try {
        seen.set(m.id, true, 60000);
        limit(m.author.id, m.channelId);
        await m.reply(songRequestPanel());
      } catch {
        /* No spam or fallthrough into the music search on rate limit. */
      }
      return true;
    },
  };
}
