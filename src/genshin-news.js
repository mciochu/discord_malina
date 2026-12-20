import { cleanName } from '../web/natural-cards.js';
import { requireThat } from './policy.js';

// Public channel NEWS.LATEST used by genshin.hoyoverse.com/en/news/. No UID or chat text goes upstream.
const endpoint =
  'https://sg-public-api-static.hoyoverse.com/content_v2_user/app/a1b1f9d3315447cc/getContentList?iAppId=32&iChanId=395&iPageSize=20&iPage=1&sLangKey=en-us';
const day = 86400000;
function plain(s) {
  return String(s ?? '')
    .slice(0, 120000)
    .replace(/<[^>]{1,2048}>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}
function date(value) {
  const n = Date.parse(value.replaceAll('/', '-') + 'T00:00:00Z');
  return Number.isFinite(n) && new Date(n).toISOString().slice(0, 10) === value.replaceAll('/', '-')
    ? n
    : null;
}
function eventWindow(body) {
  // Only accept an explicit pair of dates and a time zone. Article expiration is unrelated.
  const range = body.match(
    /Event Duration[〓: ]+([A-Z][a-z]+ \d{1,2}, \d{4})(?: (\d\d:\d\d(?::\d\d)?))? [–—~-] ([A-Z][a-z]+ \d{1,2}, \d{4}) (\d\d:\d\d(?::\d\d)?) \(UTC\+8\)/
  );
  if (!range) return null;
  const start = Date.parse(range[1] + ' ' + (range[2] ?? '00:00') + ' GMT+0800');
  const end = Date.parse(range[3] + ' ' + range[4] + ' GMT+0800');
  return end > start && end - start < 120 * day ? { start, end } : null;
}
export function officialItems(rows, kind, now = Date.now()) {
  const items = [];
  for (const entry of rows.slice(0, 20)) {
    if (!Number.isSafeInteger(entry?.iInfoId) || entry.iInfoId <= 0 || typeof entry.sTitle !== 'string')
      continue;
    const published = date(String(entry.dtStartTime).slice(0, 10));
    if (published === null || published > now + day || published < now - 45 * day) continue;
    const url = 'https://genshin.hoyoverse.com/en/news/detail/' + entry.iInfoId;
    const title = cleanName(plain(entry.sTitle));
    if (!title) continue;
    const source = '[' + title + '](' + url + ')';
    if (kind === 'news') {
      items.push(source + ' · ' + new Date(published).toISOString().slice(0, 10));
      continue;
    }
    const body = plain(entry.sContent);
    if (kind === 'banners') {
      if (!/Event Wishes? Notice/i.test(title)) continue;
      const notices = [];
      for (const [, name, range] of body.matchAll(
        /Event Wish "[^"]{1,90}" - Boosted Drop Rate for ([^!]{2,160})!.{0,260}?Event Wish Duration[〓: ]+([^〓]{1,100})〓/g
      )) {
        const end = range.match(/[–—~-]\s*(\d{4}\/\d{2}\/\d{2}) (\d\d:\d\d)\s*$/);
        const until = end ? date(end[1]) : null;
        if (!until || until + day < now || until > now + 60 * day) continue;
        // These times have no UTC offset. Show the publisher's wall time unchanged.
        notices.push(cleanName(name.replace(/^"[^"]+" /, '')) + ' · do ' + end[1] + ' ' + end[2]);
      }
      if (notices.length)
        items.push(
          source +
            '\n' +
            notices.slice(0, 3).join('\n') +
            '\nGodziny wg ogłoszenia. Sprawdź czas na swoim serwerze.'
        );
      else if (now - published < 14 * day) items.push(source + ' · sprawdź terminy w ogłoszeniu');
      continue;
    }
    const range = eventWindow(body);
    if (range && range.start <= now && now < range.end)
      items.push(
        source +
          '\nDo <t:' +
          Math.floor(range.end / 1000) +
          ':f>  ·  <t:' +
          Math.floor(range.end / 1000) +
          ':R>'
      );
  }
  return items.slice(0, 3);
}
export function newsReader(fetcher = fetch) {
  let pending,
    cache = [],
    until = 0;
  async function refresh(now) {
    until = now + 60000;
    try {
      const response = await fetcher(endpoint, { redirect: 'error', signal: AbortSignal.timeout(4500) });
      requireThat(response.ok, 502);
      const chunks = [];
      let size = 0;
      for await (const part of response.body) {
        size += part.length;
        requireThat(size <= 1500000, 413);
        chunks.push(part);
      }
      const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      requireThat(payload.retcode === 0 && Array.isArray(payload.data?.list), 502);
      cache = payload.data.list.slice(0, 20);
      until = now + 15 * 60000;
    } catch {
      cache = [];
    }
  }
  return async (kind, now = Date.now()) => {
    if (!pending && now >= until)
      pending = refresh(now).finally(() => {
        pending = null;
      });
    if (pending) await pending;
    return officialItems(cache, kind, now);
  };
}
export const latest = newsReader();
export async function enrichNews(payload, kind, read = latest) {
  const official = await read(kind).catch(() => []);
  if (!official.length) return payload;
  const card = payload.embeds[0];
  const local = card.description.startsWith('Brak wpisów') ? '' : card.description;
  card.description = official.join('\n\n');
  if (local && card.description.length + local.length < 3900)
    card.description += '\n\n**Kalendarz społeczności**\n' + local;
  card.footer = { text: 'HoYoverse  ·  najnowsze komunikaty (EN)' };
  return payload;
}
