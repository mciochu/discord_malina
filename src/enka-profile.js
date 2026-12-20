import { catalogFor } from './enka-sync.js';
import { requireThat } from './policy.js';
import { bounded } from './enka-catalog.js';

export const validUid = (s) => typeof s === 'string' && /^[1-9]\d{8,9}$/.test(s);
const safe = (s) =>
  String(s ?? '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .slice(0, 80);
const list = (value) => (Array.isArray(value) ? value.filter((x) => x && typeof x === 'object') : []);
const positive = (v) => (Number.isSafeInteger(+v) && +v > 0 ? +v : null);
const numeric = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(+v);
const stat = (v, percent = false) =>
  !numeric(v) ? null : percent ? Math.round(+v * 1000) / 10 : Math.round(+v);

function equipment(i) {
  const flat = i.flat ?? {};
  const type =
    i.weapon || flat.itemType === 'ITEM_WEAPON'
      ? 'weapon'
      : i.reliquary || flat.itemType === 'ITEM_RELIQUARY'
        ? 'artifact'
        : 'other';
  const affix = Object.values(i.weapon?.affixMap ?? {}).filter((x) => numeric(x) && +x >= 0 && +x <= 4);
  const main = flat.reliquaryMainstat;
  return {
    id: positive(i.itemId),
    type,
    slot: safe(flat.equipType),
    rarity: positive(flat.rankLevel),
    setId:
      positive(flat.setId) ??
      positive(safe(flat.icon).match(/(?:^|\/)UI_RelicIcon_(\d+)_\d+(?:\.png)?$/)?.[1]),
    refinement: affix.length ? 1 + Math.max(...affix) : null,
    main: main && numeric(main.statValue) ? { name: safe(main.mainPropId), value: +main.statValue } : null,
    level: positive(i.weapon?.level ?? i.reliquary?.level),
    stats: [...list(flat.weaponStats), ...list(flat.reliquarySubstats)]
      .filter((x) => numeric(x.statValue))
      .slice(0, 6)
      .map((x) => ({ name: safe(x.appendPropId), value: +x.statValue })),
  };
}

function avatar(a) {
  return {
    id: positive(a.avatarId ?? a.avatarID),
    depot: positive(a.skillDepotId),
    costume: positive(a.costumeId),
    level: positive(a.propMap?.['4001']?.val) ?? positive(a.propMap?.['4001']?.ival) ?? positive(a.level),
  };
}
function build(a) {
  const f = a.fightPropMap ?? {};
  return {
    ...avatar(a),
    equipment: list(a.equipList)
      .slice(0, 6)
      .map(equipment)
      .filter((i) => i.type !== 'other'),
    constellations: Array.isArray(a.talentIdList) ? a.talentIdList.length : a.skillLevelMap ? 0 : null,
    talents: Object.entries(a.skillLevelMap ?? {})
      .filter(([id, n]) => positive(id) && positive(n))
      .slice(0, 12)
      .map(([id, n]) => ({ id, level: +n })),
    hp: stat(f[2000]),
    def: stat(f[2002]),
    crit: stat(f[20], true),
    damage: stat(f[22], true),
    er: stat(f[23], true),
    atk: stat(f[2001]),
    em: stat(f[28]),
  };
}
const clients = new WeakMap();
function client(fetcher) {
  if (!clients.has(fetcher)) clients.set(fetcher, { cache: new Map(), pending: new Map(), backoff: 0 });
  return clients.get(fetcher);
}

export async function enka(uid, { fetcher = fetch, now = Date.now() } = {}) {
  requireThat(validUid(uid));
  const state = client(fetcher);
  const { cache, pending } = state;
  const old = cache.get(uid);
  if (old && old.until > now) return old.data;
  if (pending.has(uid)) return pending.get(uid);
  requireThat(now >= state.backoff && pending.size < 3, 429);
  const req = (async () => {
    const r = await fetcher('https://enka.network/api/uid/' + uid, {
      headers: { 'User-Agent': 'MalinaDiscordBot/1.1 (public Genshin profile viewer)' },
      signal: AbortSignal.timeout(6000),
      redirect: 'error',
    });
    if (r.status === 429) {
      state.backoff = now + 60000;
      requireThat(false, 429);
    }
    requireThat(r.ok, r.status === 404 ? 404 : 502);
    const raw = await bounded(r),
      p = raw?.playerInfo;
    requireThat(p && typeof p === 'object' && !Array.isArray(p), 404);
    requireThat(raw.uid == null || String(raw.uid) === uid, 502);
    const data = {
      uid,
      nickname: safe(p.nickname),
      ar: p.level ?? null,
      world: p.worldLevel ?? null,
      achievements: p.finishAchievementNum ?? null,
      abyss: p.towerFloorIndex ?? null,
      roster: list(p.showAvatarInfoList)
        .slice(0, 12)
        .map(avatar)
        .filter((a) => a.id),
      showcase: list(raw.avatarInfoList)
        .slice(0, 12)
        .map(build)
        .filter((a) => a.id),
    };
    if (cache.size >= 200) cache.delete(cache.keys().next().value);
    cache.set(uid, { data, until: now + Math.max(60000, Math.min(600000, (Number(raw.ttl) || 60) * 1000)) });
    return data;
  })();
  pending.set(uid, req);
  try {
    return await req;
  } finally {
    pending.delete(uid);
  }
}

export async function characterData(fetcher = fetch) {
  return catalogFor(fetcher).current();
}

function identity(a, dict) {
  const meta = dict.avatars[a.id + '-' + a.depot] ?? dict.avatars[a.id];
  return {
    id: a.id,
    name: meta?.name ?? 'Postać spoza katalogu',
    level: a.level,
    element: meta?.element ?? null,
    icon: meta?.costumes?.[a.costume] ?? meta?.icon ?? null,
    order: meta?.order ?? [],
  };
}
export function localizeProfile(p, dict = catalogFor(fetch).current()) {
  // Preserve the public showcase order. Hidden builds may still have a visible name and level.
  const roster = new Map(),
    builds = new Map();
  for (const a of p.roster) if (!roster.has(a.id)) roster.set(a.id, a);
  for (const a of p.showcase) {
    const base = roster.get(a.id);
    roster.set(a.id, {
      ...a,
      level: a.level ?? base?.level,
      depot: a.depot ?? base?.depot,
      costume: a.costume ?? base?.costume,
    });
    if (a.equipment.length || a.talents.length || a.hp !== null || a.atk !== null || a.crit !== null)
      builds.set(a.id, a);
  }
  const visible = [],
    showcase = [];
  for (const a of [...roster.values()].slice(0, 12)) {
    const { order, ...person } = identity(a, dict);
    const b = builds.get(a.id);
    visible.push({ ...person, constellations: b?.constellations ?? null });
    if (!b) continue;
    const ordered = order.map(
      (id) => b.talents.find((x) => x.id === String(id)) ?? { id: String(id), level: null }
    );
    const sorted = ordered.some((t) => t.level != null);
    showcase.push({
      ...b,
      ...person,
      talents: sorted ? ordered : b.talents,
      sorted,
      equipment: b.equipment.map((i) => {
        if (i.type === 'weapon') return { ...i, name: dict.weapons[i.id] ?? 'Broń spoza katalogu' };
        const setName = dict.sets[i.setId] ?? '';
        return { ...i, name: setName || 'Artefakt', setName };
      }),
    });
  }
  return { ...p, roster: visible, showcase };
}

export async function profileLookup({ uid, refresh = false }, fetcher = fetch, sync = catalogFor(fetcher)) {
  if (uid === '') {
    const { rows, updated } = refresh ? await sync.refresh(true) : sync.current();
    return { rows, updated };
  }
  const p = await enka(uid, { fetcher });
  return localizeProfile(p, await sync.resolve(p));
}
