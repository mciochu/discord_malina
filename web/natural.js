// Pure rules, shared by Discord and the offline simulator. No network or storage.
export const purposes = {
  uid: 'UID',
  genshin: 'Genshin',
  pomoc: 'Pomoc',
  flex: 'FLEX',
  kody: 'Kody',
  nowosci: 'Nowości',
  coop: 'Wspólne granie',
  stream: 'Głosowanie na streamie',
};
export const examples = {
  uid: ['712345678', 'UID 712345678', 'Pokaż profil 712345678', 'Mój profil'],
  genshin: [
    'Ile czasu do 200 żywicy, mam 120?',
    'Mam 45 pity',
    'Ile brakuje mi Mory, mam 10000, potrzebuję 50000?',
    'Wylosuj mi drużynę',
    'Quiz',
    'Ranking quizu',
    'Jak działa Hyperbloom?',
    'Jaki żywioł ma Furina?',
    'Wyzwanie dnia',
  ],
  pomoc: ['Potrzebuję pomocy z bossem', 'Kto pomoże mi z domeną?', 'Szukam kogoś do pokonania tego bossa'],
  flex: ['Pokaż moją Furinę', 'Mój Neuvillette', 'Porównaj moje buildy', '712345678 Furina'],
  kody: ['Są jakieś nowe kody?', 'Pokaż kody', 'Jak odebrać nagrody?'],
  nowosci: [
    'Co jest teraz za event?',
    'Kiedy kończy się wydarzenie?',
    'Jakie są banery?',
    'Co nowego w Genshinie?',
  ],
  coop: [
    'Kto chce farmić artefakty?',
    'Szukam dwóch osób na bossy',
    'Ktoś chce pograć?',
    'Szukam drużyny na domeny',
  ],
  stream: ['Pokaż ankietę', 'Głosuję na 2'],
};
export const fold = (value) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('ł', 'l')
    .replace(/\s+/g, ' ');
// Narrow read-only viewer-panel requests. Never interpret a song title,
// a request containing a URL, or a request to change playback as a link query.
export const songRequestUrl = 'https://vps-e9b94035.vps.ovh.net/song-request';
export const songRequestDescription =
  'Dodaj piosenkę z YouTube do kolejki streama. Kliknij przycisk, zaloguj się przez Discord i wklej link lub tytuł. Kolejkę możesz oglądać bez logowania.';
export function songRequestQuestion(text, follow = false) {
  const raw = String(text ?? '').trim();
  if (!raw || raw.length > 240 || /[\r\n<@#]|`|https?:\/\/|^>/.test(raw)) return false;
  const s = fold(raw)
    .replace(/[?!.,]+$/, '')
    .trim()
    .replace(/^(?:(?:a|to|no|dobra|okej|ok|ej) )+/, '')
    .replace(/ (?:prosze|pls)$/, '');
  if (/^(?:[!/]?song[ -]?request|!sr|!song|songreq)$/.test(s)) return true;
  if (/\b(?:nie|nigdy|usun|pomin|skip|wylacz|zatrzymaj)\b/.test(s)) return false;
  if (
    /^(?:gdzie|jak|w jaki sposob) (?:moge |mozna |mam |da sie |sie da )?(?:dodac|zamowic|wrzucic|zglosic|puscic) (?:swoja |jakas |wlasna )?(?:piosenke|utwor|muzyke|nutke|song|kawalek)(?: (?:do kolejki|na streamie|na streama|na live|na lajwie|na live streamie|na tiktoku|do song requesta))?$/.test(
      s
    )
  )
    return true;
  if (
    /^(?:daj|podaj|wyslij|podeslij|pokaz|poprosze|chce|otworz) (?:mi )?(?:(?:link|adres|strone|panel) (?:do |od |z )?)?(?:song[ -]?request(?:a|u)?|kolejk[ie] (?:piosenek|utworow|muzyki)|zamawiani[ae] (?:piosenek|utworow|muzyki))$/.test(
      s
    )
  )
    return true;
  if (
    /^(?:co to(?: jest)?|czym jest|jak dziala|gdzie (?:jest|znajde|mamy)|czy (?:jest|mamy|dziala)) (?:ten |nasz )?song[ -]?request(?:a|u)?$/.test(
      s
    )
  )
    return true;
  if (
    /^(?:jak|gdzie) (?:zamawiac|dodawac|wrzucac) (?:piosenki|utwory|muzyke)(?: (?:na streamie|do kolejki|na live))?$/.test(
      s
    )
  )
    return true;
  if (
    /^(?:czy moge|chcialbym|chcialabym|chce) (?:dodac|zamowic|wrzucic) (?:piosenke|utwor|muzyke|nutke|kawalek)(?: do kolejki)?$/.test(
      s
    )
  )
    return true;
  if (
    /^(?:link do song[ -]?request(?:a|u)?|gdzie dodac songa|gdzie zamowic muzyke|gdzie jest kolejka (?:piosenek|utworow|muzyki)|gdzie moge zamowic piosenke)$/.test(
      s
    )
  )
    return true;
  return (
    !!follow &&
    /^(?:gdzie (?:link|strona)|daj link|link|pokaz link|jak to dziala|jak dodac|gdzie kliknac|jak zamowic|jak sie zalogowac|pokaz jeszcze raz)$/.test(
      s
    )
  );
}
export const elements = {
  Water: 'Hydro',
  Wind: 'Anemo',
  Electric: 'Electro',
  Ice: 'Cryo',
  Fire: 'Pyro',
  Grass: 'Dendro',
  Rock: 'Geo',
};
const weapons = {
  WEAPON_SWORD_ONE_HAND: 'Miecz',
  WEAPON_CLAYMORE: 'Miecz dwuręczny',
  WEAPON_BOW: 'Łuk',
  WEAPON_POLE: 'Broń drzewcowa',
  WEAPON_CATALYST: 'Katalizator',
};
export function catalogLine(c) {
  return [c.name, elements[c.element] ?? 'Zmienny żywioł', weapons[c.weapon]].filter(Boolean).join('  ·  ');
}
export function searchCharacters(rows, query) {
  const q = fold(query);
  const exact = character(rows, query);
  return rows.filter((x) => x === exact || fold([catalogLine(x), x.element, x.weapon].join(' ')).includes(q));
}
export const reactions = {
  hyperbloom:
    'Połącz Hydro z Dendro, a potem traf powstały rdzeń atakiem Electro. Pocisk leci do przeciwnika i zadaje obrażenia Dendro.',
  bloom:
    'Połącz Hydro z Dendro. Powstaje rdzeń, który po chwili wybuchnie. Możesz wcześniej użyć na nim Electro lub Pyro.',
  burgeon: 'Traf rdzeń Dendro atakiem Pyro. Wybuch zadaje obszarowe obrażenia Dendro.',
  quicken:
    'Połącz Dendro z Electro. Na przeciwniku pod wpływem Quicken kolejne nałożenie Electro wywoła Aggravate, a Dendro wywoła Spread.',
  spread: 'Na przeciwnika pod wpływem Quicken nałóż Dendro, żeby zwiększyć obrażenia tego trafienia.',
  aggravate: 'Na przeciwnika pod wpływem Quicken nałóż Electro, żeby zwiększyć obrażenia tego trafienia.',
};
export function uidFrom(text) {
  return (
    fold(text)
      .replace(/^malina[, ]+/, '')
      .replace(/[?!.,]+$/, '')
      .trim()
      .match(/^(?:(?:pokaz (?:mi )?profil(?: uid)?|uid)\s*:?\s+|uid:\s*)?([1-9]\d{8,9})[!?]?$/)?.[1] ?? null
  );
}
export function choice(text, options) {
  const v = fold(text);
  if (/^[1-5]$/.test(v) && Number(v) <= options.length) return Number(v);
  const hits = options.map(fold).flatMap((opt, i) => (opt === v ? [i + 1] : []));
  return hits.length === 1 ? hits[0] : null;
}
export function character(rows, query) {
  const name = fold(query).replaceAll('’', "'").replace(/'a$/, 'a');
  if (!name) return undefined;
  if (['traveler', 'traveller', 'podroznik', 'podroznika', 'podrozniczka', 'podrozniczke'].includes(name)) {
    const variants = rows.filter((x) => ['10000005', '10000007'].includes(String(x.id)));
    if (variants.length === 1 && !name.startsWith('podroznicz')) return variants[0];
    const id = name.startsWith('podroznicz') ? '10000007' : name.startsWith('podroznik') ? '10000005' : null;
    return variants.find((x) => String(x.id) === id);
  }
  const hits = rows.filter((x) => fold(x.name) === name || String(x.id) === name);
  if (hits.length === 1) return hits[0];
  const aliases = {
    furiny: 'furina',
    ayaka: 'kamisato ayaka',
    ayake: 'kamisato ayaka',
    ayato: 'kamisato ayato',
    kokomi: 'sangonomiya kokomi',
    itto: 'arataki itto',
    sara: 'kujou sara',
    kuki: 'kuki shinobu',
    yae: 'yae miko',
    zhongliego: 'zhongli',
    yelana: 'yelan',
    aethera: 'aether',
    hutao: 'hu tao',
    childe: 'tartaglia',
    nahide: 'nahida',
    raiden: 'raiden shogun',
    kazuhe: 'kaedehara kazuha',
    kazuha: 'kaedehara kazuha',
    neuvillettea: 'neuvillette',
  };
  if (Object.hasOwn(aliases, name)) return rows.find((x) => fold(x.name) === aliases[name]);
  // Accusative of names ending in -a, including future releases.
  if (name.length >= 4 && name.endsWith('e')) {
    const matches = rows.filter((x) => fold(x.name) === name.slice(0, -1) + 'a');
    if (matches.length === 1) return matches[0];
  }
}
const intent = (type, params = {}) => ({ type, ...params });
const purposeRules = {
  uid(s) {
    const uid = uidFrom(s);
    if (uid) return intent('uid', { uid });
    if (/^(?:pokaz (?:mi )?)?moj (?:profil|uid)$/.test(s)) return intent('profile');
    if (/^(?:pokaz )?moje postacie$/.test(s)) return intent('characters');
  },
  genshin(s) {
    if (/^(?:uruchom |zaczynamy |daj |otworz )?quiz(?: dnia| genshin)?$/.test(s)) return intent('quiz');
    if (/^(?:pokaz )?ranking (?:quizu|genshin)$/.test(s)) return intent('ranking');
    if (/^(?:wylosuj|losuj|dobierz) (?:mi )?(?:druzyne|team|sklad)$/.test(s)) return intent('team');
    if (/^(?:wylosuj |daj |losuj )?(?:mi )?wyzwanie(?: dnia)?$/.test(s)) return intent('challenge');
    let m = s.match(/^ile (?:czasu )?do (?:(\d{1,3}) )?zywicy(?:,? mam (\d{1,3}))?$/);
    if (m)
      return intent('resin', { goal: Number(m[1] ?? 200), have: m[2] === undefined ? null : Number(m[2]) });
    m = s.match(/^mam (\d{1,3}) zywicy,? (?:ile (?:czasu )?|kiedy )do (\d{1,3})$/);
    if (m) return intent('resin', { have: +m[1], goal: +m[2] });
    m = s.match(/^mam (\d{1,2}) pity(?: (?:na )?(bron|postac))?$/);
    if (m) return intent('pity', { have: +m[1], cap: m[2] === 'bron' ? 80 : m[2] ? 90 : null });
    m = s
      .replace(/(\d) (?=\d{3}\b)/g, '$1')
      .match(
        /^ile (?:brakuje mi|mi brakuje) mor[ay](?:,? mam (\d{1,7}))?(?:,? (?:potrzebuje|chce) (\d{1,7}))?$/
      );
    if (m) return intent('mora', { have: m[1] == null ? null : +m[1], goal: m[2] == null ? null : +m[2] });
    m = s.match(/^(?:jaki zywiol ma|jakiego zywiolu jest|jakim zywiolem wlada) ([a-z' -]{2,45})$/);
    if (m) return intent('element', { name: m[1] });
    m = s.match(/^(?:jak dziala|co to jest|jak wywolac) ([a-z]+)$/);
    if (m && Object.hasOwn(reactions, m[1])) return intent('reaction', { name: m[1] });
  },
  pomoc(s) {
    if (
      /^(?:potrzebuje pomocy|prosze o pomoc|kto(?:s)? (?:mi )?pomoze(?: mi)?|szukam (?:kogos|pomocy)) (?:z|ze|przy|w|do|na) (?:pokonani[au] |przejsci[au] |zrobieni[au] )?(?:(?:tym|ta|tego|tej|ten|te) )?(?:boss\w*|domen\w*|misj\w*|event\w*|zadani\w*|quest\w*|farm\w*|smok\w*|tygodniow\w*)(?: [a-z0-9 -]{1,60})?$/.test(
        s
      )
    )
      return intent('party', { kind: 'pomoc' });
  },
  coop(s) {
    const m = s.match(
      /^(?:kto(?:s)? (?:chce|idzie|ma ochote) |szukam (?:druzyny|ekipy|kogos|osoby|(1|2|3|jednej|dwoch|dwu|trzech) osob(?:y)?) (?:na |do )?)(?:pograc|zagrac|farmic|pofarmic|farmienie|boss\w*|domen\w*|artefakt\w*|coop|co-op|event\w*|genshin\w*|wspoln\w* granie)(?: [a-z0-9 -]{1,65})?$/
    );
    if (m)
      return intent('party', {
        kind: 'coop',
        size: { jednej: 2, dwoch: 3, dwu: 3, trzech: 4, 1: 2, 2: 3, 3: 4 }[m[1]] ?? 4,
      });
  },
  flex(s) {
    if (/^porownaj (?:mi )?(?:moje )?buildy$/.test(s)) return intent('compare');
    if (/^(?:pokaz )?moje (?:buildy|postacie)$/.test(s)) return intent('flexList');
    let m = s.match(/^(?:pokaz (?:mi )?)?(?:moj|moja|moje|mojego) ([a-z'-]{2,24}(?: [a-z'-]{2,20}){0,2})$/);
    if (m) return intent('flex', { name: m[1], implicit: !s.startsWith('pokaz ') });
    m = s.match(/^(?:pokaz )?(?:uid[: ]+)?([1-9]\d{8,9})[ ,:]+([a-z'-]{2,24}(?: [a-z'-]{2,20}){0,2})$/);
    if (m) return intent('flex', { uid: m[1], name: m[2] });
    m = s.match(/^([a-z'-]{2,24}(?: [a-z'-]{2,20}){0,2}) (?:uid[: ]+)?([1-9]\d{8,9})$/);
    if (m) return intent('flex', { uid: m[2], name: m[1] });
  },
  kody(s) {
    if (
      /^(?:sa (?:jakies )?(?:nowe )?|pokaz (?:mi )?|daj (?:mi )?|jakie sa (?:nowe )?)(?:nowe )?kody(?: do genshina)?$/.test(
        s
      )
    )
      return intent('codes');
    if (/^(?:jak|gdzie) (?:odebrac nagrod[ey]|wpisac kod|odebrac kod)$/.test(s)) return intent('redeem');
  },
  nowosci(s) {
    if (
      /^(?:co (?:jest )?teraz za (?:event|wydarzenie)|jakie (?:sa |trwaja )?(?:teraz )?(?:eventy|wydarzenia))$/.test(
        s
      )
    )
      return intent('events');
    if (/^kiedy (?:konczy sie|sie konczy) (?:event|wydarzenie)$/.test(s)) return intent('deadline');
    if (/^(?:jakie sa|pokaz) (?:teraz )?ban{1,2}ery$/.test(s)) return intent('banners');
    if (/^(?:co nowego w genshinie|pokaz (?:nowosci|aktualizacje))$/.test(s)) return intent('news');
  },
  stream(s, { poll, reply }) {
    if (/^(?:pokaz (?:mi )?(?:ankiete|glosowanie)|jakie jest glosowanie)$/.test(s)) return intent('poll');
    if (!poll?.active) return;
    const m = s.match(/^glosuje na (.+)$/);
    if (!m && (!poll.message || reply !== poll.message)) return;
    const index = choice(m ? m[1] : s, poll.options);
    if (index) return intent('vote', { index, poll: poll.id });
  },
};
export function recognize(key, text, context = {}) {
  if (
    typeof text !== 'string' ||
    text.length > 160 ||
    /[\r\n<@#/:]|https?\.|www\./i.test(text.replace(/uid:/i, 'uid'))
  )
    return null;
  if (context.quizAnswer && key === 'genshin') return intent('answer', { index: context.quizAnswer });
  const s = fold(text)
    .replaceAll('’', "'")
    .replace(/[?!.,]+$/, '')
    .replace(/^malina[, ]+/, '')
    .trim();
  if (!s || !Object.hasOwn(purposeRules, key) || /\b(nie|jednak|ale|gdyby|chyba|moze kiedy[s]?)\b/.test(s))
    return null;
  return purposeRules[key](s, context) ?? null;
}
