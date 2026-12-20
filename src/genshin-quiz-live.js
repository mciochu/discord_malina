import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags } from 'discord.js';
import { questionForDay, genshinLocal } from './genshin.js';
import { communityGuild, roomByKey } from '../web/genshin-channels.js';
import { requireThat } from './policy.js';

import { choice } from '../web/natural.js';
const quizChannel = () => roomByKey('genshin').id;
const ns = 'genshin-quiz-live',
  key = 'daily';
const queue = new Map();
const dayOf = (now) => Math.floor(now / 86400000);
const privateFlags = { flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } };
const current = (store, g) => store.get(g, ns, key);
export function inQuizChannel(g, c) {
  return g === communityGuild && !!c && c === quizChannel();
}
function serial(g, fn) {
  const previous = queue.get(g) || Promise.resolve();
  const next = previous.catch(() => {}).then(fn);
  queue.set(g, next);
  return next.finally(() => {
    if (queue.get(g) === next) queue.delete(g);
  });
}
function btn(id, label, style = ButtonStyle.Secondary) {
  return new ButtonBuilder()
    .setCustomId('malina-gs:quiz-' + id)
    .setLabel(label)
    .setStyle(style);
}
const row = (...buttons) => new ActionRowBuilder().addComponents(buttons);
export function quizCard(state, now = Date.now()) {
  const q = questionForDay(state.day),
    closed = state.day !== dayOf(now);
  const people = state.participants
    .slice(-8)
    .reverse()
    .map((u) => '<@' + u + '>')
    .join(' • ');
  return {
    embeds: [
      {
        title: '✦ Quiz dnia  ·  ' + (q[3] ?? (q[0].includes('reakcj') ? 'Średni' : 'Łatwy')),
        description:
          '**' +
          q[0] +
          '**\n\n' +
          q[1].map((x, i) => '**' + (i + 1) + '.** ' + x).join('\n') +
          '\n\n' +
          (closed
            ? 'Ta runda jest zakończona.'
            : 'Przez 15 min wpisz numer, literę lub treść odpowiedzi. Potem odpowiedz na kartę lub kliknij przycisk.'),
        color: 0xb64056,
        fields: [
          {
            name: 'Uczestnicy • ' + state.participants.length,
            value: people || 'Czekamy na pierwszego podróżnika.',
          },
          {
            name: 'Zasady',
            value: 'Jedna próba dziennie. Wynik zobaczysz tylko Ty.',
          },
        ],
        footer: {
          text:
            'Malina • wspólna runda • ' + new Date(state.day * 86400000).toISOString().slice(0, 10) + ' UTC',
        },
      },
    ],
    components: [
      row(
        ...q[1].map((x, i) =>
          btn('answer:' + state.day + ':' + (i + 1), i + 1 + '. ' + x, ButtonStyle.Primary).setDisabled(
            closed
          )
        )
      ),
      row(btn('result:' + state.day, 'Mój wynik'), btn('ranking', 'Ranking')),
    ],
    allowedMentions: { parse: [] },
  };
}
export function parseQuizText(message, state, now = Date.now()) {
  if (
    !message ||
    message.author?.bot ||
    message.webhookId ||
    message.system ||
    !inQuizChannel(message.guildId, message.channelId) ||
    !state?.message ||
    state.channel !== message.channelId ||
    state.day !== dayOf(now)
  )
    return null;
  const match = String(message.content ?? '')
    .trim()
    .match(/^([123abc])$/i);
  const named = choice(message.content, questionForDay(state.day)[1]);
  if (!match && !named) return null;
  const reply = message.reference?.messageId;
  if (reply ? reply !== state.message : now > state.created + 15 * 60000) return null;
  if (named) return named;
  const value = match[1].toLowerCase();
  return 'abc'.includes(value) ? 'abc'.indexOf(value) + 1 : Number(value);
}
export function submitQuiz(store, g, u, state, answer, now = Date.now()) {
  requireThat(state?.day === dayOf(now) && [1, 2, 3].includes(answer), 409);
  return store.atomic(() => {
    const before = store.get(g, 'genshin-quiz', u);
    if (before?.day === state.day)
      return { duplicate: true, text: 'Dzisiaj już odpowiadałeś. Kliknij Mój wynik.', state };
    const text = genshinLocal(store, g, u, 'odpowiedz', String(answer), now);
    const updated = { ...state, participants: [...new Set([...state.participants, u])] };
    store.put(g, ns, key, updated);
    return { duplicate: false, text, state: updated };
  });
}
async function refresh(channel, state) {
  if (state.message) await channel.messages.edit(state.message, quizCard(state));
}
export async function openQuiz(i, store, now = Date.now()) {
  if (!inQuizChannel(i.guildId, i.channelId)) {
    return {
      ...privateFlags,
      content: quizChannel()
        ? 'Quiz znajdziesz na <#' + quizChannel() + '>.'
        : 'Nie przypisano kanału quizu.',
    };
  }
  return serial(i.guildId, async () => {
    let state = current(store, i.guildId);
    if (state && state.channel !== i.channelId)
      state = { ...state, channel: i.channelId, message: null, created: now };
    if (state?.day === dayOf(now) && state.message) {
      try {
        await i.channel.messages.fetch(state.message);
        return {
          ...privateFlags,
          ...(i.author ? { existing: true } : {}),
          content:
            'Quiz już trwa: https://discord.com/channels/' +
            i.guildId +
            '/' +
            i.channelId +
            '/' +
            state.message,
        };
      } catch (e) {
        if (e.code !== 10008) throw e;
      }
    }
    if (state?.message && state.day !== dayOf(now)) {
      await i.channel.messages.edit(state.message, quizCard(state, now)).catch(() => {});
    }
    state =
      state?.day === dayOf(now)
        ? { ...state, message: null }
        : { day: dayOf(now), channel: i.channelId, message: null, created: now, participants: [] };
    const message = await i.channel.send({
      ...quizCard(state, now),
      nonce: 'gs-quiz-' + state.day,
      enforceNonce: true,
    });
    state.message = message.id;
    store.put(i.guildId, ns, key, state);
    return {
      ...privateFlags,
      content:
        'Quiz jest gotowy! Kliknij odpowiedź lub wpisz 1, 2 albo 3. https://discord.com/channels/' +
        i.guildId +
        '/' +
        i.channelId +
        '/' +
        message.id,
    };
  });
}
export async function answerSlash(i, store, answer) {
  if (!inQuizChannel(i.guildId, i.channelId)) return null;
  return serial(i.guildId, async () => {
    const state = current(store, i.guildId);
    if (!state || state.channel !== i.channelId || state.day !== dayOf(Date.now())) return null;
    const result = submitQuiz(store, i.guildId, i.user.id, state, answer);
    if (!result.duplicate) await refresh(i.channel, result.state).catch(() => {});
    return { ...privateFlags, content: result.text };
  });
}
export async function handleQuizComponent(i, store) {
  const id = i.customId?.match(/^malina-gs:quiz-(answer:(\d+):([123])|result:(\d+)|ranking)$/);
  if (!id) return false;
  try {
    requireThat(inQuizChannel(i.guildId, i.channelId), 403);
    const s = current(store, i.guildId);
    if (id[1] === 'ranking') {
      const ranking = store.genshinQuizRanking(i.guildId);
      await i.reply({
        ...privateFlags,
        embeds: [
          {
            title: '✦ Ranking quizu',
            description:
              ranking.map((x, j) => j + 1 + '. <@' + x.key + '> — ' + x.score + ' pkt').join('\n') ||
              'Brak wyników.',
            color: 0xb64056,
          },
        ],
      });
      return true;
    }
    if (id[4]) {
      const day = Number(id[4]),
        x = store.get(i.guildId, 'genshin-quiz', i.user.id);
      await i.reply({
        ...privateFlags,
        content:
          x?.day === day
            ? 'Twój wynik: ' +
              (x.lastCorrect === true
                ? '✅ Poprawna odpowiedź'
                : x.lastCorrect === false
                  ? '❌ Niepoprawna odpowiedź'
                  : 'odpowiedź zapisana') +
              ' • Łącznie ' +
              x.score +
              ' pkt.'
            : 'Nie masz zapisanej odpowiedzi w tej rundzie.',
      });
      return true;
    }
    requireThat(s?.message === i.message?.id && s.day === Number(id[2]) && s.day === dayOf(Date.now()), 409);
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    const result = await serial(i.guildId, async () => {
      const state = current(store, i.guildId);
      requireThat(state?.message === i.message.id && state.day === Number(id[2]), 409);
      const answer = submitQuiz(store, i.guildId, i.user.id, state, Number(id[3]));
      if (!answer.duplicate) await refresh(i.channel, answer.state).catch(() => {});
      return answer;
    });
    await i.editReply({ content: result.text, allowedMentions: { parse: [] } });
  } catch {
    const content = 'Ta runda jest już zamknięta lub niedostępna. Otwórz aktualny Quiz dnia.';
    if (i.deferred) await i.editReply(content).catch(() => {});
    else if (!i.replied) await i.reply({ ...privateFlags, content }).catch(() => {});
  }
  return true;
}
export async function handleQuizText(message, store) {
  if (!inQuizChannel(message.guildId, message.channelId)) return false;
  const s = current(store, message.guildId),
    n = parseQuizText(message, s);
  if (!n) return false;
  return serial(message.guildId, async () => {
    const state = current(store, message.guildId),
      answer = parseQuizText(message, state);
    if (!answer) return false;
    const result = submitQuiz(store, message.guildId, message.author.id, state, answer);
    if (!result.duplicate) {
      await refresh(message.channel, result.state).catch(() => {});
      await message.react('📝').catch(() => {});
    }
    return true;
  });
}
export async function forgetQuizParticipant(i, store) {
  if (i.guildId !== communityGuild) return;
  await serial(i.guildId, async () => {
    const s = current(store, i.guildId);
    if (!s?.participants.includes(i.user.id)) return;
    const state = { ...s, participants: s.participants.filter((u) => u !== i.user.id) };
    store.put(i.guildId, ns, key, state);
    const channel = await i.client.channels.fetch(state.channel).catch(() => null);
    if (channel?.guildId === i.guildId) await refresh(channel, state).catch(() => {});
  });
}
