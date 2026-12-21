// Compact factual cards: several related questions per concept, with
// independent definitions and examples. No current prices, news or live claims.
import { fold } from './natural.js';
const norm = (x) =>
  fold(x)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const topic = (aliases, definition, example) => ({ aliases: aliases.split('|'), definition, example });
export const topics = {
  vaporize: topic(
    'vaporize|vape|parowanie',
    'Vaporize powstaje przy połączeniu Pyro i Hydro. Wzmacnia trafienie wywołujące reakcję.',
    'Pyro na Hydro daje mnożnik bazowy 1,5, Hydro na Pyro — 2. Kolejność ma znaczenie.'
  ),
  melt: topic(
    'melt|topnienie',
    'Melt to reakcja Cryo i Pyro, wzmacniająca trafienie wywołujące reakcję.',
    'Pyro na Cryo ma bazowy mnożnik 2, Cryo na Pyro — 1,5.'
  ),
  overload: topic(
    'overloaded|overload|przeciazenie',
    'Overloaded to reakcja Pyro i Electro, powodująca wybuch obszarowy.',
    'Przykład: użyj Electro na przeciwniku z nałożonym Pyro. Lżejsi przeciwnicy mogą zostać odrzuceni.'
  ),
  swirl: topic(
    'swirl|rozproszenie',
    'Swirl zachodzi, gdy Anemo reaguje z Pyro, Hydro, Electro lub Cryo i rozprowadza ten żywioł.',
    'Nałóż Hydro, a następnie Anemo. Reakcja może przenieść Hydro na pobliskich wrogów.'
  ),
  crystallize: topic(
    'crystallize|krystalizacja',
    'Crystallize zachodzi, gdy Geo reaguje z Pyro, Hydro, Electro lub Cryo, tworząc odłamek.',
    'Podniesienie odłamka daje tarczę chroniącą przed obrażeniami.'
  ),
  freeze: topic(
    'freeze|zamrozenie',
    'Freeze powstaje z Hydro i Cryo, unieruchamiając podatnych przeciwników.',
    'Nałóż Hydro, potem Cryo; część bossów jest odporna na zamrożenie.'
  ),
  superconduct: topic(
    'superconduct|nadprzewodnictwo',
    'Superconduct to reakcja Cryo i Electro, która zadaje obszarowe obrażenia i obniża odporność fizyczną wroga.',
    'Przy fizycznym DPS-ie połącz Electro i Cryo przed głównymi atakami.'
  ),
  electrocharged: topic(
    'electro charged|electrocharge|electro charged reaction',
    'Electro-Charged powstaje z Hydro i Electro, zadając okresowe obrażenia Electro.',
    'Użyj Hydro i Electro na tym samym przeciwniku.'
  ),
  burning: topic(
    'burning|spalanie',
    'Burning powstaje z Dendro i Pyro, powodując obrażenia Pyro w czasie.',
    'Nałóż Dendro na cel, a potem Pyro. Uważaj na obrażenia w pobliżu.'
  ),
  rotation: topic(
    'rotacja|rotation',
    'Rotacja to kolejność używania umiejętności postaci w drużynie, zwykle tak, aby buffy i czas odnowienia się zazębiały.',
    'Najpierw aktywuj wsparcie i przygotuj reakcje, potem używaj głównego DPS-u podczas działania buffów.'
  ),
  dps: topic(
    'dps|damage per second',
    'DPS oznacza obrażenia na sekundę; gracze używają też tego słowa na określenie postaci zadającej obrażenia.',
    'Postać na polu może korzystać ze wsparcia i umiejętności działających poza polem.'
  ),
  subdps: topic(
    'sub dps|subdps|off field dps',
    'Sub-DPS zadaje dodatkowe obrażenia, często nawet po zmianie aktywnej postaci.',
    'Umiejętność pozostająca na polu może nakładać żywioł, podczas gdy inna postać atakuje.'
  ),
  support: topic(
    'support|wsparcie',
    'Support pomaga drużynie przez buffy, energię, reakcje, tarcze lub leczenie.',
    'Warto dopasować wsparcie do potrzeb głównej postaci zamiast patrzeć wyłącznie na jej obrażenia.'
  ),
  healer: topic(
    'healer|healing|leczenie w genshinie',
    'Healer przywraca HP. Niektóre postacie leczą aktywnego bohatera, inne całą drużynę.',
    'Sprawdź opis umiejętności i jej skalowanie, zanim dobierzesz artefakty.'
  ),
  shield: topic(
    'shielder|shield|tarcza w genshinie',
    'Tarcza pochłania część obrażeń i często ogranicza przerwanie ataków.',
    'Dobierz statystykę skalowania tarczy konkretnej postaci.'
  ),
  buff: topic(
    'buff|buffowanie',
    'Buff to efekt wzmacniający postać lub drużynę, na przykład zwiększenie ATK albo obrażeń.',
    'Użyj umiejętności wsparcia przed główną fazą zadawania obrażeń.'
  ),
  debuff: topic(
    'debuff|debuffowanie',
    'Debuff osłabia cel, na przykład zmniejszając jego odporność na żywioł.',
    'Sprawdź, czy obniżana odporność odpowiada obrażeniom twojej drużyny.'
  ),
  icd: topic(
    'icd|internal cooldown',
    'ICD to wewnętrzny czas odnowienia nakładania żywiołu. Nie każde trafienie musi wywołać reakcję.',
    'Kilka szybkich trafień tej samej umiejętności może nałożyć żywioł tylko przy części z nich.'
  ),
  snapshot: topic(
    'snapshot|snapshotting',
    'Snapshotting oznacza zapamiętanie określonych statystyk przez umiejętność w momencie jej użycia. Nie każda umiejętność działa w ten sposób.',
    'Jeśli umiejętność korzysta ze snapshotu, buff przed jej użyciem może być istotniejszy niż buff w trakcie.'
  ),
  battery: topic(
    'battery|bateria w genshinie',
    'Battery to postać pomagająca innym odzyskać energię, np. przez generowanie cząsteczek.',
    'Po użyciu umiejętności przełącz się na postać potrzebującą energii, aby odebrała cząsteczki.'
  ),
  resonance: topic(
    'elemental resonance|rezonans zywiolow',
    'Rezonans żywiołów daje drużynie określone bonusy zależne od składu.',
    'W ekranie drużyny możesz sprawdzić, jaki rezonans masz aktywny.'
  ),
  abyss: topic(
    'spiral abyss|abyss|otchlan',
    'Spiral Abyss to wyzwanie bojowe z piętrami i komnatami. Późniejsze etapy wymagają dwóch drużyn.',
    'Sprawdź skład przeciwników i cele czasowe, zanim dobierzesz dwie ekipy.'
  ),
  theater: topic(
    'imaginarium theater|imaginarium theatre|teatr wyobrazni',
    'Imaginarium Theater to wyzwanie z ograniczeniami dotyczącymi składu i wykorzystania postaci.',
    'Przygotuj szerszy repertuar bohaterów, a nie tylko jedną mocną drużynę.'
  ),
  stygian: topic(
    'stygian onslaught|stygian',
    'Stygian Onslaught to tryb bojowy Genshina nastawiony na wymagające walki.',
    'Sprawdź aktualne zasady, poziomy trudności i przeciwników w grze, bo szczegóły zmieniają się.'
  ),
  reputation: topic(
    'reputation|reputacja w genshinie',
    'System reputacji pozwala otrzymywać nagrody za aktywności regionalne.',
    'Otwórz odpowiedni ekran reputacji regionu; zasady różnią się między regionami.'
  ),
  teapot: topic(
    'serenitea pot|teapot|czajnik',
    'Serenitea Pot to własna przestrzeń gracza do urządzania i dekorowania.',
    'Po odblokowaniu możesz budować z wyposażenia i zmieniać układ swojej przestrzeni.'
  ),
  crafting: topic(
    'alchemy|alchemia|crafting w genshinie',
    'Przy stole alchemicznym można przetwarzać wybrane materiały na inne, np. wyższą rzadkość.',
    'Sprawdź przepisy w Crafting Bench i bonusy postaci do wytwarzania.'
  ),
  strongbox: topic(
    'strongbox|artifact strongbox',
    'Artifact Strongbox umożliwia wymianę wybranych artefaktów 5★ na nowy artefakt z dostępnego zestawu.',
    'W alchemii wybierz dostępny zestaw i upewnij się, że nie oddajesz przydatnego wyposażenia.'
  ),
  adventurer: topic(
    'adventure rank|ranga przygody',
    'Adventure Rank mierzy ogólny postęp konta i odblokowuje część funkcji gry.',
    'Punkty Adventure EXP zdobywasz m.in. z zadań, eksploracji i aktywności.'
  ),
  worldlevel: topic(
    'world level|poziom swiata',
    'World Level wpływa na siłę przeciwników oraz nagrody w otwartym świecie.',
    'Sprawdź poziom świata w profilu, a jeśli dostępna jest opcja obniżenia, przeczytaj jej warunki.'
  ),
  leyline: topic(
    'ley line|ley lines|leyline',
    'Ley Line Outcrops to aktywności dające Morę lub książki EXP po zużyciu żywicy.',
    'Wybierz Blossom of Wealth po Morę lub Revelation po materiały doświadczenia.'
  ),
  ascension: topic(
    'ascension|awans postaci',
    'Awans podnosi limit poziomu postaci albo broni po spełnieniu wymagań i zużyciu materiałów.',
    'Na ekranie postaci sprawdź potrzebne materiały. Malina może też podać sumę awansu wskazanej postaci.'
  ),
  crown: topic(
    'crown of insight|korona talentu',
    'Crown of Insight to materiał używany przy ostatnim standardowym poziomie ulepszania talentu.',
    'Zachowaj korony dla talentów ważnych dla twojego buildu.'
  ),
  condensed: topic(
    'condensed resin|skondensowana zywica',
    'Condensed Resin pozwala wykorzystać zgromadzoną żywicę do odebrania podwójnych nagród w obsługiwanych domenach i Ley Lines.',
    'Nie wszystkie aktywności przyjmują ten przedmiot, sprawdź ekran odbioru nagrody.'
  ),
  fragile: topic(
    'fragile resin|krucha zywica',
    'Fragile Resin to przedmiot uzupełniający Original Resin.',
    'Warto zachować ją na aktywność, której nagrody rzeczywiście potrzebujesz.'
  ),
  fragilefood: topic(
    'food buff|jedzenie w genshinie',
    'Potrawy mogą leczyć, wskrzeszać lub dawać czasowe bonusy. Nie w każdej aktywności można ich używać.',
    'Przed trudną walką sprawdź, czy wybrana potrawa działa w tym trybie.'
  ),
  archon: topic(
    'archon quest|zadanie archontow',
    'Archon Quests to główne zadania fabularne Genshina.',
    'Śledź główne wątki w menu zadań. Nie musisz poznawać fabuły z przecieków.'
  ),
  worldquest: topic(
    'world quest|zadanie swiata',
    'World Quests to zadania związane z miejscami i historiami świata, często odblokowujące obszary.',
    'Jeżeli nie możesz wejść w miejsce na mapie, sprawdź powiązane zadania świata.'
  ),
  spoiler: topic(
    'spoiler|spoilery',
    'Spoiler zdradza ważny element fabuły przed jej poznaniem przez odbiorcę.',
    'Na Discordzie oznacz tekst jako spoiler przez podwójne pionowe kreski po obu stronach.'
  ),
  roguelike: topic(
    'roguelike|roguelite',
    'Roguelike skupia się na kolejnych podejściach, losowości i konsekwencjach porażki; roguelite często ma trwały postęp pomiędzy próbami.',
    'Hades to przykład gry roguelite z kolejnymi podejściami i rozwojem pomiędzy nimi.'
  ),
  rpg: topic(
    'rpg|role playing game',
    'RPG to gry z odgrywaniem roli, rozwojem postaci i wyborami, choć konkretne mechaniki różnią się między tytułami.',
    'Baldur’s Gate i gry akcji RPG pokazują bardzo różne odmiany tego gatunku.'
  ),
  rts: topic(
    'rts|real time strategy',
    'RTS to strategia czasu rzeczywistego: decyzje, gospodarka i działania jednostek odbywają się na bieżąco.',
    'Age of Empires i StarCraft to klasyczne przykłady RTS.'
  ),
  mmo: topic(
    'mmo|mmorpg',
    'MMO oznacza grę wieloosobową na dużą skalę; MMORPG łączy ją z mechanikami RPG.',
    'Gracze mogą uczestniczyć we wspólnym świecie i rozwijać swoje postacie.'
  ),
  fps: topic(
    'fps|frames per second',
    'FPS w kontekście wydajności oznacza liczbę wyświetlanych klatek na sekundę. W kontekście gatunku oznacza strzelankę pierwszoosobową.',
    'Jeśli gra się zacina, porównaj FPS i ping. To dwie różne rzeczy.'
  ),
  ping: topic(
    'ping|latency|opoznienie sieciowe',
    'Ping to czas potrzebny na przesłanie sygnału i odpowiedź, zwykle w milisekundach.',
    'Wysoki ping może opóźniać reakcję serwera nawet przy płynnej grafice.'
  ),
  packetloss: topic(
    'packet loss|utrata pakietow',
    'Packet loss oznacza, że część pakietów nie dociera do celu.',
    'Jeśli występuje teleportowanie lub rozłączenia, sprawdź połączenie kablowe i obciążenie sieci.'
  ),
  mods: topic(
    'mod|modyfikacja gry',
    'Mod zmienia lub dodaje elementy gry. Nie każda gra dopuszcza mody w trybie online.',
    'Sprawdź kompatybilność wersji i zasady gry przed instalacją.'
  ),
  save: topic(
    'save|zapis gry',
    'Save zachowuje stan rozgrywki. Może być lokalny, w chmurze albo na serwerze.',
    'Przed zmianą plików lub modów zrób kopię lokalnego zapisu, jeżeli gra ją umożliwia.'
  ),
  discord: topic(
    'discord|serwer discord',
    'Discord służy do rozmów tekstowych i głosowych w społecznościach. Serwer organizuje kanały, role i uprawnienia.',
    'Możesz odpowiadać na konkretną wiadomość bez oznaczania wszystkich osób.'
  ),
  oauth: topic(
    'oauth|oauth2',
    'OAuth pozwala aplikacji uzyskać ograniczony dostęp za zgodą użytkownika, bez przekazywania hasła tej aplikacji.',
    'Logowanie przez Discord pokazuje zakres żądanych uprawnień przed zatwierdzeniem.'
  ),
  api: topic(
    'api|application programming interface',
    'API to uzgodniony sposób komunikacji między programami.',
    'Bot może zapytać publiczne API o dane postaci, ale nie otrzymuje przez to dostępu do prywatnego konta.'
  ),
  ai: topic(
    'ai|sztuczna inteligencja',
    'AI to zbiór technik pozwalających systemom wykonywać zadania takie jak klasyfikacja, rozpoznawanie języka czy generowanie tekstu.',
    'Malina korzysta z lokalnych reguł, katalogów i dopasowania wypowiedzi, nie z pełnego modelu językowego.'
  ),
  llm: topic(
    'llm|model jezykowy',
    'LLM to duży model uczony na tekście, który przewiduje kolejne fragmenty wypowiedzi.',
    'Malina Brain nie jest LLM-em: ma ograniczoną, sprawdzalną bazę tematów i narzędzi.'
  ),
  anime: topic(
    'isekai|isekaj',
    'Isekai to gatunek, w którym bohater trafia do innego świata.',
    'KonoSuba i Re:Zero to przykłady różnych podejść do isekai.'
  ),
  manga: topic(
    'manga',
    'Manga to japoński komiks. Gatunki i grupy docelowe są bardzo różnorodne.',
    'Serię można zacząć od pierwszego tomu, nawet jeśli ma osobną adaptację anime.'
  ),
  manhwa: topic(
    'manhwa',
    'Manhwa to koreański komiks, często publikowany cyfrowo.',
    'Webtoony często mają pionowy układ wygodny do czytania na telefonie.'
  ),
  soundtrack: topic(
    'ost|soundtrack',
    'OST to ścieżka dźwiękowa utworu, np. filmu lub gry.',
    'Można słuchać motywów z gry również poza rozgrywką.'
  ),
  coopgame: topic(
    'co op game|gra kooperacyjna',
    'Gra kooperacyjna polega na współpracy graczy przeciw wspólnemu wyzwaniu.',
    'Ustalcie cel i podział ról, zamiast rywalizować o zasługi.'
  ),
  keyboard: topic(
    'mechaniczna klawiatura|mechanik',
    'Klawiatura mechaniczna używa osobnych przełączników pod klawiszami. Różnią się oporem, dźwiękiem i sposobem aktywacji.',
    'Jeśli przeszkadza ci hałas, wybierz cichsze przełączniki i sprawdź je przed zakupem.'
  ),
  gpu: topic(
    'gpu|karta graficzna',
    'GPU przetwarza grafikę i wiele obliczeń równoległych. Wydajność gry zależy też od CPU, rozdzielczości i ustawień.',
    'Porównaj obciążenie GPU i CPU podczas gry, zanim zdecydujesz o zmianie sprzętu.'
  ),
  cpu: topic(
    'cpu|procesor',
    'CPU wykonuje ogólne instrukcje programu, w tym logikę gry i część symulacji.',
    'Jeśli obniżenie rozdzielczości nie poprawia FPS, przyczyną może być procesor lub inny limit.'
  ),
  ram: topic(
    'ram|pamiec ram',
    'RAM przechowuje dane potrzebne aktualnie uruchomionym programom. Zwykle jest znacznie szybsza od dysku.',
    'Sprawdź użycie pamięci i zamknij niepotrzebne programy, jeśli komputer zaczyna intensywnie korzystać z pliku wymiany.'
  ),
  ssd: topic(
    'ssd|dysk ssd',
    'SSD przechowuje dane w pamięci półprzewodnikowej, bez ruchomych talerzy.',
    'Może skrócić czasy ładowania, ale sam nie gwarantuje wyższego FPS.'
  ),
  linux: topic(
    'linux|system linux',
    'Linux to rodzina systemów opartych na jądrze Linux, popularna m.in. na serwerach.',
    'Ubuntu i Debian to przykłady dystrybucji. Wybór zależy od zastosowania.'
  ),
  git: topic(
    'git|kontrola wersji',
    'Git zapisuje historię zmian plików, umożliwiając pracę na gałęziach i porównywanie wersji.',
    'Commit zapisuje spójną zmianę; warto opisać, co i dlaczego zmieniono.'
  ),
  github: topic(
    'github',
    'GitHub to platforma do hostowania repozytoriów Git i współpracy nad kodem.',
    'Repozytorium może zawierać kod, zgłoszenia błędów i automatyczne testy.'
  ),
  bug: topic(
    'bug|blad w grze',
    'Bug to błąd programu powodujący zachowanie inne niż zamierzone.',
    'Przy zgłaszaniu błędu podaj wersję, kroki odtworzenia i oczekiwany efekt.'
  ),
  patch: topic(
    'patch|hotfix',
    'Patch to aktualizacja poprawiająca lub zmieniająca program. Hotfix zwykle oznacza szybką poprawkę konkretnego problemu.',
    'Przeczytaj informacje o zmianach przed aktualizacją, zwłaszcza jeśli używasz modów.'
  ),
  cache: topic(
    'cache|pamiec podreczna',
    'Cache to pamięć wcześniej pobranych lub obliczonych danych, dzięki której kolejny dostęp jest szybszy.',
    'Bot może trzymać katalog postaci lokalnie i odświeżać go okresowo.'
  ),
  backup: topic(
    'backup|kopia zapasowa',
    'Backup to kopia danych umożliwiająca odzyskanie ich po awarii lub pomyłce.',
    'Zachowaj kopię na osobnym nośniku i sprawdź, czy da się ją odtworzyć.'
  ),
  thread: topic(
    'watek na discordzie|thread',
    'Wątek na Discordzie pozwala oddzielić rozmowę na konkretny temat od głównego kanału.',
    'Jeśli dyskusja robi się długa, można ją przenieść do wątku, jeżeli uprawnienia na to pozwalają.'
  ),
  markdown: topic(
    'markdown',
    'Markdown to lekka składnia formatowania tekstu, np. pogrubienia i list. Discord obsługuje jej część.',
    'Podwójne gwiazdki po obu stronach tekstu zwykle tworzą pogrubienie.'
  ),
  emoji: topic(
    'emoji|emotka',
    'Emoji to znak lub grafika wyrażająca emocję albo pojęcie. Discord ma też niestandardowe emoji serwerowe.',
    'Reakcja emoji może wystarczyć zamiast kolejnej krótkiej wiadomości.'
  ),
  meme: topic(
    'mem|meme',
    'Mem to pomysł, obraz lub żart powielany i modyfikowany przez ludzi w internecie.',
    'Humor działa najlepiej, gdy odbiorcy znają kontekst, a żart nie jest wymierzony w przypadkową osobę.'
  ),
  shonen: topic(
    'shonen|shounen',
    'Shōnen to kategoria mangi kierowana pierwotnie do młodszych chłopców, nie jeden gatunek fabularny.',
    'Przykładami są serie przygodowe i sportowe; nie każda manga shōnen skupia się na walkach.'
  ),
  seinen: topic(
    'seinen',
    'Seinen to kategoria mangi adresowana pierwotnie do dorosłych mężczyzn. Może obejmować bardzo różne gatunki.',
    'Nie oznacza automatycznie brutalnej historii ani treści dla dorosłych.'
  ),
  cosplay: topic(
    'cosplay',
    'Cosplay polega na odtwarzaniu wyglądu postaci przez kostium, dodatki i czasem sposób zachowania.',
    'Zacznij od elementów najbardziej charakterystycznych dla postaci i dopasuj budżet.'
  ),
  boardgame: topic(
    'gra planszowa|planszowka',
    'Gra planszowa to gra rozgrywana przy użyciu fizycznych lub wirtualnych elementów według określonych zasad.',
    'Na wspólne spotkanie wybierz grę pasującą do liczby graczy i dostępnego czasu.'
  ),
  puzzle: topic(
    'puzzle|lamiglowka',
    'Łamigłówka wymaga znalezienia rozwiązania przez obserwację, logikę lub dopasowanie elementów.',
    'Przy trudnej zagadce spróbuj wypisać znane warunki i eliminować sprzeczne możliwości.'
  ),
  chess: topic(
    'szachy|chess',
    'Szachy to dwuosobowa gra strategiczna na planszy 8 × 8, której celem jest mat króla przeciwnika.',
    'Na początku warto ćwiczyć rozwój figur, ochronę króla i podstawowe maty.'
  ),
  digitalart: topic(
    'pixel art|pixelart',
    'Pixel art tworzy obraz przez świadome układanie pikseli, zwykle przy niewielkiej rozdzielczości.',
    'Zacznij od małej palety kolorów i czytelnego konturu postaci.'
  ),
  soundtrack2: topic(
    'lo fi|lofi',
    'Lo-fi oznacza estetykę celowo zachowującą niedoskonałości brzmienia, a w muzyce internetowej często kojarzy się ze spokojnymi beatami.',
    'Może być tłem do pracy lub gry, zależnie od indywidualnych preferencji.'
  ),
  coffee: topic(
    'espresso',
    'Espresso to mała porcja kawy przygotowana przez przepuszczenie gorącej wody pod ciśnieniem przez zmieloną kawę.',
    'Jest podstawą m.in. cappuccino i latte.'
  ),
};
const lookup = new Map();
for (const [id, t] of Object.entries(topics)) for (const alias of t.aliases) lookup.set(norm(alias), id);
const forms = {
  definition: [
    'co to {n}',
    'co to jest {n}',
    'co znaczy {n}',
    'co oznacza {n}',
    'czym jest {n}',
    'wytlumacz {n}',
    'wyjasnij mi {n}',
    'jak dziala {n}',
    'o co chodzi z {n}',
    'powiedz czym jest {n}',
  ],
  example: [
    'daj przyklad {n}',
    'pokaz przyklad {n}',
    'jak uzyc {n}',
    'jak to wykorzystac {n}',
    'przyklad {n}',
    'jak wyglada {n} w praktyce',
    'jak korzystac z {n}',
  ],
};
const rules = Object.entries(forms)
  .flatMap(([facet, fs]) =>
    fs.map((f) => {
      const [a, b] = f.split('{n}');
      return { facet, pre: a.trim(), post: b.trim(), form: f };
    })
  )
  .sort((a, b) => b.pre.length + b.post.length - a.pre.length - a.post.length);
export function topicTurn(text, previous = {}) {
  const raw = String(text ?? '').trim();
  if (!raw || raw.length > 240 || /[\r\n<@#]|https?:\/\/|^>|^`/.test(raw)) return null;
  const s = norm(raw).replace(/^(?:(?:a|to|no|dobra|okej|ok) )+/, '');
  const answer = (id, facet) => ({
    intent: 'knowledge',
    knowledgeTopic: 'topic:' + id,
    next: null,
    reply: topics[id][facet],
  });
  for (const r of rules) {
    if (!s.startsWith(r.pre + ' ') || (r.post && !s.endsWith(' ' + r.post))) continue;
    const name = s.slice(r.pre.length + 1, r.post ? -(r.post.length + 1) : undefined);
    const id = lookup.get(name);
    if (id) return answer(id, r.facet);
  }
  const prior = previous.knowledgeTopic?.startsWith('topic:') ? previous.knowledgeTopic.slice(6) : null;
  if (prior && topics[prior]) {
    if (/^(?:daj przyklad|pokaz przyklad|jak to dziala w praktyce|jak to wykorzystac|jak tego uzyc)$/.test(s))
      return answer(prior, 'example');
    if (/^(?:co to znaczy|wytlumacz prosciej|przypomnij|co to jest)$/.test(s))
      return answer(prior, 'definition');
  }
  // Targeted follow-ups after the chatbot asks about genres/preferences.
  if (previous.lastIntent === 'anime' && /^(?:fantasy|komedia|akcja|romans|przygoda)$/.test(s)) {
    const names = {
      fantasy: 'Frieren: Beyond Journey’s End',
      komedia: 'KonoSuba',
      akcja: 'Fullmetal Alchemist: Brotherhood',
      romans: 'Kaguya-sama: Love Is War',
      przygoda: 'Hunter × Hunter',
    };
    return {
      intent: 'anime',
      reply:
        'Możesz sprawdzić ' + names[s] + '. To przykład tego klimatu; nie obiecuję, że trafi w każdy gust.',
      next: null,
    };
  }
  if (
    previous.lastIntent === 'games_other' &&
    /^(?:strategia|rts|budowanie|coop|kooperacja|eksploracja|fabula|solo)$/.test(s)
  ) {
    const names = {
      strategia: 'Civilization',
      rts: 'Age of Empires',
      budowanie: 'Minecraft',
      coop: 'Deep Rock Galactic',
      kooperacja: 'Deep Rock Galactic',
      eksploracja: 'Terraria',
      fabula: 'Disco Elysium',
      solo: 'Hades',
    };
    return {
      intent: 'games_other',
      reply: 'W takim razie możesz sprawdzić ' + names[s] + '. Co najbardziej lubisz w takich grach?',
      next: null,
    };
  }
  return null;
}
export function* topicQuestionCases() {
  for (const [id, t] of Object.entries(topics))
    for (const alias of t.aliases)
      for (const [facet, fs] of Object.entries(forms))
        for (const f of fs) yield { q: f.replace('{n}', alias), id, facet, response: t[facet] };
}
export const topicStats = {
  topics: Object.keys(topics).length,
  questions: new Set(Array.from(topicQuestionCases(), (x) => norm(x.q))).size,
};
