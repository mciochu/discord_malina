const ensure = (value, message) => {
  if (!value) throw Error(message);
};
const award = (p, coins, xp) => {
  ensure(
    Number.isSafeInteger(p.coins) &&
      p.coins >= 0 &&
      p.coins + coins <= 100000000 &&
      Number.isSafeInteger(p.xp) &&
      p.xp >= 0 &&
      Number.isSafeInteger(p.xp + xp),
    'Sprawdź saldo i limit doświadczenia.'
  );
  p.coins += coins;
  p.xp += xp;
};
export function adventure(profile, action, cfg, now = Date.now()) {
  const p = structuredClone(profile);
  ensure(
    Number.isSafeInteger(now) &&
      now > 0 &&
      Number.isInteger(cfg.duration) &&
      cfg.duration >= 1 &&
      cfg.duration <= 1440 &&
      Number.isInteger(cfg.reward) &&
      cfg.reward >= 1 &&
      cfg.reward <= 1000,
    'Sprawdź czas i nagrodę.'
  );
  if (action.kind === 'join') {
    ensure(!p.adventure && action.consent === true, 'Dołączenie wymaga zgody i braku istniejącego bohatera.');
    ensure(
      ['Ogień', 'Woda', 'Wiatr', 'Ziemia', 'Lód', 'Błyskawica', 'Natura'].includes(cfg.element),
      'Nieznany żywioł.'
    );
    p.adventure = {
      element: cfg.element,
      revision: 0,
      experience: 0,
      weapon: 1,
      artifact: 0,
      ore: 0,
      titles: [],
      badges: [],
      wins: 0,
      energy: 0,
      journeys: 0,
    };
  }
  const a = p.adventure;
  ensure(a && action.revision === a.revision, 'Odśwież stan bohatera.');
  const badge = (b) => {
    if (!a.badges.includes(b)) a.badges.push(b);
  };
  const rank = 1 + Math.floor(a.experience / 100);
  switch (action.kind) {
    case 'join':
      break;
    case 'travel':
      ensure(!a.trip && !a.fight, 'Najpierw zakończ poprzednią aktywność.');
      a.trip = { end: now + cfg.duration * 60000, reward: cfg.reward };
      break;
    case 'collect':
      ensure(a.trip && now >= a.trip.end, 'Wyprawa jeszcze trwa lub nagroda została odebrana.');
      award(p, a.trip.reward, 20);
      a.experience += 20;
      a.ore += 2;
      a.energy++;
      a.journeys++;
      delete a.trip;
      badge('Pierwszy szlak');
      break;
    case 'forge':
      ensure(!a.fight && a.ore >= 3 && a.weapon < 10, 'Potrzeba 3 rudy i wolnego poziomu broni.');
      a.ore -= 3;
      a.weapon++;
      badge('Kowal');
      break;
    case 'domain':
    case 'boss': {
      ensure(
        !a.fight && !a.trip && (!a.nextFight || a.nextFight <= now),
        'Walka jest niedostępna. Odczekaj do końca przerwy.'
      );
      a.fight = {
        hp: 65 + rank * 6,
        enemy: action.kind === 'boss' ? 125 : 65,
        turn: 0,
        charge: 1,
        kind: action.kind,
      };
      break;
    }
    case 'strike':
    case 'guard':
    case 'skill': {
      const f = a.fight;
      ensure(f, 'Najpierw wybierz przeciwnika.');
      const skill = action.kind === 'skill',
        guard = action.kind === 'guard';
      ensure(!skill || f.charge >= 2, 'Naładuj zdolność, używając obrony.');
      const power = a.weapon * 3 + rank * 2 + a.artifact * 2;
      f.enemy -= skill ? 30 + power : guard ? 4 + power : 11 + power;
      f.charge = skill ? 0 : Math.min(3, f.charge + (guard ? 2 : 1));
      f.turn++;
      if (f.enemy <= 0) {
        const boss = f.kind === 'boss';
        award(p, boss ? 25 : 10, boss ? 45 : 20);
        a.experience += boss ? 45 : 20;
        a.wins++;
        a.ore++;
        a.energy++;
        a.artifact = Math.min(8, a.artifact + 1);
        badge(boss ? 'Pogromca' : 'Strażnik bramy');
        a.last = 'Wygrana';
        delete a.fight;
      } else {
        f.hp -= guard ? 2 : (f.kind === 'boss' ? 12 : 8) + (f.turn % 3 === 0 ? 10 : 0);
        if (f.hp <= 0 || f.turn >= 20) {
          a.last = 'Odwrót';
          delete a.fight;
        }
      }
      if (!a.fight) a.nextFight = now + 60000;
      break;
    }
    case 'title':
      ensure(
        a.wins >= 1 &&
          typeof cfg.title === 'string' &&
          cfg.title.trim().length > 0 &&
          cfg.title.length <= 128,
        'Wygraj walkę i podaj tytuł.'
      );
      ensure(a.titles.length < 20 && !a.titles.includes(cfg.title), 'Tytuł odebrano lub osiągnięto limit.');
      a.titles.push(cfg.title);
      break;
    case 'card': {
      ensure(a.energy >= 1, 'Karty zdobywasz za ukończone wyprawy lub walki.');
      const key = 'journey-' + ((a.journeys + a.wins - a.energy) % 12);
      a.energy--;
      p.cards ??= {};
      p.cards[key] = (p.cards[key] || 0) + 1;
      badge('Kolekcjoner');
      break;
    }
    default:
      throw Error('Nieznana czynność.');
  }
  a.revision++;
  return p;
}
export function duelPlan(people) {
  ensure(
    people.length >= 2 && people.length <= 32 && new Set(people).size === people.length,
    'Podaj od 2 do 32 różnych ochotników.'
  );
  let pool = [...people];
  if (pool.length % 2) pool.push(null);
  return Array.from({ length: pool.length - 1 }, () => {
    const pairs = [];
    for (let i = 0; i < pool.length / 2; i++)
      if (pool[i] && pool[pool.length - i - 1]) pairs.push([pool[i], pool[pool.length - i - 1]]);
    pool.splice(1, 0, pool.pop());
    return pairs;
  });
}
export function bingoBoard(fields) {
  const unique = [...new Set(fields.map((x) => x.trim()).filter(Boolean))];
  ensure(unique.length >= 9 && unique.length <= 25, 'Przygotuj od 9 do 25 różnych pól.');
  const size = Math.floor(Math.sqrt(unique.length)),
    cells = unique.slice(0, size * size),
    marks = new Set();
  const indexes = Array.from({ length: size }, (_, i) => i);
  const paths = [
    ...indexes.map((i) => indexes.map((j) => i * size + j)),
    ...indexes.map((i) => indexes.map((j) => j * size + i)),
    indexes.map((i) => i * (size + 1)),
    indexes.map((i) => (i + 1) * (size - 1)),
  ];
  return {
    size,
    cells,
    toggle(i) {
      ensure(Number.isInteger(i) && i >= 0 && i < cells.length, 'Pole poza planszą.');
      if (marks.has(i)) marks.delete(i);
      else marks.add(i);
      return {
        active: marks.has(i),
        count: marks.size,
        lines: paths.filter((path) => path.every((n) => marks.has(n))).length,
      };
    },
  };
}
export function settle(buyer, seller, price, fee) {
  ensure(
    [buyer, seller, price, fee].every(Number.isSafeInteger) &&
      buyer >= price &&
      buyer <= 100000000 &&
      seller >= 0 &&
      price >= 1 &&
      price <= 100000 &&
      fee >= 0 &&
      fee <= 20,
    'Nieprawidłowa cena, saldo lub opłata.'
  );
  const charge = Math.floor((price * fee) / 100);
  ensure(seller + price - charge <= 100000000, 'Limit salda sprzedawcy.');
  return { buyer: buyer - price, seller: seller + price - charge, charge };
}
