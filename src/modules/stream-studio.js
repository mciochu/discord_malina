import { exact, requireThat, snowflake } from '../policy.js';
import { openStream, closeStream, startPoll, streamState } from '../stream-studio.js';
import { PermissionFlagsBits as P, ChannelType as T } from 'discord.js';
export async function action({ guild, input, store, access, actor }) {
  const g = guild.id;
  if (input.action === 'access') {
    exact(input, ['action', 'role']);
    requireThat(input.role === null || (snowflake(input.role) && input.role !== g));
    if (input.role !== null) {
      const role = await guild.roles.fetch(input.role);
      requireThat(role && role.guild.id === g && !role.managed, 403);
    }
    store.put(g, 'stream-studio', 'access', { role: input.role });
    return 'Zapisano rolę streamera';
  }
  if (input.action === 'configure') {
    exact(input, ['action', 'handle', 'channel', 'autoLive']);
    requireThat(typeof input.autoLive === 'boolean' && (!input.autoLive || input.channel !== null));
    requireThat(typeof input.handle === 'string' && /^[A-Za-z0-9_.]{2,24}$/.test(input.handle));
    if (input.channel !== null) {
      const c = await access.get(input.channel, P.SendMessages);
      requireThat([T.GuildText, T.GuildAnnouncement].includes(c.type), 403);
    }
    store.put(g, 'stream-studio', 'config', {
      handle: input.handle,
      channel: input.channel,
      autoLive: input.autoLive,
      actor,
    });
    return 'Zapisano studio';
  }
  if (
    input.action === 'start' ||
    input.action === 'end' ||
    input.action === 'poll-close' ||
    input.action === 'announce'
  ) {
    exact(input, ['action']);
    if (input.action === 'start') {
      openStream(store, g);
      return 'Rozpoczęto sesję studia';
    }
    if (input.action === 'end') {
      closeStream(store, g);
      return 'Zakończono sesję studia';
    }
    if (input.action === 'announce') {
      const cfg = store.get(g, 'stream-studio', 'config'),
        s = streamState(store, g);
      requireThat(
        cfg?.channel && s?.active && !['claimed', 'sent', 'uncertain'].includes(s.announcement),
        409
      );
      const c = await access.get(cfg.channel, P.SendMessages);
      requireThat([T.GuildText, T.GuildAnnouncement].includes(c.type), 403);
      store.put(g, 'stream-studio', 'session', { ...s, announcement: 'claimed' });
      try {
        await c.send({
          content: '🔴 Sesja streama rozpoczęta! https://www.tiktok.com/@' + cfg.handle + '/live',
          allowedMentions: { parse: [] },
          flags: 4,
        });
      } catch (e) {
        const cur = streamState(store, g);
        if (cur?.id === s.id) store.put(g, 'stream-studio', 'session', { ...cur, announcement: 'uncertain' });
        throw e;
      }
      const cur = streamState(store, g);
      if (cur?.id === s.id) store.put(g, 'stream-studio', 'session', { ...cur, announcement: 'sent' });
      return 'Opublikowano ręczne ogłoszenie';
    }
    const s = streamState(store, g);
    requireThat(s?.active && s.poll?.active, 409);
    s.poll.active = false;
    delete s.poll.voters;
    store.put(g, 'stream-studio', 'session', s);
    return 'Zamknięto głosowanie';
  }
  if (input.action === 'poll') {
    exact(input, ['action', 'question', 'options']);
    startPoll(store, g, input.question, input.options);
    return 'Uruchomiono głosowanie';
  }
  exact(input, ['action', 'label']);
  requireThat(
    input.action === 'marker' &&
      typeof input.label === 'string' &&
      input.label.trim() &&
      input.label.length <= 100
  );
  const s = streamState(store, g);
  requireThat(s?.active && s.markers.length < 100, 409);
  s.markers.push({ label: input.label.trim(), offset: Math.floor((Date.now() - s.started) / 1000) });
  store.put(g, 'stream-studio', 'session', s);
  return 'Zapisano znacznik klipu';
}
