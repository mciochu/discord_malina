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
// One explicitly requested, read-only guild command. No permissions changes,
// no access to the studio, no requests submitted on behalf of the viewer.
export function songRequestGateway({ guild, allowed }) {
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
      if (
        !permitted(i) ||
        !i.inCachedGuild() ||
        !i.isChatInputCommand() ||
        !registry.accepts(i) ||
        i.user.bot ||
        i.member?.isCommunicationDisabled?.()
      )
        return false;
      try {
        limit(i.user.id, i.channelId);
      } catch {
        await i.reply({ content: 'Panel był niedawno wyświetlany. Spróbuj za chwilę.', flags: 64 });
        return true;
      }
      await i.reply(songRequestPanel());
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
