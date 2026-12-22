// Isolated browser checks by default. For HTTPS pass {room, tokens} on stdin, never in argv or logs.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createPanel } from '../src/dashboard.js';
import { engine } from '../src/live/engine.js';
import { communityGuild } from '../web/genshin-channels.js';
const { default: puppeteer } = await import(process.env.MALINA_PUPPETEER || 'puppeteer-core');
const sizes = { now: [640, 180], queue: [640, 420], alert: [640, 180], chat: [480, 420] };
const live = Boolean(process.env.MALINA_OVERLAY_ORIGIN);
let origin = process.env.MALINA_OVERLAY_ORIGIN;
let app,
  dir,
  browser,
  room,
  tokens,
  at = 'setup';
try {
  if (live) {
    assert.ok(new URL(origin).origin === origin && origin.startsWith('https://'));
    ({ room, tokens } = JSON.parse(readFileSync(0, 'utf8')));
  } else {
    dir = mkdtempSync(join(tmpdir(), 'malina-overlay-'));
    const path = join(dir, 'fixture.sqlite');
    const service = engine({
      path,
      catalog: () => ({
        lookup: async (q) => ({
          title: 'Tytuł próbny ' + q,
          artist: 'Malina',
          video: q,
          duration: 180,
          checked: Date.now(),
          channel: 'demo',
        }),
      }),
    });
    const r = service.primary();
    room = r.id;
    for (const q of ['M7lc1UVf-VE', 'dQw4w9WgXcQ'])
      await service.act(r, { op: 'request', q }, { source: 'web', admin: true, id: 'test', name: 'Test' });
    tokens = service.state(r, 'admin').overlayTokens;
    service.close();
    app = createPanel({
      origin: 'https://fixture.invalid',
      clientId: communityGuild,
      liveOptions: { path },
      oauth: { ready: () => false },
    });
    app.prependListener('request', (req) => {
      req.headers.host = 'fixture.invalid';
    });
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    origin = 'http://127.0.0.1:' + app.address().port;
  }
  assert.ok(/^[\w-]{36}$/.test(room));
  browser = await puppeteer.launch({
    headless: true,
    env: { ...process.env, LD_LIBRARY_PATH: process.env.MALINA_TEST_BROWSER_LIBS || '' },
    executablePath: process.env.MALINA_TEST_CHROME,
    args: ['--disable-dev-shm-usage', '--disable-gpu', '--disable-background-timer-throttling'],
  });
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(9500);
  page.on('pageerror', () => errors.push('JavaScript'));
  page.on('request', (r) => {
    if (r.headers().cookie) errors.push('cookie');
    if (
      r.url().startsWith(origin) &&
      /\/(auth|api\/session|live\.js|live-player\.js)/.test(new URL(r.url()).pathname)
    )
      errors.push('panel dependency');
  });
  page.on('response', (r) => {
    if (r.url().startsWith(origin) && r.status() >= 400) errors.push('HTTP ' + r.status());
  });
  await page.evaluateOnNewDocument(() => {
    window.violations = 0;
    document.addEventListener('securitypolicyviolation', () => window.violations++);
    const native = window.WebSocket;
    if (location.pathname.includes('/green')) window.WebSocket = undefined;
    else
      window.WebSocket = function (url) {
        return (window.testWs = new native(url));
      };
  });
  if (!live)
    await page.evaluateOnNewDocument(() => {
      const send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.send = function (...args) {
        window.snapshot = this;
        return send.apply(this, args);
      };
    });
  let count = 0;
  for (const mode of ['obs', 'tiktok']) {
    for (const [kind, [width, height]] of Object.entries(sizes)) {
      assert.ok(/^[\w-]{43}$/.test(tokens[kind]));
      for (const suffix of ['', '/green']) {
        at = mode + ' ' + kind + ' ' + (suffix || 'normal');
        await page.setViewport({ width, height });
        const resp = await page.goto(
          origin + '/overlay/' + mode + '/' + kind + '/' + room + '/' + tokens[kind] + suffix,
          { waitUntil: 'domcontentloaded' }
        );
        assert.equal(resp.status(), 200);
        assert.equal(resp.request().redirectChain().length, 0);
        const ws = live && !suffix.includes('green');
        await page.waitForFunction(
          (t) => document.getElementById('root').getAttribute('data-connection') === t,
          {},
          ws ? 'WSS' : 'HTTPS polling'
        );
        for (const [w, h] of [
          [width, height],
          [320, 112],
          [960, 540],
        ]) {
          await page.setViewport({ width: w, height: h });
          await page.evaluate(
            () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())))
          );
          const result = await page.evaluate(() => {
            const card = document.querySelector('.overlaybox'),
              status = document.querySelector('#status');
            const rect = card?.getBoundingClientRect();
            const bottom = innerHeight;
            return {
              visible: !!(rect && rect.width > 0 && rect.height > 0),
              fits: !rect || (rect.bottom <= bottom + 1 && rect.right <= innerWidth + 1),
              bg: getComputedStyle(document.body).backgroundColor,
              hasStatus: !!status,
              violations: window.violations,
            };
          });
          assert.equal(result.violations, 0);
          assert.equal(
            await page.$$eval('a, [role=link], .track-title-link, .track-cover-link', (xs) => xs.length),
            0
          );
          assert.equal(result.bg, suffix.includes('green') ? 'rgb(0, 255, 0)' : 'rgba(0, 0, 0, 0)');
          assert.equal(result.hasStatus, false);
          assert.ok(result.fits);
          if (!live && kind === 'now') {
            await page.evaluate(() => {
              const xhr = window.snapshot,
                data = JSON.parse(xhr.responseText);
              const feed = (next) => {
                Object.defineProperty(xhr, 'responseText', {
                  configurable: true,
                  value: JSON.stringify(next),
                });
                xhr.onload();
              };
              const current = document.querySelector('.now .song');
              if (!document.querySelector('.progress-fill')) throw Error('missing progress');
              feed({ ...data, server: Date.now() });
              if (current !== document.querySelector('.now .song')) throw Error('same state rebuilt');
              feed({
                ...data,
                current: { ...data.current, id: 'next-song', title: 'Next' },
                offset: 40,
                playing: false,
                server: Date.now(),
              });
              if (!document.querySelector('.motion-side')) throw Error('no slide');
              if (!document.querySelector('.progress-time').textContent.includes('0:40'))
                throw Error('bad progress');
              delete xhr.responseText;
              xhr.onload();
            });
          }
          if (kind === 'queue') {
            assert.equal(await page.$$eval('.queue .song', (rows) => rows.length), 6);
            if (!live) {
              await page.evaluate(() => {
                const xhr = window.snapshot;
                const data = JSON.parse(xhr.responseText);
                const titles = () =>
                  Array.from(document.querySelectorAll('.queue strong'), (n) => n.textContent);
                if (
                  !data.current ||
                  titles()[0] !== data.current.title ||
                  titles()[1] !== data.queue[0].title
                )
                  throw Error('queue order');
                const layout = () =>
                  JSON.stringify(
                    Array.from(document.querySelectorAll('.queue, .queue .song'), (row) => [
                      row.offsetTop,
                      row.offsetHeight,
                    ])
                  );
                const before = layout();
                for (const n of [0, 1, 5, 8, 0]) {
                  const queue = Array.from({ length: n }, (_, i) => ({
                    title: i + 'x'.repeat(160),
                    name: 'Test',
                  }));
                  Object.defineProperty(xhr, 'responseText', {
                    configurable: true,
                    value: JSON.stringify({ ...data, current: n ? data.current : null, queue }),
                  });
                  xhr.onload();
                  if (
                    layout() !== before ||
                    (n >= 5 && titles()[5] !== queue[4].title) ||
                    (!n && titles()[1] !== '—')
                  )
                    throw Error('unstable queue');
                }
                const feed = (next) => {
                  Object.defineProperty(xhr, 'responseText', {
                    configurable: true,
                    value: JSON.stringify(next),
                  });
                  xhr.onload();
                };
                feed({ ...data, current: data.current, queue: data.queue });
                const first = document.querySelector('.queue .song');
                feed({ ...data, server: Date.now() });
                if (first !== document.querySelector('.queue .song')) throw Error('same queue rebuilt');
                feed({ ...data, current: data.queue[0], queue: [data.current] });
                if (!document.querySelector('.queue .song').style.transition.includes('transform'))
                  throw Error('no queue movement');
                feed({ ...data, compact: true, motion: false, showEta: false });
                if (
                  document.querySelectorAll('.queue .song').length !== 6 ||
                  !document.querySelector('.queue.compact') ||
                  document.querySelector('.queue .motion-rise') ||
                  document.querySelector('[data-eta]')
                )
                  throw Error('compact/custom options');
                delete xhr.responseText;
                xhr.onload();
              });
            }
          }
          if ((mode === 'tiktok' && kind !== 'alert') || (!live && ['now', 'queue'].includes(kind)))
            assert.ok(result.visible);
        }
        if (!live && kind === 'alert') {
          await page.evaluate(() => {
            const xhr = window.snapshot,
              data = JSON.parse(xhr.responseText),
              at = Date.now();
            const one = {
              id: 'add:first',
              type: 'added',
              at,
              song: { id: 'first', title: 'Added', duration: 90, source: 'discord' },
              position: 2,
              waitSeconds: 120,
            };
            const feed = (next) => {
              Object.defineProperty(xhr, 'responseText', { configurable: true, value: JSON.stringify(next) });
              xhr.onload();
            };
            feed({ ...data, alertSeconds: 4, alert: one, alerts: [one], server: at });
            const box = document.querySelector('.alert');
            if (
              !box?.classList.contains('motion-drop') ||
              !box.textContent.includes('#2') ||
              !box.textContent.includes('Discord')
            )
              throw Error('missing alert metadata');
            feed({ ...data, alertSeconds: 4, alert: one, alerts: [one], server: at + 10 });
            if (box !== document.querySelector('.alert')) throw Error('duplicate alert restarted');
            const two = {
              id: 'skip:second',
              type: 'skipped',
              at,
              song: { id: 'second', title: 'Skipped', duration: 90 },
              byVote: true,
            };
            feed({ ...data, alertSeconds: 4, alert: two, alerts: [one, two], server: at + 20 });
            if (box !== document.querySelector('.alert')) throw Error('active alert replaced');
            delete xhr.responseText;
          });
        }
        if (!live && kind === 'alert' && !suffix) {
          await page.waitForFunction(
            () => document.querySelector('.alert .label')?.textContent.includes('głosowaniem'),
            { timeout: 8000 }
          );
          assert.ok(await page.$('.alert.motion-drop'));
        }
        if (!live && kind === 'chat') {
          await page.evaluate(() => {
            const xhr = window.snapshot,
              data = JSON.parse(xhr.responseText);
            const feed = (next) => {
              Object.defineProperty(xhr, 'responseText', { configurable: true, value: JSON.stringify(next) });
              xhr.onload();
            };
            const one = { id: 'chat1', name: 'Test', text: 'Hi', at: Date.now() };
            feed({ ...data, chat: [one] });
            const two = { id: 'chat2', name: 'Test', text: 'Next', at: Date.now() };
            feed({ ...data, chat: [one, two] });
            const rows = document.querySelectorAll('.comment.motion-rise');
            if (rows.length !== 1 || !rows[0].textContent.includes('Next')) throw Error('chat animation');
            const box = document.querySelector('.chat');
            feed({ ...data, chat: [one, two] });
            if (box !== document.querySelector('.chat')) throw Error('chat redraw');
            delete xhr.responseText;
          });
        }
        if (!live && process.env.MALINA_SHOTS && mode === 'tiktok' && suffix === '') {
          await page.setViewport({ width, height });
          await page.screenshot({
            path: join(process.env.MALINA_SHOTS, 'overlay-' + kind + '.png'),
            omitBackground: true,
          });
        }
        count++;
      }
      console.log(mode, kind, width, height, 'PASS x2');
    }
  }
  if (live) {
    at = 'reconnect';
    await page.goto(origin + '/overlay/tiktok/now/' + room + '/' + tokens.now);
    const connected = (t) =>
      page.waitForFunction(
        (value) => document.getElementById('root').getAttribute('data-connection') === value,
        { timeout: 48000 },
        t
      );
    await connected('WSS');
    await page.evaluate(() => window.testWs.close());
    await connected('HTTPS polling');
    console.log('WSS -> HTTPS fallback OK');
    await connected('WSS');
    console.log('HTTPS -> WSS recovery OK');
  }
  assert.equal((await context.cookies()).length, 0);
  assert.deepEqual(errors, []);
  console.log('PASS', count, 'anonymous URLs, three sizes, no CSP/JS errors or cookies');
} catch (err) {
  console.error(
    'FAIL',
    at,
    err.name,
    err.code || '',
    err.stack
      ?.split('\n')
      .find((line) => line.includes('overlay-smoke.mjs:'))
      ?.split('overlay-smoke.mjs:')
      .pop()
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  app?.closeAllConnections();
  app?.close();
  if (dir) rmSync(dir, { recursive: true, force: true });
}
