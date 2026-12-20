# Malina • panel Discord

Node.js 22.18+ w linii 22, discord.js 14, SQLite i systemd. Wersja produkcyjna ma trzy niezależne procesy oraz proxy HTTPS. Konto WWW nie otrzymuje tokena bota. Kod źródłowy w tym repozytorium jest publiczny. Nie zapisuj sekretów, nazw prywatnych serwerów, danych użytkowników ani kopii bazy w Git.

## Wydanie podglądowe

[Bieżący rejestr odbioru](ACCEPTANCE.md) opisuje zakres, dowody testów i blokery. Panel działa z dotychczasowym gateway. Nowe moduły zapisują szkice tylko w bazie panelu. Dotychczasowe przyciski edycji Discorda zachowują swoje działanie. Uruchomienie gałęzi rozwojowej bota na serwerze produkcyjnym nie jest częścią wydania WWW.

## Logowanie

1. Otwórz panel lub użyj komendy `/malina` na swoim serwerze. Komenda wysyła prywatną odpowiedź z linkiem. Jedyną metodą logowania jest przycisk „Zaloguj przez Discord”.
2. Przy pierwszym uruchomieniu administrator VPS zapisuje Client Secret w `/var/lib/malina-web/oauth.secret` (właściciel malina-web, tryb 0600) i ustawia w Discord Developer Portal → OAuth2 → Redirects dokładny adres `PUBLIC_ORIGIN/auth/callback`. Po zmianie sekretu uruchom ponownie malina-dashboard. Gdy brakuje sekretu, logowanie pozostaje wyłączone.
3. Zakresy `identify guilds`, jednorazowy state powiązany z przeglądarką, wymiana kodu na serwerze, sesja do 30 dni z automatycznym odnowieniem OAuth. Sesje są szyfrowane w lokalnej bazie SQLite w prywatnym katalogu usługi panelu; klucz i baza nie trafiają do Git. Cookie zawiera wyłącznie losowy identyfikator. Wylogowanie usuwa sesję i unieważnia autoryzację Discord. Na liście są tylko wspólne serwery użytkownika i bota, na których użytkownik jest właścicielem lub ma Administrator. Samo Zarządzanie serwerem nie wystarczy do oglądania danych prywatnych kanałów.
4. Malina sprawdza członkostwo i uprawnienia na żywo. Operacje zmieniające stan wymagają zgodnego Origin, sesji oraz tokena CSRF. Nie włączaj logowania treści żądań ani parametrów callbacku w proxy.

## Moduły

- Przegląd serwera odświeża pamięć co 5 minut. Zbiera nazwy, tematy i uprawnienia kanałów, role i liczbę osób bez historii wiadomości i listy członków. Pozostałe moduły są domyślnie wyłączone.
- Zdarzenia zapisują tworzenie i usuwanie ról i kanałów. Dziennik panelu przechowuje do 250 pozycji na serwer, wyświetla 50. Obejmuje ID administratora, rodzaj operacji, cel i czas, bez treści ogłoszeń.
- Ogłoszenia i edycja kanałów wymagają aktywnego przeglądu. Można wysłać tekst bez pingów i podglądów linków lub zmienić temat i tryb powolny zwykłego kanału tekstowego. Bez nadawania ról, banowania i usuwania kanałów.
- Bot potrzebuje tylko intentu Guilds. Przydziel mu widoczność potrzebnych kanałów, a na wybranych kanałach nadawaj odpowiednio Send Messages lub Manage Channels. Administrator jest zbędny. Instalacja serwerowa wymaga bot i applications.commands.
- Nowy moduł wymaga wpisu w `src/modules/manifest.json` i pliku JS o tej samej nazwie. Harmonogram używa `intervalMs` i eksportu `run`, zdarzenia `kind: event` i `event`, operacje `kind: action` i `action`. Nowe akcje wymagają dodania kontrolowanej trasy i uprawnień w rdzeniu. Importy bez skutków ubocznych. Moduły są zaufanym kodem bota, uruchamianym w jego procesie.
- Baza `/var/lib/malina-bot/data/malina.sqlite` ma wersjonowany schemat i kopie z ostatnich 7 dni w katalogu backups. Kopie lokalne nie chronią przed utratą VPS. Odtwarzaj przy zatrzymanym bocie, zachowując starą bazę wraz z WAL i SHM.

## Wdrożenie i utrzymanie

Testy bez Discorda na Linuksie: `npm ci --ignore-scripts && npm run verify`. Lokalne uruchomienie bota: skopiuj .env.example do prywatnego .env, uzupełnij token i użyj `npm start`. Panel wymaga osobnego procesu z PUBLIC_ORIGIN (HTTPS), DISCORD_CLIENT_ID, wspólnym MALINA_SOCKET i proxy kończącym TLS. Przykład w deploy/Caddyfile wymaga podstawienia MALINA_DOMAIN. Panel nasłuchuje na 127.0.0.1:8787. Proxy nadpisuje X-Real-IP. Nie wystawiaj portu 8787.

Jednostki w deploy/ używają kont malina-bot, malina-web i malina-build, a gniazdo uniksowe jest dostępne w grupie malina-ipc. Środowisko publiczne w /etc/malina/public.env zawiera wyłącznie PUBLIC_ORIGIN oraz DISCORD_CLIENT_ID. systemd przekazuje botowi jego lokalny plik .env przez LoadCredential. Plik .env musi zawierać tylko token bota. Node i npm znajdują się w /usr/local/lib/malina. Caddy jest osobną usługą z automatycznym TLS.

Timer co ok. minutę pobiera main z publicznego repo bez kluczy SSH. Zaufany commit rdzenia jest zapisany przez administratora w /etc/malina/core. Tylko zmiany web/, src/modules/, test/ i README.md przechodzą automatycznie po testach. Aktywacja przez atomowy symlink /srv/malina/active. Moduły odświeżają się co 10 s bez restartu gateway. Zmiany rdzenia, bibliotek, jednostek i skryptów wymagają weryfikacji, aktualizacji punktu odniesienia i kontrolowanego restartu odpowiednich usług. Chroń main i konto GitHub przed nieautoryzowanym dostępem.

Diagnostyka: `systemctl status discord-bot malina-dashboard malina-deploy.timer malina-https` i `journalctl -u malina-deploy`. Przy wycofaniu zatrzymaj timer, sprawdź zgodność schematu, przełącz active na zweryfikowane poprzednie wydanie i w razie zmiany rdzenia uruchom ponownie obie usługi. Przywróć odpowiedni punkt odniesienia przed wznowieniem timera.

## Warsztat administracji Discordem

Panel pokazuje kategorie i kanały z zachowaniem hierarchii i pozycji Discorda, wraz z filtrami, wyszukiwaniem i inspektorem wybranego elementu. Sekcje mają postacie przewodników z Helltakera; źródła grafik są w web/assets/SOURCES.md.

Po włączeniu odpowiednich modułów administrator może tworzyć kategorie oraz kanały tekstowe/głosowe, zmieniać ich nazwy i ustawienia, przenosić je bez kopiowania uprawnień, zmieniać kolejność, tworzyć role bez dodatkowych uprawnień, zmieniać wygląd zwykłych ról i edytować podstawowe ustawienia serwera. Panel nie usuwa kanałów ani ról i nie zmienia nadanych uprawnień. Każda operacja jest sprawdzana po stronie bota i odnotowywana w historii; konflikty bieżących wartości są odrzucane. Moduły zapisu są domyślnie wyłączone. Testy korzystają z atrap Discorda i nie modyfikują prawdziwego serwera.

## Rozwój

Zakres gałęzi rozwojowej i niewykonane punkty: [ROADMAP.md](ROADMAP.md). Nie jest to wydanie produkcyjne.

## Wizytówki Genshin i aktualizacje Enka.Network

W kanale UID można wpisać numer lub „Pokaż profil” i numer. Karta pokazuje publiczne postacie w kolejności z gry. Lista pod kartą otwiera szczegóły wybranego buildu wyłącznie osobie, która jej użyła. Sam podgląd nie zmienia zapisanego UID. Przycisk „To moje konto” zapisuje UID autora zapytania. Wpisanie cudzego UID nie potwierdza własności konta.

Usługa komend i panel sprawdzają [katalog Enka.Network](https://github.com/EnkaNetwork/API-docs/tree/master/store/gi) przy starcie i co godzinę. Po wykryciu brakującej postaci, broni lub zestawu sprawdzają go dodatkowo, najwyżej raz na pięć minut. Pobierają wyłącznie publiczne dane gry. Katalog nie otrzymuje UID ani tekstu z czatu. Profile publiczne są pobierane osobno z Enka.Network i buforowane w pamięci na 1–10 minut.

Każda usługa trzyma własny plik `enka-gi-v1.json` w katalogu stanu. Po pobraniu i sprawdzeniu spójności danych nowa wersja zastępuje poprzednią. Przy problemach z siecią pozostaje ostatni działający katalog, a przy pierwszym uruchomieniu dostępna jest kopia startowa z repozytorium. Ponowna próba nastąpi po pięciu minutach. Panel w sekcji **Interakcje** pokazuje ostatnie sprawdzenie katalogu WWW. W dziennikach obu usług wpisy zaczynają się od `Enka GI`.

Aktualizacje gry nie wymagają wdrożenia bota. Skrypt `node scripts/update-enka.mjs` służy wyłącznie do odświeżenia kopii startowej w repozytorium. Testy `node --test test/enka.test.js` symulują nową wersję gry, awarię, ponowne uruchomienie i równoczesne odczyty.

## Rozszerzenie dla streamera

Zakres, ograniczenia i konfiguracja: [CREATOR.md](CREATOR.md).

## Migracja botów (gałąź rozwojowa)

[Plan migracji](MIGRATION.md) — szkice bez zmian Discorda, wykryte funkcje, warunki odbioru. Test przeglądarkowy: `MALINA_TEST_CHROME=/path/to/chrome-headless-shell node scripts/preview-smoke.mjs` (opcjonalnie MALINA_TEST_BROWSER_LIBS). Test używa wyłącznie lokalnego fikcyjnego API.
