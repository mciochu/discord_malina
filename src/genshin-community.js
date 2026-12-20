import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  StringSelectMenuBuilder,
  MessageFlags,
} from 'discord.js';
import { randomBytes } from 'node:crypto';
import { Expiring, requireThat } from './policy.js';
import { rooms, roomFor, officialLinks } from '../web/genshin-channels.js';
import { runGenshin } from './genshin.js';
import { profileLookup } from './enka-profile.js';
import { openQuiz, answerSlash, handleQuizComponent, forgetQuizParticipant } from './genshin-quiz-live.js';
const limits = new Expiring(10000),
  privateReply = { flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } };
const prefix = 'malina-gs:';
const updating = new Set();
const button = (key, label, style = ButtonStyle.Secondary) =>
  new ButtonBuilder()
    .setCustomId(prefix + key)
    .setLabel(label)
    .setStyle(style);
const link = (url, label) => new ButtonBuilder().setStyle(ButtonStyle.Link).setURL(url).setLabel(label);
const row = (...components) => new ActionRowBuilder().addComponents(components);
const embed = (title, description) => ({ title, description, color: 0xb64056 });
export function guide(room) {
  return {
    embeds: [
      {
        ...embed('✦ ' + room.title, room.body),
        footer: { text: 'Malina • Centrum Genshin • przewodnik v1' },
      },
    ],
    components: Array.from({ length: Math.ceil(room.buttons.length / 5) }, (_, i) =>
      row(
        ...room.buttons
          .slice(i * 5, i * 5 + 5)
          .map(([key, label]) =>
            key === 'redeem'
              ? link(officialLinks.redeem, label)
              : button(key, label, key === 'quiz' ? ButtonStyle.Primary : ButtonStyle.Secondary)
          )
      )
    ),
    allowedMentions: { parse: [] },
  };
}
const generic = {
  title: 'Centrum Genshin',
  body: 'Wybierz funkcję lub wpisz /genshin komendy. Publiczne karty są dostępne tylko w odpowiednich kanałach.',
  buttons: [
    ['uid', 'Zapisz UID'],
    ['profil', 'Mój profil'],
    ['komendy', 'Komendy'],
    ['quiz', 'Quiz'],
  ],
};
export function menu(i) {
  return guide(roomFor(i.guildId, i.channelId) || generic);
}
export function recruitment(store, g, id, now = Date.now()) {
  const x = store.get(g, 'genshin-parties', id);
  requireThat(x, 404);
  const closed = x.closed || x.expires <= now;
  return {
    embeds: [
      {
        ...embed(x.kind === 'pomoc' ? '✦ Prośba o pomoc' : '✦ Drużyna podróżników', x.description),
        fields: [
          { name: 'Gospodarz', value: '<@' + x.owner + '>' },
          {
            name: 'Uczestnicy ' + x.members.length + '/4',
            value: x.members.map((u) => '<@' + u + '>').join('\n'),
          },
          {
            name: 'Stan',
            value: closed
              ? 'Zamknięta'
              : x.members.length >= 4
                ? 'Komplet'
                : 'Otwarta • do <t:' + Math.floor(x.expires / 1000) + ':R>',
          },
        ],
      },
    ],
    components: [
      row(
        button('join:' + id, 'Dołącz', ButtonStyle.Success).setDisabled(!!closed || x.members.length >= 4),
        button('leave:' + id, 'Opuść').setDisabled(!!closed),
        button('close:' + id, 'Zamknij', ButtonStyle.Danger).setDisabled(!!closed)
      ),
    ],
    allowedMentions: { parse: [] },
  };
}
export function makeParty(store, g, u, kind, desc, channel, now = Date.now()) {
  requireThat(
    ['coop', 'pomoc'].includes(kind) && typeof desc === 'string' && desc.trim() && desc.length <= 160
  );
  requireThat(store.get(g, 'genshin-users', u)?.uid, 400);
  for (const x of store.list(g, 'genshin-parties', 500)) {
    if (x.data.expires <= now) store.remove(g, 'genshin-parties', x.key);
    else requireThat(x.data.owner !== u || x.data.closed, 409);
  }
  const id = randomBytes(9).toString('hex');
  store.put(
    g,
    'genshin-parties',
    id,
    {
      owner: u,
      kind,
      description: desc.trim(),
      channel,
      members: [u],
      expires: now + 21600000,
      closed: false,
    },
    500
  );
  return id;
}
export function changeParty(store, g, u, action, id, channel, now = Date.now()) {
  const x = store.get(g, 'genshin-parties', id);
  requireThat(x && x.channel === channel && !x.closed && x.expires > now, 409);
  if (action === 'join') {
    requireThat(x.members.includes(u) || x.members.length < 4, 409);
    if (!x.members.includes(u)) x.members.push(u);
  } else if (action === 'leave') {
    requireThat(u !== x.owner, 403);
    x.members = x.members.filter((m) => m !== u);
  } else {
    requireThat(action === 'close' && x.owner === u, 403);
    x.closed = true;
  }
  store.put(g, 'genshin-parties', id, x, 500);
  return recruitment(store, g, id, now);
}
export async function closeOwnParties(store, g, u, edit = async () => {}) {
  for (const x of store.list(g, 'genshin-parties', 500)) {
    const own = x.data.owner === u,
      member = x.data.members.includes(u);
    if (!own && !member) continue;
    const next = own
      ? { ...x.data, closed: true }
      : { ...x.data, members: x.data.members.filter((m) => m !== u) };
    store.put(g, 'genshin-parties', x.key, next, 500);
    if (x.data.message)
      await edit(
        x.data.channel,
        x.data.message,
        own
          ? {
              embeds: [embed('Rekrutacja zakończona', 'Gospodarz wycofał zgłoszenie.')],
              components: [],
              allowedMentions: { parse: [] },
            }
          : recruitment(store, g, x.key)
      ).catch(() => {});
    if (own) store.remove(g, 'genshin-parties', x.key);
  }
}
const fields = {
  uid: ['UID (9 lub 10 cyfr)', 10],
  flex: ['Nazwa postaci (angielska lub ID)', 80],
  coop: ['Cel, region i poziom świata', 160],
  pomoc: ['Opisz problem, region i poziom świata', 160],
  kolejka: ['Co mamy ocenić na streamie?', 160],
  resin: ['Aktualna żywica (0–200)', 3],
  druzyna: ['Nazwy postaci oddzielone przecinkiem (min. 4)', 900],
  postac: ['Nazwa postaci, żywioł lub broń', 80],
};
const calculators = {
  pity: [
    ['losowania', 'Losowania od ostatniej nagrody', 3],
    ['prog', 'Próg gwarantowanej rzadkości', 3],
    ['gwarancja', 'Gwarancja celu? tak / nie', 3],
  ],
  materialy: [
    ['nazwa', 'Nazwa materiału', 80],
    ['masz', 'Posiadana ilość', 7],
    ['potrzebujesz', 'Wymagana ilość', 7],
  ],
};
const args = (data) => ({
  getString: (k) => data[k] ?? null,
  getInteger: (k) => data[k] ?? null,
  getBoolean: (k) => data[k] ?? null,
});
const news = () => ({
  embeds: [
    embed(
      'Oficjalne źródła',
      'Aktualne komunikaty sprawdzisz bezpośrednio u wydawcy. Nie pobieramy automatycznie newsów ani banerów.'
    ),
  ],
  components: [row(link(officialLinks.news, 'Genshin — wiadomości'), link(officialLinks.hoyolab, 'HoYoLAB'))],
});
export async function communityAction(i, store, action, options = i.options) {
  if (action === 'quiz') return openQuiz(i, store);
  if (action === 'odpowiedz') return answerSlash(i, store, options.getInteger('numer', true));
  if (action === 'usun') await forgetQuizParticipant(i, store);
  if (action === 'menu') return { ...menu(i), ...privateReply };
  if (action === 'nowosci') return { ...news(), ...privateReply };
  const room = roomFor(i.guildId, i.channelId);
  if (action === 'flex') {
    requireThat(room?.key === 'flex', 403);
    const own = store.get(i.guildId, 'genshin-users', i.user.id)?.uid;
    requireThat(own, 400);
    const p = await profileLookup({ uid: own });
    const name = options.getString('postac', true)?.trim().toLowerCase();
    const c = p.showcase.find((a) => String(a.id) === name || a.name.toLowerCase() === name);
    if (!c)
      return {
        embeds: [
          embed('Nie znaleziono buildu', 'Włącz publiczne szczegóły wizytówki i sprawdź nazwę postaci.'),
        ],
        allowedMentions: { parse: [] },
      };
    const card = {
      ...embed(
        '✦ ' + c.name + ' • poziom ' + (c.level ?? '—'),
        p.nickname + ' • AR ' + (p.ar ?? '—') + ' • publiczna wizytówka'
      ),
      fields: [
        { name: 'CR / CD', value: c.crit + '% / ' + c.damage + '%', inline: true },
        { name: 'ER', value: c.er + '%', inline: true },
        { name: 'ATK / EM', value: c.atk + ' / ' + c.em, inline: true },
        {
          name: 'Wyposażenie',
          value:
            c.equipment
              .map(
                (e) =>
                  e.name +
                  ' • lvl ' +
                  (e.level ?? '—') +
                  '\n' +
                  e.stats.map((x) => x.name + ' ' + x.value).join(' / ')
              )
              .join('\n')
              .slice(0, 1024) || 'Brak publicznych danych',
        },
      ],
      footer: { text: 'Źródło: Enka.Network • udostępnione przez gracza' },
    };
    if (c.icon && /^UI_AvatarIcon_[A-Za-z0-9_]+$/.test(c.icon))
      card.thumbnail = { url: 'https://enka.network/ui/' + c.icon + '.png' };
    return {
      embeds: [card],
      components: [row(link('https://enka.network/u/' + own, 'Pełny profil'))],
      allowedMentions: { parse: [] },
    };
  }
  if (['coop', 'pomoc'].includes(action) && options.getString('opis') && room?.key === action) {
    const id = makeParty(store, i.guildId, i.user.id, action, options.getString('opis'), i.channelId);
    return recruitment(store, i.guildId, id);
  }
  if (['coop', 'pomoc'].includes(action) && !options.getString('opis')) {
    const rows = store
      .list(i.guildId, 'genshin-parties', 500)
      .filter((x) => x.data.kind === action && !x.data.closed && x.data.expires > Date.now());
    const text = rows
      .slice(0, 12)
      .map((x) => x.data.members.length + '/4 • <#' + x.data.channel + '> • ' + x.data.description)
      .join('\n');
    const previous = await runGenshin({ ...i, options }, store, action);
    return {
      ...privateReply,
      embeds: [
        embed('Aktywne zgłoszenia', ((text || 'Brak otwartych kart.') + '\n\n' + previous).slice(0, 4000)),
      ],
    };
  }
  if (['usun', 'anuluj'].includes(action))
    await closeOwnParties(store, i.guildId, i.user.id, async (channel, message, payload) => {
      const c = await i.client.channels.fetch(channel);
      if (c?.guildId === i.guildId) await c.messages.edit(message, payload);
    });
  return null;
}
export async function handleCommunityComponent(i, store) {
  if (!i.customId?.startsWith(prefix)) return false;
  if (await handleQuizComponent(i, store)) return true;
  try {
    limits.hit(i.guildId + ':' + i.user.id, 10);
    const code = i.customId.slice(prefix.length),
      [action, id] = code.split(':');
    if (i.isButton() && ['join', 'leave', 'close'].includes(action)) {
      const x = store.get(i.guildId, 'genshin-parties', id);
      requireThat(x?.message === i.message.id, 403);
      requireThat(!updating.has(id), 409);
      updating.add(id);
      try {
        await i.deferUpdate();
        await i.editReply(changeParty(store, i.guildId, i.user.id, action, id, i.channelId));
      } finally {
        updating.delete(id);
      }
      return true;
    }
    if (i.isButton() && action === 'flex' && roomFor(i.guildId, i.channelId)?.key === 'flex') {
      const uid = store.get(i.guildId, 'genshin-users', i.user.id)?.uid;
      requireThat(uid);
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const p = await profileLookup({ uid });
      const choices = p.showcase
        .filter((a) => a.id && a.name)
        .slice(0, 25)
        .map((a) => ({
          label: a.name.slice(0, 100),
          value: String(a.id),
          description: ('Poziom ' + (a.level ?? '—')).slice(0, 100),
        }));
      if (!choices.length) {
        await i.editReply({ content: 'Nie masz publicznych postaci. Włącz szczegóły wizytówki w grze.' });
        return true;
      }
      await i.editReply({
        content: 'Wybierz postać, aby opublikować jej kartę na tym kanale.',
        components: [
          row(
            new StringSelectMenuBuilder()
              .setCustomId(prefix + 'flex-select:' + i.user.id)
              .setPlaceholder('Wybierz postać do pokazania')
              .addOptions(choices)
          ),
        ],
      });
      return true;
    }
    if (i.isStringSelectMenu?.() && action === 'flex-select') {
      requireThat(
        id === i.user.id && roomFor(i.guildId, i.channelId)?.key === 'flex' && i.values.length === 1,
        403
      );
      await i.deferReply({});
      const result = await communityAction(i, store, 'flex', args({ postac: i.values[0] }));
      await i.editReply(result);
      return true;
    }
    if (i.isButton() && calculators[action]) {
      await i.showModal(
        new ModalBuilder()
          .setCustomId(prefix + 'calc:' + action)
          .setTitle('Genshin • ' + action)
          .addComponents(
            calculators[action].map(([key, label, max]) =>
              row(
                new TextInputBuilder()
                  .setCustomId(key)
                  .setLabel(label)
                  .setStyle(TextInputStyle.Short)
                  .setMaxLength(max)
                  .setRequired(true)
              )
            )
          )
      );
      return true;
    }
    if (i.isButton() && fields[action]) {
      const [label, max] = fields[action];
      const input = new TextInputBuilder()
        .setCustomId('value')
        .setLabel(label)
        .setStyle(max > 80 ? TextInputStyle.Paragraph : TextInputStyle.Short)
        .setMaxLength(max)
        .setRequired(true);
      await i.showModal(
        new ModalBuilder()
          .setCustomId(prefix + 'form:' + action)
          .setTitle('Genshin • ' + action)
          .addComponents(row(input))
      );
      return true;
    }
    let act = action,
      data = {};
    if (i.isModalSubmit() && action === 'calc') {
      requireThat(calculators[id], 400);
      act = id;
      for (const [key] of calculators[id]) {
        const v = i.fields.getTextInputValue(key).trim();
        if (key === 'nazwa') data[key] = v;
        else if (key === 'gwarancja') {
          requireThat(['tak', 'nie'].includes(v.toLowerCase()));
          data[key] = v.toLowerCase() === 'tak';
        } else {
          requireThat(/^\d{1,7}$/.test(v));
          data[key] = Number(v);
        }
      }
    } else if (i.isModalSubmit()) {
      requireThat(action === 'form' && fields[id], 400);
      act = id;
      const val = i.fields.getTextInputValue('value').trim();
      if (act === 'uid') data.uid = val;
      else if (act === 'flex') data.postac = val;
      else if (act === 'druzyna') data.postacie = val;
      else if (act === 'postac') data.nazwa = val;
      else if (act === 'resin') data.aktualna = /^\d{1,3}$/.test(val) ? Number(val) : NaN;
      else data.opis = val;
    } else if (
      i.isButton() &&
      ['coop-list', 'pomoc-list', 'profil', 'build', 'quiz', 'komendy', 'kody', 'nowosci'].includes(act)
    ) {
      act = act.replace('-list', '');
    } else return false;
    const opts = args(data),
      room = roomFor(i.guildId, i.channelId);
    const pub =
      (act === 'flex' && room?.key === 'flex') ||
      (room?.key === 'genshin' && ['druzyna', 'postac'].includes(act)) ||
      (['coop', 'pomoc'].includes(act) && room?.key === act && data.opis);
    await i.deferReply(pub ? {} : { flags: MessageFlags.Ephemeral });
    const result = (await communityAction(i, store, act, opts)) || {
      embeds: [
        embed('Genshin • ' + act, (await runGenshin({ ...i, options: opts }, store, act)).slice(0, 4000)),
      ],
      allowedMentions: { parse: [] },
    };
    if (act === 'druzyna' && room?.key === 'genshin')
      result.components = [row(button('druzyna', 'Losuj swoją drużynę', ButtonStyle.Primary))];
    if (act === 'postac' && room?.key === 'genshin')
      result.components = [row(button('postac', 'Szukaj innej postaci'))];
    delete result.flags;
    await i.editReply(result);
    await bindPartyMessage(i, store, result);
  } catch (e) {
    const content =
      e.status === 409
        ? 'Masz już aktywne zgłoszenie albo rekrutacja jest zamknięta.'
        : e.status === 403
          ? 'Użyj odpowiedniego kanału lub poproś gospodarza.'
          : 'Sprawdź dane i spróbuj ponownie. Do tworzenia drużyn i udostępniania buildów potrzebujesz zapisanego UID.';
    if (
      i.deferred &&
      i.isButton() &&
      ['join', 'leave', 'close'].includes(i.customId.slice(prefix.length).split(':')[0])
    )
      await i.followUp({ ...privateReply, content }).catch(() => {});
    else if (i.deferred)
      await i
        .editReply({ content, embeds: [], components: [], allowedMentions: { parse: [] } })
        .catch(() => {});
    else if (!i.replied) await i.reply({ ...privateReply, content }).catch(() => {});
  }
  return true;
}
export async function bindPartyMessage(i, store, result) {
  const id = result.components?.[0]?.components?.[0]?.data?.custom_id?.match(
    /^malina-gs:join:([a-f0-9]+)$/
  )?.[1];
  if (!id) return;
  const m = await i.fetchReply();
  const x = store.get(i.guildId, 'genshin-parties', id);
  if (x) store.put(i.guildId, 'genshin-parties', id, { ...x, message: m.id }, 500);
}
