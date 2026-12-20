// Public game metadata only. Never send a UID or Discord content to the catalog host.
import { requireThat } from './policy.js';

export const source = 'https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store/gi/';

export async function bounded(r) {
  if (!r.body) return r.json();
  const chunks = [];
  let total = 0;
  for await (const part of r.body) {
    total += part.length;
    requireThat(total <= 2 * 1024 * 1024, 502);
    chunks.push(part);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function label(value) {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  return s.length <= 78 &&
    /\p{L}/u.test(s) &&
    !/^(?:ID[\s:#]*\d+|TEST.*)$/i.test(s) &&
    !/[\x00-\x1f\x7f<>@\x60|\\]/.test(s)
    ? s
    : null;
}
function icon(value) {
  return typeof value === 'string'
    ? (value.match(/^(?:\/ui\/)?(UI_AvatarIcon_[A-Za-z0-9_]+)(?:\.png)?$/)?.[1]?.replace('_Side_', '_') ??
        null)
    : null;
}

export function compileCatalog(avatars, locs, weapons, relics) {
  const names = locs.en;
  const byId = (rows, key) =>
    Object.fromEntries(
      Object.entries(rows)
        .filter(([id]) => /^\d{1,10}$/.test(id))
        .map(([id, row]) => [id, label(names[row[key]])])
        .filter(([, name]) => name)
    );
  const characters = {};
  for (const [id, a] of Object.entries(avatars)) {
    if (!/^\d{8}(?:-\d{1,7})?$/.test(id)) continue;
    const name = label(names[a.NameTextMapHash]);
    if (!name) continue;
    const costumes = Object.fromEntries(
      Object.entries(a.Costumes ?? {})
        .filter(([k, v]) => /^\d+$/.test(k) && icon(v.Icon))
        .map(([k, v]) => [k, icon(v.Icon)])
    );
    characters[id] = {
      name,
      element: /^(Water|Wind|Ice|Electric|Fire|Rock|Grass)$/.test(a.Element) ? a.Element : null,
      weapon: /^WEAPON_[A-Z_]{1,30}$/.test(a.WeaponType) ? a.WeaponType : null,
      icon: icon(a.SideIconName),
      order: (a.SkillOrder ?? []).filter(Number.isSafeInteger).slice(0, 3),
      ...(Object.keys(costumes).length ? { costumes } : {}),
    };
  }
  return { characters, weapons: byId(weapons, 'NameTextMapHash'), sets: byId(relics.Sets, 'Name') };
}

export async function downloadCatalog(fetcher = fetch, ref = 'master', mirror = false) {
  requireThat(ref === 'master' || /^[0-9a-f]{40}$/.test(ref), 502);
  const base = mirror
    ? 'https://cdn.jsdelivr.net/gh/EnkaNetwork/API-docs@' + ref + '/store/gi/'
    : source.replace('/master/', '/' + ref + '/');
  const parts = await Promise.all(
    ['avatars', 'locs', 'weapons', 'relics'].map(async (file) => {
      const response = await fetcher(base + file + '.json', {
        redirect: 'error',
        signal: AbortSignal.timeout(3500),
      });
      requireThat(response.ok, 502);
      return bounded(response);
    })
  );
  const index = compileCatalog(...parts);
  validateIndex(index);
  return index;
}
export function validateIndex(index) {
  // A stale or incomplete translation file must never replace a usable local index.
  requireThat(
    Object.keys(index.characters).length >= 150 &&
      Object.keys(index.weapons).length >= 250 &&
      Object.keys(index.sets).length >= 60 &&
      index.characters[10000089]?.name === 'Furina' &&
      index.characters['10000005-502'] &&
      index.weapons[11503] &&
      index.sets[15019],
    502
  );
  for (const [key, c] of Object.entries(index.characters)) {
    requireThat(
      /^\d{8}(?:-\d{1,7})?$/.test(key) &&
        label(c.name) &&
        Array.isArray(c.order) &&
        c.order.every(Number.isSafeInteger) &&
        (!c.icon || icon(c.icon) === c.icon),
      502
    );
  }
  for (const group of [index.weapons, index.sets])
    requireThat(
      Object.entries(group).every(([key, v]) => /^\d+$/.test(key) && label(v)),
      502
    );
}

export function catalogView(index, updated) {
  const avatars = {};
  for (const [key, entry] of Object.entries(index.characters)) {
    const id = key.split('-')[0];
    const name = id === '10000005' ? 'Aether' : id === '10000007' ? 'Lumine' : entry.name;
    avatars[key] = { ...entry, id, name };
    // Some characters exist only with a depot suffix. A missing depot is not evidence of an element.
    avatars[id] ??= { ...entry, id, name, element: null, weapon: null, order: [] };
    if (!avatars[id].weapon && entry.weapon) avatars[id].weapon = entry.weapon;
  }
  const rows = Object.entries(avatars)
    .filter(([key]) => !key.includes('-'))
    .map(([, { id, name, element, weapon, icon }]) => ({ id, name, element, weapon, icon }));
  return { avatars, rows, weapons: index.weapons, sets: index.sets, updated };
}
