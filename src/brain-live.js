import { catalogFor } from './enka-sync.js';
import { knowledgeTurn } from '../web/brain-knowledge.js';
import { createJokeDeck, localJokes } from './brain-jokes.js';
import { jokeFollow, jokeRequest } from '../web/brain-joke-intent.js';
import { Expiring } from './policy.js';
import { address, classify, planDialogue, chooseReply } from '../web/brain.js';
import { helpPlan, helpAnswer, topicFromCard } from '../web/brain-help.js';
import { fold, songRequestQuestion, songRequestDescription } from '../web/natural.js';
import { communityGuild } from '../web/genshin-channels.js';
import { songRequestPanel } from './song-request.js';
import { conversationCue, explicitlyDirected, contextualTurn, turnText } from '../web/brain-conversation.js';
const quiet = { allowedMentions: { parse: [], repliedUser: false } };
export function createBrain({
  guild,
  config,
  allowed,
  dispatch,
  random = Math.random,
  jokes = localJokes,
  catalog = () => catalogFor(fetch).current().rows,
}) {
  const memory = new Expiring(1000),
    seen = new Expiring(3000),
    observed = new Expiring(3000),
    limits = new Expiring(3000),
    busy = new Set(),
    recent = new Expiring(500),
    muted = new Expiring(1000),
    floor = new Expiring(1000),
    lastHuman = new Expiring(100);
  const queues = new Map();
  const jokeDeck = createJokeDeck(jokes);
  const channelFor = (c) => c.brainChannel || c.channels.genshin;
  const dedicated = (c, m) =>
    !!c?.brainChannel && c.brainChannel === m.channelId && c.brainChannel !== c.channels.genshin;
  // Shared Genshin chat uses a single floor. A dedicated Brain room instead
  // has independent, opt-in conversations for every user.
  const floorKey = (c, m) => (dedicated(c, m) ? m.channelId + ':' + m.author.id : m.channelId);
  const hasFloor = (c, m) => floor.get(floorKey(c, m)) === m.author.id;
  // Shared messages may finish SR checks out of order. An older implicit turn
  // must not borrow a newer floor opened by the same human.
  const currentFloor = (c, m) => hasFloor(c, m) &&
    (dedicated(c, m) || lastHuman.get(m.channelId) === m.id);
  const endFloor = (c, m) => {
    if (hasFloor(c, m)) floor.take(floorKey(c, m));
  };
  // Track speakers only in enabled conversation/feature rooms, not elsewhere.
  const sharedRoom = (c, m) => !!c?.brain && !dedicated(c, m) &&
    Object.entries(c.channels).some(([key, id]) =>
      id && id === m.channelId && (key === 'stream' ? c.stream : c.genshin));
  function observe(m) {
    const c = config();
    if (
      m.guildId !== guild ||
      !m.author?.id ||
      m.author.bot ||
      m.webhookId ||
      m.system ||
      m.author.system ||
      m.member?.isCommunicationDisabled?.() ||
      !sharedRoom(c, m) ||
      !allowed(m.channel) ||
      !m.id || observed.get(m.id)
    )
      return;
    observed.set(m.id, true, 120000);
    lastHuman.set(m.channelId, m.id, 120000);
    const active = floor.get(m.channelId);
    if (active && active !== m.author.id) floor.take(m.channelId);
  }
  function remember(m, k, state, ttl = 120000) {
    const c = config(),
      separate = dedicated(c, m);
    memory.set(k, state, separate ? 120000 : ttl);
    if (separate || (sharedRoom(c, m) && lastHuman.get(m.channelId) === m.id))
      floor.set(floorKey(c, m), m.author.id, separate ? 120000 : 45000);
  }
  // Serialize quick consecutive messages in the dedicated test/chat room
  // so a user does not lose their second message while Discord delivers the first.
  function message(m) {
    const c = config();
    observe(m);
    if (
      !c ||
      !c.brain ||
      m.guildId !== guild ||
      !m.author?.id ||
      m.author.bot ||
      m.webhookId ||
      m.system ||
      !allowed(m.channel) ||
      !m.id ||
      typeof m.content !== 'string' ||
      m.content.length > 240
    )
      return Promise.resolve(false);
    if (!dedicated(c, m)) return processMessage(m);
    const k = m.channelId + ':' + m.author.id;
    let q = queues.get(k);
    if (!q) {
      if (queues.size >= 100) return Promise.resolve(false);
      q = { tail: Promise.resolve(), pending: 0, ids: new Set() };
      queues.set(k, q);
    }
    if (q.pending >= 4 || q.ids.has(m.id)) return Promise.resolve(false);
    q.pending++;
    q.ids.add(m.id);
    const run = q.tail.then(() => processMessage(m)).catch(() => false);
    q.tail = run.finally(() => {
      q.pending--;
      q.ids.delete(m.id);
      if (!q.pending && queues.get(k) === q) queues.delete(k);
    });
    return run;
  }
  async function processMessage(m) {
    const c = config();
    if (
      !c ||
      c.brain !== true ||
      m.guildId !== guild ||
      !allowed(m.channel) ||
      !m.author?.id ||
      m.author.bot ||
      m.webhookId ||
      m.system ||
      m.author.system ||
      m.member?.isCommunicationDisabled?.() ||
      !m.id ||
      seen.get(m.id) ||
      typeof m.content !== 'string' ||
      m.content.length > 240
    )
      return false;
    const k = m.channelId + ':' + m.author.id,
      saved = memory.get(k),
      old = saved?.version === c.version ? saved : null;
    const botId = m.client?.user?.id;
    const botRole = m.guild?.roles?.botRoleFor?.(botId);
    const a = address(
      m.content,
      botId,
      botRole && botId && botRole.tags?.botId === botId ? botRole.id : undefined
    );
    let reply = !!old?.message && m.reference?.messageId === old.message &&
      (!m.reference.channelId || m.reference.channelId === m.channelId);
    const mapped = Object.keys(c.channels).find((k) => c.channels[k] && c.channels[k] === m.channelId);
    const room = mapped && (mapped === 'stream' ? c.stream : c.genshin) ? mapped : null;
    const primaryChat = m.channelId === channelFor(c) && (!mapped || room);
    const secondaryChat = room === 'genshin' && !!c.brainChannel && c.brainChannel !== m.channelId;
    let chat = primaryChat || (secondaryChat && (a.direct || reply));
    // Only this read-only link topic is allowed on explicit address elsewhere
    // in the target guild; all ordinary Brain chatter keeps its configured scope.
    const srQuestion =
      guild === communityGuild &&
      songRequestQuestion(
        a.text,
        old?.lastIntent === 'song-request' && (a.direct || reply || (primaryChat && currentFloor(c, m)))
      );
    const srAllowed = srQuestion && (a.direct || reply || primaryChat || room === 'stream');
    if (!room && !chat && !srAllowed) return false;
    const addressedOther =
      m.reference?.messageId &&
      m.mentions?.repliedUser?.id &&
      m.mentions.repliedUser.id !== m.client?.user?.id;
    if (addressedOther && !a.direct) return false;
    if (muted.get(k) && !a.direct) return false;
    const implicitContext = !!old && currentFloor(c, m) && !m.reference?.messageId &&
      !/<@|<#|<@&|@everyone|@here/.test(a.text);
    const contextual = () => a.direct || reply || implicitContext;
    const stopRequest =
      /^(?:nie (?:pisz|odpisuj|odpowiadaj|chce rozmawiac|chce gadac|odzywaj sie)|przestan (?:pisac|odpisywac|odpowiadac|gadac)|daj (?:mi )?spokoj|zostaw mnie|nie wtracaj sie|juz wystarczy|skonczmy|za duzo piszesz|spamujesz|za czesto odpowiadasz|przeszkadzasz w rozmowie)[!. ]*$/i.test(
        fold(a.text)
      );
    const thanksRequest = /^(?:dzieki|dziekuje|thx|dzieks|juz rozumiem|teraz rozumiem|wszystko jasne|ogarni[eę]te|dzieki juz dziala)[!. ]*$/i.test(fold(a.text));
    const repeatRequest = /^(?:powtorz|powtorz to|mozesz powtorzyc|jeszcze raz wyjasnij)[?!. ]*$/.test(fold(a.text));
    if (a.direct) muted.take(k);
    if (srAllowed) {
      if (busy.has(k)) return false;
      seen.set(m.id, true, 120000);
      busy.add(k);
      try {
        limits.hit('u:' + k, dedicated(c, m) ? 10 : 5, 60000);
        limits.hit('c:' + m.channelId, dedicated(c, m) ? 20 : 12, 60000);
        const sent = await m.reply(songRequestPanel());
        remember(m, k, {
          version: c.version,
          lastIntent: 'song-request',
          message: sent?.id,
          last: songRequestDescription,
        });
      } catch {
        /* Respect existing limits. Never fall through into another action. */
      } finally {
        busy.delete(k);
      }
      return true;
    }
    const key = room === 'genshin' ? 'genshin' : 'chat';
    const turn = turnText(a.text);
    const free = !!(
      primaryChat &&
      old &&
      currentFloor(c, m) &&
      !m.reference?.messageId &&
      !/<@|<#|<@&|@everyone|@here/.test(a.text)
    );
    const cleanTurn = !/[\r\n<@#]|https?:\/\/|^>|^`/.test(a.text.trim());
    const exact = free && cleanTurn ? classify(turn) : null;
    const rows = catalog();
    const knowledge = free && cleanTurn ? knowledgeTurn(turn, old, rows) : null;
    // Greetings, laughter, statements with an exact recognized meaning and
    // short requests such as "żart" are legitimate turns, not interruptions.
    // Fuzzy matching alone cannot silently start a new conversation.
    const candidateTurn =
      free &&
      cleanTurn &&
      (conversationCue(a.text) ||
        contextualTurn(a.text, old) ||
        exact?.score === 1 ||
        jokeRequest(turn, old) ||
        knowledge)
        ? planDialogue(turn, old, key, rows)
        : null;
    const candidateHelp =
      free && cleanTurn
        ? helpPlan(turn, { room: room ?? 'chat', direct: true, previous: old?.helpTopic })
        : null;
    const continueChat =
      !!candidateHelp ||
      (!!candidateTurn &&
        (candidateTurn.intent !== 'unknown' ||
          (old?.lastIntent !== 'unknown' && explicitlyDirected(a.text))));
    let help = helpPlan(a.direct || continueChat || reply ? turn : a.text, {
      room: room ?? 'chat',
      direct: a.direct || continueChat,
      previous: contextual() ? old?.helpTopic : null,
      reply,
    });
    // A reply to an existing Malina card can ask how it works, even if the
    // card wasn't created by Brain. Verify its author; don't read histories.
    if (
      !a.direct &&
      m.reference?.messageId &&
      (!m.reference.channelId || m.reference.channelId === m.channelId) &&
      m.client?.user?.id
    ) {
      const candidate = helpPlan(a.text, { room: room ?? 'chat', direct: true });
      if (candidate || help || ((primaryChat || secondaryChat) && cleanTurn) ||
          (room && old && cleanTurn && (stopRequest || thanksRequest || repeatRequest ||
            helpPlan(turn, { room, previous: old.helpTopic, reply: true })))) {
        try {
          limits.hit('reference:' + k, 4, 30000);
          let ref = null;
          const stated = m.mentions?.repliedUser?.id;
          if (stated && stated !== m.client.user.id) return false;
          if (typeof m.fetchReference === 'function' && !reply) ref = await m.fetchReference();
          const author = ref?.author?.id ?? stated;
          if (author && author !== m.client.user.id) return false;
          if (author === m.client.user.id) {
            if ((primaryChat || secondaryChat || room) && cleanTurn) {
              reply = true;
              chat = primaryChat || secondaryChat;
              help ??= helpPlan(turn, { room: room ?? 'chat', reply: true, previous: old?.helpTopic });
            }
            const cardTopic = topicFromCard(ref?.embeds);
            if (
              cardTopic &&
              /^(?:o co chodzi|jak to dziala|jak to zrobic|co to jest|nie rozumiem|nie ogarniam|co dalej|pokaz przyklad|wytlumacz prosciej|wyjasnij prosciej)[?! .]*$/.test(
                fold(a.text)
              )
            ) {
              help = helpPlan('jak to zrobic', {
                room: room ?? 'chat',
                direct: true,
                previous: cardTopic,
                reply: true,
              });
            } else if (!help) help = candidate;
          } else if (!reply) return false;
        } catch {
          if (!reply && !a.direct) return false;
        }
      }
    }
    if (stopRequest && contextual()) {
      memory.take(k);
      endFloor(c, m);
      muted.set(k, true, 600000);
      if (a.direct && !seen.get(m.id)) {
        try {
          seen.set(m.id, true, 120000);
          limits.hit('stop:' + k, 1, 60000);
          await m.reply({ ...quiet, content: 'Jasne, kończę rozmowę.' });
        } catch {}
      }
      return true;
    }
    const closeHelp = !!old && contextual() && thanksRequest;
    if (closeHelp) {
      memory.take(k);
      endFloor(c, m);
      if (typeof m.react === 'function') await m.react('👍').catch(() => {});
      else await m.reply({ ...quiet, content: 'Nie ma za co.' }).catch(() => {});
      return true;
    }
    const repeatHelp = !!old?.helpTopic && contextual() && repeatRequest;
    if (repeatHelp) {
      if (busy.has(k)) return false;
      busy.add(k);
      try {
        seen.set(m.id, true, 120000);
        limits.hit('u:' + k, dedicated(c, m) ? 10 : 5, 60000);
        limits.hit('c:' + m.channelId, dedicated(c, m) ? 20 : 12, 60000);
        const sent = await m.reply({ ...quiet, content: old.last });
        remember(m, k, { ...old, message: sent?.id });
        return true;
      } catch {
        return false;
      } finally {
        busy.delete(k);
      }
    }
    if (!help && !chat) {
      if (currentFloor(c, m)) endFloor(c, m);
      return false;
    }
    // A short answer is accepted only when we just asked a specific question.
    const follow =
      contextual() && old?.await &&
      old.await !== 'help' &&
      (old.await === 'joke'
        ? jokeFollow(a.text) || !!jokeRequest(a.text, old)
        : (old.await === 'pity'
            ? /^(?:(?:mam )?\d{1,2}(?: pity)?|nie|nie dzi[eę]ki)$/i
            : old.await === 'mood'
              ? /^(?:u mnie )?(?:dobrze|super|git|spoko|świetnie|całkiem dobrze|nieźle|źle|kiepsko|słabo|fatalnie|tak sobie|średnio|nie najlepiej)[!. ]*$/i
              : /^(?:(?:dawaj|poprosz[eę]|chc[eę]) )?(?:quiz|dru[zż]yn[aeę]|team|wyzwanie)$|^(?:tak|jasne|dobra|nie|nie dzi[eę]ki)$/i
          ).test(m.content.trim()));
    if (!help && !a.direct && !reply && !follow && !continueChat) {
      // Unrelated chatter ends the implicit window. Retain the short-lived
      // context only for explicit addresses or verified replies.
      if (currentFloor(c, m)) endFloor(c, m);
      return false;
    }
    if (busy.has(k)) return false;
    seen.set(m.id, true, 120000);
    busy.add(k);
    try {
      limits.hit('u:' + k, dedicated(c, m) ? 10 : 5, 60000);
      limits.hit('c:' + m.channelId, dedicated(c, m) ? 20 : 12, 60000);
      const resolvedKnowledge =
        chat && (a.direct || reply || continueChat) ? knowledgeTurn(turn, old ?? {}, rows) : null;
      if (help && resolvedKnowledge?.knowledgeTopic === 'game-fact' && !help.faq) help = null;
      if (help && resolvedKnowledge?.knowledgeTopic?.startsWith('topic:') && !help.faq) help = null;
      if (help && resolvedKnowledge?.intent === 'live-news' && !help.faq) help = null;
      if (help) {
        const recentKey = m.channelId + ':help:' + help.topic + ':' + (help.faq ?? help.facet);
        const used = recent.get(recentKey) ?? [];
        const result = helpAnswer(help, { channels: c.channels, recent: [...used, old?.last], random });
        let text = result.text;
        if (
          result.channel !== room &&
          help.topic !== 'overview' &&
          help.topic !== 'chat' &&
          help.topic !== 'privacy'
        ) {
          // Use configured IDs rather than assuming fixed channel names. No cross-channel posts.
          const target = c.channels[result.channel];
          if (target && c.genshin)
            text = text.replace(/^Tutaj /, 'Na kanale UID ') + '\nKanał: <#' + target + '>';
          else
            text =
              text.replace(/^Tutaj /, 'Na kanale UID ') +
              '\nTa funkcja nie jest obecnie przypisana do aktywnego kanału.';
        }
        recent.set(recentKey, [...used.filter((x) => x !== result.text), result.text].slice(-10), 120000);
        const sent = await m.reply({ ...quiet, content: text });
        remember(
          m,
          k,
          {
            version: c.version,
            await: 'help',
            helpTopic: help.topic,
            lastIntent: 'help',
            message: sent?.id,
            last: text,
          },
          120000
        );
        return true;
      }
      const barePing =
        a.direct && /^(?:<@!?\d+>|<@&\d+>|malin(?:[ao]|k[ao]))[?!., ]*$/i.test(m.content.trim());
      const p = barePing
        ? { intent: 'hello', next: null, reply: 'Jestem. Co tam?' }
        : candidateTurn || planDialogue(turn, old ?? {}, key, rows);
      if (p.intent === 'song-request') return false; // Only the scoped panel branch may deliver this.
      if (p.intent === 'ack' && !a.direct && old && free) {
        remember(m, k, old);
        return true;
      }
      if (p.intent === 'joke') {
        const row = jokeDeck.take(m.channelId, p.jokeCategory, random);
        const text = row?.text ?? 'Nie mam teraz dostępnego dowcipu w tej kategorii.';
        const sent = await m.reply({ ...quiet, content: text });
        if (row)
          remember(
            m,
            k,
            {
              version: c.version,
              lastIntent: 'joke',
              await: 'joke',
              jokeCategory: p.jokeCategory,
              message: sent?.id,
              last: text,
            },
            120000
          );
        else memory.take(k);
        return true;
      }
      if (p.intent === 'live-news') {
        const kind = p.newsKind;
        const target = kind === 'codes' ? 'kody' : 'nowosci';
        if (!c.genshin || !c.channels[target]) {
          const sent = await m.reply({ ...quiet, content: 'Ta funkcja nie jest teraz włączona.' });
          remember(m, k, {
            version: c.version,
            lastIntent: 'knowledge',
            message: sent?.id,
            last: 'Ta funkcja nie jest teraz włączona.',
          });
          return true;
        }
        // Existing public read-only tools, on the current channel. No writes
        // to the game, news feed, roles, account or other channels.
        if (!['news', 'banners', 'events', 'codes'].includes(kind)) return false;
        const result = await dispatch(m, target, { type: kind });
        if (result !== false) remember(m, k, { version: c.version, lastIntent: 'knowledge' });
        return result !== false;
      }
      if (p.intent === 'action') {
        if (key !== 'genshin') {
          const target = c.channels.genshin;
          const sent = await m.reply({
            ...quiet,
            content:
              target && c.genshin
                ? 'Zróbmy to na <#' + target + '>.'
                : 'Narzędzia Genshina są teraz wyłączone.',
          });
          remember(m, k, {
            version: c.version,
            message: sent?.id,
            last: sent?.content ?? 'Zróbmy to na kanale Genshin.',
          });
          return true;
        }
        memory.take(k);
        const result = await dispatch(m, key, p.action);
        if (result !== false) remember(m, k, { version: c.version, lastIntent: 'action' });
        return result !== false;
      }
      const recentKey = m.channelId + ':' + p.intent;
      const used = recent.get(recentKey) ?? [];
      const text = p.reply ?? chooseReply(p.intent, [...used, old?.last], random);
      // Reserve the choice before awaiting Discord so parallel conversations
      // in the same room don't accidentally choose the same variant.
      if (!p.reply) {
        recent.set(recentKey, [...used.filter((x) => x !== text), text].slice(-10), 120000);
      }
      const sent = await m.reply({ ...quiet, content: text });
      if (p.intent === 'stop') {
        memory.take(k);
        endFloor(c, m);
        muted.set(k, true, 600000);
      } else
        remember(
          m,
          k,
          {
            version: c.version,
            lastIntent: p.intent,
            knowledgeTopic: p.knowledgeTopic,
            knowledgeCharacter: p.knowledgeCharacter,
            knowledgeEntity: p.knowledgeEntity,
            knowledgeRegion: p.knowledgeRegion,
            await:
              p.next === 'mood' &&
              !/(?:co tam u ciebie|jak tam|jak u ciebie|jak mija|jak nastroj|jak sie trzymasz|co u was|a u ciebie|co slychac|co u ciebie|jak nas troj)/.test(
                fold(text)
              )
                ? null
                : p.next,
            message: sent?.id,
            last: text,
          },
          p.next ? 60000 : 120000
        );
      if (p.intent === 'unknown' && !dedicated(c, m)) endFloor(c, m);
      return true;
    } catch {
      return false;
    } finally {
      busy.delete(k);
    }
  }
  return {
    message,
    observe,
    awaitingPity(m) {
      const c = config(),
        state = memory.get(m.channelId + ':' + m.author.id);
      return !!(c.brain && state?.version === c.version && state.await === 'pity');
    },
    forget(m) {
      const k = m.channelId + ':' + m.author.id,
        old = memory.get(k);
      memory.take(k);
      const c = config();
      if (old && hasFloor(c, m)) remember(m, k, { version: old.version, lastIntent: 'action' });
    },
    prune() {
      memory.prune();
      seen.prune();
      observed.prune();
      limits.prune();
      recent.prune();
      muted.prune();
      floor.prune();
      lastHuman.prune();
    },
    clear() {
      memory.items.clear();
      seen.items.clear();
      observed.items.clear();
      limits.items.clear();
      recent.items.clear();
      muted.items.clear();
      floor.items.clear();
      lastHuman.items.clear();
      queues.clear();
      jokeDeck.clear();
    },
  };
}
