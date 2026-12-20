import { readFileSync } from 'node:fs';
import { writeFile, rename } from 'node:fs/promises';
import { catalogView, downloadCatalog, validateIndex } from './enka-catalog.js';

const seed = JSON.parse(readFileSync(new URL('./enka-index.json', import.meta.url), 'utf8'));
const revisionUrl = 'https://api.github.com/repos/EnkaNetwork/API-docs/commits/master';
const hour = 3600000,
  retry = 300000;

async function revision(fetcher) {
  try {
    const response = await fetcher(revisionUrl, {
      headers: { Accept: 'application/vnd.github.sha', 'User-Agent': 'MalinaDiscordBot/1.1' },
      redirect: 'error',
      signal: AbortSignal.timeout(2200),
    });
    if (response.ok) {
      const sha = (await response.text()).trim();
      if (/^[0-9a-f]{40}$/.test(sha)) return sha;
    }
  } catch {
    /* The raw files can still be fetched without the revision API. */
  }
  return 'master';
}

function merge(old, data) {
  return {
    characters: { ...old.characters, ...data.characters },
    weapons: { ...old.weapons, ...data.weapons },
    sets: { ...old.sets, ...data.sets },
  };
}

function missing(p, view) {
  return [...p.roster, ...p.showcase].some((a) => {
    const base = view.avatars[a.id];
    const variant = view.avatars[a.id + '-' + a.depot];
    return (
      !base ||
      (a.depot && !base.element && !variant) ||
      (a.costume && !(variant ?? base).costumes?.[a.costume]) ||
      a.equipment?.some((i) =>
        i.type === 'weapon' ? i.id && !view.weapons[i.id] : i.setId && !view.sets[i.setId]
      )
    );
  });
}

// Each service owns its cache in its private StateDirectory. No profiles, UIDs,
// text from Discord or URLs supplied by a user ever enter this file or the updater.
export function createCatalogSync({
  fetcher = fetch,
  file = null,
  clock = Date.now,
  report = () => {},
} = {}) {
  let index = seed,
    ref = null,
    updated = seed.updated;
  if (file) {
    try {
      const disk = JSON.parse(readFileSync(file, 'utf8'));
      validateIndex(disk);
      if (Number.isFinite(disk.updated) && disk.updated >= seed.updated) {
        index = merge(seed, disk);
        ref = disk.ref;
        updated = disk.updated;
      }
    } catch (e) {
      if (e.code !== 'ENOENT') report('Invalid cache, using bundled catalog');
    }
  }
  let view = catalogView(index, updated);
  let pending = null,
    next = 0,
    nextMiss = 0,
    checked = null,
    offline = false;
  async function check() {
    try {
      const sha = await revision(fetcher);
      if (sha === 'master' || sha !== ref) {
        // Pin all four files to one revision, including when switching to the mirror.
        const data = await downloadCatalog(fetcher, sha).catch(() => downloadCatalog(fetcher, sha, true));
        const candidate = merge(index, data);
        validateIndex(candidate);
        const timestamp = clock();
        const ready = catalogView(candidate, timestamp);
        if (file) {
          const tmp = file + '.tmp';
          try {
            await writeFile(tmp, JSON.stringify({ ...candidate, ref: sha, updated: timestamp }), {
              mode: 0o600,
            });
            await rename(tmp, file);
            report('Saved game catalog');
          } catch {
            // Keep the new version in memory but retry persistence on the next check.
            ref = null;
            index = candidate;
            view = ready;
            throw new Error('cache write failed');
          }
        }
        index = candidate;
        view = ready;
        ref = sha;
      }
      checked = clock();
      offline = false;
      next = checked + hour;
      report(
        'Ready ' +
          view.rows.length +
          ' characters, ' +
          Object.keys(view.weapons).length +
          ' weapons, ' +
          Object.keys(view.sets).length +
          ' sets, ' +
          sha.slice(0, 10)
      );
    } catch {
      offline = true;
      next = nextMiss = clock() + retry;
      report('Refresh unavailable, keeping last valid catalog. Retry in 5 min');
    }
    return view;
  }
  function refresh(urgent = false) {
    if (pending) return pending;
    if (clock() < (urgent ? nextMiss : next)) return Promise.resolve(view);
    if (urgent) nextMiss = clock() + retry;
    pending = check().finally(() => {
      pending = null;
    });
    return pending;
  }
  return {
    current: () => view,
    status: () => ({
      checked,
      offline,
      rows: view.rows.map(({ id, name, element }) => ({ id, name, element })),
      weapons: Object.keys(view.weapons).length,
      sets: Object.keys(view.sets).length,
    }),
    refresh,
    async resolve(profile) {
      return missing(profile, view) ? refresh(true) : view;
    },
    start() {
      // The timer is independent of Discord traffic. It does not keep the process alive.
      void refresh();
      const timer = setInterval(() => void refresh(), 60000);
      timer.unref();
      return () => clearInterval(timer);
    },
  };
}

const catalogs = new WeakMap();
export function catalogFor(fetcher) {
  if (!catalogs.has(fetcher)) catalogs.set(fetcher, createCatalogSync({ fetcher }));
  return catalogs.get(fetcher);
}
export function startEnkaSync() {
  const sync = createCatalogSync({ file: 'enka-gi-v1.json', report: (s) => console.log('Enka GI | ' + s) });
  catalogs.set(fetch, sync);
  return sync.start();
}
