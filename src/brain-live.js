import { Expiring } from './policy.js';
import { address, planDialogue, chooseReply } from '../web/brain.js';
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
      m.channelId !== channelFor(c) ||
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
    const key = m.channelId === c.channels.genshin && c.genshin ? 'genshin' : 'chat';
    // A short answer is accepted only when we just asked a specific question.
    const follow =
      old?.await &&
      (old.await === 'pity'
        ? /^(?:mam )?\d{1,2}(?: pity)?$/i
        : /^(?:quiz|dru[zż]yn[aeę]|team|wyzwanie|dawaj quiz)$/i
      ).test(m.content.trim());
    if (!a.direct && !reply && !follow) return false;
    if (busy.has(k)) return false;
    seen.set(m.id, true, 120000);
    busy.add(k);
    try {
      limits.hit('u:' + k, 5, 60000);
      limits.hit('c:' + m.channelId, 12, 60000);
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
