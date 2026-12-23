const video = /^[A-Za-z0-9_-]{11}$/;
export const MAX_PLAYLIST_TRACKS = 1000;
const domains = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtube-nocookie.com',
]);
export function check(value, code = 'invalid') {
  if (!value) throw Object.assign(Error(code), { live: code });
}
export function identify(value, playlist = false) {
  check(typeof value === 'string' && value.trim().length && value.length <= (playlist ? 2048 : 256));
  const q = playlist ? value.trim().replace(/\\&/g, '&') : value.trim();
  const re = playlist ? /^[\w-]{2,90}$/ : video;
  if (re.test(q)) return q;
  if (!/^(?:https?:|www\.|(?:m\.|music\.)?youtube\.com\/|youtu\.be\/)/i.test(q)) {
    check(!playlist && !/(?:\w+:|\/\/|[\w-]+\.[a-z]{2,}\/)/i.test(q), 'url');
    return null;
  }
  let u;
  try {
    u = new URL(/^https?:/i.test(q) ? q : 'https://' + q);
  } catch {
    check(false, 'url');
  }
  check(domains.has(u.hostname) && !u.username && !u.password && !u.port, 'url');
  const path = u.pathname.split('/');
  const id = playlist
    ? u.searchParams.get('list')
    : u.hostname === 'youtu.be'
      ? path[1]
      : path[1] === 'watch'
        ? u.searchParams.get('v')
        : ['shorts', 'embed', 'live'].includes(path[1])
          ? path[2]
          : '';
  check(typeof id === 'string' && re.test(id), 'url');
  return id;
}
// Only explicit playlist URLs trigger bulk requests. A watch URL with &list=
// remains a single-video request, avoiding accidental additions of an entire album.
export function playlistLink(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let u;
  try {
    const q = value.trim().replace(/\\&/g, '&');
    u = new URL(/^https?:/i.test(q) ? q : 'https://' + q);
  } catch {
    return null;
  }
  if (!domains.has(u.hostname) || u.pathname.replace(/\/$/, '') !== '/playlist') return null;
  return identify(value, true);
}
export function metadata(v, region) {
  const { snippet: s, status: b, contentDetails: c } = v;
  const rr = c?.regionRestriction;
  const m = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(c?.duration);
  if (
    !m ||
    !video.test(v.id) ||
    !s?.title ||
    !b?.embeddable ||
    b.privacyStatus === 'private' ||
    b.uploadStatus !== 'processed' ||
    b.madeForKids ||
    s.liveBroadcastContent === 'live' ||
    c.contentRating?.ytRating === 'ytAgeRestricted' ||
    rr?.blocked?.includes(region) ||
    (rr?.allowed && !rr.allowed.includes(region))
  )
    return;
  const duration =
    Number(m[1] || 0) * 86400 + Number(m[2] || 0) * 3600 + Number(m[3] || 0) * 60 + Number(m[4] || 0);
  if (duration > 0)
    return {
      video: v.id,
      title: s.title.slice(0, 150),
      artist: s.channelTitle.slice(0, 100),
      channel: s.channelId,
      duration,
      checked: Date.now(),
    };
}
export function youtube(key, region = 'PL', request = fetch, searches) {
  const cache = new Map();
  let searchPauseUntil = 0;
  async function api(endpoint, params) {
    check(key, 'key');
    const url = 'https://www.googleapis.com/youtube/v3/' + endpoint + '?' + new URLSearchParams(params);
    const old = cache.get(url);
    if (old?.until > Date.now()) return old.pending;
    if (endpoint === 'search') check(Date.now() >= searchPauseUntil, 'quota');
    const pending = (async () => {
      const res = await request(url, {
        headers: { 'X-Goog-Api-Key': key },
        redirect: 'error',
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) {
        const reason = (await res.json().catch(() => ({})))?.error?.errors?.[0]?.reason || '';
        if (endpoint === 'search' && (res.status === 429 || /quota|limit/i.test(reason))) {
          searchPauseUntil = Date.now() + (/quota|dailyLimit/i.test(reason) ? 900000 : 60000);
        }
        check(
          false,
          res.status === 429 || /quota|limit/i.test(reason)
            ? 'quota'
            : res.status === 404
              ? 'unavailable'
              : 'youtube'
        );
      }
      const data = await res.json();
      check(Array.isArray(data.items), 'youtube');
      return data;
    })();
    cache.set(url, { pending, until: Date.now() + 900000 });
    if (cache.size > 240) cache.delete(cache.keys().next().value);
    try {
      return await pending;
    } catch (e) {
      cache.delete(url);
      check(false, e.live || 'youtube');
    }
  }
  async function videos(ids) {
    const items = (
      await api('videos', {
        part: 'snippet,status,contentDetails',
        id: [...new Set(ids)].join(','),
        fields:
          'items(id,snippet(title,channelTitle,channelId,liveBroadcastContent),status(privacyStatus,uploadStatus,embeddable,madeForKids),contentDetails(duration,regionRestriction,contentRating))',
      })
    ).items;
    const available = new Map(items.map((v) => [v.id, metadata(v, region)]));
    return ids.map((id) => available.get(id)).filter(Boolean);
  }
  return {
    videos,
    async lookup(input) {
      const id = identify(input);
      const query = id ? null : input.trim().replace(/\s+/gu, ' ').normalize('NFC').toLowerCase();
      let ids = id ? [id] : searches?.get(query);
      if (!ids) {
        ids = (
          await api('search', {
            part: 'snippet',
            type: 'video',
            videoEmbeddable: 'true',
            videoSyndicated: 'true',
            q: query,
            regionCode: region,
            maxResults: 5,
            fields: 'items(id/videoId)',
          })
        ).items
          .map((i) => i.id.videoId)
          .filter((x) => video.test(x));
        searches?.set(query, ids);
      }
      check(ids.length, 'unavailable');
      const [item] = await videos(ids);
      check(item, 'unavailable');
      return item;
    },
    async playlist(input) {
      const playlistId = identify(input, true);
      let token = '',
        seen = 0;
      const ids = [],
        tokens = new Set();
      do {
        const data = await api('playlistItems', {
          playlistId,
          part: 'contentDetails',
          maxResults: 50,
          fields: 'nextPageToken,items(contentDetails/videoId)',
          ...(token ? { pageToken: token } : {}),
        });
        seen += data.items.length;
        check(seen <= MAX_PLAYLIST_TRACKS, 'playlistTooLarge');
        ids.push(
          ...data.items
            .map((x) => x.contentDetails?.videoId)
            .filter((v) => typeof v === 'string' && video.test(v))
        );
        token = data.nextPageToken || '';
        check(!token || (typeof token === 'string' && !tokens.has(token)), 'youtube');
        if (token) {
          check(seen < MAX_PLAYLIST_TRACKS, 'playlistTooLarge');
          check(tokens.size < Math.ceil(MAX_PLAYLIST_TRACKS / 50) + 10, 'youtube');
          tokens.add(token);
        }
      } while (token);
      // Resolve metadata in batches of 50. Keep order and repeated occurrences.
      const batches = [];
      for (let i = 0; i < ids.length; i += 50) batches.push(ids.slice(i, i + 50));
      const tracks = [];
      for (let i = 0; i < batches.length; i += 4) {
        const group = await Promise.all(batches.slice(i, i + 4).map(videos));
        tracks.push(...group.flat());
      }
      check(tracks.length, 'unavailable');
      let name = '';
      try {
        const result = await api('playlists', {
          id: playlistId,
          part: 'snippet',
          fields: 'items(snippet/title)',
        });
        name = result.items[0]?.snippet?.title?.slice(0, 54).trim() || '';
      } catch {
        // A missing title must not discard an otherwise complete import.
      }
      return { tracks, skipped: seen - tracks.length, truncated: false, name };
    },
  };
}
