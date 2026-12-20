// Explanations of the deployed feature set. Never executes a mutating action.
// Topic + question aspect determine a complete answer; variants aren't arbitrary fragments.
import { fold } from './natural.js';
import { faq as preciseFaq, faqStats, matchFaq } from './brain-faq.js';
const lines = (s) =>
  s
    .split('|')
    .map((x) => x.trim())
    .filter(Boolean);
const topic = (label, channel, aliases, how, example, problem, detail) => ({
  label,
  channel,
  aliases: lines(aliases),
  how: lines(how),
  example: lines(example),
  problem: lines(problem),
  detail: lines(detail),
});
export const helpTopics = {
  overview: topic(
    'Malina',
    'genshin',
    'bot|malina|funkcje|komendy|pomoc bota',
    'Nie trzeba znać komend. Na UID wpisz numer gracza, na FLEX nazwę postaci, a na Genshinie możesz napisać „quiz”. Co chcesz wypróbować?|Jestem botem od Genshina i wspólnej zabawy. Wyszukuję profile, pokazuję buildy, liczę zasoby i pomagam zebrać drużynę. O którą rzecz pytasz?|Najprościej korzystać ze mnie przez zwykły tekst na odpowiednim kanale. Podaj UID, poproś o quiz albo opisz cel wyprawy. W czym mam pomóc?|Możesz ze mną pogadać lub użyć narzędzi gry. Nie musisz zakładać konta w Malinie. Co cię interesuje?',
    'Na UID: wpisujesz dziewięciocyfrowy lub dziesięciocyfrowy numer gracza. Na Genshinie: „Quiz”. Na FLEX: „Pokaż moją Furinę”.|Spróbuj „Ile czasu do 200 żywicy, mam 120?” na Genshinie. Tak wyglądają zwykłe zapytania bez komendy.|Jeśli szukasz drużyny, na wspólnym graniu napisz „Szukam dwóch osób na bossy”.|Najpierw wybierz jedną rzecz, np. quiz. Można go zacząć zwykłym „quiz” na Genshinie.',
    'Jeśli coś nie działa, sprawdź, czy piszesz na odpowiednim kanale. Opisz konkretnie funkcję, której próbujesz użyć.|Nie rozpoznaję dowolnych wypowiedzi. Spróbuj prostego pytania albo przycisku w instrukcji kanału.|Nie musisz przeklikiwać menu. Powiedz, co chcesz zrobić, a wskażę najkrótszą drogę.|Komendy nadal są alternatywą, np. /genshin komendy. Jeśli naturalne pytanie nie zadziała, spróbuj przycisku.',
    'Wyszukuję publiczne dane gry, organizuję aktywności i wyjaśniam obsługę. Nie steruję samą grą.|Moje funkcje zależą od ustawień serwera. Nie zastępuję na razie automatycznych ogłoszeń innych botów.|Nie musisz zapisywać UID, żeby zagrać w quiz lub dołączyć do drużyny.|Działam jako bot, nie człowiek. Rozmowa odbywa się lokalnie, a dane gry pochodzą z dostępnych źródeł.'
  ),
  uid: topic(
    'UID',
    'uid',
    'uid|numer uid|kod uid|profil|wizytowka|konto|id gracza',
    'Tutaj wystarczy wpisać UID dowolnego gracza. Pokażę jego profil. Jeśli jest twój, kliknij **To moje konto**. To wszystko.|Na kanale UID wpisz numer z gry. Zobaczysz nick, AR i postacie, które gracz udostępnia. Możesz oglądać cudze konta bez zapisywania.|UID to numer gracza w Genshinie. Wklej go tutaj, a wyświetlę wizytówkę. Zapis własnego konta jest opcjonalny.|Wpisz sam UID, a pokażę profil. Jeżeli jest twój, kliknij To moje konto. Nie trzeba komendy.',
    'Skopiuj swój UID z gry i wklej go jako zwykłą wiadomość, np. „UID” i numer. Pojawi się karta.|Możesz napisać „Pokaż profil” i UID. Przycisk **To moje konto** służy wyłącznie do przypisania numeru.|Weź numer z dolnego rogu ekranu gry, wklej na UID, poczekaj na kartę.|Jeżeli chcesz tylko obejrzeć czyjeś konto, wklej jego numer i nie klikaj przypisania.',
    'Jeśli profil się nie pojawia, sprawdź numer i spróbuj za chwilę. Źródło może być chwilowo niedostępne.|Puste postacie na karcie? Gracz może nie udostępniać szczegółów wizytówki w grze.|Wpisz poprawny UID (9 lub 10 cyfr), bez dodatkowej rozmowy w tej samej wiadomości.|Jeśli nie widzisz swoich buildów, włącz udostępnianie szczegółów postaci w grze. Publiczne dane mogą pojawić się z opóźnieniem.',
    'Możesz wyszukiwać dowolne publiczne UID. Dopiero kliknięcie **To moje konto** zapisuje numer dla ciebie.|Nie potrzebuję hasła ani kodu logowania HoYoverse. UID to identyfikator gracza, nie dane dostępowe.|Wyświetlam tylko dane dostępne w publicznej wizytówce Enka.Network, nie pełne konto.|UID zapisany w Malinie pomaga korzystać z FLEX; jego przypisanie nie potwierdza własności konta.'
  ),
  link: topic(
    'Przypisanie UID',
    'uid',
    'to moje konto|przypisanie|przypisac konto|zapisac uid|zapisac konto|polaczyc konto|zapis uid',
    'Wyszukaj własny UID i pod wynikiem kliknij **To moje konto**. Od tej pory mogę użyć go na FLEX.|Wklej swój numer, sprawdź nick na karcie i kliknij zielony przycisk. Nie trzeba robić nic więcej.|Samo wpisanie numeru nie przypisuje konta. Jeśli profil jest twój, potwierdź przyciskiem.|Zapisuję UID dopiero po świadomym przypisaniu. Dzięki temu nie musisz go podawać przy każdym buildzie.',
    'Wpisz swój numer na UID → sprawdź wizytówkę → kliknij To moje konto.|Po przypisaniu możesz na FLEX napisać „Pokaż moją Furinę”, jeżeli masz ją udostępnioną.|Jeżeli chcesz najpierw obejrzeć profil kolegi, wpisz jego numer i pomiń przycisk.|Kliknij To moje konto pod własnym wyszukiwaniem, a potem użyj Mój profil.',
    'Przycisk przypisania jest przeznaczony dla autora wyszukiwania. Jeśli wygasł, wpisz UID ponownie.|Jeżeli nie widzisz przycisku, możesz mieć już przypisany ten numer.|Jeśli zapisałeś zły UID, wyszukaj właściwy i potwierdź go na nowo.|Jeżeli źródło profilu nie odpowiada, poczekaj i powtórz wyszukiwanie. Zapis nie musi się wtedy zmieniać.',
    'Zapis jest dobrowolny. Nie potrzebujesz go do quizów ani wspólnego grania.|Przypisanie nie jest logowaniem do Genshina i nie daje mi dostępu do twojego konta.|To tylko powiązanie numeru z kontem Discord w Malinie.|Nie zapisuję cudzego UID automatycznie, kiedy go wyszukujesz.'
  ),
  other_uid: topic(
    'Cudzy UID',
    'uid',
    'cudzy uid|czyjs uid|uid kolegi|czyjes konto|cudze konto|obce uid|dowolny uid|uid kogos|uid innego gracza',
    'Jasne, możesz sprawdzić UID kolegi. Wklej numer, a pokażę publiczną wizytówkę. Nie klikaj To moje konto.|Możesz oglądać profile innych graczy bez zmieniania swojego zapisu.|Wyszukanie cudzego UID jest tylko odczytem dostępnej publicznej wizytówki.|Nie musisz mieć zapisanego własnego UID, żeby sprawdzić innego gracza.',
    'Wklej numer kolegi na UID. Jeśli chcesz zobaczyć build, na FLEX podaj jego UID i nazwę postaci.|Jeżeli masz już przypisane konto, wpisz dowolny inny UID — twój zapis pozostanie.|Możesz po kolei obejrzeć dwa publiczne profile, nie zapisując żadnego.|Po wyświetleniu karty możesz przejść do pełnego profilu Enka.',
    'Jeśli cudzy profil jest pusty, jego właściciel może nie udostępniać postaci.|Nie mogę podejrzeć ukrytych danych innego gracza.|Sprawdź numer, jeśli karta się nie wyświetla. Źródło też może mieć przerwę.|Nie przypisuj do siebie numeru innego gracza tylko po to, żeby go obejrzeć.',
    'Wyszukiwanie i zapisywanie to dwie różne czynności.|Nie podmieniam zapisanego UID od samego wyszukania innego konta.|Cudzy profil pokazuję w zakresie publicznie dostępnych danych.|Nie weryfikuję własności wyszukiwanego UID.'
  ),
  change: topic(
    'Zmiana UID',
    'uid',
    'zmienic uid|zmiana uid|inny uid|zly uid|podmienic uid|zmienic konto',
    'Wyszukaj poprawny UID i kliknij **To moje konto** pod nową kartą.|Aby zmienić przypisanie, nie musisz kasować całego profilu. Zapisz nowy numer przyciskiem.|Wklej nowy UID na kanale i potwierdź przypisanie, jeśli to twoje konto.|Masz nowe konto w grze? Wyszukaj je i świadomie zapisz zamiast starego.',
    'Skopiuj właściwy UID, wklej na UID, sprawdź nick i kliknij To moje konto.|Przy błędnym przypisaniu wystarczy wyszukać właściwą wizytówkę i ją zapisać.|Po zmianie wybierz Mój profil, żeby sprawdzić aktualny zapis.|Możesz też użyć /genshin uid, gdy wolisz komendę.',
    'Jeżeli karta nie odpowiada, spróbuj ponownie później. Nie nadpisuj zapisu przypadkowym numerem.|Jeśli nie możesz kliknąć, upewnij się, że to wynik twojego wyszukiwania.|Gdy ponowne wyszukanie pokazuje inny profil niż oczekujesz, sprawdź cyfry UID.|Jeśli chcesz całkowicie usunąć dane, skorzystaj z Moje ustawienia lub /genshin usun.',
    'Zmiana dotyczy tylko zapisu w bocie, nie konta HoYoverse.|Samo wyszukanie nowego UID nie zmienia wcześniejszego powiązania.|FLEX korzysta z nowego UID po jego zapisaniu.|Poprzednie publiczne wiadomości nie zmieniają się automatycznie.'
  ),
  erase: topic(
    'Usuwanie danych',
    'uid',
    'usunac uid|usun uid|usunac dane|usun dane|odpiac uid|odlaczyc konto|skasowac uid|usunac konto z bota',
    'Użyj /genshin usun albo opcji usunięcia danych w Moich ustawieniach. To usuwa zapisane dane modułu Genshin, nie konto w grze.|Jeżeli chcesz usunąć powiązanie, otwórz Moje ustawienia na UID i potwierdź usunięcie.|Możesz wykonać /genshin usun samodzielnie. Pamiętaj, że usuwa też zapisane wyniki quizu.|Nie usuwam danych na podstawie rozmowy. Do świadomego usunięcia służy odpowiednia funkcja.',
    'Na UID kliknij Moje ustawienia → Usuń moje dane. Przeczytaj potwierdzenie.|Komenda /genshin usun jest alternatywą dla przycisku. Nie potrzebujesz hasła.|Jeśli chcesz jedynie zmienić numer, wyszukaj właściwy UID i kliknij To moje konto.|Po usunięciu nadal możesz korzystać z publicznych wyszukiwań.',
    'Nie chcesz stracić punktów quizu? Zamiast pełnego usuwania danych zmień UID, jeśli o to chodzi.|Jeśli przycisku nie ma, skorzystaj z /genshin usun.|Wcześniejsze karty i wiadomości mogą pozostać na Discordzie. To nie jest usuwanie całej historii.|Jeżeli pytasz o usunięcie konta HoYoverse, to inna czynność, której Malina nie wykonuje.',
    'Usuwanie danych jest czynnością użytkownika, nie wynikiem samej rozmowy.|Nie kasuję kont w Genshinie.|Dane publiczne innych graczy nie należą do twojego zapisu.|Po usunięciu powiązania nie będę korzystała z tego UID jako twojego konta.'
  ),
  flex: topic(
    'Buildy i FLEX',
    'flex',
    'flex|build|buildy|karta postaci|moja postac|postacie|wyposazenie',
    'Na FLEX napisz „Pokaż moją Furinę” albo wybierz Pokaż mój build. Jeśli masz zapisany UID, nie trzeba wpisywać go ponownie.|Chcesz pochwalić się buildem? Podaj UID i nazwę postaci na FLEX albo wybierz własną z listy.|FLEX pokazuje broń, artefakty i statystyki postaci z publicznej wizytówki.|Wybierz postać do pokazania. Do obejrzenia cudzego buildu wystarczy jego UID i nazwa.',
    'Na FLEX napisz „Pokaż moją Furinę” po zapisaniu UID.|Możesz wpisać UID i nazwę postaci w jednej wiadomości, np. numer oraz Amber.|Kliknij Pokaż mój build i wybierz postać z listy. Karta będzie publiczna.|Jeżeli chcesz tylko podglądu, użyj /genshin build lub przycisku Prywatny podgląd.',
    'Jeśli lista postaci jest pusta, włącz publiczne szczegóły wizytówki w grze.|Brak buildu może oznaczać, że postać nie została udostępniona w wizytówce.|Sprawdź pisownię nazwy postaci i UID. Enka może też aktualizować dane z opóźnieniem.|Jeśli nie masz zapisanego UID, podaj numer w wiadomości wraz z nazwą postaci.',
    'Karta pokazuje dostępne statystyki, nie gwarantuje oceny jakości buildu ani DPS.|Dane pochodzą z publicznej wizytówki Enka.Network.|Nie mam dostępu do całego ekwipunku konta, tylko udostępnionych postaci.|CV to jedna ze statystyk artefaktów; dobry build zależy także od mechaniki postaci.'
  ),
  compare: topic(
    'Porównywanie buildów',
    'flex',
    'porownac|porownanie|porownaj buildy|porownanie postaci|dwa buildy',
    'Na FLEX napisz „Porównaj moje buildy” i wybierz postacie z wizytówki.|Porównanie pokazuje różnice w dostępnych statystykach. Nie oblicza pełnego DPS drużyny.|Jeśli chcesz porównać tę samą postać na dwóch kontach, użyj /genshin porownaj z UID obu graczy.|Do porównania potrzebne są publiczne dane obu buildów.',
    'Napisz „Porównaj moje buildy” na FLEX, potem wybierz dwie postacie.|Możesz wybrać z listy dwie postacie z udostępnionej wizytówki.|W komendzie /genshin porownaj podaj nazwę postaci i dwa UID, korzystając z podpowiedzi Discorda.|Otwórz dwa buildy, jeśli chcesz samodzielnie porównać wyposażenie.',
    'Jeśli jedna postać nie jest dostępna, sprawdź publiczne udostępnianie szczegółów w grze.|Bez danych obu buildów porównanie nie będzie kompletne.|Nie porównuj różnych postaci tylko według ATK lub CV; mają inne mechaniki.|Jeśli selektor jest pusty, upewnij się, że UID wskazuje konto z udostępnionymi postaciami.',
    'Porównanie statystyk nie jest rankingiem jakości graczy.|CV uwzględnia CR i CD, ale nie opisuje całego buildu.|Statystyki trzeba interpretować z uwzględnieniem żywiołu, roli i skalowania postaci.|Możesz porównać wyposażenie, nie musisz publikować oceny drugiego gracza.'
  ),
  quiz: topic(
    'Quiz dnia',
    'genshin',
    'quiz|quiz dnia|pytania|odpowiedzi quizu|punkty quizu',
    'Na Genshinie napisz „quiz”. Otworzę wspólne pytanie, a ty kliknij odpowiedź lub wpisz jej numer.|Quiz ma jedną punktowaną próbę dziennie. Możesz odpowiedzieć przyciskiem, nie trzeba komendy.|Wszyscy widzą to samo pytanie i listę uczestników. Osobisty wynik sprawdzisz przyciskiem Mój wynik.|Kliknij Wspólny quiz w instrukcji kanału albo napisz zwykłe „quiz”.',
    'Jeżeli trwa quiz, wybierz 1, 2 lub 3 na karcie. Przez pierwsze 15 minut możesz też napisać numer na czacie.|Napisz „quiz”, a potem kliknij przycisk pod pytaniem. Nie trzeba wpisywać /genshin odpowiedz.|Jeśli pytanie już jest, otworzę link do tej samej karty zamiast nowej rundy.|Kliknij Ranking pod pytaniem, żeby zobaczyć punkty.',
    'Jeżeli nie działa sam numer, odpowiedz bezpośrednio na kartę quizu lub użyj przycisku.|Jeśli dziś już odpowiadałeś, kolejna próba nie doda punktu.|Gdy karta jest z poprzedniego dnia, otwórz aktualny quiz.|Jeżeli nie widzisz pytania, napisz „quiz” na Genshinie.',
    'Punkt otrzymujesz za poprawną odpowiedź. Jedna punktowana próba dziennie.|Wyniki są prywatne, uczestnicy widoczni na wspólnej karcie.|Nie wymagam przypisania UID do quizu.|Runda jest inicjowana na żądanie, nie automatycznym ogłoszeniem.'
  ),
  ranking: topic(
    'Ranking quizu',
    'genshin',
    'ranking|ranking quizu|punkty|wynik quizu|moj wynik',
    'Kliknij Ranking pod quizem lub napisz „Ranking quizu” na Genshinie.|Ranking pokazuje zgromadzone punkty. Swój wynik możesz sprawdzić przyciskiem Mój wynik.|Za poprawną odpowiedź w quizie dnia zdobywasz punkt. Ranking sumuje wyniki.|Nie musisz zapisywać UID, żeby pojawić się w rankingu quizu.',
    'Napisz „Ranking quizu” na Genshinie.|Pod aktywną kartą wybierz Ranking.|Jeśli chcesz sprawdzić tylko swój wynik, kliknij Mój wynik.|Najpierw zagraj w quiz dnia, potem zobacz ranking.',
    'Jeśli brak punktów, sprawdź, czy twoja odpowiedź została zapisana i była poprawna.|Kolejna odpowiedź w tej samej rundzie nie naliczy drugiego punktu.|Pusty ranking oznacza, że nie ma jeszcze zapisanych wyników.|Usunięcie danych Genshina usuwa także zapisane wyniki quizu.',
    'Ranking nie jest oceną umiejętności w walce ani jakości konta.|Wyniki quizu są osobnym zapisem w Malinie.|Punkty nie są walutą w Genshinie.|Nie zmieniam wyników na podstawie prośby na czacie.'
  ),
  team: topic(
    'Losowanie drużyny',
    'genshin',
    'losowanie druzyny|losowy sklad|wylosowac druzyne|losowanie skladu|random team',
    'Napisz „Wylosuj mi drużynę” na Genshinie. Wybiorę cztery postacie z katalogu.|Losowanie to zabawa, nie automatyczny dobór najlepszego buildu.|Na Genshinie możesz też kliknąć Losuj drużynę. Dostaniesz skład do wypróbowania.|Losowy skład nie wymaga zapisania UID.',
    'Napisz „Wylosuj mi drużynę”.|Możesz poprosić o losowanie jako aktywność po rozmowie o nudzie.|Na karcie wyniku użyj dostępnych przycisków, jeśli chcesz kolejną zabawę.|Jeśli wolisz konkretną grupę osób, użyj kanału wspólnego grania zamiast losowania postaci.',
    'Jeśli wynik zawiera postać, której nie masz, potraktuj go jako inspirację. Losowanie nie zna całej kolekcji konta.|Gdy katalog postaci nie odpowiada, spróbuj później.|Nie każda wylosowana drużyna będzie miała dobrą synergię.|Jeżeli chodzi ci o graczy do co-opu, napisz na wspólnym graniu, nie o losowym składzie.',
    'Losuję z katalogu postaci, nie z potwierdzonej listy wszystkich posiadanych bohaterów.|Nie oceniam automatycznie skuteczności losowego zespołu.|Nie zmieniam twojego składu w grze.|To aktywność społecznościowa, a nie generator optymalnego buildu.'
  ),
  challenge: topic(
    'Wyzwanie dnia',
    'genshin',
    'wyzwanie|wyzwania|wyzwanie dnia|challenge',
    'Na Genshinie napisz „Wylosuj wyzwanie”. Pokażę wspólne wyzwanie dnia.|Możesz dołączyć przyciskiem na karcie i podjąć wyzwanie w grze.|Wyzwanie jest propozycją zabawy, nie obowiązkowym zadaniem.|Jedna wspólna karta pokazuje chętnych, nie trzeba tworzyć osobnej dla każdego.',
    'Napisz „Wylosuj wyzwanie”.|Po wyświetleniu karty wybierz Gram / rezygnuję.|Możesz wybrać wyzwanie zamiast quizu, gdy proponuję zabawę.|Jeżeli wyzwanie już istnieje, skorzystaj z odnośnika do jego karty.',
    'Jeżeli nie widzisz karty, poproś o wyzwanie na Genshinie.|Jeśli nie chcesz uczestniczyć, po prostu pomiń kartę lub użyj przycisku rezygnacji.|Wyzwanie może wymagać dostosowania do tego, co odblokowałeś w grze.|Nie musisz kończyć wyzwania ani raportować wyniku.',
    'Malina nie sprawdza wykonania wyzwania w grze.|Zgłoszenie udziału to deklaracja chęci.|Nie przyznaję realnych nagród za samo kliknięcie.|Wyzwania nie zastępują oficjalnych eventów Genshina.'
  ),
  resin: topic(
    'Żywica',
    'genshin',
    'zywica|resin|kalkulator zywicy|regeneracja zywicy',
    'Podaj obecną i docelową żywicę, a policzę czas regeneracji.|Na Genshinie możesz zapytać zwykłym zdaniem, ile potrwa odnowienie żywicy.|Jeżeli wolisz formularz, kliknij Żywica w instrukcji kanału.|Kalkulator używa podanej przez ciebie liczby, nie odczytuje aktualnej żywicy z konta.',
    'Napisz „Ile czasu do 200 żywicy, mam 120?”.|Użyj /genshin resin aktualna:120, jeśli wolisz komendę.|Kliknij Żywica i wpisz obecną wartość.|Podaj obie wartości, jeśli chcesz cel inny niż pełny pasek.',
    'Jeżeli podasz samą liczbę bez kontekstu, mogę jej nie rozpoznać. Dodaj słowo żywica.|Sprawdź, czy wartości są poprawne i cel nie jest mniejszy od aktualnej liczby.|Nie mam automatycznego odczytu licznika w grze.|Jeżeli kalkulator nie zadziała, użyj przycisku lub komendy.',
    'To obliczenie czasu, nie ustawienie alarmu w grze.|Nie wydaję primogemów ani nie uzupełniam żywicy.|Wynik zależy od podanych liczb.|Naturalne zapytanie może być publiczne, formularz i komenda mają prywatny podgląd.'
  ),
  pity: topic(
    'Pity i losowania',
    'genshin',
    'pity|licznik pity|kalkulator pity|gwarancja|losowania',
    'Na Genshinie napisz „Mam 45 pity”. Obliczenie dotyczy progu 5★ na banerze wydarzenia postaci.|Podaj liczbę losowań od ostatniej 5★. Mogę policzyć, ile brakuje do maksymalnego progu.|Kliknij Pity, aby wpisać licznik, próg i informację o gwarancji.|Nie odczytuję historii losowań automatycznie. Potrzebuję liczby od ciebie.',
    'Napisz „Mam 45 pity”. Przy progu 90 pozostaje maksymalnie 45 losowań do 5★.|W /genshin pity podaj losowania i odpowiedni próg.|Jeśli pytam po przegranym 50/50, możesz odpowiedzieć samą liczbą, np. 45.|Dla innego rodzaju baneru użyj formularza i wpisz właściwy próg.',
    'Jeśli nie znasz pity, sprawdź historię życzeń w grze.|Nie traktuj 90 jako progu dla każdego rodzaju baneru.|Nie mogę przewidzieć wyniku konkretnego losowania.|Jeśli kalkulator nie wie, czy masz gwarancję, wpisz tę informację świadomie.',
    'Próg 5★ nie oznacza automatycznie gwarancji konkretnej postaci.|Nie obiecuję wygranej 50/50 ani wcześniejszej 5★.|Kalkulator nie wykonuje losowań i nie wydaje pieniędzy.|Wynik opiera się na podanych parametrach, a nie na dostępie do konta.'
  ),
  materials: topic(
    'Materiały i Mora',
    'genshin',
    'materialy|mora|kalkulator materialow|braki materialow',
    'Podaj nazwę zasobu, ile masz i ile potrzebujesz. Odejmę posiadaną ilość od celu.|Na Genshinie możesz zapytać o brakującą Morę zwykłym zdaniem.|Kliknij Materiały, aby wpisać wartości w prostym formularzu.|Kalkulator braków nie odczytuje ekwipunku z gry.',
    'Napisz „Ile brakuje mi Mory, mam 10000, potrzebuję 50000?”.|Przy 20 posiadanych i 50 potrzebnych materiałach brakuje 30.|Użyj przycisku Materiały, wpisz nazwę i dwie ilości.|Jeśli wolisz komendę, użyj /genshin materialy.',
    'Jeżeli brakuje jednej z liczb, uzupełnij ją w formularzu.|Nie zgaduję, ile materiałów masz na koncie.|Nie podawaj liczby ujemnej; kalkulator służy do obliczania braków.|Jeżeli pytasz o dokładne wymagania konkretnej postaci, potrzebne są dane o jej poziomie i celu.',
    'Kalkulator pokazuje różnicę między celem a posiadanym zapasem.|Nie planuje automatycznie całej farmy za gracza.|To narzędzie do liczenia, nie sprawdzanie magazynu konta.|Można policzyć dowolny zasób, jeśli podasz ilości.'
  ),
  character: topic(
    'Informacje o postaciach',
    'genshin',
    'wyszukiwarka postaci|znalezc postac|informacje o postaci|zywiol postaci|jaka bron',
    'Zapytaj np. „Jaki żywioł ma Furina?”. Użyję katalogu postaci.|Na Genshinie możesz wyszukać postać przyciskiem Szukaj postaci albo /genshin postac.|Dane katalogowe pomagają sprawdzić nazwę, żywioł i broń.|Jeśli chcesz konkretny build gracza, użyj FLEX zamiast samego katalogu.',
    'Napisz „Jaki żywioł ma Amber?”.|Kliknij Szukaj postaci i podaj nazwę, żywioł lub broń.|Możesz też użyć /genshin postac z nazwą bohatera.|Wyszukaj postać, zanim wybierzesz ją do porównania buildów.',
    'Gdy nazwa nie pasuje, spróbuj nazwy angielskiej lub pełnego imienia.|Nowa postać może wymagać odświeżenia katalogu. Nie będę zgadywać nazwy po nieznanym ID.|Jeżeli źródło nie odpowiada, spróbuj później.|Dane katalogowe nie są pełnym opisem wszystkich umiejętności postaci.',
    'Katalog jest aktualizowany z Enka, bez ręcznego dopisywania każdej nazwy.|Nie jestem pełną encyklopedią Genshina.|Informacja o postaci nie potwierdza, że ją posiadasz.|Do statystyk konkretnego gracza potrzeba jego publicznej wizytówki.'
  ),
  help: topic(
    'Prośby o pomoc',
    'pomoc',
    'kanal pomocy|poprosic o pomoc|zgloszenie pomocy|pomoc z bossem|pomoc z domena',
    'Na kanale pomocy opisz problem. Zaproponuję kartę, którą opublikujesz jednym kliknięciem.|Nie musisz mieć przypisanego UID. Napisz, z czym potrzebujesz pomocy.|Inni gracze mogą kliknąć Dołącz pod twoją prośbą.|Możesz użyć przycisku Poproś o pomoc i wpisać cel.',
    'Napisz „Potrzebuję pomocy z bossem”, a następnie potwierdź zgłoszenie.|Podaj nazwę domeny albo przeciwnika, z którym masz problem.|Kliknij Poproś o pomoc i wpisz krótki opis.|Jeżeli ktoś już prosi o to samo, możesz dołączyć do jego karty.',
    'Jeśli nie pojawia się propozycja, napisz prostą prośbę lub kliknij przycisk.|Gdy masz już aktywne zgłoszenie, najpierw zamknij je albo skorzystaj z istniejącego.|Rekrutacja wygasa po sześciu godzinach.|Region i poziom świata są opcjonalne, ale warto je ustalić z ekipą.',
    'Malina nie wysyła automatycznie graczy do twojego świata.|Potwierdzenie tworzy publiczną kartę; sama rozmowa nie oznacza publikacji zgłoszenia.|Gospodarz może zakończyć własną rekrutację.|Nie trzeba podawać hasła ani zapisywać UID.'
  ),
  coop: topic(
    'Wspólne granie',
    'coop',
    'coop|co op|wspolne granie|rekrutacja|dolaczyc do druzyny|szukanie graczy',
    'Napisz na wspólnym graniu, czego szukasz, i potwierdź kartę rekrutacji.|Kliknij Dołącz pod aktywną kartą, jeśli chcesz grać z ekipą.|Wystarczy cel wyprawy. Region i poziom świata są dodatkowe.|Możesz utworzyć drużynę przyciskiem albo zwykłym tekstem.',
    'Napisz „Szukam dwóch osób na bossy”.|Kliknij Utwórz drużynę i wpisz „Farmienie artefaktów”.|Aby dołączyć, wybierz Dołącz na karcie innego gracza.|Gdy kończycie wyprawę, gospodarz klika Zamknij.',
    'Jeśli grupa jest pełna lub wygasła, znajdź inną aktywną kartę.|Jeżeli rekrutacja uwzględnia region lub poziom świata, ustalcie zgodność przed rozpoczęciem.|Jeśli masz już własną kartę, nie trzeba publikować duplikatu.|Nie widzisz rekrutacji? Kliknij Lista zgłoszeń.',
    'Grupa może mieć od dwóch do czterech osób razem z gospodarzem.|Karta wygasa po sześciu godzinach i jest aktualizowana po kliknięciach.|UID nie jest wymagany do wspólnego grania.|Malina organizuje listę graczy, a wejście do świata odbywa się w Genshinie.'
  ),
  codes: topic(
    'Kody i nagrody',
    'kody',
    'kody|kod promocyjny|redeem|odebrac kod|nagrody z kodow',
    'Na kanale kodów napisz „Pokaż kody”. Pokażę dostępne wpisy ze źródłami.|Kody możesz odebrać przez odnośnik do oficjalnej strony HoYoverse.|Jeśli lista jest pusta, nie mam zatwierdzonych aktywnych wpisów.|Malina pokazuje kody na żądanie, nie dubluje automatycznych publikacji innych botów.',
    'Napisz „Są jakieś nowe kody?” na kanale Kody.|Kliknij Kody w Malinie, a potem link odbioru przy wybranym kodzie.|Otwórz Odbierz kod, zaloguj się na oficjalnej stronie i wybierz właściwy serwer.|Możesz użyć /genshin kody, jeśli wolisz komendę.',
    'Nieudane odebranie kodu może oznaczać wygaśnięcie, wcześniejsze użycie lub ograniczenie konta.|Termin nieznany nie oznacza gwarantowanej ważności.|Jeśli kod nie jest na liście, sprawdź oficjalne źródło. Nie będę go wymyślać.|Jeżeli strona odbioru nie działa, spróbuj ponownie później.',
    'Wpis kodu nie oznacza, że zweryfikowałam go na twoim koncie.|Malina nie odbiera nagród za graczy.|Nie podawaj mi hasła, logowanie odbywa się na oficjalnej stronie.|Automatyczne publikacje kodów pozostają wyłączone.'
  ),
  news: topic(
    'Nowości i wydarzenia',
    'nowosci',
    'nowosci|aktualnosci|wydarzenia|eventy|event|banery|kalendarz',
    'Na Nowościach zapytaj o eventy lub banery. Pokażę dostępne informacje i źródła.|Możesz sprawdzić kalendarz i oficjalne wiadomości przyciskami w kanale.|Nie publikuję automatycznych newsów, ale odpowiadam na konkretne zapytanie.|Daty i ogłoszenia opieram na dostępnych oficjalnych źródłach i zapisanych wydarzeniach.',
    'Napisz „Co jest teraz za event?” na Nowościach.|Zapytaj „Jakie są banery?”, żeby zobaczyć informacje o życzeniach.|Napisz „Kiedy kończy się wydarzenie?”, aby sprawdzić terminy, jeśli są dostępne.|Kliknij Kalendarz lub Źródła aktualności.',
    'Jeżeli brak terminu, przejdź do oficjalnego komunikatu. Nie wyliczam dat z plotek.|Jeśli źródło chwilowo nie odpowiada, lista może być niepełna.|Nie traktuj braku wpisu jako dowodu, że wydarzenie nie istnieje.|Przy niejasnej dacie sprawdź strefę czasową i region w ogłoszeniu.',
    'Oficjalne informacje odróżniam od niepotwierdzonych plotek.|Nie generuję przecieków o przyszłych wersjach.|Kalendarz to informacja, nie zapis do wydarzenia w grze.|Automatyczne publikowanie newsów jest na razie wyłączone.'
  ),
  chat: topic(
    'Rozmowa z Maliną',
    'genshin',
    'rozmowa|pogadac|jak rozmawiac|jak pisac do bota|brain|ai|jak cie wolac',
    'Napisz „Malina, ” i pytanie na kanale rozmowy. Możesz też odpowiedzieć na moją ostatnią wiadomość.|Nie musisz używać slash-komendy, aby ze mną rozmawiać. Wystarczy imię lub wzmianka.|Potrafię rozpoznawać część naturalnych wypowiedzi, ale nie jestem pełnym modelem językowym.|Odpowiadam na skierowane do mnie pytania i krótkie kontynuacje, żeby nie zagłuszać czatu.',
    'Spróbuj „Malina, co potrafisz?” albo „Malina, nudzi mi się”.|Napisz „Malina, opowiedz żart”.|Odpowiedz bezpośrednio na moją ostatnią wiadomość, jeśli chcesz kontynuować temat.|Jeśli pytam o pity, możesz odpowiedzieć krótką liczbą.',
    'Jeśli nie odpowiedziałam, sprawdź kanał i spróbuj zwrócić się do mnie wprost.|Nie rozumiem wszystkich swobodnych pytań. Podaj konkretną funkcję.|Przy wielu wiadomościach naraz mogę ograniczyć częstotliwość odpowiedzi.|Jeżeli chcesz zakończyć rozmowę, napisz „Malina, daj spokój”.',
    'Silnik rozmowy działa lokalnie i dobiera odpowiedzi na podstawie intencji.|Krótki kontekst jest w RAM, nie zapisuję transkrypcji Brain na dysku.|Nie mam ludzkich uczuć ani prawdziwych doświadczeń.|Nie używam płatnego API modelu językowego.'
  ),
  privacy: topic(
    'Prywatność',
    'uid',
    'prywatnosc|dane|zapisywanie rozmow|historia rozmow|co zapisujesz|czy zapisujesz rozmowy',
    'Nie zapisuję pełnych rozmów Brain na dysku. Dobrowolne przypisanie UID i wyniki quizu są osobnymi danymi funkcji.|Samo wyszukanie UID nie przypisuje konta. Własny zapis można usunąć w ustawieniach.|Moja krótka pamięć służy tylko kontynuacji rozmowy i wygasa do dwóch minut od odpowiedzi.|Publiczne wiadomości na Discordzie są widoczne zgodnie z uprawnieniami kanału.',
    'Jeśli chcesz tylko obejrzeć profil, wpisz UID i nie klikaj To moje konto.|Możesz używać quizu i co-opu bez rejestrowania UID.|Aby usunąć dane Genshina w bocie, użyj /genshin usun lub Moje ustawienia.|Nie wpisuj haseł ani kodów logowania na czacie.',
    'Jeśli nie chcesz zapisanego UID, nie potwierdzaj przypisania.|Jeżeli chcesz skasować wcześniejszy zapis, użyj funkcji usunięcia danych.|Dawne publiczne wiadomości mogą pozostać na Discordzie nawet po usunięciu danych w Malinie.|Nie mogę usunąć historii Discorda za pomocą zwykłej rozmowy.',
    'Brain nie wysyła rozmów do zewnętrznego modelu AI.|UID jest używany do pobierania publicznego profilu z Enka.Network.|Nie mam dostępu do prywatnej historii konta HoYoverse.|Pamięć rozmowy nie jest mechanizmem trwałego uczenia się z rozmów użytkowników.'
  ),
};
export const helpStats = {
  topics: Object.keys(helpTopics).length,
  replies:
    Object.values(helpTopics).flatMap((t) => ['how', 'example', 'problem', 'detail'].flatMap((k) => t[k]))
      .length +
    12 +
    faqStats.replies,
};
const norm = (x) =>
  fold(x)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const defaultTopic = {
  uid: 'uid',
  flex: 'flex',
  genshin: 'overview',
  pomoc: 'help',
  coop: 'coop',
  kody: 'codes',
  nowosci: 'news',
  stream: 'overview',
  chat: 'overview',
};
const escaped = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const aliases = Object.entries(helpTopics)
  .flatMap(([key, t]) =>
    t.aliases.map((alias) => ({
      key,
      alias: norm(alias),
      pattern: new RegExp('(?:^| )' + escaped(norm(alias)) + '(?: |$)'),
    }))
  )
  .sort((a, b) => b.alias.length - a.alias.length);
function detectTopic(s) {
  // Account actions must not be confused with ordinary UID lookups.
  if (/\b(?:usun|usunac|skasowac|odpiac|odlaczyc)\b.*\b(?:uid|dane|konto)\b/.test(s)) return 'erase';
  if (/\b(?:zmienic|zmiana|podmienic|zly|inny)\b.*\buid\b/.test(s)) return 'change';
  if (
    /\b(?:cudzy|cudze|czyjs|czyjes|kolegi|kogos|innego|obce|dowolny)\b.*\b(?:uid|konto|profil)\b|\buid\b.*\b(?:kolegi|kogos|innego)\b/.test(
      s
    )
  )
    return 'other_uid';
  if (/\b(?:zapisac|zapisuje|przypisac|przypisuje|przypisanie)\b.*\b(?:uid|konto|profil|numer)\b/.test(s))
    return 'link';
  for (const x of aliases) if (x.pattern.test(s)) return x.key;
  return null;
}
const confusion =
  /^(?:(?:ja |kurde |ej |no |dalej |w sumie )*(?:nie (?:rozumiem|ogarniam|kumam|czaje|wiem jak uzywac)|nie mam pojecia jak dziala|nie umiem uzywac) (?:tego bota|tego bot[a]?|maliny|maline|tego systemu|tego uid|tego flexa)(?: w ogole| kompletnie| jeszcze)?|(?:o co chodzi|co chodzi|jak dziala|jak uzywac|jak korzystac z|co robi) (?:ten bot|tego bota|tym botem|z tym botem|malina|maliny|maline|z malina|malinie)|co to za bot|co ten bot robi|jak mam tego bota uzywac|nie wiem o co chodzi z tym botem)$/;
const question =
  /^(?:a |no |ej |to )*(?:jak\b|co\b|po co\b|dlaczego\b|czemu\b|czy\b|gdzie\b|ktory\b|nie rozumiem\b|nie ogarniam\b|nie wiem\b|wytlumacz\b|wyjasnij\b|powiedz\b)/;
const exampleAsk = /\b(?:przyklad|przykladu|pokaz przyklad|jak wpisac|co wpisac|co napisac|jak napisac)\b/;
const problemAsk =
  /\b(?:nie dziala|nie widze|nie pokazuje|nie odpowiada|nie wyswietla|blad|problem|nie moge|puste|wygasl|brak|dlaczego|czemu)\b/;
const detailAsk = /\b(?:czy|po co|co sie stanie|co to|co oznacza|czy musze|czy trzeba|czy moge|czy mozna)\b/;
const followAsk =
  /^(?:a )?(?:jak|jak to|jak to zrobic|jak dokladnie|jak dziala|co dalej|co mam wpisac|co wpisac|pokaz przyklad|daj przyklad|przyklad|a przyklad|nie rozumiem|dalej nie rozumiem|nie ogarniam|nie dziala|czemu nie dziala|dlaczego nie dziala|a po co|po co|czy musze|czy trzeba|czy to konieczne|czy to bezpieczne|czy zapisuje|czy zapisujesz|i co dalej|wytlumacz prosciej|wyjasnij prosciej|prosciej|rozwin|wiecej|dokladniej)$/;
const directHelp =
  /^(?:co (?:jeszcze )?potrafisz|co (?:jeszcze )?umiesz|jakie masz funkcje|jakie masz mozliwosci|jak dzialasz|co robisz na serwerze|jak z ciebie korzystac|jak cie uzywac|jak cię używać|jak to dziala|nie rozumiem|nie ogarniam|o co chodzi|co mam zrobic|pomoz mi|wytlumacz mi|wyjasnij mi)$/;
const bad =
  /\b(?:inny bot|innego bota|mee6|dyno|carl bot|vita|twoj bot na innym|wywal|zbanowac|zabic|samoboj|haslo do|token|hack)\b/;
export function helpPlan(text, { room = 'chat', direct = false, previous = null, reply = false } = {}) {
  const raw = String(text ?? '');
  if (!raw || raw.length > 240 || /^[>\x60]|[\r\n]|https?:\/\/|<@/.test(raw.trim())) return null;
  const s = norm(raw).replace(/ (?:xd+|lol)$/, '');
  if (!s || bad.test(s)) return null;
  const confused =
    confusion.test(s) ||
    /^(?:nie (?:wiem|mam pojecia) (?:jak (?:dziala|uzywac) (?:ten|tego) bot[a]?|co (?:tu|tutaj) robic)|jak dziala bot|jak uzywac bota|jak mam uzywac maliny|nie ogarniam maliny|nie rozumiem maliny)$/.test(
      s
    );
  const localConfusion =
    room !== 'chat' &&
    /^(?:co (?:mam )?(?:tu|tutaj) (?:wpisac|napisac)|jak (?:mam )?korzystac z tego kanalu|do czego sluzy ten kanal|co sie tu robi)$/.test(
      s
    );
  const q = question.test(s);
  const found = detectTopic(s.replace(/\bcudzego\b/g, 'cudzy').replace(/\bpostaci\b/g, 'postacie'));
  const accountContext = ['uid', 'link', 'other_uid', 'change', 'erase'].includes(previous);
  if (accountContext) {
    if (
      /^(?:a )?(?:gdzie (?:go |ten numer )?(?:znajde|sprawdze|zobacze)|skad (?:go |ten numer )?wziac|gdzie (?:on|ten numer) jest)$/.test(
        s
      )
    )
      return { topic: 'uid', facet: 'detail', faq: 'uid_location', follow: true };
    if (
      /^(?:a )?(?:czy (?:moge|mozna) (?:uzyc|sprawdzic|wpisac|podac) (?:cudzego|cudzy|czyjegos)|a cudzy)$/.test(
        s
      )
    )
      return { topic: 'other_uid', facet: 'detail', faq: 'uid_other', follow: true };
    if (/^(?:a )?(?:po co (?:to |go )?(?:zapisywac|zapisac|przypisac)|co mi to daje)$/.test(s))
      return { topic: 'link', facet: 'detail', faq: 'uid_purpose', follow: true };
    if (/^(?:a )?czy (?:to |on )?(?:sie )?(?:zapisuje|przypisuje)(?: automatycznie)?$/.test(s))
      return { topic: 'uid', facet: 'detail', faq: 'uid_auto', follow: true };
    if (/^(?:a )?czy (?:to konieczne|to obowiazkowe|musze to robic|musze to zapisac)$/.test(s))
      return { topic: 'uid', facet: 'detail', faq: 'uid_optional', follow: true };
  }
  const precise = matchFaq(s);
  if (precise) {
    const t = preciseFaq[precise].topic;
    if (
      direct ||
      reply ||
      previous ||
      helpTopics[t].channel === room ||
      (room === 'uid' && ['uid', 'link', 'other_uid'].includes(t))
    )
      return { topic: t, facet: 'detail', faq: precise, follow: !!previous };
  }
  const faq =
    /^(?:a )?czy (?:musze|trzeba|musimy) (?:miec|podawac|podac|zapisac|przypisac|rejestrowac) (?:swoj |moj )?uid(?: .*)?$/.test(
      s
    )
      ? 'uid_optional'
      : /^(?:a )?czy (?:sam |automatycznie )?(?:zapisujesz|zapisuje|przypisujesz|przypisuje) (?:mi |sie )?(?:uid|konto|numer)(?: automatycznie)?$/.test(
            s
          )
        ? 'uid_auto'
        : /^(?:a )?czy (?:musze|trzeba|musimy) (?:uzywac|wpisywac|znac) komend(?:y)?$/.test(s)
          ? 'commands_optional'
          : /^(?:a )?czy (?:widzisz|masz dostep do|pobierasz) (?:moje |moj |cudze |czyjes )?(?:haslo|prywatne dane|cale konto|caly ekwipunek)$/.test(
                s
              )
            ? 'no_access'
            : null;
  const prior = previous && Object.hasOwn(helpTopics, previous) ? previous : null;
  // An implicit continuation is allowed only for a precise topic label or a short follow-up.
  const shortTopic = aliases.some((x) => x.alias === s) ? found : null;
  const follow =
    !!prior &&
    (followAsk.test(s) ||
      !!shortTopic ||
      (q &&
        !!found &&
        (found === prior ||
          (['uid', 'link', 'other_uid', 'change', 'erase', 'privacy'].includes(found) &&
            ['uid', 'link', 'other_uid', 'change', 'erase', 'privacy'].includes(prior)))) ||
      ((direct || reply) && q && !!found));
  if (
    faq &&
    (direct || reply || prior || room === 'uid' || (faq === 'commands_optional' && room === 'genshin'))
  )
    return { topic: faq === 'commands_optional' ? 'overview' : 'uid', facet: 'detail', faq, follow: !!prior };
  let selected = null;
  if (
    direct &&
    /^(?:co (?:jeszcze )?potrafisz|co (?:jeszcze )?umiesz|jakie masz funkcje|jakie masz mozliwosci|jak dzialasz|co robisz na serwerze|jak z ciebie korzystac)$/.test(
      s
    )
  )
    selected = 'overview';
  else if (confused || localConfusion || (direct && directHelp.test(s)))
    selected = found && found !== 'overview' ? found : (defaultTopic[room] ?? 'overview');
  else if (follow) selected = found ?? prior;
  else if (
    found &&
    q &&
    (direct ||
      reply ||
      (room !== 'chat' &&
        // Only natural help questions about a specific feature in the configured room.
        // Never interpret ordinary game discussion as general assistance.
        ((helpTopics[found].channel === room &&
          /^(?:a )?(?:jak (?:dziala|uzywac|korzystac|zapisac|przypisac|zmienic|usunac|odebrac|dolaczyc|odpowiadac|pokazac|sprawdzic|porownac|wylosowac|wpisac)|co to(?: jest)?|czy (?:moge|mozna|musze|trzeba|zapisuje|zapisujesz)|czemu|dlaczego|nie rozumiem|nie ogarniam|nie dziala|wyjasnij|wytlumacz)\b/.test(
            s
          )) ||
          (found === 'overview' && /\b(?:tego bota|ten bot|tym botem|maliny|malina)\b/.test(s)))))
  )
    selected = found;
  else return null;
  if (!selected) return null;
  const facet =
    exampleAsk.test(s) ||
    (prior &&
      /^(?:a )?(?:jak to zrobic|co dalej|i co dalej|jak dokladnie|prosciej|wytlumacz prosciej|wyjasnij prosciej)$/.test(
        s
      ))
      ? 'example'
      : problemAsk.test(s)
        ? 'problem'
        : /^(?:a )?(?:co to(?: jest)?|czy (?:moge|mozna|musze|trzeba))\b/.test(s) &&
            [
              'uid',
              'link',
              'other_uid',
              'change',
              'erase',
              'flex',
              'compare',
              'quiz',
              'coop',
              'help',
              'codes',
            ].includes(selected)
          ? 'how'
          : detailAsk.test(s)
            ? 'detail'
            : 'how';
  return { topic: selected, facet, follow: !!follow };
}
export function helpAnswer(plan, { channels = {}, recent = [], random = Math.random } = {}) {
  const t = helpTopics[plan.topic];
  if (!t) return null;
  const faqPools = {
    uid_optional: [
      'Nie. Zapis UID jest opcjonalny. Do quizu i wspólnego grania w ogóle go nie potrzebujesz.',
      'Nie musisz rejestrować UID. Jeśli chcesz obejrzeć build, możesz podać numer i postać bez zapisywania konta.',
      'UID nie jest wymagany do korzystania z Maliny. Własny zapis jedynie ułatwia wyświetlanie profilu i postaci.',
    ],
    uid_auto: [
      'Nie. Numer wyświetla profil; zapis następuje dopiero po kliknięciu **To moje konto**.',
      'Samo wpisanie UID niczego nie przypisuje. Kliknij zielony przycisk tylko przy własnym profilu.',
      'Nie zapisuję UID automatycznie. Jeśli oglądasz profil kolegi, twój zapis pozostaje bez zmian.',
    ],
    commands_optional: [
      'Nie. Możesz pisać zwykłym tekstem albo używać przycisków. Komendy to tylko alternatywa.',
      'Nie trzeba znać komend. Na UID wpisz numer, na Genshinie „quiz”, a na FLEX nazwę postaci w prośbie o build.',
      'Większość podstawowych funkcji działa bez komend. W razie problemu użyj przycisków w instrukcji kanału.',
    ],
    no_access: [
      'Nie. Korzystam wyłącznie z dostępnych danych publicznej wizytówki. Nie potrzebuję hasła ani dostępu do konta.',
      'Nie mam dostępu do prywatnej części konta ani całego ekwipunku. Pokazuję udostępnione dane.',
      'Nie podawaj hasła ani kodów logowania. Do wyszukania publicznego profilu wystarczy UID.',
    ],
  };
  const pool = preciseFaq[plan.faq]?.replies ?? faqPools[plan.faq] ?? t[plan.facet] ?? t.how;
  const fresh = pool.filter((x) => !recent.includes(x));
  const choices = fresh.length ? fresh : pool.filter((x) => x !== recent.at(-1));
  const selected = (choices.length ? choices : pool)[Math.floor(random() * (choices.length || pool.length))];
  return { text: selected, topic: plan.topic, channel: t.channel };
}

// Only use a title from a verified message authored by Malina. No user text is persisted.
export function topicFromCard(embeds = []) {
  const title = fold(embeds?.[0]?.title ?? '');
  if (!title) return null;
  if (/\bquiz\b/.test(title)) return 'quiz';
  if (/\branking\b/.test(title)) return 'ranking';
  if (/\bzywica\b/.test(title)) return 'resin';
  if (/\bpity\b/.test(title)) return 'pity';
  if (/\bmora\b|\bmaterialy\b/.test(title)) return 'materials';
  if (/druzyna z losowania/.test(title)) return 'team';
  if (/wyzwanie/.test(title)) return 'challenge';
  if (/porownani/.test(title)) return 'compare';
  if (/\bbuild\b|artefakt/.test(title)) return 'flex';
  if (/prosba o pomoc|pomoc/.test(title)) return 'help';
  if (/rekrutacja|druzyna podroznikow/.test(title)) return 'coop';
  if (/kody i nagrody/.test(title)) return 'codes';
  if (/wydarzenia|banery|kalendarz|wiesci z teyvatu/.test(title)) return 'news';
  if (/uid|wizytowka|paszport/.test(title)) return 'uid';
  return null;
}
