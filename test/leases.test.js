import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../src/store.js';
import { grant, expire, reason, memberRolesChanged, roomSignature, cleanupOne } from '../src/leases.js';
import { rehearse } from '../scripts/restore-rehearsal.mjs';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const guild = '123456789012345678',
  user = '223456789012345678',
  role = '323456789012345678';
test('offline encrypted restore migrates a copy while preserving every module and audit row', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'malina-test-v1-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, '2026-01-03.sqlite');
  const db = new DatabaseSync(file);
  db.exec(
    "CREATE TABLE modules(guild TEXT,name TEXT,enabled INTEGER,PRIMARY KEY(guild,name)); CREATE TABLE audit(id INTEGER PRIMARY KEY,guild TEXT,actor TEXT,action TEXT,target TEXT,time INTEGER); CREATE INDEX recent ON audit(guild,id DESC); PRAGMA user_version=1; INSERT INTO modules VALUES ('one','inventory',1),('two','settings',0);INSERT INTO audit VALUES(1,'one','a','test','b',1234);"
  );
  db.close();
  assert.equal((await rehearse(file)).modulesAndHistoryPreserved, true);
  const old = new DatabaseSync(file, { readOnly: true });
  assert.equal(old.prepare('PRAGMA user_version').get().user_version, 1);
  old.close();
});
async function fixture(t) {
  const s = openStore(':memory:');
  t.after(() => s.close());
  let removed = 0;
  const r = { id: role },
    me = { id: 'bot', permissions: { has: () => true }, roles: { highest: { comparePositionTo: () => 1 } } };
  const target = {
    id: user,
    manageable: true,
    roles: {
      cache: new Map([[role, r]]),
      add: async () => {},
      remove: async () => {
        removed++;
      },
    },
  };
  const entry = {
    targetId: user,
    executorId: me.id,
    reason: reason('lease'),
    changes: [{ key: '$add', new: [{ id: role }] }],
  };
  const g = {
    id: guild,
    members: { fetchMe: async () => me, fetch: async () => target },
    roles: { fetch: async () => r },
    fetchAuditLogs: async () => ({ entries: [entry] }),
  };
  await grant(s, g, target, r, me, 'actor', 1, 'lease');
  const job = s.claim(Date.now() + 65000);
  return { s, g, target, job, entry, removed: () => removed };
}
test('role expiry verifies latest grant and handles idempotent retry', async (t) => {
  const f = await fixture(t);
  assert.equal(await expire(f.s, f.g, f.job), 'expired');
  assert.equal(await expire(f.s, f.g, f.job), 'unowned');
  assert.equal(f.removed(), 1);
});
test('network failure is retried, confirmed missing member is terminal', async (t) => {
  const f = await fixture(t);
  f.g.members.fetch = async () => {
    throw Error('offline');
  };
  await assert.rejects(expire(f.s, f.g, f.job), /offline/);
  assert.equal(f.s.retryRole(f.job.id), true);
  f.g.members.fetch = async () => {
    throw { status: 404, code: 10007 };
  };
  assert.equal(await expire(f.s, f.g, f.job), 'absent');
  assert.equal(f.removed(), 0);
});
test('manual re-grants and revoked ownership never remove a role', async (t) => {
  const f = await fixture(t);
  f.entry.executorId = 'administrator';
  assert.equal(await expire(f.s, f.g, f.job), 'changed');
  assert.equal(f.removed(), 0);
  const b = await fixture(t);
  memberRolesChanged(b.s, b.target, { guild: b.g, id: user, roles: { cache: new Map() } });
  assert.equal(await expire(b.s, b.g, b.job), 'unowned');
  assert.equal(b.removed(), 0);
});
test('two empty observations, last-moment occupancy, changed purpose and disabled room cleanup', async (t) => {
  for (const change of ['join', 'rename', 'off', 'none']) {
    const s = openStore(':memory:');
    t.after(() => s.close());
    let deletes = 0,
      reads = 0;
    const c = {
      type: 2,
      guildId: guild,
      name: 'room',
      userLimit: 4,
      members: new Map(),
      deletable: true,
      delete: async () => deletes++,
    };
    const g = {
      id: guild,
      channels: {
        fetch: async () => {
          if (++reads === 3) {
            if (change === 'join') c.members.set('a', 1);
            if (change === 'rename') c.name = 'new';
          }
          return c;
        },
      },
    };
    s.put(guild, 'rooms', 'k', { signature: roomSignature(c) });
    const run = (now) => cleanupOne(g, s, s.list(guild, 'rooms')[0], now, () => change !== 'off');
    await run(5000);
    assert.equal(deletes, 0);
    await run(100000);
    assert.equal(deletes, change === 'none' ? 1 : 0);
  }
});
