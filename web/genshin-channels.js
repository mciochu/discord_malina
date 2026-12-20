// Reviewed channel mapping for the first live community; no name guessing.
export const communityGuild = '1561121160844943531';
export const categoryId = '1583606824592998642';
export const rooms = [
  {
    key: 'uid',
    id: '1583615863322312776',
    title: 'Paszport podróżnika',
    topic: 'Zapisz swój UID: /genshin uid lub przycisk Rejestruj UID. /genshin profil pokazuje wizytówkę.',
    body: 'Zapisz swój UID raz i korzystaj z profilu oraz buildów bez ponownego wpisywania numeru. Zapis jest dobrowolny. /genshin usun usuwa dane z Maliny.',
    buttons: [
      ['uid', 'Rejestruj / zmień UID'],
      ['profil', 'Mój profil'],
    ],
  },
  {
    key: 'genshin',
    id: '1583633625629589584',
    title: 'Centrum Teyvatu',
    topic:
      'Quiz dnia — kliknij odpowiedź lub wpisz 1/2/3 podczas otwartej rundy. /genshin menu • postacie, losowanie drużyny i kalkulatory.',
    body: '**Wspólna zabawa:** kliknij Wspólny quiz, a Malina pokaże jedno publiczne pytanie dla wszystkich. Odpowiadaj przyciskiem lub wpisz 1/2/3 przez pierwsze 15 minut (później odpowiedz na kartę). Karta pokazuje uczestników, wynik osobisty pozostaje prywatny.\n\nLosowanie drużyny i wyszukiwanie postaci są publiczne na tym kanale. Kalkulatory pozostają prywatne.',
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
      'Potrzebujesz pomocy? /genshin pomoc opis:... lub przycisk Poproś o pomoc. /genshin anuluj wycofuje zgłoszenia.',
    body: 'Opisz problem, bossa lub domenę. Inni gracze mogą odpowiedzieć przyciskiem Dołącz. Rekrutacja wygasa po 6 godzinach; gospodarz może ją zamknąć.',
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
      'Pochwal się postacią: /genshin flex postac:... . Prywatny podgląd: /genshin build. Porównanie: /genshin porownaj.',
    body: 'Kliknij Pokaż mój build, wybierz postać z listy i opublikuj jej kartę. Zapisz UID w kanale UID i włącz szczegóły publicznej wizytówki w grze. Ocena na streamie: /genshin kolejka opis:...',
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
    topic: 'Kody zatwierdzone w Malinie: /genshin kody. Odbieranie nagród na oficjalnej stronie HoYoverse.',
    body: 'Sprawdź zatwierdzone kody lub przejdź do oficjalnej strony odbioru. Malina nie publikuje automatycznych kodów i nie zastępuje obecnych botów.',
    buttons: [
      ['kody', 'Kody w Malinie'],
      ['redeem', 'Odbierz kod'],
    ],
  },
  {
    key: 'nowosci',
    id: '1583616332476452944',
    title: 'Wieści z Teyvatu',
    topic: 'Oficjalne informacje: /genshin nowosci. Bez automatycznych postów Maliny.',
    body: 'Otwórz oficjalne wiadomości Genshin Impact i kalendarz społeczności HoYoLAB. Malina nie wysyła automatycznych aktualności ani przecieków.',
    buttons: [['nowosci', 'Źródła aktualności']],
  },
  {
    key: 'coop',
    id: '1583616678170722398',
    title: 'Wspólne granie',
    topic: 'Utwórz drużynę: /genshin coop opis:... lub przycisk Utwórz drużynę. Dołączaj do ogłoszeń.',
    body: 'Zbierz maksymalnie 4 osoby (wliczając gospodarza). Podaj cel, region i poziom świata w opisie. Kliknięcia aktualizują tę samą kartę. Rekrutacja wygasa po 6 godzinach.',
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
