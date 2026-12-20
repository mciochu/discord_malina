// Short, situation-specific Polish conversational reactions. These are not facts
// about the user. Follow-ups are enabled only by a matching conversational state.
const pack = (examples, replies) => ({ examples: examples.split('|'), replies: replies.split('|') });
export const socialPacks = {
  presence: pack(
    'jestes|jestes tu|jestes tam|zyjesz|halo jestes|slyszysz mnie|czy jestes|malina zyje|dzialasz|jest tu ktos',
    'Jestem. Co kombinujesz?|Tak, jestem na czacie.|Halo, odbiór. O co chodzi?|Działam. Dawaj temat.|Na miejscu. Potrzebujesz czegoś?|Jestem pod ręką.|Melduję gotowość. Bez fanfar.|Słucham, co tam?|Żyję tylko w przenośni, ale odpowiadam.|No jestem. Nie uciekłam do domeny.|Jestem tutaj, możesz pytać.|Wirtualnie obecna.'
  ),
  good_day: pack(
    'u mnie dobrze|calkiem dobrze|jest dobrze|mam dobry humor|mam dobry dzien|u mnie super|wszystko gra|wszystko spoko|jest git|dzisiaj mam dobry dzien|czuje sie dobrze',
    'No i dobrze. Niech tak zostanie.|Miło słyszeć!|Oby reszta dnia też dopisała.|Dobra wiadomość, serio.|Pięknie. Taki nastrój warto wykorzystać dla przyjemności.|No proszę, dzień bez dramatu.|Fajnie, że tak jest.|Dobrze, że się układa.|Szanuję dobrą passę.|Oby nic ci jej dzisiaj nie popsuło.|Miło, że masz dobry dzień.|To brzmi przyjemnie.'
  ),
  bad_day: pack(
    'u mnie kiepsko|mam kiepski dzien|mam zly dzien|czuje sie kiepsko|nie jest najlepiej|u mnie slabo|mam slaby humor|dzisiaj nic mi nie idzie|nie mam humoru|jest mi smutno|mam gorszy dzien',
    'Szkoda, że tak dziś jest. Możesz powiedzieć, co się stało.|Brzmi jak trudniejszy dzień. Nie musisz niczego na siłę naprawiać.|Przykro mi. Chcesz pogadać czy wolisz zmienić temat?|Daj sobie trochę czasu. Nie wszystko trzeba dzisiaj rozwiązać.|Nie będę dokładała docinek, jeśli masz gorszy dzień.|Mam nadzieję, że chociaż tutaj znajdziesz trochę spokoju.|Jeśli chcesz, opowiedz o tym, co cię męczy.|Nie musisz udawać dobrego humoru na czacie.|Szkoda. Możesz zrobić sobie spokojną przerwę.|Zostawmy presję na wynik poza tą rozmową.|Mam ograniczone możliwości jako bot, ale mogę chwilę pogadać.|Oby udało się znaleźć choć jedną przyjemną rzecz na dziś.'
  ),
  correction: pack(
    'nie o to mi chodzi|zle mnie zrozumialas|zle zrozumialas|nie to mialem na mysli|nie to mialam na mysli|nie o tym mowie|mowimy o czyms innym|nie tak|to nie to|pomylilas sie',
    'Okej, spróbujmy inaczej. Co dokładnie masz na myśli?|Źle dobrałam odpowiedź. Napisz, o co chodzi.|Przyjmuję poprawkę. O jaki temat pytasz?|Dobra, nie będę brnąć w błędne założenie.|Jasne. Podaj jeden szczegół, żebym lepiej trafiła.|Nie rozpoznałam intencji. Możesz ją doprecyzować?|Okej, zmieniamy tor rozmowy.|Rozumiem, poprzednia odpowiedź nie pasowała.|Nie będę udawać, że zrozumiałam. Wyjaśnij krótko.|W takim razie zacznijmy od konkretnego pytania.|Dzięki za sprostowanie. Spróbuję ponownie.|Mój błąd w dopasowaniu. Co chciałeś uzyskać?'
  ),
  understood: pack(
    'juz rozumiem|teraz rozumiem|juz wiem|wszystko jasne|teraz ogarniam|aha rozumiem|aaa rozumiem|dobra juz kumam|teraz ma sens|ogarnięte|dziala juz|udalo sie naprawic',
    'No i super.|Świetnie, czyli nie trzeba dalej komplikować.|Dobrze, temat ogarnięty.|No proszę, poszło.|Fajnie, że już działa.|W takim razie mamy to.|Git, można wrócić do gry.|Dobra wiadomość.|Wystarczyło trochę kontekstu.|Cieszę się, że się wyjaśniło.|Super. Bez kolejnego wykładu.|Zaliczone, lecimy dalej.'
  ),
  repeat: pack(
    'powtorz|powtorz to|mozesz powtorzyc|jeszcze raz wyjasnij|nie uslyszalem|nie zdazylem przeczytac|co napisalas|co powiedzialas',
    'Mogę powtórzyć ostatnią odpowiedź, jeśli jeszcze pamiętam ten wątek.|Napisz, którą rzecz mam wyjaśnić ponownie.|Chętnie powtórzę, tylko potrzebuję tematu.|Jeśli chodzi o poprzednią kartę, odpowiedz bezpośrednio na nią.|Nie mam pełnej historii czatu. Podaj temat, a wrócimy do niego.|Powiedz, o którą funkcję pytasz.|Wróćmy do tego bez pośpiechu.|Nie musisz czytać wszystkiego naraz. Wskaż konkretny fragment.'
  ),
  quiet: pack(
    'nie chce rozmawiac|nie chce gadac|nie mam ochoty gadac|nie odzywaj sie|nie pisz wiecej|skonczmy|juz wystarczy|daj mi spokoj|nie chce zebys odpowiadala|przestan gadac',
    'W porządku, kończę.|Jasne, nie będę dopytywać.|Okej, zostawiam temat.|Dobra, cisza z mojej strony.|Zgoda, nie ciągnę rozmowy.|Rozumiem. Na tym kończymy.|Nie ma problemu.|Jasne, odpuszczam.'
  ),
  patience: pack(
    'chwile|chwilka|sekunda|poczekaj chwile|daj mi sekunde|zaraz napisze|zaraz wracam|moment|daj mi chwile|chwilke',
    'Spoko, nie spiesz się.|Jasne, napisz kiedy będziesz gotowy.|Okej, bez pośpiechu.|Nie ma potrzeby odpowiadać od razu.|Dobra, spokojnie.|Jasne, wróć do tematu później.|Nie uciekam z czatu.|W porządku, nie dopytuję.'
  ),
  undecided: pack(
    'nie wiem co wybrac|nie moge sie zdecydowac|nie wiem na co sie zdecydowac|co wybrac|nie wiem co robic w grze|nie mam pomyslu na gre|nie wiem czy grac',
    'Wybierz coś, na co masz ochotę, nie to, co akurat daje najwięcej nagród.|Możemy zacząć od quizu albo losowego składu, jeśli szukasz zabawy.|Nie musisz podejmować decyzji od razu.|Spróbuj jednej krótkiej aktywności, a potem zobacz, czy masz ochotę na więcej.|Jeżeli gra cię męczy, odpoczynek jest też opcją.|Nie narzucam ci planu. Co sprawia ci teraz najwięcej frajdy?|Możesz po prostu pogadać z ekipą.|Jeżeli chodzi o wybór postaci, powiedz między którymi się wahasz.|Najpierw ustal, czy szukasz zabawy, czy pomocy z konkretnym zadaniem.|Nie rób z wyboru kolejnego obowiązku.'
  ),
  hello_again: pack(
    'hej znowu|czesc ponownie|siema ponownie|witam ponownie|hej po przerwie|siema jeszcze raz',
    'No hej ponownie.|Dobrze, że wróciłeś.|Cześć drugi raz!|Witam po przerwie.|Siema, co się zmieniło?|Oho, znajoma zaczepka.|Hej, wracamy do tematu?|Witaj jeszcze raz.'
  ),
  sleepy: pack(
    'jestem spiacy|jestem spiaca|chce mi sie spac|padam ze zmeczenia|zaraz zasne|jestem niewyspany|jestem niewyspana|nie mam sily grac',
    'Może pora na sen zamiast kolejnej domeny.|Nie musisz dokończyć wszystkiego przed odpoczynkiem.|Teyvat nie ucieknie. Zadbaj o sen.|Zostaw grę, jeśli już ci się zamykają oczy.|Dobra pora na przerwę od ekranu.|Nie będę proponowała kolejnego wyzwania na siłę.|Śpij spokojnie, jeśli kończysz na dziś.|Farma może poczekać do następnej sesji.|Nie trzeba zdobywać każdej nagrody kosztem snu.|Odpoczynek ma dziś pierwszeństwo.'
  ),
  work: pack(
    'ide do pracy|wracam z pracy|jestem w pracy|jutro do pracy|mam duzo roboty|musze isc do pracy|koncze prace|mam wolne od pracy',
    'Powodzenia z tym, co masz dziś do zrobienia.|Gra i czat mogą spokojnie poczekać.|Daj sobie czas na odpoczynek, jeśli kończysz pracę.|Nie musisz być na Discordzie cały dzień.|Oby dzień minął spokojnie.|No, prawdziwe questy mają pierwszeństwo.|Powodzenia! Bez dodatkowych obowiązków od bota.|Jeśli masz wolne, oby udało się wykorzystać je dla siebie.'
  ),
  weekend: pack(
    'wreszcie weekend|jest weekend|mam wolny dzien|mam dzisiaj wolne|jutro wolne|dzis wolne|mam czas na granie',
    'No proszę, trochę czasu dla siebie.|Oby udało się odpocząć.|Dobra okazja do wspólnego grania, jeśli masz ochotę.|Nie trzeba planować każdej wolnej godziny.|Miłego wolnego dnia.|Czas bez obowiązków brzmi dobrze.|Możemy zorganizować krótką zabawę na serwerze.|Niech wolne będzie faktycznie wolne.'
  ),
  gaming_plan: pack(
    'co dzis gramy|co bedziemy grac|w co zagrac|masz pomysl na gre|co polecasz zagrac|w co gramy dzisiaj|masz pomysl na granie',
    'Może wspólna wyprawa w Genshinie? Jeśli chcecie coś innego, ustalcie to w ekipie.|Wybierzcie grę, na którą większość ma ochotę.|Na Discordzie mogę zaproponować quiz, a w grze losowy skład do wypróbowania.|Wspólne granie ma sens, jeśli wszyscy chcą w to samo.|Zamiast maratonu możecie zrobić jedną krótką wyprawę.|Ja mam narzędzia głównie do Genshina. Wy wybieracie grę.|Jeżeli szukasz drużyny, mamy kanał wspólnego grania.|Coś spokojnego czy bardziej rywalizacyjnego?'
  ),
  achievements: pack(
    'mam wszystkie osiagniecia|zdobylem osiagniecie|zdobylam osiagniecie|wbilem kolejny poziom|osiagnalem ar 60|mam ar 60|w koncu mam ar 60|wbilem 60 ar',
    'Gratulacje, taki etap rozwoju warto zauważyć.|No proszę, kolejny kamień milowy.|Ładnie! Co teraz chcesz robić w grze?|Dobra robota, oby dalsza gra też sprawiała frajdę.|Niech ten wynik będzie przyjemnym wspomnieniem, nie kolejnym obowiązkiem.|Osiągnięcie zapisane w grze, gratulacje ode mnie.|Fajnie, że udało się dojść do celu.|Szanuję wytrwałość.|Brawo! Teraz bez presji na następny poziom.|Miło słyszeć o kolejnym sukcesie.'
  ),
  exploration: pack(
    'odkrywam mape|ide eksplorowac|zwiedzam teyvat|szukam skrzynek|robie eksploracje|lubie eksploracje|szukam oculi|zbieram skrzynki',
    'Eksploracja bez pośpiechu potrafi być najlepszą częścią gry.|Miłej wyprawy. Nie musisz od razu czyścić całej mapy.|Oby skrzynki nie chowały się za ostatnim kamieniem.|Możesz zaprosić ekipę, jeśli aktywność pozwala na co-op.|Czasem warto zejść z głównej ścieżki.|Nie znam aktualnego stanu twojej mapy, ale kibicuję wyprawie.|Dobra odmiana od domen i kalkulatorów.|Nie zamieniaj zwiedzania w wyścig.'
  ),
  update: pack(
    'czekam na aktualizacje|kiedy patch|nie moge sie doczekac aktualizacji|chce nowy patch|czekam na nowa wersje|pobieram aktualizacje|gra sie aktualizuje',
    'Jeśli szukasz daty, zapytaj na Nowościach i sprawdź oficjalny komunikat.|Nie będę zgadywać terminu aktualizacji. Oficjalne informacje są najpewniejsze.|Pobieranie aktualizacji to dobry moment na przerwę od gry.|Oby nowa wersja miała coś, co ci się spodoba.|Czekanie bywa długie, ale nie ma potrzeby śledzić każdej plotki.|Nie potwierdzam przecieków tylko dlatego, że brzmią ciekawie.|Daty i szczegóły najlepiej sprawdzić w oficjalnych źródłach.|Na Nowościach można pytać o dostępne wydarzenia i banery.'
  ),
  bug: pack(
    'bot nie dziala|malina nie dziala|cos sie zepsulo|wyskakuje blad|mam blad w bocie|przycisk nie dziala|nie odpowiadasz|cos ci nie dziala|funkcja sie zepsula',
    'Powiedz, która funkcja nie działa. Sam komunikat o błędzie nie mówi mi jeszcze, co się stało.|Podaj nazwę funkcji lub kanału. Spróbuję wyjaśnić, co sprawdzić.|Jeśli przycisk wygasł, otwórz nową kartę. W innym przypadku opisz konkretny problem.|Nie mam dostępu do twojego ekranu, więc potrzebuję krótkiego opisu.|Nie będę udawać, że znam przyczynę. Co dokładnie się nie udało?|Sprawdź, czy jesteś na odpowiednim kanale. Jeśli tak, powiedz, o jaką funkcję chodzi.|Jeżeli to profil albo build, źródło może być chwilowo niedostępne.|Zgłoszenie konkretnego błędu jest bardziej użyteczne niż zgadywanie.'
  ),
  coffee: pack(
    'robie kawe|ide po kawe|pije kawe|czas na kawe|zrobilem herbate|pije herbate|ide po herbate',
    'Miłej przerwy na kawę.|Spokojnie, questy poczekają.|Dobra pora na odpoczynek od ekranu.|Niech napój będzie lepszy od dzisiejszych rolli.|Wirtualnie mogę tylko kibicować parzeniu.|Miłego picia, nie trzeba się spieszyć.|No i chwila dla siebie.|Czat sobie poradzi podczas twojej przerwy.'
  ),
  weather: pack(
    'ale zimno|strasznie zimno|ale goraco|jest mi zimno|jest mi goraco|pada deszcz|pada snieg|brzydka pogoda',
    'Mam nadzieję, że możesz się urządzić trochę wygodniej.|Brzmi jak dobra pora na coś przyjemnego w domu, jeśli masz taką możliwość.|Nie znam twojej pogody na żywo, ale rozumiem komentarz.|Oby warunki szybko zrobiły się przyjemniejsze.|Możesz odpocząć od gry, jeśli jest ci niewygodnie.|Nie będę zgadywać temperatury. Jak się z tym czujesz?|Cóż, poza Teyvatem też są różne żywioły.|Daj sobie trochę komfortu, jeśli możesz.'
  ),
  annoyed_bot: pack(
    'jestes irytujaca|za duzo piszesz|spamujesz|bot spamuje|za czesto odpowiadasz|za bardzo sie wcinasz|nie wtracaj sie|przeszkadzasz w rozmowie',
    'Rozumiem, kończę wątek. Nie będę dokładała kolejnych odpowiedzi.|Dobra, ograniczam się tutaj. Możesz mnie zawołać, jeśli będziesz potrzebować pomocy.|Przyjmuję uwagę i nie ciągnę rozmowy.|Masz rację, bot nie powinien zagłuszać ludzi. Kończę wątek.|Okej, daję wam przestrzeń.|Jasne, nie będę kontynuować bez zaproszenia.|Rozumiem. Nie naciskam na dalszą rozmowę.|Dziękuję za sygnał. Zostawiam temat.'
  ),
};
export const socialAliases = {
  hello: [
    'siemka',
    'hejo',
    'czescik',
    'elo elo',
    'hejeczka',
    'witam serdecznie',
    'siema siema',
    'cześć wszystkim',
  ],
  bored: [
    'jestem dzisiaj mega znudzony',
    'jestem znudzona',
    'nudze sie',
    'nudze sie strasznie',
    'nie ma co robic',
    'co zrobimy z nuda',
    'straszna nuda',
    'mam ochote na jakas zabawe',
  ],
  abilities: [
    'jakie masz mozliwosci',
    'co mozna z toba robic',
    'czym sie zajmujesz',
    'co ty robisz',
    'jakie funkcje posiadasz',
    'jak moge cie wykorzystac',
  ],
  thanks: [
    'dzieki malinka',
    'dziekuje bardzo',
    'thx',
    'dzieks',
    'wielkie dzieki za pomoc',
    'dzieki juz dziala',
    'dzieki za wyjasnienie',
    'dziekuje za wyjasnienie',
  ],
  joke: [
    'opowiesz mi dowcip',
    'masz jakis suchar',
    'daj jakiegos suchara',
    'opowiedz cos smiesznego',
    'powiesz mi zart',
  ],
  loss: [
    'znowu mi nie wyszlo',
    'nie dalem rady',
    'nie dalam rady',
    'znowu mnie pokonali',
    'przegralem kolejna walke',
  ],
  win: [
    'wreszcie dalem rade',
    'w koncu dalam rade',
    'poszlo mi swietnie',
    'udalo sie wygrac',
    'wygralem nareszcie',
  ],
  mood: ['co tam u ciebie', 'jak tam zycie', 'jak ci idzie', 'co dzisiaj u ciebie', 'jak sie trzymasz'],
  artifact_bad: [
    'wszystkie rolle w def',
    'caly artefakt w obrone',
    'znowu roll w def',
    'beznadziejny artefakt',
    'wszystkie substaty poszly w obrone',
  ],
  artifact_good: [
    'rollnalem same crity',
    'caly artefakt w crit',
    'wpadl idealny artefakt',
    'ale piekny artefakt',
    'mam dobry roll',
  ],
};
