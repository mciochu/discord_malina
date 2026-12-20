import { fold } from './natural.js';
export const jokeExamples = [
  'zart',
  'dowcip',
  'kawal',
  'suchar',
  'znasz jakis dobry kawal',
  'znasz jakis dobry zart',
  'opowiedz kawal',
  'walnij zart',
  'walnij jakis zart',
  'powiedz kawal',
  'znasz dobry kawal',
  'opowiedz mi dowcip',
  'opowiedz mi zart',
  'daj jakis kawal',
  'daj dobry zart',
  'dawaj zart',
  'opowiedz suchara',
  'walnij suchara',
  'daj suchara',
  'znasz jakis kawal',
  'powiedz suchara',
  'opowiedz zart informatyczny',
  'opowiedz dowcip o szkole',
  'opowiedz zart o pracy',
];
const norm = (x) =>
  fold(x)
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const another =
  /^(?:a |no )?(?:jeszcze (?:jeden|jakis|jeden zart|jeden kawal|jeden dowcip|jednego suchara)|dawaj (?:kolejny|nastepny|inny)|kolejny(?: zart| kawal| dowcip)?|nastepny(?: zart| kawal| dowcip)?|inny(?: zart| kawal| dowcip)?|daj (?:kolejny|inny|nastepny)|opowiedz (?:kolejny|inny|nastepny)|ten byl slaby|ten mnie nie rozbawil)$/;
export function jokeFollow(text) {
  return another.test(norm(text));
}
export function jokeRequest(text, previous = {}) {
  const s = norm(text);
  if (/\b(?:nie|nigdy|przestan|odpusc)\b/.test(s) && !(previous.await === 'joke' && another.test(s)))
    return null;
  if (another.test(s)) return previous.await === 'joke' ? { category: previous.jokeCategory ?? 'all' } : null;
  if (
    !/^(?:zart|dowcip|kawal|suchar)$/.test(s) &&
    !/^(?:(?:hej|ej|no|prosze) )*(?:(?:opowiedz|opowiesz|powiedz|powiesz|daj|dawaj|walnij|rzuc|znasz|masz|poprosze|chce|mozesz opowiedziec|mozesz powiedziec) (?:mi )?(?:(?:jakis|jakiegos|dobry|dobrego|smieszny|smiesznego|fajny|fajnego|krotki|krotkiego|kolejny|nastepny) ){0,2}(?:zart|zartu|dowcip|dowcipu|kawal|kawalu|suchar|suchara)(?: (?:o szkole|o jasiu|o pracy|o komputerach|o programistach|informatyczny|szkolny|sytuacyjny|prosze))?|rozbaw mnie|powiedz cos smiesznego|opowiedz cos smiesznego)$/.test(
      s
    )
  )
    return null;
  const category = /\bsuchar\w*\b/.test(s)
    ? 'suchar'
    : /\b(?:informatyczny|komputerach|programistach)\b/.test(s)
      ? 'informatyka'
      : /\b(?:szkolny|szkole|jasiu)\b/.test(s)
        ? 'szkola'
        : /\bpracy\b/.test(s)
          ? 'praca'
          : /\bsytuacyjny\b/.test(s)
            ? 'sytuacyjne'
            : 'all';
  return { category };
}
