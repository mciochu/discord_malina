import data from './brain-game-data.js';
import { fold, character, elements } from './natural.js';
const norm = (x) =>
  fold(x)
    .replace(/[’‘]/g, "'")
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const weaponNames = {
  WEAPON_SWORD_ONE_HAND: 'miecz',
  WEAPON_CLAYMORE: 'miecz dwuręczny',
  WEAPON_BOW: 'łuk',
  WEAPON_POLE: 'broń drzewcowa',
  WEAPON_CATALYST: 'katalizator',
};
const groups = ['characters', 'weapons', 'artifacts'];
const dictionaries = Object.fromEntries(
  groups.map((g) => {
    const map = new Map();
    for (const x of data[g]) {
      const n = norm(x.name);
      if (map.has(n)) map.set(n, null);
      else map.set(n, x);
    }
    return [g, map];
  })
);
const list = (s) => s.split('|');
// Factual Polish summaries for selected popular sets, verified against
// the pinned source. Other sets retain metadata and part names only.
const setBonuses = {
  'golden troupe': [
    '+20% obrażeń umiejętności żywiołu.',
    '+25% obrażeń umiejętności; dodatkowe +25% poza polem, zanikające 2 s po wejściu na pole.',
  ],
  'marechaussee hunter': [
    '+15% obrażeń zwykłych i ładowanych ataków.',
    'Zmiana HP daje 12% CRIT Rate na 5 s; maksymalnie trzy kumulacje (36%).',
  ],
  'emblem of severed fate': ['+20% ER.', 'Bonus obrażeń burstu równy 25% wartości ER, do 75%.'],
  'noblesse oblige': [
    '+20% obrażeń burstu.',
    'Burst daje całej drużynie +20% ATK na 12 s; efekt się nie kumuluje.',
  ],
  'viridescent venerer': [
    '+15% obrażeń Anemo.',
    'Wzmacnia Swirl (60%) i Stellar Swirl (20%); obniża odpowiednią odporność żywiołową wrogów o 40% na 10 s, również Cryo przy Stellar Swirl.',
  ],
  'deepwood memories': [
    '+15% obrażeń Dendro.',
    'Trafienie skillem lub burstem obniża Dendro RES celu o 30% na 8 s, także poza polem.',
  ],
  'gilded dreams': [
    '+80 EM.',
    'Po reakcji: +14% ATK za każdego pozostałego członka tego samego żywiołu, +50 EM za każdego innego. Maks. trzy postacie, odnowienie co 8 s, także poza polem.',
  ],
  'blizzard strayer': [
    '+15% obrażeń Cryo.',
    '+20% CRIT Rate przeciw celowi pod Cryo, dodatkowe +20% gdy cel jest zamrożony.',
  ],
  'wanderer s troupe': ['+80 EM.', '+35% obrażeń ładowanych ataków, gdy postać używa łuku lub katalizatora.'],
  'gladiator s finale': [
    '+18% ATK.',
    '+35% obrażeń zwykłych ataków dla miecza, miecza dwuręcznego lub broni drzewcowej.',
  ],
  'tenacity of the millelith': [
    '+20% HP.',
    'Trafienie skillem daje pobliskiej drużynie +20% ATK i +30% siły tarczy na 3 s, także poza polem.',
  ],
  'ocean hued clam': [
    '+15% bonusu leczenia.',
    'Leczenie gromadzi się w bańce przez 3 s (do 30 000 HP, także nadleczenie), po czym zadaje 90% tej wartości jako obrażenia.',
  ],
  'song of days past': [
    '+15% bonusu leczenia.',
    'Rejestruje leczenie przez 6 s (do 15 000), potem dodaje 8% tej wartości do maksymalnie pięciu trafień aktywnej postaci w ciągu 10 s.',
  ],
  'flower of paradise lost': [
    '+80 EM.',
    'Zwiększa obrażenia Bloom, Hyperbloom i Burgeon o 40%, Lunar-Bloom o 10%; wywoływanie tych reakcji wzmacnia bonus w maks. czterech kumulacjach.',
  ],
  'heart of depth': [
    '+15% obrażeń Hydro.',
    'Po skillu +30% obrażeń zwykłych i ładowanych ataków przez 15 s.',
  ],
  'crimson witch of flames': [
    '+15% obrażeń Pyro.',
    '+40% obrażeń Overload, Burning i Burgeon; +15% Vaporize i Melt. Skill wzmacnia bonus dwóch części, do trzech kumulacji.',
  ],
  'shimenawa s reminiscence': [
    '+18% ATK.',
    'Skill przy co najmniej 15 energii zużywa 15 energii i daje +50% obrażeń zwykłych, ładowanych i opadających ataków na 10 s.',
  ],
  'obsidian codex': [
    '+15% obrażeń na polu podczas Nightsoul’s Blessing.',
    'Zużycie punktu Nightsoul na polu daje +40% CRIT Rate na 6 s.',
  ],
  'scroll of the hero of cinder city': [
    '+6 energii po Nightsoul Burst pobliskiego członka drużyny.',
    'Reakcja związana z żywiołem użytkownika daje drużynie +12% obrażeń uczestniczących żywiołów na 15 s; podczas Nightsoul’s Blessing dodatkowe +28% na 20 s.',
  ],
};
const templates = {
  characters: {
    overview: list(
      'opisz postac {n}|powiedz cos o postaci {n}|przedstaw postac {n}|co wiadomo o postaci {n}|informacje o postaci {n}|podstawowe informacje o {n}|profil postaci {n}|dane postaci {n}'
    ),
    rarity: list(
      'ile gwiazdek ma {n}|jaka rzadkosc ma {n}|jakiej rzadkosci jest {n}|czy {n} jest pieciogwiazdkowa|rzadkosc postaci {n}'
    ),
    region: list(
      'z jakiego regionu jest {n}|skad pochodzi {n}|z ktorego regionu pochodzi {n}|do jakiego regionu nalezy {n}|region postaci {n}'
    ),
    weapon: list(
      'jakiej broni uzywa {n}|jaki typ broni ma {n}|jakim rodzajem broni walczy {n}|czego uzywa do walki {n}|typ broni postaci {n}'
    ),
    element: list(
      'jaki ma element {n}|jakiego zywiolu uzywa {n}|jakim zywiolom wlada {n}|jaki jest zywiol postaci {n}|zywiol postaci {n}'
    ),
    costs: list(
      'jakie materialy potrzebuje {n}|co potrzebuje do awansu {n}|materialy do awansu postaci {n}|ile materialow na awans {n}|co farmic na awans {n}|ile kosztuje awans {n}|lista materialow postaci {n}|co zebrac na awans {n}'
    ),
    substat: list(
      'jaka statystyke dostaje {n} przy awansie|co rosnie przy awansie {n}|jaki substat ma {n} przy awansie|statystyka awansu postaci {n}'
    ),
    birthday: list(
      'kiedy urodziny postaci {n}|kiedy {n} ma urodziny|data urodzin postaci {n}|podaj urodziny {n}'
    ),
    talentCosts: list(
      'ile materialow na talent {n}|materialy do talentow postaci {n}|co farmic na talenty {n}|ile kosztuje jeden talent {n}|koszt talentu {n}|jakie ksiazki talentow ma {n}'
    ),
    talents: list(
      'jakie talenty ma {n}|wymien talenty postaci {n}|nazwy umiejetnosci postaci {n}|jakie umiejetnosci ma {n}'
    ),
    constellation: list(
      'jak nazywa sie konstelacja {n}|nazwa konstelacji {n}|jaka jest nazwa konstelacji postaci {n}'
    ),
  },
  weapons: {
    overview: list(
      'opisz bron {n}|powiedz cos o broni {n}|co wiadomo o broni {n}|informacje o broni {n}|dane broni {n}|przedstaw bron {n}|podstawowe dane broni {n}|co to za bron {n}'
    ),
    rarity: list(
      'ile gwiazdek ma bron {n}|jaka rzadkosc ma bron {n}|jakiej rzadkosci jest bron {n}|czy bron {n} jest pieciogwiazdkowa|rzadkosc broni {n}|podaj rzadkosc broni {n}'
    ),
    weapon: list(
      'jaki typ ma bron {n}|jaki to rodzaj broni {n}|jakiego typu jest bron {n}|typ broni {n}|rodzaj broni {n}|czy {n} to miecz'
    ),
    costs: list(
      'jakie materialy do broni {n}|co farmic na bron {n}|co potrzebuje do awansu broni {n}|jakie materialy na awans broni {n}|ile kosztuje awans broni {n}|materialy do awansu broni {n}|lista materialow broni {n}|co zebrac na awans broni {n}'
    ),
    attack: list(
      'jaki bazowy atak ma bron {n} na 1 poziomie|atak broni {n} na 1 poziomie|ile bazowego ataku ma {n} na poziomie 1|podaj bazowy atak broni {n} na poziomie 1'
    ),
    substat: list(
      'jaka dodatkowa statystyke ma bron {n}|jaki substat ma bron {n}|co daje substat broni {n}|dodatkowa statystyka broni {n}'
    ),
  },
  artifacts: {
    overview: list(
      'opisz zestaw {n}|co to za zestaw {n}|powiedz cos o zestawie {n}|informacje o zestawie {n}|przedstaw zestaw artefaktow {n}|dane zestawu {n}|co wiadomo o zestawie {n}|jak wyglada zestaw artefaktow {n}'
    ),
    rarity: list(
      'jaka rzadkosc ma zestaw {n}|ile gwiazdek ma zestaw {n}|jakiej rzadkosci jest zestaw {n}|rzadkosc zestawu {n}|czy zestaw {n} ma 5 gwiazdek|podaj rzadkosci zestawu {n}'
    ),
    bonus: list(
      'co daje zestaw {n}|jak dziala zestaw {n}|bonusy zestawu {n}|jakie bonusy ma zestaw {n}|efekt zestawu {n}'
    ),
    bonus2: list('co daja 2 czesci {n}|bonus 2 czesci zestawu {n}|2pc {n}'),
    bonus4: list('co daja 4 czesci {n}|bonus 4 czesci zestawu {n}|4pc {n}'),
    pieces: list(
      'jakie czesci ma zestaw {n}|wymien czesci zestawu {n}|jak nazywaja sie artefakty zestawu {n}|co wchodzi w sklad zestawu {n}|lista czesci zestawu {n}|elementy zestawu {n}|jakie artefakty sa w zestawie {n}|nazwy czesci zestawu {n}'
    ),
    flower: list('jak nazywa sie kwiat zestawu {n}|kwiat zestawu {n}|nazwa kwiatu zestawu {n}'),
    plume: list('jak nazywa sie pioro zestawu {n}|pioro zestawu {n}|nazwa piora zestawu {n}'),
    sands: list('jak nazywa sie klepsydra zestawu {n}|klepsydra zestawu {n}|nazwa klepsydry zestawu {n}'),
    goblet: list('jak nazywa sie kielich zestawu {n}|kielich zestawu {n}|nazwa kielicha zestawu {n}'),
    circlet: list('jak nazywa sie korona zestawu {n}|korona zestawu {n}|nazwa korony zestawu {n}'),
  },
};
// Templates match the question structure, not an enumerated list of sentences.
// More specific templates take precedence. Exact lookup is required for names.
const rules = groups
  .flatMap((g) =>
    Object.entries(templates[g]).flatMap(([facet, forms]) =>
      forms.map((form) => {
        const [pre, post] = form.split('{n}');
        return { g, facet, form, pre: pre.trim(), post: post.trim() };
      })
    )
  )
  .sort((a, b) => b.pre.length + b.post.length - (a.pre.length + a.post.length));
const pieceNames = {
  flower: 'Kwiat',
  plume: 'Pióro',
  sands: 'Klepsydra',
  goblet: 'Kielich',
  circlet: 'Korona',
};
function field(x, k) {
  return typeof x[k] === 'string' && x[k] !== '' && x[k] !== 'None' && x[k] !== 'Unknown' ? x[k] : null;
}
function find(g, name, rows) {
  const n = norm(name);
  const exact = dictionaries[g].get(n);
  if (exact) return exact;
  if (g === 'characters') {
    const c = character(rows ?? [], name);
    if (c) {
      const d = data.characters.find((x) => x.id === String(c.id));
      return d ?? { id: String(c.id), name: c.name, elementText: elements[c.element], weaponType: c.weapon };
    }
  }
  return null;
}
function costs(x) {
  const rows = Object.entries(x.costs ?? {}).filter(([, n]) => n > 0);
  return rows.length
    ? rows.map(([n, v]) => n + ': ' + v.toLocaleString('pl-PL')).join(', ') +
        '. To suma materiałów awansu, bez EXP, talentów i kosztu podnoszenia poziomu.'
    : null;
}
function answer(g, facet, x) {
  const name = x.name,
    rarity = x.rarity ? x.rarity + '★' : null,
    type = weaponNames[x.weaponType],
    substat = field(x, 'substatText');
  const unknown = 'Nie mam potwierdzonych danych o tym szczególe.';
  if (facet === 'overview') {
    const info =
      g === 'characters'
        ? [rarity, x.elementText, type, field(x, 'region')]
        : g === 'weapons'
          ? [rarity, type, substat]
          : [
              (x.rarities ?? []).map((n) => n + '★').join('/'),
              Object.keys(x.pieces ?? {}).length + ' części w katalogu',
            ];
    return (
      name +
      ' — ' +
      info.filter(Boolean).join(' · ') +
      '. ' +
      (g === 'artifacts'
        ? 'Mogę podać nazwy części zestawu.'
        : 'Mogę podać materiały awansu i podstawowe statystyki.')
    );
  }
  const details = {
    rarity: () =>
      g === 'artifacts'
        ? x.rarities?.length
          ? 'Dostępna rzadkość: ' + x.rarities.map((n) => n + '★').join(', ') + '.'
          : null
        : rarity
          ? 'Rzadkość: ' + rarity + '.'
          : null,
    region: () => (field(x, 'region') ? 'Region w katalogu: ' + x.region + '.' : null),
    weapon: () => (type ? 'Typ broni: ' + type + '.' : null),
    element: () => (x.elementText ? 'Żywioł: ' + x.elementText + '.' : null),
    costs: () => costs(x),
    talentCosts: () =>
      Object.keys(x.talentCosts ?? {}).length
        ? Object.entries(x.talentCosts)
            .filter(([, v]) => v > 0)
            .map(([k, v]) => k + ': ' + v.toLocaleString('pl-PL'))
            .join(', ') + '. Suma dla jednego talentu od poziomu 1 do 10; bez konstelacji.'
        : null,
    talents: () => (Object.keys(x.talents ?? {}).length ? Object.values(x.talents).join(' · ') + '.' : null),
    substat: () =>
      substat
        ? 'Dodatkowa statystyka ' + (g === 'characters' ? 'awansu postaci' : 'broni') + ': ' + substat + '.'
        : null,
    birthday: () =>
      /^\d{2}\/\d{2}$/.test(x.birthdaymmdd ?? '')
        ? 'Urodziny (w grze): ' + x.birthdaymmdd.slice(3) + '.' + x.birthdaymmdd.slice(0, 2) + '.'
        : null,
    constellation: () => (field(x, 'constellation') ? 'Konstelacja: ' + x.constellation + '.' : null),
    attack: () => (Number.isFinite(x.baseAtk) ? 'Bazowy ATK na poziomie 1: ' + x.baseAtk + '.' : null),
    bonus: () =>
      setBonuses[norm(name)]
        ? '2 części: ' + setBonuses[norm(name)][0] + ' 4 części: ' + setBonuses[norm(name)][1]
        : null,
    bonus2: () => (setBonuses[norm(name)] ? '2 części: ' + setBonuses[norm(name)][0] : null),
    bonus4: () => (setBonuses[norm(name)] ? '4 części: ' + setBonuses[norm(name)][1] : null),
    pieces: () =>
      Object.keys(x.pieces ?? {}).length
        ? Object.entries(x.pieces)
            .map(([k, v]) => pieceNames[k] + ': ' + v)
            .join('; ') + '.'
        : null,
  };
  return (
    name +
    ' — ' +
    (details[facet]?.() ?? (x.pieces?.[facet] ? pieceNames[facet] + ': ' + x.pieces[facet] + '.' : unknown))
  );
}
function result(g, facet, x) {
  return {
    intent: 'knowledge',
    knowledgeTopic: 'game-fact',
    knowledgeEntity: { group: g, id: x.id },
    next: null,
    reply: answer(g, facet, x),
  };
}
export function gameFactTurn(text, previous = {}, rows = []) {
  const raw = String(text ?? '').trim();
  if (!raw || raw.length > 240 || /[\r\n<@#]|https?:\/\/|^>|^`/.test(raw)) return null;
  const s = norm(raw).replace(/^(?:(?:a|to|no|dobra|okej|ok) )+/, '');
  if (/^(?:nie|nigdy)\b/.test(s) || /\b(?:haslo|token)\b/.test(s)) return null;
  for (const r of rules) {
    if (!s.startsWith(r.pre + ' ')) continue;
    if (r.post && !s.endsWith(' ' + r.post)) continue;
    const n = s.slice(r.pre.length + 1, r.post ? -(r.post.length + 1) : undefined).trim();
    if (!n || n.length > 100) continue;
    const x = find(r.g, n, rows);
    if (x) return result(r.g, r.facet, x);
  }
  const prior = previous.knowledgeEntity;
  if (prior && groups.includes(prior.group)) {
    const x = data[prior.group].find((x) => x.id === prior.id);
    if (x) {
      const f = {
        'ile gwiazdek': 'rarity',
        'jaka rzadkosc': 'rarity',
        'jaki zywiol': 'element',
        'jaki ma zywiol': 'element',
        'jaka bron': 'weapon',
        'jaka ma bron': 'weapon',
        'jaki typ broni': 'weapon',
        'z jakiego regionu': 'region',
        'skad pochodzi': 'region',
        'jakie materialy': 'costs',
        'a talenty': 'talents',
        talenty: 'talents',
        'koszt talentu': 'talentCosts',
        'materialy na talenty': 'talentCosts',
        'co farmic': 'costs',
        'ile kosztuje awans': 'costs',
        'jaki substat': 'substat',
        'kiedy urodziny': 'birthday',
        'jakie czesci': 'pieces',
        'co daje': 'bonus',
        'jakie bonusy': 'bonus',
        '2pc': 'bonus2',
        '4pc': 'bonus4',
      }[s];
      if (f && Object.hasOwn(templates[prior.group], f)) return result(prior.group, f, x);
    }
  }
  return null;
}
// Enumeration is only used by tests and the simulator statistics, not at runtime.
export function* gameQuestionCases() {
  for (const g of groups)
    for (const x of data[g]) {
      if (!dictionaries[g].get(norm(x.name))) continue;
      for (const [facet, forms] of Object.entries(templates[g])) {
        const response = answer(g, facet, x);
        if (response.includes('Nie mam potwierdzonych')) continue;
        for (const form of forms)
          yield { q: form.replace('{n}', x.name), group: g, id: x.id, facet, response };
      }
    }
}
export const gameFactStats = {
  characters: data.characters.length,
  weapons: data.weapons.length,
  sets: data.artifacts.length,
  revision: data.revision,
  questions: new Set(Array.from(gameQuestionCases(), (x) => norm(x.q))).size,
};
