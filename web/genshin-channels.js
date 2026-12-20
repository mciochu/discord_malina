// Reviewed channel mapping for the first live community; no name guessing.
export const communityGuild = '1561121160844943531';
export const categoryId = '1583606824592998642';
export const rooms = [
  {
    key: 'uid',
    id: '1583615863322312776',
    title: 'Wyszukiwarka UID',
    topic:
      'Wpisz sam UID dowolnego gracza, aby zobaczyć jego profil. Kliknij To moje konto tylko przy własnym UID. Nic nie zapisuje się automatycznie.',
    body: 'Wpisz numer UID lub „pokaż profil” i numer. **To moje konto** zapisze UID do późniejszego użycia we FLEX.',
    buttons: [
      ['profil', 'Mój profil'],
      ['passport', 'Moje ustawienia'],
    ],
  },
  {
    key: 'genshin',
    id: '1583633625629589584',
    title: 'Centrum Teyvatu',
    topic:
      'Quiz dnia — kliknij odpowiedź lub wpisz 1/2/3 podczas otwartej rundy. /genshin menu • postacie, losowanie drużyny i kalkulatory.',
    body: 'Napisz „Quiz”, „Wylosuj mi drużynę” lub zapytaj o żywicę. Prywatne obliczenia są pod przyciskami.',
    buttons: [
      ['quiz', 'Wspólny quiz'],
      ['druzyna', 'Losuj drużynę'],
      ['postac', 'Szukaj postaci'],
      ['resin', 'Żywica'],
      ['pity', 'Pity'],
      ['materialy', 'Materiały'],
      ['komendy', 'Wszystkie komendy'],
    ],
  },
  {
    key: 'pomoc',
    id: '1583616413761802322',
    title: 'Gildia poszukiwaczy przygód',
    topic:
      'Potrzebujesz pomocy? Kliknij Poproś o pomoc i wpisz cel. Dołączaj do ogłoszeń bez rejestrowania UID.',
    body: 'Napisz, z czym potrzebujesz pomocy. Potwierdź publikację karty przyciskiem. Region, poziom świata i liczba graczy są opcjonalne. Dołączasz jednym kliknięciem, bez rejestracji UID. Karta wygasa po 6 godzinach.',
    buttons: [
      ['pomoc', 'Poproś o pomoc'],
      ['pomoc-list', 'Lista zgłoszeń'],
    ],
  },
  {
    key: 'flex',
    id: '1583616513347289368',
    title: 'Galeria buildów',
    topic:
      'FLEX: wybierz postać z wizytówki i pokaż broń, artefakty, CV oraz statystyki. /genshin flex • /genshin porownaj.',
    body: 'Napisz „Pokaż moją Furinę” albo podaj UID i nazwę postaci. Możesz też porównać dwa buildy.',
    buttons: [
      ['flex', 'Pokaż mój build'],
      ['build', 'Prywatny podgląd'],
      ['kolejka', 'Zgłoś do oceny'],
    ],
  },
  {
    key: 'kody',
    id: '1583616137457827880',
    title: 'Kody i nagrody',
    topic:
      'Kody zatwierdzone przez administrację: /genshin kody. Daty ważności, odbiór nagród, ręczne zarządzanie bez automatycznych postów.',
    body: 'Sprawdź zapisane kody i przejdź prosto do odbioru nagrody. Termin jest widoczny, jeśli został podany. Malina nie publikuje kodów automatycznie.',
    buttons: [
      ['kody', 'Kody w Malinie'],
      ['redeem', 'Odbierz kod'],
    ],
  },
  {
    key: 'nowosci',
    id: '1583616332476452944',
    title: 'Wieści z Teyvatu',
    topic:
      'Kalendarz zatwierdzonych wydarzeń: /genshin wydarzenia. Oficjalne źródła: /genshin nowosci. Bez automatycznych postów.',
    body: 'Sprawdź zapisane wydarzenia i terminy albo przejdź do oficjalnych wiadomości. Bez automatycznych ogłoszeń.',
    buttons: [
      ['wydarzenia', 'Kalendarz'],
      ['nowosci', 'Źródła aktualności'],
    ],
  },
  {
    key: 'coop',
    id: '1583616678170722398',
    title: 'Wspólne granie',
    topic: 'Kliknij Utwórz drużynę, wpisz cel i graj. Dołączanie jednym kliknięciem, bez rejestracji UID.',
    body: 'Napisz „Szukam dwóch osób na bossy” i potwierdź rekrutację. Zgłoszenie jest otwarte przez 6 godzin.',
    buttons: [
      ['coop', 'Utwórz drużynę'],
      ['coop-list', 'Lista zgłoszeń'],
    ],
  },
];
// Keep the reviewed defaults immutable. A running gateway has exactly one guild.
let liveRooms = rooms;
export function applyChannels(channels) {
  liveRooms = rooms.map((room) => ({ ...room, id: channels[room.key] }));
}
export const roomByKey = (key) => liveRooms.find((r) => r.key === key);
export const roomFor = (guild, channel) =>
  guild === communityGuild && channel ? liveRooms.find((r) => r.id === channel) : undefined;
export const officialLinks = {
  redeem: 'https://genshin.hoyoverse.com/en/gift',
  news: 'https://genshin.hoyoverse.com/en/news/',
  hoyolab: 'https://www.hoyolab.com/',
};
