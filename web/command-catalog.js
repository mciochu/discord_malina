// Shared declarations for the Discord registrar and the web command guide.
// Discord API option types: subcommand=1, string=3, integer=4, boolean=5, user=6.
const str = (name, description, required = false, maxLength = 160) => ({
  type: 3,
  name,
  description,
  required,
  maxLength,
});
const int = (name, description, minValue, maxValue, required = true) => ({
  type: 4,
  name,
  description,
  required,
  minValue,
  maxValue,
});
const uid = (required = false) => ({ ...str('uid', 'Publiczny UID gracza', required, 10), minLength: 9 });
const sub = (name, description, options = []) => ({ type: 1, name, description, options });
export const genshinCommand = {
  name: 'genshin',
  description: 'Narzędzia Genshin Impact',
  options: [
    sub('komendy', 'Pokaż przewodnik po komendach'),
    sub('menu', 'Menu zależne od kanału'),
    sub('paszport', 'Pokaż zapisany paszport i ustawienia gracza'),
    sub('wydarzenia', 'Kalendarz zatwierdzonych wydarzeń'),
    sub('nowosci', 'Oficjalne źródła wiadomości'),
    sub('flex', 'Udostępnij własny build na kanale FLEX', [
      str('postac', 'Nazwa angielska lub ID postaci', true, 80),
    ]),
    sub('uid', 'Dobrowolnie zapisz swój UID', [uid(true)]),
    sub('usun', 'Usuń swoje dane Genshin z Maliny'),
    sub('profil', 'Wyświetl publiczny profil gracza', [uid()]),
    sub('build', 'Pokaż publiczne postacie i wyposażenie', [
      uid(),
      str('postac', 'Nazwa postaci (angielska lub ID)', false, 80),
    ]),
    sub('postac', 'Znajdź postać w katalogu', [str('nazwa', 'Nazwa, żywioł lub broń', true, 80)]),
    sub('porownaj', 'Porównaj statystyki tej samej postaci z dwóch profili', [
      str('uid-a', 'Pierwszy publiczny UID', true, 10),
      str('uid-b', 'Drugi publiczny UID', true, 10),
      str('postac', 'Nazwa angielska lub ID postaci', true, 80),
    ]),
    sub('kody', 'Pokaż zatwierdzone kody promocyjne'),
    sub('resin', 'Oblicz regenerację żywicy', [
      int('aktualna', 'Obecna liczba żywicy', 0, 200),
      int('cel', 'Docelowa liczba żywicy (domyślnie 200)', 0, 200, false),
    ]),
    sub('pity', 'Oblicz liczbę losowań do podanego progu', [
      int('losowania', 'Losowania od ostatniej nagrody', 0, 499),
      int('prog', 'Próg gwarantowanej rzadkości', 1, 500),
      {
        type: 5,
        name: 'gwarancja',
        description: 'Kolejna nagroda tej rzadkości musi być celem',
        required: false,
      },
    ]),
    sub('materialy', 'Policz brakujące materiały', [
      str('nazwa', 'Nazwa materiału', true, 80),
      int('masz', 'Posiadana ilość', 0, 9999999),
      int('potrzebujesz', 'Wymagana ilość', 0, 9999999),
    ]),
    sub('coop', 'Pokaż zgłoszenia lub zgłoś wspólne granie', [
      str('opis', 'Opcjonalny opis celu'),
      str('region', 'eu / na / asia / tw', false, 4),
      int('swiat', 'Poziom świata gospodarza', 0, 9, false),
      int('liczba', 'Łączna liczba graczy', 2, 4, false),
    ]),
    sub('pomoc', 'Pokaż prośby lub zgłoś potrzebę pomocy', [
      str('opis', 'Opcjonalny opis pomocy'),
      str('region', 'eu / na / asia / tw', false, 4),
      int('swiat', 'Poziom świata gospodarza', 0, 9, false),
      int('liczba', 'Łączna liczba graczy', 2, 4, false),
    ]),
    sub('kolejka', 'Zgłoś konto do oceny na streamie lub pokaż kolejkę', [
      str('opis', 'Opcjonalny opis zgłoszenia'),
    ]),
    sub('anuluj', 'Wycofaj własne zgłoszenia'),
    sub('quiz', 'Wyświetl pytanie dnia'),
    sub('odpowiedz', 'Odpowiedz na pytanie dnia', [int('numer', 'Numer odpowiedzi', 1, 3)]),
    sub('druzyna', 'Wylosuj cztery postacie ze swojej listy', [
      str('postacie', 'Co najmniej 4 różne nazwy, oddzielone przecinkiem', true, 900),
    ]),
  ],
};
export const streamCommand = {
  name: 'stream',
  description: 'Studio streamera i głosowania widzów',
  options: [
    sub('ankieta', 'Pokaż aktualne głosowanie'),
    sub('konto-tiktok','Dobrowolne, zweryfikowane powiązanie TikTok z Discord',[{type:3,name:'akcja',description:'Działanie',required:true,choices:[{name:'Rozpocznij',value:'start'},{name:'Sprawdź',value:'status'},{name:'Potwierdź',value:'confirm'},{name:'Odłącz',value:'unlink'}]},str('konto','Nazwa konta zaobserwowana w TikTok przy potwierdzaniu',false,24)]),
    sub('ranking', 'Ranking aktywności TikTok (jeśli włączony)', [{type:3,name:'okres',description:'Zakres rankingu',required:false,choices:[{name:'Dzisiaj',value:'day'},{name:'7 dni',value:'week'},{name:'30 dni',value:'month'},{name:'Całość',value:'all'}]}]),
    sub('glos', 'Oddaj lub zmień swój głos', [int('numer', 'Numer odpowiedzi', 1, 5)]),
    sub('start', 'Rozpocznij sesję studia'),
    sub('stop', 'Zakończ sesję studia'),
    sub('glosowanie', 'Uruchom głosowanie widzów', [
      str('pytanie', 'Pytanie do widzów', true, 100),
      str('opcje', 'Od 2 do 5 odpowiedzi oddzielonych znakiem |', true, 204),
    ]),
    sub('zamknij', 'Zamknij głosowanie'),
    sub('kolejka', 'Pokaż kolejkę oceniania kont'),
    sub('nastepny', 'Pokaż pierwsze zgłoszenie bez usuwania'),
    sub('zakoncz-ocene', 'Zakończ zgłoszenie wybranego gracza', [
      { type: 6, name: 'gracz', description: 'Gracz, którego konto zostało ocenione', required: true },
    ]),
    sub('znacznik', 'Zapisz moment transmisji', [str('opis', 'Opis momentu', true, 100)]),
  ],
};
export const viewerStreamActions = ['ankieta', 'glos', 'ranking', 'konto-tiktok'];
export const examples = {
  uid: 'uid:612345678',
  build: 'postac:Venti',
  postac: 'nazwa:Venti',
  porownaj: 'uid-a:612345678 uid-b:623456789 postac:Venti',
  resin: 'aktualna:120',
  pity: 'losowania:40 prog:90',
  materialy: 'nazwa:Mora masz:10000 potrzebujesz:25000',
  coop: 'opis:Pomoc z bossem',
  kolejka: 'opis:Ocena artefaktów',
  odpowiedz: 'numer:1',
  druzyna: 'postacie:Venti,Amber,Kaeya,Lisa',
  glos: 'numer:1',
  glosowanie: 'pytanie:Który boss? opcje:A | B',
  znacznik: 'opis:Udana walka',
};
