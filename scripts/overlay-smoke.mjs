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
const sizes = { now: [640, 140], queue: [640, 420], alert: [640, 140], chat: [480, 420] };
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
  if (!live) await page.evaluateOnNewDocument(() => {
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
          assert.equal(result.bg, suffix.includes('green') ? 'rgb(0, 255, 0)' : 'rgba(0, 0, 0, 0)');
          assert.equal(result.hasStatus, false);
          assert.ok(result.fits);
          if (kind === 'queue') {
            assert.equal(await page.$$eval('.queue .song', rows => rows.length), 6);
            if (!live) {
              await page.evaluate(() => {
                const xhr = window.snapshot;
                const data = JSON.parse(xhr.responseText);
                const titles = () => Array.from(document.querySelectorAll('.queue strong'), n => n.textContent);
                if (!data.current || titles()[0] !== data.current.title || titles()[1] !== data.queue[0].title)
                  throw Error('queue order');
                const layout = () => JSON.stringify(Array.from(document.querySelectorAll('.queue, .queue .song'),
                  row => [row.getBoundingClientRect().top, row.getBoundingClientRect().height]));
                const before = layout();
                for (const n of [0, 1, 5, 8, 0]) {
                  const queue = Array.from({length: n}, (_, i) => ({title: i + 'x'.repeat(160), name: 'Test'}));
                  Object.defineProperty(xhr, 'responseText', {configurable:true,
                    value: JSON.stringify({...data, current: n ? data.current : null, queue})});
                  xhr.onload();
                  if (layout() !== before || (n >= 5 && titles()[5] !== queue[4].title) ||
                      (!n && titles()[1] !== '—')) throw Error('unstable queue');
                }
                delete xhr.responseText;
                xhr.onload();
              });
            }
          }
          if ((mode === 'tiktok' && kind !== 'alert') || (!live && ['now', 'queue'].includes(kind)))
            assert.ok(result.visible);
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
