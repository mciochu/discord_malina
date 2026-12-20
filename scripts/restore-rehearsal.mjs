import { DatabaseSync } from 'node:sqlite';
import { openStore } from '../src/store.js';
import { exportBackup, restoreBackup } from '../src/backup-export.js';
import { mkdirSync, mkdtempSync, rmSync, lstatSync, writeFileSync, copyFileSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes, createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
function check(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    const hash = createHash('sha256');
    for (const sql of [
      'SELECT guild,name,enabled FROM modules ORDER BY guild,name',
      'SELECT * FROM audit ORDER BY id',
    ]) {
      for (const row of db.prepare(sql).iterate()) hash.update(JSON.stringify(row));
    }
    return { version: db.prepare('PRAGMA user_version').get().user_version, digest: hash.digest('hex') };
  } finally {
    db.close();
  }
}
export async function rehearse(path) {
  const info = lstatSync(path);
  assert.ok(
    info.isFile() &&
      info.size > 0 &&
      info.size <= 128 * 1024 * 1024 &&
      /^\d{4}-\d\d-\d\d\.sqlite$/.test(basename(path))
  );
  const dir = mkdtempSync(join(tmpdir(), 'malina-restore-'));
  try {
    const fresh = join(dir, basename(path)),
      target = join(dir, 'vault'),
      key = join(dir, 'one-time.key'),
      copy = join(dir, 'copy.sqlite');
    copyFileSync(path, fresh);
    mkdirSync(target, { mode: 0o700 });
    const before = check(fresh);
    assert.equal(before.version, 1);
    writeFileSync(key, randomBytes(32), { mode: 0o600, flag: 'wx' });
    const archive = await exportBackup(fresh, target, key, { requireSeparateDevice: false });
    await restoreBackup(archive, copy, key);
    assert.deepEqual(check(copy), before);
    openStore(copy).close();
    const after = check(copy);
    assert.equal(after.version, 2);
    assert.equal(after.digest, before.digest);
    assert.deepEqual(check(fresh), before);
    return {
      restored: true,
      integrity: true,
      modulesAndHistoryPreserved: true,
      from: 1,
      to: 2,
      offsite: false,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  console.log(await rehearse(process.argv[2]));
