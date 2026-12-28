import { randomBytes, randomInt } from 'node:crypto';
import {
  PermissionFlagsBits as P,
  ChannelType,
  MessageFlags,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  StringSelectMenuBuilder,
} from 'discord.js';
import { Expiring, requireThat } from './policy.js';
import { profileLookup } from './enka-profile.js';
import { offerUid, codesCard, eventsCard } from './genshin-tools.js';
import {
  makeParty,
  recruitment,
  changeParty,
  serializeParty,
  publishPartyReply,
  partyMessageMatches,
} from './genshin-community.js';
import { parseQuizText, handleQuizText, openQuiz } from './genshin-quiz-live.js';
import { genshinLocal } from './genshin.js';
import { streamState, discordVote } from './stream-studio.js';
import { recognize, character } from '../web/natural.js';
import { basicCard, buildCard, compareCard, embed, cleanName } from '../web/natural-cards.js';
import { enrichNews } from './genshin-news.js';
import { officialLinks } from '../web/genshin-channels.js';
import { createBrain } from './brain-live.js';

const quiet = { allowedMentions: { parse: [], repliedUser: false } };
const privateReply = { ...quiet, flags: MessageFlags.Ephemeral };
const row = (...components) => new ActionRowBuilder().addComponents(components);
const button = (id, label, style = ButtonStyle.Secondary) =>
  new ButtonBuilder().setStyle(style).setCustomId(id).setLabel(label);
const act = (id, label) => button('natural:' + id, label, ButtonStyle.Primary);
const link = (url, label) => new ButtonBuilder().setURL(url).setStyle(ButtonStyle.Link).setLabel(label);
const card = (data, ...components) => ({ ...quiet, embeds: [data], components });
const today = () => Math.floor(Date.now() / 86400000);
const challenges = [
  'Pokonajcie bossa bez używania potraw. Kto dobiera skład?',
  'Wybierzcie domenę i zamieńcie się rolami. Niech każdy zagra inną postacią niż zwykle.',
  'Zabierzcie na wyprawę tylko postacie czterogwiazdkowe.',
  'Wybierzcie jedną reakcję żywiołów i zbudujcie wokół niej drużynę.',
  'Ułóżcie drużynę z postaci z czterech różnych regionów.',
  'Przejdźcie domenę bez użycia wybuchów żywiołów.',
  'Zagrajcie postaciami, które najdłużej czekały na swoją kolej.',
];
export function canPost(channel) {
  return (
    channel?.type === ChannelType.GuildText &&
    !!channel.guild?.members.me &&
    !!channel
      .permissionsFor(channel.guild.members.me)
      ?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks, P.ReadMessageHistory])
  );
}
function room(config, id) {
  const key = Object.keys(config.channels).find((k) => id && config.channels[k] === id);
  return key && (key === 'stream' ? config.stream : config.genshin) ? key : null;
}
export function drawTeam(rows, pick = randomInt) {
  const names = [
    ...new Set(rows.filter((x) => x.element && x.name && !/^\d+$/.test(x.name)).map((x) => x.name)),
  ];
  requireThat(names.length >= 4, 503);
  return Array.from({ length: 4 }, () => names.splice(pick(names.length), 1)[0]);
}
function partyDetails(hit, text) {
  const region = text.toLowerCase().match(/\b(eu|europa|asia|azja|na serwerze ameryka|ameryka)\b/)?.[1];
  const world = text.toLowerCase().match(/\b(?:wl|poziom [śs]wiata) ?([0-9])\b/)?.[1];
  return {
    size: hit.size ?? 4,
    region: region
      ? { eu: 'eu', europa: 'eu', asia: 'asia', azja: 'asia', ameryka: 'na', 'na serwerze ameryka': 'na' }[
          region
        ]
      : undefined,
    world: world === undefined ? undefined : Number(world),
  };
}
function challengePayload(x) {
  return card(
    basicCard(
      { type: 'challenge' },
      { challenge: challenges[x.day % challenges.length], count: x.people.length }
    ),
    row(act('challenge:' + x.day, 'Gram / rezygnuję'))
  );
}
function pollPayload(p) {
  const body =
    '**' +
    cleanName(p.question) +
    '**\n' +
    p.options.map((x, j) => j + 1 + '. ' + cleanName(x) + '  ·  ' + p.counts[j]).join('\n') +
    '\n\nOdpowiedz na kartę numerem lub kliknij przycisk.';
  return card(
    basicCard({ type: 'poll' }, { poll: body }),
    row(...p.options.map((_, j) => act('vote:' + p.id + ':' + (j + 1), String(j + 1))))
  );
}
function controls(hit, token) {
  if (hit.type === 'pity' && hit.have < 90 && !hit.cap)
    return [
      row(
        act('cap:' + token + ':90', 'Postać'),
        ...(hit.have < 80 ? [act('cap:' + token + ':80', 'Broń')] : [])
      ),
    ];
  if (
    (hit.type === 'resin' && hit.goal > 0 && hit.goal <= 200 && hit.have === null) ||
    (hit.type === 'mora' && (hit.have === null || hit.goal === null))
  )
    return [row(act('fill:' + token, 'Uzupełnij'))];
  if (hit.type === 'profile' || hit.type === 'characters')
    return [row(button('malina-gs:profil', 'Mój profil'), button('malina-gs:build', 'Moje postacie'))];
  if (hit.type === 'redeem') return [row(link(officialLinks.redeem, 'Odbierz w HoYoverse'))];
  if (hit.type === 'team')
    return [row(act('reroll:' + token, 'Losuj ponownie'), button('malina-gs:druzyna', 'Własna lista'))];
  return [];
}
function buildPayload(p, c, token, own) {
  return card(
    buildCard(p, c),
    row(
      link('https://enka.network/u/' + p.uid, 'Profil'),
      ...(own ? [act('compare:' + token, 'Porównaj'), act('submit:' + token, 'Zgłoś na stream')] : [])
    )
  );
}
function selector(p, hit, token) {
  const n = hit.type === 'compare' ? 2 : 1;
  const options = p.showcase
    .filter((c) => c.id && c.name)
    .slice(0, 12)
    .map((c) => ({
      label: c.name.slice(0, 80),
      value: String(c.id),
      description: 'Poziom ' + (c.level ?? '—'),
    }));
  if (options.length < n)
    return card(
      embed('Wizytówka', 'Włącz publiczne szczegóły ' + (n === 2 ? 'co najmniej dwóch postaci.' : 'postaci.'))
    );
  return card(
    basicCard(hit),
    row(
      new StringSelectMenuBuilder()
        .setCustomId('natural:pick:' + token)
        .setMinValues(n)
        .setMaxValues(n)
        .setPlaceholder(n === 2 ? 'Wybierz dwie postacie' : 'Wybierz postać')
        .addOptions(options)
    )
  );
}
export function createNatural({ store, guild, config, lookup = profileLookup, allowed = canPost }) {
  const limits = new Expiring(10000),
    seen = new Expiring(10000),
    pending = new Expiring(2500);
  function ticket(m, data) {
    const token = randomBytes(10).toString('hex');
    pending.set(
      token,
      { ...data, user: m.author.id, channel: m.channelId, version: config().version },
      600000
    );
    return token;
  }
  const profileOf = (u) => store.get(guild, 'genshin-users', u)?.uid;
  const catalog = async (refresh = false) => (await lookup({ uid: '', refresh })).rows;
  async function findName(name, implicit = false) {
    const rows = await catalog().catch((e) => {
      if (implicit) return [];
      throw e;
    });
    const match = character(rows, name);
    if (match || implicit) return match;
    return character(await catalog(true), name);
  }
  async function flex(m, hit) {
    const own = profileOf(m.author.id),
      uid = hit.uid ?? own;
    // A possessive like "mój komputer" must never trigger a public profile lookup.
    if (hit.name && !(await findName(hit.name, hit.implicit))) {
      if (hit.implicit) return false;
      return m.reply(card(embed('Postać', 'Nie rozpoznaję tej nazwy. Sprawdź pisownię w grze.')));
    }
    if (!uid)
      return m.reply(
        card(
          embed('Wizytówka', 'Podaj UID i nazwę postaci albo zapisz swój UID prywatnie.'),
          row(button('malina-gs:uid', 'Zapisz mój UID'))
        )
      );
    const p = await lookup({ uid });
    const c = hit.name && character(p.showcase, hit.name);
    if (c) {
      const token = ticket(m, { uid, character: c.id });
      return m.reply(buildPayload(p, c, token, uid === own));
    }
    const type = hit.type === 'compare' ? 'compare' : 'flexList';
    return m.reply(selector(p, { type }, ticket(m, { uid, type, explicit: !!hit.uid })));
  }
  async function openShared(m, type) {
    return serializeParty('shared:' + guild + ':' + type, async () => {
      const poll = type === 'poll';
      let x = poll ? streamState(store, guild)?.poll : store.get(guild, 'natural-challenge', 'day');
      if (poll && !x?.active) return m.reply(card(basicCard({ type })));
      if (!poll && x?.day !== today()) x = { day: today(), people: [] };
      if (x.message && x.channel === m.channelId) {
        try {
          await m.channel.messages.fetch(x.message);
          return m.reply({
            ...quiet,
            content: 'https://discord.com/channels/' + guild + '/' + m.channelId + '/' + x.message,
          });
        } catch (e) {
          if (e.code !== 10008) throw e;
        }
      }
      const sent = await m.reply(poll ? pollPayload(x) : challengePayload(x));
      x.message = sent.id;
      x.channel = m.channelId;
      if (poll) {
        const s = streamState(store, guild);
        if (s?.poll?.id !== x.id || !s.poll.active) return;
        Object.assign(s.poll, { message: x.message, channel: x.channel });
        store.put(guild, 'stream-studio', 'session', s);
      } else store.put(guild, 'natural-challenge', 'day', x);
    });
  }
  async function vote(channel, user, id, index) {
    return serializeParty('shared:' + guild + ':poll', async () => {
      const current = streamState(store, guild)?.poll;
      requireThat(current?.id === id && current.active, 409);
      const p = discordVote(store, guild, user, index);
      if (p.message && p.channel === channel.id)
        await channel.messages.edit(p.message, pollPayload(p)).catch(() => {});
    });
  }
  async function dispatch(m, key, hit) {
    const { type } = hit;
    if (type === 'answer') return handleQuizText(m, store);
    if (type === 'uid') return offerUid(m, store, lookup);
    if (type === 'quiz') {
      const result = await openQuiz(m, store);
      if (result.existing) await m.reply({ ...quiet, content: result.content });
      return true;
    }
    if (type === 'vote') {
      await vote(m.channel, m.author.id, hit.poll, hit.index);
      await m.react('✅').catch(() => {});
      return true;
    }
    if (['poll', 'challenge'].includes(type)) return openShared(m, type);
    if (key === 'flex') return flex(m, hit);
    if (type === 'party') {
      const current = store
        .list(guild, 'genshin-parties', 500)
        .find((x) => x.data.owner === m.author.id && !x.data.closed && x.data.expires > Date.now());
      if (current) return false;
      const token = ticket(m, { hit, text: m.content.trim() });
      const posted = await m.reply(
        card(
          basicCard(hit, { text: cleanName(m.content) }),
          row(act('create:' + token, hit.kind === 'pomoc' ? 'Poproś o pomoc' : 'Otwórz rekrutację'))
        )
      );
      const confirmation = pending.get(token);
      if (confirmation && posted?.id) confirmation.message = posted.id;
      return posted;
    }
    if (type === 'codes' || key === 'nowosci') {
      const payload = type === 'codes' ? codesCard(store, guild) : eventsCard(store, guild, Date.now(), type);
      if (key === 'nowosci') await enrichNews(payload, type);
      delete payload.flags;
      return m.reply({ ...payload, ...quiet });
    }
    const info = {};
    if (type === 'element') info.person = await findName(hit.name);
    if (type === 'team') info.team = drawTeam(await catalog());
    if (type === 'ranking')
      info.ranking = store
        .genshinQuizRanking(guild)
        .map((x, i) => i + 1 + '. <@' + x.key + '>  ·  ' + x.score + ' pkt')
        .join('\n');
    const token = ['resin', 'mora', 'pity', 'team'].includes(type) ? ticket(m, { hit }) : null;
    return m.reply(card(basicCard(hit, info), ...controls(hit, token)));
  }
  const brain = createBrain({ guild, config, allowed, dispatch });
  async function message(m) {
    brain.observe(m);
    if (
      m.guildId !== guild ||
      !m.id ||
      !m.author?.id ||
      m.author.bot ||
      m.webhookId ||
      m.system ||
      m.author.system ||
      m.member?.isCommunicationDisabled?.() ||
      !m.content ||
      m.content.length > 240
    )
      return false;
    const key = room(config(), m.channelId);
    if (seen.get(m.id) || !allowed(m.channel)) return false;
    if (!key) return brain.message(m);
    const context = { reply: m.reference?.messageId };
    if (key === 'genshin')
      context.quizAnswer = parseQuizText(m, store.get(guild, 'genshin-quiz-live', 'daily'));
    if (
      context.quizAnswer &&
      !m.reference?.messageId &&
      brain.awaitingPity(m) &&
      /^[123]$/.test(m.content.trim())
    ) {
      // Don't spend a player's only daily quiz attempt on an ambiguous number.
      try {
        seen.set(m.id, true, 120000);
        limits.hit('ambiguous:' + m.author.id, 2, 30000);
        await m.reply({
          ...quiet,
          content:
            'Chodzi o quiz czy pity? Odpowiedz na kartę quizu albo napisz „mam ' +
            m.content.trim() +
            ' pity”.',
        });
        return true;
      } catch {
        return false;
      }
    }
    if (key === 'stream') context.poll = streamState(store, guild)?.poll;
    const hit = recognize(key, m.content, context);
    if (!hit) return brain.message(m);
    try {
      seen.set(m.id, true, 120000);
      limits.hit('user:' + m.author.id, 6, 30000);
      limits.hit('channel:' + m.channelId, hit.type === 'answer' || hit.type === 'vote' ? 80 : 14, 15000);
      if (!['answer', 'vote'].includes(hit.type)) limits.hit('burst:' + m.author.id, 2, 3500);
      const result = await dispatch(m, key, hit);
      if (result !== false) brain.forget(m);
      return result !== false;
    } catch (e) {
      if (e.status === 429 || e.code === 50013 || e.code === 10008) return false;
      if (['team', 'element', 'flex', 'compare', 'flexList'].includes(hit.type) && !e.code)
        await m.reply({ ...quiet, content: 'Nie mogę teraz pobrać danych z Enka.Network.' }).catch(() => {});
      return false;
    }
  }
  async function component(i) {
    if (i.guildId !== guild || !i.customId?.startsWith('natural:')) return false;
    const [, action, token, arg] = i.customId.split(':');
    try {
      const key = room(config(), i.channelId);
      requireThat(key && allowed(i.channel) && !i.user.bot && !i.member?.isCommunicationDisabled?.(), 403);
      limits.hit('click:' + i.user.id, 10, 20000);
      if (action === 'vote') {
        const p = streamState(store, guild)?.poll;
        requireThat(
          key === 'stream' &&
            p?.message === i.message.id &&
            p.channel === i.channelId &&
            p.active &&
            p.id === token,
          409
        );
        await i.deferUpdate();
        await vote(i.channel, i.user.id, token, Number(arg));
        return true;
      }
      if (action === 'challenge') {
        requireThat(key === 'genshin' && Number(token) === today(), 409);
        await i.deferUpdate();
        await serializeParty('shared:' + guild + ':challenge', async () => {
          const x = store.get(guild, 'natural-challenge', 'day');
          requireThat(x?.day === today() && x.message === i.message.id && x.channel === i.channelId, 409);
          x.people = x.people.includes(i.user.id)
            ? x.people.filter((id) => id !== i.user.id)
            : [...x.people, i.user.id];
          store.put(guild, 'natural-challenge', 'day', x);
          await i.editReply(challengePayload(x));
        });
        return true;
      }
      const t = pending.get(token);
      requireThat(t && t.version === config().version, 410);
      requireThat(t.user === i.user.id && t.channel === i.channelId, 403);
      if (action === 'create') {
        requireThat(
          t.hit?.kind === key && ['pomoc', 'coop'].includes(key) && t.message && t.message === i.message?.id,
          403
        );
        pending.take(token);
        await i.deferUpdate();
        const id = makeParty(
          store,
          guild,
          i.user.id,
          key,
          t.text,
          i.channelId,
          Date.now(),
          partyDetails(t.hit, t.text)
        );
        await publishPartyReply(i, store, recruitment(store, guild, id), i.message.id);
      } else if (action === 'cap') {
        requireThat(t.hit.type === 'pity' && ['80', '90'].includes(arg));
        await i.reply({ ...card(basicCard({ ...t.hit, cap: Number(arg) })), ...privateReply });
      } else if (action === 'fill') {
        const modal = new ModalBuilder()
          .setCustomId('natural:values:' + token)
          .setTitle(t.hit.type === 'resin' ? 'Żywica' : 'Mora');
        for (const [k, label] of [
          ['have', 'Ile masz?'],
          ['goal', 'Ile potrzebujesz?'],
        ])
          if (t.hit[k] === null)
            modal.addComponents(
              row(
                new TextInputBuilder()
                  .setCustomId(k)
                  .setStyle(TextInputStyle.Short)
                  .setLabel(label)
                  .setMaxLength(7)
                  .setRequired(true)
              )
            );
        await i.showModal(modal);
      } else if (action === 'values') {
        const h = { ...t.hit };
        requireThat(i.isModalSubmit() && ['resin', 'mora'].includes(h.type));
        for (const k of ['have', 'goal'])
          if (h[k] === null) {
            const v = i.fields.getTextInputValue(k).trim();
            requireThat(/^\d{1,7}$/.test(v));
            h[k] = Number(v);
          }
        await i.reply({ ...card(basicCard(h)), ...privateReply });
      } else if (action === 'reroll') {
        requireThat(t.hit.type === 'team');
        limits.hit('roll:' + i.user.id, 3, 20000);
        await i.deferUpdate();
        await i.editReply(
          card(basicCard(t.hit, { team: drawTeam(await catalog()) }), ...controls(t.hit, token))
        );
      } else {
        requireThat(key === 'flex' && t.uid && (t.explicit || profileOf(i.user.id) === t.uid), 403);
        if (action === 'submit') {
          requireThat(t.character && profileOf(i.user.id) === t.uid, 403);
          await i.deferReply({ flags: MessageFlags.Ephemeral });
          const p = await lookup({ uid: t.uid });
          const c = p.showcase.find((x) => x.id === t.character);
          requireThat(c && profileOf(i.user.id) === t.uid, 409);
          genshinLocal(store, guild, i.user.id, 'kolejka', 'FLEX · ' + cleanName(c.name));
          await i.editReply({
            ...quiet,
            content:
              'Zgłoszono ' +
              cleanName(c.name) +
              '. UID zobaczy obsługa streamu. Wycofasz zgłoszenie przez /genshin anuluj.',
          });
        } else if (action === 'compare') {
          requireThat(t.character && profileOf(i.user.id) === t.uid, 403);
          await i.deferReply({ flags: MessageFlags.Ephemeral });
          const p = await lookup({ uid: t.uid });
          const next = ticket(
            { author: i.user, channelId: i.channelId },
            { uid: t.uid, type: 'compare', private: true }
          );
          await i.editReply(selector(p, { type: 'compare' }, next));
        } else {
          requireThat(
            action === 'pick' && i.isStringSelectMenu() && ['compare', 'flexList'].includes(t.type)
          );
          const n = t.type === 'compare' ? 2 : 1;
          requireThat(i.values.length === n && new Set(i.values).size === n);
          await i.deferUpdate();
          const p = await lookup({ uid: t.uid });
          const selected = i.values.map((id) => p.showcase.find((c) => String(c.id) === id));
          requireThat(selected.every(Boolean) && (t.explicit || profileOf(i.user.id) === t.uid), 409);
          const fresh = ticket(
            { author: i.user, channelId: i.channelId },
            { uid: t.uid, character: selected[0].id }
          );
          await i.editReply(
            n === 2
              ? card(compareCard(...selected))
              : buildPayload(p, selected[0], fresh, profileOf(i.user.id) === t.uid)
          );
          pending.take(token);
        }
      }
    } catch (e) {
      const content =
        {
          403: 'Ta czynność jest dostępna tylko dla autora w odpowiednim kanale.',
          409: 'Karta jest już zamknięta lub masz aktywne zgłoszenie.',
          410: 'Ten wybór wygasł. Wyślij zapytanie ponownie.',
          429: 'Zwolnij na chwilę.',
        }[e.status] ?? 'Nie udało się wykonać tej czynności. Sprawdź dane i spróbuj ponownie.';
      if (i.deferred && ['submit', 'compare'].includes(action))
        await i.editReply({ content }).catch(() => {});
      else if (i.deferred || i.replied) await i.followUp({ ...privateReply, content }).catch(() => {});
      else await i.reply({ ...privateReply, content }).catch(() => {});
    }
    return true;
  }
  async function reaction(reaction, user) {
    const m = reaction.message;
    if (
      m.guildId !== guild ||
      user.bot ||
      user.partial ||
      !user.id ||
      reaction.emoji.name !== '🎮' ||
      !allowed(m.channel)
    )
      return false;
    const key = room(config(), m.channelId);
    if (!['coop', 'pomoc'].includes(key)) return false;
    limits.hit('react:' + user.id, 5, 30000);
    const item = store
      .list(guild, 'genshin-parties', 500)
      .find((x) => x.data.kind === key && x.data.message === m.id && x.data.channel === m.channelId);
    if (!item) return false;
    return serializeParty(item.key, async () => {
      const current = store.get(guild, 'genshin-parties', item.key);
      if (!partyMessageMatches(current, m.channelId, m.id)) return false;
      const now = Date.now();
      if (current.closed || current.expires <= now) {
        await m.channel.messages.edit(m.id, recruitment(store, guild, item.key, now));
        return true;
      }
      if (current.members.includes(user.id)) return false;
      const payload = changeParty(store, guild, user.id, 'join', item.key, m.channelId, now);
      await m.channel.messages.edit(m.id, payload);
      return true;
    });
  }
  async function refreshPoll(client) {
    await serializeParty('shared:' + guild + ':poll', async () => {
      const p = streamState(store, guild)?.poll;
      if (!p?.message || !p.channel || room(config(), p.channel) !== 'stream') return;
      const channel = client.channels.cache.get(p.channel);
      if (!channel || channel.guildId !== guild || !allowed(channel)) return;
      const payload = pollPayload(p);
      if (!p.active) {
        payload.components = [];
        payload.embeds[0].description =
          payload.embeds[0].description.split('\n\nOdpowiedz')[0] + '\n\nGłosowanie zakończone.';
      }
      await channel.messages.edit(p.message, payload);
    });
  }
  const timer = setInterval(() => {
    pending.prune();
    seen.prune();
    limits.prune();
    brain.prune();
  }, 60000);
  timer.unref();
  return {
    observe: brain.observe,
    message,
    component,
    reaction,
    refreshPoll,
    close: () => {
      clearInterval(timer);
      brain.clear();
    },
  };
}
