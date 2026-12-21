import { knowledgeTurn } from './brain-knowledge.js';
import { jokeExamples, jokeRequest } from './brain-joke-intent.js';
import { conversationPacks, conversationAliases, turnText, contextualTurn } from './brain-conversation.js';
// Local, deterministic dialogue policy. No LLM, external API or transcript storage.
import { fold, recognize } from './natural.js';
import { responsePacks, extraIntents } from './brain-responses.js';
import { socialPacks, socialAliases } from './brain-social.js';
import {
  composerIntents,
  composerAliases,
  compileCompositions,
  selectComposition,
} from './brain-composer.js';
const entry = (examples, replies) => ({ examples, replies });
export const dialogue = {
  hello: entry(
    [
      'czesc',
      'hej',
      'siema',
      'witaj',
      'dzien dobry',
      'hejka',
      'yo',
      'dobry wieczor',
      'elo',
      'siemanko',
      'witam cie',
    ],
    [
      'Siema. Co tam u ciebie?',
      'Hej! Co dziś gramy?',
      'No hej. Wreszcie ktoś się odezwał.',
      'Witaj, podróżniku.',
    ]
  ),
  goodbye: entry(
    [
      'dobranoc',
      'ide spac',
      'do jutra',
      'do zobaczenia',
      'zegnaj',
      'nara',
      'pa pa',
      'spadam',
      'milego wieczoru',
    ],
    ['Dobranoc! Nie zapomnij się wyspać.', 'Do następnego. Teyvat nie ucieknie.', 'Trzymaj się, do później.']
  ),
  thanks: entry(
    [
      'dzieki',
      'dziekuje',
      'dzieki za pomoc',
      'bardzo dziekuje',
      'wielkie dzieki',
      'dzieki wielkie',
      'pomoglas mi',
      'super dzieki',
    ],
    [
      'Nie ma za co.',
      'Spoko, po to tu jestem.',
      'Do usług. Tylko nie przyzwyczajaj się.',
      'Cieszę się, że pomogłam.',
    ]
  ),
  mood: entry(
    [
      'jak sie masz',
      'co u ciebie',
      'jak leci',
      'jak tam',
      'co slychac',
      'jak sie czujesz',
      'jak ci mija dzien',
      'co porabiasz',
    ],
    [
      'Dobrze. Pilnuję porządku w moim małym świecie. A u ciebie?',
      'Całkiem nieźle. Czekam na ciekawą rozmowę.',
      'Mam dobry humor. Korzystaj, póki trwa.',
    ]
  ),
  identity: entry(
    [
      'kim jestes',
      'czy jestes botem',
      'jestes ai',
      'czy jestes czlowiekiem',
      'jestes prawdziwa',
      'powiedz cos o sobie',
      'jak masz na imie',
    ],
    [
      'Jestem Malina, bot tej społeczności. Mam własny lokalny silnik rozmowy, ale nie jestem człowiekiem.',
      'Malina. Pomagam w Genshinie, prowadzę zabawy i potrafię trochę pogadać. Jestem botem, nie człowiekiem.',
    ]
  ),
  abilities: entry(
    [
      'co potrafisz',
      'co umiesz',
      'co mozesz zrobic',
      'jakie masz funkcje',
      'jak dzialasz',
      'co robisz na serwerze',
      'jak cię używać',
      'w czym pomagasz',
      'jak z ciebie korzystac',
    ],
    [
      'Potrafię pokazywać profile i buildy, liczyć żywicę i pity, prowadzić quizy oraz pomagać w szukaniu drużyny. Napisz, czego potrzebujesz.',
      'Mam narzędzia Genshina i kilka zabaw. Spróbuj „quiz”, „wylosuj drużynę” albo „mam 45 pity”.',
    ]
  ),
  bored: entry(
    [
      'nudzi mi sie',
      'ale nuda',
      'nie mam co robic',
      'co by tu robic',
      'zabaw mnie',
      'daj cos ciekawego',
      'nudzimy sie',
      'co robimy',
      'masz pomysl na zabawe',
    ],
    [
      'Quiz czy losowanie drużyny? Wybieraj.',
      'Zróbmy coś. Wolisz quiz, wyzwanie czy drużynę z losowania?',
      'Mam pomysł: quiz albo losowy skład. Na co masz ochotę?',
    ]
  ),
  win: entry(
    [
      'wygralem',
      'wygralam',
      'udalo mi sie',
      'wygralem walke',
      'pokonalem bossa',
      'wreszcie wygralem',
      'mam nowa postac',
      'wygralem 50/50',
      'wygralam 50/50',
      'wpadlo mi piec gwiazdek',
      'ale mam szczescie',
    ],
    [
      'No proszę, gratulacje!',
      'Nieźle! To się nazywa dobry dzień.',
      'Dobra, szanuję.',
      'Ładnie! Opowiadaj, co wpadło.',
    ]
  ),
  loss: entry(
    [
      'przegralem',
      'przegralam',
      'nie udalo mi sie',
      'znowu przegralem',
      'przegralem 50/50',
      'przegralam 50/50',
      'nie mam szczescia',
      'mam pecha',
      'zginolem',
      'boss mnie zabil',
      'nie moge pokonac bossa',
    ],
    [
      'Aj. Następnym razem może być lepiej.',
      'Klasyka gier. Co tym razem poszło nie tak?',
      'Szkoda. Chcesz o tym pogadać czy spróbować jeszcze raz?',
    ]
  ),
  gacha: entry(
    [
      'przegralem 50 50',
      'przegralam 50 50',
      'przegralem fifty fifty',
      'nie trafilem postaci na banerze',
      'przegralem losowanie postaci',
    ],
    [
      'Auć. Ile masz teraz pity? Jeśli to baner wydarzenia postaci, możemy policzyć maksymalną liczbę losowań do 5★.',
      'No to gacha dała popalić. Podaj pity od ostatniej 5★; policzymy próg baneru postaci.',
    ]
  ),
  joke: entry(
    [
      'opowiedz zart',
      'powiedz dowcip',
      'rozbaw mnie',
      'znasz jakis zart',
      'daj dowcip',
      'powiedz cos smiesznego',
      'chce zart',
      ...jokeExamples,
    ],
    []
  ),
  compliment: entry(
    [
      'jestes fajna',
      'lubie cie',
      'jestes super',
      'kocham cie',
      'jestes najlepsza',
      'dobry bot',
      'fajny bot',
      'swietnie ci idzie',
      'dobra robota',
      'ladnie odpowiadasz',
    ],
    ['Heh, miło mi.', 'Dzięki. Zapiszę sobie to w honorowej księdze… metaforycznie.', 'No proszę. Doceniam.']
  ),
  apology: entry(
    ['przepraszam', 'sorki', 'wybacz', 'moja wina', 'sorry', 'nie chcialem', 'nie chcialam'],
    ['Spoko, nie ma sprawy.', 'Przyjęte. Gramy dalej?', 'W porządku.']
  ),
  frustration: entry(
    [
      'jestem wkurzony',
      'jestem wkurzona',
      'ale mnie to denerwuje',
      'jestem zmeczony',
      'mam dosc tej gry',
      'ale lipa',
      'wszystko mnie irytuje',
      'jestem sfrustrowany',
    ],
    [
      'Brzmi jak ciężka sesja. Może chwila przerwy albo zmiana aktywności?',
      'Rozumiem, że to potrafi zirytować. Co się stało?',
      'Nie musisz wygrywać za każdym razem.',
    ]
  ),
  preferences: entry(
    [
      'jaka jest twoja ulubiona gra',
      'kogo lubisz w genshinie',
      'jaka postac lubisz',
      'jaka jest twoja ulubiona postac',
      'lubisz gry',
      'lubisz genshina',
    ],
    [
      'W mojej botowej osobowości królują gry i odrobina chaosu. W Genshinie ciekawią mnie nietypowe drużyny.',
      'Mam słabość do gier i rywalizacji. A jaka postać jest twoją ulubioną?',
    ]
  ),
  teasing: entry(
    ['jestes glupia', 'glupi bot', 'co za bot', 'nie umiesz grac', 'slabo ci idzie', 'ale z ciebie noob'],
    [
      'Możliwe, że potrzebuję patcha. Co poprawić?',
      'No dobra, przyjmuję krytykę. Co konkretnie nie działa?',
      'Zamiast pojedynku na docinki, daj mi konkretne zadanie.',
    ]
  ),
  help: entry(
    [
      'pomoz mi',
      'potrzebuje pomocy',
      'mam pytanie',
      'czy mozesz mi pomoc',
      'mam problem',
      'jak to zrobic',
      'nie rozumiem',
      'wyjasnij mi',
    ],
    ['Pewnie. Chodzi o grę, działanie bota czy coś innego?', 'Jasne. Opisz konkretnie, z czym masz problem.']
  ),
  profile: entry(
    [
      'jak sprawdzic moj profil',
      'jak zapisac uid',
      'jak przypisac konto',
      'jak pokazac build',
      'jak sprawdzic postacie',
      'jak zmienic uid',
      'jak usunac uid',
    ],
    [
      'Na kanale UID wpisz numer gracza. Kliknięcie „To moje konto” zapisuje UID. Potem na FLEX wybierasz postać. Dane usuniesz przez /genshin usun.',
    ]
  ),
  coop: entry(
    [
      'jak dolaczyc do druzyny',
      'jak znalezc graczy',
      'jak szukac pomocy',
      'jak zrobic druzyne',
      'jak dziala wspolne granie',
      'jak kogos zaprosic',
    ],
    [
      'Na kanale wspólnego grania napisz, co chcesz zrobić, albo kliknij Utwórz drużynę. Inni dołączą przyciskiem. UID nie jest wymagany.',
    ]
  ),
  quizinfo: entry(
    [
      'jak dziala quiz',
      'jak zdobywac punkty',
      'jak odpowiadac na quiz',
      'jak grac w quiz',
      'ile razy moge odpowiedziec',
    ],
    [
      'Otwórz quiz dnia na kanale Genshin. Odpowiedz przyciskiem, krótkim tekstem lub numerem w aktywnej rundzie. Jedna punktowana odpowiedź dziennie.',
    ]
  ),
  stop: entry(
    [
      'nie odpowiadaj',
      'przestan odpisywac',
      'daj spokoj',
      'nie pisz do mnie',
      'skoncz rozmowe',
      'zostaw mnie',
      'cisza',
    ],
    ['Jasne. Nie będę kontynuować rozmowy.']
  ),
  yes: entry(
    ['tak', 'jasne', 'pewnie', 'dobra', 'ok', 'dawaj', 'no dawaj', 'zrobmy to'],
    ['Dobra. Co konkretnie wybierasz?']
  ),
  no: entry(
    ['nie', 'nie dzieki', 'moze pozniej', 'innym razem', 'nie chce', 'odpusc'],
    ['Spoko. Innym razem.']
  ),
};
// Keep the initial examples, extending them with curated, complete utterances.
for (const [intent, pack] of Object.entries(responsePacks)) {
  if (intent !== 'unknown') {
    if (!Object.hasOwn(dialogue, intent)) throw Error('Unknown response pack: ' + intent);
    dialogue[intent].replies.push(...pack);
  }
}
for (const [intent, record] of Object.entries(extraIntents)) {
  if (Object.hasOwn(dialogue, intent)) throw Error('Duplicate intent: ' + intent);
  dialogue[intent] = entry([...record.examples], [...record.replies]);
}
for (const [id, p] of Object.entries(socialPacks)) {
  if (Object.hasOwn(dialogue, id)) throw Error('Duplicate social intent: ' + id);
  dialogue[id] = entry(p.examples, p.replies);
}
for (const [id, examples] of Object.entries(socialAliases)) dialogue[id].examples.push(...examples);
for (const [id, p] of Object.entries(composerIntents)) {
  if (Object.hasOwn(dialogue, id)) throw Error('Duplicate composed intent: ' + id);
  dialogue[id] = entry(p.examples, p.replies);
}
for (const [id, examples] of Object.entries(composerAliases)) {
  if (!Object.hasOwn(dialogue, id)) throw Error('Unknown composed alias: ' + id);
  dialogue[id].examples.push(...examples);
}
for (const [id, p] of Object.entries(conversationPacks)) {
  if (Object.hasOwn(dialogue, id)) throw Error('Duplicate conversation intent: ' + id);
  dialogue[id] = entry(p.examples, p.replies);
}
for (const [id, examples] of Object.entries(conversationAliases)) dialogue[id].examples.push(...examples);
dialogue.presence.examples.push(
  'wstawaj',
  'obudz sie',
  'halo obudz sie',
  'nie spij',
  'malina wstawaj',
  'halo malina obudz sie'
);
dialogue.correction.examples.push(
  'pojebalo cie',
  'co ty odwalasz',
  'co ty gadasz',
  'co to za guano',
  'nie podoba mi sie ta odpowiedz',
  'co to za odpowiedz',
  'nie wierze co napisalas'
);
dialogue.abilities.examples.push('co ty w ogole potrafisz', 'co mozesz powiedziec', 'co umiesz powiedziec');
dialogue.yes.examples.push('aha', 'aaa', 'a okej');
dialogue.goodbye.examples.push('ide dalej spac', 'dobranoc guys', 'dobra ide spac');
// More specific account questions take precedence over the generic profile topic.
dialogue.profile.examples = dialogue.profile.examples.filter(
  (x) => !['jak zmienic uid', 'jak usunac uid'].includes(x)
);
dialogue.uid_change.examples.push('jak zmienic uid');
dialogue.uid_remove.examples.push('jak usunac uid');
export const fallback = [
  'Tego akurat nie wiem. Możesz zapytać o coś konkretniejszego?',
  'Nie jestem pewna, o co chodzi. Spróbuj inaczej to ująć.',
  'Na razie nie mam odpowiedzi na to pytanie. Nie będę zgadywać.',
  ...responsePacks.unknown,
];
const norm = (s) =>
  fold(s)
    .replace(/50\s*\/\s*50/g, '50 50')
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const fillers = new Set([
  'no',
  'ej',
  'hej',
  'prosze',
  'mi',
  'ty',
  'czy',
  'moze',
  'wiesz',
  'kurde',
  'wlasnie',
  'teraz',
  'bardzo',
  'dzisiaj',
]);
function features(text) {
  const words = norm(text).split(' ').filter(Boolean);
  const f = new Map();
  const add = (k, w) => f.set(k, Math.max(f.get(k) || 0, w));
  for (const w of words) {
    add('w:' + w, fillers.has(w) ? 0.25 : 2);
    if (w.length >= 4) for (let i = 0; i < w.length - 2; i++) add('g:' + w.slice(i, i + 3), 0.18);
  }
  for (let i = 0; i < words.length - 1; i++) add('b:' + words[i] + ' ' + words[i + 1], 0.8);
  return f;
}
const index = Object.entries(dialogue).flatMap(([intent, x]) =>
  x.examples.map((text) => {
    const f = features(text);
    return {
      intent,
      text: norm(text),
      features: f,
      length: Math.sqrt([...f.values()].reduce((sum, v) => sum + v * v, 0)),
    };
  })
);
const exactIndex = new Map(),
  featureIndex = new Map();
for (const x of index) {
  if (!exactIndex.has(x.text)) exactIndex.set(x.text, x);
  for (const [k, v] of x.features) {
    if (!featureIndex.has(k)) featureIndex.set(k, []);
    featureIndex.get(k).push([x, v]);
  }
}
export function classify(text) {
  const clean = norm(text);
  if (!clean || clean.length > 240) return null;
  // Stop requests always take precedence; don't interpret a negated action as consent.
  if (
    /^(?:nie (?:pisz|odpisuj|odpowiadaj)|przestan (?:pisac|odpisywac|odpowiadac)|daj spokoj|zostaw mnie)\b/.test(
      clean
    )
  )
    return { intent: 'stop', score: 1 };
  if (/^(?:przegralem|przegralam)\b.*\b50 50\b/.test(clean)) return { intent: 'gacha', score: 1 };
  if (/^(?:wygralem|wygralam)\b.*\b50 50\b/.test(clean)) return { intent: 'win', score: 1 };
  const exact = exactIndex.get(clean);
  if (exact) return { intent: exact.intent, score: 1 };
  const f = features(clean),
    scores = new Map(),
    dots = new Map();
  const length = Math.sqrt([...f.values()].reduce((sum, v) => sum + v * v, 0));
  for (const [k, v] of f)
    for (const [x, w] of featureIndex.get(k) ?? []) dots.set(x, (dots.get(x) || 0) + v * w);
  for (const [x, dot] of dots) {
    const score = dot / (length * x.length);
    scores.set(x.intent, Math.max(scores.get(x.intent) || 0, score));
  }
  const [first, second] = [...scores].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] < 0.69 || first[1] - (second?.[1] || 0) < 0.09) return null;
  // Safety-sensitive or complex free-form prompts aren't suitable for canned conversational guesses.
  if (/\b(nie|nigdy|samoboj|zabic|umrzec|krzywd|depresj|lek|chorob|haslo|token)\w*\b/.test(clean))
    return null;
  return { intent: first[0], score: first[1] };
}
const authoredReplies = [...Object.values(dialogue).flatMap((x) => x.replies), ...fallback];
export const compositions = compileCompositions(norm, authoredReplies);
for (const id of Object.keys(compositions.byIntent))
  if (!Object.hasOwn(dialogue, id)) throw Error('Unknown composition intent: ' + id);
export const brainStats = {
  intents: Object.keys(dialogue).length,
  examples: index.length,
  replies: new Set(authoredReplies.map(norm)).size,
  composed: compositions.count,
  composedTopics: compositions.topics,
  fragments: compositions.fragments,
};
brainStats.totalReplies = brainStats.replies + brainStats.composed;
export function address(text, botId, botRoleId) {
  const raw = String(text ?? '').trim();
  const targets = [];
  if (botId && /^\d+$/.test(botId)) targets.push('<@!?' + botId + '>');
  if (botRoleId && /^\d+$/.test(botRoleId)) targets.push('<@&' + botRoleId + '>');
  const mention = targets.length ? new RegExp(targets.join('|')) : null;
  if (mention?.test(raw) && !/^>|^`|[\r\n]/.test(raw)) {
    const stripped = raw
      .replace(mention, ' ')
      .replace(/^[ ,!:?.-]+|[ ,!:?.-]+$/g, '')
      .trim();
    if (!/<@|<#|<@&/.test(stripped)) return { direct: true, text: stripped || 'hej' };
  }
  const match = raw.match(
    /^(?:(?:hej|ej|siema|siemka|hejo|halo)\s+)?malin(?:[ao]|k[ao])(?:[,!:?.-]+\s*|\s+)(.*)$/i
  );
  if (match && /^malina\s+(?:jest|byla|bedzie|ma|robi|napisala|odpowiada|dziala|potrafi)\b/i.test(fold(raw)))
    return { direct: false, text: raw };
  if (match) return { direct: true, text: match[1].trim() || 'hej' };
  if (/^malin(?:[ao]|k[ao])[?!]?$/i.test(raw)) return { direct: true, text: 'hej' };
  if (/[, ]malin(?:[ao]|k[ao])[?!.,]*$/i.test(raw))
    return { direct: true, text: raw.replace(/[, ]+malin(?:[ao]|k[ao])[?!.,]*$/i, '').trim() };
  return { direct: false, text: raw };
}
export function planDialogue(text, previous = {}, key = 'genshin', rows = []) {
  text = turnText(text);
  const s = norm(text);
  const hit = classify(text);
  if (['stop', 'quiet', 'annoyed_bot'].includes(hit?.intent)) return { intent: 'stop', next: null };
  if (/^(?:wstawaj|obudz sie|halo obudz sie|nie spij|malina wstawaj)$/.test(s))
    return { intent: 'presence', reply: 'Nie śpię, spokojnie. Co tam?', next: null };
  if (/^(?:pojebalo cie|co ty odwalasz|co ty gadasz|co to za guano|co to za odpowiedz)$/.test(s))
    return {
      intent: 'correction',
      reply: 'No dobra, chyba nie trafiłam z odpowiedzią. Co chciałeś wiedzieć?',
      next: null,
    };
  const continuation = contextualTurn(text, previous);
  if (continuation) return continuation;
  const request = jokeRequest(text, previous);
  if (request) return { intent: 'joke', next: 'joke', jokeCategory: request.category };
  if (hit?.intent === 'joke') return { intent: 'unknown', next: null };

  if (previous.last && hit?.intent === 'repeat')
    return {
      intent: 'repeat',
      next: previous.await === 'help' ? null : (previous.await ?? null),
      reply: previous.last,
    };
  if (
    previous.await === 'mood' &&
    /^(?:u mnie )?(?:dobrze|super|git|spoko|swietnie|calkiem dobrze|niezle)$/.test(s)
  )
    return { intent: 'good_day', next: null };
  if (
    previous.await === 'mood' &&
    /^(?:u mnie )?(?:zle|kiepsko|slabo|fatalnie|tak sobie|srednio|nie najlepiej)$/.test(s)
  )
    return { intent: 'bad_day', next: null };
  if (/^(?:aha|aaa|a okej)$/.test(s)) return { intent: 'ack', reply: 'No właśnie.', next: null };
  if (previous.await === 'activity' && hit?.intent === 'yes') return { intent: 'bored', next: 'activity' };
  if (previous.await === 'pity' && hit?.intent === 'no') return { intent: 'no', next: null };
  if (previous.await === 'pity' && /^(?:mam )?\d{1,2}(?: pity)?$/.test(s)) {
    const have = Number(s.match(/\d+/)[0]);
    if (have < 90)
      return {
        intent: 'pity-result',
        next: null,
        reply:
          'Masz ' +
          have +
          ' pity. Na banerze wydarzenia postaci do 5★ pozostało maksymalnie ' +
          (90 - have) +
          ' losowań. Gwarancja konkretnej postaci zależy od stanu gwarancji.',
      };
  }
  if (previous.await === 'activity') {
    const choice = /^(?:dawaj |poprosze |chce )?(quiz|druzyn[ae]|team|wyzwanie)$/.exec(s)?.[1];
    if (choice)
      return {
        intent: 'action',
        action: { type: choice === 'quiz' ? 'quiz' : choice === 'wyzwanie' ? 'challenge' : 'team' },
        next: null,
      };
  }
  const knowledge = knowledgeTurn(text, previous, rows);
  if (knowledge && key === 'chat') return knowledge;
  if (key === 'genshin' || key === 'chat') {
    const action = recognize('genshin', text);
    if (
      action &&
      ['team', 'quiz', 'challenge', 'ranking', 'resin', 'pity', 'mora', 'reaction', 'element'].includes(
        action.type
      )
    )
      return { intent: 'action', action, next: null };
  }
  if (knowledge) return knowledge;
  const intent = hit?.intent ?? 'unknown';
  return {
    intent,
    next:
      intent === 'bored'
        ? 'activity'
        : intent === 'gacha'
          ? 'pity'
          : ['mood', 'hello', 'hello_again', 'return'].includes(intent)
            ? 'mood'
            : null,
  };
}
export function chooseReply(intent, last, random = Math.random) {
  if (intent === 'joke') return 'Dowcip losuję z osobnej bazy na Discordzie.';
  const options = dialogue[intent]?.replies ?? fallback;
  const recent = new Set(Array.isArray(last) ? last : [last]);
  const composed = compositions.byIntent[intent];
  let draw = random();
  // Keep the original brief, curated replies prominent. Generated sentences
  // are a second pool, not additional chatbot turns or automatic messages.
  if (composed?.length) {
    if (draw >= 0.55) {
      const combined = selectComposition(composed, [...recent], (draw - 0.55) / 0.45);
      if (combined) return combined;
      draw = (draw - 0.55) / 0.45;
    } else draw /= 0.55;
  }
  const pool = options.filter((s) => !recent.has(s));
  const list = pool.length ? pool : options.filter((s) => s !== (Array.isArray(last) ? last.at(-1) : last));
  if (!list.length) return options[0];
  // Casual answers should sound conversational. Keep all curated variants
  // eligible, but prefer compact, non-meta phrasing over stiff boilerplate.
  const technical = new Set([
    'identity',
    'privacy',
    'abilities',
    'profile',
    'uid_change',
    'uid_remove',
    'chat',
    'preferences',
    'food',
    'music',
  ]);
  if (technical.has(intent)) return list[Math.floor(draw * list.length)] ?? list[0];
  const weights = list.map((x) =>
    Math.max(
      0.15,
      (x.length <= 100 ? 1.5 : x.length <= 170 ? 1 : 0.6) *
        (/\b(?:wirtualn\w*|cyfrow\w*|botow\w*|zaprogramowan\w*|zaakceptowan\w*|odnotowan\w*|w ramach)\b/.test(
          fold(x)
        )
          ? 0.35
          : 1)
    )
  );
  draw *= weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) {
    draw -= weights[i];
    if (draw < 0) return list[i];
  }
  return list.at(-1);
}
