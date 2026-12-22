import test from 'node:test';
import assert from 'node:assert/strict';
import {
  csvCheck,
  migrationCheck,
  teams,
  bracket,
  draw,
  liveState,
  makeStudio,
  votePack,
  compareBuilds,
  resinTime,
  pity,
  materials,
  retryMs,
} from '../web/lab.js';
import { collectVideos, candidates, officialCodes } from '../src/sources.js';
import { profileLookup } from '../src/enka-profile.js';
import { openStore } from '../src/store.js';
import { drafts } from '../src/preview.js';
import { catalog } from '../web/blueprints.js';
const g = '123456789012345678',
  room = '100000001',
  room2 = '100000002';
test('draft history is bounded and scoped to both guild and module', () => {
  const s = drafts(),
    values = Object.fromEntries(catalog.poll.fields.map((f) => [f.key, f.value]));
  for (let i = 0; i < 6; i++)
    s.save(g, { module: 'poll', version: i, values: { ...values, question: String(i) } });
  assert.deepEqual(
    s.read(g).poll.history.map((x) => x.version),
    [5, 4, 3]
  );
  assert.equal(s.read(room).poll, undefined);
  s.close();
});
test('migration checklist distinguishes evidence, missing resources and XP rows', () => {
  const doc = {
    schema: 1,
    guild: g,
    entries: [{ integration: 'Dyno', feature: 'log', role: room, channel: room, confirmed: false }],
  };
  assert.match(migrationCheck(doc, { server: { id: g }, channels: [], roles: [] })[0], /brak roli/);
  assert.throws(() => migrationCheck(doc, { server: { id: room } }));
  const a = 'user_id,xp\n' + g + ',125';
  assert.equal(csvCheck(a).xp, 125);
  assert.deepEqual(csvCheck('user_id,xp,coins\n'+g+',125,58'),{rows:1,xp:125});
  assert.throws(() => csvCheck(a + '\n' + g + ',125'));
  assert.throws(() => csvCheck(a + '\n=1,0,9'));
});
test('stream signal never infers end from silence, suppresses replays and stale rooms', () => {
  const s = liveState({}, { kind: 'pulse', room }, 5);
  assert.equal(liveState(s, null, 60005).status, 'unknown');
  const changed = liveState(s, { kind: 'pulse', room: room2 }, 90);
  assert.equal(liveState(changed, { kind: 'pulse', room }, 100).room, room2);
  const ended = liveState(changed, { kind: 'end', room: room2 }, 100);
  assert.equal(liveState(ended, { kind: 'pulse', room: room2 }, 200).status, 'offline');
});
test('studio markers, votes, question approval, withdrawal at expiry and counters', () => {
  const s = makeStudio();
  s.run('pulse', { room, viewers: 10, likes: 5 }, 5);
  s.run('mark', { label: 'clip' }, 2005);
  assert.equal(s.inspect(2010).markers[0].second, 2);
  for (const choice of [1, 2]) s.run('vote', { choice, alias: 'a' }, 3000);
  assert.deepEqual(s.inspect(3500).counts, [0, 1, 0, 0, 0]);
  assert.throws(() => s.run('ask', { text: 'x' }, 4000));
  s.run('ask', { text: '@everyone', consent: true }, 4200);
  assert.equal(s.inspect(4300).questions.length, 0);
  assert.deepEqual(s.run('approve', {}, 4400).questions, ['＠everyone']);
  assert.deepEqual(s.inspect(125000).questions, []);
});
test('relay retains overflow across multiple packets and caps backoff', () => {
  const q = new Map(Array.from({ length: 135 }, (_, i) => [i, i]));
  assert.deepEqual(
    [...votePack(q), ...votePack(q), ...votePack(q)],
    Array.from({ length: 135 }, (_, i) => i)
  );
  assert.equal(retryMs(500), 120000);
});
test('Display API requires explicit consent, establishes baseline, queues once, no access tokens stored', async (t) => {
  const s = openStore(':memory:');
  t.after(() => s.close());
  let videos = [];
  const video = (id) => ({
    id,
    create_time: +id,
    share_url: 'https://www.tiktok.com/@demo/video/' + id + '?track=1',
    title: 'x',
  });
  const fetcher = async (url, opt) => {
    assert.ok(url.startsWith('https://open.tiktokapis.com/v2/video/list/'));
    assert.equal(opt.redirect, 'error');
    return { ok: true, json: async () => ({ data: { videos, has_more: false }, error: { code: 'ok' } }) };
  };
  const a = { fetcher, creator: 'demo', token: 'example-token-only', now: 1 };
  await assert.rejects(collectVideos(s, g, a), { status: 403 });
  a.consent = true;
  videos = [video(room)];
  assert.equal((await collectVideos(s, g, a)).newVideos, 0);
  await assert.rejects(collectVideos(s, g, a), { status: 429 });
  a.now += 900000;
  videos.unshift(video(room2));
  assert.equal((await collectVideos(s, g, a)).newVideos, 1);
  a.now += 900000;
  assert.equal((await collectVideos(s, g, a)).newVideos, 0);
  const config = s.get(g, 'tiktok-videos', 'demo');
  assert.equal(config.queue.length, 1);
  assert.ok(!JSON.stringify(config).includes(a.token));
  assert.ok(!config.queue[0].url.includes('?'));
});
test('official sources reject substituted origins and ignore scripts, duplicates, expired posts', async () => {
  const url = 'https://genshin.hoyoverse.com/en/news/detail/123',
    text = 'Kod: ABCTEST1';
  assert.equal(
    candidates([
      { url, text },
      { url, text },
      { url, text: 'Kod: ABCEXPIRE', expires: 1 },
      { url: url.replace('.com/', '.com.example/'), text: 'Kod: BADSRC0' },
    ]).length,
    1
  );
  await assert.rejects(officialCodes('https://example.com', { fetcher: () => assert.fail() }), {
    status: 400,
  });
  const r = await officialCodes(url, {
    fetcher: async () =>
      new Response('<script>Kod: WRONG00</script><div>Kod: ABCDEF1</div>', {
        headers: { 'content-type': 'text/html' },
      }),
  });
  assert.deepEqual(
    r.map((x) => x.code),
    ['ABCDEF1']
  );
  assert.equal(r[0].status, 'needs-review');
});
test('Enka metadata joins public characters and equipped item names', async () => {
  const demo = async (url) => {
    assert.equal(url, 'https://enka.network/api/uid/612345678');
    return Response.json({
      playerInfo: { nickname: 'Demo' },
      avatarInfoList: [
        {
          avatarId: 10000089,
          equipList: [
            {
              itemId: 11503,
              weapon: { level: 90 },
              flat: { itemType: 'ITEM_WEAPON', nameTextMapHash: 'obsolete' },
            },
          ],
        },
      ],
    });
  };
  const p = await profileLookup({ uid: '612345678' }, demo);
  assert.equal(p.showcase[0].name, 'Furina');
  assert.equal(p.showcase[0].equipment[0].name, 'Freedom-Sworn');
  await assert.rejects(profileLookup({ uid: 'abc' }, demo), { status: 400 });
});
test('manual cost calculators, team drawing, byes, limits and duplicate players', () => {
  assert.equal(compareBuilds('70/90/100/1/1', '72/90/100/2/1').length, 5);
  assert.throws(() => resinTime(160, 1, 8));
  assert.equal(resinTime(10, 20, 8), 80);
  assert.equal(pity(70, 90, false).toTarget, null);
  assert.equal(pity(70, 90, true).toTarget, 20);
  assert.deepEqual(materials('A / 10 / 25'), ['A • brakuje 15']);
  assert.deepEqual(
    teams('A / 10\nB / 8\nC / 7\nD / 5').map((t) => t.total),
    [15, 15]
  );
  assert.throws(() => teams('A / 10\nA / 20'));
  assert.equal(bracket(['a', 'b', 'c'])[1][1], null);
  assert.equal(new Set(draw('A\nA\nB', 2)).size, 2);
});
