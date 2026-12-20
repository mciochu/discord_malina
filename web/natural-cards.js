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
export function uidPreview(profile, uid) {
  const clean = (value) =>
    String(value ?? '')
      .replace(/[@`*_~|<>\[\]\\]/g, '')
      .slice(0, 100);
  const fields = [
    { name: 'Adventure Rank', value: clean(profile.ar) || '—', inline: true },
    { name: 'Poziom świata', value: clean(profile.world) || '—', inline: true },
    { name: 'Osiągnięcia', value: clean(profile.achievements) || '—', inline: true },
  ];
  if (profile.abyss != null)
    fields.push({ name: 'Spiral Abyss • piętro', value: clean(profile.abyss) || '—', inline: true });
  const characters = (profile.showcase ?? [])
    .slice(0, 12)
    .map((a) => clean(a.name) + ' • lvl ' + (clean(a.level) || '—'));
  fields.push({
    name: 'Publiczne postacie',
    value: characters.join('\n').slice(0, 1024) || 'Brak udostępnionych szczegółów postaci.',
  });
  const icon = profile.showcase?.find((a) => a.icon)?.icon;
  return {
    ...portrait(icon),
    ...embed('✦ ' + (clean(profile.nickname) || 'Podróżnik'), 'UID: **' + uid + '**', fields),
    footer: { text: 'Enka.Network' },
  };
}

const cv = (e) =>
  Math.round(
    e.stats.reduce(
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
const totalCV = (c) =>
  Math.round(c.equipment.filter((e) => e.type === 'artifact').reduce((n, e) => n + cv(e), 0) * 10) / 10;

export function buildCard(p, c) {
  const names = {
    FIGHT_PROP_HEAL_ADD: 'Leczenie',
    FIGHT_PROP_PHYSICAL_ADD_HURT: 'Fizyczne',
    FIGHT_PROP_CRITICAL: 'CR',
    FIGHT_PROP_CRITICAL_HURT: 'CD',
    FIGHT_PROP_CHARGE_EFFICIENCY: 'ER',
    FIGHT_PROP_ELEMENT_MASTERY: 'EM',
    FIGHT_PROP_ATTACK: 'ATK',
    FIGHT_PROP_ATTACK_PERCENT: 'ATK%',
    FIGHT_PROP_HP: 'HP',
    FIGHT_PROP_HP_PERCENT: 'HP%',
    FIGHT_PROP_DEFENSE: 'DEF',
    FIGHT_PROP_DEFENSE_PERCENT: 'DEF%',
  };
  const percent = new Set([
    'FIGHT_PROP_CRITICAL',
    'FIGHT_PROP_CRITICAL_HURT',
    'FIGHT_PROP_CHARGE_EFFICIENCY',
    'FIGHT_PROP_ATTACK_PERCENT',
    'FIGHT_PROP_HP_PERCENT',
    'FIGHT_PROP_DEFENSE_PERCENT',
  ]);
  const stat = (x) =>
    (names[x.name] ?? x.name.replace('FIGHT_PROP_', '')) + ' ' + x.value + (percent.has(x.name) ? '%' : '');
  const slots = {
    EQUIP_BRACER: 'Kwiat',
    EQUIP_NECKLACE: 'Pióro',
    EQUIP_SHOES: 'Klepsydra',
    EQUIP_RING: 'Kielich',
    EQUIP_DRESS: 'Korona',
  };
  const fields = [
    { name: 'CR / CD', value: c.crit + '% / ' + c.damage + '%', inline: true },
    { name: 'ER / EM', value: c.er + '% / ' + c.em, inline: true },
    { name: 'ATK / HP / DEF', value: c.atk + ' / ' + (c.hp ?? '—') + ' / ' + (c.def ?? '—'), inline: true },
    { name: 'Konstelacje', value: 'C' + (c.constellations ?? '—'), inline: true },
    {
      name: 'CV artefaktów (substaty)',
      value: c.equipment.some((e) => e.type === 'artifact') ? String(totalCV(c)) : 'Brak danych',
      inline: true,
    },
  ];
  if (c.talents?.length)
    fields.push({
      name: 'Talenty bazowe',
      value: c.talents.map((x) => x.level).join(' / '),
      inline: true,
    });
  for (const e of [...c.equipment].sort(
    (a, b) => Number(b.type === 'weapon') - Number(a.type === 'weapon')
  )) {
    const label = e.type === 'weapon' ? 'Broń' : (slots[e.slot] ?? 'Wyposażenie');
    const text = [
      cleanName(e.name) +
        ' • lvl ' +
        (e.type === 'artifact' && e.level ? e.level - 1 : (e.level ?? '—')) +
        (e.refinement ? ' • R' + e.refinement : ''),
      cleanName(e.setName),
      e.main ? 'Główna: ' + stat(e.main) : '',
      e.stats.map(stat).join(' • '),
    ]
      .filter(Boolean)
      .join('\n');
    fields.push({
      name: label + (e.type === 'artifact' ? '  ·  ' + cv(e) + ' CV' : ''),
      value: text.slice(0, 600) || '—',
      inline: false,
    });
  }
  const card = {
    ...embed(
      '✦ ' + c.name + ' • poziom ' + (c.level ?? '—'),
      cleanName(p.nickname) + ' • AR ' + (p.ar ?? '—')
    ),
    fields,
    footer: { text: 'Enka.Network  ·  CV = 2 × CR + CD z substatów' },
  };
  return { ...card, ...portrait(c.icon), color: 0x9a67d9 };
}
export function compareCard(a, b) {
  const block = (c) =>
    [
      (c.equipment.find((e) => e.type === 'weapon')?.name ?? 'Broń nieznana') +
        ' · C' +
        (c.constellations ?? '—'),
      'CR ' + c.crit + '%  ·  CD ' + c.damage + '%',
      'ATK ' + c.atk + '  ·  HP ' + (c.hp ?? '—') + '  ·  DEF ' + (c.def ?? '—'),
      'ER ' +
        c.er +
        '%  ·  EM ' +
        c.em +
        '  ·  CV ' +
        (c.equipment.some((x) => x.type === 'artifact') ? totalCV(c) : '—'),
    ].join('\n');
  return {
    ...embed(
      'Porównanie buildów',
      a.name + '  /  ' + b.name,
      [a, b].map((c) => ({ name: c.name + '  ·  poziom ' + (c.level ?? '—'), value: block(c) })),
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
