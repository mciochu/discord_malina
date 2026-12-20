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
    body: 'Wpisz sam UID dowolnego gracza. Malina pokaże publiczny profil i postacie. **To moje konto** przypisuje UID tylko wtedy, gdy klikniesz przycisk pod własnym wyszukiwaniem. Możesz oglądać cudze konta bez zapisywania ich. Zapisany UID pozwala używać FLEX bez ponownego wpisywania numeru.',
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
    body: 'Quiz dla wszystkich: kliknij i odpowiedz przyciskiem lub wpisz 1/2/3 przez pierwsze 15 minut. Później odpowiedz na kartę. Losowanie i wyszukiwanie postaci są publiczne; kalkulatory prywatne.',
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
    body: 'Opisz problem i opublikuj kartę. Region, poziom świata i liczba graczy są opcjonalne. Dołączasz jednym kliknięciem, bez rejestracji UID. Karta wygasa po 6 godzinach.',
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
    body: 'Wybierz postać z publicznej wizytówki i pokaż build. UID zapisujesz tylko raz. Możesz też zgłosić konto do oceny na streamie.',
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
    body: 'Podaj cel wyprawy. Pozostałe pola są opcjonalne; jeśli je zapiszesz, Malina je zapamięta. Kliknij Dołącz na karcie. Rekrutacja wygasa po 6 godzinach.',
    buttons: [
      ['coop', 'Utwórz drużynę'],
      ['coop-list', 'Lista zgłoszeń'],
    ],
  },
];
export const roomFor = (guild, channel) =>
  guild === communityGuild ? rooms.find((r) => r.id === channel) : undefined;
export const officialLinks = {
  redeem: 'https://genshin.hoyoverse.com/en/gift',
  news: 'https://genshin.hoyoverse.com/en/news/',
  hoyolab: 'https://www.hoyolab.com/',
};
