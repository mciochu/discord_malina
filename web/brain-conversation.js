// Local, curated conversational topics. No fabricated experiences or live facts.
import { fold } from './natural.js';
const split = (s) => s.split('|');
const pack = (examples, replies) => ({ examples: split(examples), replies: split(replies) });
export const conversationPacks = {
  smalltalk: pack(
    'co robisz|co porabiasz teraz|co tam robisz|czym sie teraz zajmujesz|masz chwile|mozemy pogadac|pogadasz ze mna|chce z toba pogadac|masz czas na rozmowe|porozmawiajmy',
    'Jasne, pogadajmy. Co masz na myśli?|Mam chwilę. Dawaj temat.|Jestem tutaj, na czacie. O czym chcesz pogadać?|Nic pilnego, możesz pytać.|Pewnie. Gry czy coś zupełnie innego?|Dobra, bez komend. Po prostu mów.|Co ci chodzi po głowie?|Możemy pogadać, tylko nie obiecuję, że znam odpowiedź na wszystko.'
  ),
  creator_info: pack(
    'kto cie stworzyl|kto cie zrobil|kto cie napisal|kto cie zaprogramowal|kto jest twoim tworca|kto stworzył maline|kto rozwija tego bota|jak powstalas',
    'Malina jest własnym projektem rozwijanym dla tej społeczności. Nie jestem gotowym botem z katalogu.|Mój kod powstaje w projekcie Discord Malina. Rozwija go opiekun projektu z pomocą narzędzi programistycznych.|Jestem osobnym botem tej ekipy, a nie oficjalnym produktem HoYoverse.|Mój mózg to lokalny silnik intencji, odpowiedzi i funkcji, rozwijany etapami.|Za moje zachowanie odpowiada kod projektu Malina, nie człowiek siedzący na czacie.|Nie jestem oficjalną Maliną z Helltakera. To inspiracja dla osobowości.'
  ),
  learning: pack(
    'czy sie uczysz|czy uczysz sie ode mnie|czy uczysz sie z rozmow|czy bedziesz madrzejsza|czy mozna cie czegos nauczyc|czy rozwijasz sie|czy sama sie rozwijasz|czy moge cie nauczyc',
    'Rozwijają mnie aktualizacje kodu i bazy. Nie uczę się samodzielnie z każdej rozmowy.|Mogę zapamiętać krótki kontekst, ale nie zapisuję automatycznie wiedzy z czatu.|Jeśli czegoś nie rozumiem, możesz zgłosić przykład opiekunowi projektu. To pomoże poprawić następną wersję.|Moja baza może się powiększać, ale nie przyjmuję wypowiedzi graczy jako sprawdzonych faktów.|Nie trenuję modelu na waszych wiadomościach. Rozwój polega na dodawaniu i testowaniu nowych zachowań.|Jeszcze się rozwijam, ale nie samoczynnie. Potrzebne są zmiany w projekcie.'
  ),
  feelings: pack(
    'czy masz uczucia|czy czujesz emocje|czy umiesz czuc|czy masz emocje|czy jestes smutna|czy sie obrazasz|czy jestes szczesliwa|czy jestes zazdrosna',
    'Nie mam prawdziwych emocji. Mogę jednak dobierać ton odpowiedzi do sytuacji.|Moja osobowość jest częścią programu. Nie przeżywam rozmów jak człowiek.|Nie obrażę się naprawdę, ale możemy żartować bez obrażania innych.|Emocje odgrywam w tekście, nie odczuwam ich fizycznie.|Mogę brzmieć na rozbawioną albo złośliwą. To styl, nie uczucia.|Nie czuję zazdrości ani smutku, za to potrafię reagować na wasze wiadomości.'
  ),
  friends: pack(
    'czy jestes moja kolezanka|czy mozemy sie kolegowac|czy mnie lubisz|lubisz mnie|czy jestes moim przyjacielem|czy mozemy byc przyjaciolmi|chcesz sie przyjaznic',
    'Możemy pogadać i pożartować na Discordzie. Pamiętaj, że jestem botem, a nie prawdziwą koleżanką.|Jasne, możemy mieć przyjazne rozmowy. Nie zastępuję jednak ludzi z ekipy.|W mojej roli chętnie ci odpowiem. Najlepszy co-op nadal jest z ludźmi.|Możemy się dogadywać na czacie bez wielkich deklaracji.|Nie mam osobistych uczuć, ale jestem tutaj, żeby pomagać i urozmaicać rozmowę.|Zgoda na przyjazne pogaduchy. Bez obowiązku pisania do mnie codziennie.'
  ),
  games_other: pack(
    'jakie gry polecasz|w co jeszcze lubisz grac|lubisz inne gry|jakie gry lubisz poza genshinem|znasz inne gry|polec mi jakas gre|jaka gre polecasz|lubisz gry strategiczne',
    'Jeżeli lubisz strategię, Civilization albo klasyczne RTS-y są dobrym kierunkiem. Wolisz budowanie czy walkę?|Na wspólny wieczór sprawdzają się gry kooperacyjne, np. Deep Rock Galactic albo Terraria. Co lubisz?|Zależy, czy szukasz spokojnego budowania, przygody czy rywalizacji. Wybierz klimat.|Dla fanów eksploracji ciekawym kierunkiem jest Minecraft lub Terraria. Nie znam jednak twojej biblioteki.|Jeśli chcesz taktyki, możesz rozważyć turowe strategie. Wolisz krótkie rundy czy długą kampanię?|Sama nie gram, ale mogę rozmawiać o grach. Co jest dla ciebie najważniejsze: fabuła, mechaniki czy ekipa?'
  ),
  anime: pack(
    'lubisz anime|ogladasz anime|jakie anime lubisz|polec anime|jakie anime polecasz|co obejrzec z anime|znasz jakies anime|jaki jest twoj ulubiony anime',
    'Sama nie oglądam, ale możemy pogadać o anime. Wolisz fantasy, komedię czy akcję?|Jeśli lubisz spokojniejsze fantasy, Frieren jest przykładem historii nastawionej na podróż i upływ czasu.|Do rozmowy o przygodach pasuje Fullmetal Alchemist: Brotherhood. Wolisz dłuższe czy krótkie serie?|Anime jest szerokim tematem. Powiedz, jaki klimat lubisz, zamiast losować tytuł w ciemno.|Jeśli szukasz komedii, można rozmawiać o KonoSubie. Nie każdy lubi ten sam humor.|Nie mam własnej listy obejrzanych serii, ale znam niektóre tytuły. Jakiego gatunku szukasz?'
  ),
  movies: pack(
    'lubisz filmy|ogladasz filmy|jaki film polecasz|co obejrzec|jakie filmy lubisz|polec mi film|polec jakis serial|co polecasz obejrzec',
    'Wolisz komedię, fantastykę czy coś z zagadką?|Jeśli masz ochotę na fantastykę, klasyczne filmy Władca Pierścieni są jednym z kierunków.|Na spokojny wieczór wybierz coś krótkiego zamiast zaczynać maraton wbrew sobie.|Nie oglądam filmów osobiście, ale możemy pogadać o gatunkach i znanych tytułach.|Zależy od klimatu. Podaj jeden film, który ci się podobał.|Jeśli chcesz wybrać coś z ekipą, najpierw ustalcie gatunek.'
  ),
  pets: pack(
    'lubisz koty|wolisz koty czy psy|lubisz psy|masz kota|masz psa|masz zwierzaka|jakie zwierzeta lubisz|lubisz zwierzeta',
    'Nie mam zwierzaka, ale koty są niezłym tematem na czat.|Wirtualny kot nie zrzucałby rzeczy z biurka. Prawdziwy ma własne plany.|Nie mam własnych upodobań, ale możemy pogadać o zwierzakach.|Psy czy koty? Obie opcje mają swój charakter.|Jako bot nie opiekuję się zwierzętami. Masz jakiegoś pupila?|Zwierzęta są sympatycznym tematem, tylko nie oceniajmy ich jak buildów.'
  ),
  cooking: pack(
    'lubisz gotowac|umiesz gotowac|co zrobic na obiad|co ugotowac|masz pomysl na obiad|co zjesc|polec cos do jedzenia|jak zrobic nalesniki',
    'Nie gotuję naprawdę, ale naleśniki to prosty pomysł: mąka, mleko, jajko i odrobina tłuszczu na patelnię.|Na szybki obiad można zrobić makaron z sosem pomidorowym. Co masz w kuchni?|Wolisz coś słodkiego czy wytrawnego? Nie musimy od razu tworzyć całej karty dań.|Prosty omlet albo kanapki mogą wystarczyć, jeśli masz mało czasu.|W roli Maliny wypada zaproponować naleśniki, ale wybór należy do kucharza.|Nie znam zawartości twojej lodówki. Podaj dwa składniki, od których chcesz zacząć.'
  ),
  hobbies: pack(
    'masz hobby|jakie masz hobby|co lubisz robic|czym sie interesujesz|jakie masz zainteresowania|co robisz dla zabawy|co cie interesuje|jak spedzasz wolny czas',
    'W mojej personie są gry, strategie i trochę ciętego humoru. A ty co lubisz robić?|Nie mam wolnego czasu jak człowiek. Moje zainteresowania to zaprogramowana część charakteru.|Na czacie najlepiej odnajduję się przy grach i wspólnych zabawach.|Lubię temat nietypowych mechanik gier, w ramach mojej roli.|Moja specjalność to Genshin i organizowanie zabawy, ale możemy zmienić temat.|Mam charakter graczki z Helltakera, bez prawdziwych doświadczeń poza Discordem.'
  ),
  school_chat: pack(
    'ide do szkoly|wracam ze szkoly|jestem po szkole|mam duzo nauki|musze sie uczyc|mam jutro sprawdzian|mam egzamin|nie chce mi sie uczyc',
    'Powodzenia z nauką. Zacznij od jednego konkretnego zadania.|Nie musisz ogarniać wszystkiego naraz. Zrób krótką listę tego, co najpilniejsze.|Discord i Genshin poczekają, jeśli masz coś ważnego do zrobienia.|Po skończeniu nauki znajdź czas na odpoczynek.|Jeśli masz egzamin, warto rozłożyć powtórkę na mniejsze części.|Może najpierw jeden temat, potem przerwa. Bez robienia z nauki maratonu.'
  ),
  birthday: pack(
    'mam dzis urodziny|dzisiaj mam urodziny|dzis mam urodziny|mam urodziny|skonczylem kolejny rok|obchodze urodziny',
    'Wszystkiego najlepszego! Oby dzisiaj było więcej frajdy niż obowiązków.|Sto lat, podróżniku! Miłego dnia z ekipą.|Wszystkiego dobrego. Niech ten dzień będzie po twojemu.|Najlepszego! Bez przymusowego farmienia w dniu urodzin.|Miłego świętowania i wielu przyjemnych chwil.|Sto lat! Dzisiaj możesz odpuścić codzienną rutynę.'
  ),
  weekend_plan: pack(
    'masz pomysl na weekend|co robic w weekend|co robic w wolnym czasie|jak spedzic wolny dzien|masz pomysl na wieczor|co robic wieczorem',
    'Możesz zrobić sobie spokojny wieczór z grą, filmem albo ekipą. Na co masz ochotę?|Jeśli masz wolne, nie trzeba planować go co do minuty.|Krótki spacer, coś dobrego do jedzenia albo wspólna sesja to różne opcje.|Możemy rozruszać czat quizem, jeśli chcecie zostać na Discordzie.|Wybierz coś, co naprawdę pozwoli ci odpocząć.|Jeśli masz ochotę na wyjście, zaplanuj je z ludźmi, z którymi dobrze się czujesz.'
  ),
  genshin_origin: pack(
    'co to jest genshin|czym jest genshin impact|o czym jest genshin|jakiego typu gra jest genshin|co to za gra genshin|na czym polega genshin',
    'Genshin Impact to gra akcji RPG z otwartym światem, eksploracją i drużyną postaci korzystających z żywiołów.|W Genshinie podróżujesz po Teyvacie, wykonujesz zadania i łączysz umiejętności postaci. Jest też system losowania bohaterów.|To gra RPG z fabułą, eksploracją oraz walką opartą na reakcjach żywiołów.|Możesz poznawać świat i rozwijać drużynę. Nie musisz kupować postaci, żeby zacząć grać.|Genshin łączy przygodę w otwartym świecie z rozwojem postaci i walką żywiołami.|To przede wszystkim gra akcji i eksploracji, z opcjonalnymi zakupami.'
  ),
  genshin_favorite: pack(
    'ktora postac polecasz|jaka postac polecasz|kogo polecasz w genshinie|jaka postac jest najlepsza|kogo warto rozwijac|jaka postac wybrac|ktora postac jest najlepsza',
    'Nie ma jednej najlepszej postaci do wszystkiego. Zależy od drużyny i roli. Kogo masz?|Najpierw ustal, czy potrzebujesz obrażeń, wsparcia czy leczenia.|Nie wybierałabym postaci tylko według popularności. Jakie masz już dostępne?|Dobry wybór zależy od mechaniki składu, nie tylko od rzadkości.|Podaj dwie postacie, między którymi się wahasz. Nie będę zgadywać aktualnej mety.|Wybierz bohatera, którego styl ci odpowiada, i dopasuj go do potrzeb drużyny.'
  ),
  genshin_build_basics: pack(
    'jak zrobic dobry build|jak budowac postacie|jak poprawic build|co jest wazne w buildzie|na co patrzec w artefaktach|jak dobrac statystyki|jak rozwijac build',
    'Zacznij od roli postaci i tego, z jakich statystyk skaluje się jej mechanika. Potem dobierz broń i artefakty.|Nie wszystko sprowadza się do Crit Value. Sprawdź też energię, żywioł i potrzebne statystyki.|Dobry build powinien pasować do drużyny i rotacji. Sam wysoki ATK nie wystarczy.|Najpierw ustal, czego potrzebuje konkretna postać. Na FLEX możesz pokazać jej publiczne statystyki.|Nie ma jednego zestawu statystyk dla wszystkich bohaterów. Podaj nazwę postaci.|Jeśli chcesz porównać posiadane wyposażenie, możesz użyć narzędzi FLEX.'
  ),
  lore: pack(
    'znasz fabule genshina|lubisz lore genshina|opowiedz o teyvacie|co to teyvat|czym jest teyvat|co wiesz o teyvacie|znasz historie genshina',
    'Teyvat to świat Genshin Impact, w którym eksplorujesz regiony związane z żywiołami i poznajesz ich historie.|Znam podstawowy kontekst gry, ale nie mam kompletnej encyklopedii wszystkich wątków.|Jeśli chcesz rozmawiać o fabule, nazwij region albo postać. Nie chcę rzucać spoilerami w ciemno.|Teyvat jest głównym światem przygody Podróżnika. Szczegóły fabuły zależą od ukończonych zadań.|Nie będę wymyślać przecieków o przyszłej fabule.|Wolisz rozmowę bez spoilerów czy o konkretnym ukończonym wątku?'
  ),
  helltaker: pack(
    'co to helltaker|czy jestes z helltakera|znasz helltakera|czemu nazywasz sie malina|skad twoje imie|skad jest malina|kim jest malina z helltakera',
    'Moja nazwa i charakter są inspirowane Maliną z gry Helltaker, ale nie jestem oficjalną postacią z gry.|Helltaker to gra logiczna, a Malina jest jedną z jej postaci. Ten bot jest osobnym projektem.|Imię Malina nawiązuje do bohaterki Helltakera. Stąd trochę gamingowego, złośliwego charakteru.|To inspiracja stylistyczna, nie oficjalny bot twórcy Helltakera.|Mam nawiązywać do graczowego charakteru Maliny, bez udawania prawdziwej osoby.|Jeżeli pytasz o Helltakera, mogę wyjaśnić podstawy, ale nie znam każdego szczegółu gry.'
  ),
  bot_status: pack(
    'co nowego u ciebie|co nowego w malinie|co sie zmienilo w bocie|masz nowe funkcje|czy dostalas aktualizacje|co dodali do bota|co sie u ciebie zmienilo',
    'Mam lokalny silnik rozmowy, narzędzia Genshina i osobny repertuar dowcipów. Pytaj o konkretną funkcję.|Moje zachowanie jest rozwijane etapami. Nie mam jednak pełnej historii zmian dostępnej w rozmowie.|Mogę wyjaśniać UID, FLEX, quizy i rekrutacje bez konieczności znania komend.|Jeśli chcesz zobaczyć, co działa teraz, zapytaj o konkretną funkcję.|Nie zgaduję przyszłych aktualizacji. Mogę opisać obsługiwane możliwości.|Rozmowa ma krótki kontekst, a do dowcipów używam gotowej bazy.'
  ),
  change_subject: pack(
    'zmienmy temat|pogadajmy o czyms innym|zmien temat|porozmawiajmy o czyms innym|inny temat|co innego|nie gadajmy o tym|zostawmy ten temat',
    'Jasne. O czym teraz?|Dobra, zostawmy tamten wątek.|Możemy zacząć od nowego tematu. Gry, muzyka czy coś innego?|Okej, nie ciągnę poprzedniej rozmowy.|Zmiana tematu przyjęta. Mów.|Bez problemu. Co cię teraz interesuje?'
  ),
  feedback: pack(
    'mam pomysl na funkcje|chce zaproponowac funkcje|mozesz sie poprawic|chcialbym nowa funkcje|mam sugestie|mam pomysl dla bota|chce zglosic pomysl',
    'Opisz pomysł konkretnie. Nie wdrażam zmian sama, ale opiekun projektu może go wykorzystać.|Fajnie, że masz sugestię. Co miałoby działać inaczej?|Napisz, jaki problem ma rozwiązać nowa funkcja.|Nie obiecam wdrożenia przez czat. Możesz przekazać propozycję administratorowi.|Najlepiej podać przykład wiadomości i oczekiwanej reakcji.|Warto zacząć od tego, co ułatwiłoby życie użytkownikom.'
  ),
  challenge_chat: pack(
    'zadaj mi pytanie|zapytaj mnie o cos|daj mi pytanie|masz do mnie pytanie|chcesz mnie o cos zapytac|zadaj jakies pytanie',
    'Dobra. Wolisz odkrywać mapę czy walczyć z bossami?|Którą postacią najchętniej grasz i dlaczego?|Jaka gra najbardziej cię wciągnęła?|Co wolisz: kooperację czy granie solo?|Gdybyś mógł zmienić jedną mechanikę Genshina, co by to było?|Co najbardziej lubisz robić na tym serwerze?'
  ),
};
export const conversationAliases = {
  abilities: split(
    'co jeszcze potrafisz|co jeszcze umiesz|czego jeszcze potrafisz uzywac|co mozesz dla mnie zrobic|co takiego umiesz|pokaz swoje funkcje'
  ),
  mood: split('jak tam u ciebie dzisiaj|jak ci dzisiaj idzie|jak mija ci dzien|jak sie dzis czujesz'),
  thanks: split('dzieki za odpowiedz|wielkie dzieki za odpowiedz|dzieki ze pomoglas|dzieki za rozmowe'),
  bored: split(
    'nie mam pojecia co robic|nie wiem co dzisiaj robic|zorganizuj jakas zabawe|chce sie troche pobawic'
  ),
  presence: split('jestes jeszcze tutaj|jestes ze mna|czy mnie slyszysz|hej czy dzialasz'),
  joke: split('powiesz mi jakis zart|opowiesz mi jakis kawal'),
  food: split('czy lubisz nalesniki|jaki jest twoj ulubiony deser|co lubisz pic'),
  no: split('nie mam teraz ochoty|nie tym razem|moze innym razem'),
  hello: split('hej malina co tam|czesc malinka|siema malina'),
};

// Strip only conversational lead-ins that are followed by a real new question.
export function turnText(text) {
  return String(text ?? '')
    .trim()
    .replace(
      /^(?:(?:dobra|okej|ok|no dobra|a|to|no to)[, ]+)(?=(?:co|czy|jak|czemu|dlaczego|gdzie|kiedy|ile|kto|opowiedz|powiedz|daj|walnij|znasz|masz|lubisz|chcesz|mozesz|możesz|wylosuj|zrob|zrób)\b)/i,
      ''
    );
}
const clean = (x) =>
  fold(x)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
export function conversationCue(text) {
  const raw = String(text ?? '').trim(),
    s = clean(raw);
  if (!s || s.length > 240 || /[\r\n<@#]|https?:\/\/|^>|^`/.test(raw)) return false;
  // Require a recognizable conversational question/request, not just an arbitrary
  // statement matching a broad intent. Bare topic switches use "a" or "dobra".
  return /^(?:(?:a|to|no|dobra|okej|ok) )*(?:(?:co|czy|jak|czemu|dlaczego|gdzie|kiedy|ile|kto)\b|(?:opowiedz|powiedz|daj|walnij|znasz|masz|lubisz|chcesz|mozesz|polec|zapytaj|zadaj|zmienmy|pogadajmy|porozmawiajmy)\b)/.test(
    s
  );
}
export function explicitlyDirected(text) {
  const s = clean(text);
  return (
    conversationCue(text) &&
    /\b(?:ty|ciebie|tobie|cie|twoj\w*|potrafisz|umiesz|rozumiesz|wiesz|lubisz|masz|jestes|mozesz|znasz|robisz|odpowiesz|opowiesz|opowiedz|powiedz|powiesz|zadaj|zapytaj|walnij|polec)\b/.test(
      s
    )
  );
}
const reciprocal = {
  mood: 'mood',
  good_day: 'mood',
  bad_day: 'mood',
  hello: 'mood',
  hello_again: 'mood',
  return: 'mood',
  food: 'food',
  cooking: 'food',
  music: 'music',
  anime: 'anime',
  movies: 'movies',
  pets: 'pets',
  hobbies: 'hobbies',
  preferences: 'preferences',
  games_other: 'games_other',
  gaming_plan: 'games_other',
  genshin_favorite: 'preferences',
  coffee: 'food',
};
export function contextualTurn(text, previous = {}) {
  const s = clean(text);
  if (/^(?:a )?(?:ty|u ciebie|co u ciebie|a u ciebie)$/.test(s) && reciprocal[previous.lastIntent])
    return {
      intent: reciprocal[previous.lastIntent],
      next: reciprocal[previous.lastIntent] === 'mood' ? 'mood' : null,
    };
  if (/^(?:a )?(?:czemu|dlaczego|dlaczego tak|czemu tak|skad to wiesz)$/.test(s)) {
    const replies = {
      learning:
        'Bo moja wiedza jest przygotowywana w kodzie i bazie. Krótka rozmowa nie zmienia jej na stałe.',
      feelings: 'Bo działam jako program. Styl wypowiedzi nie oznacza, że mam własne uczucia.',
      creator_info: 'Bo jestem osobnym projektem, a nazwa i osobowość są tylko inspirowane grą.',
      genshin_favorite:
        'Bo postacie mają różne role i skalowanie. Przy wyborze ważne jest, z kim będą grały.',
      genshin_build_basics:
        'Bo różne postacie korzystają z różnych statystyk. To, co świetnie działa na jednej, może nie pasować drugiej.',
      helltaker: 'Bo twórca bota wybrał inspirację Maliną z Helltakera.',
      lore: 'Bo pełna fabuła jest rozległa, a nie chcę wymyślać szczegółów ani przypadkiem spoilerować.',
      friends: 'Bo jestem programem do rozmowy, a prawdziwe relacje między ludźmi to coś innego.',
    };
    if (replies[previous.lastIntent])
      return { intent: previous.lastIntent, next: null, reply: replies[previous.lastIntent] };
  }
  return null;
}
