import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateManifest } from '../src/module-host.js';
import { readFile } from 'node:fs/promises';
const sample = { id: 'inventory', name: 'Inventory', description: 'Read only', intervalMs: 300000 };
test('valid module manifest', () => assert.deepEqual(validateManifest([sample]), [sample]));
test('rejects duplicate IDs', () => assert.throws(() => validateManifest([sample, sample])));
test('rejects traversal', () => assert.throws(() => validateManifest([{ ...sample, id: '../config' }])));
test('rejects tiny interval', () => assert.throws(() => validateManifest([{ ...sample, intervalMs: 1 }])));
test('all declared modules import and expose their declared handler', async () => {
  const rows = validateManifest(
    JSON.parse(await readFile(new URL('../src/modules/manifest.json', import.meta.url)))
  );
  for (const m of rows)
    assert.equal(typeof (await import('../src/modules/' + m.id + '.js'))[m.kind ?? 'run'], 'function');
});
