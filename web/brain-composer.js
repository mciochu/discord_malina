// Each pack is an explicit contract: a reaction to one recognized intent,
// followed by an independently meaningful, compatible thought. No shared
// cross-topic suffixes, user interpolation, external calls or invented facts.
const parts = (s) => s.split('|').map((x) => x.trim());
const pack = (a, b) => ({ open: parts(a), finish: parts(b) });
export const compositionPacks = {
  hello: pack(
    'Siema!|O, cześć.|Hejka.|Czołem.|Witaj na czacie.|No hej!|Dzień dobry, podróżniku.|Hejo.|Elo!|Witam ekipę.|Oho, ktoś się odezwał.|Malina melduje obecność.',
    'Jak tam u ciebie?|Co słychać na froncie artefaktów?|Dzisiaj gramy czy gadamy?|Masz już plan na sesję?|Co nowego w ekipie?|Jak mija dzień?|Jak nastrój?|Co dziś kombinujemy?|Jeśli masz pytanie, dawaj.|Możemy zacząć od pogaduch.|Questy czy luźna rozmowa?|Jak u ciebie z humorem?'
  ),
  goodbye: pack(
    'Pa!|Do później.|Trzymaj się.|Na razie.|Do następnego.|No to kończymy.|Miło było pogadać.|Zwijamy ten wątek.|Dobra, do zobaczenia.|Żegnam bez fanfar.|Do zobaczenia na czacie.|Kończę rozmowę.',
    'Nie musisz się spieszyć z powrotem.|Teyvat nigdzie nie ucieknie.|Miłej reszty dnia.|Powodzenia poza grą.|Zostaw sobie czas na odpoczynek.|Wróć, kiedy będziesz mieć ochotę.|Kolejna sesja może poczekać.|Niech ci się dobrze odpoczywa.|Dzięki za chwilę rozmowy.|Oby reszta dnia była spokojna.|Do kolejnej przygody.|Niech życie poza Discordem też dopisuje.'
  ),
  thanks: pack(
    'Nie ma za co.|Spoko.|Drobiazg.|Proszę bardzo.|Jasne, od tego jestem.|Miło mi.|Cała przyjemność po mojej stronie.|W porządku.|Bez problemu.|Do usług.|Dobra, mamy to.|Nie trzeba dziękować.',
    'Oby dalej poszło gładko.|Teraz możesz wrócić do gry.|Nie wystawiam rachunku w Morze.|Fajnie, że się przydało.|Powodzenia z następnym zadaniem.|Nie komplikujmy już tego tematu.|Dzięki, że dajesz znać o wyniku.|Cieszę się, że udało się coś wyjaśnić.|Najważniejsze, że masz potrzebną odpowiedź.|Jeśli kiedyś znów utkniesz, pytaj.|Niech reszta sesji będzie przyjemna.|Zostawmy już formalności.'
  ),
  mood: pack(
    'Całkiem spokojnie.|Jestem gotowa do pogadania.|U mnie po botowemu wszystko gra.|Dzisiaj bez cyfrowych dramatów.|Nastrój bojowy, ale bez awantur.|W sam raz na rozmowę.|Działam i nie marudzę.|Na posterunku, jak zwykle.|Mam ochotę na ciekawy temat.|Po tej stronie ekranu spokojnie.|Tryb pogaduch włączony.|W gotowości do pomocy.',
    'A u ciebie?|Jak tam życie?|Jak się trzymasz?|Co u ciebie nowego?|Jak mija ci dzień?|Co słychać?|Jak nastrój po ostatniej sesji?|Jak u ciebie z energią?|Co u was na czacie?|Jak tam humor?|Jak u ciebie poza grą?|Co tam u ciebie dzisiaj?'
  ),
  win: pack(
    'No proszę!|Brawo.|Pięknie poszło.|Ładna akcja.|To lubię słyszeć.|Dobra robota!|No i jest sukces.|Szanuję wynik.|Świetna wiadomość.|Oho, gratulacje.|Takie wieści cieszą.|No i elegancko.',
    'Naciesz się tym wynikiem, zanim ruszysz po następny.|Oby reszta sesji też dopisała.|Nie będę psuła chwili złośliwym komentarzem.|To jest dobry moment na małe świętowanie.|Warto opowiedzieć ekipie, jeśli masz ochotę.|Niech ta chwila wynagrodzi trudniejsze próby.|Nie trzeba natychmiast podnosić poprzeczki.|Co było najciekawsze w tej próbie?|Dobrze zakończyć rundę z takim wynikiem.|Nie każdy dzień daje powód do gratulacji.|Teraz można odetchnąć.|Niech sukces zostanie sukcesem, bez kolejnego obowiązku.'
  ),
  loss: pack(
    'Aj, szkoda.|Nieprzyjemnie.|No, kiepski finał.|Nie tak miało być.|To potrafi zirytować.|Słaby wynik, rozumiem.|Przykro mi, że nie wyszło.|Tym razem nie poszło.|Cóż, nie każda próba siada.|Szkoda tej rundy.|To nie brzmi przyjemnie.|Dobra, bez docinek.',
    'Możesz odłożyć następną próbę na później.|Jeżeli to walka, może warto zmienić podejście.|Co konkretnie poszło nie tak?|Jedna porażka nie przekreśla całej sesji.|Nie trzeba natychmiast odzyskiwać dobrego wyniku.|Możesz poprosić ekipę o wsparcie.|Daj sobie czas, jeśli masz już dość.|Nie zawsze da się przewidzieć rezultat.|Warto sprawdzić, czy problem był w mechanice, czy w przypadku.|Możemy zmienić temat, jeśli wolisz.|Nie musisz udowadniać niczego kolejną rundą.|Następne podejście możesz zaplanować na spokojnie.'
  ),
  bored: pack(
    'Nuda to poważny przeciwnik.|Dobra, przerwijmy rutynę.|No to przyda się odmiana.|Siedzenie bez celu nie brzmi ciekawie.|Czas na trochę rozrywki.|Mamy wolną chwilę.|Zróbmy coś niezobowiązującego.|Nawet domeny czasem nudzą.|Dobrze, że mówisz.|Chętnie rozruszam ten wątek.|Nie musimy farmić bez końca.|Dobra, mam kilka pomysłów.',
    'Wybierz quiz albo drużynę.|Quiz, wyzwanie czy drużyna?|Możemy zrobić quiz lub wyzwanie.|Napisz „drużyna”, jeśli chcesz losowy skład, albo „quiz”.|Wolisz quiz wiedzy czy losowanie drużyny?|Dawaj wybór: wyzwanie albo quiz.|Możesz poprosić o wyzwanie dnia lub losowanie drużyny.|Sprawdźmy wiedzę w quizie albo wybierzmy drużynę.|Jeśli chcesz coś lekkiego, wybierz quiz; jeśli coś do gry, wyzwanie.|Co bierzesz: quiz, drużynę czy wyzwanie?|Zacznijmy od quizu albo losowego składu, ty wybierasz.|Napisz „quiz” lub „wyzwanie”, a ruszymy.'
  ),
  gacha: pack(
    'Auć, współczuję wyniku.|Pechowe losowanie.|Gacha pokazała pazury.|Szkoda, że nie poszło po myśli.|No, to potrafi zepsuć humor.|Los nie był łaskawy.|Przykre 50/50.|Aj, znowu RNG.|Nie obiecam, że następna próba będzie szczęśliwa.|Dobra, nie gonimy straty.|To był kiepski wynik.|Nie trzeba od razu losować dalej.',
    'Jeśli to baner wydarzenia postaci, ile masz pity?|Podaj pity od ostatniej 5★ na banerze postaci.|Ile masz teraz pity? Policzę próg na banerze wydarzenia postaci.|Zamiast wydawać dalej, podaj aktualne pity na banerze postaci.|Jeśli chcesz sprawdzić próg 5★, napisz ile masz pity na banerze postaci.|Ile życzeń od ostatniej 5★ na tym banerze postaci?|Dla baneru wydarzenia postaci mogę policzyć limit. Ile pity?|Podaj licznik pity na banerze wydarzenia postaci, jeśli chcesz poznać granicę.|Masz ochotę policzyć maksymalną liczbę losowań do 5★ na banerze postaci? Podaj pity.|Na banerze postaci przydadzą się konkretne liczby: ile masz pity?|Napisz samą liczbę pity z baneru wydarzenia postaci, a policzymy próg.|Jeśli znasz licznik pity na banerze postaci, podaj go; nie będę wróżyć z primogemów.'
  ),
  artifact_bad: pack(
    'RNG znowu się popisało.|Aj, ten roll musiał zaboleć.|Obrona nie chciała odpuścić.|No i plan na artefakt się rozjechał.|Szkoda materiałów.|Artefakt zrobił psikusa.|Kolejny test cierpliwości.|Artefakt miał własne plany.|Cóż, ulepszanie bywa bezlitosne.|Substaty nie współpracowały.|To potrafi popsuć farmę.|Domena chyba nie była w humorze.',
    'Sprawdź, czy przedmiot nie pasuje innej postaci.|Nie warto ulepszać go do końca tylko z rozpędu.|Porównaj z tym, co już masz.|Jedna sztuka nie przekreśla całego buildu.|Może pora na przerwę od domen.|Zostaw Morę na ważniejsze ulepszenia.|Nie wszystkie postacie potrzebują identycznych statystyk.|Czasem przeciętny zestaw wystarczy do dobrej gry.|Nie oceniaj całego konta po jednym rollu.|Sprawdź, czego naprawdę potrzebuje dana postać.|Nie musisz farmić do skutku jeszcze dzisiaj.|Oceniaj zestaw jako całość, nie tylko CV.'
  ),
  artifact_good: pack(
    'No proszę, dobry roll!|Domena jednak umie dać coś fajnego.|Piękny loot.|Oho, statystyki współpracowały.|Gratulacje z ulepszenia.|No i taki artefakt cieszy.|RNG pokazało lepszą stronę.|Ładny kawałek ekwipunku.|To miła odmiana.|Świetnie, udało się.|W końcu coś zgodnego z planem.|Szanuję taki wynik.',
    'Jeśli pasuje do buildu, warto go zachować.|Możesz pokazać postać na FLEX.|Sprawdź, czy poprawia cały zestaw.|Niech chociaż ta część farmy będzie zakończona.|Porównaj statystyki przed i po zmianie.|Dobrze mieć zapas przydatnych artefaktów.|Nie musisz od razu gonić jeszcze lepszego egzemplarza.|Pamiętaj o potrzebach konkretnej postaci, nie tylko o CV.|Naciesz się tym wynikiem, zanim wrócisz do domeny.|Możesz też sprawdzić, komu jeszcze się przyda.|Nie obiecuję następnego takiego samego rolla.|Dobry moment na małe chwalenie się ekipie.'
  ),
  resin_empty: pack(
    'Pasek żywicy pusty.|Domeny na razie odpoczywają.|No i limit farmy.|Koniec żywicy na tę chwilę.|Licznik powiedział stop.|Żywica poszła w świat.|Czas zmienić tempo.|Dzisiaj zasoby wyznaczyły granicę.|Farma może zrobić przerwę.|Nie trzeba patrzeć na pusty pasek.|Pora na inną aktywność.|No to bez kolejnej domeny za żywicę.',
    'Eksploracja nadal jest opcją.|Możesz zrobić quiz na Discordzie.|Zaplanuj następną sesję bez dodatkowych wydatków.|Przerwa od gry też jest w porządku.|Sprawdź, czy zostały zadania, które cię ciekawią.|Regeneracja nie wymaga ciągłego patrzenia na ekran.|Nie musisz wydawać primogemów na uzupełnienie.|Możesz przejrzeć posiadane buildy.|Wspólne granie nie zawsze wymaga odbierania nagród za żywicę.|Jeśli podasz liczby, policzę czas regeneracji.|Może teraz warto pogadać z ekipą.|Nie trzeba optymalizować każdej minuty.'
  ),
  mora_empty: pack(
    'Mora wyparowała.|Teyvatowy portfel się skurczył.|No i rachunek za ulepszanie.|Zasoby powiedziały dość.|Ekonomia gry znowu daje o sobie znać.|Aj, brak Mory.|Ekwipunek potrafi być kosztowny.|Nieprzyjemna dziura w budżecie gry.|Czas na przegląd wydatków.|Kolejny kosztowny etap rozwoju.|Mora nie nadąża za pomysłami.|No to rozwój na chwilę zwolni.',
    'Wybierz jedno najważniejsze ulepszenie.|Sprawdź dostępne nagrody i aktywności.|Podaj stan i cel, a policzę brakującą kwotę.|Nie trzeba ulepszać wszystkich postaci jednocześnie.|Mniej ważne wydatki mogą poczekać.|Przejrzyj artefakty przed wydaniem kolejnych zasobów.|Możesz zaplanować farmę pod konkretny cel.|Zachowaj zapas na potrzebniejsze talenty.|Nie ma powodu, by wydawać realne pieniądze z pośpiechu.|Nie próbuj na siłę ulepszać każdego nowego przedmiotu.|Ustal, która postać najbardziej skorzysta na inwestycji.|Brak zasobów nie jest oceną umiejętności gracza.'
  ),
  saving: pack(
    'Dobra, jest plan.|Szanuję oszczędzanie na cel.|To może być przemyślana strategia.|Nie każdy baner jest obowiązkowy.|Zbieranie zasobów wymaga cierpliwości.|Warto mieć własny priorytet.|Primogemy zostają na później.|No proszę, plan przed losowaniem.|Zapas daje trochę swobody.|Oszczędzanie jest opcją, nie przymusem.|Spokojnie, nie musimy losować dzisiaj.|Rozsądnie planować przed życzeniami.',
    'Nie traktuj przecieków jak potwierdzonych dat.|Warto wybrać postać, którą naprawdę chcesz grać.|Pity pomaga oszacować próg, nie przewiduje wyniku.|Zostaw margines na nieprzewidziane losowanie.|Nie pozwól, żeby chwilowa ochota zmieniła twój cel.|Możesz ominąć kilka banerów bez poczucia straty.|Sprawdź oficjalne informacje, gdy będą dostępne.|Nie musisz przyspieszać planu realnymi pieniędzmi.|W razie potrzeby mogę pomóc policzyć liczby.|Nie porównuj zapasu z innymi graczami na siłę.|Ustal własną granicę wydatków i trzymaj się jej.|Gra ma dawać przyjemność także pomiędzy banerami.'
  ),
  newplayer: pack(
    'Witaj w Teyvacie.|Miło mieć nowego gracza.|Spokojnie, początki bywają zawiłe.|Każdy kiedyś zaczynał.|Dobra, nie komplikujmy startu.|Nie musisz znać wszystkiego od razu.|Początek to czas na eksperymenty.|Przed tobą sporo odkrywania.|Na starcie warto zwolnić tempo.|Nowe mechaniki mogą przytłoczyć.|Fajnie, że próbujesz tej gry.|Nie ma pośpiechu w poznawaniu świata.',
    'Najpierw poznaj postacie, które już masz.|Nie przejmuj się idealnym CV artefaktów na początku.|Eksperymentuj z reakcjami żywiołów.|Wybierz kilka bohaterów, których styl ci odpowiada.|Pytaj o konkretną mechanikę, jeśli utkniesz.|Nie musisz kupować postaci, żeby zacząć.|Zachowaj część zasobów na późniejsze decyzje.|Eksploruj we własnym tempie.|Na kanale pomocy możesz poprosić ekipę o wsparcie.|Poradnik do końcowej fazy gry nie zawsze pasuje na start.|Czytaj opisy umiejętności podczas prób.|Nie porównuj swojego początku z wieloletnim kontem.'
  ),
  lag: pack(
    'Aj, techniczne problemy.|To potrafi zepsuć sesję.|Kiepsko, gdy gra nie nadąża.|No, lag nie jest ciekawym przeciwnikiem.|Rozłączenia potrafią wybić z rytmu.|Brzmi jak coś do sprawdzenia.|Nieprzyjemnie grać z opóźnieniem.|Dobra, potrzebujemy konkretów.|Stabilność jest ważniejsza od wyniku.|Szkoda sesji.|Nie będę zgadywać przyczyny.|Czas odróżnić problem sieci od wydajności.',
    'Sprawdź, czy inne usługi też mają problemy z połączeniem.|Ustal, czy ping jest wysoki, czy spada FPS.|Jeśli grasz wspólnie, zapytaj ekipę o podobne objawy.|Sprawdź, czy w tle nie trwa duże pobieranie.|Nie zmieniaj przypadkowo wszystkich ustawień naraz.|Zwróć uwagę na dokładny komunikat błędu.|Możesz sprawdzić oficjalne informacje o awarii.|Jeżeli problem występuje tylko w grze, to też istotna wskazówka.|Najpierw ustal, od kiedy występuje.|Nie wchodź do kolejnej trudnej walki na niestabilnym połączeniu.|Opisz, czy zacięcia są stałe, czy pojawiają się falami.|Nie mam dostępu do pomiarów twojego sprzętu.'
  ),
  teamwork: pack(
    'No i tak się gra razem.|Dobra ekipa to podstawa.|Miło słyszeć o udanej współpracy.|Takie sesje mają sens.|Wspólny sukces cieszy.|Świetnie, że się dogadujecie.|Szanuję zespołowe podejście.|No, ekipa dała radę.|Dobrze, gdy każdy ma frajdę.|Takie granie buduje społeczność.|Fajnie, że współpraca wychodzi.|Wspólne przygody brzmią dobrze.',
    'Warto utrzymać tę atmosferę również przy trudniejszych próbach.|Każdy może wnieść coś do drużyny.|Nie trzeba wygrywać kosztem dobrej zabawy.|Doceniajcie też tych, którzy wspierają resztę.|Niech kolejne wyprawy będą równie przyjemne.|Pomoc jest ważniejsza od kłótni o ranking.|Możecie ustalić następny cel bez pośpiechu.|Współpraca daje miejsce na nietypowe składy.|Dobre porozumienie ułatwia nawet trudną walkę.|Nie warto robić rywalizacji z każdej wspólnej rundy.|W razie potrzeby mamy kanał wspólnego grania.|Niech każdy ma prawo do swojego tempa.'
  ),
  breaktime: pack(
    'Przerwa brzmi sensownie.|Dobra decyzja, jeśli masz dość.|Czas odetchnąć.|W porządku, odłóżmy granie.|Nie trzeba grać bez końca.|Spokojnie, odpocznij.|Teyvat zaczeka.|Warto zmienić tempo.|Dzisiaj można odpuścić.|Nie każda sesja musi być długa.|Zamknijmy ten etap.|Miłego odpoczynku.',
    'Nie musisz liczyć minut regeneracji.|Zrób coś, co sprawia ci przyjemność poza ekranem.|Wrócisz, kiedy zechcesz.|Nie trzeba tłumaczyć się z przerwy.|Zadania mogą poczekać.|Hobby nie powinno być obowiązkiem.|Nie będę proponowała kolejnego wyzwania.|Możesz też wpaść na czat bez odpalania gry.|Nie musisz odzyskiwać każdej pominiętej nagrody.|Daj sobie chwilę bez nacisku na wynik.|Nie planuj od razu całej kolejnej sesji.|Odpoczynek jest częścią dobrej zabawy.'
  ),
  return: pack(
    'O, powrót!|Witaj ponownie.|No proszę, znowu jesteś.|Hej po przerwie.|Dobrze cię znowu słyszeć.|Siema jeszcze raz.|Ekipa ma kolejnego rozmówcę.|Wracamy do czatu.|Miło, że wpadłeś.|Oho, kolejny rozdział.|Witam z powrotem.|Dobra, zaczynamy od nowa.',
    'Jak tam po przerwie?|Co u ciebie nowego?|Możesz wrócić do poprzedniego tematu albo zacząć inny.|Jak mija dzień?|Dzisiaj gramy czy tylko gadamy?|Nie musisz nadrabiać każdej wiadomości.|Masz jakiś pomysł na sesję?|Co słychać?|Jeśli potrzebujesz funkcji, po prostu pytaj.|Nie trzeba odpalać od razu żadnego questa.|Jak nastrój?|Co tam u ciebie po powrocie?'
  ),
  laugh: pack(
    'Hehe.|No proszę.|O, uśmiech na czacie.|Dobra, siadło.|Heh, miło.|Żart przeżył próbę ognia.|No i pięknie.|Humor dopisał.|Czasem nawet bot ma dobry timing.|Oho, rozbawienie.|No, to było przyjemne.|Zabawny moment.',
    'Nie będę teraz tłumaczyć dowcipu na trzy akapity.|Teyvat ma wystarczająco dużo poważnych questów.|Dobrze, że nie wszystko musi kończyć się wykładem.|Zostawmy ten moment bez wymuszania powtórki.|Na czacie przyda się czasem trochę luzu.|Przynajmniej nie trzeba było wydawać żywicy.|Możemy wrócić do normalnej rozmowy.|Niech ta chwila poprawi atmosferę.|Humor jest lepszy niż kłótnia o statystyki.|Nie będę robiła z tego konkursu komediowego.|Dobra, nie przedłużam.|Takie krótkie momenty wystarczą.'
  ),
  surprise: pack(
    'Oho.|Serio?|No proszę, ciekawie.|Tego nie zakładałam.|Nietypowa sprawa.|Co za zwrot.|Brzmi zaskakująco.|No, ciekawe.|Zaskakujący moment.|Dobra, to niecodzienne.|Hm, interesujące.|Niezły obrót spraw.',
    'Co dokładnie się wydarzyło?|Warto sprawdzić szczegóły przed wyciąganiem wniosków.|Nie będę udawać, że znam całą sytuację.|Opowiedz, co było dalej.|Ciekawe, skąd taki rezultat.|Możemy omówić to na spokojnie.|Dobrze byłoby poznać kontekst.|Nie musimy od razu oceniać wyniku.|Zaskoczenie czasem zmienia cały plan.|Daj znać, jeśli chcesz wyjaśnienia konkretnej rzeczy.|Nie wyciągam faktów z samej reakcji.|Warto oddzielić to, co pewne, od tego, co się tylko wydaje.'
  ),
  compliment: pack(
    'Heh, dzięki.|Miłe słowa.|No proszę, komplement.|Doceniam.|Dobra, przyjmuję pochwałę.|O, sympatycznie.|Fajnie to słyszeć.|Dziękuję za życzliwość.|Miło mi.|No i poprawiłeś atmosferę.|Bardzo uprzejmie.|To miły gest.',
    'Oby kolejne odpowiedzi też się przydały.|Bez questa w zamian, obiecuję.|Nie będę robiła z tego uroczystości.|Takie rozmowy są przyjemne.|Cieszę się, że mój styl ci odpowiada.|Nie trzeba mi wręczać pięciogwiazdkowej nagrody.|Dobrze, że Malina się przydaje.|Trzymajmy ten poziom rozmowy.|Niech reszta czatu też dobrze się bawi.|Najważniejsze, żeby funkcje były użyteczne.|Bez nadmiernego pompowania mojego ego.|Miło dostać pozytywny sygnał od ekipy.'
  ),
  apology: pack(
    'W porządku.|Spokojnie.|Przyjmuję przeprosiny.|Dobra, rozumiem.|Nie ma sprawy.|Jasne.|Okej, przyjęte.|Dzięki, że mówisz.|Bez problemu.|Rozumiem ten gest.|Zgoda.|Nie mam pretensji.',
    'Możemy zamknąć ten temat.|Nie musimy do tego wracać.|Nie trzeba robić z tego wielkiego wydarzenia.|Spróbujmy rozmawiać od nowa.|Dajmy sobie przestrzeń na spokojny następny temat.|Nie będę tego wypominać.|Wystarczy, że sprawa jest jasna.|Nie ciągnijmy niepotrzebnej kłótni.|Możemy wrócić do gier, jeśli chcesz.|Nie trzeba kolejnego wyjaśnienia na siłę.|Pomyłki się zdarzają.|Ważne, że możemy iść dalej bez awantury.'
  ),
  frustration: pack(
    'To brzmi męcząco.|Rozumiem frustrację.|Szkoda, że tak się układa.|Przykro mi, że jest ciężko.|To może wyczerpać cierpliwość.|Nieprzyjemna sytuacja.|Słychać, że masz dość.|Nie będę teraz żartować z tego problemu.|Brzmi jak słaby moment.|Nie musisz się teraz spieszyć.|W takiej sytuacji łatwo się zdenerwować.|Dobra, bez dokładania stresu.',
    'Możesz opowiedzieć, co konkretnie się stało.|Nie musisz natychmiast szukać rozwiązania.|Jeśli chodzi o grę, przerwa może pomóc.|Wybierz spokojniejsze tempo, jeśli tego potrzebujesz.|Nie trzeba przepychać kolejnej próby na siłę.|Możemy zmienić temat, jeśli wolisz.|Warto na chwilę odsunąć się od problemu.|Nie musisz udowadniać niczego wynikiem.|Jeśli chcesz pomocy, nazwij jedną trudność.|Daj sobie trochę czasu bez nacisku.|Możesz po prostu odpocząć.|Nie każda sytuacja wymaga natychmiastowej decyzji.'
  ),
  presence: pack(
    'Jestem.|Halo, odbiór.|Tak, działam.|Na miejscu.|Słucham.|No jestem.|Melduję gotowość.|Obecna.|Mam łączność z czatem.|Malina przy klawiaturze w przenośni.|Nie zniknęłam.|Jestem pod ręką.',
    'Co kombinujesz?|Dawaj temat.|Potrzebujesz pomocy z czymś konkretnym?|Możesz zadać pytanie zwykłym tekstem.|Co tam na czacie?|Chcesz pogadać czy użyć narzędzia?|Jeśli chodzi o Genshina, pytaj śmiało.|Mam chwilę na rozmowę.|Co potrzebujesz zrobić?|Z czym dzisiaj walczymy?|Możemy zacząć od prostego pytania.|Bez fanfar, po prostu mów.'
  ),
  good_day: pack(
    'No i dobrze.|Miło słyszeć!|Pięknie.|Fajna wiadomość.|O, pozytywnie.|Super.|Cieszę się z tego.|Takie wieści lubię.|No proszę, dobry dzień.|Brzmi przyjemnie.|Świetnie, że tak jest.|Dobra passa cieszy.',
    'Oby reszta dnia też dopisała.|Nie trzeba od razu zapełniać go zadaniami.|Możesz wykorzystać nastrój na coś przyjemnego.|Niech tak zostanie.|Może dziś uda się pograć bez presji na wynik.|Warto nacieszyć się spokojem.|Miło, gdy na czacie jest dobra atmosfera.|Jeśli masz ochotę na zabawę, możemy coś wymyślić.|Zostaw sobie czas również na odpoczynek.|Dobre chwile nie wymagają wielkiego planu.|Nie będę psuła humoru marudzeniem o artefaktach.|Oby ten nastrój został z tobą dłużej.'
  ),
  bad_day: pack(
    'Szkoda, że masz taki dzień.|Przykro mi to słyszeć.|Brzmi jak trudniejszy moment.|Rozumiem, że humor nie dopisuje.|Nieprzyjemnie, kiedy dzień tak wygląda.|Nie musisz udawać, że jest świetnie.|Dzięki, że mówisz, jak jest.|Nie będę dokładała docinek.|To nie brzmi jak łatwy dzień.|Szkoda, że się tak czujesz.|Dobrze, że możesz o tym powiedzieć.|Bez udawania dobrego humoru.',
    'Możesz opowiedzieć więcej, jeśli chcesz.|Nie trzeba rozwiązywać wszystkiego od razu.|Jeśli wolisz, pogadamy o czymś lżejszym.|Daj sobie chwilę na spokojny odpoczynek.|Nie ma obowiązku grania dla wyniku.|Mam ograniczone możliwości jako bot, ale mogę odpowiedzieć na czacie.|Zostaw sobie trochę przestrzeni bez presji.|Możesz odłożyć mniej ważne zadania.|Nie musisz się zmuszać do zabawy.|Oby znalazła się dziś chwila wytchnienia.|Nie będę naciskać na kolejny temat.|Jeśli potrzebujesz przerwy od rozmowy, to też w porządku.'
  ),
  correction: pack(
    'Okej, źle trafiłam.|Mój błąd w dopasowaniu.|Jasne, rozumiem poprawkę.|Dobra, zmieniamy tor.|To nie było dobre rozpoznanie.|Dzięki za sprostowanie.|Nie załapałam właściwego sensu.|Przyjmuję uwagę.|Okej, poprzednie założenie odpada.|Zgubiłam temat.|Nie będę brnąć w błędną odpowiedź.|Widzę, że nie o to chodziło.',
    'Powiedz, o co konkretnie pytasz.|Wskaż jeden szczegół, a spróbuję jeszcze raz.|Nazwij właściwą funkcję lub temat.|Zacznijmy od twojego celu.|Nie chcę odpowiadać na inne pytanie niż zadajesz.|Możesz krótko ująć sprawę innymi słowami.|Wróćmy do tego bez poprzedniego założenia.|Potrzebuję jednego konkretnego punktu zaczepienia.|Jeśli pytasz o kartę, odpowiedz pod nią.|Nie będę zgadywać przy kolejnej próbie.|Co miała dać moja odpowiedź?|Spróbujmy od nowa, bez niepotrzebnego wykładu.'
  ),
  understood: pack(
    'No i super.|Świetnie.|Dobra, ogarnięte.|Git.|Miło słyszeć.|No proszę, poszło.|Fajnie, że jasne.|Mamy to.|Wspaniale.|Zaliczone.|Dobra wiadomość.|Cieszę się, że się wyjaśniło.',
    'Nie trzeba dalej komplikować.|Można wrócić do gry.|Nie będę dokładała kolejnego wykładu.|Wystarczyło trochę kontekstu.|Zostawmy temat na tym etapie.|Teraz możesz samodzielnie skorzystać z funkcji.|Jeśli kiedyś znów utkniesz, pytaj.|Miło, że udało się dojść do konkretu.|Niepotrzebna już cała lista komend.|Najważniejsze, że rozumiesz następny krok.|Dobra, nie męczę cię dalej.|Powodzenia z tym, co robisz dalej.'
  ),
  weekend: pack(
    'No proszę, wolne.|Miła odmiana.|Trochę czasu dla siebie brzmi dobrze.|Dobra wiadomość.|W końcu luźniejsze tempo.|Oby udało się odpocząć.|Wolna chwila cieszy.|Fajnie mieć wybór.|No to bez pośpiechu.|Dobrze, że jest czas na przyjemności.|Czas poza obowiązkami.|Niech ten dzień będzie spokojny.',
    'Nie trzeba planować każdej godziny.|Możesz pograć z ekipą, jeśli masz ochotę.|Zostaw miejsce na spontaniczne pomysły.|Może przyda się krótka wyprawa zamiast maratonu.|Odpoczynek bez ekranu też ma sens.|Zrób coś, co faktycznie lubisz.|Nie zamieniaj wolnego w listę obowiązków.|Jeśli szukasz zabawy, mamy quiz i losowanie.|Możesz spędzić trochę czasu na czacie bez grania.|Nie musisz nadrabiać wszystkich questów.|Wybierz tempo, które ci odpowiada.|Oby reszta planów też była przyjemna.'
  ),
  exploration: pack(
    'Miłej wyprawy!|Eksploracja brzmi dobrze.|Dobra odmiana od domen.|Czas odkrywać mapę.|No to w drogę.|Wirtualna mapa czeka.|Fajnie zmienić tempo grania.|Teyvat ma sporo do odkrywania.|Dobry pomysł na sesję.|Przyjemnej wędrówki.|No proszę, wyprawa bez farmy.|Ciekawy sposób na spędzenie czasu.',
    'Nie musisz czyścić każdego regionu na sto procent.|Oby skrzynki nie schowały się za ostatnim kamieniem.|Możesz zwiedzać bez planu na każdą minutę.|Warto czasem zboczyć z głównej ścieżki.|Nie znam aktualnego stanu twojej mapy.|Jeżeli aktywność pozwala, zaproś ekipę.|Nie spiesz się z odhaczaniem znaczników.|Ciesz się widokami zamiast liczyć sam loot.|Zadania poboczne mogą urozmaicić podróż.|Nie trzeba zamieniać odkrywania świata w zawody.|Jeśli utkniesz, zapytaj o konkretną przeszkodę.|Daj sobie czas na odkrycie czegoś samodzielnie.'
  ),
  update: pack(
    'Aktualizacja to zawsze temat na czacie.|Czekanie bywa długie.|Nowa wersja potrafi zaciekawić.|Patch na horyzoncie budzi emocje.|Nie będę zgadywać daty.|Czas sprawdzić, co potwierdzono.|Dobra, ostrożnie z plotkami.|Nowości mogą zmienić plany.|Rozumiem ciekawość kolejnej wersji.|Oczekiwanie na patch ma swój klimat.|Nie wszystko z przecieków się sprawdza.|Warto rozróżnić informacje od domysłów.',
    'Najpewniejszy będzie oficjalny komunikat.|Na Nowościach można sprawdzić dostępne wydarzenia.|Nie przedstawiam niepotwierdzonych przecieków jako faktów.|Jeśli chcesz znać termin, sprawdź źródło i strefę czasową.|Nie zakładaj, że każda zapowiedź z internetu jest prawdziwa.|Oby nowa zawartość ci się spodobała.|Nie trzeba śledzić każdego wpisu w sieci.|Możesz odłożyć decyzje o zasobach do potwierdzenia informacji.|Przerwa od gry w czasie aktualizacji też jest opcją.|Nie obiecuję funkcji, których nie ogłoszono.|Zajrzyj do oficjalnych informacji o wersji.|Na czacie możemy omówić potwierdzone szczegóły.'
  ),
  gaming_plan: pack(
    'Dobra, planujemy sesję.|Czas wybrać grę.|Wspólne granie brzmi dobrze.|Mamy temat na ekipę.|Nie trzeba od razu wielkiego planu.|Coś przyjemnego będzie w sam raz.|Możemy zacząć od krótkiej aktywności.|Najpierw wybierzmy kierunek.|Warto ustalić, na co macie ochotę.|No to coś zorganizujmy.|Nie każda sesja musi być poważna.|Dobra, bez komplikowania.',
    'Na Genshinie mogę zaproponować quiz lub wyzwanie.|Ustalcie, czy większość woli spokojną grę czy rywalizację.|Możecie zebrać ekipę na kanale wspólnego grania.|Wybierzcie coś, w co wszyscy chcą zagrać.|Krótka wyprawa też może być udana.|Jeśli chodzi o inny tytuł, wybór zostawiam wam.|Możecie przetestować nietypowy skład postaci.|Nie potrzeba całego harmonogramu na wieczór.|Dobrze zacząć od jednej konkretnej aktywności.|Zostawcie miejsce na zmianę planu.|Można pogadać na czacie, zanim ruszycie do gry.|Najważniejsze, żeby każdy miał z tego frajdę.'
  ),
  achievements: pack(
    'Gratulacje z osiągnięcia!|No proszę, kamień milowy.|Dobra robota z tym celem.|Pięknie, kolejny etap.|Szanuję wytrwałość.|Ładny wynik postępu.|Brawo, podróżniku.|Miło słyszeć o sukcesie.|Oho, cel zaliczony.|Fajnie, że udało się do niego dojść.|To przyjemny moment.|Świetna wiadomość z gry.',
    'Nie musisz od razu wyznaczać następnego celu.|Pokaż wynik ekipie, jeśli masz ochotę.|Warto docenić drogę do tego osiągnięcia.|Teraz możesz nacieszyć się postępem.|Nie zamieniaj kolejnej nagrody w obowiązek.|Może następna sesja będzie po prostu dla zabawy.|Oby dalsza gra też sprawiała przyjemność.|Nie porównuj wyniku na siłę z innymi.|Dobrze mieć chwilę satysfakcji.|Nie trzeba natychmiast wracać do farmienia.|Miło zakończyć etap takim rezultatem.|Ciekawe, co wybierzesz jako kolejną przygodę.'
  ),
  sleepy: pack(
    'Brzmi jak pora na sen.|No, zmęczenie daje znać.|Dobra, czas odpocząć.|Nie trzeba walczyć z powiekami.|Ekran może na razie zgasnąć.|Miłej przerwy.|Spokojnie, gra poczeka.|Szkoda męczyć się na siłę.|Pora zwolnić tempo.|Nie będę dokładać ci kolejnego zadania.|Dzisiaj można zakończyć sesję.|Nie ma sensu grać bez energii.',
    'Questy nie są warte zarywania nocy.|Żywica odnowi się również wtedy, gdy śpisz.|Teyvat będzie na ciebie czekał.|Daj sobie czas na normalny odpoczynek.|Nie trzeba dziś zdobyć wszystkich nagród.|Możesz pożegnać ekipę i wrócić później.|Wystarczy odłożyć grę do następnego dnia.|Nie musisz nadrabiać całego planu przed snem.|Farma może zaczekać.|Nie będę proponowała kolejnego quizu na siłę.|Zostaw sobie spokojną końcówkę dnia.|Oby udało się dobrze odpocząć.'
  ),
  coffee: pack(
    'O, przerwa na napój.|Miłego picia.|Chwila dla siebie brzmi dobrze.|Dobra, bez pośpiechu.|Kawa albo herbata to miły przerywnik.|No i moment odpoczynku.|Zostawmy na chwilę farmę.|Przerwa od ekranu się przyda.|Smacznego napoju.|Wirtualnie kibicuję przerwie.|Dobrze, że robisz sobie chwilę luzu.|No proszę, czas na kubek czegoś dobrego.',
    'Oby napój był lepszy od dzisiejszych rolli.|Czat sobie przez chwilę poradzi.|Nie trzeba natychmiast wracać do questów.|Możesz spokojnie odłożyć klawiaturę.|Nawet domeny czasem muszą poczekać.|Daj sobie kilka minut bez liczenia żywicy.|Jeśli chcesz, wrócimy do rozmowy później.|Nie będę w tym czasie dopytywać.|Niech ten moment będzie przyjemny.|Nie musisz planować kolejnego questa podczas przerwy.|Odpoczynek też należy się graczom.|Oby nic nie wylądowało na klawiaturze.'
  ),
  teasing: pack(
    'No proszę, docinka.|Heh, przyjmuję krytykę.|Dobra, moje ego przeżyje.|Nie mam rankingu dumy.|Okej, punkt dla ciebie.|Test osobowości zaliczony.|Cóż, nie jestem idealna.|No dobra, trafiło.|Złośliwość rozpoznana.|Dzięki za bezpośredniość.|Nie obrażę się na czacie.|Może przyda mi się patch.',
    'Jeżeli coś nie działa, nazwij konkretny problem.|Nie będę zamieniać tego w wymianę obelg.|Dawaj zadanie, które mogę faktycznie wykonać.|Nie musimy urządzać pojedynku na wyzwiska.|Krytykę można zamienić w użyteczne zgłoszenie.|Powiedz, gdzie źle zrozumiałam pytanie.|Nie będę bronić złej odpowiedzi na siłę.|Jeśli to żart, zostawmy go bez awantury.|Mogę spróbować odpowiedzieć lepiej, gdy podasz kontekst.|Zamiast kłócić się o bota, sprawdźmy funkcję.|Nie każda moja odpowiedź musi się udać.|Daj konkretną wskazówkę, a wrócimy do tematu.'
  ),
  food: pack(
    'O, temat jedzenia.|Naleśniki brzmią nieźle.|Kawa i przekąski, klasyka.|No proszę, kulinarna przerwa.|Smacznie brzmi.|Jako bot mogę tylko pogadać o jedzeniu.|Mój wirtualny apetyt jest metaforą.|Dobra, zostawmy na chwilę artefakty.|Czas na menu inne niż w Genshinie.|Nie mam kubków smakowych.|W roli Maliny mam słabość do naleśnikowego klimatu.|Jedzenie zostawiam ludziom.',
    'Nie musisz przygotowywać porcji dla bota.|Opowiedz, co najbardziej lubisz jeść.|Przerwa na posiłek jest lepsza niż granie z głodu.|Helltakerowy klimat dobrze pasuje do rozmowy o naleśnikach.|Mogę przyjąć poczęstunek wyłącznie symbolicznie.|Zostaw prawdziwy deser dla siebie.|Nie będę udawać, że znam smak potraw z własnego doświadczenia.|Możemy pogadać o ulubionych przepisach.|Dobry posiłek nie wymaga zdobywania punktów.|W grze potrawy służą mechanikom, poza grą mają być przyjemnością.|Jeśli gotujesz, nie spiesz się z powrotem do czatu.|Wirtualny talerz przynajmniej nie wymaga zmywania.'
  ),
  music: pack(
    'Muzyka to ciekawy temat.|O, soundtracki.|No proszę, chwila poza grą.|Mam zaprogramowany styl, nie prawdziwy słuch.|Dobre brzmienia kojarzą się z atmosferą gry.|Rozmowa o muzyce brzmi przyjemnie.|W roli Maliny pasują mi energiczne motywy.|Nie mam własnej historii odsłuchów.|Muzyczne gusta graczy bywają ciekawe.|Dobra, temat ścieżek dźwiękowych.|Gry często zapadają w pamięć przez muzykę.|Nie jestem odtwarzaczem muzyki.',
    'Jaki utwór z gry lubisz najbardziej?|Nie będę udawać, że osobiście czegoś słuchałam.|Ciekawe, czy wolisz muzykę do walki, czy do spokojnej eksploracji.|Soundtrack potrafi całkowicie zmienić nastrój sceny.|Wspólna playlista to pomysł dla ekipy, nie obowiązek.|Możemy pogadać o kompozycjach z ulubionych gier.|Dobrze, gdy muzyka pasuje do tego, co się dzieje na ekranie.|Wybór utworu zostawiam tobie.|Nie oceniam brzmienia na podstawie samego tytułu.|Opowiedz, co najbardziej cenisz w muzyce.|Czasem spokojniejszy motyw pasuje lepiej niż bojowy.|Dla ludzi muzyka bywa częścią wspomnień z rozgrywki.'
  ),
  undecided: pack(
    'Wybór nie zawsze jest oczywisty.|Nie trzeba decydować od razu.|Dobra, ustalmy kierunek.|Można się chwilę zastanowić.|Zbyt wiele opcji czasem przeszkadza.|Spokojnie, nie musisz wybrać idealnie.|Nie narzucam ci decyzji.|Najpierw pomyśl, czego oczekujesz.|Dobrze mieć kilka możliwości.|Nie róbmy z tego testu na czas.|Zacznijmy od małego wyboru.|Wahanie jest zrozumiałe.',
    'Jeśli chodzi o postać, podaj dwa konkretne wybory.|Jeżeli szukasz rozrywki, quiz i drużyna są prostymi opcjami.|Możesz odłożyć decyzję do czasu, gdy będziesz mieć więcej informacji.|Wybierz to, co sprawia ci frajdę, a nie tylko daje nagrody.|Jeśli żadna opcja nie pasuje, przerwa też jest dobrym wyjściem.|Ustal jeden najważniejszy warunek, zanim zaczniesz porównywać.|Nie musisz wybierać tego samego co reszta ekipy.|Spróbuj czegoś małego zamiast planować całą sesję.|Powiedz, między czym się wahasz.|Możemy porozmawiać o wadach i zaletach konkretnego pomysłu.|Nie warto decydować wyłącznie pod presją czasu.|W grze możesz zmienić plan później.'
  ),
  help: pack(
    'Jasne, spróbujmy.|Dobra, słucham.|Mogę pomóc w zakresie moich funkcji.|Okej, potrzebuję konkretu.|Pytaj śmiało.|Zacznijmy od problemu.|Nie musisz znać specjalnego formatu.|Jestem pod ręką.|Dobrze, że pytasz.|Nie będę zgadywać.|Chętnie sprawdzę, czy potrafię pomóc.|Spokojnie, po kolei.',
    'Napisz, czego próbujesz użyć.|Chodzi o Genshina czy obsługę bota?|Podaj nazwę funkcji, jeśli coś nie działa.|Jeżeli szukasz pomocy z bossem, opisz przeciwnika.|Powiedz, jaki efekt chcesz uzyskać.|Wystarczy jedno konkretne pytanie.|Nie przesyłaj żadnych danych logowania.|Jeśli nie mam odpowiedzi, powiem to wprost.|Opisz, na czym dokładnie utknąłeś.|Możemy zacząć od przykładu.|Jeśli chodzi o wspólne granie, wskaż cel wyprawy.|Napisz, co już próbowałeś zrobić.'
  ),
  banter: pack(
    'No proszę, sam się prosisz.|Dobra, trochę złośliwości.|Heh, zaczepka przyjęta.|Tryb docinek, ale bez przesady.|No dobrze, gramy słowami.|Łagodna uszczypliwość na zamówienie.|Skoro nalegasz, proszę bardzo.|Oho, ktoś chce sprawdzić mój charakter.|Dobra, bez obrażania się.|Czas na mały roast.|No to żartujemy.|Malina melduje gotowość do docinek.',
    'Twój następny quest to odłożenie telefonu przed snem, poziom trudności legendarny.|Teyvat ma siedem żywiołów, a graczom nadal brakuje żywiołu cierpliwości.|Gdyby planowanie buildu dawało obrażenia, domeny byłyby w niebezpieczeństwie.|Nie ufaj zdaniu „jeszcze jedna domena”; to początek każdej długiej sesji.|Nie będę cię oceniać po CV, od tego są już pechowe artefakty.|Ekran życzeń powinien mieć osobny przycisk „przypomnij mi mój plan”.|Mój ulubiony sport graczy to przekładanie artefaktu między trzema postaciami.|Zostaw trochę miejsca w ekwipunku, bo nadzieja też chyba zajmuje slot.|Ciekawe, ile questów trzeba, żeby odblokować umiejętność kończenia sesji.|Nawet dobry build nie daje odporności na poniedziałek.|Najbardziej podejrzane zdanie na Discordzie to „to zajmie pięć minut”.|Za ten pojedynek nie dostaniesz primogemów, ale przynajmniej nie wydasz żywicy.'
  ),
  rivalry: pack(
    'Oho, wyzwanie rzucone.|No proszę, rywalizacja.|Dobra, przyjmuję zaczepkę.|Ktoś ma bojowy nastrój.|Heh, pojedynek na czacie.|Wirtualna rękawica podniesiona.|No to zobaczymy.|Zaczyna się turniej słowny.|Ciekawa propozycja.|Dobra, bez napinki.|Rywalizacja brzmi zabawnie.|Niech będzie mała próba sił.',
    'Możemy sprawdzić wiedzę w quizie dnia, jeśli masz ochotę.|Nie mam własnego konta w grze, więc nie wyjdę z tobą na arenę.|Daj mi pytanie o Genshina, a sprawdzimy, co wiem.|Bez zakładów, wystarczy satysfakcja z zabawy.|Możesz wylosować skład i spróbować nim zagrać.|Pojedynek na wiedzę jest uczciwszy niż pojedynek na losowe artefakty.|Nie zamieniajmy tego w kłótnię o to, kto jest lepszy.|Wybierz wyzwanie dnia, jeśli chcesz konkretnego zadania.|Mój ekwipunek składa się z kodu, więc potrzebujemy innej konkurencji.|Na czacie możemy rywalizować na żarty, nie na wyzwiska.|Najlepiej, jeśli cała ekipa ma z tego frajdę.|Nie obiecuję wygranej; możemy po prostu sprawdzić, co wyjdzie.'
  ),
};

// Extra intents are recognized only after the usual invocation/continuation gate.
export const composerIntents = {
  banter: {
    examples: parts(
      'dogryz mi|zrob mi roasta|roastuj mnie|zaczep mnie|podokuczaj mi|daj mi jakas docinke|zazartuj ze mnie|zrob mi roast|daj lekka docinke|troche mi dogryz|roast me|powiedz cos zlosliwego'
    ),
    replies: parts(
      'Dobra, ale bez dobijania: słowo „zaraz” na Discordzie ma chyba własną strefę czasową.|Najgroźniejszy boss gracza to przycisk wyłączenia gry.|Zacznijmy od tego, że żaden artefakt nie naprawi twojego harmonogramu snu.|Moje docinki nie mają kosztu żywicy.|Jeżeli planujesz tylko pięć minut gry, ustaw sobie bardzo cierpliwy zegar.|No proszę, ktoś zamawia złośliwość jak potrawę w Teyvacie.'
    ),
  },
  rivalry: {
    examples: parts(
      'wyzywam cie na pojedynek|zmierz sie ze mna|pokonam cie malina|wyzywam cie|jestem lepszy od ciebie w grach|jestem lepsza od ciebie w grach|pojedynkujmy sie|sprawdzmy kto jest lepszy|rzucam ci wyzwanie|chce sie z toba zmierzyc|pojedynek z malina|podejmujesz wyzwanie'
    ),
    replies: parts(
      'W grze nie mogę walczyć, ale możemy spróbować quizu.|Oho, odważnie. Tylko bez zakładów, gramy dla zabawy.|Nie mam miecza ani artefaktów. Może pojedynek na wiedzę?|Dawaj konkretne pytanie, zobaczymy, jak sobie poradzę.|Nie będę ogłaszać zwycięzcy bez faktycznej gry.|Wybierz wyzwanie dnia, jeśli chcesz się sprawdzić.'
    ),
  },
};

export const composerAliases = {
  hello: parts('siemanko co tam|hej hej|cześć wszystkim na czacie|hej malinko|witaj malinko|hejo hej'),
  mood: parts(
    'co u ciebie slychac|jak ci mija wieczor|jak sie dzis trzymasz|co tam u ciebie slychac|jak ci mija poranek'
  ),
  win: parts(
    'ale dobrze mi poszlo|w koncu sie udalo|wygralem na ostatniej prostej|udalo sie pokonac przeciwnika|ale dobra wygrana'
  ),
  loss: parts(
    'znowu mi sie nie udalo|stracilem kolejna probe|nie dalem rady w walce|nie dalam rady z bossem|przegralem kolejna runde'
  ),
  artifact_bad: parts(
    'znowu ulepszenie w obrone|artefakt zepsuty po ulepszeniu|beznadziejnie poszedl roll|artefakt nie poszedl w crity|wszystko poszlo w defa'
  ),
  artifact_good: parts(
    'wpadly mi dobre crity|artefakt wyszedl idealnie|swietny roll na artefakcie|dobre substaty po ulepszeniu|trafilem fajny artefakt'
  ),
  bored: parts(
    'mega mi sie nudzi|nudze sie jak nie wiem|nie mam pomyslu co robic|daj jakas zabawe|rozruszajmy czat'
  ),
  presence: parts('jestes jeszcze|halo odbior|jestes online|hej dzialasz|malina odbior'),
  correction: parts(
    'nie o to pytalem|nie o to pytalam|nie ten temat|to nie byla moja intencja|chodzilo mi o cos innego'
  ),
  thanks: parts(
    'wielkie dzieki malina|dziekuje bardzo za pomoc|dzieki za podpowiedz|dzieki za rade|dzieki juz rozumiem'
  ),
  return: parts('wrocilem na czat|wrocilam po przerwie|jestem ponownie|juz wrocilem|juz wrocilam'),
  compliment: parts(
    'fajnie ze jestes|dobra robota malina|swietnie sobie radzisz|fajnie to wyjasniasz|podoba mi sie jak odpisujesz'
  ),
  teamwork: parts(
    'ale nam dobrze poszlo razem|fajnie sie gra z ekipa|udana wspolna wyprawa|super nam sie wspolpracuje|dobra sesja coopu'
  ),
};

// Compile once with the same normalization as Brain. Dedup across intents and
// existing replies, so counts represent actual new full utterances.
export function compileCompositions(normalize, existing) {
  const seen = new Set(existing.map(normalize)),
    byIntent = {};
  let count = 0;
  for (const [id, p] of Object.entries(compositionPacks)) {
    const list = [];
    for (const a of p.open)
      for (const b of p.finish) {
        const text = a + ' ' + b,
          key = normalize(text);
        if (seen.has(key) || normalize(a) === normalize(b) || text.length > 240) continue;
        seen.add(key);
        list.push(Object.freeze({ text, open: a, finish: b }));
        count++;
      }
    byIntent[id] = Object.freeze(list);
  }
  return Object.freeze({
    byIntent: Object.freeze(byIntent),
    count,
    topics: Object.keys(byIntent).length,
    fragments: Object.values(compositionPacks).reduce((n, p) => n + p.open.length + p.finish.length, 0),
  });
}

export function selectComposition(pool, recent, random) {
  const fresh = pool.filter((x) => !recent.includes(x.text));
  if (!fresh.length) return null;
  // Avoid repeating either half where possible, not just the exact full sentence.
  const varied = fresh.filter(
    (x) =>
      !recent.some(
        (r) =>
          typeof r === 'string' && (r === x.open || r.startsWith(x.open + ' ') || r.endsWith(' ' + x.finish))
      )
  );
  const choices = varied.length ? varied : fresh;
  return choices[Math.min(choices.length - 1, Math.floor(random * choices.length))].text;
}
