import { randomUUID } from 'node:crypto';
import { random, snowflake } from '../policy.js';
import { check } from './youtube.js';
const limits = {
  maxSeconds: [10, 7200],
  maxQueue: [1, 150],
  maxUser: [1, 50],
  cooldown: [0, 3600],
  votes: [1, 100],
  opacity: [10, 100],
  scale: [50, 200],
};
const lists = ['blockSongs', 'blockUsers', 'blockChannels', 'moderators', 'commands'];
export const defaults = () => ({
  profile: '',
  monitor: false,
  tiktok: false,
  discord: false,
  channel: '',
  notice: false,
  web: true,
  links: true,
  plain: true,
  commands: ['!sr', '!play'],
  maxSeconds: 600,
  maxQueue: 40,
  maxUser: 3,
  cooldown: 30,
  duplicates: true,
  blockSongs: [],
  blockChannels: [],
  blockUsers: [],
  moderators: [],
  modSkip: true,
  approval: false,
  autoplay: true,
  voting: false,
  votes: 3,
  fallback: '',
  private: true,
  color: '#e23856',
  opacity: 90,
  scale: 100,
  lang: 'pl',
  region: 'PL',
});
export function init(guild, name) {
  check(typeof name === 'string' && name.trim() && name.length <= 54);
  return {
    id: randomUUID(),
    guild,
    name: name.trim(),
    revision: 0,
    version: 0,
    invite: random(),
    overlay: random(),
    pass: '',
    config: defaults(),
    queue: [],
    pending: [],
    history: [],
    lists: [],
    current: null,
    playing: false,
    offset: 0,
    anchor: 0,
    voters: [],
    cursor: 0,
    requests: {},
    lastBroadcast: '',
    recent: [],
    stats: {
      web: 0,
      discord: 0,
      tiktok: 0,
      played: 0,
      skipped: 0,
      chat: 0,
      gift: 0,
      follow: 0,
      share: 0,
      member: 0,
      like: 0,
      subscribe: 0,
    },
  };
}
export function settings(r, input, channels, all) {
  check(input && typeof input === 'object' && !Array.isArray(input));
  const c = { ...r.config };
  for (const [k, v] of Object.entries(input)) {
    check(Object.hasOwn(c, k) && typeof c[k] === typeof v);
    if (lists.includes(k)) {
      check(
        Array.isArray(v) &&
          v.length <= (k === 'commands' ? 10 : 100) &&
          v.every((x) => typeof x === 'string' && x.trim() && x.length <= 100)
      );
      c[k] = [...new Set(v.map((x) => x.trim().toLowerCase()))];
    } else {
      if (limits[k]) check(Number.isInteger(v) && v >= limits[k][0] && v <= limits[k][1]);
      c[k] = v;
    }
  }
  c.profile = c.profile.trim().replace(/^@/, '').toLowerCase();
  check((!c.profile && !c.monitor) || /^[\w.]{2,24}$/.test(c.profile));
  check(
    c.commands.length && c.commands.every((s) => /^[^\s/]{1,20}$/u.test(s)) && c.moderators.every(snowflake)
  );
  check(/^[A-Z]{2}$/.test(c.region) && ['pl', 'en'].includes(c.lang) && /^#[0-9a-f]{6}$/i.test(c.color));
  check(!c.fallback || r.lists.some((l) => l.id === c.fallback && l.tracks.length));
  check(!c.channel || snowflake(c.channel));
  if (c.discord) {
    check(
      channels.some((x) => x.id === c.channel),
      'channel'
    );
    check(
      !all.some((x) => x !== r && x.guild === r.guild && x.config.discord && x.config.channel === c.channel),
      'conflict'
    );
  }
  if (c.monitor)
    check(
      !all.some((x) => x !== r && x.guild === r.guild && x.config.monitor && x.config.profile === c.profile),
      'conflict'
    );
  return c;
}
export function parse(text, c, discord = false) {
  const s = text.trim(),
    lower = s.toLowerCase();
  if (discord) {
    if (['kolejka', 'queue', '!queue'].includes(lower)) return { op: 'queue' };
    if (['teraz', 'co gra', 'co gra?', 'now', '!now'].includes(lower)) return { op: 'now' };
    if (['song request', 'song-request', '!songrequest', 'pokój', 'pokoj', 'room', '!room'].includes(lower))
      return { op: 'room' };
  }
  if (lower === '!skip') return { op: 'skip' };
  if (lower === '!vote') return { op: 'vote' };
  const prefix = c.commands.find((p) => lower.startsWith(p + ' '));
  if (prefix) return { op: 'request', q: s.slice(prefix.length).trim() };
  if (
    discord &&
    s &&
    !s.startsWith('!') &&
    !s.startsWith('/') &&
    (/^https?:\/\//i.test(s) ? c.links : c.plain)
  )
    return { op: 'request', q: s };
}
export const position = (r, now = Date.now()) =>
  r.current
    ? Math.min(r.current.duration, r.offset + (r.playing ? Math.max(0, now - r.anchor) / 1000 : 0))
    : 0;
export function allowedSong(c, t) {
  check(t.duration <= c.maxSeconds, 'long');
  check(
    !c.blockSongs.includes(t.video.toLowerCase()) &&
      !c.blockChannels.some((k) => k === t.channel.toLowerCase() || k === t.artist.toLowerCase()),
    'blocked'
  );
}
export function source(r, a) {
  const c = r.config;
  check(c[a.source] || a.admin, 'disabled');
  check(
    !c.blockUsers.some((k) => [a.id, a.name, a.source + ':' + a.id].some((x) => x.toLowerCase() === k)),
    'blocked'
  );
}
export function permit(r, a, now) {
  source(r, a);
  const c = r.config,
    items = [...r.queue, ...r.pending];
  check(items.length < c.maxQueue, 'full');
  if (!a.admin) {
    check(items.filter((t) => t.owner === a.source + ':' + a.id).length < c.maxUser, 'limit');
    check(
      !r.requests[a.source + ':' + a.id] || r.requests[a.source + ':' + a.id] + c.cooldown * 1000 <= now,
      'cooldown'
    );
  }
}
export function enqueue(r, track, a, now = Date.now()) {
  permit(r, a, now);
  const c = r.config;
  allowedSong(c, track);
  // A repeat of the current track is a new entry. Only the host can stack identical requests.
  if (c.duplicates && !a.admin)
    check(![...r.queue, ...r.pending].some((t) => t.video === track.video), 'duplicate');
  const owner = a.source + ':' + a.id;
  const song = { ...track, id: randomUUID(), name: a.name, owner, source: a.source };
  const pending = c.approval && !a.admin;
  r[pending ? 'pending' : 'queue'].push(song);
  r.stats[a.source]++;
  r.requests[owner] = now;
  for (const [k, t] of Object.entries(r.requests)) if (now - t > 3600000) delete r.requests[k];
  if (!pending && !r.current) advance(r, now, false, c.autoplay);
  return { song, pending, position: pending ? null : r.current?.id === song.id ? 0 : r.queue.length };
}
function select(r) {
  while (r.queue.length) {
    const t = r.queue.shift();
    try {
      allowedSong(r.config, t);
      if (!r.config.blockUsers.includes(t.owner?.toLowerCase())) return t;
    } catch {}
  }
  const list = r.lists.find((l) => l.id === r.config.fallback);
  if (list)
    for (let i = 0; i < list.tracks.length; i++) {
      const t = list.tracks[r.cursor++ % list.tracks.length];
      try {
        allowedSong(r.config, t);
        if (t.checked > Date.now() - 29 * 86400000)
          return { ...t, id: randomUUID(), name: list.name, source: 'playlist' };
      } catch {}
    }
  return null;
}
export function advance(r, now = Date.now(), skip = false, play = r.config.autoplay) {
  if (r.current) {
    r.history.unshift({ ...r.current, ended: now, skip });
    r.history.length = Math.min(100, r.history.length);
    r.stats[skip ? 'skipped' : 'played']++;
  }
  r.current = select(r);
  r.playing = !!r.current && play;
  r.offset = 0;
  r.anchor = now;
  r.voters = [];
}
export function tick(r, now) {
  let changed = false;
  // A restart advances across elapsed songs, with bounded catch-up for looping playlists.
  for (let i = 0; r.playing && position(r, now) >= r.current.duration && i < 160; i++) {
    advance(r, i === 159 ? now : r.anchor + (r.current.duration - r.offset) * 1000);
    changed = true;
  }
  return changed;
}
function take(items, id) {
  const i = items.findIndex((t) => t.id === id);
  check(i >= 0, 'stale');
  return items.splice(i, 1)[0];
}
export function control(r, b, a, now = Date.now()) {
  const { op, id } = b;
  if (['skip', 'pause', 'play', 'seek', 'vote'].includes(op)) check((r.current?.id || '') === id, 'stale');
  if (op === 'vote') {
    source(r, a);
    check(r.current && r.config.voting, 'disabled');
    const key = a.source + ':' + a.id;
    check(!r.voters.includes(key), 'voted');
    r.voters.push(key);
    if (r.voters.length >= r.config.votes) advance(r, now, true, true);
    return;
  }
  check(a.admin || a.mod, 'denied');
  switch (op) {
    case 'skip':
      check(r.current, 'empty');
      advance(r, now, true, true);
      break;
    case 'play':
      if (!r.current) advance(r, now, false, true);
      check(r.current, 'empty');
      r.offset = position(r, now);
      r.playing = true;
      r.anchor = now;
      break;
    case 'pause':
      check(r.current, 'empty');
      r.offset = position(r, now);
      r.playing = false;
      r.anchor = now;
      break;
    case 'seek':
      check(r.current && Number.isFinite(b.seconds) && b.seconds >= 0 && b.seconds < r.current.duration);
      r.offset = b.seconds;
      r.anchor = now;
      break;
    case 'approve': {
      const t = take(r.pending, id);
      allowedSong(r.config, t);
      r.queue.push(t);
      if (!r.current) advance(r, now);
      return t;
    }
    case 'reject':
      take(r.pending, id);
      break;
    case 'remove':
      take(r.queue, id);
      break;
    case 'move':
      check(Number.isInteger(b.index) && b.index >= 0 && b.index < r.queue.length);
      r.queue.splice(b.index, 0, take(r.queue, id));
      break;
    default:
      check(false);
  }
}
export function playlistAction(r, b, tracks = []) {
  const l = r.lists.find((x) => x.id === b.id);
  switch (b.op) {
    case 'createList':
    case 'saveList':
    case 'import': {
      check(r.lists.length < 20 && typeof b.name === 'string' && b.name.trim() && b.name.length <= 54);
      const rows = b.op === 'saveList' ? [r.current, ...r.queue].filter(Boolean) : tracks;
      const clean = rows.map(({ video, title, artist, channel, duration, checked }) => ({
        video,
        title,
        artist,
        channel,
        duration,
        checked,
      }));
      r.lists.push({ id: randomUUID(), name: b.name.trim(), tracks: clean });
      break;
    }
    case 'deleteList':
      check(l);
      take(r.lists, l.id);
      if (r.config.fallback === l.id) r.config.fallback = '';
      break;
    case 'append':
      check(l && l.tracks.length < 200 && tracks.length === 1);
      l.tracks.push(tracks[0]);
      break;
    case 'drop':
      check(l && l.tracks[b.index]?.video === b.video && Number.isInteger(b.index));
      l.tracks.splice(b.index, 1);
      if (!l.tracks.length && r.config.fallback === l.id) r.config.fallback = '';
      break;
    case 'enqueueList': {
      check(l && l.tracks.length, 'empty');
      let added = 0;
      for (const t of l.tracks) {
        if (r.queue.length + r.pending.length >= r.config.maxQueue) break;
        try {
          allowedSong(r.config, t);
        } catch {
          continue;
        }
        if (
          t.checked < Date.now() - 29 * 86400000 ||
          (r.config.duplicates && [r.current, ...r.queue, ...r.pending].some((x) => x?.video === t.video))
        )
          continue;
        r.queue.push({ ...t, id: randomUUID(), name: l.name, source: 'playlist' });
        added++;
      }
      check(added, 'empty');
      if (!r.current) advance(r);
      return { added, skipped: l.tracks.length - added };
    }
    default:
      check(false);
  }
}
