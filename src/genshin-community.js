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
import { enrichNews } from './genshin-news.js';
import { character } from '../web/natural.js';
import { buildCard, uidPreview } from '../web/natural-cards.js';
import { roomByKey } from '../web/genshin-channels.js';
import { Expiring, requireThat } from './policy.js';
import { rooms, roomFor, officialLinks } from '../web/genshin-channels.js';
import { runGenshin } from './genshin.js';
import { profileLookup, validUid } from './enka-profile.js';
import { openQuiz, answerSlash, handleQuizComponent, forgetQuizParticipant } from './genshin-quiz-live.js';
import {
  passport,
  profileMenu,
  eventsCard,
  codesCard,
  handleTools,
  regionNames,
  normalizeRegion,
  withContentAdmin,
} from './genshin-tools.js';
const limits = new Expiring(10000),
  privateReply = { flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } };
const prefix = 'malina-gs:';
const updates = new Map();
export function serializeParty(id, fn) {
  const work = (updates.get(id) ?? Promise.resolve()).catch(() => {}).then(fn);
  updates.set(id, work);
  return work.finally(() => {
    if (updates.get(id) === work) updates.delete(id);
  });
}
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
        footer: { text: 'Malina  ·  Genshin Impact' },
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
  const closed = x.closed || x.expires <= now,
    size = x.size ?? 4;
  return {
    embeds: [
      {
        ...embed(x.kind === 'pomoc' ? '✦ Prośba o pomoc' : '✦ Drużyna podróżników', x.description),
        color: x.kind === 'pomoc' ? 0xb64056 : 0x398674,
        ...(closed ? {} : { footer: { text: 'Dołącz przyciskiem lub reakcją 🎮' } }),
        fields: [
          { name: 'Gospodarz', value: '<@' + x.owner + '>' },
          { name: 'Region', value: regionNames[x.region] ?? 'Nie podano', inline: true },
          { name: 'Poziom świata gospodarza', value: String(x.world ?? 'Nie podano'), inline: true },
          {
            name: 'Uczestnicy ' + x.members.length + '/' + size,
            value: x.members.map((u) => '<@' + u + '>').join('\n'),
          },
          {
            name: 'Stan',
            value: x.closed
              ? 'Zamknięta'
              : x.expires <= now
                ? 'Wygasła'
                : (x.members.length >= size ? 'Komplet' : 'Otwarta') +
                  ' • do <t:' + Math.floor(x.expires / 1000) + ':R>',
          },
        ],
      },
    ],
    components: [
      row(
        button('join:' + id, 'Dołącz', ButtonStyle.Success).setDisabled(!!closed || x.members.length >= size),
        button('leave:' + id, 'Opuść').setDisabled(!!closed),
        button('close:' + id, 'Zamknij', ButtonStyle.Danger).setDisabled(!!closed)
      ),
    ],
    allowedMentions: { parse: [] },
  };
}
export function makeParty(store, g, u, kind, desc, channel, now = Date.now(), details = {}) {
  requireThat(
    ['coop', 'pomoc'].includes(kind) && typeof desc === 'string' && desc.trim() && desc.length <= 160
  );
  const profile = store.get(g, 'genshin-users', u) ?? {};
  const region = details.region !== undefined ? details.region : (profile.region ?? null),
    world = details.world !== undefined ? details.world : (profile.world ?? null);
  requireThat(region === null || Object.hasOwn(regionNames, region));
  requireThat(world === null || (Number.isInteger(world) && world >= 0 && world <= 9));
  const size = details.size ?? 4;
  requireThat(Number.isInteger(size) && size >= 2 && size <= 4);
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
      region,
      world,
      size,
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
    requireThat(x.members.includes(u) || x.members.length < (x.size ?? 4), 409);
    const p = store.get(g, 'genshin-users', u);
    // Unknown preferences must not block first-time users. World level is advisory:
    // domains and other activities may have different eligibility rules.
    if (!x.members.includes(u) && x.region && p?.region) requireThat(p.region === x.region, 422);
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
    if (x.data.owner !== u && !x.data.members.includes(u)) continue;
    await serializeParty(x.key, async () => {
      const current = store.get(g, 'genshin-parties', x.key);
      if (!current) return;
      const own = current.owner === u;
      if (!own && !current.members.includes(u)) return;
      const next = own
        ? { ...current, closed: true }
        : { ...current, members: current.members.filter((m) => m !== u) };
      store.put(g, 'genshin-parties', x.key, next, 500);
      if (current.message)
        await edit(
          current.channel,
          current.message,
          own
            ? {
                embeds: [embed('Rekrutacja zakończona', 'Gospodarz wycofał zgłoszenie.')],
                components: [],
                allowedMentions: { parse: [] },
              }
            : recruitment(store, g, x.key)
        ).catch(() => {});
      if (own) store.remove(g, 'genshin-parties', x.key);
    });
  }
}
const formTitle = (action) =>
  ({
    pity: 'Licznik pity',
    materialy: 'Materiały',
    resin: 'Żywica',
    pomoc: 'Prośba o pomoc',
    coop: 'Wspólne granie',
    postac: 'Znajdź postać',
    druzyna: 'Losowanie drużyny',
    kolejka: 'Zgłoszenie na stream',
    uid: 'Zapisz mój UID',
    flex: 'Galeria buildów',
  })[action] ?? 'Genshin Impact';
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
const partyForm = [
  ['opis', 'Cel lub problem', 160],
  ['region', 'Region (np. Europa) – opcjonalnie', 16],
  ['swiat', 'Poziom świata (opcjonalnie)', 1],
  ['liczba', 'Liczba graczy (domyślnie 4)', 1],
];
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
export async function communityAction(i, store, action, options = i.options, lookup = profileLookup) {
  if (action === 'paszport') return passport(store, i.guildId, i.user.id);
  if (action === 'wydarzenia') return withContentAdmin(i, eventsCard(store, i.guildId));
  if (action === 'kody') return withContentAdmin(i, codesCard(store, i.guildId));
  if (action === 'quiz') return openQuiz(i, store);
  if (action === 'odpowiedz') return answerSlash(i, store, options.getInteger('numer', true));
  if (action === 'usun') {
    await forgetQuizParticipant(i, store);
    await serializeParty('shared:' + i.guildId + ':challenge', async () => {
      const x = store.get(i.guildId, 'natural-challenge', 'day');
      if (!x?.people.includes(i.user.id)) return;
      x.people = x.people.filter((u) => u !== i.user.id);
      store.put(i.guildId, 'natural-challenge', 'day', x);
    });
  }
  if (action === 'menu') return { ...menu(i), ...privateReply };
  if (action === 'nowosci') return enrichNews(eventsCard(store, i.guildId, Date.now(), 'news'), 'news');
  const room = roomFor(i.guildId, i.channelId);
  if (action === 'uid') {
    const text = await runGenshin({ ...i, options }, store, action);
    return { ...passport(store, i.guildId, i.user.id), content: '✅ ' + text };
  }
  if (action === 'build') {
    const uid = options.getString('uid') || store.get(i.guildId, 'genshin-users', i.user.id)?.uid;
    if (!uid)
      return {
        ...privateReply,
        content: 'Podaj UID lub zapisz własny profil.',
        components: [row(button('uid', 'Zapisz mój UID'))],
      };
    const p = await lookup({ uid });
    const name = options.getString('postac');
    const chosen = name ? character(p.showcase, name) : p.showcase[0];
    const components = profileMenu(p, uid, i.user.id);
    if (!components.length)
      return {
        ...privateReply,
        content: 'Brak publicznych buildów. W grze można włączyć szczegóły wizytówki.',
        embeds: [],
        components: [],
      };
    return {
      ...privateReply,
      embeds: [chosen ? buildCard(p, chosen) : embed('Wybierz postać', 'Tej postaci nie ma w wizytówce.')],
      components,
    };
  }
  if (action === 'profil') {
    const uid = options.getString('uid') || store.get(i.guildId, 'genshin-users', i.user.id)?.uid;
    if (!uid)
      return {
        ...passport(store, i.guildId, i.user.id),
        content: 'Najpierw zapisz UID lub podaj numer w komendzie.',
      };
    const p = await lookup({ uid });
    const card = uidPreview(p, uid);
    return {
      ...privateReply,
      embeds: [card],
      components: [
        row(link('https://enka.network/u/' + uid, 'Pełny profil'), button('passport', 'Ustawienia')),
        ...profileMenu(p, uid),
      ],
    };
  }
  if (['coop', 'pomoc'].includes(action) && options.getString('opis') && room?.key !== action) {
    const target = roomByKey(action);
    return {
      ...privateReply,
      content: target.id ? 'Utwórz zgłoszenie na <#' + target.id + '>.' : 'Brak przypisanego kanału.',
    };
  }
  if (action === 'flex') {
    requireThat(room?.key === 'flex', 403);
    const own = store.get(i.guildId, 'genshin-users', i.user.id)?.uid;
    requireThat(own, 400);
    const p = await lookup({ uid: own });
    const name = options.getString('postac', true)?.trim().toLowerCase();
    const c = character(p.showcase, name);
    if (!c)
      return {
        embeds: [
          embed('Nie znaleziono buildu', 'Włącz publiczne szczegóły wizytówki i sprawdź nazwę postaci.'),
        ],
        allowedMentions: { parse: [] },
      };
    const card = buildCard(p, c);
    return {
      embeds: [card],
      components: [row(link('https://enka.network/u/' + own, 'Pełny profil'))],
      allowedMentions: { parse: [] },
    };
  }
  if (['coop', 'pomoc'].includes(action) && options.getString('opis') && room?.key === action) {
    const id = makeParty(
      store,
      i.guildId,
      i.user.id,
      action,
      options.getString('opis'),
      i.channelId,
      Date.now(),
      {
        region: options.getString('region') ?? undefined,
        world: options.getInteger('swiat') ?? undefined,
        size: options.getInteger('liczba') ?? undefined,
      }
    );
    return recruitment(store, i.guildId, id);
  }
  if (['coop', 'pomoc'].includes(action) && !options.getString('opis')) {
    const rows = store
      .list(i.guildId, 'genshin-parties', 500)
      .filter(
        (x) => x.data.kind === action && x.data.message && !x.data.closed && x.data.expires > Date.now()
      );
    const text = rows
      .slice(0, 12)
      .map(
        (x) =>
          x.data.members.length +
          '/' +
          (x.data.size ?? 4) +
          ' • ' +
          (regionNames[x.data.region] ?? 'Region nieznany') +
          ' • ' +
          (x.data.message
            ? '[Otwórz kartę](https://discord.com/channels/' +
              i.guildId +
              '/' +
              x.data.channel +
              '/' +
              x.data.message +
              ')'
            : '<#' + x.data.channel + '>') +
          ' • ' +
          x.data.description
      )
      .join('\n');
    return {
      ...privateReply,
      embeds: [embed('Aktywne zgłoszenia', (text || 'Brak otwartych kart.').slice(0, 4000))],
    };
  }
  if (['usun', 'anuluj'].includes(action))
    await closeOwnParties(store, i.guildId, i.user.id, async (channel, message, payload) => {
      const c = await i.client.channels.fetch(channel);
      if (c?.guildId === i.guildId) await c.messages.edit(message, payload);
    });
  return null;
}
export async function handleCommunityComponent(i, store, lookup = profileLookup) {
  if (!i.customId?.startsWith(prefix)) return false;
  if (
    await handleTools(i, store, async (j, s) => {
      await communityAction(j, s, 'usun');
    })
  )
    return true;
  if (await handleQuizComponent(i, store)) return true;
  try {
    limits.hit(i.guildId + ':' + i.user.id, 10);
    const code = i.customId.slice(prefix.length),
      [action, id] = code.split(':');
    if (i.isButton() && ['join', 'leave', 'close'].includes(action)) {
      const x = store.get(i.guildId, 'genshin-parties', id);
      if (!x || !partyMessageMatches(x, i.channelId, i.message?.id)) {
        await i.reply({
          ...privateReply,
          content: x
            ? 'Użyj przycisku na oryginalnej karcie lub otwórz listę aktywnych zgłoszeń.'
            : 'To zgłoszenie nie jest już dostępne. Otwórz listę aktywnych zgłoszeń.',
        });
        return true;
      }
      await i.deferUpdate();
      await serializeParty(id, async () => {
        // Recheck the bound message and lifecycle after waiting for other membership edits.
        const current = store.get(i.guildId, 'genshin-parties', id);
        if (!partyMessageMatches(current, i.channelId, i.message?.id)) {
          await i.followUp({ ...privateReply, content: 'To zgłoszenie nie jest już dostępne.' }).catch(() => {});
          return;
        }
        const now = Date.now();
        if (current.expires <= now || current.closed) {
          await i.editReply(recruitment(store, i.guildId, id, now));
          await i.followUp({ ...privateReply, content: 'Ta rekrutacja jest zakończona.' }).catch(() => {});
          return;
        }
        const card = changeParty(store, i.guildId, i.user.id, action, id, i.channelId, now);
        await i.editReply(card);
      });
      return true;
    }
    if (i.isButton() && action === 'flex' && roomFor(i.guildId, i.channelId)?.key === 'flex') {
      const uid = store.get(i.guildId, 'genshin-users', i.user.id)?.uid;
      requireThat(uid);
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      const p = await lookup({ uid });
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
    if (i.isStringSelectMenu?.() && ['preview-select', 'showcase-select'].includes(action)) {
      const first = action === 'showcase-select';
      const uid = first ? id : code.split(':')[2];
      requireThat(validUid(uid) && i.values.length === 1 && /^\d{1,10}$/.test(i.values[0]), 400);
      requireThat(first || id === i.user.id, 403);
      if (first) await i.deferReply({ flags: MessageFlags.Ephemeral });
      else await i.deferUpdate();
      const p = await communityAction(i, store, 'build', args({ uid, postac: i.values[0] }), lookup);
      delete p.flags;
      await i.editReply(p);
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
    if (i.isButton() && ['coop', 'pomoc'].includes(action)) {
      requireThat(roomFor(i.guildId, i.channelId)?.key === action, 403);
      const p = store.get(i.guildId, 'genshin-users', i.user.id) ?? {};
      const defaults = { region: regionNames[p.region] ?? '', swiat: String(p.world ?? ''), liczba: '4' };
      await i.showModal(
        new ModalBuilder()
          .setCustomId(prefix + 'party:' + action)
          .setTitle(formTitle(action))
          .addComponents(
            partyForm.map(([key, label, max]) => {
              const f = new TextInputBuilder()
                .setCustomId(key)
                .setLabel(label)
                .setStyle(key === 'opis' ? TextInputStyle.Paragraph : TextInputStyle.Short)
                .setMaxLength(max)
                .setRequired(key === 'opis');
              if (defaults[key]) f.setValue(defaults[key]);
              return row(f);
            })
          )
      );
      return true;
    }
    if (i.isButton() && calculators[action]) {
      await i.showModal(
        new ModalBuilder()
          .setCustomId(prefix + 'calc:' + action)
          .setTitle(formTitle(action))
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
          .setTitle(formTitle(action))
          .addComponents(row(input))
      );
      return true;
    }
    let act = action,
      data = {};
    if (i.isModalSubmit() && action === 'party') {
      requireThat(['coop', 'pomoc'].includes(id) && roomFor(i.guildId, i.channelId)?.key === id, 403);
      act = id;
      const val = (key) => i.fields.getTextInputValue(key).trim();
      const rawRegion = val('region'),
        region = normalizeRegion(rawRegion),
        world = val('swiat'),
        size = val('liczba');
      requireThat(
        (!rawRegion || region) && (!world || /^\d$/.test(world)) && (!size || /^[234]$/.test(size))
      );
      data = {
        opis: val('opis'),
        region: region || null,
        swiat: world ? Number(world) : null,
        liczba: size ? Number(size) : 4,
      };
      // Remember the optional preferences only when provided; no separate registration.
      const profile = store.get(i.guildId, 'genshin-users', i.user.id) ?? {};
      if (region || world)
        store.put(
          i.guildId,
          'genshin-users',
          i.user.id,
          { ...profile, ...(region ? { region } : {}), ...(world ? { world: Number(world) } : {}) },
          5000
        );
    } else if (i.isModalSubmit() && action === 'calc') {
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
    const result = (await communityAction(i, store, act, opts, lookup)) || {
      embeds: [embed(formTitle(act), (await runGenshin({ ...i, options: opts }, store, act)).slice(0, 4000))],
      allowedMentions: { parse: [] },
    };
    if (act === 'uid') result.components = passport(store, i.guildId, i.user.id).components;
    if (act === 'druzyna' && room?.key === 'genshin')
      result.components = [row(button('druzyna', 'Losuj swoją drużynę', ButtonStyle.Primary))];
    if (act === 'postac' && room?.key === 'genshin')
      result.components = [row(button('postac', 'Szukaj innej postaci'))];
    delete result.flags;
    await publishPartyReply(i, store, result);
  } catch (e) {
    const content =
      e.status === 409
        ? 'Masz już aktywne zgłoszenie albo rekrutacja jest zamknięta.'
        : e.status === 422
          ? 'Region jest inny niż u gospodarza. Sprawdź swoje ustawienia.'
          : e.status === 403
            ? 'Użyj odpowiedniego kanału lub poproś gospodarza.'
            : 'Sprawdź dane i spróbuj ponownie.';
    if (
      i.deferred &&
      i.isButton() &&
      ['join', 'leave', 'close'].includes(i.customId.slice(prefix.length).split(':')[0])
    )
      await i
        .followUp({
          ...privateReply,
          content,
          ...(e.status === 422 ? { components: [row(button('passport', 'Zmień region'))] } : {}),
        })
        .catch(() => {});
    else if (i.deferred)
      await i
        .editReply({ content, embeds: [], components: [], allowedMentions: { parse: [] } })
        .catch(() => {});
    else if (!i.replied) await i.reply({ ...privateReply, content }).catch(() => {});
  }
  return true;
}
function partyCardId(payload) {
  const join = payload?.components?.[0]?.components?.[0];
  return (join?.customId ?? join?.custom_id ?? join?.data?.custom_id)?.match(
    /^malina-gs:join:([a-f0-9]+)$/
  )?.[1];
}
export function partyMessageMatches(party, channel, message) {
  return !!message && party?.message === message && party.channel === channel;
}
function definitiveRejection(error) {
  // Only explicit Discord rejections of the edit, not timeouts, transport errors or 5xx.
  return (
    (error?.status === 400 && error.code === 50035) ||
    (error?.status === 403 && error.code === 50013) ||
    (error?.status === 404 && error.code === 10008)
  );
}
function originalReplyMatches(i, message, expectedId) {
  return (
    !!message?.id &&
    (!expectedId || message.id === expectedId) &&
    (!message.channelId || message.channelId === i.channelId) &&
    (!message.guildId || message.guildId === i.guildId) &&
    (!message.author?.id || !i.client?.user?.id || message.author.id === i.client.user.id)
  );
}
async function partyNotice(i, content) {
  // Never overwrite an original reply that might already contain a published party.
  try {
    await i.followUp({ ...privateReply, content });
  } catch {
    // Lack of acknowledgement is not proof of failure to publish.
  }
}
export async function publishPartyReply(i, store, result, expectedMessageId) {
  const id = partyCardId(result);
  if (!id) {
    await i.editReply(result);
    return;
  }
  await serializeParty(id, async () => {
    const x = store.get(i.guildId, 'genshin-parties', id);
    requireThat(x && x.owner === i.user.id && x.channel === i.channelId && !x.message && !x.closed, 409);
    let message,
      accepted = false;
    try {
      message = await i.editReply(result);
      accepted = true;
    } catch (error) {
      if (definitiveRejection(error)) {
        try {
          store.remove(i.guildId, 'genshin-parties', id);
          await partyNotice(i, 'Nie udało się opublikować zgłoszenia. Możesz spróbować ponownie.');
        } catch {
          await partyNotice(i, 'Nie udało się opublikować zgłoszenia ani wycofać rezerwacji.');
        }
        return;
      }
    }
    try {
      // A successful edit is itself confirmation. On an uncertain outcome fetch only the
      // original interaction reply and require the exact recruitment component token.
      if (accepted && !message?.id && expectedMessageId) message = { id: expectedMessageId };
      if (!message?.id) message = await i.fetchReply();
      if (
        !originalReplyMatches(i, message, expectedMessageId) ||
        (!accepted && partyCardId(message) !== id)
      )
        throw new Error('Unconfirmed party publication');
      const current = store.get(i.guildId, 'genshin-parties', id);
      requireThat(current && !current.message && !current.closed, 409);
      store.put(i.guildId, 'genshin-parties', id, { ...current, message: message.id }, 500);
    } catch {
      // Preserve the reservation until it expires or the owner cancels; no blind retry
      // or deletion, no new public message, and no link in the active list.
      await partyNotice(
        i,
        'Nie udało się potwierdzić publikacji zgłoszenia. Sprawdź oryginalną kartę, zanim ponowisz próbę.'
      );
    }
  });
}
