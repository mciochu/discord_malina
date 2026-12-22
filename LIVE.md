# Malina LIVE

Panel działa pod /live w dotychczasowej sesji Discorda. Studio twórcy zawiera osobny odsyłacz. Starszy panel TikTok LIVE nadal obsługuje dotychczasowe funkcje.

## Pierwsze uruchomienie

1. Wybierz serwer i otwórz Malina LIVE → Ustawienia. Pierwszy pokój jest prywatny. W społeczności Andrzeja podpowiadany jest profil @dretwyandrzej. Monitorowanie, odbiór zamówień z TikToka, integracja Discord i ogłoszenia są wyłączone.
2. W projekcie Google Cloud włącz YouTube Data API v3. Utwórz klucz ograniczony do tego API i adresu wyjściowego VPS. Zapisz go w ustawieniach studia. Wszystkie pokoje danego serwera korzystają z jego klucza. Bez niego zamówienia z linków, wyszukiwanie i import pozostają niedostępne. Dane o możliwości osadzenia i długości utworu pochodzą z videos.list.
3. Dla TikToka włącz monitorowanie i osobno przyjmowanie zamówień. W razie ograniczeń dostawcy dodaj własny klucz Euler Stream. Sprawdź stan w zakładkach Czat LIVE i Statystyki. Pomiar TikTok w milisekundach dotyczy zapytania o transmisję. Opóźnienie czatu pochodzi ze znacznika czasu komentarza i zależy od jego dokładności.
4. Przetestuj dodawanie tytułu i linku na stronie. Otwórz Pokoje i skopiuj zaproszenie. W razie potrzeby ustaw kod. Zmiana kodu lub unieważnienie zaproszenia odłącza gości. Katalog /listen pokazuje tylko publiczne pokoje. Głosowanie i limity gości są przypisane do przeglądarki, nie potwierdzają tożsamości osoby.
5. Odsłuch wymaga kliknięcia w każdej przeglądarce. Używaj przycisków studia i jego paska czasu do sterowania całym pokojem. Kontrolki w ramce YouTube działają lokalnie. Odtwarzacz może wymagać dodatkowego gestu, zgody lub logowania. Reklamy, ograniczenia regionalne i buforowanie mogą uniemożliwić synchronizację. Problemy pojedynczego słuchacza nie pomijają utworu u wszystkich.
6. W OBS lub TikTok LIVE Studio dodaj linki z Nakładek jako osobne źródła przeglądarkowe. Są bezgłośne. Dźwięk przechwyć raz z przeglądarki przeznaczonej na odsłuch, bez dublowania dźwięku pulpitu. Traktuj linki nakładek jak prywatne. Zmiana linków unieważnia stary komplet.
7. Dopiero po wyborze dedykowanego kanału włącz Discord. Integracja przyjmuje !sr, !play, opcjonalne same tytuły i linki oraz kolejka, co gra, pokój, !vote i !skip. Polecenie /malina-live jest rejestrowane na serwerze po włączeniu. Wyłączenie zatrzymuje obsługę i pozostawia zarejestrowaną komendę bez modyfikowania istniejących komend. Publiczna odpowiedź nigdy nie zawiera prywatnego zaproszenia. Głosowanie działa przy włączonej opcji. Moderatorów dodaje się przez ID w Moderacji. Ogłoszenia wymagają osobnego przełącznika.

## Działanie serwera

- Panel steruje zegarem i wysyła zdarzenia przez strumień HTTP (SSE w odpowiedzi na POST). Każdy odtwarzacz korzysta z YouTube IFrame Player API. Korekta po przekroczeniu 750 ms uwzględnia lokalny pomiar zegara. Serwer nie pobiera ani nie przesyła dźwięku.
- SQLite w katalogu stanu malina-web przechowuje pokoje, kolejki, historię do 100 utworów, konfigurację i zaszyfrowane klucze. Kopia zapasowa wymaga także pliku live.sqlite.key. Nie publikuj tych plików. Kod pokoju jest haszowany przez scrypt. Ostatnie 80 komentarzy pozostaje w pamięci. Zdarzenia czatu trafiają do nakładki wyłącznie przez jej poufny adres.
- Import obejmuje do 200 pozycji, do 20 playlist i 12 pokojów na serwer. Wyniki wyszukiwania mają 15 minut pamięci podręcznej. Metadane są odświeżane zbiorczo od 25. dnia i usuwane po 29 dniach bez odnowienia. Domyślny region to PL.
- Warstwa Discord działa w malina-commands i łączy się z panelem po /run/malina-live/panel.sock. Konfigurację pobiera co 10 sekund. Główny proces discord-bot nie wymaga restartu. Kod komend nie otrzymuje kluczy usług ani danych logowania panelu.
- Dostawca TikToka jest ładowany po włączeniu monitorowania. Zmiana adaptera wymaga obsługi statusu transmisji, znormalizowanych wydarzeń i zatrzymania połączenia. Obecna implementacja używa niezależnych klientów dla każdego profilu. Brak danych logowania TikToka. Przy braku transmisji kontrola następuje co minutę. Przy przerwie sieci rośnie odstęp między próbami. Limit dzienny skutkuje przerwą co najmniej godzinę.
- Identyfikator filmu i identyfikator zlecenia są rozdzielone. Historię, statystyki i przyszłe oceny można wiązać z tymi identyfikatorami. Oceny i rankingi nie są częścią tej wersji.

## Integracje i testy

[Publiczny katalog TikToka](https://developers.tiktok.com/) nie udostępnia uniwersalnego odczytu komentarzy LIVE po nazwie. [TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) jest nieoficjalnym klientem Node, zależnym od usług Euler. [TikTokLive w Pythonie](https://github.com/isaackogan/TikTokLive) wymagałby drugiego środowiska. [Euler WebSocket](https://www.eulerstream.com/pricing) i [TikTool](https://tik.tools/websocket) są alternatywami z osobnymi planami i limitami. Brak gwarancji stałej dostępności bez klucza. Nie wybrano planu płatnego.

[YouTube IFrame API](https://developers.google.com/youtube/iframe_api_reference) · [Wyszukiwanie](https://developers.google.com/youtube/v3/docs/search/list) · [Metadane](https://developers.google.com/youtube/v3/docs/videos) · [Zasady API](https://developers.google.com/youtube/terms/developer-policies)

Uruchom npm ci, następnie npm ci --prefix src/live/provider --ignore-scripts i npm run verify. Dostawca ma własny lockfile. Testy korzystają z izolowanego SQLite, symulacji czatu i odpowiedzi API. Test przeglądarkowy scripts/live-smoke.mjs korzysta z MALINA_TEST_CHROME, opcjonalnego MALINA_TEST_BROWSER_LIBS i pakietu puppeteer-core wskazanego przez MALINA_PUPPETEER. Test działa na pętli lokalnej z fikcyjnym OAuth. MALINA_TEST_REAL_IFRAME=1 próbuje otworzyć rzeczywistą ramkę z testowym filmem. Samo otwarcie ramki nie potwierdza odtwarzania dźwięku.

Wydanie korzysta ze skryptów panel-release.sh i commands-release.sh w trybach stage oraz activate na gałęzi malina/panel-preview. Pierwszy uruchamiaj dla panelu, drugi dla usługi komend. Przed aktywacją sprawdź stan obu wersji i zgodność identyfikatora Git. Nie kopiuj baz ani sekretów do katalogu wydania.
