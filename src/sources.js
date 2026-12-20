import { requireThat } from './policy.js';
import { retryMs } from '../web/lab.js';
const inFlight = new Set();
// Tokens belong to a creator's authorised connection, never to a guild draft.
export async function collectVideos(
  store,
  guild,
  { creator, token, consent = false, fetcher = fetch, now = Date.now() }
) {
  requireThat(
    consent === true &&
      typeof creator === 'string' &&
      /^[a-zA-Z0-9._]{2,24}$/.test(creator) &&
      typeof token === 'string' &&
      token.length > 10,
    403
  );
  const ns = 'tiktok-videos',
    key = creator.toLowerCase(),
    lock = guild + '/' + key;
  const old = store.get(guild, ns, key) || { seen: [], queue: [], attempts: 0 };
  requireThat(!inFlight.has(lock) && !(old.next > now), 429);
  inFlight.add(lock);
  try {
    const fresh = new Map();
    let cursor,
      exhausted = false;
    for (let page = 0; page < 5; page++) {
      const r = await fetcher(
        'https://open.tiktokapis.com/v2/video/list/?fields=id,create_time,title,share_url',
        {
          method: 'POST',
          redirect: 'error',
          headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ max_count: 20, cursor }),
          signal: AbortSignal.timeout(8000),
        }
      );
      requireThat(r.ok, r.status === 429 ? 429 : 502);
      const payload = await r.json();
      const data = payload.data;
      requireThat(
        payload.error?.code === 'ok' &&
          Array.isArray(data?.videos) &&
          data.videos.length <= 20 &&
          typeof data.has_more === 'boolean',
        502
      );
      let overlap = false;
      for (const v of data.videos) {
        requireThat(
          typeof v.id === 'string' &&
            /^\d{8,25}$/.test(v.id) &&
            Number.isSafeInteger(v.create_time) &&
            v.create_time > 0,
          502
        );
        const url = new URL(v.share_url);
        requireThat(
          url.origin === 'https://www.tiktok.com' &&
            !url.username &&
            !url.password &&
            url.pathname.toLowerCase() === '/@' + key + '/video/' + v.id,
          502
        );
        if (old.seen.includes(v.id)) overlap = true;
        else
          fresh.set(v.id, {
            id: v.id,
            created: v.create_time,
            title: String(v.title ?? '').slice(0, 200),
            url: url.origin + url.pathname,
          });
      }
      if (!data.has_more || overlap) {
        exhausted = true;
        break;
      }
      requireThat(
        Number.isSafeInteger(data.cursor) && data.cursor > 0 && (!cursor || data.cursor < cursor),
        502
      );
      cursor = data.cursor;
    }
    requireThat(exhausted || !old.initialized, 409);
    const items = old.initialized ? [...fresh.values()].sort((a, b) => a.created - b.created) : [];
    requireThat(items.length + old.queue.length <= 200, 409);
    const updated = {
      initialized: true,
      next: now + 900000,
      attempts: 0,
      checked: now,
      queue: [...old.queue, ...items],
      seen: [...new Set([...fresh.keys(), ...old.seen])].slice(0, 500),
    };
    store.put(guild, ns, key, updated);
    return { pending: updated.queue.length, newVideos: items.length, baseline: !old.initialized };
  } catch (e) {
    store.put(guild, ns, key, {
      ...old,
      attempts: old.attempts + 1,
      next: now + Math.max(e.status === 429 ? 60000 : 5000, retryMs(old.attempts)),
    });
    requireThat(false, [409, 429].includes(e.status) ? e.status : 502);
  } finally {
    inFlight.delete(lock);
  }
}
export function candidates(entries, now = Date.now()) {
  requireThat(Array.isArray(entries) && entries.length <= 100);
  const seen = new Set(),
    result = [];
  for (const e of entries) {
    if (
      typeof e.url !== 'string' ||
      e.url.length > 512 ||
      typeof e.text !== 'string' ||
      e.text.length > 50000
    )
      continue;
    let url;
    try {
      url = new URL(e.url);
    } catch {
      continue;
    }
    if (
      url.origin !== 'https://genshin.hoyoverse.com' ||
      url.username ||
      url.password ||
      !/^\/[a-z\-]+\/news\/detail\/\d+\/?$/i.test(url.pathname)
    )
      continue;
    if (e.expires != null && (!Number.isSafeInteger(e.expires) || e.expires <= now)) continue;
    for (const [, value] of e.text.matchAll(
      /(?:redemption code|redeem code|kod)\s*[:：]\s*([a-z0-9]{6,24})\b/gi
    )) {
      const code = value.toUpperCase();
      if (seen.has(code)) continue;
      seen.add(code);
      result.push({
        code,
        source: url.origin + url.pathname,
        expires: e.expires ?? null,
        status: 'needs-review',
        redeem: 'https://genshin.hoyoverse.com/en/gift?code=' + code,
      });
    }
  }
  return result;
}
export async function officialCodes(url, { fetcher = fetch, now = Date.now() } = {}) {
  requireThat(candidates([{ url, text: 'Kod: VERIFY00' }]).length === 1);
  const r = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(7000) });
  requireThat(r.ok && r.headers.get('content-type')?.includes('text/html'), 502);
  let size = 0;
  const chunks = [];
  for await (const chunk of r.body) {
    size += chunk.length;
    requireThat(size <= 1024 * 1024, 413);
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks)
    .toString('utf8')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]{1,2048}>/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 50000);
  return candidates([{ url, text }], now);
}
