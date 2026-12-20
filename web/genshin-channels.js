// Reviewed channel mapping for the first live community; no name guessing.
export const communityGuild = '1561121160844943531';
export const categoryId = '1583606824592998642';
export const rooms = [
  {
    key: 'uid',
    id: '1583615863322312776',
    title: 'Paszport podróżnika',
    topic:
      'Wpisz sam UID (potwierdź przyciskiem) lub użyj formularza. Paszport: /genshin paszport. Dane zapisywane dobrowolnie.',
    body: '**Wpisz sam numer UID** lub kliknij Rejestruj. Potwierdź zapis, a Malina zapamięta konto. Paszport pozwala ustawić region i poziom świata potrzebne do co-opu, sprawdzić wynik quizu i usunąć dane. Samo powiązanie UID nie potwierdza własności konta.',
    buttons: [
      ['uid', 'Rejestruj / zmień UID'],
      ['profil', 'Mój profil'],
      ['passport', 'Mój paszport'],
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
      'Poproś o pomoc przez formularz. Region, poziom świata, 2–4 graczy. /genshin pomoc • lista zgłoszeń.',
    body: 'Wypełnij krótki formularz: problem, region, poziom świata i liczba graczy. Inni dołączają przyciskiem po sprawdzeniu zgodności zadeklarowanego regionu i poziomu świata. Rekrutacja trwa 6 godzin. Ustaw paszport, aby dołączyć.',
    buttons: [
      ['pomoc', 'Poproś o pomoc'],
      ['pomoc-list', 'Lista zgłoszeń'],
      ['passport', 'Mój paszport'],
    ],
  },
  {
    key: 'flex',
    id: '1583616513347289368',
    title: 'Galeria buildów',
    topic:
      'FLEX: wybierz postać z wizytówki i pokaż broń, artefakty, CV oraz statystyki. /genshin flex • /genshin porownaj.',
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
    topic:
      'Kody zatwierdzone przez administrację: /genshin kody. Daty ważności, odbiór nagród, ręczne zarządzanie bez automatycznych postów.',
    body: 'Sprawdź kody zapisane przez administrację wraz z terminem (jeśli znany) i odnośnikiem do odbioru. Administrator może dodawać i usuwać wpisy. Malina nie publikuje automatycznych kodów ani nie potwierdza ich ważności w grze.',
    buttons: [
      ['kody', 'Kody w Malinie'],
      ['redeem', 'Odbierz kod'],
      ['content-admin', 'Zarządzaj (admin)'],
    ],
  },
  {
    key: 'nowosci',
    id: '1583616332476452944',
    title: 'Wieści z Teyvatu',
    topic:
      'Kalendarz zatwierdzonych wydarzeń: /genshin wydarzenia. Oficjalne źródła: /genshin nowosci. Bez automatycznych postów.',
    body: 'Sprawdź kalendarz zatwierdzonych wydarzeń: daty rozpoczęcia, zakończenia i odnośniki do źródła. Administrator może zarządzać wpisami. Malina nie publikuje automatycznych aktualności ani przecieków.',
    buttons: [
      ['wydarzenia', 'Kalendarz'],
      ['nowosci', 'Źródła aktualności'],
      ['content-admin', 'Zarządzaj (admin)'],
    ],
  },
  {
    key: 'coop',
    id: '1583616678170722398',
    title: 'Wspólne granie',
    topic:
      'Utwórz drużynę 2–4 osób przez formularz lub /genshin coop. Ustaw region i poziom świata w paszporcie, aby dołączyć.',
    body: 'Zbierz 2–4 osoby (z gospodarzem). Formularz zapisuje cel, region, poziom świata i limit osób. Kliknięcia aktualizują tę samą kartę, a zgodność regionu i poziomu jest sprawdzana według paszportów. Rekrutacja wygasa po 6 godzinach.',
    buttons: [
      ['coop', 'Utwórz drużynę'],
      ['coop-list', 'Lista zgłoszeń'],
      ['passport', 'Mój paszport'],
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
