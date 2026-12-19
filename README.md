# Malina • panel Discord

Node.js 22.18+ w linii 22, discord.js 14, SQLite i systemd. Wersja produkcyjna ma trzy niezależne procesy oraz proxy HTTPS. Konto WWW nie otrzymuje tokena bota. Kod źródłowy w tym repozytorium jest publiczny. Nie zapisuj sekretów, nazw prywatnych serwerów, danych użytkowników ani kopii bazy w Git.

## Logowanie

1. Na serwerze z zainstalowaną Maliną wywołaj `/malina`. Tylko właściciel lub administrator serwera dostaje prywatną odpowiedź z kodem. Wpisz go na stronie HTTPS wskazanej w odpowiedzi. Jest jednorazowy przez 90 s, kolejny unieważnia poprzedni. Sesja kodowa obejmuje jeden serwer i wygasa po 20 minutach.
2. Aby uruchomić OAuth2, dodaj w Discord Developer Portal → OAuth2 → Redirects dokładny adres `PUBLIC_ORIGIN/auth/callback`. Właściciel **aplikacji** zalogowany kodem może w ciągu 5 minut wpisać Client Secret w panelu. Panel sprawdza sekret w Discordzie i zapisuje go raz w `/var/lib/malina-web/oauth.secret` z prawami 0600. Nie wpisuj tu tokena bota. Rotacja wymaga interwencji na VPS, wymiany sekretu i restartu samego panelu.
3. Po wylogowaniu wybierz „Zaloguj przez Discord”. Zakresy `identify guilds`, jednorazowy state powiązany z przeglądarką, wymiana kodu na serwerze, sesja do 60 minut. Token OAuth jest wyłącznie w pamięci. Podczas wylogowania sesja jest usuwana i panel próbuje unieważnić token. Na liście są tylko wspólne serwery użytkownika i bota, na których użytkownik jest właścicielem lub ma Administrator. Samo Zarządzanie serwerem nie wystarczy do oglądania danych prywatnych kanałów.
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
