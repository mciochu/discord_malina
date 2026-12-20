// Run from the repository with node scripts/update-enka.mjs. No player data or bot token required.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { downloadCatalog, source } from '../src/enka-catalog.js';
import assert from 'node:assert/strict';

const dest = new URL('../src/enka-index.json', import.meta.url);
const next = new URL('../src/enka-index.json.tmp', import.meta.url);
const index = await downloadCatalog();
const old = await readFile(dest, 'utf8').then(JSON.parse, (e) => {
  if (e.code !== 'ENOENT') throw e;
});
for (const [group, entries] of Object.entries(index)) {
  for (const id of Object.keys(old?.[group] ?? {})) assert.ok(entries[id], group + ' missing ' + id);
  console.log(group, Object.keys(entries).length);
}
const rows = Object.entries(index).map(
  ([group, entries]) =>
    '  "' +
    group +
    '": {\n' +
    Object.entries(entries)
      .map(([id, item]) => '    "' + id + '": ' + JSON.stringify(item))
      .join(',\n') +
    '\n  }'
);
const unchanged = old && Object.keys(index).every((k) => JSON.stringify(old[k]) === JSON.stringify(index[k]));
if (!unchanged) {
  const contents =
    '{\n  "source": "' + source + '",\n  "updated": ' + Date.now() + ',\n' + rows.join(',\n') + '\n}\n';
  JSON.parse(contents);
  await writeFile(next, contents, { flag: 'wx' });
  await rename(next, dest);
}
