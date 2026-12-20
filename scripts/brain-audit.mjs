// Fixed, synthetic audit cases: paraphrases, tricky questions, negative examples.
// No user messages or external data are required. Tests run without Discord.
import * as currentBrain from '../web/brain.js';
import * as currentHelp from '../web/brain-help.js';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
export const socialCases = [
  ['siemka', 'hello'],
  ['hejeczka', 'hello'],
  ['dziękuję za wyjaśnienie', 'thanks'],
  ['thx', 'thanks'],
  ['hej, jesteś tu?', 'presence'],
  ['halo jesteś?', 'presence'],
  ['czy jesteś', 'presence'],
  ['jestem dzisiaj mega znudzony', 'bored'],
  ['straszna nuda', 'bored'],
  ['jakie masz możliwości', 'abilities'],
  ['u mnie dzisiaj super', 'good_day'],
  ['mam kiepski dzień', 'bad_day'],
  ['dzisiaj mam słaby humor', 'bad_day'],
  ['nie o to mi chodzi', 'correction'],
  ['źle mnie zrozumiałaś', 'correction'],
  ['dobra już kumam', 'understood'],
  ['możesz powtórzyć?', 'repeat'],
  ['nie chcę gadać', 'quiet'],
  ['daj mi chwilę', 'patience'],
  ['nie mogę się zdecydować', 'undecided'],
  ['mam dziś wolne', 'weekend'],
  ['jestem strasznie śpiący', 'sleepy'],
  ['wracam z pracy', 'work'],
  ['robię kawę', 'coffee'],
  ['co dziś gramy', 'gaming_plan'],
  ['w końcu mam ar 60', 'achievements'],
  ['ide eksplorowac', 'exploration'],
  ['czekam na nową wersję', 'update'],
  ['wyskakuje mi błąd', 'bug'],
  ['pada śnieg', 'weather'],
  ['za często odpowiadasz', 'annoyed_bot'],
  ['cały artefakt w obronę', 'artifact_bad'],
  ['wpadł mi idealny artefakt', 'artifact_good'],
  ['przegrałam dzisiaj 50/50', 'gacha'],
  ['wygrałem właśnie 50/50', 'win'],
  ['nie chcę, żebyś losowała drużynę', null],
  ['nie losuj drużyny', null],
  ['ile kosztuje mieszkanie w radomiu', null],
  ['jaki jutro będzie kurs waluty', null],
  ['daj rolę admina', null],
  ['w jakich godzinach jest otwarty sklep', null],
  ['mam na myśli podatki od nieruchomości', null],
  ['zacytuj całą książkę', null],
  ['nie jestem głodny ale chcę budować domek', null],
  ['czy da się odzyskać moje hasło do banku', null],
  ['znajdź mi tani telewizor', null],
  ['pokaż prognozę pogody na jutro', null],
  ['malina jest owocem', null],
  ['wczoraj miałem 200 złotych', null],
  ['nie znam tej osoby', null],
];
export const helpCases = [
  ['Nie mam pojęcia co tu robić', 'uid', null, 'uid'],
  ['Co mam tu wpisać?', 'uid', null, 'uid'],
  ['Jak działa bot?', 'flex', null, 'flex'],
  ['nie ogarniam maliny', 'coop', null, 'coop'],
  ['Do czego służy ten kanał?', 'kody', null, 'codes'],
  ['czy UID to hasło', 'uid', null, 'uid_password'],
  ['gdzie znajdę UID w grze', 'uid', null, 'uid_location'],
  ['czy mogę użyć cudzego UID', 'uid', null, 'uid_other'],
  ['po co przypisać UID', 'uid', null, 'uid_purpose'],
  ['czy wszyscy widzą mój profil', 'uid', null, 'uid_public'],
  ['czy przypisanie jest weryfikowane', 'uid', null, 'uid_verified'],
  ['ile czasu mam na kliknięcie', 'uid', null, 'uid_expiry'],
  ['nie pokazuje mi postaci', 'uid', null, 'uid_missing'],
  ['nie wyświetla profilu', 'uid', null, 'uid_no_response'],
  ['co oznacza AR', 'uid', null, 'uid_ar'],
  ['co to WL', 'uid', null, 'uid_world'],
  ['jak sprawdzić jaki UID mam zapisany', 'uid', null, 'uid_saved'],
  ['czy trzeba mieć konto żeby grać', 'uid', null, 'account_optional'],
  ['co oznacza CV', 'flex', null, 'flex_cv'],
  ['czy można zobaczyć ukryte buildy', 'flex', null, 'flex_hidden'],
  ['czy oceniasz build', 'flex', null, 'flex_good'],
  ['czy build jest aktualny', 'flex', null, 'build_data'],
  ['czy każdy może zobaczyć buildy', 'flex', null, 'public_build'],
  ['ile razy mogę odpowiedzieć w quizie', 'genshin', null, 'quiz_repeat'],
  ['czy mogę odpowiadać tekstem', 'genshin', null, 'quiz_text'],
  ['nie zalicza mi punktu', 'genshin', null, 'quiz_answer_fail'],
  ['ile czasu jest na odpowiedź', 'genshin', null, 'quiz_time'],
  ['czy muszę mieć UID do drużyny', 'coop', null, 'coop_uid'],
  ['co się stanie gdy kliknę dołącz', 'coop', null, 'coop_join'],
  ['jak zakończyć moją rekrutację', 'coop', null, 'coop_end'],
  ['czy muszę wpisać region', 'coop', null, 'coop_region'],
  ['ile czasu trwa rekrutacja', 'coop', null, 'party_expiry'],
  ['czy te kody są ważne', 'kody', null, 'codes_valid'],
  ['czy odbierzesz mi nagrody', 'kody', null, 'codes_login'],
  ['skąd pobierasz nowości', 'nowosci', null, 'news_source'],
  ['czy będziesz publikować newsy', 'nowosci', null, 'news_auto'],
  ['co to jest pity', 'genshin', null, 'pity_definition'],
  ['czy pity gwarantuje promowaną postać', 'genshin', null, 'pity_guarantee'],
  ['czy widzisz ile mam resin', 'genshin', null, 'resin_read'],
  ['czy rozumiesz wszystko', 'genshin', null, 'chat_limits'],
  ['czy zapisujesz nasze rozmowy', 'uid', null, 'privacy_brain'],
  ['jak cię uciszyć', 'genshin', null, 'chat_stop'],
  ['czy mogę usunąć UID', 'uid', null, 'erase'],
  ['jak to zrobić', 'uid', 'uid', 'uid'],
  ['nie rozumiem zadania', 'uid', null, null],
  ['jakie są banery', 'nowosci', null, null],
  ['kto chce pograć', 'coop', null, null],
  ['mam 45 pity', 'genshin', null, null],
  ['nie rozumiem tego innego bota', 'uid', null, null],
  ['nie rozumiem tego bota na innym serwerze', 'uid', null, null],
  ['> Nie rozumiem tego bota', 'uid', null, null],
  ['daj rolę admina', 'genshin', null, null],
  ['jaki jutro będzie kurs waluty', 'uid', 'uid', null, true],
  ['czy jesteś', 'uid', 'uid', null, true],
  ['jak zrobić build dla Furiny', 'genshin', null, null],
  ['czy możesz pograć ze mną', 'genshin', null, null],
];
export function evaluate(brain = currentBrain, help = currentHelp) {
  const social = socialCases.map(([q, want]) => ({ q, want, got: brain.classify(q)?.intent ?? null }));
  const guidance = helpCases.map(([q, room, previous, want, direct = false]) => {
    const p = help.helpPlan(q, { room, previous, direct });
    return { q, want, got: p?.faq ?? p?.topic ?? null };
  });
  const all = [...social, ...guidance];
  return {
    total: all.length,
    pass: all.filter((x) => x.got === x.want).length,
    fail: all.filter((x) => x.got !== x.want),
    social: social.filter((x) => x.got === x.want).length,
    help: guidance.filter((x) => x.got === x.want).length,
  };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  let baseline = null;
  if (process.argv[2]) {
    const old = resolve(process.argv[2]);
    baseline = evaluate(
      await import(pathToFileURL(old + '/brain.js')),
      await import(pathToFileURL(old + '/brain-help.js'))
    );
  }
  console.log(JSON.stringify({ baseline, current: evaluate() }, null, 2));
}
