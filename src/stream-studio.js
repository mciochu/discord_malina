import { randomUUID, createHash } from 'node:crypto';
import { MessageFlags, PermissionFlagsBits as P } from 'discord.js';
import { streamCommand as command, viewerStreamActions } from '../web/command-catalog.js';
import { slashRegistry } from './slash-registry.js';
import { localCall } from './live/discord.js';
import { Expiring } from './policy.js';
import { exact, requireThat } from './policy.js';
export const streamState = (store, g) => store.get(g, 'stream-studio', 'session') || null;
export function openStream(store, g, now = Date.now()) {
  requireThat(!streamState(store, g)?.active, 409);
  return store.put(g, 'stream-studio', 'session', {
    id: randomUUID(),
    active: true,
    started: now,
    ended: null,
    comments: 0,
    likes: 0,
    viewers: null,
    peak: 0,
    lastFeed: null,
    seq: 0,
    poll: null,
    markers: [],
  });
}
export function closeStream(store, g, now = Date.now()) {
  const s = streamState(store, g);
  requireThat(s?.active, 409);
  s.active = false;
  s.ended = now;
  if (s.poll) {
    s.poll.active = false;
    delete s.poll.voters;
  }
  const older = store.list(g, 'stream-history', 100);
  if (older.length >= 100) store.remove(g, 'stream-history', older.at(-1).key);
  store.put(g, 'stream-history', s.id, s, 100);
  return store.put(g, 'stream-studio', 'session', s);
}
export function studioView(store, g) {
  const s = streamState(store, g);
  if (!s) return null;
  const { poll, ...data } = s;
  const signal = store.get(g, 'stream-studio', 'signal');
  data.status = !s.active
    ? 'offline'
    : signal?.lastEventAt >= s.started && Date.now() - signal.lastEventAt < 60000
      ? 'online'
      : 'unknown';
  if (!poll) return { ...data, poll: null };
  const { voters, ...p } = poll;
  return { ...data, poll: p };
}
export function startPoll(store, g, question, options) {
  requireThat(
    typeof question === 'string' &&
      question.trim() &&
      question.length <= 100 &&
      Array.isArray(options) &&
      options.length >= 2 &&
      options.length <= 5 &&
      options.every((x) => typeof x === 'string' && x.trim() && x.length <= 40)
  );
  const s = streamState(store, g);
  requireThat(s?.active, 409);
  requireThat(!s.poll?.active, 409);
  s.poll = {
    id: randomUUID(),
    question: question.trim(),
    options: options.map((x) => x.trim()),
    active: true,
    counts: options.map(() => 0),
    voters: {},
  };
  store.put(g, 'stream-studio', 'session', s);
  return s.poll.id;
}
export function applyFeed(store, g, input, now = Date.now()) {
  exact(input, ['session', 'seq', 'comments', 'likes', 'viewers', 'votes']);
  const s = streamState(store, g);
  requireThat(s?.active && input.session === s.id, 409);
  requireThat(
    Number.isSafeInteger(input.seq) &&
      input.seq >= 1 &&
      Number.isInteger(input.comments) &&
      input.comments >= 0 &&
      input.comments <= 5000 &&
      Number.isInteger(input.likes) &&
      input.likes >= 0 &&
      input.likes <= 100000 &&
      (input.viewers === null ||
        (Number.isInteger(input.viewers) && input.viewers >= 0 && input.viewers <= 10000000)) &&
      Array.isArray(input.votes) &&
      input.votes.length <= 200
  );
  for (const v of input.votes) {
    exact(v, ['key', 'choice', 'poll']);
    requireThat(
      typeof v.key === 'string' &&
        /^[a-f0-9]{64}$/.test(v.key) &&
        Number.isInteger(v.choice) &&
        v.choice >= 1 &&
        v.choice <= 5 &&
        typeof v.poll === 'string' &&
        v.poll.length <= 40
    );
  }
  if (input.seq <= s.seq) return { ok: true, duplicate: true };
  requireThat(input.seq === s.seq + 1, 409);
  s.seq = input.seq;
  s.comments += input.comments;
  s.likes += input.likes;
  s.lastFeed = now;
  if (input.viewers !== null) {
    s.viewers = input.viewers;
    s.peak = Math.max(s.peak, input.viewers);
  }
  const series = s.series ?? [];
  if (!series.length || now - series.at(-1).at >= 60000)
    s.series = [...series.slice(-179), { at: now, viewers: s.viewers, likes: s.likes, comments: s.comments }];
  for (const v of input.votes) recordVote(s, 'tiktok:' + v.key, v.choice, v.poll);
  store.put(g, 'stream-studio', 'session', s);
  return { ok: true };
}

function recordVote(s, key, choice, poll) {
  const p = s.poll;
  if (!p?.active || p.id !== poll || choice > p.options.length || choice < 1) return false;
  const old = p.voters[key];
  if (old === choice) return true;
  if (!old && Object.keys(p.voters).length >= 5000) return false;
  if (old) p.counts[old - 1]--;
  p.voters[key] = choice;
  p.counts[choice - 1]++;
  return true;
}
export function discordVote(store, g, user, choice) {
  const s = streamState(store, g);
  requireThat(s?.active && s.poll?.active && Number.isInteger(choice), 409);
  const key =
    'discord:' +
    createHash('sha256')
      .update(s.poll.id + ':' + user)
      .digest('hex');
  requireThat(recordVote(s, key, choice, s.poll.id), 400);
  store.put(g, 'stream-studio', 'session', s);
  return studioView(store, g).poll;
}
const registry = slashRegistry(command, 'Malina • głosowania widzów'),
  limits = new Expiring(10000);
export const registerStream = registry.register;
export const forgetStream = registry.forget;
export async function streamerAccess(guild, userId, store) {
  const member = await guild.members.fetch({ user: userId, force: true }).catch(() => null);
  const role = store.get(guild.id, 'stream-studio', 'access')?.role;
  return !!(
    member &&
    !member.user.bot &&
    !member.isCommunicationDisabled() &&
    (guild.ownerId === userId ||
      member.permissions.has(P.Administrator) ||
      (role && role !== guild.id && member.roles.cache.has(role)))
  );
}
export function runStream(store, g, user, action, o, now = Date.now()) {
  if (action === 'ankieta' || action === 'glos') {
    let p = studioView(store, g)?.poll;
    if (action === 'glos') p = discordVote(store, g, user, o.getInteger('numer', true));
    return p
      ? (action === 'glos' ? 'Zapisano głos.\n' : '') +
          p.question +
          '\n' +
          p.options.map((x, j) => j + 1 + '. ' + x + ' — ' + p.counts[j]).join('\n')
      : 'Nie ma aktywnego głosowania.';
  }
  if (action === 'kolejka' || action === 'nastepny' || action === 'zakoncz-ocene') {
    const rows = store
      .list(g, 'genshin-queue', 100)
      .filter((x) => x.data.expires > now)
      .sort((a, b) => a.data.created - b.data.created);
    if (action === 'zakoncz-ocene') {
      const id = o.getUser('gracz', true).id;
      requireThat(rows.some((x) => x.key === id) && store.remove(g, 'genshin-queue', id), 404);
      return 'Zakończono zgłoszenie.';
    }
    return (
      rows
        .slice(0, action === 'nastepny' ? 1 : 10)
        .map((x, i) => i + 1 + '. UID ' + x.data.uid + ' • ' + x.data.description)
        .join('\n') || 'Brak zgłoszeń.'
    );
  }
  if (action === 'start') {
    openStream(store, g, now);
    return 'Rozpoczęto sesję studia. To nie uruchamia transmisji TikTok.';
  }
  if (action === 'stop') {
    closeStream(store, g, now);
    return 'Zakończono sesję studia.';
  }
  if (action === 'glosowanie') {
    startPoll(
      store,
      g,
      o.getString('pytanie', true),
      o
        .getString('opcje', true)
        .split('|')
        .map((x) => x.trim())
    );
    return 'Głosowanie aktywne. Widzowie używają /stream glos.';
  }
  const s = streamState(store, g);
  requireThat(s?.active, 409);
  if (action === 'zamknij') {
    requireThat(s.poll?.active, 409);
    s.poll.active = false;
    delete s.poll.voters;
    store.put(g, 'stream-studio', 'session', s);
    return 'Zamknięto głosowanie.';
  }
  requireThat(action === 'znacznik' && s.markers.length < 100);
  const label = o.getString('opis', true).trim();
  requireThat(label && label.length <= 100);
  s.markers.push({ label, offset: Math.max(0, Math.floor((now - s.started) / 1000)) });
  store.put(g, 'stream-studio', 'session', s);
  return 'Zapisano znacznik klipu.';
}
export async function handleStream(i, host, store) {
  if (host.preview !== false || !registry.accepts(i)) return;
  try {
    limits.hit(i.guildId + ':' + i.user.id, 8);
    requireThat(
      host.configured(i.guildId).some((m) => m.id === 'stream-studio' && m.enabled),
      403
    );
    const action = i.options.getSubcommand();
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (!viewerStreamActions.includes(action))
      requireThat(await streamerAccess(i.guild, i.user.id, store), 403);
    if (['kolejka', 'nastepny', 'zakoncz-ocene'].includes(action))
      requireThat(
        host.configured(i.guildId).some((m) => m.id === 'genshin' && m.enabled),
        403
      );
    let result;
    if(action==='ranking'){
      const period=i.options.getString('okres')||'all';
      const response=await localCall(i.guildId,{op:'ranking',period});
      if(response.error==='disabled')result='Ranking TikTok nie jest udostępniony na tym serwerze.';
      else if(response.error)result='Ranking TikTok jest chwilowo niedostępny.';
      else result=response.ranking.map((u,j)=>(j+1)+'. '+String(u.name||'Użytkownik').replace(/[*_~`@<>\\]/g,'').slice(0,64)+(u.identity==='historical'?' (nick historyczny)':u.identity==='nickname'?' (nick)':'')+' • '+(u.messages??u.ranked)+' wiadomości • '+u.lives+' LIVE').join('\n')||'Brak danych rankingu.';
    }else if(action==='konto-tiktok'){
      const requested=i.options.getString('akcja',true);
      const response=await localCall(i.guildId,{op:'account-link',action:requested,user:i.user.id,handle:i.options.getString('konto')});
      if(response.code)result='W ciągu 10 minut napisz na czacie TikTok: !malina-link '+response.code+'\nKod jest jednorazowy i widoczny na czacie. Następnie użyj /stream konto-tiktok akcja:status, sprawdź nazwę konta i potwierdź ją komendą z akcją confirm oraz polem konto.';
      else if(response.observed)result='Zaobserwowano konto @'+response.observed+'. Jeśli to Twoje konto, użyj /stream konto-tiktok akcja:confirm konto:'+response.observed+'. Jeśli nie, uruchom nowe powiązanie.';
      else if(response.linked)result='Powiązano konto TikTok @'+response.linked+'. Możesz je odłączyć przez akcję unlink.';
      else if(response.unlinked)result='Usunięto powiązanie i oczekujący kod.';
      else if(response.waiting)result='Jeszcze nie zaobserwowano kodu na czacie TikTok.';
      else if(response.error==='disabled')result='Powiązania kont są wyłączone w Malinie.';
      else if(response.error==='proof')result='Najpierw sprawdź dowód z TikToka, a następnie potwierdź dokładną nazwę konta.';
      else if(response.error==='conflict')result='To konto TikTok jest już powiązane.';
      else result='Nie ma aktywnego powiązania lub operacja jest niedostępna.';
    }else result = runStream(store, i.guildId, i.user.id, action, i.options);
    if (host.refreshPoll && ['glos', 'zamknij', 'stop'].includes(action))
      await host.refreshPoll().catch(() => {});
    await i.editReply({
      embeds: [
        {
          title:
            {
              ankieta: 'Ankieta',
              ranking: 'Ranking aktywności TikTok',
              'konto-tiktok': 'Moje konto TikTok',
              glos: 'Twój głos',
              glosowanie: 'Nowe głosowanie',
              kolejka: 'Kolejka ocen',
              nastepny: 'Następne zgłoszenie',
              znacznik: 'Znacznik klipu',
            }[action] ?? 'Studio streamera',
          description: result.slice(0, 4000),
          color: 0xa25485,
        },
      ],
      allowedMentions: { parse: [] },
    });
  } catch {
    const content = 'Sprawdź uprawnienia, sesję i podane dane.';
    if (i.deferred) await i.editReply(content).catch(() => {});
    else await i.reply({ content, flags: MessageFlags.Ephemeral }).catch(() => {});
  }
}
