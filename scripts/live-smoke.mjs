// Optional browser integration test. Isolated localhost OAuth, fake catalog & deterministic IFrame API.
import { createPanel } from '../src/dashboard.js';
import { once } from 'node:events';
import http from 'node:http';
import assert from 'node:assert/strict';
const { default: puppeteer } = await import(process.env.MALINA_PUPPETEER || 'puppeteer-core');
import { communityGuild } from '../web/genshin-channels.js';
let attempts = 0,
  disconnects = 0,
  clockShift = 0,
  nextCode = 'mock';
const guild = communityGuild,
  clientId = '123456789012345679',
  actor = '123456789012345680',
  moderator = '123456789012345682',
  origin = 'https://test.invalid';
const catalog = () => ({
  playlist: async () => ({
    name: 'Imported playlist',
    skipped: 2,
    tracks: Array.from({ length: 205 }, (_, i) => ({
      video: 'p' + String(i).padStart(10, '0'),
      title: 'Playlist song ' + i,
      artist: 'Malina',
      channel: 'abc',
      duration: 3600,
      checked: Date.now(),
    })),
  }),
  lookup: async (q) => ({
    video: q,
    title: 'Demo ' + q,
    artist: 'Malina',
    channel: 'abc',
    duration: 180,
    checked: Date.now(),
  }),
});
const app = createPanel({
  origin,
  clientId,
  mapping: async () => null,
  members: async () => ({
    members: [
      { id: actor, name: 'Host', username: 'host', owner: true, admin: true },
      { id: moderator, name: 'Łukasz Moderator', username: 'moderator', owner: false, admin: false },
      { id: '123456789012345683', name: 'Another viewer', username: 'viewer', owner: false, admin: false },
    ],
    next: null,
    searchOnly: false,
  }),
  liveOptions: {
    catalog,
    publicGuild: guild,
    now: () => Date.now() + clockShift,
    provider: ({ status }) => {
      attempts++;
      status({ state: 'checking' });
      status(
        attempts === 1
          ? { state: 'offline', live: false }
          : { state: 'connected', live: true, connectedAt: Date.now() }
      );
      return () => {
        disconnects++;
      };
    },
  },
  oauth: {
    ready: () => true,
    authorize: (state) => '/auth/callback?state=' + state + '&code=' + nextCode,
    exchange: async (code, listener) => ({
      username: listener ? 'Listener' : code === 'mod' ? 'Moderator' : 'Host',
      actor: listener ? '123456789012345681' : code === 'mod' ? moderator : actor,
      access: listener ? 'simple' : code === 'mod' ? 'moderator' : 'demo',
      ttl: 320,
    }),
    revoke: async () => {},
    guilds: async (access) =>
      access === 'simple'
        ? []
        : [{ id: guild, name: 'Test Discord', owner: access === 'demo', admin: access === 'demo' }],
  },
  bot: async ({ op }) =>
    op === 'guilds'
      ? { clientId, ids: [guild] }
      : {
          id: guild,
          name: 'Test Discord',
          memberCount: 1,
          modules: [],
          history: [],
          inventory: { channels: [], roles: [] },
        },
});
app.listen(0, '127.0.0.1');
await once(app, 'listening');
const proxy = http.createServer((req, res) => {
  const remote = http.request(
    {
      hostname: '127.0.0.1',
      port: app.address().port,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: 'test.invalid', origin },
    },
    (up) => {
      res.writeHead(up.statusCode, up.headers);
      up.pipe(res);
    }
  );
  res.on('close', () => remote.destroy());
  remote.on('error', () => res.end());
  req.pipe(remote);
});
proxy.listen(0, '127.0.0.1');
await once(proxy, 'listening');
const base = 'http://127.0.0.1:' + proxy.address().port;
let browser;
try {
  browser = await puppeteer.launch({
    env: { ...process.env, LD_LIBRARY_PATH: process.env.MALINA_TEST_BROWSER_LIBS || '' },
    executablePath: process.env.MALINA_TEST_CHROME,
    headless: true,
    args: ['--disable-dev-shm-usage', '--disable-gpu', '--disable-background-timer-throttling'],
  });
  const errors = [];
  const real = process.env.MALINA_TEST_REAL_IFRAME === '1';
  let fixtureIp = 0;
  async function tab(width) {
    const p = await (await browser.createBrowserContext()).newPage();
    // Distinct simulated viewers, rather than all sharing the loopback IP budget.
    await p.setExtraHTTPHeaders({ 'x-real-ip': '192.0.2.' + ++fixtureIp });
    p.setDefaultTimeout(7500);
    p.on('pageerror', (err) => errors.push(err.message));
    p.on('response', (res) => {
      if (res.url().startsWith(base) && res.status() >= 400)
        errors.push('HTTP ' + res.status() + ' ' + new URL(res.url()).pathname);
    });
    p.on('console', (m) => {
      if (m.type() === 'error') console.log(m.text().slice(0, 125));
    });
    await p.setViewport({ width, height: 890 });
    if (real) {
      p.on('response', (res) => {
        if (res.status() >= 400) {
          const u = new URL(res.url());
          console.log('HTTP', u.hostname, u.pathname.slice(0, 55), res.status());
        }
      });
      return p;
    }
    await p.setRequestInterception(true);
    p.on('request', (req) =>
      req.url().startsWith(base)
        ? req.continue()
        : req.respond({ status: 200, contentType: 'image/png', body: '' })
    );
    await p.evaluateOnNewDocument(() => {
      window.YT = {
        Player: class {
          constructor(el, { events }) {
            this.events = events;
            this.state = -1;
            this.muted = false;
            this.volume = 100;
            queueMicrotask(() => events.onReady());
          }
          loadVideoById({ videoId, startSeconds }) {
            window.fixturePlayer = this;
            this.vid = videoId;
            this.muted = false; // deliberately simulate audio state reset on a new video
            this.seekTo(startSeconds);
            this.playVideo();
          }
          cueVideoById(data) {
            this.loadVideoById(data);
            this.pauseVideo();
          }
          getVideoData() {
            return { video_id: this.vid };
          }
          playVideo() {
            this.s = this.getCurrentTime();
            this.begin = Date.now();
            this.state = 1;
            this.events.onStateChange({ data: 1 });
          }
          pauseVideo() {
            this.s = this.getCurrentTime();
            this.state = 2;
            this.events.onStateChange({ data: 2 });
          }
          getCurrentTime() {
            return (this.s || 0) + (this.state === 1 ? (Date.now() - this.begin) / 1000 : 0);
          }
          getPlayerState() {
            return this.state;
          }
          seekTo(s) {
            this.s = s;
            this.begin = Date.now();
          }
          setVolume(value) {
            this.volume = value;
          }
          unMute() {
            this.muted = false;
          }
          mute() {
            this.muted = true;
          }
          isMuted() {
            return this.muted;
          }
          stopVideo() {
            this.state = 0;
            this.vid = '';
            this.events.onStateChange({ data: 0 });
          }
          destroy() {
            this.destroyed = true;
            this.state = 0;
          }
        },
      };
    });
    return p;
  }
  const a = await tab(1280);
  await a.goto(base + '/auth/discord');
  await a.goto(base + '/live');
  await a.waitForSelector('.deck');
  if (process.env.MALINA_SHOTS) await a.screenshot({ path: process.env.MALINA_SHOTS + '/live-studio.png' });
  async function layouts(p) {
    for (let i = 0; i < 9; i++) {
      await p.evaluate((i) => document.querySelectorAll('nav button')[i].click(), i);
      const info = await p.evaluate(() => [
        location.search,
        document.documentElement.scrollWidth,
        innerWidth,
      ]);
      assert.ok(info[1] <= info[2] + 1, JSON.stringify(info));
      if (i === 7)
        assert.deepEqual(await p.$$eval('#euler b', (els) => els.map((el) => el.textContent)), [
          '0 / 3',
          '0 / 12',
          '0 / 48',
        ]);
    }
  }
  assert.equal(attempts, 0);
  await a.click('#chat-action');
  await a.waitForFunction(() => document.querySelector('#health').textContent.includes('Brak transmisji'));
  assert.equal(attempts, 1);
  await a.evaluate(() => document.querySelectorAll('nav button')[1].click());
  assert.equal(await a.$eval('#chat-action', (b) => b.getAttribute('aria-pressed')), 'true');
  clockShift = 120000;
  await a.waitForFunction(() => document.querySelector('#health').textContent.includes('Czat połączony'));
  assert.equal(attempts, 2);
  await a.reload();
  await a.waitForSelector('#chat-action');
  assert.equal(attempts, 2);
  assert.equal(await a.$eval('#chat-action', (b) => b.textContent), 'Wyłącz autołączenie');
  await a.click('#chat-action');
  await a.waitForFunction(() => document.querySelector('#chat-action').textContent === 'Włącz autołączenie');
  assert.equal(disconnects, 2);
  clockShift = 0;
  await layouts(a);
  await a.setViewport({ width: 375, height: 812 });
  await layouts(a);
  await a.setViewport({ width: 1280, height: 890 });
  await a.evaluate(() => document.querySelectorAll('nav button')[3].click());
  const invite = await a.$eval('.copy input', (e) => e.value);
  assert.equal(invite, base + '/song-request');
  assert.equal(await a.$$eval('header select', (x) => x.length), 1);
  assert.equal(await a.$eval('header a[href$="/song-request"]', (el) => el.href), invite);
  await a.evaluate(() => document.querySelectorAll('nav button')[2].click());
  const add = async (p, q) => {
    await p.type('#request input', q);
    await p.click('#request button');
    await p.waitForFunction(() => !document.querySelector('#request input').value);
  };
  await add(a, 'M7lc1UVf-VE');
  await a.waitForFunction(() => document.querySelector('#count').textContent === '1');
  assert.equal(await a.$eval('#waiting', (e) => e.textContent), '0');
  await a.click('#current button');
  await a.waitForFunction(() => document.querySelector('#count').textContent === '2');
  assert.equal(await a.$eval('#waiting', (e) => e.textContent), '1');
  assert.equal(
    await a.$eval('#current strong', (e) => e.textContent),
    await a.$eval('#upcoming strong', (e) => e.textContent)
  );
  async function checkTrackLinks(page, selector, video) {
    const links = await page.$$eval(
      selector + ' a.track-title-link, ' + selector + ' a.track-cover-link',
      (xs) => xs.map((x) => ({ href: x.href, target: x.target, rel: x.rel, drag: x.draggable }))
    );
    assert.equal(links.length, 2);
    for (const link of links) {
      assert.equal(link.href, 'https://www.youtube.com/watch?v=' + video);
      assert.equal(link.target, '_blank');
      assert.ok(link.rel.split(/\s+/).includes('noopener'));
      assert.ok(link.rel.split(/\s+/).includes('noreferrer'));
      assert.equal(link.drag, false);
    }
  }
  await checkTrackLinks(a, '#current', 'M7lc1UVf-VE');
  await checkTrackLinks(a, '#upcoming', 'M7lc1UVf-VE');
  assert.equal(
    await a.$$eval('#history a.track-title-link, #pending a.track-title-link', (xs) => xs.length),
    0
  );
  await a.evaluate(() => document.querySelectorAll('nav button')[3].click());
  assert.equal(await a.$$eval('.track-title-link,.track-cover-link', (xs) => xs.length), 0);
  await a.evaluate(() => document.querySelectorAll('nav button')[2].click());
  if (process.env.MALINA_SHOTS) await a.screenshot({ path: process.env.MALINA_SHOTS + '/live-queue.png' });
  await a.click('.controls .primary');
  if (real) {
    await new Promise((r) => setTimeout(r, 20000));
    const result = await a.evaluate(() => ({
      frame: document.querySelector('.stage iframe')?.src?.split('?')[0],
      sync: document.querySelector('.sync')?.textContent,
      play: document.querySelector('.controls .primary')?.hidden,
    }));
    console.log('Real iframe probe (fixture metadata only)', result, errors);
    const frame = a.frames().find((f) => f.url().startsWith('https://www.youtube-nocookie.com/embed/'));
    if (frame)
      console.log('Player status', await frame.evaluate(() => document.body.innerText.slice(0, 320)));
    assert.ok(result.frame?.startsWith('https://www.youtube-nocookie.com/'));
  } else {
    await new Promise((r) => setTimeout(r, 1400));
    const b = await tab(390);
    await b.goto(base);
    await b.waitForSelector('.song-entry');
    assert.equal(await b.$eval('.song-entry', (e) => e.href), invite);
    await b.click('.song-entry');
    await b.waitForSelector('#sign-in a', { visible: true });
    assert.equal(await b.$eval('#request', (e) => e.hidden), true);
    assert.equal(await b.$eval('#count', (e) => e.textContent), '2');
    assert.equal(await b.$('.round'), null);
    assert.equal(await b.$eval('#jump', (e) => e.getAttribute('href')), '#queue');
    assert.equal(await b.$eval('#queue #waiting', (e) => e.textContent), '1');
    assert.match(await b.$eval('#upcoming .requester-line', (e) => e.textContent), /Dodał: Host · WWW/);
    assert.match(await b.$eval('#current .requester-line', (e) => e.textContent), /Dodał: Host/);
    await checkTrackLinks(b, '#current', 'M7lc1UVf-VE');
    await checkTrackLinks(b, '#upcoming', 'M7lc1UVf-VE');

    assert.equal(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.MALINA_SHOTS)
      await b.screenshot({ path: process.env.MALINA_SHOTS + '/live-public.png', fullPage: true });
    await Promise.all([b.waitForNavigation(), b.click('#sign-in a')]);
    await b.waitForSelector('#request input', { visible: true });
    assert.equal(b.url(), invite);
    assert.equal(await b.$eval('#account strong', (el) => el.textContent), 'Listener');
    await b.click('.controls .primary');
    await add(b, 'dQw4w9WgXcQ');
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '2');
    assert.ok(await a.$eval('#upcoming', (el) => el.textContent.includes('Listener')));
    await b.waitForFunction(() =>
      [...document.querySelectorAll('#upcoming .requester-line')].some((x) =>
        x.textContent.includes('Dodał: Listener · WWW')
      )
    );
    assert.equal(await b.$eval('#count', (e) => e.textContent), '3');
    // User-controlled mute is independent per browser and persists across track loads.
    await b.waitForFunction(() => !!window.fixturePlayer);
    const audio = async (p) =>
      p.evaluate(() => ({
        muted: window.fixturePlayer.isMuted(),
        volume: window.fixturePlayer.volume,
        pressed: document.querySelector('.mute-toggle').getAttribute('aria-pressed'),
      }));
    assert.equal((await audio(a)).muted, false);
    await b.click('.mute-toggle');
    assert.equal((await audio(b)).muted, true);
    assert.equal((await audio(b)).pressed, 'true');
    assert.equal((await audio(a)).muted, false);

    await a.click('.controls .icon');
    await b.waitForFunction(() => document.querySelector('#count').textContent === '2');
    assert.ok(await b.$eval('#current strong', (e) => e.textContent.includes('M7lc1')));
    assert.equal((await audio(b)).muted, true);
    assert.equal((await audio(b)).pressed, 'true');
    assert.equal((await audio(a)).muted, false);

    await new Promise((r) => setTimeout(r, 1400));
    const timeline = async (p) => p.$eval('.timeline', (el) => Number(el.value));
    await new Promise((r) => setTimeout(r, 550));
    const times = await Promise.all([timeline(a), timeline(b)]);
    assert.ok(times[0] > 1 && Math.abs(times[0] - times[1]) < 1);
    const clocks = await Promise.all(
      [a, b].map((p) => p.evaluate(() => window.fixturePlayer.getCurrentTime()))
    );
    assert.ok(Math.abs(clocks[0] - clocks[1]) < 1);
    console.log('Late join · timeline seconds', times, 'simulated clocks', clocks);
    await a.$eval('.timeline', (el) => {
      el.value = 81;
      el.dispatchEvent(new Event('change'));
    });
    await b.waitForFunction(() => +document.querySelector('.timeline').value >= 81);
    await a.click('.round');
    await b.waitForFunction(
      () =>
        document.querySelector('.timeline').value >= 81 &&
        document.querySelector('.deck .eyebrow').textContent.includes('Wstrzymano')
    );
    await new Promise((r) => setTimeout(r, 700));
    const paused = await timeline(b);
    await new Promise((r) => setTimeout(r, 450));
    assert.equal(paused, await timeline(b));
    await a.click('.round');
    await a.click('.controls .icon');
    await b.waitForFunction(() => document.querySelector('.track').textContent.includes('dQw4'));
    await b.waitForFunction(
      () => window.fixturePlayer?.vid === 'dQw4w9WgXcQ' && window.fixturePlayer.isMuted()
    );
    assert.equal((await audio(b)).pressed, 'true');
    assert.equal((await audio(a)).muted, false);
    // Changing the volume slider cannot accidentally cancel a deliberate mute.
    await b.$eval('.volume', (el) => {
      el.value = 37;
      el.dispatchEvent(new Event('input'));
    });
    assert.deepEqual(await audio(b), { muted: true, volume: 37, pressed: 'true' });
    await b.click('.mute-toggle');
    assert.deepEqual(await audio(b), { muted: false, volume: 37, pressed: 'false' });
    await b.click('.mute-toggle');
    // Reload and start again: the local preference is restored before playback.
    await b.reload();
    await b.waitForSelector('.mute-toggle');
    assert.equal(await b.$eval('.mute-toggle', (el) => el.getAttribute('aria-pressed')), 'true');
    assert.equal(await b.$eval('.listen-toggle', (el) => el.getAttribute('aria-pressed')), 'true');
    await b.waitForFunction(() => window.fixturePlayer?.isMuted());
    assert.deepEqual(await audio(b), { muted: true, volume: 37, pressed: 'true' });
    await b.click('.mute-toggle');
    assert.deepEqual(await audio(b), { muted: false, volume: 37, pressed: 'false' });

    await b.setOfflineMode(true);
    await new Promise((r) => setTimeout(r, 1200));
    await b.setOfflineMode(false);
    await a.$eval('.timeline', (el) => {
      el.value = 47;
      el.dispatchEvent(new Event('change'));
    });
    await b.waitForFunction(() => +document.querySelector('.timeline').value >= 47);
    await a.evaluate(() => document.querySelectorAll('nav button')[6].click());
    const src = await a.$eval('.copy input', (e) => e.value);
    const overlay = await tab(640);
    await overlay.goto(src);
    await overlay.waitForSelector('.overlaybox');
    assert.ok(src.includes('/overlay/tiktok/now/'));
    assert.equal(await overlay.$$eval('a, .track-title-link, .track-cover-link', (xs) => xs.length), 0);
    assert.equal(await a.$$eval('.copy input', (els) => els.length), 4);
    assert.ok(!(await a.evaluate(() => /Test Overlay|Adres diagnostyczny/.test(document.body.innerText))));
    assert.ok(await a.$eval('.track', (e) => e.textContent.includes('dQw4')));
    await overlay.goto(src + '/green');
    await overlay.waitForSelector('.overlaybox');
    assert.equal(await overlay.$('#status'), null);
    assert.equal(attempts, 2);
    assert.equal(
      await overlay.evaluate(() => getComputedStyle(document.body).backgroundColor),
      'rgb(0, 255, 0)'
    );
    await a.evaluate(() => document.querySelectorAll('nav button')[2].click());
    await a.click('#current button');
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '1');
    assert.equal(await b.$('#clear-queue'), null);
    const playing = await a.$eval('#current strong', (e) => e.textContent);
    a.once('dialog', (d) => d.dismiss());
    await a.click('#clear-queue');
    assert.equal(await a.$eval('#waiting', (e) => e.textContent), '1');
    a.once('dialog', (d) => d.accept());
    await a.click('#clear-queue');
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '0');
    await b.waitForFunction(() => document.querySelector('#waiting').textContent === '0');
    assert.equal(await a.$eval('#current strong', (e) => e.textContent), playing);
    assert.equal(await b.$eval('#current strong', (e) => e.textContent), playing);
    // Import a playlist beyond the former 200-item cut-off and add every track.
    await a.evaluate(() => document.querySelectorAll('nav button')[4].click());
    await a.waitForSelector('#playlist-url');
    await a.type('#playlist-url', 'https://www.youtube.com/playlist?list=PLfixture12345');
    await a.click('#playlist-import');
    await a.waitForFunction(() =>
      document.querySelector('#playlist-import-status')?.textContent.includes('205')
    );
    await a.waitForFunction(() => document.querySelector('#library')?.textContent.includes('Utwory: 205'));
    assert.equal(await a.$$eval('#library .song', (xs) => xs.length), 205);
    a.once('dialog', (d) => d.accept());
    await a.evaluate(() =>
      [...document.querySelectorAll('#library button')]
        .find((x) => x.textContent.includes('Dodaj całą playlistę'))
        .click()
    );
    await a.waitForFunction(() => document.querySelector('#waiting')?.textContent === '205');
    await b.waitForFunction(() => document.querySelector('#waiting')?.textContent === '205');
    assert.equal(await b.$$eval('#upcoming .song', (xs) => xs.length), 205);
    assert.ok(await b.$eval('#upcoming .song:last-child strong', (e) => e.textContent.includes('204')));
    assert.equal(await a.$eval('#current strong', (e) => e.textContent), playing);
    assert.ok(await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    a.once('dialog', (d) => d.accept());
    await a.click('#clear-queue');
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '0');
    await b.waitForFunction(() => document.querySelector('#waiting').textContent === '0');
    // Exercise the new member picker instead of assigning raw IDs through API.
    await a.evaluate(() => document.querySelectorAll('nav button')[5].click());
    await a.waitForFunction(() => document.querySelectorAll('#discord-staff-list .staff-entry').length === 3);
    assert.ok(await a.$eval('#save-staff', (b) => b.disabled));
    assert.equal(await a.$$eval('#staff-access input', (xs) => xs.map((x) => x.type).join(',')), 'search');
    await a.type('#staff-access input[type=search]', 'lukasz');
    await a.waitForFunction(() => document.querySelectorAll('#discord-staff-list .staff-entry').length === 1);
    assert.match(await a.$eval('#discord-staff-list', (e) => e.textContent), /Łukasz Moderator/);
    await a.$eval('#discord-staff-list button:last-child', (b) => b.click());
    assert.match(await a.$eval('#selected-staff', (e) => e.textContent), /Łukasz Moderator/);
    assert.equal(await a.$eval('#save-staff', (b) => b.disabled), false);
    // Remove and re-add without affecting the saved permission state.
    await a.$eval('#selected-staff .staff-remove', (b) => b.click());
    assert.ok(await a.$eval('#save-staff', (b) => b.disabled));
    await a.$eval('#discord-staff-list button:last-child', (b) => b.click());
    assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await Promise.all([a.waitForNavigation(), a.$eval('#save-staff', (b) => b.click())]);
    await a.waitForFunction(() =>
      document.querySelector('#selected-staff')?.textContent.includes('Łukasz Moderator')
    );
    assert.ok(await a.$eval('#save-staff', (b) => b.disabled));
    await a.evaluate(() => document.querySelectorAll('nav button')[2].click());
    nextCode = 'mod';
    const m = await tab(390);
    await m.goto(base + '/live?guild=' + guild);
    await m.waitForSelector('a[href="/auth/discord?next=live"]');
    await Promise.all([m.waitForNavigation(), m.click('a[href="/auth/discord?next=live"]')]);
    await m.waitForSelector('#waiting');
    nextCode = 'mock';
    assert.equal(await m.$$eval('nav button', (x) => x.length), 9);
    assert.ok(await m.$eval('header', (x) => x.textContent.includes('Moderator muzyki')));
    await add(m, 'M7lc1UVf-VE');
    await m.waitForFunction(() => document.querySelector('#waiting').textContent === '1');
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '1');
    m.once('dialog', (d) => d.accept());
    const cleared = m.waitForResponse(
      (r) => r.url().endsWith('/api/live/admin') && r.request().postData()?.includes('"op":"clearQueue"')
    );
    await m.$eval('#clear-queue', (e) => e.click());
    const result = await cleared;
    assert.equal(result.status(), 200);
    assert.deepEqual(await result.json(), { cleared: 1 });
    await m.waitForFunction(() => document.querySelector('#waiting').textContent === '0');
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '0');
    await add(m, 'https://youtube.com/playlist?list=PL8hmqMPke_OVQEqiAKhgsW5yYvpqfmYlA&si=5N_CzJj5GvCmcDTH');
    await m.waitForFunction(() => document.querySelector('#waiting').textContent === '205');
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '205');
    await b.waitForFunction(() => document.querySelector('#waiting').textContent === '205');
    assert.equal(await m.$$eval('nav button', (xs) => xs.length), 9);
    m.once('dialog', (d) => d.accept());
    await m.$eval('#clear-queue', (e) => e.click());
    await m.waitForFunction(() => document.querySelector('#waiting').textContent === '0');
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '0');

    // All operational studio tabs are usable by moderators.
    await m.evaluate(() => document.querySelectorAll('nav button')[4].click());
    await m.waitForSelector('#playlist-url');
    await m.waitForSelector('#library select');
    await m.evaluate(() => document.querySelectorAll('nav button')[5].click());
    await m.waitForSelector('#blocklists');
    assert.equal(await m.$('#staff-access'), null);
    assert.equal(await m.$('#block-load-members'), null);
    await m.evaluate(() => document.querySelectorAll('nav button')[6].click());
    assert.equal(await m.$$eval('.copy input', (xs) => xs.length), 4);
    await m.evaluate(() => document.querySelectorAll('nav button')[8].click());
    assert.equal(await m.$('input[type=password]'), null);
    await m.evaluate(() => document.querySelectorAll('nav button')[0].click());
    await m.waitForSelector('#chat-action');
    assert.ok(await m.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await m.close();
    // New blocklist UI: direct URL, channel selected from history,
    // Discord member selected by name, and contextual block menu.
    await a.evaluate(() => document.querySelectorAll('nav button')[5].click());
    await a.waitForFunction(
      () => document.querySelector('#blocklists [data-kind=channel] .block-track')?.options.length > 1
    );
    await a.setViewport({ width: 375, height: 812 });
    assert.ok(
      await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      'blocklist mobile overflow'
    );
    const song = '#blocklists [data-kind=song]';
    await a.type(song + ' .block-direct', 'https://youtu.be/AbCdEfGhI01');
    a.once('dialog', (d) => d.accept());
    await a.$eval(song + ' .block-add', (b) => b.click());
    await a.waitForSelector(song + ' .staff-remove');
    assert.match(await a.$eval(song, (e) => e.textContent), /AbCdEfGhI01/);
    a.once('dialog', (d) => d.accept());
    await a.$eval(song + ' .staff-remove', (b) => b.click());
    await a.waitForFunction((sel) => !document.querySelector(sel + ' .staff-remove'), {}, song);
    const channelGroup = '#blocklists [data-kind=channel]';
    await a.$eval(channelGroup + ' .block-track', (e) => {
      e.selectedIndex = 1;
      e.dispatchEvent(new Event('change'));
    });
    a.once('dialog', (d) => d.accept());
    await a.$eval(channelGroup + ' .block-from-track', (b) => b.click());
    await a.waitForSelector(channelGroup + ' .staff-remove');
    a.once('dialog', (d) => d.accept());
    await a.$eval(channelGroup + ' .staff-remove', (b) => b.click());
    await a.waitForFunction((sel) => !document.querySelector(sel + ' .staff-remove'), {}, channelGroup);
    await a.$eval('#block-load-members', (b) => b.click());
    await a.waitForFunction(() => document.querySelector('#block-discord-person').options.length === 4);
    await a.select('#block-discord-person', '123456789012345683');
    a.once('dialog', (d) => d.accept());
    await a.$eval('#block-discord-add', (b) => b.click());
    await a.waitForFunction(() => document.querySelector('#blocklists [data-kind=user] .staff-remove'));
    assert.match(await a.$eval('#blocklists [data-kind=user]', (e) => e.textContent), /Another viewer/);
    a.once('dialog', (d) => d.accept());
    await a.$eval('#blocklists [data-kind=user] .staff-remove', (b) => b.click());
    await a.waitForFunction(() => !document.querySelector('#blocklists [data-kind=user] .staff-remove'));
    await a.evaluate(() => document.querySelectorAll('nav button')[2].click());
    await a.$eval('#current .block-action', (b) => b.click());
    await a.waitForSelector('.block-dialog[open]');
    assert.equal(await a.$$eval('.block-dialog .block-choice', (xs) => xs.length), 3);
    await a.$eval('.block-dialog .icon', (b) => b.click());
    await a.waitForFunction(() => !document.querySelector('.block-dialog'));
    await a.setViewport({ width: 1280, height: 890 });
    // Empty queue must not turn local listening off or destroy the iframe.
    await a.evaluate(() => document.querySelectorAll('nav button')[2].click());
    await a.waitForFunction(() => document.querySelector('#waiting').textContent === '0');
    await b.evaluate(() => (window.savedPlayer = window.fixturePlayer));
    await a.click('.controls .icon');
    await b.waitForFunction(() => document.querySelector('#count').textContent === '0');
    await b.waitForFunction(() => document.querySelector('.sync').textContent.includes('czekam na utwór'));
    assert.equal(await b.$eval('.listen-toggle', (el) => el.getAttribute('aria-pressed')), 'true');
    assert.ok(
      await b.evaluate(() => window.fixturePlayer === window.savedPlayer && !window.savedPlayer.destroyed)
    );
    await add(a, 'M7lc1UVf-VE');
    await b.waitForFunction(
      () => window.fixturePlayer?.vid === 'M7lc1UVf-VE' && window.fixturePlayer.getPlayerState() === 1
    );
    assert.ok(await b.evaluate(() => window.fixturePlayer === window.savedPlayer));
    // Switching off is independent of the global queue and persists through reload.
    await b.click('.listen-toggle');
    assert.equal(await b.$eval('.listen-toggle', (el) => el.getAttribute('aria-pressed')), 'false');
    assert.ok(await b.evaluate(() => window.savedPlayer.destroyed));
    await a.click('.round');
    await b.waitForFunction(() =>
      document.querySelector('.deck .eyebrow').textContent.includes('Wstrzymano')
    );
    await a.click('.round');
    await b.waitForFunction(
      () => !document.querySelector('.deck .eyebrow').textContent.includes('Wstrzymano')
    );
    assert.equal(await b.$eval('.listen-toggle', (el) => el.getAttribute('aria-pressed')), 'false');
    assert.ok(await b.evaluate(() => window.fixturePlayer === window.savedPlayer));

    await a.click('.controls .icon');
    await b.waitForFunction(() => document.querySelector('#count').textContent === '0');
    await add(a, 'dQw4w9WgXcQ');
    await b.waitForFunction(() => document.querySelector('.track').textContent.includes('dQw4'));
    assert.ok(await b.evaluate(() => window.fixturePlayer === window.savedPlayer));
    await b.reload();
    await b.waitForSelector('.listen-toggle');
    assert.equal(await b.$eval('.listen-toggle', (el) => el.getAttribute('aria-pressed')), 'false');
    await a.click('.controls .icon');
    await b.waitForFunction(() => document.querySelector('#count').textContent === '0');
    // It is possible to arm listening even before the next track arrives.
    await b.click('.listen-toggle');
    assert.equal(await b.$eval('.listen-toggle', (el) => el.getAttribute('aria-pressed')), 'true');
    await add(a, 'M7lc1UVf-VE');
    await b.waitForFunction(
      () => window.fixturePlayer?.vid === 'M7lc1UVf-VE' && window.fixturePlayer.getPlayerState() === 1
    );
    await Promise.all([b.waitForNavigation(), b.click('#account button')]);
    await b.waitForSelector('#sign-in a', { visible: true });
    assert.equal(await b.$eval('#request', (e) => e.hidden), true);
    await a.click('header button[aria-label=English]');
    await a.waitForFunction(() => document.documentElement.lang === 'en');
    assert.deepEqual(errors, []);
    console.log(
      'PASS 9 pages x 2 widths, EN, PL, staff picker search/select/remove/save, block lists URL/channel/member, contextual block menu, moderator login and direct playlist, public queue, 205-track playlist import/enqueue/clear, Discord listener, persistent local mute and listening across empty queue, off/on and reload, repeat, requests, logout, seek, pause/resume, skip, silent automatic TikTok retry and stop, OBS. Mock YouTube player.'
    );
  }
} finally {
  await browser?.close();
  proxy.closeAllConnections();
  proxy.close();
  app.closeAllConnections();
  app.close();
}
