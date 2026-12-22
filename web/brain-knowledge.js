// Local, read-only question answering. Match a subject and the requested
// information separately. No guessed inventory, current banners or character lore.
import { gameFactTurn } from './brain-game-facts.js';
import { topicTurn } from './brain-topics.js';
import {
  fold,
  character,
  catalogLine,
  songRequestQuestion,
  songRequestDescription,
  songRequestUrl,
} from './natural.js';
const clean = (x) =>
  fold(x)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const reply = (topic, text, next = null, details = {}) => ({
  intent: 'knowledge',
  knowledgeTopic: topic,
  reply: text,
  next,
  ...details,
});
const subjects = [
  [
    'primogems',
    /\b(?:primo(?:s|sy|sow|gem\w*|sy|sami)?|primki|primegem\w*|prymogem\w*)\b/,
    'Primogemy to waluta do życzeń. Jedno losowanie kosztuje 160 primogemów lub jeden odpowiedni Fate.',
    'Primogemy zdobywasz m.in. z zadań, skrzynek, wydarzeń i dziennych aktywności. Nie mogę sprawdzić prywatnego stanu twojego konta.',
  ],
  [
    'resin',
    /\b(?:resin|zywic\w*)\b/,
    'Żywica służy do odbierania nagród za domeny i bossów. Regeneruje się z czasem.',
    'Podaj aktualny stan żywicy i cel, a policzę czas regeneracji. Nie odczytuję tego licznika z konta.',
  ],
  [
    'mora',
    /\b(?:mor[aye]|mory)\b/,
    'Mora to waluta używana do ulepszania postaci, talentów, broni i artefaktów.',
    'Morę zdobędziesz m.in. z nagród, zadań i Blossoms of Wealth. Podaj stan i potrzebną ilość, a policzę różnicę.',
  ],
  [
    'artifacts',
    /\b(?:artefakt\w*|artifact\w*)\b/,
    'Artefakty dają statystyki i bonusy zestawów. Liczy się główna statystyka, substaty oraz potrzeby postaci, nie samo CV.',
    'Artefakty zdobywa się m.in. w domenach i u bossów. Konkretne zestawy zależą od źródła, nie od samego dnia tygodnia.',
  ],
  [
    'talents',
    /\b(?:talent\w*|ksiazk\w*)\b/,
    'Talenty to umiejętności postaci. Ich ulepszanie wymaga odpowiednich materiałów, Mory, a na wyższych poziomach także materiałów z bossów tygodniowych.',
    'Książki talentów pochodzą z domen, które mają tygodniowy harmonogram. Podaj region, np. Mondstadt lub Liyue.',
  ],
  [
    'weapons',
    /\b(?:bron|broni|weapon\w*)\b/,
    'Broń daje bazowy atak, dodatkową statystykę i własny efekt. Powinna pasować do roli i skalowania postaci.',
    'Materiały do awansu broni zależą od konkretnej broni i dnia domeny. Podaj nazwę materiału lub sprawdź jego źródło w grze.',
  ],
  [
    'fates',
    /\b(?:fate\w*|intertwined|acquaint|wish\w*|zyczen\w*|losowan\w*)\b/,
    'Intertwined Fate służy do życzeń na banerach wydarzeń, a Acquaint Fate na banerze standardowym. Jeden Fate kosztuje 160 primogemów.',
    'Życzenia możesz zdobywać m.in. za primogemy i wybrane nagrody w grze. Nie kupuję ich ani nie wykonuję losowań za ciebie.',
  ],
  [
    'constellations',
    /\b(?:konstelacj\w*|constellation\w*|c[0-6])\b/,
    'Konstelacje odblokowują dodatkowe efekty postaci. C0 oznacza brak odblokowanych konstelacji, C6 — komplet sześciu.',
    'Kolejne kopie postaci zwykle pozwalają odblokować jej konstelacje. Nie trzeba mieć C6, żeby korzystać z postaci.',
  ],
  [
    'refinement',
    /\b(?:refinement|rafinacj\w*|r[1-5])\b/,
    'Refinement (R1–R5) wzmacnia efekt pasywny broni. To nie poziom broni.',
    'Do refinementu zwykle służą kopie tej samej broni albo przypisane jej materiały. Zawsze sprawdź, czy warto zużyć kopię.',
  ],
  [
    'er',
    /\b(?:er|energy recharge|regeneracj\w* energii)\b/,
    'Energy Recharge zwiększa energię otrzymywaną z cząsteczek i orbów. Pomaga częściej używać wybuchu żywiołu.',
    'Potrzebne ER zależy od składu, rotacji i kosztu burstu. Nie ma jednej wartości dla wszystkich postaci.',
  ],
  [
    'em',
    /\b(?:em|elemental mastery|mistrzostw\w* zywiol\w*)\b/,
    'Elemental Mastery wpływa na siłę reakcji żywiołów. Szczególne znaczenie ma dla postaci wywołującej reakcję.',
    'Dobór EM zależy od reakcji i mechaniki postaci. Nie każdy bohater potrzebuje wysokiego EM.',
  ],
  [
    'crit',
    /\b(?:crit rate|crit dmg|crit damage|cr|cd|kryt\w*|crity)\b/,
    'Crit Rate określa szansę trafienia krytycznego, Crit DMG — dodatkowe obrażenia krytyczne. Nie wszystkie źródła obrażeń mogą krytykować.',
    'Zwykle warto równoważyć CR i CD, ale energia, skalowanie postaci i drużyna mogą być ważniejsze.',
  ],
  [
    'coop',
    /\b(?:coop|co op|kooperacj\w*)\b/,
    'Co-op pozwala grać z innymi w tym samym świecie w dostępnych aktywnościach. Zgodność serwera i poziomu świata ma znaczenie.',
    'Na kanale wspólnego grania możesz szukać drużyny. Do świata dołączacie już w grze.',
  ],
  [
    'reset',
    /\b(?:reset\w*|odnowieni\w*)\b/,
    'Reset dzienny odbywa się o 04:00 czasu serwera. Europa: 03:00 UTC, Ameryka: 09:00 UTC, Azja: 20:00 UTC poprzedniego dnia.',
    'Serwer ma stałą strefę czasową, więc lokalna godzina resetu może zmieniać się wraz z czasem letnim.',
  ],
  [
    'pity',
    /\bpity\b/,
    'Pity liczy losowania od ostatniej nagrody danej rzadkości. Na banerze wydarzenia postaci maksymalny próg do 5★ to 90.',
    'Podaj liczbę pity na banerze wydarzenia postaci, a policzę maksymalny brak do 5★. To nie zawsze gwarantuje wybraną postać.',
  ],
];
const dayNames = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
const talentRegions = {
  mondstadt: ['Freedom', 'Resistance', 'Ballad'],
  liyue: ['Prosperity', 'Diligence', 'Gold'],
  inazuma: ['Transience', 'Elegance', 'Light'],
  sumeru: ['Admonition', 'Ingenuity', 'Praxis'],
  fontaine: ['Equity', 'Justice', 'Order'],
  natlan: ['Contention', 'Kindling', 'Conflict'],
  'nod-krai': ['Moonlight', 'Elysium', 'Vagrancy'],
  snezhnaya: ['Charity', 'Fortitude', 'Glory'],
};
const weaponRegions = {
  mondstadt: ['Decarabian', 'Boreal Wolf', 'Dandelion Gladiator'],
  liyue: ['Guyun', 'Mist Veiled Elixir', 'Aerosiderite'],
  inazuma: ['Distant Sea', 'Narukami', 'Mask'],
  sumeru: ['Forest Dew', 'Oasis Garden', 'Scorching Might'],
  fontaine: ['Ancient Chord', 'Pure Sacred Dewdrop', 'Pristine Sea'],
  natlan: ['Blazing Sacrificial Heart', 'Sacred Lord', 'Night-Wind'],
  'nod-krai': ['Artful Device', 'Long Night Flint', 'Far-North Scions'],
  snezhnaya: ['Pale Star Army', 'Cellared Spiritual Nectar', 'Frost Emperor'],
};
export function talentDay(region, now = Date.now(), server = 'eu', kind = 'talents') {
  const groups = (kind === 'weapons' ? weaponRegions : talentRegions)[region];
  if (!groups) return null;
  const offset = server === 'asia' ? 8 : server === 'america' ? -5 : 1;
  // Convert to server day, subtract 04:00 reset boundary.
  const day = new Date(now + (offset - 4) * 3600000).getUTCDay();
  return { day: dayNames[day], materials: day === 0 ? groups : [groups[(day - 1) % 3]], server };
}
function regionFrom(s) {
  const aliases = {
    mondstadt: /\bmondstadt\w*\b/,
    liyue: /\bliyue\b/,
    inazuma: /\binazum\w*\b/,
    sumeru: /\bsumeru\b/,
    fontaine: /\bfontaine\b/,
    natlan: /\bnatlan\w*\b/,
    'nod-krai': /\b(?:nod krai|nodkrai|nod kraju|nod kraj)\b/,
    snezhnaya: /\b(?:snezhnay\w*|snieznaj\w*|sniezn\w*|snezhnaya)\b/,
  };
  const found = Object.entries(aliases).filter(([, r]) => r.test(s));
  return found.length === 1 ? found[0][0] : null;
}
function serverFrom(s) {
  return /\b(?:asia|azja|azji)\b/.test(s)
    ? 'asia'
    : /\b(?:america|ameryka|ameryce)\b/.test(s)
      ? 'america'
      : 'eu';
}
function talentReply(region, s, now, kind = 'talents') {
  const d = talentDay(region, now, serverFrom(s), kind);
  const name = region[0].toUpperCase() + region.slice(1);
  return reply(
    kind,
    'Dzień serwera ' +
      d.server.toUpperCase() +
      ': ' +
      d.day +
      '. ' +
      name +
      (kind === 'weapons' ? ' — serie materiałów awansu broni: ' : ' — książki talentów: ') +
      d.materials.join(', ') +
      '. Sprawdź dostępność w domenie przed wydaniem żywicy.',
    null,
    { knowledgeRegion: region }
  );
}
export function knowledgeTurn(text, previous = {}, rows = [], now = Date.now()) {
  const raw = String(text ?? '').trim();
  if (!raw || raw.length > 240 || /[\r\n<@#]|https?:\/\/|^>|^`/.test(raw)) return null;
  if (songRequestQuestion(raw, previous.lastIntent === 'song-request'))
    return { intent: 'song-request', next: null, reply: songRequestDescription + ' ' + songRequestUrl };
  const specific = gameFactTurn(raw, previous, rows);
  if (specific) return specific;
  const topic = topicTurn(raw, previous);
  if (topic) return topic;
  const s = clean(raw)
    .replace(/\b(?:wog[oó]+le|wogle)\b/g, 'w ogole')
    .replace(/^(?:(?:a|to|no|dobra|okej|ok) )+/, '');
  if (
    /^(?:co nowego w genshinie|jakie sa najnowsze wiadomosci z genshina|pokaz najnowsze newsy|aktualne newsy|co nowego w grze|jakie sa najnowsze informacje o genshinie)$/.test(
      s
    )
  )
    return {
      intent: 'live-news',
      newsKind: 'news',
      reply: 'Sprawdzę najnowsze oficjalne komunikaty HoYoverse.',
      next: null,
    };
  if (
    /^(?:jakie sa (?:aktualne |obecne |teraz )?banery|co jest na banerach|kto jest teraz na banerze|jakie postacie sa na banerze|pokaz aktualne banery)$/.test(
      s
    )
  )
    return {
      intent: 'live-news',
      newsKind: 'banners',
      reply: 'Sprawdzę oficjalne ogłoszenia banerów; terminy zależą od serwera.',
      next: null,
    };
  if (
    /^(?:jakie sa (?:aktualne |obecne |teraz )?(?:eventy|wydarzenia)|co jest teraz za event|jakie eventy trwaja|pokaz aktualne wydarzenia)$/.test(
      s
    )
  )
    return {
      intent: 'live-news',
      newsKind: 'events',
      reply: 'Sprawdzę komunikaty o wydarzeniach.',
      next: null,
    };
  if (
    /^(?:jakie sa (?:aktualne |obecne )?kody|masz (?:jakies |aktualne )?kody|kody na primogemy|pokaz aktualne kody|daj kody na primogemy)$/.test(
      s
    )
  )
    return {
      intent: 'live-news',
      newsKind: 'codes',
      reply: 'Sprawdzę zatwierdzoną listę kodów społeczności.',
      next: null,
    };
  if (/\b(?:nie|nigdy)\b/.test(s) && !/^nie (?:rozumiem|wiem)\b/.test(s)) return null;
  if (
    /^(?:co|czego|jakie pytania|jakie tematy) (?:ty )?(?:(?:twoj silnik|twoj mozg) )?(?:rozpoznajesz|rozpoznaje|rozumiesz)(?: w ogole)?$/.test(
      s
    )
  )
    return reply(
      'capabilities',
      'Rozumiem pytania o Genshina: primogemy, pity, żywicę, postacie, reakcje, buildy, kody i quizy. Możesz też pogadać ze mną albo poprosić o kawał. Nie znam jeszcze odpowiedzi na wszystko.'
    );
  if (
    /^(?:poznaj (?:te )?odpowiedzi|naucz sie(?: odpowiadac)?|stworz sobie kontekst(?: .*)?|naucz sie czegos|ucz sie|dowiedz sie czegos)$/.test(
      s
    )
  )
    return reply(
      'learning',
      'Nie mogę sama dopisać sobie wiedzy z czatu. Mogę za to korzystać z katalogu postaci i moich narzędzi. Zapytaj o konkretną postać lub mechanikę.'
    );
  if (
    /^(?:co (?:ty )?(?:w ogole )?(?:mozesz powiedziec|wiesz|umiesz powiedziec|powiesz) (?:mi )?(?:o |na temat )genshin(?:ie|a| impact)?|powiedz (?:mi )?(?:cos )?o genshin(?:ie| impact)?|opowiedz (?:mi )?o genshin(?:ie| impact)?)$/.test(
      s
    )
  )
    return reply(
      'genshin',
      'Genshin to RPG z eksploracją, fabułą i walką żywiołami. Mogę podać żywioł i broń postaci, wyjaśnić reakcje, policzyć pity i primogemy albo pomóc z buildem. Co cię interesuje?'
    );
  if (
    /^(?:co|jakie) (?:dzis|dzisiaj|teraz) (?:dropi|dropia|dropnie|wypada|leci|sa dropy)|^(?:co dropi|jaki (?:dzis |dzisiaj )?drop|co dzis farmic|co farmic dzisiaj)$/.test(
      s
    )
  )
    return reply(
      'drop',
      'Talenty, materiały do broni, artefakty czy bossowie? Podaj też region lub nazwę domeny, a nie będę zgadywać.',
      'drop-kind'
    );
  const region = regionFrom(s) ?? previous.knowledgeRegion;
  const wantsTalent = /\b(?:talent\w*|ksiazk\w*)\b/.test(s);
  const wantsWeapon = /\b(?:broni|bron|weapon)\b/.test(s);
  const scheduleQuestion = /\b(?:dzis|dzisiaj|drop\w*|farm\w*|harmonogram|kiedy|domen\w*)\b/.test(s);
  if (
    region &&
    (previous.await === 'drop-weapon-region' ||
      (wantsWeapon && scheduleQuestion) ||
      (previous.await === 'drop-kind' && wantsWeapon))
  )
    return talentReply(region, s, now, 'weapons');
  if (
    region &&
    (previous.await === 'drop-region' ||
      (wantsTalent && scheduleQuestion) ||
      (previous.await === 'drop-kind' && wantsTalent))
  )
    return talentReply(region, s, now);
  if (wantsTalent && scheduleQuestion && !region)
    return reply(
      'talents',
      'Który region? Mam harmonogram ośmiu regionów, od Mondstadt po Snezhnayę.',
      'drop-region'
    );
  if (wantsWeapon && scheduleQuestion && !region)
    return reply(
      'weapons',
      'Który region? Mam harmonogram materiałów awansu broni dla ośmiu regionów.',
      'drop-weapon-region'
    );
  if (['drop-kind', 'drop-region', 'drop-weapon-region'].includes(previous.await)) {
    if (previous.await === 'drop-kind' && region)
      return reply(
        'drop',
        'Chodzi o książki talentów czy materiały broni w ' + region + '? Podaj rodzaj nagrody.',
        'drop-kind',
        { knowledgeRegion: region }
      );

    if (/^(?:talent\w*|ksiazk\w*)(?: .*)?$/.test(s))
      return reply(
        'talents',
        'Który region? Mam harmonogram ośmiu regionów: Mondstadt, Liyue, Inazuma, Sumeru, Fontaine, Natlan, Nod-Krai i Snezhnaya.',
        'drop-region'
      );
    if (/^(?:bron|broni|materialy do broni)$/.test(s))
      return reply(
        'weapons',
        'Który region? Podam dzisiejsze serie materiałów awansu broni.',
        'drop-weapon-region'
      );
    if (/^(?:artefakt\w*|boss\w*)$/.test(s))
      return reply(
        'artifacts',
        'Tutaj potrzebuję nazwy domeny lub bossa. Ich nagrody nie są jedną wspólną dzienną pulą.'
      );
  }
  // Exact named character lookup from the existing synchronized Enka catalog.
  const entity = s.match(
    /^(?:kim jest|kto to|co wiesz o|opowiedz o|jaki zywiol ma|jaka bron ma|czym walczy|jaki element ma) (.+)$/
  )?.[1];
  const previousCharacter =
    previous.knowledgeCharacter && rows.find((x) => x.id === previous.knowledgeCharacter);
  const bare = previous.knowledgeTopic === 'genshin' || previous.knowledgeTopic === 'character' ? s : null;
  const lookup = entity ?? bare;
  const char = lookup && /^[a-z][a-z0-9 ' -]{1,60}$/.test(lookup) ? character(rows, lookup) : null;
  if (
    char ||
    (previousCharacter &&
      /^(?:a )?(?:jaki (?:ma )?(?:zywiol|element)|jaka (?:ma )?bron|czym walczy)$/.test(s))
  ) {
    const c = char || previousCharacter;
    return reply(
      'character',
      catalogLine(c) +
        '. To dane z aktualizowanego katalogu Enka.Network. Nie mam kompletnej wiedzy o fabule ani mecie tej postaci.',
      null,
      { knowledgeCharacter: c.id }
    );
  }
  const cost = s.match(
    /^(?:ile (?:mam |moge zrobic |bedzie |wyjdzie )?(?:wishy|wishow|pulli|pullow|losowan|zyczen|rolli|rollow) (?:za|z) (\d{1,7}) (?:primo\w*|primki)|ile (?:primo\w*|primki) (?:na|za|potrzebuje na|kosztuje) (\d{1,5}) (?:wish\w*|pull\w*|losowan\w*|zyczen\w*))$/
  );
  if (cost) {
    if (cost[1]) {
      const n = Number(cost[1]);
      return reply(
        'primogems',
        n + ' primogemów = ' + Math.floor(n / 160) + ' pełnych życzeń; zostaje ' + (n % 160) + ' primogemów.'
      );
    }
    return reply('primogems', Number(cost[2]) + ' życzeń kosztuje ' + Number(cost[2]) * 160 + ' primogemów.');
  }
  if (
    previous.knowledgeTopic === 'primogems' &&
    /^(?:skad (?:je |to )?wziac|jak (?:je |to )?(?:zdobyc|farmic|uzyskac)|gdzie (?:je |to )?(?:zdobyc|znajde|farmic))$/.test(
      s
    )
  )
    return reply('primogems', subjects[0][3]);
  if (
    previous.knowledgeTopic === 'primogems' &&
    /^(?:a )?ile (?:kosztuje|jest) (?:jeden|1) (?:wish|pull|los|losowanie|zyczenie)$/.test(s)
  )
    return reply('primogems', 'Jedno życzenie kosztuje 160 primogemów.');
  // The question determines the answer facet; topic words in random chatter
  // do not trigger knowledge replies.
  const question =
    /^(?:co|czym|czemu|dlaczego|jak|gdzie|skad|ile|po co|do czego|czy|wytlumacz|wyjasnij|powiedz)\b/.test(s);
  if (!question) return null;
  if (/\b(?:primo\w*|primki)\b/.test(s) && /\b(?:moje|moich|mam|znikn\w*|zabraklo)\b/.test(s))
    return reply(
      'primogems',
      'Nie widzę twojego salda primogemów. Sprawdź ekran życzeń albo ekwipunek. Jeśli chodzi o darmowe nagrody, mogę wskazać ich źródła.'
    );
  const isDefinition =
    /^(?:co (?:to|oznacza|znaczy)|czym jest|czym sa|do czego|po co|jak dziala|jak dzialaja|wytlumacz|wyjasnij)\b/.test(
      s
    );
  const isSource =
    /^(?:gdzie|skad|jak (?:zdobyc|zdobywac|farmic|uzyskac|zwiekszyc|ulepszac|zdobede)|ile (?:potrzebuje|brakuje)|czy (?:widzisz|sprawdzasz))\b/.test(
      s
    );
  const found = subjects.filter((x) => x[1].test(s));
  if (found.length === 1 && (isDefinition || isSource)) {
    const [id, , definition, source] = found[0];
    return reply(id, isSource ? source : definition, id === 'talents' && isSource ? 'drop-region' : null);
  }
  return null;
}
