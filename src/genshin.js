import { MessageFlags } from 'discord.js';
import { genshinCommand as command } from '../web/command-catalog.js';
import { slashRegistry } from './slash-registry.js';
import { compareBuilds, pity, materials, resinTime } from '../web/lab.js';
import { Expiring, requireThat } from './policy.js';
import { randomInt } from 'node:crypto';
import { character, catalogLine, searchCharacters } from '../web/natural.js';
import { gearLines, buildCard } from '../web/natural-cards.js';
import { validUid, enka, profileLookup } from './enka-profile.js';
export { validUid, enka };
export const quiz = [
  ['Jaki żywioł reprezentuje Venti?', ['Anemo', 'Geo', 'Hydro'], 0],
  ['W którym regionie znajduje się Liyue Harbor?', ['Mondstadt', 'Liyue', 'Inazuma'], 1],
  ['Jaka reakcja powstaje z Hydro i Cryo?', ['Freeze', 'Swirl', 'Overload'], 0],
  ['Który żywioł jest związany z Nahidą?', ['Pyro', 'Electro', 'Dendro'], 2],
  ['Jak nazywa się towarzyszka Podróżnika?', ['Paimon', 'Katheryne', 'Amber'], 0],
  ['Który żywioł wywołuje reakcję Swirl?', ['Geo', 'Anemo', 'Dendro'], 1],
  ['Jaka reakcja łączy Pyro i Cryo?', ['Melt', 'Bloom', 'Crystallize'], 0],
];
const extendedQuiz = [
  ...quiz,
  ['Który żywioł reprezentuje Amber?', ['Hydro', 'Pyro', 'Cryo'], 1],
  ['Jaki żywioł ma Lisa?', ['Electro', 'Geo', 'Anemo'], 0],
  ['Którym żywiołem włada Kaeya?', ['Pyro', 'Dendro', 'Cryo'], 2],
  ['Którym żywiołem włada Barbara?', ['Hydro', 'Geo', 'Electro'], 0],
  ['Jaki żywioł ma Noelle?', ['Cryo', 'Geo', 'Anemo'], 1],
  ['Jaki żywioł reprezentuje Collei?', ['Hydro', 'Pyro', 'Dendro'], 2],
  ['Którym żywiołem włada Kazuha?', ['Anemo', 'Electro', 'Hydro'], 0],
  ['Jaką broń nosi Amber?', ['Miecz', 'Łuk', 'Włócznia'], 1],
  ['Jaką broń nosi Lisa?', ['Łuk', 'Włócznia', 'Katalizator'], 2],
  ['Jaką broń nosi Noelle?', ['Claymore', 'Łuk', 'Katalizator'], 0],
  ['Jaki żywioł jest związany z Barbatos?', ['Electro', 'Anemo', 'Geo'], 1],
  ['Jaki żywioł jest związany z Rex Lapis?', ['Hydro', 'Pyro', 'Geo'], 2],
  ['Które żywioły tworzą reakcję Vaporize?', ['Hydro + Pyro', 'Cryo + Geo', 'Anemo + Dendro'], 0],
  ['Które żywioły tworzą Superconduct?', ['Pyro + Hydro', 'Cryo + Electro', 'Geo + Dendro'], 1],
  ['Które żywioły tworzą Bloom?', ['Geo + Cryo', 'Pyro + Anemo', 'Hydro + Dendro'], 2],
  ['Jaki żywioł aktywuje Hyperbloom na rdzeniu Dendro?', ['Electro', 'Cryo', 'Geo'], 0],
  ['Jaki żywioł aktywuje Burgeon na rdzeniu Dendro?', ['Hydro', 'Pyro', 'Anemo'], 1],
  ['Które żywioły wywołują Burning?', ['Geo + Hydro', 'Electro + Cryo', 'Dendro + Pyro'], 2],
  ['Jakie połączenie wywołuje Quicken?', ['Dendro + Electro', 'Hydro + Cryo', 'Pyro + Geo'], 0],
  ['Z jakim żywiołem związana jest Inazuma?', ['Hydro', 'Electro', 'Cryo'], 1],
  ['Z jakim żywiołem związane jest Sumeru?', ['Geo', 'Anemo', 'Dendro'], 2],
  [
    'Który pocisk powstaje po trafieniu rdzenia Dendro atakiem Electro?',
    ['Burgeon', 'Hyperbloom', 'Spread'],
    1,
    'Średni',
  ],
  ['Co nałożysz na Quicken, żeby wywołać Aggravate?', ['Pyro', 'Hydro', 'Electro'], 2, 'Trudny'],
  [
    'Która reakcja zmienia rdzeń w obszarowy wybuch po trafieniu Pyro?',
    ['Burgeon', 'Spread', 'Bloom'],
    0,
    'Trudny',
  ],
  ['Ile żywicy odnowi się w 2 godziny bez osiągnięcia limitu?', ['12', '15', '20'], 1, 'Średni'],
  ['Jaka reakcja następuje po nałożeniu Dendro na Quicken?', ['Bloom', 'Burning', 'Spread'], 2, 'Trudny'],
  ['Co pojawia się po reakcji Bloom?', ['Rdzeń Dendro', 'Kryształ Geo', 'Tarcza'], 0, 'Średni'],
  ['Który typ baneru wydarzenia ma próg 80 losowań na 5★?', ['Postaci', 'Broni', 'Oba'], 1, 'Średni'],
  ['Ile żywicy dostaniesz z jednej Fragile Resin?', ['20', '40', '60'], 2, 'Łatwy'],
];
const cutover = Math.floor(Date.parse('2026-12-21T00:00:00Z') / 86400000);
export function questionForDay(day) {
  return day < cutover
    ? quiz[day % quiz.length]
    : extendedQuiz[(day - cutover + quiz.length) % extendedQuiz.length];
}
const registry = slashRegistry(command, 'Malina • narzędzia Genshin Impact'),
  limits = new Expiring(10000);
export const registerGenshin = registry.register;
export const forgetGenshin = registry.forget;
export function activeCodes(store, g, now = Date.now()) {
  return store
    .list(g, 'genshin-codes', 100)
    .map((x) => x.data)
    .filter((x) => !x.expires || x.expires > now);
}
export function genshinLocal(store, g, u, action, arg = '', now = Date.now(), pick = randomInt) {
  if (action === 'usun') {
    store.remove(g, 'genshin-users', u);
    store.remove(g, 'genshin-queue', u);
    store.remove(g, 'genshin-coop', u);
    store.remove(g, 'genshin-quiz', u);
    return 'Usunięto Twoje dane Genshin z Maliny.';
  }
  if (action === 'uid') {
    requireThat(validUid(arg));
    store.put(g, 'genshin-users', u, { ...store.get(g, 'genshin-users', u), uid: arg }, 5000);
    return 'Zapisano Twój UID.';
  }
  if (action === 'kody')
    return (
      activeCodes(store, g, now)
        .map(
          (x) =>
            x.code +
            ' • ' +
            x.reward +
            ' • https://genshin.hoyoverse.com/en/gift?code=' +
            encodeURIComponent(x.code)
        )
        .slice(0, 10)
        .join('\n') || 'Brak kodów zatwierdzonych przez administrację.'
    );
  if (action === 'resin') {
    requireThat(/^\d{1,3}$/.test(arg));
    const n = Number(arg);
    requireThat(n >= 0 && n <= 200);
    const min = (200 - n) * 8;
    return (
      'Do 200 żywicy: około ' +
      Math.floor(min / 60) +
      ' h ' +
      (min % 60) +
      ' min (zakładając regenerację 1/8 min).'
    );
  }
  if (action === 'druzyna') {
    const a = [
      ...new Set(
        arg
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      ),
    ];
    requireThat(a.length >= 4 && a.length <= 30 && a.every((x) => x.length <= 40));
    const result = [];
    for (let i = 0; i < 4; i++) result.push(a.splice(pick(a.length), 1)[0]);
    return 'Wylosowana drużyna: ' + result.join(' • ');
  }
  if (action === 'quiz' || action === 'odpowiedz') {
    const day = Math.floor(now / 86400000),
      q = questionForDay(day),
      old = store.get(g, 'genshin-quiz', u);
    if (action === 'quiz')
      return (
        q[0] +
        '\n' +
        q[1].map((x, i) => i + 1 + '. ' + x).join('\n') +
        '\nNa kanale Genshin użyj przycisku Quiz dnia. Możesz odpowiedzieć przyciskiem lub krótką wiadomością.'
      );
    requireThat(/^[123]$/.test(arg));
    if (old?.day === day) return 'Dzisiaj już odpowiadałeś.';
    const correct = Number(arg) - 1 === q[2];
    store.put(
      g,
      'genshin-quiz',
      u,
      { day, score: (old?.score || 0) + Number(correct), lastCorrect: correct },
      5000
    );
    return (correct ? 'Dobrze!' : 'Nie tym razem.') + ' Poprawna odpowiedź: ' + q[1][q[2]] + '.';
  }
  if (action === 'anuluj') {
    store.remove(g, 'genshin-queue', u);
    store.remove(g, 'genshin-coop', u);
    return 'Wycofano Twoje zgłoszenia.';
  }
  if (action === 'kolejka' || action === 'coop' || action === 'pomoc') {
    const ns = action === 'kolejka' ? 'genshin-queue' : 'genshin-coop',
      ttl = action === 'kolejka' ? 86400000 : 21600000;
    for (const x of store.list(g, ns, 100)) if (x.data.expires <= now) store.remove(g, ns, x.key);
    if (!arg.trim())
      return (
        store
          .list(g, ns, 100)
          .sort((a, b) => a.data.created - b.data.created)
          .slice(0, 12)
          .map(
            (x, i) => i + 1 + '. ' + (ns === 'genshin-coop' ? '<@' + x.key + '> • ' : '') + x.data.description
          )
          .join('\n') || 'Brak aktywnych zgłoszeń.'
      );
    const uid = store.get(g, 'genshin-users', u)?.uid;
    requireThat(uid && arg.trim().length <= 160);
    store.put(g, ns, u, { uid, description: arg.trim(), created: now, expires: now + ttl }, 100);
    return ns === 'genshin-queue'
      ? 'Zapisano zgłoszenie. Opis jest widoczny dla członków serwera, UID dla obsługi streamu.'
      : 'Zapisano zgłoszenie. Gracze zobaczą opis i Twoją nazwę na Discordzie.';
  }
  return null;
}
export function genshinArgs(o, action) {
  const key = {
    uid: 'uid',
    profil: 'uid',
    build: 'uid',
    coop: 'opis',
    pomoc: 'opis',
    kolejka: 'opis',
    druzyna: 'postacie',
  }[action];
  if (action === 'odpowiedz') return String(o.getInteger('numer', true));
  return key ? o.getString(key) || '' : '';
}
const stats = (a) => [a.crit, a.damage, a.er, a.atk, a.em].join(' / ');
const find = (p, name) => character(p.showcase, name);
export async function runGenshin(i, store, action, lookup = profileLookup) {
  const o = i.options,
    g = i.guildId,
    u = i.user.id,
    arg = genshinArgs(o, action);
  if (action === 'menu') action = 'komendy';
  if (action === 'paszport') return 'UID: ' + (store.get(g, 'genshin-users', u)?.uid ?? 'Nie zapisano');
  if (action === 'wydarzenia') return 'Oficjalne źródło: https://genshin.hoyoverse.com/en/news/';
  if (action === 'nowosci') return 'Oficjalne wiadomości: https://genshin.hoyoverse.com/en/news/';
  if (action === 'flex')
    return 'Publiczne karty są dostępne w trybie społeczności na kanale FLEX. Użyj /genshin build do podglądu.';
  if (action === 'komendy')
    return command.options.map((x) => '/genshin ' + x.name + ' — ' + x.description).join('\n');
  if (action === 'resin') {
    const a = o.getInteger('aktualna', true),
      b = o.getInteger('cel') ?? 200;
    requireThat(Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b <= 200 && b >= a);
    const n = resinTime(a, b, 8);
    return 'Do ' + b + ' żywicy: około ' + Math.floor(n / 60) + ' h ' + (n % 60) + ' min (1/8 min).';
  }
  if (action === 'pity') {
    const p = pity(
      o.getInteger('losowania', true),
      o.getInteger('prog', true),
      o.getBoolean('gwarancja') === true
    );
    return (
      'Do progu: ' +
      p.toRarity +
      ' losowań. ' +
      (p.toTarget
        ? 'Przy podanej gwarancji do celu maks. ' + p.toTarget + '.'
        : 'Brak potwierdzonej gwarancji celu.') +
      ' Nie jest to prognoza wyniku.'
    );
  }
  if (action === 'materialy')
    return materials(
      o.getString('nazwa', true) +
        ' / ' +
        o.getInteger('masz', true) +
        ' / ' +
        o.getInteger('potrzebujesz', true)
    ).join('\n');
  if (action === 'postac') {
    const q = o.getString('nazwa', true).trim().toLowerCase();
    requireThat(q.length > 0);
    let hits = searchCharacters((await lookup({ uid: '' })).rows, q);
    if (!hits.length) hits = searchCharacters((await lookup({ uid: '', refresh: true })).rows, q);
    return hits.slice(0, 12).map(catalogLine).join('\n') || 'Nie znaleziono postaci.';
  }
  if (action === 'porownaj') {
    const a = o.getString('uid-a', true),
      b = o.getString('uid-b', true),
      name = o.getString('postac', true).trim();
    requireThat(validUid(a) && validUid(b) && name);
    const [left, right] = await Promise.all([lookup({ uid: a }), lookup({ uid: b })]);
    const l = find(left, name),
      r = find(right, name);
    if (!l || !r) return 'Oba profile muszą publicznie udostępniać tę samą postać.';
    if ([l, r].some((c) => [c.crit, c.damage, c.er, c.atk, c.em].some((n) => n == null)))
      return 'Brakuje statystyk do porównania obu buildów.';
    return (
      l.name +
      ' • ' +
      left.nickname +
      ' → ' +
      right.nickname +
      '\n' +
      compareBuilds(stats(l), stats(r)).join('\n') +
      '\nPorównanie statystyk, nie symulacja DPS.'
    );
  }
  let result = genshinLocal(store, g, u, action, arg);
  if (result !== null) return result;
  requireThat(['profil', 'build'].includes(action));
  const uid = arg || store.get(g, 'genshin-users', u)?.uid;
  if (!validUid(uid)) return 'Podaj publiczny UID lub zapisz własny przez /genshin uid.';
  const p = await lookup({ uid });
  if (action === 'profil')
    return (
      p.nickname +
      ' • AR ' +
      (p.ar ?? '—') +
      ' • WL ' +
      (p.world ?? '—') +
      ' • osiągnięcia ' +
      (p.achievements ?? '—') +
      '\nhttps://enka.network/u/' +
      uid
    );
  const name = o.getString('postac')?.trim(),
    rows = name ? [find(p, name)].filter(Boolean) : p.showcase;
  return (
    rows
      .map((c) => {
        const card = buildCard(p, c);
        const stats = card.fields
          .slice(0, 3)
          .map((f) => f.name + ' ' + f.value)
          .join('  ·  ');
        return [card.title, card.description, stats, ...c.equipment.map((e) => gearLines(e).label)].join(
          '\n'
        );
      })
      .join('\n\n') || 'Brak publicznego buildu tej postaci. Włącz szczegóły wizytówki w grze.'
  );
}
export async function handleGenshin(i, host, store, community = null) {
  if (host.preview !== false || !registry.accepts(i)) return;
  try {
    limits.hit(i.guildId + ':' + i.user.id, 8);
    const action = i.options.getSubcommand();
    requireThat(
      action === 'usun' || host.configured(i.guildId).some((m) => m.id === 'genshin' && m.enabled),
      403
    );
    const key = community?.roomFor(i.guildId, i.channelId)?.key;
    const pub =
      community &&
      ((action === 'flex' && key === 'flex') ||
        (key === 'genshin' && ['druzyna', 'postac'].includes(action)) ||
        (['coop', 'pomoc'].includes(action) && key === action && i.options.getString('opis')));
    await i.deferReply(pub ? {} : { flags: MessageFlags.Ephemeral });
    const special = await community?.communityAction(i, store, action);
    if (special) {
      delete special.flags;
      await i.editReply(special);
      await community.bindPartyMessage(i, store, special);
      return;
    }
    const result = await runGenshin(i, store, action);
    await i.editReply({
      embeds: [
        {
          title:
            {
              resin: 'Żywica',
              pity: 'Licznik pity',
              druzyna: 'Wylosowana drużyna',
              postac: 'Katalog postaci',
              komendy: 'Komendy Genshin',
              porownaj: 'Porównanie buildów',
              materialy: 'Materiały',
              kolejka: 'Kolejka do oceny',
            }[action] ?? 'Genshin Impact',
          description: result.slice(0, 4000),
          color: 0xb64056,
        },
      ],
      allowedMentions: { parse: [] },
    });
  } catch {
    const content = 'Nie udało się wykonać tej czynności. Sprawdź dane i spróbuj ponownie.';
    if (i.deferred) await i.editReply(content).catch(() => {});
    else await i.reply({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
}
