# Malina LIVE

Studio prowadzącego działa pod `/live`. Link **Song Request** na stronie logowania i w studiu otwiera `/song-request` dla społeczności @dretwyandrzej. Można go udostępnić widzom.

## Song Request

- Każdy może zobaczyć bieżący utwór, stan odtwarzania i kolejkę. Kliknięcie **Włącz odsłuch** włącza dźwięk na danym urządzeniu. Nicki zamawiających, czat, propozycje do zatwierdzenia i historia pozostają poza stroną publiczną.
- Przycisk **Zaloguj się przez Discord** prosi tylko o potwierdzenie tożsamości (`identify`). Widz wraca do kolejki i wpisuje tytuł lub link YouTube. Nie musi być administratorem ani członkiem serwera. Dostęp do studia wymaga osobnego logowania do panelu i uprawnień administratora.
- W studiu wybierz **Song Request**, aby skopiować link, wstrzymać zamówienia ze strony lub włączyć zatwierdzanie. Limity i głosy na stronie są przypisane do konta Discord. Ustawienia integracji kanałów Discorda działają niezależnie od logowania słuchaczy.
- Licznik **Kolejka** obejmuje bieżący utwór i wszystkie zaakceptowane pozycje oczekujące. **Następne** pokazuje ich kolejność po bieżącym utworze. **Dodaj ponownie** wstawia osobną kopię na końcu. Przy włączonej blokadzie duplikatów słuchacz może ponownie zamówić grający utwór, o ile jego kopia nie czeka już na odtworzenie lub zatwierdzenie. Nadal obowiązują odstęp czasowy i limit na osobę.

## Pierwsze uruchomienie

1. Wybierz serwer i otwórz Malina LIVE → Ustawienia. Studio używa jednej wspólnej kolejki. W społeczności Andrzeja podpowiadany jest profil @dretwyandrzej. Monitorowanie, odbiór zamówień z TikToka, integracja Discord i ogłoszenia są wyłączone.
2. W projekcie Google Cloud włącz YouTube Data API v3. Utwórz klucz ograniczony do tego API i adresu wyjściowego VPS. Zapisz go w ustawieniach studia. Bez niego zamówienia z linków, wyszukiwanie i import pozostają niedostępne. Dane o możliwości osadzenia i długości utworu pochodzą z videos.list.
3. Dla TikToka włącz monitorowanie i osobno przyjmowanie zamówień. W razie ograniczeń dostawcy dodaj własny klucz Euler Stream. Sprawdź stan w zakładkach Czat LIVE i Statystyki. Pomiar TikTok w milisekundach dotyczy zapytania o transmisję. Opóźnienie czatu pochodzi ze znacznika czasu komentarza i zależy od jego dokładności.
4. Otwórz Song Request w drugiej przeglądarce. Sprawdź podgląd bez logowania i dodawanie po zalogowaniu. Dotychczasowe linki /listen z identyfikatorem zachowują kontrolę zaproszenia i kodu. Samo zaproszenie nie pozwala dodać utworu. Adres /listen bez identyfikatora kieruje do Song Request.
5. Odsłuch wymaga kliknięcia w każdej przeglądarce. Używaj przycisków studia i jego paska czasu do sterowania wspólnym odtwarzaniem. Kontrolki w ramce YouTube działają lokalnie. Odtwarzacz może wymagać dodatkowego gestu, zgody lub logowania. Reklamy, ograniczenia regionalne i buforowanie mogą uniemożliwić synchronizację. Problemy pojedynczego słuchacza nie pomijają utworu u wszystkich.
6. W OBS lub TikTok LIVE Studio dodaj linki z Nakładek jako osobne źródła przeglądarkowe. Są bezgłośne. Dźwięk przechwyć raz z przeglądarki przeznaczonej na odsłuch, bez dublowania dźwięku pulpitu. Traktuj linki nakładek jak prywatne. Zmiana linków unieważnia stary komplet.
7. Dopiero po wyborze dedykowanego kanału włącz Discord. Integracja przyjmuje !sr, !play, opcjonalne same tytuły i linki oraz kolejka, co gra, Song Request, !vote i !skip. Polecenie /malina-live jest rejestrowane na serwerze po włączeniu. Wyłączenie zatrzymuje obsługę i pozostawia zarejestrowaną komendę bez modyfikowania istniejących komend. Publiczna odpowiedź nigdy nie zawiera prywatnego zaproszenia. Głosowanie działa przy włączonej opcji. Moderatorów dodaje się przez ID w Moderacji. Ogłoszenia wymagają osobnego przełącznika.

## Działanie serwera

- Panel steruje zegarem i wysyła zdarzenia przez strumień HTTP (SSE w odpowiedzi na POST). Każdy odtwarzacz korzysta z YouTube IFrame Player API. Korekta po przekroczeniu 750 ms uwzględnia lokalny pomiar zegara. Serwer nie pobiera ani nie przesyła dźwięku.
- SQLite w katalogu stanu malina-web przechowuje kolejki, historię do 100 utworów, konfigurację i zaszyfrowane klucze. Kopia zapasowa wymaga także pliku live.sqlite.key. Nie publikuj tych plików. Kody wcześniejszych zaproszeń są haszowane przez scrypt. Ostatnie 80 komentarzy pozostaje w pamięci. Zdarzenia czatu trafiają do nakładki wyłącznie przez jej poufny adres.
- Import obejmuje do 200 pozycji na playlistę. Można zapisać do 20 playlist. Malina zapamiętuje identyfikatory z udanych wyszukiwań tytułów na 24 godziny na serwer i region, także po restarcie. Różnice wielkości liter i odstępów nie tworzą nowych zapytań. Puste wyniki i metadane mają 15 minut pamięci podręcznej. Po błędzie limitu wyszukiwania nowe tytuły czekają na ponowienie przez 1 lub 15 minut. Linki i identyfikatory omijają wyszukiwanie. Metadane są odświeżane zbiorczo od 25. dnia i usuwane po 29 dniach bez odnowienia. Domyślny region to PL.
- Warstwa Discord działa w malina-commands i łączy się z panelem po /run/malina-live/panel.sock. Konfigurację pobiera co 10 sekund. Główny proces discord-bot nie wymaga restartu. Kod komend nie otrzymuje kluczy usług ani danych logowania panelu.
- Dostawca TikToka jest ładowany po włączeniu monitorowania. Zmiana adaptera wymaga obsługi statusu transmisji, znormalizowanych wydarzeń i zatrzymania połączenia. Obecna implementacja używa niezależnych klientów dla każdego profilu. Brak danych logowania TikToka. Status oraz ID transmisji pochodzą bezpośrednio z TikToka. Gdy sprawdzenie się nie uda, panel ponowi je później. Nie odpytuje Eulera o brakujące dane. Przy braku transmisji kontrola następuje co minutę. Przy przerwie sieci rośnie odstęp między próbami.
- W Statystykach licznik Euler pokazuje tylko próby uzyskania adresu WebSocket z tego VPS. Komentarze, słuchacze i zamówienia nie zwiększają licznika. Malina ogranicza ponowienia na wspólny klucz do 6 na minutę, 30 na godzinę i 120 na 24 godziny. Bez klucza stosuje 3, 12 i 48. Są to przesuwne okna ochronne, niezależne od planu dostawcy. Próby i blokady przetrwają restart. HTTP 429 wstrzymuje połączenia do późniejszego z terminów Retry-After i X-RateLimit-Reset. Bez nagłówków Malina czeka godzinę przy limicie dziennym lub pięć minut w pozostałych przypadkach. [Dokumentacja limitów Euler](https://www.eulerstream.com/docs/api/rate-limits)
- Identyfikator filmu i identyfikator zlecenia są rozdzielone. Historię, statystyki i przyszłe oceny można wiązać z tymi identyfikatorami. Oceny i rankingi nie są częścią tej wersji.

## Integracje i testy

[Publiczny katalog TikToka](https://developers.tiktok.com/) nie udostępnia uniwersalnego odczytu komentarzy LIVE po nazwie. [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) jest nieoficjalnym klientem Node, zależnym od usług Euler. [TikTokLive w Pythonie](https://github.com/isaackogan/TikTokLive) wymagałby drugiego środowiska. [Euler WebSocket](https://www.eulerstream.com/pricing) i [TikTool](https://tik.tools/websocket) są alternatywami z osobnymi planami i limitami. Brak gwarancji stałej dostępności bez klucza. Nie wybrano planu płatnego.

[YouTube IFrame API](https://developers.google.com/youtube/iframe_api_reference) · [Wyszukiwanie](https://developers.google.com/youtube/v3/docs/search/list) · [Metadane](https://developers.google.com/youtube/v3/docs/videos) · [Zasady API](https://developers.google.com/youtube/terms/developer-policies)

Uruchom npm ci, następnie npm ci --prefix src/live/provider --ignore-scripts i npm run verify. Dostawca ma własny lockfile. Testy korzystają z izolowanego SQLite, symulacji czatu i odpowiedzi API. Test przeglądarkowy scripts/live-smoke.mjs korzysta z MALINA_TEST_CHROME, opcjonalnego MALINA_TEST_BROWSER_LIBS i pakietu puppeteer-core wskazanego przez MALINA_PUPPETEER. Test działa na pętli lokalnej z fikcyjnym OAuth. MALINA_TEST_REAL_IFRAME=1 próbuje otworzyć rzeczywistą ramkę z testowym filmem. Samo otwarcie ramki nie potwierdza odtwarzania dźwięku.

Wydanie korzysta ze skryptów panel-release.sh i commands-release.sh w trybach stage oraz activate na gałęzi malina/panel-preview. Pierwszy uruchamiaj dla panelu, drugi dla usługi komend. Przed aktywacją sprawdź stan obu wersji i zgodność identyfikatora Git. Nie kopiuj baz ani sekretów do katalogu wydania.

## Źródła Link i Browser Source

W zakładce Nakładki wybierz TikTok LIVE Studio lub OBS oraz przezroczystość albo Chroma Key. Skopiuj pełny adres HTTPS dla konkretnej nakładki. Każdy nowy link pozwala odczytać tylko jeden rodzaj danych. Starsze linki pozostają ważne do unieważnienia.

| Źródło | Wymiary | Kiedy widać treść |
| --- | --- | --- |
| Teraz gra | 640 × 140 | Po wybraniu utworu |
| Kolejka | 640 × 420 | Gdy kolejny utwór czeka |
| Nowe zamówienie | 640 × 140 | Przez 6,5 s od przyjęcia |
| Czat | 480 × 420 | Po odebraniu komentarzy |

W TikTok LIVE Studio wybierz Dodaj źródło → Link, w OBS wybierz Źródła → Przeglądarka. Wklej adres i ustaw szerokość oraz wysokość według tabeli. Dla zielonego tła włącz filtr Chroma Key z kolorem #00FF00. Aby sprawdzić połączenie w aplikacji, wklej adres diagnostyczny, po teście przywróć zwykły. Przycisk Test Overlay pokazuje próbkę we wszystkich podłączonych źródłach przez 12 sekund, także podczas transmisji.

Zwykły link HTTPS nie wymaga logowania ani klikania. W wariancie TikTok widać komunikat oczekiwania na brakujące utwory lub czat. Alert po wygaśnięciu i puste źródła OBS pozostają przezroczyste. Diagnostyka pokazuje przykład nawet bez transmisji. Status Connected przy WSS lub HTTPS polling potwierdza pobieranie prawdziwego stanu. Tryb Demo only oznacza wyłącznie próbę renderowania. Stare linki z tokenem po # lub w parametrze token działają do unieważnienia, ale do TikToka zalecamy nowy adres ze ścieżką. Nie publikuj adresów z tokenami.
