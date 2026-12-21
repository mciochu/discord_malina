# Studio twórcy

W wydaniu podglądowym panel zapisuje konfigurację. Most odbierający zdarzenia jest wyłączony po stronie serwera. Konto twórcy, zgody i klucze integracji pozostają poza repozytorium i poza szkicami.

W kodzie rozwojowym dostępna jest obsługa lokalnego mostu TikFinity, ankiet, znaczników klipów i publicznych profili Enka. Wymaga osobnego testu z twórcą. Zanik sygnału nie potwierdza zakończenia LIVE. Głosy na różnych platformach liczone są oddzielnie. Trzeba zweryfikować deduplikację i przerwy w łączności. Nie włączaj rozsyłania na podstawie samego połączenia z mostem.

- [TikFinity](https://tikfinity.zerody.one/tiktok/dapi)
- [TikTok Display API](https://developers.tiktok.com/docs/en/display-api-overview)
- [Enka](https://enka.network/)

Kanały, połączenia z profilami oraz role wybiera się dla konkretnego serwera. Nie wymagamy hasła do gry. Sprawdzenie kodu nie oznacza odebrania nagrody.

## Podkomendy i dostęp
- Po przyszłej aktywacji modułu /genshin jest dostępny dla wszystkich członków; nie ma konfiguracji uprawnień każdej podkomendy. Discord pokazuje typowane parametry.
- /stream ankieta i /stream glos dla widzów. Pozostałe podkomendy /stream wymagają właściciela, administratora albo jednej roli streamera zapisanej w ustawieniach studia; rola nie daje dostępu do administracji Discordem.
- Komendy mają prywatne odpowiedzi Embed. UID kolejki jest widoczny jedynie dla uprawnionych osób. /stream nastepny nie usuwa zgłoszenia, /stream zakoncz-ocene kończy zgłoszenie wskazanego gracza.
- W trybie podglądu role i kanały zapisują się jako szkice, nie są stosowane na Discordzie. Rejestracja i obsługa komend są blokowane w tym trybie. Brak automatycznych wiadomości, banerów i kalendarza na tym etapie.

### Interakcje na czacie

Na tawernie oddzielna usługa malina-commands obsługuje /genshin, /stream, przyciski i jeden router wiadomości dla jednej wskazanej społeczności. Główny proces pozostaje na swoim wydaniu. Szkice modułów nie uruchamiają żadnych automatyzacji. Zakładka **Studio twórcy → Interakcje** zapisuje wyłącznie powiązania kanałów i dwa przełączniki naturalnej obsługi. Zmiana przypisania wpływa też na miejsce działania odpowiednich publicznych komend. Wyłączenie obsługi tekstu nie usuwa komend ani danych.

1. W symulatorze wybierz przeznaczenie kanału i wpisz tekst. Podgląd korzysta ze wspólnych reguł i przykładowych danych, bez połączenia z Discordem ani Enką. Włącz przykładową rundę, aby sprawdzić krótkie odpowiedzi.
2. Przypisz każdy kanał najwyżej raz. Do wyboru są kanały tekstowe widoczne dla Maliny z prawem wysyłania i czytania historii. Przy zapisie usługa komend sprawdza jeszcze uprawnienie do wysyłania embedów i aktualny status administratora.
3. Kliknij **Zastosuj na Discordzie**. Zapis działa od razu. Przy równoczesnej edycji przez dwóch administratorów drugi zapis wymaga odświeżenia. Usługi wymieniają tylko ustawienia przez lokalne gniazdo Unix. W razie braku połączenia zapis nie jest oferowany.

| Kanał | Przykład | Wynik |
| --- | --- | --- |
| UID | Pokaż profil 712345678 | Publiczne dane z Enka.Network. Tylko autor może przez 10 minut zapisać numer przyciskiem „To moje konto”. Powiązanie jest deklaracją. |
| Genshin | Mam 45 pity | Wybór baneru i prywatny wynik. Pełne pytania o żywicę lub Morę dają wynik na kanale. |
| Genshin | Quiz | Jedna karta dziennie według UTC. Numer, litera lub dokładna treść odpowiedzi przez 15 minut, później odpowiedź na kartę albo przycisk. Pierwsza próba liczy się do rankingu. |
| Genshin | Wylosuj mi drużynę | Cztery różne postacie z katalogu Enki, ponowne losowanie zmienia kartę. Wyzwanie dnia ma wspólny licznik chętnych. |
| Pomoc i wspólne granie | Szukam dwóch osób na bossy | Autor potwierdza cel przyciskiem. Karta pokazuje 1/3 osób, region i poziom świata, jeśli są znane. Dołączenie przyciskiem lub reakcją 🎮. Wyjście i zamknięcie przyciskami. Bez UID. |
| FLEX | Pokaż moją Furinę | Portret, broń, talenty bazowe, konstelacje i statystyki. CV obejmuje wyłącznie substaty artefaktów. Jedna lista pozwala porównać dwie postacie. Dwa konta porównasz przez /genshin porownaj. |
| Kody | Pokaż kody | Wpisy zatwierdzone przez administratorów, z datą ważności, jeśli jest znana. Odbiór prowadzi do HoYoverse. Skuteczność nie jest potwierdzana. |
| Nowości | Jakie są banery? | Oficjalne komunikaty z angielskiej strony gry oraz osobno kalendarz społeczności. Brak automatycznych publikacji. |
| Stream | Głosuję na 2 | Po przypisaniu kanału i włączeniu modułu widz głosuje w aktywnej ankiecie. „Pokaż ankietę” tworzy wspólną kartę, na którą można też odpowiedzieć numerem albo nazwą opcji. |

### Dane i źródła

Router sprawdza serwer, uprawnienia, autora i przeznaczenie kanału. Pierwszeństwo ma dokładna odpowiedź w otwartej rundzie. Jedna wiadomość daje co najwyżej jedną akcję. Limity użytkownika i kanału oraz pamięć identyfikatorów wiadomości są krótkotrwałe. Propozycja rekrutacji czeka do 10 minut w pamięci. Po zatwierdzeniu opis trafia do istniejącego zgłoszenia ważnego 6 godzin. Ogólna rozmowa nie trafia do bazy ani do modelu językowego. Usunięcie danych przez /genshin usun nie kasuje wcześniejszych wiadomości na Discordzie.

- [HoYoverse o żywicy](https://support.hoyoverse.com/hc/en-us/articles/50333934832537-Effective-Resin-Management) i [o progach losowań](https://support.hoyoverse.com/hc/en-us/articles/50333940684953-How-does-the-Wish-guarantee-system-work).
- [Reakcje Dendro w poradniku KeqingMains](https://keqingmains.com/misc/dendro/).
- [Wiadomości HoYoverse](https://genshin.hoyoverse.com/en/news/) są pobierane tylko na żądanie. Ostatnie 20 wpisów ma wspólną pamięć podręczną na 15 minut. Rozpoznawane są wybrane formaty angielskich ogłoszeń. Data wygaśnięcia artykułu nie służy do obliczania czasu wydarzenia. Przy braku wpisów pozostaje link wydawcy. Informacji z HoYoLAB nie przedstawiamy jako oficjalnej zapowiedzi.
- Administrator może zarządzać kodami i kalendarzem w prywatnym wyniku /genshin kody lub /genshin wydarzenia. Nazwę baneru zacznij od słowa „Baner”. Daty wpisuj z przesunięciem UTC.

### Przegląd pozostałych modułów i interfejsu

| Obszar | Decyzja |
| --- | --- |
| Profile, ustawienia, kolejka | Prywatne okna z potwierdzeniem zapisu i usunięcia. UID jest potrzebny do kolejki ocen. Zgłoszenie nie uruchamia automatycznej oceny. |
| Rankingi i minigry | Wspólna runda, jawne dołączenie i ranking quizu. Wynik osobisty pod przyciskiem. Nie włączamy osobnego naliczania aktywności ani drugiej ekonomii. |
| Muzyka | Swobodny link do utworu nie powinien uruchamiać odtwarzania ani zmieniać kolejki innego bota. Moduł pozostaje w szkicach. |
| Ekonomia i profile społecznościowe | Saldo i ustawienia wymagają prywatnej odpowiedzi. Przelew, zakup i publikacja profilu wymagają świadomej decyzji. Brak akcji na podstawie tekstu. |
| Studio | Zmiana głosu aktualizuje istniejącą kartę. Zarządzanie sesją nadal wymaga uprawnień. Głosowanie tekstowe domyślnie wyłączone do przypisania kanału. |
| Powitania, role, moderacja, ogłoszenia | Zachowujemy istniejące ustawienia kart, szablony i kontrole uprawnień. Brak podłączenia do routera wiadomości. |

Nowe reguły dodawaj do web/natural.js z przykładem i przypadkiem negatywnym. Widoki współdzielone są w web/natural-cards.js, a src/natural-live.js odpowiada za uprawnienia, stan i komunikację z Discordem. Testy wykonuje npm run verify. Skrypt scripts/preview-smoke.mjs sprawdza podgląd w czterech rozmiarach okna. Wdrażaj z gałęzi malina/panel-preview najpierw usługę komend, potem panel. Skrypty zachowują poprzednie jednostki na wypadek nieudanego startu.

## Malina Brain — fundament rozmowy lokalnej
Silnik działa bez zewnętrznych modeli i API AI. Korzysta z przykładowych polskich wypowiedzi, ważonego podobieństwa słów i fragmentów słów, progu pewności oraz wariantów odpowiedzi. Zwykłe mechanizmy Genshina mają pierwszeństwo. Rozmowa zaczyna się od imienia Maliny lub bezpośredniej wzmianki. Kontynuacje rozpoznawane są na podstawie odpowiedzi na jej ostatnią wiadomość i konkretnych oczekiwanych parametrów (np. pity, wybór zabawy). Stan per użytkownik i kanał istnieje wyłącznie w RAM do dwóch minut, bez zapisu transkrypcji. Obowiązują limity użytkownika i kanału, ignorowanie botów, deduplikacja oraz ostrożna odpowiedź w razie niezrozumienia. Nie generuje dowolnych faktów, nie ma uprawnień do moderowania, nie uruchamia automatycznych publikacji. Panel Interakcje pozwala wyłączyć Brain lub wskazać osobny kanał; domyślnie działa na kanale Genshin. Osobny kanał odsyła do Genshina w przypadku narzędzi związanych z grą.

### Malina Brain — rozszerzenie repertuaru
Rozszerzenie zawiera 1067 nowych, ręcznie zapisanych pełnych wypowiedzi (unikalnych także po normalizacji interpunkcji i polskich znaków). Moduł ma 40 intencji, 307 przykładów językowych i 1125 różnych odpowiedzi wraz z wcześniejszą bazą. Dodano szczegółowe reakcje na powrót, śmiech, zaskoczenie, dobre i złe artefakty, brak żywicy i Mory, oszczędzanie primogemów, początkujących graczy, opóźnienia, współpracę, odpoczynek, muzykę, jedzenie, prywatność oraz zmianę/usuwanie UID. Ostatnie maksymalnie 10 botowych wypowiedzi w danej intencji na kanale są przechowywane ulotnie do 2 minut w celu uniknięcia powtórzeń (bez surowych wiadomości użytkowników). Zakres kanałów, uprawnienia, limity i sposób inicjowania rozmowy pozostają bez zmian.

### Malina Brain — samodzielna pomoc
Moduł brain-help zawiera 22 tematy i 364 warianty wyjaśnień, przykładów, wskazówek oraz odpowiedzi o ograniczeniach, rozdzielone według znaczenia pytania. Na aktywnych kanałach funkcyjnych precyzyjne prośby o wyjaśnienie obsługi (np. „Nie rozumiem tego bota” na UID) nie wymagają wzmianki. Odpowiedź uwzględnia przeznaczenie kanału, kolejne krótkie pytania dotyczące tego samego tematu, rzeczywistą konfigurację kanałów. Nie przypisuje UID, nie usuwa danych i nie wykonuje innych działań na podstawie pytań o obsługę. Właściwe operacje nadal wymagają swoich istniejących wywołań lub potwierdzeń. Luźna rozmowa pozostaje ograniczona do skonfigurowanego kanału Brain. Pamięć kontekstu wygasa po maksymalnie dwóch minutach. Nie odtwarza ani nie odpowiada wstecz na dawne wiadomości.

### Malina Brain — audyt jakości i kontekst (0.4)
- Baza rozszerzona o 21 intencji społecznych i 38 precyzyjnych pytań FAQ. Odpowiedzi są dobierane według pytania i kontekstu; krótkie, mniej techniczne warianty rozmowne są preferowane.
- Klasyfikator używa indeksu dopasowań dokładnych i cech wspólnych, z zachowaniem progu pewności i odstępu między intencjami.
- Kontekst pomocy rozwiązuje wybrane zaimki dotyczące UID, rozpoznaje prośbę o powtórzenie i kończy wątek po podziękowaniu. Przy odpowiedzi na istniejącą kartę pobiera najwyżej jedną wiadomość referencyjną, weryfikuje autora i rozpoznaje temat tytułu. Nie czyta historii czatu. Prośba o ciszę zamyka rozmowę; przez 10 minut nie rozpoczyna dla danego użytkownika/kanału nowej rozmowy bez bezpośredniego zwrócenia się do Maliny. Nie wyłącza jawnie wywoływanych narzędzi gry.
- Jeśli krótka liczba 1–3 może być jednocześnie odpowiedzią na quiz oraz pity, Malina prosi o jednoznaczne doprecyzowanie, nie zapisuje próby quizu. Odpowiedź na kartę quizu pozostaje jednoznaczna.
- Audyt: `node scripts/brain-audit.mjs`, 106 celowo dobranych przypadków (pozytywne, niejednoznaczne i negatywne); porównanie poprzedniej wersji b0ca92e z obecną: 31/106 → 106/106 dopasowań oczekiwanej kategorii. To zestaw regresyjny opracowany pod wykryte braki, nie niezależny pomiar rozumienia dowolnego języka. Dodatkowe testy sprawdzają każdy przykład nowych FAQ, warianty odpowiedzi, izolację rozmów, wyciszanie i konflikt z quizem.

### Malina Brain — komponowanie dialogu (0.5)
Moduł brain-composer zawiera 1008 opracowanych fragmentów w 42 niezależnych pulach tematycznych (12 otwarć i 12 zakończeń na sytuację). Kompilacja odrzuca znormalizowane duplikaty, również względem istniejących odpowiedzi rozmownych. Wynik: 6042 nowe, pełne kombinacje; 1330 gotowych odpowiedzi rozmownych i 516 wariantów pomocy, czyli 7888 wariantów łącznie. Dodano 2 intencje żartobliwych zaczepek/rywalizacji, 12 samodzielnych odpowiedzi i 90 przykładów językowych; 63 intencje i 637 przykładów ogółem. Nie są to tysiące osobno napisanych pełnych zdań: generator łączy tematycznie zgodne fragmenty. Dla intencji z kompozytorem 55% wyborów przypada na dotychczasowe wypowiedzi, 45% na kompozycje (gdy dostępne). Dobór preferuje niepowtarzanie zarówno całego tekstu, jak i obu części ostatnich wypowiedzi. Nie uruchamia nowych operacji ani spontanicznego publikowania wiadomości. Warunki inicjowania rozmowy, pamięć, ograniczenia i FAQ pozostają bez zmian. Symulator ma przycisk zmiany wariantu rozmownego. Testy enumerują każdą kombinację, sprawdzają unikalność, osiągalność, długość, rozpoznawanie nowych przykładów i brak regresji w 106 scenariuszach audytu.

### Malina Brain — osobny repertuar dowcipów (0.6)
Nie generuje dowcipów z fragmentów ani ze starych autorskich odpowiedzi Brain. Zbiór źródłowy: JonaszPotoniec/dowcipy-polish-jokes-dataset (Hugging Face), wpisy użytkowników Jeja, oceny z danych z 2024 r.; deklarowana licencja zbioru MIT. Prawa do indywidualnych wpisów nie zostały niezależnie zweryfikowane, dlatego nie publikujemy kopii zbioru w GitHubie. Z 800 rekordów pobranych z publicznego zbioru po wstępnym filtrowaniu i przeglądzie zaakceptowano 95 krótkich tekstów w 6 kategoriach. Teksty zachowują oryginalną puentę i podział na linie. Manifest src/brain-jokes-manifest.json zawiera pochodzenie, identyfikatory, kategorie oraz sumy SHA-256 tekstów i pliku. Dane lokalne: data/brain-jokes.json (ignorowane przez Git); kopia robocza źródła na VPS w /home/ubuntu/projects/malina-joke-data/source-snapshot.json. Odtworzenie: python3 scripts/import-brain-jokes.py --download lub przekazanie zapisanego pliku źródłowego. Zmienione rekordy są odrzucane, nie następuje automatyczne zatwierdzanie nowych żartów. Wydanie command-only wymaga lokalnej bazy o zgodnej sumie kontrolnej. Nie jest potrzebne połączenie z internetem do losowania.
Przykłady: „Malina, żart”, „Malina, walnij jakiś kawał”, „Malina, daj suchara”, „Malina, opowiedz żart o programistach”. Po dowcipie ten sam użytkownik może przez 2 minuty napisać „jeszcze jeden” bez wzmianki. Losowanie osobno dla kanału, bez powtórki aż do wyczerpania aktualnej puli; po restarcie historia znika. Nie ma samoczynnych publikacji, pingowania ani zmian na innych kanałach. Symulator WWW sygnalizuje losowanie z oddzielnej bazy, nie wyświetla fikcyjnego dowcipu ani nie udostępnia pełnego zbioru przez WWW. Brak danych oznacza neutralny komunikat, nie wymyślanie zastępczych dowcipów.

### Malina Brain — naturalne rozmowy po oznaczeniu (0.7)
Rozbudowa o 23 tematy: codzienne pogaduchy, twórca bota, uczenie, emocje, relacje, inne gry, anime, filmy, zwierzęta, gotowanie, zainteresowania, szkoła, urodziny, wolny czas, podstawy Genshina, wybór postaci, buildy, fabuła, Helltaker, nowe funkcje, zmiana tematu, sugestie i pytania do rozmówcy. Odpowiedzi są lokalne i nie udają wiedzy o dowolnych tematach ani osobistych doświadczeń. Wypowiedzi typu „a ty?”, „dlaczego?” są rozwiązywane w kontekście wybranych znanych intencji. Oznaczenie bota działa także na końcu wiadomości i samodzielnie. Po odpowiedzi w skonfigurowanym kanale Brain przez 45 sekund można zadać kolejne rozpoznane pytanie bez ponownego oznaczania. Zwykła rozmowa innej osoby lub niedopasowana wiadomość kończy dodatkowe okno kontynuacji. Odpowiedź na wiadomość Maliny oraz wcześniejsze ściśle ograniczone kontynuacje (quiz/pity/dowcip/pomoc) zachowują własne zasady. Kontekst nie jest zapisywany na dysku i wygasa do 2 minut; limity użytkownika i kanału bez zmian. Nie dodano samoczynnych publikacji, automatycznego uczenia z czatu, płatnych API ani nowych uprawnień. Pomoc o funkcjach nadal działa na aktywnych kanałach funkcyjnych. Żarty pozostają w oddzielnej, sprawdzonej lokalnej bazie.

### Malina Brain — poprawka realnej rozmowy (0.7.1)
Zgłoszony przypadek: samo oznaczenie, „siema”, „opowiedz żart”, „moje konto”. Wcześniejszy filtr uznawał krótkie powitanie za przerwanie rozmowy, przez co następny dowcip też wymagał wzmianki. W otwartej rozmowie akceptujemy teraz również dokładnie rozpoznane wypowiedzi, krótkie hasła pomocy i jawne prośby o żart. Osobny kanał Brain (obecnie #admin) ma dwuminutowe przesuwane okno rozmowy oraz limit 10 odpowiedzi/min na użytkownika i 20/min na kanał; domyślny kanał Genshin zachowuje 45 sekund i wcześniejsze limity. Kolejne szybkie wiadomości na osobnym kanale są obsługiwane w kolejności (maks. cztery oczekujące/wykonywane na rozmówcę). Inna osoba zabierająca głos nadal zamyka okno; opóźniona odpowiedź nie otworzy go ponownie. „Moje konto” wyjaśnia prywatny paszport i przypisanie UID, bez ujawniania danych konta czy wykonywania operacji zapisu. Nie zmieniono kanałów, uprawnień, funkcji Genshina ani innych botów.

### Malina Brain — rozmowy wielu użytkowników
Audyt #admin: w ostatnich 50 wiadomościach dwa konta oznaczały Malinę i wszystkie osiem oznaczeń otrzymało odpowiedź. Trzecie konto nie oznaczało bota. #admin nie ma dostępu dla @everyone; nie zmieniamy uprawnień. Poprzednio kolejna osoba zabierająca głos zamykała wspólne okno rozmowy. Teraz na osobnym kanale Brain okna są niezależne dla każdego użytkownika (2 minuty), bez dzielenia kontekstu lub wyciszenia. Odpowiedź na zweryfikowaną wiadomość Maliny też może rozpocząć własną rozmowę, również prostym powitaniem. Na istniejącym aktywnym kanale Genshin dopuszczamy bezpośrednie oznaczenie i odpowiedzi na wiadomości bota także przy ustawionym oddzielnym Brain. Nie włączamy tam swobodnej nieadresowanej rozmowy ani nie zmieniamy pozostałych kanałów. Domyślne zachowanie bez osobnego Brain pozostaje oparte na ostatnim rozmówcy. Nadal obowiązują uprawnienia Discorda, limity, wyciszenie i brak zapisu transkrypcji.
