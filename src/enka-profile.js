import { requireThat } from './policy.js';
export const validUid = (s) => typeof s === 'string' && /^[1-9]\d{8,9}$/.test(s);
const safe = (s) =>
  String(s ?? '')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .slice(0, 80);
const cache = new Map(),
  pending = new Map();
let backoff = 0;
export async function enka(uid, { fetcher = fetch, now = Date.now() } = {}) {
  requireThat(validUid(uid));
  const old = cache.get(uid);
  if (old && old.until > now) return old.data;
  if (pending.has(uid)) return pending.get(uid);
  requireThat(now >= backoff && pending.size < 3, 429);
  const req = (async () => {
    const r = await fetcher('https://enka.network/api/uid/' + uid, {
      headers: { 'User-Agent': 'MalinaDiscordBot/1.0 (public Genshin profile viewer)' },
      signal: AbortSignal.timeout(6000),
      redirect: 'error',
    });
    if (r.status === 429) {
      backoff = Date.now() + 60000;
      requireThat(false, 429);
    }
    requireThat(r.ok, 502);
    const raw = await bounded(r),
      p = raw.playerInfo;
    requireThat(p && typeof p === 'object', 404);
    const data = {
      uid,
      nickname: safe(p.nickname),
      ar: p.level ?? null,
      world: p.worldLevel ?? null,
      achievements: p.finishAchievementNum ?? null,
      abyss: p.towerFloorIndex ?? null,
      showcase: (Array.isArray(raw.avatarInfoList) ? raw.avatarInfoList : []).slice(0, 12).map((a) => ({
        id: a.avatarId ?? a.avatarID,
        equipment: (Array.isArray(a.equipList) ? a.equipList : []).slice(0, 6).map((i) => ({
          id: Number(i.itemId) || null,
          type:
            i.flat?.itemType === 'ITEM_WEAPON'
              ? 'weapon'
              : i.flat?.itemType === 'ITEM_RELIQUARY'
                ? 'artifact'
                : 'other',
          slot: safe(i.flat?.equipType),
          rarity: Number(i.flat?.rankLevel) || null,
          setHash: safe(i.flat?.setNameTextMapHash),
          refinement:
            i.weapon && Object.keys(i.weapon.affixMap ?? {}).length
              ? 1 +
                Math.max(
                  0,
                  ...Object.values(i.weapon.affixMap ?? {})
                    .map(Number)
                    .filter(Number.isFinite)
                )
              : null,
          main: i.flat?.reliquaryMainstat
            ? {
                name: safe(i.flat.reliquaryMainstat.mainPropId),
                value: Number(i.flat.reliquaryMainstat.statValue) || 0,
              }
            : null,
          hash: safe(i.flat?.nameTextMapHash),
          level: Number(i.weapon?.level ?? i.reliquary?.level) || null,
          stats: [...(i.flat?.weaponStats ?? []), ...(i.flat?.reliquarySubstats ?? [])]
            .slice(0, 6)
            .map((s) => ({ name: safe(s.appendPropId), value: Number(s.statValue) || 0 })),
        })),
        level: Number(a.propMap?.['4001']?.val) || null,
        constellations: Array.isArray(a.talentIdList) ? a.talentIdList.length : 0,
        talents: Object.entries(a.skillLevelMap ?? {})
          .slice(0, 12)
          .map(([id, level]) => ({ id, level: Number(level) || 0 })),
        hp: Math.round(a.fightPropMap?.['2000'] || 0),
        def: Math.round(a.fightPropMap?.['2002'] || 0),
        crit: Math.round((a.fightPropMap?.['20'] || 0) * 1000) / 10,
        damage: Math.round((a.fightPropMap?.['22'] || 0) * 1000) / 10,
        er: Math.round((a.fightPropMap?.['23'] || 0) * 1000) / 10,
        atk: Math.round(a.fightPropMap?.['2001'] || 0),
        em: Math.round(a.fightPropMap?.['28'] || 0),
      })),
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

async function bounded(r) {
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
let data,
  promise,
  retry = 0;
export async function characterData(fetcher = fetch, now = Date.now()) {
  if (data?.until > now) return data;
  if (promise) return promise;
  if (now < retry) {
    requireThat(!!data, 503);
    return data;
  }
  promise = (async () => {
    try {
      const [characters, labels] = await Promise.all(
        ['characters', 'loc'].map(async (name) => {
          const r = await fetcher(
            'https://raw.githubusercontent.com/EnkaNetwork/API-docs/master/store/' + name + '.json',
            { redirect: 'error', signal: AbortSignal.timeout(6000) }
          );
          requireThat(r.ok, 502);
          return bounded(r);
        })
      );
      const rows = Object.entries(characters)
        .filter(([id]) => /^\d{7,9}$/.test(id))
        .slice(0, 600)
        .map(([id, c]) => ({
          id,
          name: safe(labels.en[c.NameTextMapHash] ?? id),
          element: safe(c.Element),
          weapon: safe(c.WeaponType),
          icon:
            typeof c.SideIconName === 'string' && /^UI_AvatarIcon_Side_[A-Za-z0-9_]+$/.test(c.SideIconName)
              ? c.SideIconName.replace('_Side_', '_')
              : null,
        }));
      requireThat(rows.length, 502);
      return (data = { rows, labels: labels.en, updated: now, until: now + 86400000 });
    } catch (e) {
      retry = Date.now() + 60000;
      if (data) return data;
      throw e;
    } finally {
      promise = null;
    }
  })();
  return promise;
}
export async function profileLookup(input, fetcher = fetch) {
  const { uid } = input;
  if (uid === '') {
    const { rows, updated } = await characterData(fetcher);
    return { rows, updated };
  }
  requireThat(validUid(uid));
  const p = await enka(uid, { fetcher });
  const dict = await characterData(fetcher).catch(() => null);
  return {
    ...p,
    showcase: p.showcase.map((a) => ({
      ...a,
      name: dict?.rows.find((c) => c.id === String(a.id))?.name || 'ID ' + a.id,
      icon: dict?.rows.find((c) => c.id === String(a.id))?.icon || null,
      equipment: a.equipment.map((i) => ({
        ...i,
        name: safe(dict?.labels[i.hash] ?? 'ID ' + i.id),
        setName: safe(dict?.labels[i.setHash] ?? ''),
      })),
    })),
  };
}
