import test from 'node:test';
import assert from 'node:assert/strict';
import { newsReader, officialItems, enrichNews } from '../src/genshin-news.js';

const minute = 60000;
const at = Date.parse('2026-12-27T20:00:00Z');
const end = Date.parse('2026-12-27T20:40:00Z');
const event = {
  iInfoId: 111,
  sTitle: 'Synthetic event',
  dtStartTime: '2026-12-27 12:00:00',
  sContent: 'Event Duration: December 27, 2026 12:00 – December 28, 2026 04:40 (UTC+8)',
};
const body = (rows) => new Response(JSON.stringify({ retcode: 0, data: { list: rows } }));
const unavailable = { state: 'unavailable', items: [], lastSuccess: null };

test('only the fixed official source is read, and a valid empty response differs from an outage', async () => {
  let calls = 0;
  const read = newsReader(async (url, opts) => {
    calls++;
    assert.equal(new URL(url).hostname, 'sg-public-api-static.hoyoverse.com');
    assert.equal(new URL(url).searchParams.get('iPageSize'), '20');
    assert.equal(opts.redirect, 'error');
    assert.ok(opts.signal instanceof AbortSignal);
    return body([]);
  });
  const result = await read('events', at);
  assert.deepEqual(result, { state: 'no-matching-notices', items: [], lastSuccess: at });
  assert.equal((await read('news', at + 14 * minute)).state, 'no-matching-notices');
  assert.equal(calls, 1);
  let brokenCalls = 0;
  const broken = newsReader(async () => {
    brokenCalls++;
    throw Error('offline fixture');
  });
  assert.deepEqual(await broken('events', at), unavailable);
  assert.deepEqual(await broken('news', at + 59_999), unavailable);
  assert.equal(brokenCalls, 1);
  assert.deepEqual(await broken('news', at + minute), unavailable);
  assert.equal(brokenCalls, 2);
});

test('one refresh serves concurrent readers, failed refresh retains bounded stale snapshot and recovery resets status', async () => {
  let calls = 0;
  let mode = 'ok';
  const read = newsReader(async () => {
    calls++;
    if (mode === 'ok') return body([event]);
    if (mode === 'empty') return body([]);
    return new Response('bad response', { status: 503 });
  });
  const result = await Promise.all([read('news', at), read('events', at), read('deadline', at)]);
  assert.equal(calls, 1);
  assert.ok(result.every((item) => item.state === 'fresh' && item.items.length === 1));
  assert.equal((await read('events', at + 14 * minute)).state, 'fresh');
  mode = 'outage';
  const staleAt = at + 15 * minute;
  const stale = await Promise.all([read('news', staleAt), read('events', staleAt)]);
  assert.equal(calls, 2);
  assert.ok(stale.every((item) => item.state === 'stale' && item.lastSuccess === at && item.items.length === 1));
  assert.equal((await read('news', staleAt + 59_999)).state, 'stale');
  assert.equal(calls, 2);
  const old = await read('news', at + 120 * minute + 1);
  assert.deepEqual(old, { state: 'unavailable', items: [], lastSuccess: at });
  mode = 'empty';
  const recoveredAt = at + 121 * minute + 1;
  assert.deepEqual(await read('news', recoveredAt), {
    state: 'no-matching-notices',
    items: [],
    lastSuccess: recoveredAt,
  });
  assert.equal(calls, 4);
});

test('event windows are re-evaluated for each fresh or stale read, and expired dated banners are not revived', async () => {
  const freshRead = newsReader(async () => body([event]));
  assert.equal((await freshRead('events', end - minute)).items.length, 1);
  assert.equal((await freshRead('events', end)).state, 'no-matching-notices');
  let broken = false;
  const read = newsReader(async () => {
    if (broken) throw Error('offline fixture');
    return body([event]);
  });
  await read('events', at);
  broken = true;
  const stale = await read('events', end);
  assert.deepEqual(stale, { state: 'stale', items: [], lastSuccess: at });
  const expiredBanner = {
    ...event,
    sTitle: 'Version 7 Event Wishes Notice',
    sContent:
      'Event Wish "Sunrise" - Boosted Drop Rate for "Title" Example (Cryo)! 〓Event Wish Duration〓 After update—2026/12/25 17:59 〓Details〓',
  };
  assert.deepEqual(officialItems([expiredBanner], 'banners', at), []);
  const unknownBanner = { ...expiredBanner, sContent: 'See calendar for terms.' };
  assert.match(officialItems([unknownBanner], 'banners', at)[0], /sprawdź terminy/);
});

test('malformed provider response and oversized body are unavailable, not a valid empty result', async () => {
  for (const response of [
    () => new Response('not json'),
    () => new Response(JSON.stringify({ retcode: 0, data: { list: null } })),
    () => new Response(JSON.stringify({ retcode: 12, data: { list: [] } })),
    () => new Response('x'.repeat(1_500_001)),
  ]) {
    assert.deepEqual(await newsReader(async () => response())('news', at), unavailable);
  }
  const rows = [...Array(20).fill(null), event];
  assert.equal((await newsReader(async () => body(rows))('news', at)).state, 'no-matching-notices');
});

test('real enrichment displays fresh, stale, empty and unavailable status, preserving local entries and controls', async () => {
  const makeCard = (description = '**Lokalne wydarzenie**\nDo jutra [HoYoLAB](https://hoyolab.com/test)') => ({
    embeds: [{ title: 'Wydarzenia', description, footer: { text: 'Wpisy administracji' } }],
    components: [{ type: 1 }],
    allowedMentions: { parse: [] },
  });
  let broken = false;
  const read = newsReader(async () => {
    if (broken) throw Error('offline fixture');
    return body([event]);
  });
  const fresh = await enrichNews(makeCard(), 'events', (kind) => read(kind, at));
  assert.match(fresh.embeds[0].description, /Synthetic event/);
  assert.match(fresh.embeds[0].description, /Kalendarz społeczności.*Lokalne wydarzenie/s);
  assert.match(fresh.embeds[0].footer.text, /pobrane ogłoszenia/);
  assert.deepEqual(fresh.components, [{ type: 1 }]);
  assert.deepEqual(fresh.allowedMentions, { parse: [] });
  broken = true;
  const stale = await enrichNews(makeCard(), 'events', (kind) => read(kind, at + 15 * minute));
  assert.match(stale.embeds[0].description, /niedostępne.*Ostatni udany odczyt.*<t:\d+:R>/s);
  assert.match(stale.embeds[0].description, /Synthetic event/);
  assert.match(stale.embeds[0].footer.text, /kopia/);
  const expired = await enrichNews(makeCard(), 'events', (kind) => read(kind, end));
  assert.doesNotMatch(expired.embeds[0].description, /Synthetic event/);
  assert.match(expired.embeds[0].description, /zachowanej kopii/);
  const empty = await enrichNews(makeCard(), 'events', (kind) => newsReader(async () => body([]))(kind, at));
  assert.match(empty.embeds[0].description, /Brak pasujących ogłoszeń w pobranych komunikatach/);
  assert.doesNotMatch(empty.embeds[0].description, /niedostępne/);
  const failed = await enrichNews(makeCard(), 'events', async () => { throw Error('fixture'); });
  assert.match(failed.embeds[0].description, /Nie udało się sprawdzić HoYoverse/);
  assert.match(failed.embeds[0].description, /Lokalne wydarzenie/);
  assert.match(failed.embeds[0].footer.text, /źródło niedostępne/);
  const bigLocal = Array.from({ length: 5 }, (_, i) => '**Lokalne ' + i + '** ' + 'x'.repeat(850)).join('\n\n');
  const bounded = await enrichNews(makeCard(bigLocal), 'events', (kind) => newsReader(async () => body([event]))(kind, at));
  assert.ok(bounded.embeds[0].description.length <= 4096);
  assert.match(bounded.embeds[0].description, /Więcej pozycji w źródle lub kalendarzu/);
});
