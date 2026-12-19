import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

test(
  'launch a real dashboard through the active release symlink',
  { timeout: 10000, skip: process.platform === 'win32' },
  async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'malina-web-'));
    symlinkSync(process.cwd(), join(dir, 'active'), 'dir');
    const child = spawn(process.execPath, [join(dir, 'active/src/dashboard.js')], {
      cwd: dir,
      env: {
        PUBLIC_ORIGIN: 'https://test.local',
        DISCORD_CLIENT_ID: '145678901234567890',
        MALINA_PORT: '0',
        MALINA_RELEASE_ROOT: dir,
      },
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    t.after(() => {
      child.kill();
      rmSync(dir, { recursive: true });
    });
    const result = await Promise.race([once(child.stdout, 'data'), once(child, 'exit')]);
    const match = /Malina panel ready (\d+)/.exec(String(result[0]));
    assert.ok(match, 'Server must listen when started through the release symlink');
    const { get } = await import('node:http');
    for (const [path, status, mime] of [
      ['/', 200],
      ['/app.js', 200],
      ['/common.js', 200],
      ['/channels.js', 200],
      ['/admin.js', 200],
      ['/workspace.css', 200],
      ['/src/channel-order.js', 200],
      ...['pandemonica', 'cerberus', 'azazel', 'justice', 'loremaster', 'lucifer', 'judgement'].map(
        (name) => ['/assets/' + name + '.png', 200, 'image/png']
      ),
      ['/assets/malina.png', 200, 'image/png'],
      ...['archivo-latin', 'archivo-latin-ext', 'barlow-latin', 'barlow-latin-ext'].map((name) => [
        '/assets/' + name + '.woff2',
        200,
        'font/woff2',
      ]),
      ['/assets/other.webp', 401],
      ['/assets/OFL-archivo.txt', 401],
      ['/api/session', 200],
      ['/api/status', 401],
    ]) {
      const res = await new Promise((resolve, reject) =>
        get({ host: '127.0.0.1', port: Number(match[1]), path, headers: { Host: 'test.local' } }, resolve).on(
          'error',
          reject
        )
      );
      res.resume();
      assert.equal(res.statusCode, status);
      if (mime) {
        assert.equal(res.headers['content-type'], mime);
        assert.equal(res.headers['x-content-type-options'], 'nosniff');
      } else assert.equal(res.headers['cache-control'], 'no-store');
      assert.match(res.headers['content-security-policy'], /font-src 'self';/);
    }
  }
);
