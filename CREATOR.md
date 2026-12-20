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

### Tryb samych komend na żywym serwerze
Osobna usługa command-only uruchamia wyłącznie /genshin i /stream w jawnie wskazanej gildii. Nie rejestruje innych komend, nie przetwarza wiadomości, nie wykonuje harmonogramów ani akcji na kanałach. Odpowiedzi są prywatne. Ma własną bazę SQLite; szkice WWW nie są stosowane, a zarządzanie studiem jest domyślnie dostępne administratorom. Danych komend nie należy jeszcze traktować jako zsynchronizowanych z panelem. Przed pełnym przełączeniem bota konieczne jest zatrzymanie usługi i migracja danych.

### Centrum Genshin na kanałach
Mapowanie siedmiu kanałów jest jawne w web/genshin-channels.js. Skrypt genshin-guides.mjs plan/apply dodaje instrukcje i opisy tylko w tej kategorii (nie nadpisuje innych opisów). /genshin menu oraz przyciski nie wymagają Message Content Intent. FLEX i rekrutacje są publiczne tylko po wyraźnym wywołaniu w odpowiednim kanale. Pozostałe odpowiedzi są prywatne. Nie ma automatycznego publikowania kodów ani aktualności; wpisanie samego numeru UID w wiadomości nie jest przechwytywane. Rekrutacje trwają 6 godzin, nie są automatycznie usuwane z kanału.

### Quiz społecznościowy i szybkie przyciski
Quiz dnia otwiera jedną wspólną kartę na kanale Genshin, tylko na żądanie. Odpowiedzi przez przyciski albo wiadomości 1/2/3 lub A/B/C w pierwszych 15 minutach; odpowiedź na kartę jest dostępna do końca dnia UTC. Bot przetwarza tylko takie odpowiedzi w wyznaczonym kanale, nie przechowuje treści rozmów. Karta aktualizuje listę uczestników bez pingów. Wynik osobisty i ranking są dostępne przez przyciski, bez dodatkowych postów. Publiczne wyszukiwanie postaci i losowanie drużyny działa na kanale Genshin. Pozostałe kanały zachowują poprzednie zachowanie, bez automatycznych publikacji.

### Rozbudowane centrum Genshin
- Paszport (/genshin paszport) przechowuje UID, opcjonalny deklarowany region i poziom świata. Na kanale UID dokładny numer wywołuje jednorazowe potwierdzenie ważne 10 minut; tylko autor może zapisać numer. Nie potwierdza to własności konta. Prywatne dane i wyniki można usunąć; opublikowane wcześniej karty i wiadomości użytkownika mogą pozostać na Discordzie.
- Pomoc i co-op korzystają z formularza celu, regionu, poziomu świata oraz limitu 2–4 osób. Nie wymaga UID ani wcześniejszej konfiguracji. Tylko cel jest wymagany, limit domyślnie 4; region i poziom świata opcjonalne. Znana różnica regionów blokuje dołączenie, poziom świata jest informacją dla graczy. Nie sprawdza dostępu do gry ani blokad fabularnych. Publiczne karty powstają tylko w odpowiednim kanale. Lista linkuje do kart, a wygasłe karty nie przyjmują zgłoszeń.
- FLEX pokazuje osobno broń i artefakty, statystyki główne, substaty, konstelacje, dostępne poziomy umiejętności oraz CV substatów (2×CR+CD). Nie jest to ocena jakości buildu ani DPS.
- Kody oraz kalendarz (/genshin wydarzenia) mają ręczny zapis/usuwanie przez administratora, z oficjalnym źródłem i datą ISO z offsetem. Nie ma automatycznego pobierania lub publikowania, ani potwierdzania skuteczności kodu. Dane są w bazie usługi komend, nie w szkicach WWW.

Zasada UX: żadnych nowych funkcji tylko dla zwiększania ich liczby. Najczęstsze działania bez komendy, jedno krótkie okno maksymalnie, opcjonalne dane zapamiętywane. Zarządzanie kodami i wydarzeniami jest widoczne wyłącznie dla administratorów w prywatnym wyniku. Nie dodawać obowiązkowej rejestracji do funkcji niezwiązanych z profilem gry.

### Naturalne wyszukiwanie UID
Wpisanie numeru na kanale UID wyświetla publiczną wizytówkę z Enka.Network (nick, AR, poziom świata, osiągnięcia i dostępne postacie). Nie zmienia zapisanych danych. Przycisk „To moje konto” pod wynikiem jest dostępny dla autora zapytania przez 10 minut; dopiero kliknięcie zapisuje UID. Nie jest to weryfikacja własności konta. Błąd pobierania nie tworzy powiązania. Dotychczas zapisany UID pozostaje przy wyszukiwaniu innych profili.
