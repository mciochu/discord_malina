import { fold } from './natural.js';
const row = (topic, pattern, replies, examples) => ({
  topic,
  pattern,
  replies: replies.split('|'),
  examples: examples.split('|'),
});
// These are explicit questions. Each variant answers the same question;
// none may perform a write, claim account ownership or invent live data.
export const faq = {
  uid_password: row(
    'uid',
    /^(?:a )?(?:czy )?(?:uid (?:to|jest) (?:moje )?haslo|czy uid to haslo|czy uid jest haslem|czy uid to kod logowania|czy podac haslo)$/,
    'Nie. UID to numer gracza. Hasła ani kodu logowania nigdy mi nie podawaj.|UID jest identyfikatorem w grze, nie hasłem. Do publicznego profilu wystarczy sam numer.|Nie potrzebuję danych logowania. Wystarczy UID widoczny w grze.|UID nie daje dostępu do twojego konta. Nie wpisuj tutaj hasła.',
    'czy uid to hasło|czy UID jest hasłem|czy podać hasło'
  ),
  uid_location: row(
    'uid',
    /^(?:a )?(?:gdzie (?:mam |jest |znajde |znajduje sie |sprawdzic |zobacze |zobaczyc )?(?:swoj |moj )?uid|skad (?:wziac|mam wziac|skopiowac) (?:swoj |moj )?uid|jak znalezc (?:swoj |moj )?uid)(?: w grze| w genshinie)?$/,
    'UID znajdziesz w prawym dolnym rogu ekranu gry albo w profilu w menu Paimon.|Otwórz menu Paimon i sprawdź numer UID przy profilu. Możesz go stamtąd skopiować.|Spójrz na dół ekranu Genshina: tam jest UID. Wklej sam numer na tym kanale.|Numer gracza zobaczysz w menu profilu. Nie chodzi o nick ani o hasło.',
    'gdzie znajdę swój UID|skąd wziąć uid|jak znaleźć mój UID'
  ),
  uid_other: row(
    'other_uid',
    /^(?:a )?czy (?:moge|mozna|da sie) (?:uzyc|sprawdzic|wpisac|podac|zobaczyc|wyszukac|obejrzec) (?:cudzego|cudze|cudzy|czyjegos|czyjs|cudzy|innego gracza|kolegi) (?:uid|profil|konto)(?: .*)?$/,
    'Tak. Wklej cudzy UID i obejrzyj kartę. Twój zapis się nie zmieni.|Możesz sprawdzić inne publiczne konto. Nie klikaj To moje konto pod cudzym profilem.|Jasne. Do samego wyszukiwania nie trzeba przypisywać żadnego numeru.|Tak, jeśli jego publiczna wizytówka jest dostępna. Wyszukanie nie oznacza zapisu.',
    'czy mogę użyć cudzego uid|czy można sprawdzić czyjś profil|czy mogę wpisać cudzy UID'
  ),
  uid_purpose: row(
    'link',
    /^(?:a )?(?:po co (?:mam |mi |jest )?(?:zapisywac|zapisac|przypisac|przypisywac) (?:swoj )?(?:uid|konto)|co daje (?:zapis|przypisanie) (?:uid|konta)|co robi przycisk to moje konto|po co (?:ten )?przycisk to moje konto)$/,
    'Zapis przydaje się na FLEX: wpisujesz nazwę postaci, a ja już wiem, którego UID użyć.|To skrót na przyszłość. Nie musisz za każdym razem podawać swojego numeru przy buildzie.|Przypisanie ułatwia wyświetlanie własnych postaci. Nie jest potrzebne do quizu ani co-opu.|Przycisk To moje konto zapamiętuje UID dla twojego konta Discord, nic więcej.',
    'po co mam zapisać uid|co daje przypisanie konta|co robi przycisk to moje konto'
  ),
  uid_public: row(
    'uid',
    /^(?:a )?(?:czy (?:wszyscy|inni|kazdy|ludzie) (?:widza|zobacza|moga zobaczyc|moze zobaczyc) (?:moj |moje )?(?:uid|profil|konto|postacie)|czy (?:moj )?(?:uid|profil) jest publiczny)$/,
    'Karta wysłana na kanale jest widoczna dla osób mających do niego dostęp. Pokazuje publiczne dane gry.|Tak, wiadomość z profilem widzą osoby na tym kanale. Prywatne ustawienia pozostają osobne.|Publiczna wizytówka jest wyświetlana na czacie; nie pokazuję danych logowania ani ukrytego ekwipunku.|Jeśli chcesz prywatnego podglądu własnego profilu, użyj przycisku Mój profil lub /genshin profil.',
    'czy wszyscy widzą mój UID|czy inni zobaczą mój profil|czy profil jest publiczny'
  ),
  uid_verified: row(
    'link',
    /^(?:a )?(?:czy (?:sprawdzasz|weryfikujesz) (?:czy )?(?:to )?(?:moje konto|moj uid|wlasciciela konta|wlasciciela uid)|czy przypisanie (?:jest weryfikowane|potwierdza wlasnosc konta))$/,
    'Nie. Przypisanie to deklaracja użytkownika, nie weryfikacja własności konta w grze.|Nie loguję się do HoYoverse za ciebie. Zapisuję tylko wskazany numer.|Nie potwierdzam, kto faktycznie jest właścicielem UID. Kliknięcie zapisuje powiązanie w Malinie.|To wygodny zapis do narzędzi, a nie dowód, że konto w grze należy do danej osoby.',
    'czy sprawdzasz czy to moje konto|czy weryfikujesz właściciela uid|czy przypisanie potwierdza własność konta'
  ),
  uid_expiry: row(
    'link',
    /^(?:a )?(?:ile (?:czasu )?(?:mam na|dziala|jest wazny) (?:klikniecie|przycisk|to moje konto)(?: .*)?|czemu (?:przycisk|to moje konto) wygasl|przycisk to moje konto nie dziala)$/,
    'Przycisk przypisania jest ważny przez 10 minut i należy do autora wyszukiwania. Wpisz UID jeszcze raz.|Jeśli potwierdzenie wygasło, wyszukaj profil ponownie. Nie musisz niczego kasować.|Na kliknięcie masz 10 minut. Potem otwórz nową kartę UID.|Upewnij się, że klikasz przycisk pod własnym wyszukiwaniem. Po 10 minutach potrzebna jest nowa karta.',
    'ile czasu mam na kliknięcie|czemu przycisk wygasł|przycisk to moje konto nie działa'
  ),
  uid_missing: row(
    'uid',
    /^(?:a )?(?:czemu |dlaczego )?(?:nie (?:widze|pokazuje|pokazujesz|wyswietla|wyswietlasz)(?: mi)? (?:moich |moje |swoich )?(?:postaci|postacie|buildow|buildy)|(?:profil|wizytowka) (?:jest pusta|jest pusty|nie pokazuje postaci))$/,
    'Sprawdź, czy postacie są dodane do wizytówki w grze i czy udostępniasz ich szczegóły. Enka może też aktualizować dane z opóźnieniem.|Brak postaci zwykle wynika z ustawień wizytówki lub chwilowego problemu źródła. Włącz udostępnianie i spróbuj ponownie.|Mogę pokazać tylko postacie dostępne w publicznej wizytówce. Sprawdź ustawienia profilu w Genshinie.|Jeżeli nick i AR są widoczne, ale buildów nie ma, sprawdź publiczne udostępnianie szczegółów postaci.',
    'nie pokazuje mi postaci|dlaczego nie widzę moich buildów|wizytówka jest pusta'
  ),
  uid_no_response: row(
    'uid',
    /^(?:a )?(?:czemu |dlaczego )?(?:uid nie dziala|bot nie pokazuje profilu|nie pokazuje mi profilu|nie dziala wyszukiwanie uid|nie widze profilu|nie wyswietla profilu)$/,
    'Sprawdź, czy UID ma 9 lub 10 cyfr i czy piszesz na kanale UID. Jeśli tak, źródło może być chwilowo niedostępne.|Spróbuj wkleić sam numer UID, bez dodatkowego tekstu. Jeśli nadal nie działa, odczekaj chwilę.|Nie przypiszę numeru przy błędzie pobierania. Sprawdź numer i spróbuj później.|Na UID podaj identyfikator z gry, nie nazwę użytkownika Discord. Enka może mieć chwilową przerwę.',
    'uid nie działa|nie pokazuje mi profilu|dlaczego nie działa wyszukiwanie UID'
  ),
  uid_ar: row(
    'uid',
    /^(?:a )?(?:co (?:to jest|oznacza) (?:ar|adventure rank)|czym jest (?:ar|adventure rank))$/,
    'AR, czyli Adventure Rank, to ranga przygody konta. Nie jest poziomem konkretnej postaci.|Adventure Rank określa postęp konta w grze. Poziom bohatera jest osobną statystyką.|AR to ranga przygody. Na karcie UID pokazuję jej publicznie dostępną wartość.|Ranga przygody opisuje rozwój konta, a nie siłę pojedynczego buildu.',
    'co oznacza AR|co to jest Adventure Rank|czym jest ar'
  ),
  uid_world: row(
    'uid',
    /^(?:a )?(?:co (?:to jest|oznacza) poziom swiata|czym jest poziom swiata|co to wl)$/,
    'Poziom świata określa trudność przeciwników i wpływa na część nagród. To nie poziom postaci.|World Level dotyczy świata gracza. Ma znaczenie między innymi przy dołączaniu do innych osób.|To osobny parametr konta, przydatny przy wspólnym graniu i dobieraniu grupy.|Poziom świata pomaga ocenić warunki co-opu, ale nie opisuje całej siły drużyny.',
    'co oznacza poziom świata|czym jest poziom świata|co to WL'
  ),
  flex_cv: row(
    'flex',
    /^(?:a )?(?:co (?:to jest|oznacza) cv|jak (?:liczysz|obliczyc|liczyc) cv|czym jest cv)$/,
    'CV artefaktów liczę jako 2 × Crit Rate + Crit DMG z substatów. To nie jest pełna ocena buildu.|Crit Value łączy szansę i obrażenia krytyczne. Przykład: 10% CR i 20% CD dają 40 CV.|CV to miara krytycznych substatów: podwójny CR plus CD. Nie obejmuje wszystkich potrzeb postaci.|Wysokie CV nie musi oznaczać lepszego buildu. Liczą się też inne statystyki i mechanika postaci.',
    'co oznacza CV|jak liczysz cv|czym jest CV'
  ),
  flex_hidden: row(
    'flex',
    /^(?:a )?czy (?:moge|mozna|da sie) (?:zobaczyc|pokazac|sprawdzic|pobrac) (?:ukryte|prywatne|wszystkie) (?:postacie|buildy|artefakty|dane)(?: .*)?$/,
    'Nie mogę pobrać ukrytych buildów. Widzę tylko publicznie udostępnione szczegóły.|Enka nie daje mi pełnego dostępu do konta. Włącz udostępnianie wybranych postaci w grze.|Nie zobaczę prywatnych artefaktów z całego konta, tylko dostępne buildy w wizytówce.|Możesz pokazać to, co gracz świadomie udostępnia. Nie omijam ustawień prywatności.',
    'czy mogę zobaczyć ukryte buildy|czy można pobrać prywatne artefakty|czy da się pokazać wszystkie postacie'
  ),
  flex_good: row(
    'flex',
    /^(?:a )?czy (?:oceniasz|ocenisz|sprawdzasz|potrafisz ocenic) (?:moj |moje )?(?:build|buildy|dps|obrazenia)(?: .*)?$/,
    'Mogę pokazać statystyki i porównać buildy. Nie obliczam pełnego DPS ani nie wystawiam wiarygodnej oceny automatycznie.|Karta pomaga zobaczyć wyposażenie, ale sama liczba CV nie wystarczy do oceny postaci.|Mogę porównać publicznie dostępne dane. Dokładna ocena zależy od roli, drużyny i mechanik.|Pokaż build na FLEX, a inni gracze mogą go omówić. Ja nie będę zgadywać obrażeń.',
    'czy oceniasz mój build|czy potrafisz ocenić DPS|czy sprawdzasz obrażenia'
  ),
  quiz_repeat: row(
    'quiz',
    /^(?:a )?(?:czy (?:moge|mozna|da sie) (?:odpowiedziec|zagrac|sprobowac) (?:jeszcze raz|ponownie|drugi raz|dwa razy)|ile razy (?:moge|mozna) odpowiedziec(?: w quizie)?)$/,
    'Jedna punktowana odpowiedź dziennie. Kolejna nie zastąpi pierwszej.|Nie można poprawić wyniku kolejnym kliknięciem tego samego dnia. Nowe pytanie będzie w następnej rundzie.|Do rankingu liczy się pierwsza próba w danym dniu.|Możesz oglądać pytanie dalej, ale punktowana odpowiedź jest tylko jedna.',
    'czy mogę odpowiedzieć jeszcze raz|ile razy mogę odpowiedzieć|czy można spróbować drugi raz'
  ),
  quiz_text: row(
    'quiz',
    /^(?:a )?(?:czy (?:moge|mozna|da sie) (?:odpowiedziec|odpowiadac) (?:tekstem|bez komendy|na czacie|numerem)|jak odpowiedziec bez komendy)$/,
    'Tak. W aktywnej rundzie możesz kliknąć odpowiedź albo wpisać numer, literę lub treść. Po 15 minutach odpowiedz na kartę.|Nie potrzebujesz komendy. Wystarczy przycisk, a w pierwszych 15 minutach także krótka wiadomość.|Kliknij odpowiedź pod pytaniem albo odpowiedz na kartę. Numer na zwykłym czacie działa podczas początkowej rundy.|Możesz pisać bez slash-komend. Gdy quiz jest otwarty dłużej niż 15 minut, użyj odpowiedzi na kartę lub przycisku.',
    'czy mogę odpowiedzieć bez komendy|czy można odpowiadać tekstem|jak odpowiedzieć bez komendy'
  ),
  quiz_answer_fail: row(
    'quiz',
    /^(?:a )?(?:czemu |dlaczego )?(?:nie (?:zalicza|liczy|zapisuje)(?: mi)? (?:odpowiedzi|punktu|punktow)|odpowiedz nie dziala|quiz nie zalicza odpowiedzi)$/,
    'Sprawdź, czy to dzisiejsza runda i czy już nie odpowiadałeś. Po 15 minutach odpowiedz na kartę lub kliknij przycisk.|Punkt dostajesz za poprawną pierwszą odpowiedź. Mój wynik pokaże, czy została zapisana.|Jeśli wpisany numer nie zadziałał, użyj przycisku pod aktualnym pytaniem.|Nie naliczam kolejnych punktów za ponowne odpowiedzi w tej samej rundzie.',
    'nie zalicza mi odpowiedzi|dlaczego nie liczy punktów|odpowiedź nie działa'
  ),
  coop_uid: row(
    'coop',
    /^(?:a )?czy (?:musze|trzeba|musimy) (?:miec|podac|podawac|zapisac|przypisac) (?:swoj )?uid (?:do (?:coopu|coop|druzyny|wspolnego grania)|zeby (?:dolaczyc|grac|zagrac))(?: .*)?$/,
    'Nie. Możesz dołączyć do drużyny albo utworzyć rekrutację bez zapisania UID.|UID nie jest wymagany do co-opu w Malinie. Podaj tylko cel wyprawy.|Wspólne granie działa bez rejestracji. Region i poziom świata można podać dodatkowo.|Nie musisz wiązać konta, aby szukać graczy. Kliknij Dołącz pod kartą.',
    'czy muszę mieć UID do drużyny|czy trzeba podać uid żeby dołączyć|czy muszę zapisać UID do wspólnego grania'
  ),
  coop_join: row(
    'coop',
    /^(?:a )?(?:co sie stanie (?:jak|gdy) klikne dolacz|czy (?:dolacz|klikniecie dolacz) (?:przenosi mnie do gry|wlacza gre|dolacza do swiata)|czy bot (?:dolaczy|przeniesie) mnie do gry)$/,
    'Przycisk dopisuje cię do listy graczy na Discordzie. Do świata dołączacie już w grze.|Malina tylko aktualizuje rekrutację. Nie steruje Genshinem ani nie przenosi postaci.|Kliknięcie Dołącz deklaruje udział w wyprawie. Wejście do świata organizujecie samodzielnie.|Nie otwieram gry za ciebie. Po dołączeniu do karty dogadajcie się z gospodarzem.',
    'co się stanie jak kliknę dołącz|czy kliknięcie dołącz przenosi mnie do gry|czy bot przeniesie mnie do gry'
  ),
  coop_end: row(
    'coop',
    /^(?:a )?(?:jak (?:zamknac|zakonczyc|anulowac) (?:moja |swoja )?(?:rekrutacje|druzyne|karte|zgloszenie)|jak (?:opuscic|wyjsc z) (?:druzyne|druzyny|rekrutacji))$/,
    'Jeśli jesteś gospodarzem, kliknij Zamknij pod własną kartą. Uczestnicy mogą kliknąć Opuść.|Karta ma przyciski Opuść i Zamknij. Zamknięcie całej grupy należy do gospodarza.|Rekrutację zakończysz przyciskiem Zamknij. Możesz też wycofać swoje zgłoszenia przez /genshin anuluj.|Aby zrezygnować z cudzej drużyny, kliknij Opuść. Własną grupę zamykasz jako gospodarz.',
    'jak zamknąć rekrutację|jak opuścić drużynę|jak anulować zgłoszenie'
  ),
  coop_region: row(
    'coop',
    /^(?:a )?czy (?:musze|trzeba|musimy) (?:podac|ustawic|miec|wpisac) (?:region|poziom swiata|wl)(?: .*)?$/,
    'Nie musisz wypełniać tych pól w Malinie. Warto ustalić zgodność regionu i poziomu świata przed wejściem do gry.|Region i poziom świata są opcjonalne w zgłoszeniu, ale mają znaczenie dla faktycznego co-opu.|Wystarczy cel wyprawy. Dodatkowe dane pomagają dobrać grupę, jeśli ich potrzebujesz.|Nie wymagam paszportu ani UID. Ustalcie warunki wspólnego grania między sobą.',
    'czy muszę podać region|czy trzeba ustawić poziom świata|czy muszę wpisać WL'
  ),
  codes_valid: row(
    'codes',
    /^(?:a )?(?:czy (?:te )?kody (?:na pewno )?(?:dzialaja|sa aktualne|sa wazne)|czy (?:sprawdzasz|weryfikujesz) (?:waznosc )?kodow|skad wiem czy kod dziala)$/,
    'Pokazuję wpisy ze źródłami i znanym terminem. Nie sprawdzam możliwości odebrania kodu na twoim koncie.|Nie mogę zagwarantować, że kod zadziała dla każdego. Sprawdź datę i oficjalną stronę odbioru.|Kod może wygasnąć albo być już wykorzystany. Lista nie jest potwierdzeniem skutecznego odbioru.|Termin nieznany nie oznacza ważności. Sprawdzenie następuje w oficjalnym serwisie HoYoverse.',
    'czy te kody na pewno działają|czy sprawdzasz ważność kodów|skąd wiem czy kod działa'
  ),
  codes_login: row(
    'codes',
    /^(?:a )?czy (?:odbierasz|odbierzesz|mozesz odebrac|dasz rade odebrac) (?:mi )?(?:kody|kod|nagrody|nagrode)(?: .*)?$/,
    'Nie odbieram nagród za użytkowników. Podaję link do oficjalnej strony HoYoverse.|Kod odbierasz samodzielnie po zalogowaniu w oficjalnym serwisie. Nie wysyłaj mi hasła.|Mogę wskazać kod i link, ale nie mam dostępu do twojego konta.|Otwórz Odbierz kod i wybierz właściwy serwer. Malina nie loguje się za ciebie.',
    'czy odbierzesz mi kod|czy odbierasz nagrody|czy możesz odebrać mi kody'
  ),
  news_source: row(
    'news',
    /^(?:a )?(?:skad (?:bierzesz|masz|pobierasz) (?:te )?(?:newsy|nowosci|informacje|dane o eventach|banery)|czy (?:to sa|sa to) oficjalne informacje)$/,
    'Korzystam z dostępnych oficjalnych źródeł i zapisanych wydarzeń. Przy informacji powinien być link do źródła.|Nie wróżę przyszłych aktualizacji. Pokazuję dostępne komunikaty, a nie przypadkowe przecieki.|Źródła i daty są ważne. Jeśli brakuje potwierdzenia, nie przedstawiam wiadomości jako pewnej.|W Nowościach znajdziesz oficjalne odnośniki. Brak danych nie oznacza braku wydarzenia.',
    'skąd bierzesz newsy|skąd masz informacje|czy to są oficjalne informacje'
  ),
  news_auto: row(
    'news',
    /^(?:a )?czy (?:bedziesz|mozesz|automatycznie) (?:wysylac|publikowac|wysylasz|publikujesz) (?:newsy|nowosci|kody|ogloszenia|powiadomienia)(?: .*)?$/,
    'Na razie nie publikuję takich ogłoszeń automatycznie, żeby nie dublować innych botów.|Nowości i kody pokazuję na żądanie. Automatyczne posty są wyłączone.|Nie przejmuję jeszcze ogłoszeń innych botów. Możesz zapytać o informacje na właściwym kanale.|Nie będę wysyłać cyklicznych newsów bez włączonej funkcji. W tej chwili reaguję na pytania.',
    'czy będziesz wysyłać newsy|czy automatycznie publikujesz kody|czy możesz publikować ogłoszenia'
  ),
  pity_definition: row(
    'pity',
    /^(?:a )?(?:co (?:to jest|oznacza) pity|czym jest pity|co to pity)$/,
    'Pity to licznik losowań od ostatniej nagrody danej rzadkości. Na banerze wydarzenia postaci 5★ ma próg 90 losowań.|Pity pomaga określić, ile losowań maksymalnie zostało do 5★. Próg zależy od rodzaju baneru.|To licznik związany z gwarantowaną rzadkością nagrody, nie z pewnością zdobycia wybranej postaci.|Pity rośnie przy kolejnych losowaniach i resetuje się po odpowiedniej nagrodzie. Podaj licznik i typ baneru, a policzę próg.',
    'co to jest pity|czym jest pity|co oznacza pity'
  ),
  pity_guarantee: row(
    'pity',
    /^(?:a )?czy (?:pity|90 pity|90 losowan|gwarancja) (?:gwarantuje|daje|oznacza) (?:mi )?(?:wybrana|konkretna|promowana|wymarzona) postac(?: .*)?$/,
    'Nie zawsze. Próg 5★ gwarantuje rzadkość nagrody, a konkretna postać zależy od stanu gwarancji baneru.|90 losowań na banerze wydarzenia postaci to maksymalny próg do 5★, nie automatycznie do wybranej postaci.|Pity i gwarancja promowanej postaci to różne rzeczy. Nie zakładaj wygranej na podstawie samego licznika.|Do oceny potrzebujemy informacji o rodzaju baneru i stanie gwarancji. Samo pity nie wystarczy.',
    'czy pity gwarantuje wybraną postać|czy 90 losowań daje konkretną postać|czy gwarancja oznacza promowaną postać'
  ),
  resin_read: row(
    'resin',
    /^(?:a )?czy (?:widzisz|sprawdzasz|odczytujesz|mozesz sprawdzic) (?:ile mam|moja|moje|aktualna) (?:zywicy|zywice|resin)(?: .*)?$/,
    'Nie odczytuję aktualnej żywicy z twojego konta. Podaj liczbę, a policzę czas regeneracji.|Musisz podać stan paska z gry. Nie mam dostępu do prywatnego licznika.|Kalkulator używa liczb wpisanych przez ciebie. Nie sprawdza na żywo stanu zasobów.|Sprawdź żywicę w grze, a potem napisz np. ile czasu do 200 żywicy, mam 120.',
    'czy widzisz ile mam żywicy|czy odczytujesz moją żywicę|czy możesz sprawdzić ile mam resin'
  ),
  chat_limits: row(
    'chat',
    /^(?:a )?(?:czy (?:rozumiesz|odpowiadasz na|umiesz odpowiedziec na) (?:wszystko|kazde pytanie|kazda wiadomosc)|czy jestes (?:chatgpt|modelem jezykowym|prawdziwym ai))$/,
    'Nie jestem ChatGPT. Rozpoznaję intencje i korzystam z lokalnej bazy wypowiedzi oraz funkcji bota.|Nie rozumiem każdego dowolnego pytania. Gdy czegoś nie wiem, wolę zapytać o szczegóły.|Działam lokalnie, bez modelu językowego w chmurze. Mam ograniczony repertuar tematów.|Mogę rozmawiać i pomagać z narzędziami, ale nie generuję wiedzy o dowolnych sprawach.',
    'czy rozumiesz wszystko|czy jesteś ChatGPT|czy umiesz odpowiedzieć na każde pytanie'
  ),
  account_optional: row(
    'uid',
    /^(?:a )?czy (?:musze|trzeba|musimy) (?:miec|zakladac|zalozyc|rejestrowac) (?:swoje |nowe |osobne )?konto (?:w malinie|u ciebie|w bocie|zeby (?:grac|korzystac|zagrac))(?: .*)?$/,
    'Nie. Na Discordzie korzystasz z funkcji bez osobnego konta w Malinie.|Nie musisz zakładać konta w bocie. UID możesz przypisać dobrowolnie.|Quiz i rekrutacje nie wymagają rejestracji. Do publicznego profilu wystarczy numer z gry.|Nie ma dodatkowego konta Maliny dla graczy. Po prostu używaj czatu i przycisków.',
    'czy trzeba mieć konto żeby grać|czy muszę założyć konto w Malinie|czy muszę mieć osobne konto w bocie'
  ),
  uid_saved: row(
    'uid',
    /^(?:a )?(?:moje konto|moj profil|moj uid|moje ustawienia|moj paszport|jak (?:sprawdzic|zobaczyc) (?:czy mam zapisany uid|jaki uid mam zapisany|moj zapisany uid|zapisany uid)|gdzie (?:sprawdzic|zobaczyc) zapisany uid)$/,
    'Chcesz sprawdzić swoje konto? Użyj /genshin paszport, żeby zobaczyć zapisany UID i ustawienia prywatnie. Jeżeli nie masz przypisanego numeru, wpisz go na UID i kliknij To moje konto.|Moje ustawienia na UID pokazują zapisany numer. Możesz też użyć /genshin paszport. Jeżeli chcesz wyświetlić publiczny profil, wybierz Mój profil.|Sprawdź swój zapis przez /genshin paszport. Jeśli chcesz przypisać konto, wyszukaj swój UID i kliknij To moje konto.|Na UID masz Mój profil i Moje ustawienia. Wpisz /genshin paszport, jeśli chcesz prywatnie zobaczyć zapis i opcje konta.',
    'jak sprawdzić czy mam zapisany uid|jak zobaczyć zapisany UID|gdzie sprawdzić zapisany uid|moje konto|mój profil|mój UID|moje ustawienia'
  ),
  public_build: row(
    'flex',
    /^(?:a )?czy (?:wszyscy|inni|kazdy|ludzie) (?:widza|zobacza|moga zobaczyc|moze zobaczyc) (?:moj |moje )?(?:build|buildy|artefakty)$/,
    'Karta FLEX wysłana na czacie jest publiczna dla osób z dostępem do kanału. Prywatny podgląd jest osobną opcją.|Na FLEX inni mogą zobaczyć opublikowaną kartę. Jeśli wolisz tylko własny podgląd, użyj Prywatny podgląd.|Publiczne udostępnienie buildu to świadoma czynność. Możesz wybrać prywatny podgląd.|Malina pokazuje udostępnione statystyki. Nie wyświetla całego prywatnego ekwipunku konta.',
    'czy wszyscy widzą mój build|czy inni zobaczą moje artefakty|czy każdy może zobaczyć buildy'
  ),
  quiz_time: row(
    'quiz',
    /^(?:a )?(?:kiedy (?:bedzie|pojawia sie|jest) (?:nowy quiz|nowe pytanie)|jak dlugo (?:trwa|dziala) quiz|ile czasu (?:mam|jest) na odpowiedz)$/,
    'Pytanie dnia zmienia się wraz z dniem UTC. Możesz odpowiadać do końca rundy; zwykłe odpowiedzi na czacie działają przez pierwsze 15 minut.|Quiz jest dzienny. Po 15 minutach odpowiedz bezpośrednio na kartę albo użyj przycisku.|Nowe pytanie jest dostępne w następnym dniu UTC po wywołaniu quizu. Nie publikuję go samoczynnie.|Nie musisz zdążyć w 15 minut, jeśli użyjesz przycisku lub odpowiesz na kartę przed zakończeniem dnia.',
    'kiedy będzie nowy quiz|jak długo trwa quiz|ile czasu mam na odpowiedź'
  ),
  build_data: row(
    'flex',
    /^(?:a )?(?:skad (?:bierzesz|masz|pobierasz) (?:dane postaci|statystyki postaci|buildy|artefakty)|czy (?:build|buildy|statystyki) (?:sa aktualne|jest aktualny))$/,
    'Buildy pobieram z Enka.Network. Dane mogą być opóźnione względem zmian w grze.|Karta pokazuje publiczną wizytówkę, nie bezpośredni odczyt na żywo z gry.|Po zmianie ekwipunku odczekaj, aż publiczna wizytówka zostanie odświeżona, i pobierz kartę ponownie.|Źródłem statystyk jest Enka.Network; jeśli nie ma aktualnych danych, nie wymyślam nowych.',
    'skąd bierzesz buildy|skąd masz statystyki postaci|czy build jest aktualny'
  ),
  party_expiry: row(
    'coop',
    /^(?:a )?(?:ile (?:czasu )?(?:trwa|dziala|jest wazna) rekrutacja|kiedy (?:znika|wygasa) (?:karta|rekrutacja|zgloszenie))$/,
    'Rekrutacja jest otwarta przez sześć godzin, chyba że gospodarz zamknie ją wcześniej.|Po sześciu godzinach karta nie przyjmuje nowych uczestników. Możesz zamknąć ją wcześniej.|Zgłoszenie ma sześciogodzinny termin. Stara wiadomość może pozostać na kanale.|Jeśli grupa już nie gra, gospodarz powinien zamknąć rekrutację przyciskiem.',
    'ile trwa rekrutacja|kiedy wygasa karta|kiedy znika zgłoszenie'
  ),
  privacy_brain: row(
    'privacy',
    /^(?:a )?czy (?:zapamietujesz|pamietasz|zapisujesz|przechowujesz) (?:moje |nasze |cale )?(?:rozmowy|wiadomosci|historie rozmow)(?: na dysku| na stale)?$/,
    'Nie zapisuję transkrypcji Brain na dysku. Trzymam krótki stan rozmowy w pamięci, żeby rozumieć kontynuacje.|Rozmowa ma ulotny kontekst do dwóch minut. Nie używam jej jako trwałej bazy treningowej.|Nie utrwalam treści zwykłych rozmów Brain. Zapisany UID i wynik quizu to odrębne dane funkcji.|Pamiętam temat i ostatnią własną odpowiedź krótko w RAM. Wiadomości na Discordzie pozostają zgodnie z zasadami platformy.',
    'czy zapamiętujesz moje rozmowy|czy zapisujesz nasze wiadomości|czy przechowujesz historię rozmów na stałe'
  ),
  stream_vote: row(
    'overview',
    /^(?:a )?(?:jak (?:oddac glos|zaglosowac) (?:na streamie|w ankiecie)|czy moge zaglosowac drugi raz)$/,
    'Jeśli na serwerze włączono głosowanie, użyj przycisku aktywnej ankiety. Jeden uczestnik ma jeden zapisany głos.|Głosowanie wymaga aktywnej ankiety streamera. Nie otwieram ani nie zamykam jej na podstawie rozmowy.|Na skonfigurowanym kanale streamera można użyć przycisku albo napisać „Głosuję na 2”.|Jeżeli nie ma aktywnego głosowania, poczekaj na ankietę. Funkcja zależy od konfiguracji serwera.',
    'jak zagłosować na streamie|jak oddać głos w ankiecie|czy mogę zagłosować drugi raz'
  ),
  chat_stop: row(
    'chat',
    /^(?:a )?(?:jak (?:cie uciszyc|zakonczyc rozmowe|sprawic zebys nie odpisywala)|czy moge cie uciszyc)$/,
    'Napisz „Malina, daj spokój”. Zakończę wątek i nie będę go sama wznawiać.|Możesz powiedzieć „przestań odpisywać”. Jeśli później mnie zawołasz, zaczniemy od nowa.|Wystarczy poprosić o zakończenie rozmowy. Nie musisz opuszczać kanału.|Napisz do mnie „nie odpowiadaj”. Nie będę kontynuować rozmowy z własnej inicjatywy.',
    'jak cię uciszyć|jak zakończyć rozmowę|czy mogę cię uciszyć'
  ),
};
export const faqStats = {
  questions: Object.keys(faq).length,
  replies: Object.values(faq).reduce((n, x) => n + x.replies.length, 0),
};
export function matchFaq(text) {
  const s = fold(text)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return Object.entries(faq).find(([, v]) => v.pattern.test(s))?.[0] ?? null;
}
