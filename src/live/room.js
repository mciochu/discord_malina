import { randomUUID } from 'node:crypto';
import { random, snowflake } from '../policy.js';
import { check, MAX_PLAYLIST_TRACKS } from './youtube.js';
export const MAX_BULK_QUEUE = MAX_PLAYLIST_TRACKS;
const limits = {
  maxSeconds: [10, 7200],
  maxQueue: [1, 150],
  maxUser: [1, 50],
  cooldown: [0, 3600],
  votes: [1, 100],
  opacity: [10, 100],
  scale: [50, 200],
  motionSpeed: [50, 200],
  rounding: [0, 24],
  spacing: [0, 12],
  alertSeconds: [4, 15],
};
const lists = [
  'blockSongs',
  'blockUsers',
  'blockChannels',
  'moderators',
  'hosts',
  'tiktokModerators',
  'commands',
];
export const defaults = () => ({
  profile: '',
  tiktok: false,
  autoChat: false,
  rankDiscord: false,
  linkDiscord: false,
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
  hosts: [],
  tiktokModerators: [],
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
  motion: true,
  motionSpeed: 100,
  font: 'classic',
  rounding: 10,
  spacing: 6,
  alertSeconds: 7,
  compact: false,
  showProgress: true,
  showSource: true,
  showEta: true,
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
  const c = { ...defaults(), ...r.config };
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
  check(!c.profile || /^[\w.]{2,24}$/.test(c.profile));
  check(
    c.commands.length &&
      c.commands.every((s) => /^[^\s/]{1,20}$/u.test(s)) &&
      c.moderators.every(snowflake) &&
      c.hosts.every(snowflake) &&
      c.tiktokModerators.every((x) => /^\d{1,32}$/.test(x))
  );
  check(/^[A-Z]{2}$/.test(c.region) && ['pl', 'en'].includes(c.lang) && /^#[0-9a-f]{6}$/i.test(c.color));
  check(['classic', 'modern', 'mono'].includes(c.font));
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
  return c;
}
// The LIVE adapter runs before natural conversation. A mapped conversation
// must not treat a human's ordinary message as a song or short queue command.
export function sharedConversationChannel(mapping, id) {
  if (!id || !mapping) return false;
  return Object.entries(mapping.channels ?? {}).some(([key, channel]) =>
    channel === id && (key === 'stream' ? mapping.stream : mapping.genshin)
  ) || !!(mapping.brain && (mapping.brainChannel || mapping.channels?.genshin) === id);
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
export function allowedSong(c, t, durationExempt = false) {
  check(
    Number.isFinite(t.duration) && t.duration > 0 && (durationExempt || t.duration <= c.maxSeconds),
    'long'
  );
  check(
    !c.blockSongs.includes(t.video.toLowerCase()) &&
      !c.blockChannels.some((k) => k === t.channel.toLowerCase() || k === t.artist.toLowerCase()),
    'blocked'
  );
}
// A web music operator is authenticated separately from audience sessions.
const staffRequest = (a) => a.admin || (a.source === 'web' && a.mod);
export function source(r, a) {
  const c = r.config;
  check(c[a.source] || staffRequest(a), 'disabled');
  check(!blockedUser(c, a.source + ':' + a.id, a.name), 'blocked');
}
// Discord login on the website and Discord chat represent the same account.
// Preserve stored source labels and support old keys without a database migration.
export const accountKey = (key) => String(key ?? '').replace(/^(?:web|discord):/, 'discord:');
export function blockedUser(c, owner, name) {
  if (!owner) return false;
  const key = String(owner).toLowerCase(),
    split = key.indexOf(':');
  const id = split < 0 ? key : key.slice(split + 1);
  return c.blockUsers.some(
    (k) => k === id || k === String(name || '').toLowerCase() || accountKey(k) === accountKey(key)
  );
}
export function blockedTrack(c, t) {
  return (
    c.blockSongs.includes(t.video.toLowerCase()) ||
    c.blockChannels.some((k) => k === t.channel.toLowerCase() || k === t.artist.toLowerCase()) ||
    blockedUser(c, t.owner, t.name)
  );
}

export function estimate(r, id, now = Date.now()) {
  if (r.current?.id === id) return { position: 0, waitSeconds: 0, waitingPaused: !r.playing };
  const i = r.queue.findIndex((t) => t.id === id);
  if (i < 0) return { position: null, waitSeconds: null, waitingPaused: false };
  const left = r.current ? Math.max(0, r.current.duration - position(r, now)) : 0;
  return {
    position: i + 1,
    waitSeconds: Math.ceil(left + r.queue.slice(0, i).reduce((sum, t) => sum + t.duration, 0)),
    waitingPaused: !!r.current && !r.playing,
  };
}
export function permit(r, a, now) {
  source(r, a);
  const c = r.config,
    items = [...r.queue, ...r.pending];
  check(items.length < c.maxQueue, 'full');
  if (!staffRequest(a)) {
    const key = accountKey(a.source + ':' + a.id);
    check(items.filter((t) => accountKey(t.owner) === key).length < c.maxUser, 'limit');
    const last = Object.entries(r.requests).reduce(
      (n, [k, t]) => (accountKey(k) === key ? Math.max(n, t) : n),
      -Infinity
    );
    check(last + c.cooldown * 1000 <= now, 'cooldown');
  }
}
// Assigned music privileges belong to a verified Discord account, not its display
// name or a browser-supplied role. They never authorize other studio operations.
export function musicStaff(r, a) {
  return (
    ['web', 'discord'].includes(a.source) &&
    (a.admin === true ||
      a.mod === true ||
      r.config.hosts.includes(a.id) ||
      r.config.moderators.includes(a.id))
  );
}
export function longTrackPrivilege(r, a) {
  return musicStaff(r, a) || (['web', 'discord'].includes(a.source) && a.longTracks === true);
}
export function enqueue(r, track, a, now = Date.now()) {
  permit(r, a, now);
  const c = r.config;
  const durationExempt = track.duration > c.maxSeconds && longTrackPrivilege(r, a);
  allowedSong(c, track, durationExempt);
  // A repeat of the current track is a new entry. Only the host can stack identical requests.
  if (c.duplicates && !staffRequest(a))
    check(![...r.queue, ...r.pending].some((t) => t.video === track.video), 'duplicate');
  const owner = a.source + ':' + a.id;
  const song = { ...track, id: randomUUID(), name: a.name, owner, source: a.source, durationExempt };
  const pending = c.approval && !staffRequest(a);
  r[pending ? 'pending' : 'queue'].push(song);
  r.stats[a.source]++;
  r.requests[owner] = now;
  for (const [k, t] of Object.entries(r.requests)) if (now - t > 3600000) delete r.requests[k];
  if (!pending && !r.current) advance(r, now, false, c.autoplay);
  return { song, pending, ...estimate(r, song.id, now) };
}
function select(r) {
  while (r.queue.length) {
    const t = r.queue.shift();
    try {
      allowedSong(r.config, t, t.durationExempt === true);
      if (!blockedUser(r.config, t.owner, t.name)) return t;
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
    const key = accountKey(a.source + ':' + a.id);
    const voters = new Set(r.voters.map(accountKey));
    check(!voters.has(key), 'voted');
    voters.add(key);
    r.voters = [...voters];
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
      check(b.duration === undefined || b.duration === r.current?.duration, 'stale');
      check(r.current && Number.isFinite(b.seconds) && b.seconds >= 0 && b.seconds < r.current.duration);
      r.offset = b.seconds;
      r.anchor = now;
      break;
    case 'approve': {
      const t = take(r.pending, id);
      allowedSong(r.config, t, t.durationExempt === true);
      check(!blockedUser(r.config, t.owner, t.name), 'blocked');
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
// Shared atomic bulk enqueue for the saved library and explicit playlist requests.
export function enqueuePlaylist(r, tracks, a, now = Date.now()) {
  check(Array.isArray(tracks) && tracks.length <= MAX_PLAYLIST_TRACKS, 'playlistTooLarge');
  const fromLibrary = a.source === 'playlist';
  if (!fromLibrary) {
    check(musicStaff(r, a), 'playlistStaff');
    source(r, a);
  }
  const eligible = [],
    skipped = { blocked: 0, unavailable: 0 };
  for (const t of tracks) {
    if (!Number.isFinite(t.checked) || t.checked < now - 29 * 86400000) {
      skipped.unavailable++;
      continue;
    }
    try {
      allowedSong(r.config, t, true);
    } catch (e) {
      if (e.live === 'blocked') skipped.blocked++;
      else skipped.unavailable++;
      continue;
    }
    eligible.push(t);
  }
  check(eligible.length, skipped.blocked ? 'blocked' : 'unavailable');
  check(r.queue.length + r.pending.length + eligible.length <= MAX_BULK_QUEUE, 'bulkQueueFull');
  for (const t of eligible) {
    const song = { ...t, id: randomUUID(), name: a.name, source: a.source, durationExempt: true };
    if (!fromLibrary) song.owner = a.source + ':' + a.id;
    r.queue.push(song);
  }
  if (!fromLibrary) {
    r.stats[a.source] += eligible.length;
    r.requests[a.source + ':' + a.id] = now;
    for (const [k, t] of Object.entries(r.requests)) if (now - t > 3600000) delete r.requests[k];
  }
  if (!r.current) advance(r, now, false, r.config.autoplay);
  return { added: eligible.length, skipped: skipped.blocked + skipped.unavailable, ...skipped };
}
export function playlistAction(r, b, tracks = []) {
  const l = r.lists.find((x) => x.id === b.id);
  switch (b.op) {
    case 'createList':
    case 'saveList':
    case 'import': {
      check(r.lists.length < 20 && typeof b.name === 'string' && b.name.trim() && b.name.length <= 54);
      const rows = b.op === 'saveList' ? [r.current, ...r.queue].filter(Boolean) : tracks;
      check(rows.length <= MAX_PLAYLIST_TRACKS, 'playlistTooLarge');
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
      check(l && l.tracks.length < MAX_PLAYLIST_TRACKS && tracks.length === 1);
      l.tracks.push(tracks[0]);
      break;
    case 'drop':
      check(l && l.tracks[b.index]?.video === b.video && Number.isInteger(b.index));
      l.tracks.splice(b.index, 1);
      if (!l.tracks.length && r.config.fallback === l.id) r.config.fallback = '';
      break;
    case 'enqueueList': {
      check(l && l.tracks.length, 'empty');
      if (b.whole === true) return enqueuePlaylist(r, l.tracks, { source: 'playlist', name: l.name });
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
