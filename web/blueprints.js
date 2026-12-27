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
const dispatch = choice('approval', 'Przegląd treści', ['Wymagaj zatwierdzenia', 'Tylko lista propozycji']);
export const catalog = {};
function define(id, section, name, about, fields) {
  catalog[id] = { section, name, about, fields };
}
define(
  'automation',
  'Ogłoszenia i wydarzenia',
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
define('rules', 'Ustawienia', 'Kreator reguł', 'Zdarzenie, warunek i skutek możesz sprawdzić na próbce.', [
  choice('event', 'Zdarzenie', [
    'Nowy członek',
    'Awaria modułu',
    'Start LIVE',
    'Koniec LIVE',
    'Zmiana roli',
    'Wynik kopii',
    'Dzień tygodnia',
  ]),
  choice('condition', 'Warunek', ['Zawsze', 'Próg osiągnięty', 'Bez awarii', 'Po błędzie']),
  num('threshold', 'Próg', 5, 1, 1000000),
  choice('action', 'Planowany skutek', [
    'Wiadomość',
    'Powiadom administratora',
    'Zaproponuj rolę',
  ]),
  ch,
  role,
  msg,
  num('cooldown', 'Odstęp w minutach', 30, 1, 1440),
]);
define(
  'bulk',
  'Kanały',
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
  'Kanały',
  'Szablony',
  'Ułóż własną strukturę. Istniejące nazwy są oznaczane jako kolizje.',
  [
    text('name', 'Nazwa zestawu', 'Nowy układ'),
    options('lines', 'Kategorie i kanały • Kategoria / kanał', ['Start / regulamin', 'Rozmowy / ogólny']),
  ]
);
define(
  'archive',
  'Historia i kopie',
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
  'Role i uprawnienia',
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
  'Moderacja',
  'Prywatne zgłoszenia',
  'Skonfiguruj kategorię i obsługę zgłoszeń. Tymczasowe pokoje nie są obsługiwane.',
  [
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
  'Zaplanuj XP, nagrody i dobrowolny ranking; logi są w Historii, odpowiedzi w Interakcjach.',
  [
    ch,
    num('xp', 'XP za aktywność', 10, 1, 1000),
    num('cooldown', 'Odstęp w sekundach', 60, 15, 3600),
    num('level', 'Próg nagrody', 5, 1, 1000),
    role,
    ref('star', 'Wyróżnione posty'),
    num('stars', 'Próg reakcji', 3, 1, 100),
  ]
);
define('activity-logs','Historia i kopie','Logi zdarzeń i alerty','Wybierz osobne kanały i próg alertu. Zapis to szkic; nie archiwizujemy treści rozmów.',[
    ref('general', 'Logi ogólne'),
    ref('messages', 'Logi wiadomości'),
    ref('members', 'Logi użytkowników'),
    ref('calls', 'Logi głosowe'),
    num('raid', 'Próg alertu o napływie kont', 10, 2, 500),
]);
define('activity-responses','Interakcje','Autoresponder','Zaplanuj dokładną frazę i tekst odpowiedzi. Brain konfiguruje się powyżej.',[
    text('trigger', 'Fraza odpowiedzi'),
    text('reply', 'Treść odpowiedzi', '', 500),
]);
define(
  'automod',
  'Moderacja',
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
define('poll', 'Ogłoszenia i wydarzenia', 'Ankiety', 'Przygotuj natywną ankietę i sprawdź opcje.', [
  ch,
  text('question', 'Pytanie', 'W co gramy?', 250),
  options('choices', 'Odpowiedzi', ['Gra A', 'Gra B']),
  num('hours', 'Czas głosowania w godzinach', 24, 1, 768),
  flag('multiple', 'Wiele odpowiedzi'),
]);
define(
  'event',
  'Ogłoszenia i wydarzenia',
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
define('contest', 'Ogłoszenia i wydarzenia', 'Konkurs', 'Zaprojektuj losowanie lub konkurs z rundą głosowania.', [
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
  'Ustawienia',
  'Emoji',
  'Sprawdź nazwę i plik lokalnie przed importem. Plik nie opuszcza urządzenia.',
  [
    text('name', 'Nazwa emoji', '', 32),
    multi('roles', 'Ograniczenie do ról', 'role'),
    choice('plan', 'Plan', ['Import', 'Zmiana nazwy', 'Usunięcie']),
  ]
);
define('post', 'Ogłoszenia i wydarzenia', 'Szablon ogłoszenia', 'Podgląd wiadomości i embeda. Wysyłka jest niedostępna.', [
  ch,
  text('name', 'Nazwa szablonu'),
  text('title', 'Tytuł', '', 256),
  msg,
  text('color', 'Kolor HEX', '#c83d54', 7),
  text('footer', 'Stopka'),
  start,
  zone,
]);
define('layout', 'Kanały', 'Plan struktury', 'Szkic zmian kanału lub roli bez modyfikacji Discorda.', [
  ref('target', 'Kanał', 'any'),
  role,
  cat,
  choice('plan', 'Operacja', ['Przenieś', 'Zmień nazwę', 'Uporządkuj', 'Przygotuj usunięcie']),
  text('name', 'Nowa nazwa'),
  num('position', 'Pozycja', 0, 0, 500),
]);
define(
  'migration',
  'Ustawienia',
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
  'Ustawienia',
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
  'Kanały',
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
  'Role i uprawnienia',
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
  'Ogłoszenia i wydarzenia',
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


// Retired prototypes are neither rendered nor accepted by the draft write API.
// The historical rows remain in SQLite; this map also redirects their old URLs.
export const retiredDrafts=Object.freeze({
  'stream-studio':{section:'TikTok LIVE',reason:'Zastąpiono działającą wspólną integracją i statystykami transmisji.'},
  emoji:{section:'Ustawienia',reason:'Wyłącznie lokalny test nazwy i pliku; brak bezpiecznej operacji importu.'},
  gpolicy:{section:'Ustawienia',reason:'Dubluje działające ustawienia serwera, pozostałe pola nie są obsługiwane.'},
  rankplan:{section:'Role i uprawnienia',reason:'Dubluje tworzenie i wygląd ról; zmiana hierarchii nie jest zaimplementowana.'},
  layout:{section:'Kanały',reason:'Tworzenie, edycja, przenoszenie i kolejność kanałów mają rzeczywiste kontrolki.'},
  coop:{section:'Genshin',reason:'Dubluje działające zgłoszenia i drużyny Genshin w bocie.'},
  calendar:{section:'Ogłoszenia i wydarzenia',reason:'Ręczna symulacja tygodnia, dubluje docelowy harmonogram.'},
  event:{section:'Ogłoszenia i wydarzenia',reason:'Próbna lista uczestników bez rzeczywistych wydarzeń Discord.'},
});
for(const id of Object.keys(retiredDrafts))delete catalog[id];
export const accepts = (type, c) =>
  type === 'any' ||
  (type === 'voice' && c.type === 'GuildVoice') ||
  (type === 'category' && c.type === 'GuildCategory') ||
  (type === 'textChannel' && ['GuildText', 'GuildAnnouncement'].includes(c.type));
