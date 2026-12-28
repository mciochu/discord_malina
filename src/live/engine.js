import { createHash, createHmac } from 'node:crypto';
export function overlayToken(r, kind) {
  return createHmac('sha256', r.overlay)
    .update(r.id + '/' + kind)
    .digest('base64url');
}
import { refreshTracks, updateTracks } from './refresh.js';
import { communityGuild } from '../../web/genshin-channels.js';
import { Expiring, random } from '../policy.js';
import { check, youtube, identify, playlistLink } from './youtube.js';
import {
  init,
  settings,
  enqueue,
  control,
  tick,
  playlistAction,
  enqueuePlaylist,
  musicStaff,
  longTrackPrivilege,
  permit,
  parse,
  source,
  advance,
  defaults,
  estimate,
  blockedTrack,
  accountKey,
} from './room.js';
import { store, password } from './store.js';
import { watch } from './tiktok.js';
import { chatArchive, redactProof } from './chat-log.js';
const clean = (t) => {
  if (!t) return null;
  const { owner, durationExempt, ...data } = t;
  return data;
};
// Public viewers see only the saved display name, never the account key or private playlist name.
const publicTrack = ({ id, video, title, artist, duration, source, name, owner }) => {
  const display =
    typeof name === 'string'
      ? name
          .replace(/[\x00-\x1f\x7f]/g, ' ')
          .trim()
          .slice(0, 100)
      : '';
  const requester =
    source !== 'playlist' &&
    display &&
    !/^\d{16,}$/.test(display) &&
    display !== owner &&
    display !==
      String(owner || '')
        .split(':')
        .slice(1)
        .join(':')
      ? display
      : '';
  return { id, video, title, artist, duration, source, name: requester };
};
const queueTag = (r) =>
  createHash('sha256')
    .update(r.queue.map((t) => t.id).join(','))
    .digest('base64url');
const queueMatches = (r, b) =>
  typeof b.queueTag === 'string'
    ? b.queueTag === queueTag(r)
    : Array.isArray(b.ids) && b.ids.length === r.queue.length &&
      r.queue.every((t, i) => t.id === b.ids[i]);
// Music moderators operate the LIVE studio, but do not manage credentials,
// access grants, private invitations, token rotation or Discord channel integration.
const moderatorSettings = new Set([
  'profile',
  'tiktok',
  'autoChat',
  'web',
  'commands',
  'region',
  'autoplay',
  'lang',
  'maxSeconds',
  'maxQueue',
  'maxUser',
  'cooldown',
  'duplicates',
  'approval',
  'voting',
  'votes',
  'fallback',
  'color',
  'scale',
  'opacity',
  'motion',
  'motionSpeed',
  'font',
  'rounding',
  'spacing',
  'alertSeconds',
  'compact',
  'showProgress',
  'showSource',
  'showEta',
]);
const moderatorStudioOps = new Set([
  'lists',
  'blockDirectory',
  'blockRule',
  'connectChat',
  'disconnectChat',
  'settings',
]);
const isAudience = (listener) => ['guest', 'public'].includes(listener.kind);
const audienceSize = (d) => [...d.listeners].filter(isAudience).length;
function runtime() {
  return { state: 'off', listeners: new Set(), chat: [], seen: new Set(), diag: [], viewers: null, viewerObservedAt: null, waiting: 0 };
}
export function engine({
  path,
  provider = watch,
  catalog = youtube,
  origin,
  publicGuild = communityGuild,
  now = Date.now,
  chatLogDir,
  canRequestLong = async () => false,
} = {}) {
  const db = store(path, now),
    rooms = db.rooms,
    rt = new Map(),
    limits = new Expiring(5000),
    services = new Map();
  let closed = false;
  const archive = chatLogDir ? chatArchive(chatLogDir, { now, buffered:true }) : null;
  function log(r, code) {
    const d = rt.get(r.id);
    d.metrics = true;
    if (d.diag[0]?.code === code && now() - d.diag[0].at < 10000) return;
    d.diag.unshift({ at: now(), code });
    d.diag.length = Math.min(24, d.diag.length);
    console.info('Malina LIVE', r.id, code);
  }
  function commit(r, action) {
    const snapshot = JSON.stringify(r);
    try {
      const result = action();
      r.revision++;
      db.save(r);
      return result;
    } catch (e) {
      Object.assign(r, JSON.parse(snapshot));
      throw e;
    }
  }
  function key(g, type) {
    return (
      db.get(g + ':' + type) ||
      (type === 'youtube' ? process.env.YOUTUBE_API_KEY : process.env.SIGN_API_KEY) ||
      ''
    );
  }
  function api(r) {
    const id = r.guild + ':' + r.config.region;
    if (services.size >= 24 && !services.has(id)) services.delete(services.keys().next().value);
    if (!services.has(id))
      services.set(
        id,
        catalog(key(r.guild, 'youtube'), r.config.region, fetch, db.quota.searches(r.guild, r.config.region))
      );
    return services.get(id);
  }
  function room(id, guild) {
    const r = rooms.find((x) => x.id === id && (!guild || x.guild === guild));
    check(r, 'missing');
    return r;
  }
  function create(guild, name) {
    check(rooms.filter((r) => r.guild === guild).length < 12, 'full');
    const r = init(guild, name);
    if (guild === communityGuild && !list(guild).length) r.config.profile = 'dretwyandrzej';
    db.save(r);
    rooms.push(r);
    rt.set(r.id, runtime());
    return r;
  }
  // The public URL never uses a guild or queue id provided by a visitor.
  function primary(guild = publicGuild) {
    const candidates = rooms.filter((r) => r.guild === guild).sort((a, b) => a.id.localeCompare(b.id));
    if (!candidates.length) return create(guild, 'Malina LIVE');
    if (candidates.length === 1) return candidates[0];
    const saved = candidates.find((r) => r.primary);
    if (saved) return saved;
    const selected =
      (guild === communityGuild && candidates.find((r) => r.config.profile === 'dretwyandrzej')) ||
      candidates.find((r) => r.current || r.queue.length) ||
      candidates[0];
    commit(selected, () => {
      selected.primary = true;
    });
    return selected;
  }
  function list(guild) {
    return rooms
      .filter((r) => (guild ? r.guild === guild : !r.config.private))
      .map(({ id, name, config }) => ({
        id,
        name,
        locked: !guild ? !!room(id).pass : undefined,
        profile: config.profile,
      }));
  }
  const blockKeys = { song: 'blockSongs', channel: 'blockChannels', user: 'blockUsers' };
  function blockTracks(r) {
    return [r.current, ...r.queue, ...r.pending, ...r.history.slice(0, 100)].filter(Boolean);
  }
  function blockDirectory(r) {
    const labels = r.blockLabels || {},
      all = blockTracks(r);
    const entries = Object.fromEntries(
      Object.entries(blockKeys).map(([kind, k]) => [
        kind,
        r.config[k].map((value) => {
          const saved = Object.hasOwn(labels[kind] || {}, value) ? labels[kind][value] : null;
          const track = all.find((t) =>
            kind === 'song'
              ? t.video.toLowerCase() === value
              : kind === 'channel'
                ? [t.channel, t.artist].some((x) => String(x).toLowerCase() === value)
                : t.owner &&
                  [t.owner, accountKey(t.owner), t.owner.split(':').slice(1).join(':'), t.name].some(
                    (x) => String(x).toLowerCase() === value
                  )
          );
          return {
            value,
            label:
              saved?.label ||
              (track
                ? kind === 'song'
                  ? track.title
                  : kind === 'channel'
                    ? track.artist
                    : track.name
                : value),
            detail:
              saved?.detail ||
              (track ? (kind === 'song' ? track.artist : kind === 'channel' ? 'YouTube' : track.source) : ''),
          };
        }),
      ])
    );
    const tracks = all.map((t) => ({
      id: t.id,
      video: t.video,
      title: t.title,
      artist: t.artist,
      channel: t.channel,
      name: t.name,
      source: t.source,
      hasOwner: !!t.owner,
    }));
    return { entries, tracks };
  }
  function state(r, kind) {
    const d = rt.get(r.id),
      c = r.config;
    const base = {
      name: r.name,
      revision: r.revision,
      current: kind === 'public' && r.current ? publicTrack(r.current) : clean(r.current),
      playing: r.playing,
      anchor: r.anchor,
      offset: r.offset,
      server: now(),
      lang: c.lang,
    };
    const appearance = Object.fromEntries(
      [
        'color',
        'scale',
        'opacity',
        'motion',
        'motionSpeed',
        'font',
        'rounding',
        'spacing',
        'alertSeconds',
        'compact',
        'showProgress',
        'showSource',
        'showEta',
      ].map((k) => [k, c[k]])
    );
    if (kind === 'chat') return { lang: c.lang, chat: d.chat.slice(-6), ...appearance };
    if (kind === 'queue' || kind === 'now' || kind === 'alert')
      return {
        lang: c.lang,
        server: base.server,
        ...(kind === 'now'
          ? { current: base.current, playing: base.playing, anchor: base.anchor, offset: base.offset }
          : {}),
        ...(kind === 'queue'
          ? { current: base.current, playing: base.playing, anchor: base.anchor, offset: base.offset }
          : {}),
        queue: kind === 'queue' ? r.queue.slice(0, 5).map(clean) : [],
        ...(kind === 'alert'
          ? {
              alert: d.alert && now() - d.alert.at < c.alertSeconds * 1000 ? d.alert : null,
              alerts: (d.alerts || []).filter((a) => now() - a.at < 45000).slice(-8),
            }
          : {}),
        ...appearance,
      };
    const common = {
      ...base,
      queue: r.queue.map(kind === 'public' ? publicTrack : clean),
      votes: r.voters.length,
      threshold: c.votes,
      voting: c.voting,
      web: c.web,
      listeners: audienceSize(d),
    };
    if (kind === 'public') {
      return {
        ...common,
        name: 'Song Request',
        approval: c.approval,
        maxSeconds: c.maxSeconds,
        cooldown: c.cooldown,
        maxUser: c.maxUser,
      };
    }
    if (kind === 'moderator')
      return {
        ...common,
        queueTag: queueTag(r),
        id: r.id,
        version: r.version,
        config: {
          ...Object.fromEntries([...moderatorSettings].map((k) => [k, c[k]])),
          discord: c.discord,
          private: c.private,
        },
        blocks: blockDirectory(r).entries,
        overlayTokens: Object.fromEntries(
          ['chat', 'now', 'queue', 'alert'].map((k) => [k, overlayToken(r, k)])
        ),
        pending: r.pending.map(clean),
        history: r.history.slice(0, 50).map(clean),
        lists: r.lists.map((l) => ({ id: l.id, name: l.name, count: l.tracks.length })),
        stats: r.stats,
        connection: diagnostic(d, r),
        diag: d.diag,
      };
    if (kind !== 'admin') return common;
    return {
      ...common,
      queueTag: queueTag(r),
      id: r.id,
      version: r.version,
      config: c,
      blocks: blockDirectory(r).entries,
      invite: r.invite,
      overlay: r.overlay,
      overlayTokens: Object.fromEntries(
        ['chat', 'now', 'queue', 'alert'].map((k) => [k, overlayToken(r, k)])
      ),
      locked: !!r.pass,
      keys: { youtube: !!key(r.guild, 'youtube'), euler: !!key(r.guild, 'euler') },
      pending: r.pending,
      history: r.history.slice(0, 50),
      lists: r.lists.map((l) => ({ id: l.id, name: l.name, count: l.tracks.length })),
      stats: r.stats,
      connection: diagnostic(d, r),
      diag: d.diag,
    };
  }
  function viewerQuality(d) {
    if (d.state !== 'connected' || d.live !== true) return 'not-connected';
    if (d.viewerObservedAt == null) return 'awaiting-observation';
    return now() - d.viewerObservedAt > 90000 ? 'last-known' : 'fresh';
  }
  function diagnostic(d, r) {
    const quality = viewerQuality(d);
    const measured = quality === 'fresh' || quality === 'last-known';
    return {
      euler: db.quota.euler(key(r.guild, 'euler'), now).snapshot(),
      automatic: r.config.autoChat === true,
      state: d.state,
      live: d.live ?? null,
      checkedAt: d.checkedAt || 0,
      delay: d.delay,
      probe: d.probe,
      next: d.next,
      viewers: measured ? d.viewers : null,
      viewerQuality: quality,
      viewerObservedAt: measured ? d.viewerObservedAt : null,
      connectedAt: d.connectedAt,
    };
  }
  function send(r, type, data) {
    const d = rt.get(r.id),
      frames = new Map();
    for (const l of [...d.listeners]) {
      if (!l.valid()) {
        l.stop();
        continue;
      }
      if (
        (type === 'chat' && !['admin', 'moderator', 'chat'].includes(l.kind)) ||
        (type === 'metrics' && !['admin', 'moderator'].includes(l.kind)) ||
        (type === 'alert' && l.kind !== 'alert')
      )
        continue;
      if (!frames.has(l.kind))
        frames.set(
          l.kind,
          'data: ' + JSON.stringify({ type, data: type === 'state' ? state(r, l.kind) : data }) + '\n\n'
        );
      l.write(frames.get(l.kind));
    }
  }
  function subscribe(r, l) {
    const d = rt.get(r.id);
    check(d.listeners.size < (isAudience(l) ? 96 : 100), 'full');
    d.listeners.add(l);
    if (['admin', 'moderator'].includes(l.kind))
      l.write('data: ' + JSON.stringify({ type: 'backlog', data: d.chat }) + '\n\n');
    l.write('data: ' + JSON.stringify({ type: 'state', data: state(r, l.kind) }) + '\n\n');
    if (isAudience(l)) d.metrics = true;
    return () => {
      d.listeners.delete(l);
      if (isAudience(l)) d.metrics = true;
    };
  }
  function record(r, song, skipped, byVote = false) {
    const at = now();
    const d = rt.get(r.id);
    const alert = skipped
      ? { id: 'skip:' + skipped.id, type: 'skipped', at, song: clean(skipped), byVote }
      : song
        ? { id: 'add:' + song.id, type: 'added', at, song: clean(song), ...estimate(r, song.id, at) }
        : null;
    if (alert) {
      d.alert = alert;
      d.alerts = [...(d.alerts || []).filter((a) => at - a.at < 45000), alert].slice(-8);
    }
    send(r, 'state');
    // Keep the existing event for old clients; new overlays consume the stable state event.
    if (song) send(r, 'alert', clean(song));
  }
  async function act(r, b, a, valid = () => true) {
    const d = rt.get(r.id);
    check(valid(), 'denied');
    if (b.op === 'request') {
      const playlist = playlistLink(b.q);
      if (playlist) {
        check(musicStaff(r, a), 'playlistStaff');
        source(r, a);
        limits.hit('playlist:' + r.guild, 5);
        check(!d.playlistLoading && d.waiting < 6, 'busy');
        const v = r.version;
        d.playlistLoading = true;
        d.waiting++;
        let data;
        try {
          data = await api(r).playlist(playlist);
        } finally {
          d.waiting--;
          d.playlistLoading = false;
        }
        check(!closed && valid() && v === r.version && musicStaff(r, a), 'stale');
        check(!data.truncated, 'playlistTooLarge');
        const result = commit(r, () => {
          r.version++;
          return enqueuePlaylist(r, data.tracks, a, now());
        });
        record(r);
        // Keep the existing Discord gateway reply compatible, without adding a fake track.
        return {
          ...result,
          skipped: result.skipped + (data.skipped || 0),
          unavailable: result.unavailable + (data.skipped || 0),
          song: { title: (data.name || 'YouTube') + ' · ' + result.added + ' tracks' },
        };
      }
      permit(r, a, now());
      limits.hit('req:' + r.id + ':' + a.source + ':' + a.id, 8);
      limits.hit('api:' + r.guild, 50);
      check(d.waiting < 6, 'busy');
      const v = r.version;
      d.waiting++;
      let track;
      try {
        track = await api(r).lookup(b.q);
        // Public OAuth sessions only identify a Discord account. Check the actual guild
        // administrator permission through the trusted bot IPC, only for over-limit songs.
        if (track.duration > r.config.maxSeconds && a.source === 'web' && !longTrackPrivilege(r, a)) {
          const verified = await canRequestLong(r.guild, a.id).catch(() => false);
          a = { ...a, longTracks: verified === true };
        }
      } finally {
        d.waiting--;
      }
      check(!closed && valid() && v === r.version, 'stale');
      const result = commit(r, () => enqueue(r, track, a, now()));
      record(r, result.pending ? null : result.song);
      return result;
    }
    if (['createList', 'saveList', 'import', 'deleteList', 'append', 'drop', 'enqueueList'].includes(b.op)) {
      check(a.admin || (a.source === 'web' && a.mod === true), 'denied');
      const v = r.version;
      const fetchList = b.op === 'import' || b.op === 'append';
      let data = {};
      if (fetchList) {
        // Bound simultaneous imports and reuse the per-guild API budget.
        limits.hit('playlist:' + r.guild, 5);
        check(!d.playlistLoading && d.waiting < 6, 'busy');
        d.playlistLoading = true;
        d.waiting++;
        try {
          data = b.op === 'import' ? await api(r).playlist(b.q) : { tracks: [await api(r).lookup(b.q)] };
        } finally {
          d.waiting--;
          d.playlistLoading = false;
        }
      }
      check(!closed && valid() && v === r.version, 'stale');
      const command =
        b.op === 'import' && !String(b.name || '').trim() ? { ...b, name: data.name || 'YouTube' } : b;
      check(!data.truncated, 'playlistTooLarge');
      const result = commit(r, () => {
        r.version++;
        return playlistAction(r, command, data.tracks);
      });
      record(r);
      return result || { added: data.tracks?.length, skipped: data.skipped, truncated: data.truncated };
    }
    if (b.op === 'clearQueue') {
      check(a.admin || (a.source === 'web' && a.mod), 'denied');
      check(queueMatches(r, b), 'stale');
      const removed = new Set(r.queue.map((t) => t.id));
      const cleared = commit(r, () => {
        const count = r.queue.length;
        r.queue = [];
        r.version++;
        return count;
      });
      d.alerts = (d.alerts || []).filter((x) => !removed.has(x.song?.id));
      if (removed.has(d.alert?.song?.id)) d.alert = null;
      record(r);
      return { cleared };
    }
    const before = r.current;
    const song = commit(r, () => {
      if (b.op === 'move') {
        check(a.admin || a.mod, 'denied');
        // A numeric position is meaningful only in the ordered queue that
        // produced it. Validate in the same synchronous transaction as move.
        check(queueMatches(r, b), 'stale');
      }
      return control(r, b, a, now());
    });
    const skipped = before && before.id !== r.current?.id && ['skip', 'vote'].includes(b.op) ? before : null;
    record(r, song, skipped, b.op === 'vote');
    return { votes: r.voters.length, threshold: r.config.votes, votePassed: !!skipped && b.op === 'vote' };
  }
  function ingest(r, e) {
    const d = rt.get(r.id);
    if (closed) return;
    if(typeof e.eventId!=='string'||!e.eventId||!/^[A-Za-z0-9._:-]{1,160}$/.test(e.eventId))e={...e,eventId:'observed:'+random(),eventIdSource:'observed'};
    if (e.type === 'roomUser') {
      // A malformed or absent count is not a measurement and must not
      // replace the last valid value, refresh its age, or consume a sample.
      if (e.viewerObserved !== true || !Number.isSafeInteger(e.viewers) || e.viewers < 0 || e.viewers > 1000000000) return;
      const at = now();
      if (d.viewerObservedAt != null && at < d.viewerObservedAt) return;
      d.viewers = e.viewers;
      d.viewerObservedAt = at;
      d.metrics = true;
      db.notices.observe(r.guild,r.config.profile,d.broadcast,e.viewers);
      if (d.analyticsViewerAt == null || at-d.analyticsViewerAt>=15000 || e.viewers>(d.analyticsPeak??-1)) {
        d.analyticsViewerAt=at;
        d.analyticsPeak=Math.max(d.analyticsPeak??0,e.viewers);
        db.analytics.observe(r.guild,r.config.profile,d.broadcast,e.viewers);
        archive?.write({guild:r.guild,profile:r.config.profile,broadcast:d.broadcast,session:d.chatLogSession,event:e});
      }
      return;
    }
    const id = e.type + ':' + e.eventId;
    const delivery=(d.broadcast||d.chatLogSession||'unknown')+':'+id;
    const trusted=e.eventIdSource!=='observed';
    if(trusted&&d.seen.has(delivery)){
      db.analytics.duplicate(r.guild,r.config.profile,d.broadcast,e);
      return;
    }
    if(trusted){
      d.seen.add(delivery);
      if(d.seen.size>3000)d.seen.delete(d.seen.values().next().value);
    }
    if (Object.hasOwn(r.stats, e.type)) r.stats[e.type]++;
    d.flush = true;
    d.metrics = true;
    if(r.config.linkDiscord&&d.broadcast)db.analytics.observeProof(r.guild,r.config.profile,e);
    db.analytics.ingest(r.guild,r.config.profile,d.broadcast,e);
    archive?.write({
      guild:r.guild,
      profile: r.config.profile,
      broadcast: d.broadcast,
      session: d.chatLogSession,
      event: e,
    });
    if(e.type!=='chat')return;
    const safeText=redactProof(e.text);
    if (e.mod && typeof e.accountId === 'string' && /^\d{1,32}$/.test(e.accountId)) {
      d.staff ??= new Map();
      d.staff.delete(e.accountId);
      d.staff.set(e.accountId, { id: e.accountId, name: String(e.name || '').slice(0, 64) });
      if (d.staff.size > 100) d.staff.delete(d.staff.keys().next().value);
    }
    d.delay = e.delay;
    const row = { id: random(), text: safeText, name: e.name, at: e.at, mod: e.mod };
    d.chat.push(row);
    if (d.chat.length > 80) d.chat.shift();
    d.batch ??= [];
    if (d.batch.length < 80) d.batch.push(row);
    if (!d.timer)
      d.timer = setTimeout(() => {
        d.timer = null;
        send(r, 'chat', d.batch);
        d.batch = [];
      }, 100);
    // Song Request has its own persistent replay guard; it never suppresses a genuine comment from statistics.
    if (r.recent.includes(id)||safeText!==e.text||!r.config.tiktok || !e.id || !e.text || e.delay > 120000) return;
    const b = parse(e.text, r.config);
    if (!b) return;
    const a = {
      source: 'tiktok',
      id: e.id,
      name: e.name,
      mod: e.mod && r.config.modSkip && !!e.accountId && r.config.tiktokModerators.includes(e.accountId),
    };
    try {
      source(r, a);
      if (b.op === 'skip' && !a.mod) b.op = 'vote';
      if (b.op === 'request') a.mod = false;
      b.id = r.current?.id || '';
      r.recent.unshift(id);
      if (r.recent.length > 100) r.recent.pop();
      act(r, b, a).catch((err) => {
        if (!closed) log(r, err.live || 'busy');
      });
    } catch {}
  }
  // Persist the user's intent, not the socket. All checks happen in the existing
  // server loop; no per-browser polls and no external worker or notification.
  function drain(d, stop) {
    if (!stop) return;
    try {
      const result = stop();
      if (result?.then) {
        const pending = Promise.resolve(result).catch(() => {});
        d.draining = pending;
        d.drainingProfile = d.sessionProfile;
        pending.finally(() => {
          if (d.draining === pending) {
            d.draining = null;
            d.drainingProfile = null;
          }
        });
      }
    } catch {}
  }
  function disconnect(r) {
    archive?.flush();
    const d = rt.get(r.id);
    const stop = d.stop;
    d.session = null;
    d.stop = null;
    Object.assign(d, {
      state: 'off',
      live: null,
      checkedAt: 0,
      next: 0,
      delay: null,
      viewers: null,
      viewerObservedAt: null,
      connectedAt: 0,
      broadcast: '',
      probe: null,
      announce: 0,
    });
    drain(d, stop);
  }
  function retryAt(r, d, state, hint = 0) {
    const at = now();
    if (state === 'offline' || state === 'ended') {
      d.failures = 0;
      return Math.max(at + 120000, hint);
    }
    d.failures = Math.min(7, (d.failures || 0) + 1);
    // First recovery after a healthy stream: 15s. Repeated failures back off
    // to 15min. Never override either the provider's cooldown or local budget.
    const delay = Math.min(900000, 15000 * 2 ** (d.failures - 1));
    return Math.max(at + delay, hint, db.quota.euler(key(r.guild, 'euler'), now).snapshot().next);
  }
  function connect(r) {
    const d = rt.get(r.id);
    if (closed || !db.analytics.recordingReady || d.session || d.draining || !r.config.autoChat || !r.config.profile) return;
    const session = (d.session = {});
    d.sessionProfile = r.config.profile;
    d.chatLogSession = random();
    const active = () => !closed && d.session === session;
    const credential = key(r.guild, 'euler');
    const budget = db.quota.euler(credential, now);
    const status = (s) => {
      if (!active()) return;
      const before = d.state;
      const terminal = !['checking', 'connecting', 'connected'].includes(s.state);
      if (s.state === 'checking') {
        // Do not flicker between checking and offline on every background probe.
        if (before === 'off') d.state = 'checking';
        d.metrics = true;
        return;
      }
      const connectedAt = d.connectedAt;
      Object.assign(d, { next: 0 }, s);
      d.checkedAt = now();
      if (terminal) {
        if (connectedAt && now() - connectedAt >= 300000) d.failures = 0;
        if (s.state === 'ended' || s.state === 'offline') db.analytics.end(r.guild,r.config.profile,d.broadcast||r.lastBroadcast);
        if(s.live===false&&s.state==='offline')db.notices.offline(r.guild,d.sessionProfile);
        if(s.live===false&&s.state==='ended'&&before==='connected')db.notices.ended(r.guild,d.sessionProfile,d.broadcast);
        d.session = null;
        const stop = d.stop;
        d.stop = null;
        d.viewers = null;
        d.viewerObservedAt = null;
        d.delay = null;
        d.connectedAt = 0;
        d.announce = 0;
        if (s.state === 'lost' || s.state === 'failed') d.live = null;
        d.retryAt = retryAt(r, d, s.state, Number(s.next) || 0);
        d.next = d.retryAt;
        drain(d, stop);
      } else if (s.state === 'connected') {
        d.connectedAt = now();
        d.retryAt = 0;
        d.viewers = null;
        d.viewerObservedAt = null;
        d.analyticsViewerAt = null; // sample first valid observation after reconnect
        if (!s.broadcast || d.analyticsBroadcast !== s.broadcast || d.analyticsProfile !== d.sessionProfile) {
          d.analyticsPeak = null;
        }
        d.analyticsBroadcast = s.broadcast;
        d.analyticsProfile = d.sessionProfile;
        db.analytics.connect(r.guild,r.config.profile,s.broadcast);
        if(s.live===true)db.notices.connected(r.guild,d.sessionProfile,s.broadcast,s.liveMetadata);
        // Automatic connection is intentionally silent even on a new broadcast.
        if (s.broadcast && r.lastBroadcast !== s.broadcast) {
          commit(r, () => {
            r.lastBroadcast = s.broadcast;
          });
        }
        d.announce = 0;
      }
      d.metrics = true;
      // Only meaningful transport transitions enter the bounded diagnostics.
      if (
        before !== s.state &&
        ['connected', 'lost', 'failed', 'limited', 'saving', 'ended'].includes(s.state)
      )
        log(r, s.state);
    };
    try {
      const stop = provider({
        profile: r.config.profile,
        key: credential,
        budget,
        receive: (e) => {
          if (active() && d.state === 'connected') ingest(r, e);
        },
        status,
      });
      if (active()) d.stop = stop;
      else drain(d, stop);
    } catch {
      status({ state: 'failed' });
    }
  }
  function autoConnect(r, d) {
    if (closed || !r.config.autoChat || !r.config.profile || d.session || d.draining || now() < (d.retryAt || 0))
      return;
    if(!db.analytics.recordingReady){
      // Checkpoint init failed: keep the panel and manual Song Request
      // available, but don't accept TikTok events with no durable protection.
      if(d.state!=='saving'){d.state='saving';d.metrics=true;}
      return;
    }
    // Never open two chats for the same profile at once, even across rooms.
    if (
      rooms.some(
        (x) =>
          x !== r &&
          ((rt.get(x.id).session && rt.get(x.id).sessionProfile === r.config.profile) ||
            (rt.get(x.id).draining && rt.get(x.id).drainingProfile === r.config.profile))
      )
    ) {
      d.retryAt = now() + 120000;
      d.next = d.retryAt;
      d.metrics = true;
      return;
    }
    const quota = db.quota.euler(key(r.guild, 'euler'), now).snapshot();
    if (quota.next > now()) {
      d.retryAt = quota.next;
      d.next = quota.next;
      d.state = quota.blocked ? 'limited' : 'saving';
      d.metrics = true;
      return;
    }
    connect(r);
  }
  async function admin(guild, b, a, channels, valid) {
    check(a.admin && valid(), 'denied');
    if (b.op === 'init') {
      return { id: primary(guild).id, publicPage: guild === publicGuild, channels };
    }
    check(b.op !== 'new', 'denied');
    return studioOperation(room(b.room, guild), b, a, channels, valid);
  }
  async function studioOperation(r, b, a, channels, valid) {
    check(valid() && (a.admin || (a.source === 'web' && a.mod && moderatorStudioOps.has(b.op))), 'denied');
    const guild = r.guild,
      d = rt.get(r.id);
    if (b.op === 'lists') return { lists: r.lists, version: r.version };
    if (b.op === 'blockDirectory') return blockDirectory(r);
    if (b.op === 'blockRule') {
      check(Object.hasOwn(blockKeys, b.kind) && ['add', 'remove'].includes(b.action));
      const key = blockKeys[b.kind];
      let value,
        label,
        detail = '';
      if (b.action === 'remove') {
        check(typeof b.value === 'string' && r.config[key].includes(b.value), 'stale');
        value = b.value;
      } else if (b.trackId !== undefined) {
        const track = blockTracks(r).find((t) => t.id === b.trackId);
        check(track, 'stale');
        if (b.kind === 'song') {
          value = track.video;
          label = track.title;
          detail = track.artist;
        }
        if (b.kind === 'channel') {
          value = track.channel;
          label = track.artist;
          detail = 'YouTube';
        }
        if (b.kind === 'user') {
          check(track.owner, 'invalid');
          value = accountKey(track.owner);
          label = track.name;
          detail = track.source;
        }
      } else {
        check(typeof b.value === 'string' && b.value.trim() && b.value.length <= 256);
        value = b.value.trim();
        if (b.kind === 'song') {
          const id = identify(value);
          check(id, 'url');
          value = id;
          const track = blockTracks(r).find((t) => t.video === id);
          label = track?.title || 'YouTube';
          detail = track?.artist || id;
        } else if (b.kind === 'channel') {
          // Channel ID or exact name; no guessing a channel from arbitrary URLs.
          if (/^https?:\/\//i.test(value)) {
            let u;
            try {
              u = new URL(value);
            } catch {
              check(false, 'url');
            }
            check(
              ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(u.hostname) &&
                !u.username &&
                !u.password &&
                !u.port,
              'url'
            );
            const m = /^\/channel\/(UC[A-Za-z0-9_-]{22})\/?$/.exec(u.pathname);
            check(m, 'url');
            value = m[1];
          }
          label =
            blockTracks(r).find((t) => t.channel.toLowerCase() === value.toLowerCase())?.artist || value;
        } else {
          check(value.length <= 100 && !/[\x00-\x1f]/.test(value));
          value = accountKey(value.replace(/^@/, ''));
          label = typeof b.label === 'string' && b.label.trim() ? b.label.trim().slice(0, 100) : value;
          detail = value.startsWith('discord:')
            ? 'Discord / WWW'
            : value.startsWith('tiktok:')
              ? 'TikTok'
              : '';
        }
      }
      check(typeof value === 'string' && value.length <= 100 && value.trim());
      value = value.toLowerCase();
      check(valid(), 'denied');
      const result = commit(r, () => {
        const next = new Set(r.config[key]);
        if (b.action === 'add') next.add(value);
        else next.delete(value);
        check(next.size <= 100, 'full');
        r.config[key] = [...next];
        r.blockLabels ??= {};
        const labels = new Map(Object.entries(r.blockLabels[b.kind] || {}));
        if (b.action === 'add')
          labels.set(value, {
            label: String(label || value).slice(0, 150),
            detail: String(detail || '').slice(0, 100),
          });
        else labels.delete(value);
        r.blockLabels[b.kind] = Object.fromEntries([...labels].filter(([v]) => next.has(v)));
        const removed = [];
        if (b.action === 'add')
          for (const list of ['queue', 'pending']) {
            r[list] = r[list].filter((t) => {
              if (!blockedTrack(r.config, t)) return true;
              removed.push(t.id);
              return false;
            });
          }
        r.version++;
        return { removed, entries: blockDirectory(r).entries };
      });
      const removed = new Set(result.removed);
      d.alerts = (d.alerts || []).filter((x) => !removed.has(x.song?.id));
      if (removed.has(d.alert?.song?.id)) d.alert = null;
      record(r);
      return { removed: result.removed.length, entries: result.entries };
    }

    if (b.op === 'disconnectChat') {
      if (d.session) d.retryAt = Math.max(d.retryAt || 0, now() + 15000);
      if (r.config.autoChat)
        commit(r, () => {
          r.config.autoChat = false;
          r.version++;
        });
      disconnect(r);
      send(r, 'state');
      return {};
    }
    if (b.op === 'connectChat') {
      check(r.config.profile, 'invalid');
      if (!r.config.autoChat) {
        limits.hit('connectChat:' + r.id, 4);
        commit(r, () => {
          r.config.autoChat = true;
          r.version++;
        });
      }
      autoConnect(r, d);
      send(r, 'state');
      return {};
    }
    if (b.op === 'keys') {
      limits.hit('keys:' + guild, 10);
      const previousEuler = key(guild, 'euler');
      for (const k of ['youtube', 'euler'])
        if (b[k] !== undefined) {
          check(typeof b[k] === 'string' && (!b[k] || /^[\x21-\x7e]{12,256}$/.test(b[k])));
          if (k === 'youtube' && b[k])
            await catalog(b[k], r.config.region)
              .lookup('M7lc1UVf-VE')
              .catch((e) => {
                if (e.live !== 'unavailable') throw e;
              });
          check(valid(), 'denied');
          db.set(guild + ':' + k, b[k]);
        }
      services.clear();
      for (const other of rooms.filter((x) => x.guild === guild)) {
        if (b.euler !== undefined && key(guild, 'euler') !== previousEuler) {
          disconnect(other);
          const runtime = rt.get(other.id);
          runtime.retryAt = other.config.autoChat ? now() + 15000 : 0;
          runtime.failures = 0;
        }
        send(other, 'state');
      }
      return {};
    }
    if (b.op === 'settings') {
      if (!a.admin) {
        check(b.config && typeof b.config === 'object' && !Array.isArray(b.config), 'invalid');
        check(
          Object.keys(b.config).every((k) => moderatorSettings.has(k)),
          'denied'
        );
        check(
          Object.keys(b).every((k) => ['op', 'room', 'guild', 'token', 'version', 'config'].includes(k)),
          'denied'
        );
      }
      check(!Object.hasOwn(b.config ?? {}, 'hosts') || a.owner === true, 'denied');
      const c = settings(r, b.config, channels, rooms);
      const pass = b.code === undefined ? r.pass : b.code === '' ? '' : await password(b.code);
      check(valid() && r.version === b.version, 'stale');
      settings(r, c, channels, rooms);
      const reset = c.profile !== r.config.profile;
      const autoChanged = c.autoChat !== r.config.autoChat;
      commit(r, () => {
        if (reset) {
          r.lastBroadcast = '';
          r.recent = [];
        }
        if (b.rotate || (!r.config.private && c.private)) r.invite = random();
        if (b.rotateOverlay) r.overlay = random();
        if (c.private !== r.config.private || pass !== r.pass || b.rotate) d.epoch = (d.epoch || 0) + 1;
        if (b.name !== undefined) {
          check(typeof b.name === 'string' && b.name.trim() && b.name.length <= 54);
          r.name = b.name.trim();
        }
        r.config = c;
        r.pass = pass;
        r.version++;
        if (!r.current && c.fallback && c.autoplay) advance(r);
      });
      if (reset) {
        d.chat = [];
        d.staff?.clear();
        d.batch = [];
        d.seen.clear();
        send(r, 'chat', []);
      }
      if (!c.discord || !c.notice || reset) d.announce = 0;
      if (reset || (autoChanged && !c.autoChat)) disconnect(r);
      if (reset) {
        d.retryAt = c.autoChat ? now() + 15000 : 0;
        d.failures = 0;
      }
      if (c.autoChat) autoConnect(r, d);
      record(r);
      return {};
    }
    return act(r, b, a, valid);
  }
  async function refresh(r, d) {
    const stale = refreshTracks(r, now());
    if (!stale.length) return;
    const updates = new Map(),
      ids = [...new Set(stale.map((t) => t.video))],
      region = r.config.region;
    try {
      while (ids.length && !closed) {
        const batch = ids.splice(0, 50);
        const result = await api(r).videos(batch);
        for (const id of batch) updates.set(id, result.find((x) => x.video === id) || null);
      }
    } catch {
      if (!closed) log(r, 'youtube');
    }
    if (closed || r.config.region !== region) return;
    if (updates.size || stale.some((t) => now() - t.checked >= 29 * 86400000)) {
      commit(r, () => {
        const had = !!r.current;
        updateTracks(r, now(), updates);
        if (had && !r.current) advance(r, now());
        r.version++;
      });
      d.dirty = true;
    }
  }
  function historicalScope(){
    if(!chatLogDir||closed||!rooms.some(x=>x.guild===publicGuild))return '';
    const p=primary(publicGuild).config.profile;
    if(!/^[a-z0-9_-]{1,32}$/.test(p||''))return '';
    // V1 archive filenames have no guild; refuse any ambiguous normalized scope.
    if(rooms.some(x=>x.guild!==publicGuild&&String(x.config.profile||'').toLowerCase().replace(/[^a-z0-9_-]/g,'_').slice(0,32)===p))return '';
    return p;
  }
  function pulse() {
    db.analytics.maintain();
    archive?.maintain();
    const historicProfile=historicalScope();
    if(historicProfile)void db.analytics.importLegacy(chatLogDir,publicGuild,historicProfile,()=>historicalScope()===historicProfile);
    for (const r of rooms) {
      const d = rt.get(r.id);
      if(d.state==='connected'&&d.live===true)db.notices.touch(r.guild,r.config.profile,d.broadcast);
      autoConnect(r, d);
      if (!d.refreshAt || d.refreshAt <= now()) {
        d.refreshAt = now() + 21600000;
        refresh(r, d).catch(() => console.error('Malina LIVE refresh failed'));
      }
      if (r.playing && r.anchor + (r.current.duration - r.offset) * 1000 <= now()) {
        commit(r, () => tick(r, now()));
        d.dirty = true;
      }
      if (d.dirty) {
        send(r, 'state');
        d.dirty = false;
      }
      if (d.listeners.size && now() - (d.lastUsage || 0) > 60000) {
        d.lastUsage = now();
        d.metrics = true;
      }
      // A quiet stream must still show the freshness transition without
      // pretending that a stale viewer count proves a transport failure.
      if (d.lastViewerQuality !== viewerQuality(d)) {
        d.lastViewerQuality = viewerQuality(d);
        d.metrics = true;
      }
      if (d.metrics && now() - (d.last || 0) > 2000) {
        send(r, 'metrics', {
          connection: diagnostic(d, r),
          stats: r.stats,
          diag: d.diag,
          listeners: audienceSize(d),
        });
        d.metrics = false;
        d.last = now();
      }
      if (d.flush && now() - (d.saved || 0) > 30000) {
        db.save(r);
        d.flush = false;
        d.saved = now();
      }
    }
  }
  const publicRooms = rooms.filter((r) => r.guild === publicGuild && !!r.config.profile);
  const automaticStudio =
    publicRooms.find((r) => r.primary) ||
    publicRooms.find((r) => r.config.profile === 'dretwyandrzej') ||
    publicRooms.find((r) => r.current || r.queue.length) ||
    publicRooms.sort((a, b) => a.id.localeCompare(b.id))[0];
  for (const r of rooms) {
    // Enable the requested automation for the existing configured community studio.
    // Other studios are opt-in. An explicit OFF survives every restart.
    const migrate = !Object.hasOwn(r.config, 'autoChat') && r === automaticStudio;
    r.config = { ...defaults(), ...r.config };
    delete r.config.monitor;
    if (migrate) {
      r.config.autoChat = true;
      db.save(r);
    }
    rt.set(r.id, { ...runtime(), retryAt: now() + (r.config.autoChat ? 15000 : 0) });
  }
  pulse();
  const timer = setInterval(() => {
    try {
      pulse();
    } catch {
      console.error('Malina LIVE storage error');
    }
  }, 250);
  timer.unref();
  function discordConfig(guild) {
    return rooms
      .filter((r) => r.guild === guild && r.config.discord)
      .map((r) => {
        const d = rt.get(r.id),
          c = r.config;
        return {
          channel: c.channel,
          room: r.id,
          lang: c.lang,
          commands: c.commands,
          plain: c.plain,
          links: c.links,
          notice: d.announce && now() - d.announce < 90000 ? { at: d.announce, profile: c.profile } : null,
        };
      });
  }
  async function discord(guild, b) {
    const r = room(b.room, guild),
      c = r.config;
    check(c.discord && b.channel === c.channel, 'disabled');
    if (b.op === 'ack') {
      const d = rt.get(r.id);
      if (d.announce === b.at) d.announce = 0;
      return {};
    }
    const a = {
      id: b.user,
      name: b.name,
      source: 'discord',
      longTracks: b.admin === true || b.owner === true,
      mod: b.owner === true || c.hosts.includes(b.user) || c.moderators.includes(b.user),
    };
    source(r, a);
    if (b.op === 'skip' && !a.mod) b.op = 'vote';
    if (['skip', 'vote', 'pause', 'play'].includes(b.op)) b.id = b.id ?? r.current?.id ?? '';
    check(['request', 'queue', 'now', 'room', 'vote', 'skip', 'play', 'pause', 'remove'].includes(b.op));
    const result = ['queue', 'now', 'room'].includes(b.op)
      ? {}
      : await act(r, b, a, () => r.config.discord && r.config.channel === b.channel);
    return {
      ...result,
      now: clean(r.current),
      queue: r.queue.slice(0, 8).map(clean),
      voting: c.voting,
      threshold: c.votes,
      mod: a.mod,
      link:
        guild === publicGuild && r === primary()
          ? origin + '/song-request'
          : c.private
            ? null
            : origin + '/listen?id=' + r.id,
    };
  }
  // Access uses verified OAuth membership, never an identity or role supplied by the browser.
  function access(guild, actor, member) {
    if (!member || member.id !== guild) return null;
    if (member.owner === true) return 'owner';
    const candidates = rooms.filter((r) => r.guild === guild);
    if (!candidates.length) return null;
    const c = primary(guild).config;
    if (c.hosts.includes(actor)) return member.admin === true ? 'host' : 'moderator';
    if (c.moderators.includes(actor)) return 'moderator';
    return null;
  }
  async function operator(guild, b, a, valid) {
    check(valid() && a.mod && !a.admin, 'denied');
    const r = primary(guild);
    if (b.op === 'init') return { id: r.id, publicPage: guild === publicGuild, mode: 'moderator' };
    check(b.room === r.id, 'denied');
    if (moderatorStudioOps.has(b.op)) return studioOperation(r, b, a, [{ id: r.config.channel }], valid);
    check(
      b.room === r.id &&
        [
          'request',
          'play',
          'pause',
          'skip',
          'seek',
          'remove',
          'move',
          'approve',
          'reject',
          'clearQueue',
          'createList',
          'saveList',
          'import',
          'deleteList',
          'append',
          'drop',
          'enqueueList',
        ].includes(b.op),
      'denied'
    );
    return act(r, b, a, valid);
  }
  return {
    access,
    async auditTikTok(guild,b,a,valid){
      check(a.admin&&valid(),'denied');
      // Old files lack guild provenance: only the configured primary owner
      // of the archive can inspect them, and not if another room shares it.
      const p=historicalScope();
      if(guild!==publicGuild||!p)return {available:false};
      const allowed=()=>valid()&&historicalScope()===p;
      // Archive and aggregate queues have independent timers. Flush both at
      // the start, then invalidate the comparison if recording changes during
      // the asynchronous bounded archive scan.
      archive?.flush();
      const before=archive?.status();
      const result=await db.analytics.audit(chatLogDir,guild,p,b,allowed);
      check(allowed(),'denied');
      if(!result.available||b.action!=='messages')return result;
      const after=archive?.status();
      const moving=before&&after&&(before.written!==after.written||before.pending!==after.pending||after.pending>0);
      const partial=!after||after.paused||after.dropped>0||result.consistency==='partial';
      return {...result,consistency:partial?'partial':moving||result.consistency==='recording'?'recording':'stable',
        partial:result.partial||!!moving||!!partial};
    },
    async integration(guild,b,a,channels,valid){
      check(a.admin && valid(),'denied');
      check(b&&['view','settings','key','board-config','board-publish','board-pause'].includes(b.action));
      const r=primary(guild), d=rt.get(r.id);
      if(b.action==='settings'){
        check(b.config&&Object.keys(b.config).every(k=>['profile','autoChat','rankDiscord','linkDiscord'].includes(k)));
        await studioOperation(r,{op:'settings',version:b.version,config:b.config},a,channels,valid);
      }
      if(b.action==='key') await studioOperation(r,{op:'keys',euler:b.euler},a,channels,valid);
      check(valid(),'denied');
      if(['board-config','board-publish','board-pause'].includes(b.action)){
        check(guild===publicGuild,'denied');
        try{db.analytics.cardAction(guild,r.config.profile,b.action,b,channels);}
        catch(e){check(false,e.message==='stale card'?'stale':'invalid');}
      }
      const period=b.period||'all', metric=b.metric||'ranked';
      check(['ranked','lives','likes','gifts','shares'].includes(metric));
      check(['day','week','month','all'].includes(period));
      return {version:r.version,profile:r.config.profile,automatic:r.config.autoChat,rankDiscord:r.config.rankDiscord,linkDiscord:r.config.linkDiscord,
        keyConfigured:!!key(guild,'euler'),connection:diagnostic(d,r),
        analytics:{...db.analytics.view(guild,r.config.profile,period),archive:archive?.status()||null,legacyArchive:guild===publicGuild&&historicalScope()===r.config.profile?db.analytics.importStatus(guild,r.config.profile):null},board:db.analytics.board(guild,r.config.profile,period,metric),card:guild===publicGuild?db.analytics.cardView(guild):null,rankChannels:guild===publicGuild?channels.map(({id,name})=>({id,name})):[]};
    },
    liveNotificationsManaged(guild){return db.notices.managed(guild);},
    liveNotificationSettings(guild,b,a,inventory,valid){
      check(a.admin&&valid(),'denied');
      check(b&&['view','settings'].includes(b.action));
      const r=primary(guild), p=r.config.profile;
      const candidates=rooms.filter(x=>x.guild===guild&&x.config.profile===p);
      const selected=candidates.find(x=>rt.get(x.id).state==='connected')||r;
      const d=rt.get(selected.id);
      if(b.action==='view')return {...db.notices.view(guild,p,inventory),supported:guild===publicGuild};
      check(valid()&&(!b.config?.enabled||guild===publicGuild),'denied');
      return {...db.notices.configure(guild,p,b,inventory,{state:d.state,broadcast:d.state==='connected'&&d.live===true?d.broadcast:''}),supported:guild===publicGuild};
    },
    discordLiveAnnouncements(guild,b){
      if(guild!==publicGuild)return {job:null};
      const active=rooms.filter(r=>r.guild===guild&&rt.get(r.id).state==='connected'&&rt.get(r.id).live===true)
        .map(r=>({profile:r.config.profile,broadcast:rt.get(r.id).broadcast}));
      return db.notices.work(guild,b,active);
    },
    discordRanking(guild,period){
      const r=primary(guild);
      check(r.config.rankDiscord,'disabled');
      check(['day','week','month','all'].includes(period));
      return {ranking:db.analytics.view(guild,r.config.profile,period).ranking.slice(0,10).map(({discord,...row})=>row)};
    },
    discordRankingCard(guild,b){if(guild!==publicGuild)return {idle:true};const r=primary(guild);return db.analytics.cardWork(guild,r.config.profile,b);},
    discordRankingRead(guild,b,mode){if(guild!==publicGuild)return {error:'unavailable'};const r=primary(guild);return db.analytics.cardRead(guild,r.config.profile,b,mode);},
    discordAccountLink(guild,b){
      const r=primary(guild);
      check(r.config.linkDiscord||b.action==='unlink'||b.action==='status','disabled');
      check(['start','status','confirm','unlink'].includes(b.action));
      return db.analytics.link(guild,r.config.profile,b.user,b.action,b.handle);
    },
    staffCandidates: (guild) => [...(rt.get(primary(guild).id).staff?.values() ?? [])].reverse(),
    operator,
    room,
    primary,
    list,
    create,
    admin,
    state,
    act,
    subscribe,
    pulse,
    ingest,
    discord,
    discordConfig,
    epoch: (r) => rt.get(r.id).epoch || 0,
    close() {
      if(closed)return;
      closed = true;
      clearInterval(timer);
      // Mark callbacks inactive before calling provider.stop. Its asynchronous
      // transport drain cannot produce more accepted events or delay a flush.
      let clean=true;
      for (const r of rooms) {
        const d = rt.get(r.id);
        clearTimeout(d.timer);
        const stop=d.stop;d.stop=null;d.session=null;
        drain(d,stop);
        for (const l of [...d.listeners]) {
          try{l.stop();}catch{clean=false;}
        }
        try{if(d.flush)db.save(r);}catch{clean=false;}
      }
      try{
        const before=archive?.status();
        archive?.flush();
        const after=archive?.status();
        if(before&&after&&(after.pending||after.dropped>before.dropped))clean=false;
      }catch{clean=false;}
      try{db.analytics.close({clean});}finally{db.close();}
      if(!clean)throw Error('Malina LIVE storage shutdown incomplete');
    },
  };
}
