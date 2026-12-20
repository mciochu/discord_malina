// Shared by the draft UI and its independent, non-executing validator.
const ref = (key, label, type = 'textChannel') => ({ key, label, type, value: '' });
const flag = (key, label) => ({ key, label, type: 'check', value: false });
const num = (key, label, value, min, max) => ({ key, label, type: 'number', value, min, max });
const choice = (key, label, options) => ({ key, label, type: 'choice', options, value: options[0] });
const text = (key, label, value = '', max = 128) => ({
  key,
  label,
  type: max > 160 ? 'area' : 'string',
  value,
  max,
});
const ch = ref('channel', 'Kanał tekstowy'),
  role = ref('role', 'Rola', 'role'),
  cat = ref('category', 'Kategoria', 'category'),
  voice = ref('voice', 'Kanał głosowy', 'voice');
const days = num('days', 'Liczba dni', 7, 1, 365),
  limit = num('limit', 'Liczba miejsc', 8, 2, 100);
const start = text('start', 'Data i godzina lokalna (RRRR-MM-DD GG:MM)', '', 16);
const zone = choice('zone', 'Strefa czasowa', [
  'Europe/Warsaw',
  'UTC',
  'Europe/London',
  'America/New_York',
  'Asia/Tokyo',
]);
const msg = text('message', 'Wiadomość', '', 1800);
const multi = (key, label, type = 'textChannel') => ({ ...ref(key, label, type), many: true, value: [] });
const options = (key, label, list) =>
  text(key, label + ' • po jednej pozycji w wierszu', list.join('\n'), 1200);
const awards = options('awards', 'Nagrody', ['Tytuł tygodnia', 'Odznaka uczestnika']);
const dispatch = choice('approval', 'Przegląd treści', ['Wymagaj zatwierdzenia', 'Tylko lista propozycji']);
const modes = [
  'Skład czterech postaci',
  'Koło wyzwań',
  'Ocena artefaktu',
  'Ocena buildu',
  'Wybór bossa',
  'Zakazana postać',
  'Losowanie drużyn',
  'Bez leczenia',
  'Przewidywanie wyniku',
  'Bingo',
  'Kolejka UID',
  'Zadanie od widzów',
];
const entertainment = [
  'Sąd',
  'Koło chaosu',
  'Ruletka bez stawek',
  'Muzeum cytatów',
  'Księga wspomnień',
  'Losowanie ochotnika',
  'Kawa',
  'Pojedynek',
  'Pakt',
  'Polowanie',
  'Wybory',
  'Bingo',
  'Przepowiednia',
  'Sezon',
  'Konkurs memów',
  'Wybór gry',
  'Odznaki',
  'Ocena momentu',
  'Nagrody miesiąca',
  'Scenariusz tekstowy',
  'Zagadka dnia',
  'Artefakt dnia',
  'Turniej postaci',
];
export const catalog = {};
function define(id, section, name, about, fields) {
  catalog[id] = { section, name, about, fields };
}
define(
  'automation',
  'Laboratorium',
  'Harmonogram',
  'Zaplanuj publikację i sprawdź terminy z uwzględnieniem zmiany czasu.',
  [
    ch,
    msg,
    start,
    zone,
    choice('repeat', 'Powtarzanie', ['Jednorazowo', 'Codziennie', 'Co tydzień', 'W dni robocze']),
    num('retries', 'Próby po potwierdzonym błędzie', 2, 0, 4),
  ]
);
define('rules', 'Laboratorium', 'Kreator reguł', 'Zdarzenie, warunek i skutek możesz sprawdzić na próbce.', [
  choice('event', 'Zdarzenie', [
    'Nowy członek',
    'Awaria modułu',
    'Start LIVE',
    'Koniec LIVE',
    'Wydarzenie gry',
    'Zmiana roli',
    'Zakończenie zadania',
    'Wynik kopii',
    'Dzień tygodnia',
  ]),
  choice('condition', 'Warunek', ['Zawsze', 'Próg osiągnięty', 'Bez awarii', 'Po błędzie']),
  num('threshold', 'Próg', 5, 1, 1000000),
  choice('action', 'Planowany skutek', [
    'Wiadomość',
    'Powiadom administratora',
    'Zaproponuj rolę',
    'Nagroda',
    'Posprzątaj pusty pokój',
  ]),
  ch,
  role,
  msg,
  num('cooldown', 'Odstęp w minutach', 30, 1, 1440),
]);
define(
  'bulk',
  'Laboratorium',
  'Edycja masowa',
  'Porównaj bieżące ustawienia z propozycją dla maksymalnie 20 kanałów.',
  [
    multi('channels', 'Kanały'),
    num('slow', 'Tryb powolny w sekundach', 10, 0, 21600),
    text('prefix', 'Przedrostek nazwy'),
  ]
);
define(
  'templates',
  'Laboratorium',
  'Szablony',
  'Ułóż własną strukturę. Istniejące nazwy są oznaczane jako kolizje.',
  [
    text('name', 'Nazwa zestawu', 'Nowy układ'),
    options('lines', 'Kategorie i kanały • Kategoria / kanał', ['Start / regulamin', 'Rozmowy / ogólny']),
  ]
);
define(
  'archive',
  'Archiwum',
  'Kopie i odtwarzanie',
  'Eksportuj sam układ kanałów i porównaj go z wcześniejszą kopią.',
  [
    choice('scope', 'Zakres planu', ['Cała struktura', 'Wybrana kategoria']),
    cat,
    days,
    choice('conflicts', 'Gdy nazwa już istnieje', ['Pomiń', 'Przekaż do sprawdzenia']),
  ]
);
define(
  'moderation',
  'Moderacja',
  'Sprawy i odwołania',
  'Przygotuj procedurę, próg i wzór uzasadnienia bez wskazywania prawdziwego użytkownika.',
  [
    ch,
    ref('appeal', 'Kanał odwołań'),
    role,
    choice('action', 'Proponowana reakcja', [
      'Ostrzeżenie',
      'Wyciszenie',
      'Przegląd ręczny',
      'Wyrzucenie',
      'Blokada',
      'Czyszczenie',
    ]),
    num('minutes', 'Czas w minutach', 10, 1, 40320),
    num('count', 'Próg wykroczeń', 3, 1, 50),
    text('reason', 'Wzór uzasadnienia', '', 450),
  ]
);
define(
  'permissions',
  'Uprawnienia',
  'Macierz uprawnień',
  'Sprawdź połączone flagi ról. Brak danych o nadpisaniach jest sygnalizowany.',
  [
    ref('target', 'Kanał', 'any'),
    multi('roles', 'Role członka', 'role'),
    choice('permission', 'Flaga', [
      'ViewChannel',
      'SendMessages',
      'ReadMessageHistory',
      'ManageMessages',
      'Connect',
      'Speak',
      'UseApplicationCommands',
    ]),
    choice('change', 'Propozycja', ['Bez zmiany', 'Zezwól', 'Odmów']),
  ]
);
define('members', 'Moderacja', 'Członkowie', 'Przygotuj czasowe przydziały i kryteria wyszukiwania.', [
  role,
  days,
  choice('operation', 'Czynność', ['Podgląd', 'Przydziel zwykłą rolę', 'Odbierz zwykłą rolę']),
  num('batch', 'Wielkość partii', 5, 1, 20),
  flag('excludeBots', 'Pomiń boty'),
]);
define(
  'servertools',
  'Społeczność',
  'Pokoje i zgłoszenia',
  'Ustaw kanał wejściowy, kategorię pokojów oraz obsługę zgłoszeń.',
  [
    voice,
    cat,
    num('capacity', 'Limit osób w pokoju', 5, 1, 99),
    num('empty', 'Usuwanie pustego pokoju po minutach', 5, 1, 1440),
    ch,
    ref('tickets', 'Kategoria zgłoszeń', 'category'),
    ref('helper', 'Opiekunowie', 'role'),
    choice('claim', 'Przejęcie zgłoszenia', ['Jeden opiekun', 'Wszyscy opiekunowie']),
    flag('reopen', 'Zezwalaj autorowi na ponowne otwarcie'),
  ]
);
define(
  'onboarding',
  'Powitania',
  'Wejście i weryfikacja',
  'Sprawdź wiadomości z przykładowym imieniem. Nie uruchamiamy przydzielania ról.',
  [
    ch,
    text('welcome', 'Powitanie', 'Witaj, {user}! To jest {server}.', 1400),
    text('farewell', 'Pożegnanie', 'Do zobaczenia, {user}!', 700),
    ref('boostChannel', 'Kanał ulepszeń'),
    text('boost', 'Podziękowanie za ulepszenie', 'Dzięki za wsparcie, {user}!', 700),
    flag('avatar', 'Dołącz awatar'),
    text('footer', 'Stopka'),
    ref('verify', 'Kanał weryfikacji'),
    ref('starter', 'Rola startowa', 'role'),
    ref('verified', 'Po weryfikacji', 'role'),
    choice('method', 'Metoda', ['Przycisk', 'Reakcja', 'Lista wyboru']),
    text('emoji', 'Emoji lub jego ID', '✅'),
    ref('picker', 'Kanał wyboru ról'),
    multi('roles', 'Role do wyboru', 'role'),
  ]
);
define(
  'activity',
  'Aktywność',
  'Poziomy i aktywność',
  'Zaplanuj zdobywanie XP, nagrody i rozdzielenie dzienników.',
  [
    ch,
    num('xp', 'XP za aktywność', 10, 1, 1000),
    num('cooldown', 'Odstęp w sekundach', 60, 15, 3600),
    num('level', 'Próg nagrody', 5, 1, 1000),
    role,
    ref('general', 'Logi ogólne'),
    ref('messages', 'Logi wiadomości'),
    ref('members', 'Logi użytkowników'),
    ref('calls', 'Logi głosowe'),
    ref('star', 'Wyróżnione posty'),
    num('stars', 'Próg reakcji', 3, 1, 100),
    text('trigger', 'Fraza odpowiedzi'),
    text('reply', 'Treść odpowiedzi', '', 500),
    num('raid', 'Próg alertu o napływie kont', 10, 2, 500),
  ]
);
define(
  'automod',
  'AutoMod',
  'Ochrona czatu',
  'Reguły możesz przetestować na próbce. Istniejące filtry Discorda pozostają bez zmian.',
  [
    ch,
    options('keywords', 'Słowa do zatrzymania', []),
    num('mentions', 'Limit wzmianek', 5, 1, 50),
    flag('links', 'Blokuj odnośniki'),
    num('burst', 'Wiadomości w 10 s', 6, 2, 100),
    multi('except', 'Role wyłączone', 'role'),
    choice('action', 'Reakcja', ['Tylko alert', 'Zatrzymanie wiadomości', 'Ręczny przegląd']),
  ]
);
define(
  'genshin',
  'Genshin',
  'Centrum Teyvatu',
  'Rozdziel oficjalne wieści, kody i materiały spoilerowe. Konto gracza nie jest wymagane.',
  [
    ref('codes', 'Kody'),
    ref('news', 'Oficjalne informacje'),
    ref('coop', 'Pomoc i co-op'),
    ref('events', 'Kalendarz'),
    ref('builds', 'Oceny postaci'),
    ref('spoilers', 'Osobny kanał spoilerów'),
    choice('region', 'Region', ['Europa', 'Ameryka', 'Azja', 'TW/HK/MO']),
    num('interval', 'Sprawdzanie co ile minut', 60, 15, 1440),
    dispatch,
    flag('birthday', 'Urodziny postaci'),
    flag('eventsOnly', 'Ogranicz do wydarzeń'),
    flag('optin', 'Proponuj zapisy do katalogu UID'),
  ]
);
define(
  'stream-studio',
  'TikTok LIVE',
  'Studio transmisji',
  'Sygnały TikFinity, filmy i alerty są oddzielne. Brak sygnału nie oznacza końca transmisji.',
  [
    text('handle', 'Nazwa twórcy bez @', '', 32),
    ref('streamerRole','Rola streamera (jedna dla całego studia)','role'),
    ch,
    ref('videos', 'Nowe filmy'),
    ref('questions', 'Pytania po akceptacji'),
    text('live', 'Wiadomość LIVE', '{creator} nadaje na żywo! {url}', 700),
    text('video', 'Wiadomość o filmie', 'Nowy film od {creator} • {url}', 700),
    choice('mode', 'Wyzwanie', modes),
    num('likes', 'Cel polubień', 500, 1, 100000000),
    num('interval', 'Odstęp alertów w minutach', 30, 1, 1440),
    flag('questionsOnly', 'Pokazuj tylko zatwierdzone pytania'),
    flag('overlay', 'Przygotuj układ OBS'),
    dispatch,
  ]
);
define('community', 'Tawerna', 'Rozrywka', 'Zabawy są dobrowolne, bez prawdziwych kar i zakładów.', [
  ch,
  choice('mode', 'Scenariusz', entertainment),
  choice('level', 'Trudność', ['Lekka', 'Średnia', 'Wysoka']),
  options('prompts', 'Wyzwania', [
    'Zagraj jedną rundę bez leczenia',
    'Wybierz drużynę dla ochotnika',
    'Opowiedz o pechowym dropie',
  ]),
  num('interval', 'Odstęp w godzinach', 24, 1, 168),
  zone,
  awards,
]);
define(
  'music',
  'Muzyka',
  'Muzyka i Last.fm',
  'Wybierz kanały i rolę DJ. Nie podawaj tu żadnych kluczy API.',
  [
    ch,
    voice,
    ref('dj', 'Rola DJ', 'role'),
    choice('period', 'Okres rankingu', ['7 dni', 'Miesiąc', '3 miesiące', '6 miesięcy', 'Rok', 'Całość']),
    num('max', 'Długość kolejki', 20, 1, 100),
    options('tracks', 'Lista utworów z lokalnej biblioteki', []),
  ]
);
define(
  'economy',
  'Skarbiec',
  'Ekonomia i kolekcje',
  'Jedno fikcyjne saldo. Ustawienia nie modyfikują istniejących profili.',
  [
    text('currency', 'Waluta', 'Monety', 30),
    num('daily', 'Dzienna nagroda', 30, 1, 10000),
    num('cooldown', 'Przerwa między polowaniami w minutach', 30, 1, 1440),
    options('shop', 'Sklep • nazwa / cena', ['Kubek / 50', 'Peleryna / 120']),
    num('fee', 'Opcjonalna opłata rynku w procentach', 0, 0, 20),
    text('season', 'Sezon', 'Pierwszy sezon'),
    awards,
  ]
);
define('gaming', 'Gaming', 'Wspólne granie', 'Zaplanuj turniej, spotkanie i dobór zbalansowanych zespołów.', [
  ch,
  text('game', 'Gra', ''),
  choice('format', 'Format', ['Wspólna gra', 'Turniej', 'Liga']),
  limit,
  start,
  zone,
  options('mods', 'Biblioteka modów', []),
  text('host', 'Nazwa serwera gry • bez hasła'),
]);
define(
  'adventures',
  'Przygody',
  'RPG',
  'Własny bohater, wyprawy i walka. Symulacja nie zakłada nowego portfela.',
  [
    ch,
    choice('element', 'Żywioł', ['Ogień', 'Woda', 'Wiatr', 'Ziemia', 'Lód', 'Błyskawica', 'Natura']),
    choice('mode', 'Tryb', ['Ekspedycja', 'Domena', 'Boss', 'Turniej', 'Gildia', 'Rzemiosło']),
    num('duration', 'Minuty wyprawy', 30, 1, 1440),
    num('reward', 'Nagroda z wyprawy', 15, 1, 1000),
    text('title', 'Tytuł sezonowy', 'Podróżnik'),
    days,
  ]
);
define('poll', 'Wydarzenia', 'Ankiety', 'Przygotuj natywną ankietę i sprawdź opcje.', [
  ch,
  text('question', 'Pytanie', 'W co gramy?', 250),
  options('choices', 'Odpowiedzi', ['Gra A', 'Gra B']),
  num('hours', 'Czas głosowania w godzinach', 24, 1, 768),
  flag('multiple', 'Wiele odpowiedzi'),
]);
define(
  'event',
  'Wydarzenia',
  'Wydarzenia',
  'Zaplanuj wydarzenie z zapisami i przypomnieniami dla chętnych.',
  [
    text('name', 'Nazwa wydarzenia'),
    voice,
    start,
    zone,
    limit,
    num('minutes', 'Długość spotkania w minutach', 90, 15, 720),
    num('reminder', 'Przypomnienie w minutach', 15, 0, 1440),
    msg,
  ]
);
define('contest', 'Wydarzenia', 'Konkurs', 'Zaprojektuj losowanie lub konkurs z rundą głosowania.', [
  ch,
  text('prize', 'Nagroda'),
  role,
  choice('kind', 'Typ', ['Losowanie', 'Memy', 'Artefakty', 'Buildy', 'Wyróżnienia']),
  num('winners', 'Liczba zwycięzców', 1, 1, 10),
  start,
  zone,
]);
define(
  'emoji',
  'Zasoby',
  'Emoji',
  'Sprawdź nazwę i plik lokalnie przed importem. Plik nie opuszcza urządzenia.',
  [
    text('name', 'Nazwa emoji', '', 32),
    multi('roles', 'Ograniczenie do ról', 'role'),
    choice('plan', 'Plan', ['Import', 'Zmiana nazwy', 'Usunięcie']),
  ]
);
define('post', 'Zasoby', 'Szablon ogłoszenia', 'Podgląd wiadomości i embeda. Wysyłka jest niedostępna.', [
  ch,
  text('name', 'Nazwa szablonu'),
  text('title', 'Tytuł', '', 256),
  msg,
  text('color', 'Kolor HEX', '#c83d54', 7),
  text('footer', 'Stopka'),
  start,
  zone,
]);
define('layout', 'Zasoby', 'Plan struktury', 'Szkic zmian kanału lub roli bez modyfikacji Discorda.', [
  ref('target', 'Kanał', 'any'),
  role,
  cat,
  choice('plan', 'Operacja', ['Przenieś', 'Zmień nazwę', 'Uporządkuj', 'Przygotuj usunięcie']),
  text('name', 'Nowa nazwa'),
  num('position', 'Pozycja', 0, 0, 500),
]);
define(
  'migration',
  'Migracja',
  'Przenoszenie funkcji',
  'Wybierz powiązania do ręcznej weryfikacji. Odczyt ról nie potwierdza użycia komend.',
  [
    ref('starter', 'Rola startowa', 'role'),
    ref('verified', 'Po weryfikacji', 'role'),
    ref('verify', 'Kanał weryfikacji'),
    ref('lobby', 'Powitania'),
    ref('stream', 'Alerty LIVE'),
    ref('xp', 'Poziomy'),
    ref('log', 'Dziennik administracji'),
  ]
);
define(
  'gpolicy',
  'Zasoby',
  'Ustawienia społeczności',
  'Zaplanuj konfigurację serwera. Dostępność zależy od funkcji włączonych w Discordzie.',
  [
    text('name', 'Proponowana nazwa', '', 100),
    text('description', 'Opis społeczności', '', 120),
    ref('rules', 'Regulamin'),
    ref('updates', 'Aktualizacje społeczności'),
    ref('system', 'Komunikaty systemowe'),
    choice('verification', 'Weryfikacja', ['Bez zmian', 'Brak', 'Niska', 'Średnia', 'Wysoka', 'Najwyższa']),
    choice('notifications', 'Powiadomienia', ['Bez zmian', 'Tylko wzmianki', 'Wszystkie wiadomości']),
    choice('filter', 'Filtr treści', ['Bez zmian', 'Wszyscy', 'Osoby bez ról']),
    flag('hideJoin', 'Ukryj komunikaty dołączenia'),
    flag('hideBoost', 'Ukryj komunikaty ulepszeń'),
  ]
);
define(
  'discussion',
  'Zasoby',
  'Forum i wątki',
  'Zbuduj propozycję forum, sceny lub wątku. Zachowujemy istniejące uprawnienia.',
  [
    choice('kind', 'Typ', ['Forum', 'Scena', 'Wątek publiczny', 'Wątek prywatny']),
    cat,
    ref('parent', 'Kanał dla wątku'),
    text('name', 'Nazwa', '', 100),
    text('topic', 'Wytyczne lub temat', '', 1000),
    options('tags', 'Tagi forum', []),
    flag('required', 'Wymagaj tagu'),
    num('slow', 'Tryb powolny w sekundach', 0, 0, 21600),
    choice('archive', 'Archiwizacja wątku', ['1 godzina', '24 godziny', '3 dni', '7 dni']),
  ]
);
define(
  'rankplan',
  'Zasoby',
  'Hierarchia ról',
  'Przygotuj zmianę kolejności, właściwości lub analizę usunięcia. Chronione role są oznaczone.',
  [
    role,
    ref('below', 'Umieść pod rolą', 'role'),
    choice('kind', 'Operacja', ['Przenieś', 'Zmień wygląd', 'Sprawdź usunięcie']),
    text('name', 'Nowa nazwa', '', 100),
    text('color', 'Kolor HEX', '#a84c66', 7),
    flag('hoist', 'Wyróżnij na liście użytkowników'),
  ]
);
define(
  'calendar',
  'Wydarzenia',
  'Plan tygodnia',
  'Wybierz po jednej aktywności dziennie. Puste pole pomija wybrany dzień.',
  [
    ch,
    zone,
    num('hour', 'Godzina rozpoczęcia', 19, 0, 23),
    num('minute', 'Minuta', 0, 0, 59),
    ...[
      'Quiz',
      'Wspólne zbieranie materiałów',
      'Konkurs buildów',
      'Temat dnia',
      'Wyzwanie widzów',
      'Wieczór gier',
      'Wyróżnienia tygodnia',
    ].map((v, i) =>
      text(
        'd' + i,
        ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'][i],
        v,
        100
      )
    ),
  ]
);
define(
  'sources',
  'Genshin',
  'Źródła i kalendarz',
  'Oddziel zatwierdzone materiały od propozycji. Wpisywanie adresu nie uruchamia pobierania.',
  [
    choice('source', 'Rodzaj', [
      'Oficjalne informacje',
      'Kod',
      'Aktualizacja',
      'Zapowiedź postaci',
      'Banery',
      'Transmisja',
      'Abyss',
      'Teatr',
      'Urodziny',
      'Zadanie Discord',
      'Spoiler',
    ]),
    text('url', 'Źródło HTTPS', '', 512),
    text('title', 'Tytuł'),
    text('code', 'Kod do sprawdzenia', '', 24),
    start,
    zone,
    flag('remind', 'Przypomnienia tylko po zapisie'),
    num('before', 'Wyprzedzenie w minutach', 30, 1, 10080),
    dispatch,
  ]
);
define(
  'coop',
  'Genshin',
  'Drużyny i pomoc',
  'Wybierz wymagania i tryb współpracy. UID nie jest zapisywany w tym formularzu.',
  [
    ch,
    choice('region', 'Region', ['Europa', 'Ameryka', 'Azja', 'TW/HK/MO']),
    choice('mode', 'Cel', [
      'Pomoc',
      'Materiały',
      'Boss',
      'Domena',
      'Eksploracja',
      'Ocena buildu',
      'Wydarzenie',
    ]),
    num('world', 'Poziom świata', 1, 0, 10),
    num('size', 'Limit miejsc', 4, 2, 4),
    text('goal', 'Opis celu', '', 400),
    num('expires', 'Ważność w minutach', 60, 5, 1440),
  ]
);
define('seasons', 'Przygody', 'Sezon i zadania', 'Ustal cele, okres rankingu i zasady zgłoszeń.', [
  text('name', 'Nazwa sezonu', 'Szlak wędrowców'),
  start,
  zone,
  days,
  options('quests', 'Zadania', ['Ukończ wyprawę', 'Wygraj pojedynek', 'Pomóż w drużynie']),
  num('points', 'Punkty za zadanie', 10, 1, 100),
  awards,
  flag('ranking', 'Dopuść dobrowolny ranking'),
]);
define(
  'obs',
  'TikTok LIVE',
  'Nakładka OBS',
  'Ułóż lokalny widok transmisji do przechwycenia jako okno. Nie udostępnia sesji ani publicznego adresu.',
  [
    text('name', 'Nagłówek', 'Cel społeczności'),
    text('challenge', 'Wyzwanie', 'Wybór widzów'),
    num('goal', 'Cel polubień', 500, 1, 100000000),
    choice('palette', 'Motyw', ['Karmazynowy', 'Jasny', 'Grafitowy']),
    flag('showVotes', 'Pokaż głosy'),
  ]
);
export const accepts = (type, c) =>
  type === 'any' ||
  (type === 'voice' && c.type === 'GuildVoice') ||
  (type === 'category' && c.type === 'GuildCategory') ||
  (type === 'textChannel' && ['GuildText', 'GuildAnnouncement'].includes(c.type));
