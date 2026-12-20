# Malina • rejestr odbioru

Stan gałęzi podglądowej z 20 grudnia 2026 r. To jest bieżąca lista odbioru. ROADMAP.md opisuje wcześniejszy stan kodu. Każdy punkt, dla którego brakuje potwierdzenia na izolowanym serwerze, pozostaje otwarty. Brak dowodu użycia funkcji nie oznacza braku użycia.

## Granica wydania

- Panel korzysta z istniejącego mostu i uwierzytelnienia Discord OAuth. Zapis konfiguracji dotyczy osobnej bazy WWW. Ostatnie trzy wcześniejsze wersje każdego szkicu można wczytać do edytora. Ponowny zapis tworzy nową wersję.
- Dotychczasowe kontrolki serwera zachowują swoje działanie na Discordzie. Odróżniaj je od sekcji oznaczonych Discord OFF. Przeciąganie w widoku kanałów przygotowuje plan, a dotychczasowe jawne polecenia w edytorze pozostają operacjami rzeczywistymi.
- 24 pozycje manifestu obejmują 7 dotychczasowych typów operacji i 17 rozszerzeń. 34 formularze WWW obejmują również osobne narzędzia. Ta liczba nie stanowi miary ukończenia.
- Publiczne dane Enka i katalog nazw są pobierane wyłącznie na żądanie użytkownika. Próby wydarzeń, zgłoszeń, rynku, głosowania i RPG działają lokalnie. Odświeżenie czyści stan próby. Dane próby nie trafiają do profili Discord.
- Kod nowych operacji gateway nie został wydany na produkcję. Nie ma ścieżki publikowania szkicu ani aktywacji rozszerzeń przez ten panel.

## Jak odtwarzać testy

Polecenie `npm run verify` sprawdza składnię i uruchamia testy. Do testu interfejsu ustaw `MALINA_TEST_CHROME` na ścieżkę do Chromium i opcjonalnie `MALINA_TEST_BROWSER_LIBS`. Polecenie `node scripts/preview-smoke.mjs` uruchamia lokalny serwer z danymi syntetycznymi. Nie wymaga tokena. Kontroluje menu, zapis, ponowny odczyt, rozmiary ekranu, wybrane działania i listę żądań. `scripts/replacement-browser-smoke.mjs` dotyczy wcześniejszego interfejsu rozwojowego.

W tabelach skrót testu wskazuje plik w katalogu test z rozszerzeniem .test.js. „Widok” oznacza sprawdzony formularz lub prezentację. „Próba” oznacza działanie lokalne na danych przykładowych. „Kod” wskazuje implementację poza aktywnym wydaniem Discord. Zakres po prawej pozostaje otwarty, także gdy istnieje częściowa implementacja.

[Katalog modułów i formularzy](MODULES.md) zawiera odnośniki do kodu i testów oraz zakresy uprawnień. Generuje go `node scripts/catalog.mjs`.

## Fundament i bezpieczeństwo

| Wymaganie | Stan i dowód | Braki lub warunek |
|---|---|---|
| P0.1 Separacja WWW od gateway | src/scope.js, dashboard.js, preview.js, index.js, command-scope.js, module-host.js, scheduler.js. Testy security, preview, launch, commands | Test docelowej sesji właściciela, audyt przed jakąkolwiek aktywacją |
| P0.1 Szkice | Osobny SQLite, walidacja identyfikatorów i typów, kontrola wersji, historia. Testy preview, lab, security | Docelowe mapowanie szkiców na aktywne konfiguracje per funkcja |
| P0.2 OAuth | Szyfrowane sesje do 30 dni. Testy security obejmują ponowne otwarcie bazy, odnowienie oraz odwołanie dostępu na atrapach | Rzeczywiste logowanie, upływ ważności, restart i cofnięcie zgody na koncie testowym |
| P0.2 Odzyskiwanie | scripts/restore-rehearsal.mjs, test leases. Weryfikacja integralności, odtworzenie i porównanie wszystkich rekordów historii oraz modułów w kopii v1 → v2 | Prywatna kopia produkcyjna i niezależny nośnik, retencja, test pełnego odtworzenia. Nie zastępuj v1 plikiem v2 |
| P0.2 Kolejka | src/store.js, scheduler.js. Testy suite i suite2. Stan niepotwierdzonych publikacji, blokada ponawiania w ciemno | Pełna kontrola konfliktów wieloetapowych, logi i ponowne próby po limitach dostawców |
| Telemetria | Widok Bezpieczeństwo, próbki pamięci i miejsca na dysku WWW co 5 min, maksymalnie 24 godziny w RAM | Historia między restartami, zewnętrzne alarmy i statusy dostawców |
| Prywatność | Szkice autorów z tego samego serwera, kontrole OAuth i aktualnego administratora w moście. CSV i JSON czyta przeglądarka. Testy security, lab | Pełny eksport i usuwanie wszystkich powiązań gracza, przegląd retencji logów |
| P0.3 Migracja | MIGRATION.md, narzędzie porównania siedmiu integracji i walidacja CSV. Testy lab, replacement | Eksport konfiguracji, potwierdzenie faktycznie używanych funkcji, hierarchii i zgód. Brak masowego importu, wyłączania botów lub korekt uprawnień |

## Administracja i automatyzacja

| Moduł | Obecny zakres i testy | Otwarte |
|---|---|---|
| inventory | Widok kategorii i kanałów, pozycje, role, próba flag. inventory, management, preview | Pełne nadpisania i integracje z nowego gateway, prywatne wątki i wydajność |
| changes | Historia, lokalne filtry i eksport ostatnich wpisów. operations, suite | Dłuższa paginacja i przypisanie aktora na podstawie dziennika Discorda |
| announcements | Istniejący tekst, oddzielny widok embeda z kolorem, stopką i terminem. operations, preview | Obrazy w CSP, dokładne formatowanie i testy wysyłki |
| channels | Istniejąca edycja, plan forum, tagów, sceny i wątków. management, preview | Kompletny edytor istniejących wątków i zapis pozostałych typów |
| structure | Istniejący edytor, przeciąganie do szkicu, analiza usunięcia. management, preview | Testy przeciągania i synchronizacji nadpisań na serwerze testowym. Brak usuwania |
| roles | Widok kolejności i konfliktów oraz oznaczanie chronionych ról. management, preview | Aktualna pełna hierarchia, kolory złożone, potwierdzone operacje kolejności i usuwania |
| settings | Istniejący podstawowy edytor i propozycje ustawień społeczności. management, preview | Obsługa wymagań Community i pełna aktualna konfiguracja |
| automation | Obliczenia strefowe, przypadki DST i powtarzanie. preview, suite2 | Trwałe cykle, kontrola anulowania i wznowień wszystkich zadań |
| archive | Eksport układu i porównanie obiektów w lokalnym JSON. preview | Odtwarzanie częściowe, mapowanie nowych ID i synchronizacja uprawnień |
| moderation | Próba przebiegu sprawy, rozpatrzenie przez innego opiekuna. adventure, suite | Historia spraw, celowane czyszczenie, powiązanie z AutoMod i prawdziwe sankcje testowe |
| permissions | Obliczenia ról i nadpisań, jawne ostrzeżenie o niepełnych danych. preview | Produkcyjny most nie zwraca nadpisań. Brak wyniku dla rzeczywistego konkretnego członka |
| members | Kod przydziałów czasowych, kontrola własności, regrant i błędy sieci. leases, suite2 | Wyszukiwanie członków po nazwie i masowe zmiany, weryfikacja ViewAuditLog, opóźnienie zdarzeń i członkostwo |
| servertools | Próba zgłoszeń i rezerwacji, kod kontroli własności pokoju i ponowna kontrola przed usunięciem. adventure, leases | Integracja opiekunów i uprawnień prywatnych ticketów, sprawdzenie wyścigów na izolowanym głosie |
| bulk | Widok prefiksu i slowmode do 20 kanałów. preview, suite | Więcej pól ról, odtworzenie częściowe przy konflikcie |
| templates | Własny wzór kategorii i kanałów, import i eksport bez zapisu na Discord. preview, suite2 | Mapowanie ról i nadpisań, odtwarzanie po konflikcie |
| rules | Zdarzenia, warunki i skutki w edytorze, lokalna próba warunku. suite2, preview | Podłączenie wszystkich źródeł i bezpiecznych skutków, trwałe ograniczenia częstotliwości |
| onboarding | Podgląd powitań, pożegnań, ulepszeń, wyboru ról i weryfikacji. replacement, preview | Test przycisków, reakcji, menu, hierarchii i membership screening na serwerze testowym |
| activity | Ustawienia XP, progów, logów i alertów, kontrola sald. replacement, lab | Automatyczne zakończenie sprawdzone na atrapach w commands. Pozostają import, agregaty i testy na izolowanym serwerze |
| automod | Lokalna próba słów, wzmianek, serii wiadomości i linków. preview | Odczyt rzeczywistych reguł i konfliktów, pozostałe filtry oraz wyjątki |
| Dodatki | Kontrola obrazka emoji, zapisy z rezerwą, ankieta z wycofaniem głosu i zamknięciem, konkurs. adventure, smoke | Natywne wydarzenia, emoji i ankiety oraz przypomnienia opt-in na serwerze testowym |

## Twórca, gra i społeczność

| Punkt | Zakres i dowód | Otwarte |
|---|---|---|
| stream-studio • LIVE | Próba stanów i zmian pokoju. Kod deduplikacji, ochrona przed starym pokojem, bufor ponad 50 głosów, rosnący odstęp ponowień. creator, replacement, lab | TikFinity u twórcy, potwierdzone zdarzenia końca, ciągłość po awarii komputera. Cisza oznacza stan nieznany |
| Filmy | src/sources.js, adapter Display API z pierwszą synchronizacją, paginacją, limitem i deduplikacją. lab | Zgoda twórcy i właściwy zakres OAuth video.list, przechowywanie i odnowienie autoryzacji, harmonogram, akceptacja i wysyłka |
| Czat | Próba pytań za zgodą, akceptacja, odrzucanie i wygaszanie. lab | Rzeczywiste pytania, moderacja, informacja dla widzów i limity. Brak archiwizacji czatu i odpowiedzi na TikToku |
| Studio i OBS | Lokalne pomiary, wykres, eksport markerów, ręczna nakładka pełnoekranowa, wybory widzów. lab, smoke | Automatyczna nakładka bez sesji administracyjnej, historia i podsumowania po transmisji |
| Wyzwania LIVE | Ustawienia scenariuszy, próbne głosowanie, losowanie z list i bingo. lab, adventure | Pełne reguły każdego scenariusza, kolejka UID i cykl LIVE → wydarzenie → kolejny LIVE |
| genshin • gracz | Enka, nazwy angielskie, ekwipunek, porównanie statystyk. creator, lab, security | Test z udostępnionym UID, grafiki z prawami, zapis składów i dobrowolny katalog |
| Encyklopedia | Aktualizowany katalog postaci z filtrem nazwy, żywiołu i typu broni. lab | Materiały, pełne dane broni, talentów, artefaktów i poradniki po polsku |
| Kody i wiadomości | Osobne pola, walidacja źródeł i kodu z podanej strony oficjalnej w adapterze, stan do sprawdzenia. lab | Stabilne wykrywanie wpisów, deduplikacja między cyklami, aktualności, bannery, urodziny, przypomnienia i osobna moderacja spoilerów |
| Terminy i kalkulatory | Ręczne parametry żywicy, progu i braków materiałowych, terminy wydarzeń. lab, preview | Aktualizacja zasad dla każdego bannera i wersji gry, resety i zapisy na alerty |
| Co-op | Próba dopasowania celu, poziomu świata, regionu i limitu. smoke | Zgody na katalog UID, pełne zapisy i konkursy buildów |
| music | Kod odczytu Last.fm i audio lokalnego, próba sterowania listą. replacement, adventure | Klucz dostawcy, biblioteka, test głosowy z DAVE i ranking publicznych profili |
| economy | Rynek ofert, kontrola ceny i salda, transakcja SQLite na wspólnych profilach. adventure, replacement | Interfejs obrotu z uwierzytelnieniem graczy, dziennik transakcji i zgody na import |
| RPG | Wyprawa, odbiór nagrody, żywioł, rozwój, domena, boss, walka turowa, broń, artefakt, karty, odznaki i tytuł. adventure | Gildie, grupowe wyprawy i raidy, rozbudowane rzemiosło, turnieje i sezony, kosmetyki, balans |
| community • zabawy | Losowanie uczestnika i wyzwania, plansza bingo, ankiety, próbne wybory, harmonogram tygodniowy. lab, adventure | Sąd i werdykty, zadania tygodniowe, narracja tekstowa, przepowiednie i dialogi, fikcyjne wybory, okazje sezonowe |
| Pamiątki i konkursy | Kod cytatów, próbne losowanie, widoki konkursów. suite, smoke | Zgoda osoby cytowanej, księga wspomnień i wyszukiwanie, memy, momenty, nagrody miesiąca, głosowanie rundowe i moderacja |
| Quizy i gry | Kod podstawowych quizów, kolekcji i pojedynków. creator, replacement | Większa baza, zagadki dnia, odgadywanie utworów z legalnych materiałów, mechanika grupowa i statystyki sezonowe |
| Gaming | Podział zespołów według podanych ocen, pierwsza runda, rozpiska ligi. lab, adventure, smoke | Monitorowanie serwerów gier, wersje modów, premiery, preferencje i statystyki opt-in |
| Design i dostępność | Dotychczasowe grafiki, kategorie i menu, test układu 390, 768, 1440 i 1920 px. smoke | Pełna kontrola czytnikiem ekranu i klawiaturą, porównanie każdego formularza z długimi nazwami na prawdziwym urządzeniu |

## Wydanie i wycofanie

`scripts/panel-release.sh stage SHA HOST` testuje osobny pakiet WWW. Wariant `activate` instaluje pliki wyłącznie dla usługi WWW. Przed aktywacją sprawdź czysty stan, wynik CI, zgodność drzewa z publicznym commitem i istnienie poprzedniego wydania. Nie podmieniaj katalogu aktywnego bota ani jego bazy. Konfiguracja uruchamiania WWW jest przypięta do konkretnego wydania i ma pierwszeństwo przed automatycznym wdrożeniem panelu z main.

Skrypt przy nieudanej kontroli odtwarza poprzedni plik startowy usługi WWW. Przy późniejszym ręcznym wycofaniu przywróć poprzedni wpis ExecStart w pliku 40-preview.conf albo usuń tylko to nadpisanie, jeśli wracasz do domyślnego panelu. Przeładuj konfigurację systemd i ponownie uruchom wyłącznie malina-dashboard. Zachowaj katalog stanu i kopie baz. Nie cofaj bazy v2 samą zmianą ścieżki.

Przeniesienie faktycznych funkcji botów wymaga potwierdzonych eksportów, kopii, testu odtworzenia i osobnej decyzji. Przechodź po jednej funkcji z kontrolą duplikatów, dostępów i możliwością wycofania.
