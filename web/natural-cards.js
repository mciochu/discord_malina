import { reactions, elements } from './natural.js';
import { resinTime, pity, materials } from './lab.js';
export const embed = (title, description, fields = [], color = 0xb64056) => ({
  title,
  description,
  fields,
  color,
});
export const cleanName = (v) =>
  String(v ?? '')
    .replace(/[@`*_~|<>[\]\\\r\n]/g, '')
    .slice(0, 100);
const portrait = (icon) =>
  /^UI_AvatarIcon_[A-Za-z0-9_]+$/.test(icon)
    ? { thumbnail: { url: 'https://enka.network/ui/' + icon + '.png' } }
    : {};
const display = (n, suffix = '') => (n == null ? '—' : n + suffix);
const summary = (parts) => parts.filter(Boolean).join('  ·  ');
const named = (v, fallback) => {
  const name = cleanName(v).trim();
  return name && !/^(?:ID[\s:#]*)?\d+$/i.test(name) ? name : fallback;
};
export function uidPreview(profile, uid) {
  const fields = [
    { name: 'Adventure Rank', value: display(profile.ar) + '', inline: true },
    { name: 'Poziom świata', value: display(profile.world) + '', inline: true },
    { name: 'Osiągnięcia', value: display(profile.achievements) + '', inline: true },
  ];
  const visible = (profile.roster ?? profile.showcase ?? []).slice(0, 12);
  const characters = visible.map((a) =>
    summary([
      '**' + named(a.name, 'Postać spoza katalogu').slice(0, 39) + '**',
      elements[a.element],
      a.level && 'poz. ' + a.level,
      a.constellations != null && 'C' + a.constellations,
    ])
  );
  fields.push({
    name: characters.length ? 'Postacie  ·  ' + characters.length : 'Postacie',
    value: characters.join('\n').slice(0, 1024) || 'Brak postaci w publicznej wizytówce.',
  });
  const icon = visible.find((a) => a.icon)?.icon;
  const details = summary([
    profile.abyss != null && 'Spiral Abyss  ·  piętro ' + profile.abyss,
    'UID ' + uid,
  ]);
  return {
    ...portrait(icon),
    ...embed('✦ ' + (cleanName(profile.nickname) || 'Podróżnik'), details, fields),
    footer: {
      text:
        visible.length && !profile.showcase?.length
          ? 'Enka.Network  ·  Szczegóły buildów niedostępne'
          : 'Enka.Network',
    },
  };
}

const cv = (e) =>
  Math.round(
    (e.stats ?? []).reduce(
      (n, x) =>
        n +
        (x.name === 'FIGHT_PROP_CRITICAL'
          ? 2 * x.value
          : x.name === 'FIGHT_PROP_CRITICAL_HURT'
            ? x.value
            : 0),
      0
    ) * 10
  ) / 10;
const totalCV = (c) => {
  const items = c.equipment.filter((e) => e.type === 'artifact');
  return items.length ? Math.round(items.reduce((n, e) => n + cv(e), 0) * 10) / 10 : null;
};
const stats = {
  BASE_ATTACK: 'Bazowy ATK',
  ATTACK: 'ATK',
  HP: 'HP',
  DEFENSE: 'DEF',
  ELEMENT_MASTERY: 'EM',
  CRITICAL: 'CR',
  CRITICAL_HURT: 'CD',
  CHARGE_EFFICIENCY: 'ER',
  HEAL_ADD: 'Leczenie',
  PHYSICAL_ADD_HURT: 'Obrażenia fizyczne',
  FIRE_ADD_HURT: 'Pyro',
  WATER_ADD_HURT: 'Hydro',
  ELEC_ADD_HURT: 'Electro',
  WIND_ADD_HURT: 'Anemo',
  ICE_ADD_HURT: 'Cryo',
  ROCK_ADD_HURT: 'Geo',
  GRASS_ADD_HURT: 'Dendro',
  ATTACK_PERCENT: 'ATK',
  DEFENSE_PERCENT: 'DEF',
  HP_PERCENT: 'HP',
};
const flatStats = new Set(['BASE_ATTACK', 'ATTACK', 'HP', 'DEFENSE', 'ELEMENT_MASTERY']);
export function statText(x) {
  const key = String(x.name).replace(/^FIGHT_PROP_/, '');
  if (!Object.hasOwn(stats, key)) return '';
  return stats[key] + ' ' + display(x.value, flatStats.has(key) ? '' : '%');
}
const slots = {
  EQUIP_BRACER: 'Kwiat',
  EQUIP_NECKLACE: 'Pióro',
  EQUIP_SHOES: 'Klepsydra',
  EQUIP_RING: 'Kielich',
  EQUIP_DRESS: 'Korona',
};
const slotOrder = Object.keys(slots);
export function gearLines(e) {
  const weapon = e.type === 'weapon';
  const slot = weapon ? 'Broń' : (slots[e.slot] ?? 'Artefakt');
  const name = named(e.setName || e.name, weapon ? 'Broń spoza katalogu' : 'Artefakt');
  const label = summary([
    name,
    e.level && (weapon ? 'poz. ' + e.level : '+' + (e.level - 1)),
    weapon && e.refinement && 'R' + e.refinement,
  ]);
  const main = e.main && statText(e.main);
  const sub = (e.stats ?? []).map(statText).filter(Boolean).join('  ·  ');
  return { slot, label, main, sub };
}
const sortGear = (c) =>
  [...c.equipment].sort(
    (a, b) =>
      Number(b.type === 'weapon') - Number(a.type === 'weapon') ||
      slotOrder.indexOf(a.slot) - slotOrder.indexOf(b.slot)
  );
function setSummary(c) {
  const sets = new Map();
  for (const item of c.equipment) if (item.setName) sets.set(item.setName, (sets.get(item.setName) ?? 0) + 1);
  return [...sets]
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => n + '× ' + cleanName(name))
    .join('  ·  ');
}
const talentText = (c) => c.talents?.map((t) => display(t.level)).join(' / ');
const crcd = (c) => display(c.crit, '%') + ' / ' + display(c.damage, '%');
const mainStats = (c) => 'ATK ' + display(c.atk) + '  ·  HP ' + display(c.hp) + '  ·  DEF ' + display(c.def);
export function buildCard(p, c) {
  const fields = [
    { name: 'CR / CD', value: crcd(c), inline: true },
    { name: 'ER / EM', value: display(c.er, '%') + ' / ' + display(c.em), inline: true },
    { name: 'CV artefaktów', value: display(totalCV(c)), inline: true },
  ];
  if (c.talents?.length)
    fields.push({
      name: c.sorted && c.talents.length === 3 ? 'Talenty bazowe  ·  atak / skill / burst' : 'Talenty bazowe',
      value: talentText(c),
      inline: false,
    });
  for (const e of sortGear(c)) {
    const { slot, label, main, sub } = gearLines(e);
    const artifact = e.type === 'artifact';
    fields.push({
      name: summary([slot, artifact && main, artifact && cv(e) + ' CV']),
      value: [label, sub].filter(Boolean).join('\n').slice(0, 600) || '—',
      inline: false,
    });
  }
  return {
    ...embed(
      summary([
        '✦ ' + named(c.name, 'Postać'),
        elements[c.element],
        c.level && 'poz. ' + c.level,
        c.constellations != null && 'C' + c.constellations,
      ]),
      summary([cleanName(p.nickname), p.ar && 'AR ' + p.ar]) + '\n' + mainStats(c),
      fields,
      0x9a67d9
    ),
    ...portrait(c.icon),
    footer: { text: 'Enka.Network  ·  CV = 2 × CR + CD z substatów' },
  };
}
export function compareCard(a, b) {
  const block = (c) => {
    const weapon = c.equipment.find((e) => e.type === 'weapon');
    return [
      weapon && gearLines(weapon).label,
      setSummary(c),
      c.talents?.length && 'Talenty  ·  ' + talentText(c),
      mainStats(c),
      'CR / CD  ·  ' + crcd(c),
      'ER ' + display(c.er, '%') + '  ·  EM ' + display(c.em) + '  ·  CV ' + display(totalCV(c)),
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 1024);
  };
  return {
    ...embed(
      'Porównanie buildów',
      a.name + '  /  ' + b.name,
      [a, b].map((c) => ({
        name: summary([
          c.name,
          c.level && 'poz. ' + c.level,
          c.constellations != null && 'C' + c.constellations,
        ]),
        value: block(c),
      })),
      0x9a67d9
    ),
    footer: { text: 'Enka.Network  ·  CV z substatów artefaktów' },
  };
}
export function basicCard(hit, info = {}) {
  const { type, goal, have, cap, name } = hit;
  const source = (title, description, text, url) => ({
    ...embed(title, description, [], 0x408eac),
    footer: { text },
    url,
  });
  switch (type) {
    case 'resin': {
      if (goal > 200 || goal < 1 || have > goal)
        return embed('Żywica', 'Sprawdź zakres 0–200. Cel musi być co najmniej równy bieżącej ilości.');
      if (have === null) return embed('Żywica do ' + goal, 'Ile żywicy masz teraz?');
      const n = resinTime(have, goal, 8);
      return source(
        'Żywica  ·  ' + have + ' → ' + goal,
        n ? 'Około **' + Math.floor(n / 60) + ' godz. ' + (n % 60) + ' min**' : 'Masz już tyle żywicy.',
        'HoYoverse  ·  1 co 8 minut',
        'https://support.hoyoverse.com/hc/en-us/articles/50333934832537-Effective-Resin-Management'
      );
    }
    case 'mora':
      return embed(
        'Mora',
        have === null || goal === null
          ? 'Podaj brakujące kwoty.'
          : materials('Mora / ' + have + ' / ' + goal)[0]
      );
    case 'pity':
      if (have >= (cap ?? 90)) return embed('Pity', 'Sprawdź licznik od ostatniego 5★.');
      return source(
        'Pity  ·  ' + have,
        cap
          ? 'Do 5★ maksymalnie **' + pity(have, cap, false).toRarity + '** losowań.'
          : 'Którego baneru wydarzenia dotyczy licznik?',
        'HoYoverse  ·  próg 5★',
        'https://support.hoyoverse.com/hc/en-us/articles/50333940684953-How-does-the-Wish-guarantee-system-work'
      );
    case 'reaction':
      return source(
        name[0].toUpperCase() + name.slice(1),
        reactions[name],
        'KeqingMains  ·  Dendro Guide',
        'https://keqingmains.com/misc/dendro/'
      );
    case 'element':
      return info.person && Object.hasOwn(elements, info.person.element)
        ? {
            ...source(
              info.person.name,
              'Żywioł  ·  **' + elements[info.person.element] + '**',
              'Enka.Network',
              'https://enka.network/'
            ),
            ...portrait(info.person.icon),
          }
        : embed('Żywioł', 'Nie mam jednoznacznych danych o tej postaci.');
    case 'team':
      return {
        ...embed('Drużyna z losowania', info.team.join('  ·  '), [], 0xad7147),
        footer: { text: 'Enka.Network  ·  losowanie z katalogu postaci' },
      };
    case 'party':
      return embed(
        hit.kind === 'pomoc' ? 'Poprosić o pomoc?' : 'Zebrać drużynę?',
        info.text +
          '\n\n' +
          (hit.kind === 'coop' ? 'Grupa do ' + hit.size + ' osób. ' : '') +
          'Potwierdź, żeby otworzyć zgłoszenie.'
      );
    case 'redeem':
      return embed(
        'Odbiór nagrody',
        'Zaloguj się na stronie HoYoverse, wybierz serwer i postać, a następnie wpisz kod. Sprawdź pocztę w grze.'
      );
    case 'ranking':
      return embed('Ranking quizu', info.ranking || 'Jeszcze nie ma wyników.');
    case 'challenge':
      return embed('Wyzwanie dnia', info.challenge + '\n\nChętni  ·  ' + (info.count ?? 0), [], 0xad7147);
    case 'profile':
    case 'characters':
      return embed('Moja wizytówka', 'Otwórz swój zapisany profil prywatnie.');
    case 'compare':
      return embed('Porównanie buildów', 'Wybierz dwie postacie z wizytówki.');
    case 'flexList':
      return embed('Galeria buildów', 'Wybierz postać do pokazania.');
    case 'poll':
      return embed('Głosowanie', info.poll || 'Nie ma aktywnego głosowania.', [], 0xa25485);
  }
}
