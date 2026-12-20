import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { renderCatalog } from '../scripts/catalog.mjs';
test('module inventory and preview documentation match the current implementation', () => {
  assert.equal(readFileSync(new URL('../MODULES.md', import.meta.url), 'utf8'), renderCatalog());
});
