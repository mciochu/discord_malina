# Malina — pełna mapa rozwoju

Aktualne stany zawiera [rejestr odbioru](ACCEPTANCE.md). Poniższe zestawienie przedstawia wcześniejszy etap prac.

Status: gałąź rozwojowa `malina/full-roadmap`, nie wydanie produkcyjne.
Podstawa: `5f7067b` (trwałe sesje OAuth). Nie wolno scalać z main ani przełączać produkcji przed przeglądem i akceptacją wszystkich braków. Zmiany bazy v2 nie są zgodne wstecz z rdzeniem v1.

## Fundament i administracja

| Punkt audytu | Stan gałęzi | Warunek odbioru / ograniczenie |
|---|---|---|
| Trwałe logowanie | kod + testy | test OAuth na odrębnym środowisku, restart panelu, sesja po restarcie |
| Kopie poza VPS | kod AES-GCM, weryfikacja SQLite i odtworzenie do nowego pliku | skonfigurować rzeczywiście niezależny nośnik, prywatny klucz 32 B, dostęp systemd, test odtworzenia; nic nie zostało wysłane |
| Podgląd zmian | podgląd pól przed zatwierdzeniem | brak jednolitego dry-run po stronie bota dla wszystkich operacji |
| Audyt uprawnień | ocena ryzyka ról, alert reguły | rozszerzyć o efektywne uprawnienia członków i wszystkich nadpisań |
| Cofanie zmian | bezpieczne zmiany pól, macierz uprawnień, weryfikacja konfliktów | nie obejmuje usuwania, banów, wiadomości, całych operacji wieloetapowych |
| Drag & drop kanałów | kod UI + backend | rzeczywisty test przeglądarkowy i Discorda |
| Edytor uprawnień | zwykłe role, nadpisania kanałów, lista bezpiecznych flag | nie udostępnia eskalacji administratora ani uprawnień krytycznych |
| Zarządzanie członkami | lookup po ID, zwykłe role, role tymczasowe | pełna lista i wyszukiwanie po nazwie wymagają dalszego rozwoju |
| Historia | 5000 wpisów/serwer, stronicowanie, wyszukiwanie, eksport JSON, 50 ostatnich wpisów natywnego audit log | pełne testy API i UX |
| Struktura Discorda | lokalne kopie metadanych z nadpisaniami, eksport JSON | brak pełnego przywracania/importu struktur |
| Monitoring | uptime, ping, RSS, status modułów, alerty kopii | brak pełnych metryk historycznych, wykresów i alertów awarii modułów |
| Kolejka | trwałe ogłoszenia, zmiany kanałów, szablony, wygaśnięcie ról | Discord nie zapewnia transakcyjności; brak kolejki dla wszystkich rodzajów operacji |
| Szablony | 3 gotowe układy, podgląd, kolejka, kontrola kolizji | brak tworzenia dowolnych szablonów i pełnego importu |
| Edycja masowa | slowmode do 20 kanałów, weryfikacja konfliktów | brak edycji masowej pozostałych pól i ról |
| Edytor całego Discorda | tworzenie, edycja, przesuwanie podstawowych kanałów, ról, ustawień | niepełna obsługa wszystkich typów obiektów, usuwania i ustawień Discorda |
| Tymczasowe kanały | kod oparty o VoiceStateUpdate, kopia nadpisań, sprzątanie tylko własnych pustych pokoi | konieczny test na izolowanym serwerze Discord i weryfikacja uprawnień |
| Samodzielny wybór ról | /rola oraz panele przycisków z allowlistą i kontrolą hierarchii | brak rozwijanych menu; test Discorda |
| Ogłoszenia | tekst i konstruktor embedów | test rzeczywistej publikacji i podglądu wizualnego |
| Zaplanowane ogłoszenia | trwała kolejka, kontrola uprawnień, bez pingów | nie ponawia niepewnej wysyłki |
| Powitania | szkice powitań, pożegnań, boostów, embedy, role startowe, weryfikacja emoji/przyciskiem | Guild Members Intent, hierarchia ról, test Discorda |
| Zgłoszenia | /zgloszenie, prywatny kanał i zamknięcie bez kasowania | rzeczywisty test izolacji uprawnień; brak przypisywania opiekunów i panelu ticketów |
| Role tymczasowe | kolejka wygaśnięcia, odzyskanie po restarcie, ponowienia | ręczna zmiana tej samej roli w Discordzie może kolidować, potrzebny test |
| Emoji | NIE | import, zarządzanie i uprawnienia |
| Ankiety | trwałe ankiety, głosy, wyniki przez /tawerna | brak natywnych polli i publicznych przycisków |
| Harmonogram wydarzeń | tygodniowe reguły i zaplanowane ogłoszenia | brak natywnych Discord Scheduled Events |
| AutoMod | szkic, przygotowanie wyłączonej reguły słów/wzmianek, odczyt i aktywacja własnych reguł | test Discorda i pozostałe typy reguł |
| Ochrona przed raidem | alert ryzyka uprawnień i próg dołączeń w oknie czasowym | pełna analiza wzorców i testy integracyjne |

## Rozrywka

| Punkt | Stan |
|---|---|
| Sąd piekielny | NIE |
| Koło chaosu | losowe dobrowolne zadania |
| Piekielna ruletka | losowe fikcyjne nagrody, bez realnych środków |
| Cytaty legend | dobrowolne własne cytaty, usuwanie przez autora |
| Księga przypałów | NIE (oddzielny moduł) |
| Losowanie ofiary | częściowo: zadania dla ochotnika, bez losowego wskazywania innych |
| Podatek Lucifer | NIE |
| Kawa Pandemoniki | losowe dialogi |
| Pojedynki | dobrowolne parowanie i losowy wynik; brak turowej walki |
| Pakt z diabłem | dzienne wyzwanie; brak zaliczania i tygodniowych zadań |
| Polowanie na demony / boss | wspólny boss, HP, ataki z cooldownem |
| Wybory dyktatora | można zorganizować ankietą; brak osobnego cyklu |
| Bingo Discorda | NIE |
| Wyrocznia | losowe odpowiedzi |
| Piekielne kasyno | tylko bezpłatne losowania, bez realnej waluty; brak osobnych minigier |
| Tryb świąteczny | NIE |
| Pojedynek na memy | NIE |
| Losowanie gry | gotowe losowanie z listy |
| Osiągnięcia | NIE; bez automatycznego śledzenia rozmów |
| Ekonomia | fikcyjne monety, XP, poziomy, dzienne nagrody, paczki, osiem kart, kolekcja, dobrowolny ranking, usuwanie profilu |
| Ekwipunek, sklep, rynek, tytuły, sezony, kosmetyki | częściowo: ekwipunek, konfigurowalny sklep kosmetyczny, kolekcje i polowania; brak rynku, sezonów i tytułów |
| Żyjąca tawerna | dialogi postaci, reguły zdarzeń i tygodniowe ogłoszenia | brak pełnej symulacji nastrojów, relacji i harmonogramów postaci |

## Loremaster i Gaming

| Punkt | Stan |
|---|---|
| Zdarzenie → warunek → akcja | kreator reguł tygodniowych, wzrost ryzyka roli, nowy członek (opcjonalny intent), udane/nieudane kopie; wysyłka lub dziennik |
| Nadawanie ról, sprzątanie pokoju i inne automatyzacje | część funkcji jako osobne wyspecjalizowane moduły, nie dowolne akcje kreatora |
| LFG | tworzenie, lista, dołączenie, automatyczne wygasanie |
| Statusy serwerów gier | NIE |
| Losowanie drużyn | NIE |
| Turnieje | NIE |
| Kalendarz premier i aktualizacji gier | NIE |
| Biblioteka modów | NIE |
| Profile gamingowe | częściowo: profile ekonomii i LFG; brak preferencji gamingowych |
| Głosowanie na grę | ankieta i losowanie z listy |
| Statystyki wspólnego grania | NIE |

## UI i wydanie

Dodano sekcje Archiwum, Laboratorium, Moderacja, Tawerna, Gaming i Społeczność. Wykorzystują dotychczasowe grafiki. Beelzebub, Modeus i Zdrada nie mają jeszcze odrębnych grafik ani działów. Potrzebny pełny test responsywności i dostępności.

Nowe moduły są domyślnie wyłączone. Zachowano OAuth, konta systemd, rozdzielenie tokena bota od panelu, kontrolę CSRF/Origin, bieżące uprawnienia i izolację serwerów. Testy korzystają z atrap oraz tymczasowych baz, nie zmieniają prawdziwego Discorda.

### Konfiguracja kopii

Opcjonalnie `MALINA_BACKUP_TARGET` (zamontowany niezależny system plików) i `MALINA_BACKUP_KEY_PATH` (prywatny plik 0600, 32 losowe bajty). Docelowy system plików musi mieć inny numer urządzenia; samo to nie gwarantuje fizycznej niezależności, administrator musi zweryfikować miejsce kopii. Serwis systemd wymaga jawnego uprawnienia zapisu do celu. Klucz trzymać oddzielnie. Narzędzie `node src/backup-export.js export SOURCE DESTINATION KEY` eksportuje ukończony datowany snapshot; `restore SOURCE NEW_FILE KEY` nie nadpisuje pliku i sprawdza SQLite. Nie uruchamiać odtwarzania na żywej bazie.

### Warunki wydania

- Wszystkie pozycje audytu doprowadzone do zaakceptowanego zakresu, bez fikcyjnego oznaczania jako gotowe.
- Pełne testy automatyczne, przeglądarkowe, integracyjne na izolowanym Discordzie, weryfikacja restartów, uprawnień i kolejek.
- Test migracji i odtwarzania, aktualny backup przed migracją. Powrót do rdzenia v1 wymaga odtworzenia kopii v1, nie samej zmiany symlinka.
- Zatwierdzony punkt odniesienia rdzenia i kontrolowany restart dopiero przy wydaniu całości.

## Zastępowanie botów

Szczegółowy audyt, pokrycie funkcji i warunki migracji: [MIGRATION.md](MIGRATION.md).
