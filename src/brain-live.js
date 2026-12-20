import { Expiring } from './policy.js';
import { address, planDialogue, chooseReply } from '../web/brain.js';
import { helpPlan, helpAnswer } from '../web/brain-help.js';
const quiet = { allowedMentions: { parse: [], repliedUser: false } };
export function createBrain({ guild, config, allowed, dispatch, random = Math.random }) {
  const memory = new Expiring(1000),
    seen = new Expiring(3000),
    limits = new Expiring(3000),
    busy = new Set(),
    recent = new Expiring(500);
  const channelFor = (c) => c.brainChannel || c.channels.genshin;
  async function message(m) {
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
    const a = address(m.content, m.client?.user?.id);
    const reply = !!old?.message && m.reference?.messageId === old.message;
    const mapped = Object.keys(c.channels).find((k) => c.channels[k] && c.channels[k] === m.channelId);
    const room = mapped && (mapped === 'stream' ? c.stream : c.genshin) ? mapped : null;
    const chat = m.channelId === channelFor(c) && (!mapped || room);
    if (!room && !chat) return false;
    let help = helpPlan(a.text, {
      room: room ?? 'chat',
      direct: a.direct,
      previous: old?.helpTopic,
      reply,
    });
    // A reply to an existing Malina card can ask how it works, even if the
    // card wasn't created by Brain. Verify its author; don't read histories.
    if (
      !help &&
      !a.direct &&
      m.reference?.messageId &&
      (!m.reference.channelId || m.reference.channelId === m.channelId) &&
      m.client?.user?.id
    ) {
      const candidate = helpPlan(a.text, { room: room ?? 'chat', direct: true });
      if (candidate) {
        try {
          limits.hit('reference:' + k, 4, 30000);
          const author =
            m.mentions?.repliedUser?.id ??
            (typeof m.fetchReference === 'function' ? (await m.fetchReference()).author?.id : null);
          if (author === m.client.user.id) help = candidate;
        } catch {}
      }
    }
    const stopHelp =
      !!old?.helpTopic &&
      /^(?:nie (?:pisz|odpisuj|odpowiadaj)|przestan (?:pisac|odpisywac|odpowiadac)|daj spokoj|zostaw mnie)[!. ]*$/i.test(
        a.text
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
      );
    if (stopHelp) {
      memory.take(k);
      return true;
    }
    // Outside the designated conversation room, answer only questions about the bot.
    if (!help && !chat) return false;
    const key = room === 'genshin' ? 'genshin' : 'chat';
    // A short answer is accepted only when we just asked a specific question.
    const follow =
      old?.await &&
      old.await !== 'help' &&
      (old.await === 'pity'
        ? /^(?:mam )?\d{1,2}(?: pity)?$/i
        : /^(?:quiz|dru[zż]yn[aeę]|team|wyzwanie|dawaj quiz)$/i
      ).test(m.content.trim());
    if (!help && !a.direct && !reply && !follow) return false;
    if (busy.has(k)) return false;
    seen.set(m.id, true, 120000);
    busy.add(k);
    try {
      limits.hit('u:' + k, 5, 60000);
      limits.hit('c:' + m.channelId, 12, 60000);
      if (help) {
        const recentKey = m.channelId + ':help:' + help.topic + ':' + help.facet;
        const used = recent.get(recentKey) ?? [];
        const result = helpAnswer(help, { channels: c.channels, recent: [...used, old?.last], random });
        let text = result.text;
        if (result.channel !== room) {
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
        memory.set(
          k,
          { version: c.version, await: 'help', helpTopic: help.topic, message: sent?.id, last: result.text },
          120000
        );
        return true;
      }
      const p = planDialogue(a.text, old ?? {}, key);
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
          memory.set(k, { version: c.version, message: sent?.id, last: 'przekierowanie' }, 120000);
          return true;
        }
        memory.take(k);
        return (await dispatch(m, key, p.action)) !== false;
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
      if (p.intent === 'stop') memory.take(k);
      else
        memory.set(
          k,
          { version: c.version, await: p.next, message: sent?.id, last: text },
          p.next ? 60000 : 120000
        );
      return true;
    } catch {
      return false;
    } finally {
      busy.delete(k);
    }
  }
  return {
    message,
    forget(m) {
      memory.take(m.channelId + ':' + m.author.id);
    },
    prune() {
      memory.prune();
      seen.prune();
      limits.prune();
      recent.prune();
    },
    clear() {
      memory.items.clear();
      seen.items.clear();
      limits.items.clear();
      recent.items.clear();
    },
  };
}
