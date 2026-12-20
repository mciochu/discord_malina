import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const manifest = JSON.parse(readFileSync(new URL('./brain-jokes-manifest.json', import.meta.url), 'utf8'));
export const jokeStats = { count: manifest.count, source: manifest.source };
const hash = (x) => createHash('sha256').update(x).digest('hex');
export function loadJokes(path = new URL('../data/brain-jokes.json', import.meta.url)) {
  const bytes = readFileSync(path);
  if (bytes.length > 1000000 || hash(bytes) !== manifest.sha256) throw Error('Joke corpus checksum mismatch');
  const rows = JSON.parse(bytes.toString('utf8'));
  if (!Array.isArray(rows) || rows.length !== manifest.count) throw Error('Invalid joke corpus size');
  const ids = new Set(),
    texts = new Set();
  for (const x of rows) {
    const entry = manifest.entries.find((y) => y.id === x.id);
    if (
      !entry ||
      entry.category !== x.category ||
      typeof x.text !== 'string' ||
      x.text.length > 280 ||
      x.text.length < 30 ||
      hash(x.text) !== entry.sha256 ||
      ids.has(x.id) ||
      texts.has(x.text) ||
      /<@|@everyone|@here|https?:\/\/|[\x00-\x08\x0b-\x1f]/.test(x.text)
    )
      throw Error('Invalid reviewed joke');
    ids.add(x.id);
    texts.add(x.text);
  }
  return rows.map(Object.freeze);
}
// A room-local deck: each reviewed joke is delivered intact, with original line
// breaks. No random text synthesis, no user input in the punchline.
export function createJokeDeck(rows) {
  const history = new Map();
  return {
    take(channel, category = 'all', random = Math.random) {
      const pool = category === 'all' ? rows : rows.filter((x) => x.category === category);
      if (!pool.length) return null;
      let seen = history.get(channel);
      if (!seen) {
        if (history.size >= 64) history.delete(history.keys().next().value);
        seen = new Set();
        history.set(channel, seen);
      }
      let available = pool.filter((x) => !seen.has(x.id));
      if (!available.length) {
        const last = [...seen].at(-1);
        for (const x of pool) seen.delete(x.id);
        available = pool.filter((x) => x.id !== last);
        if (!available.length) available = pool;
      }
      const row = available[Math.min(available.length - 1, Math.floor(random() * available.length))];
      seen.add(row.id);
      return row;
    },
    clear() {
      history.clear();
    },
  };
}
let local = [];
try {
  local = loadJokes();
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
export const localJokes = local;
