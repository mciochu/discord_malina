import {
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { randomBytes } from 'node:crypto';
import { Expiring, requireThat } from './policy.js';
import { profileLookup } from './enka-profile.js';
import { genshinLocal, activeCodes } from './genshin.js';
import { roomFor, officialLinks } from '../web/genshin-channels.js';
import { action as codeAdmin } from './modules/genshin.js';

const prefix = 'malina-gs:';
const pending = new Expiring(1000),
  limits = new Expiring(10000);
const flags = { flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } };
const row = (...components) => new ActionRowBuilder().addComponents(components);
const button = (id, label, style = ButtonStyle.Secondary) =>
  new ButtonBuilder()
    .setCustomId(prefix + id)
    .setLabel(label)
    .setStyle(style);
const link = (url, label) => new ButtonBuilder().setURL(url).setStyle(ButtonStyle.Link).setLabel(label);
const embed = (title, description, fields = []) => ({ title, description, fields, color: 0xb64056 });
export const regionNames = { eu: 'Europa', na: 'Ameryka', asia: 'Azja', tw: 'TW/HK/MO' };
export function normalizeRegion(value) {
  const v = String(value ?? '')
    .trim()
    .toLowerCase();
  return Object.keys(regionNames).find((k) => k === v || regionNames[k].toLowerCase() === v) ?? null;
}

export function parseUidMessage(m) {
  if (!m || m.author?.bot || m.webhookId || m.system || roomFor(m.guildId, m.channelId)?.key !== 'uid')
    return null;
  return uidFrom(m.content);
}
export { uidPreview } from '../web/natural-cards.js';
import { uidPreview, cleanName } from '../web/natural-cards.js';
import { uidFrom } from '../web/natural.js';
export function profileMenu(p, uid, owner = null) {
  const options = p.showcase
    ?.filter((c) => c.id && c.name)
    .slice(0, 12)
    .map((c) => ({
      label: cleanName(c.name) || 'Postać',
      value: String(c.id),
      description:
        [
          c.level && 'Poziom ' + c.level,
          c.constellations != null && 'C' + c.constellations,
          cleanName(c.equipment?.find((e) => e.type === 'weapon')?.name),
        ]
          .filter(Boolean)
          .join('  ·  ')
          .slice(0, 100) || 'Zobacz build',
    }));
  if (!options?.length) return [];
  return [
    row(
      new StringSelectMenuBuilder()
        .setCustomId(prefix + (owner ? 'preview-select:' + owner + ':' : 'showcase-select:') + uid)
        .setPlaceholder(owner ? 'Zobacz inną postać' : 'Zobacz build prywatnie')
        .addOptions(options)
    ),
  ];
}
export async function offerUid(m, store, lookup = profileLookup) {
  const uid = parseUidMessage(m);
  if (!uid) return false;
  limits.hit('uid:' + m.guildId + ':' + m.author.id, 2, 60000);
  let profile;
  try {
    profile = await lookup({ uid });
  } catch (e) {
    await m.reply({
      content:
        e.status === 404
          ? 'Nie znalazłam profilu. Sprawdź UID.'
          : e.status === 429
            ? 'Enka ma teraz za dużo zapytań. Spróbuj za minutę.'
            : 'Nie mogę teraz pobrać wizytówki z Enka.Network.',
      allowedMentions: { parse: [], repliedUser: false },
    });
    return true;
  }
  const saved = store.get(m.guildId, 'genshin-users', m.author.id)?.uid === uid;
  const buttons = [link('https://enka.network/u/' + uid, 'Pełny profil')];
  if (!saved) {
    const id = randomBytes(9).toString('hex');
    pending.set(id, { guild: m.guildId, channel: m.channelId, user: m.author.id, uid }, 600000);
    buttons.unshift(button('uid-confirm:' + id, 'To moje konto', ButtonStyle.Success));
  }
  const card = uidPreview(profile, uid);
  buttons.push(button('profil', 'Mój profil'), button('build', 'Moje postacie'));
  await m.reply({
    embeds: [card],
    components: [row(...buttons), ...profileMenu(profile, uid)],
    allowedMentions: { parse: [], repliedUser: false },
  });
  return true;
}
export function passport(store, g, u) {
  const a = store.get(g, 'genshin-users', u);
  const score = store.get(g, 'genshin-quiz', u)?.score ?? 0;
  return {
    embeds: [
      embed(
        'Mój profil',
        a?.uid
          ? 'Zapisany UID: **' + a.uid + '**\nTo jest powiązanie dobrowolne, nie dowód własności konta.'
          : 'Nie masz jeszcze zapisanego UID.',
        [
          { name: 'Region (deklarowany)', value: regionNames[a?.region] ?? 'Nie ustawiono', inline: true },
          { name: 'Poziom świata (deklarowany)', value: String(a?.world ?? 'Nie ustawiono'), inline: true },
          { name: 'Quiz', value: String(score) + ' pkt', inline: true },
        ]
      ),
    ],
    components: [
      row(
        button('uid', 'Zmień / zapisz UID', ButtonStyle.Primary),
        button('profil', 'Publiczne dane z gry'),
        button('passport-edit', 'Region i poziom świata')
      ),
      row(button('erase-confirm', 'Usuń moje dane', ButtonStyle.Danger)),
    ],
    ...flags,
  };
}
export function savePassport(store, g, u, region, world) {
  const a = store.get(g, 'genshin-users', u) ?? {};
  requireThat(Object.hasOwn(regionNames, region) && Number.isInteger(world) && world >= 0 && world <= 9);
  store.put(g, 'genshin-users', u, { ...a, region, world }, 5000);
}
export function approvedSource(value) {
  let url;
  try {
    url = new URL(value);
  } catch {}
  requireThat(
    url?.protocol === 'https:' &&
      ['genshin.hoyoverse.com', 'www.hoyolab.com', 'hoyolab.com'].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port &&
      String(value).length <= 500
  );
  return url.href;
}
export function parseDeadline(value, optional = false, now = Date.now(), past = false) {
  const s = String(value ?? '').trim();
  if (optional && (!s || s === '-')) return null;
  // Require an explicit offset rather than guessing a local timezone.
  requireThat(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(s));
  const wall = new Date(s.slice(0, 16) + ':00Z');
  requireThat(Number.isFinite(wall.getTime()) && wall.toISOString().slice(0, 16) === s.slice(0, 16));
  const ms = Date.parse(s);
  requireThat(
    Number.isSafeInteger(ms) && ms > (past ? now - 366 * 86400000 : now) && ms <= now + 366 * 86400000
  );
  return ms;
}
export function saveEvent(store, g, { name, source, start, end }, now = Date.now()) {
  requireThat(typeof name === 'string' && name.trim() && name.length <= 100);
  const from = parseDeadline(start, false, now, true),
    until = parseDeadline(end, false, now);
  requireThat(until > from);
  const url = approvedSource(source),
    id = randomBytes(7).toString('hex');
  for (const x of store.list(g, 'genshin-events', 100))
    if (x.data.end <= now) store.remove(g, 'genshin-events', x.key);
  store.put(g, 'genshin-events', id, { name: name.trim(), source: url, start: from, end: until }, 100);
  return id;
}
export function eventList(store, g, now = Date.now()) {
  return store
    .list(g, 'genshin-events', 100)
    .filter((x) => x.data.end > now)
    .sort((a, b) => a.data.start - b.data.start)
    .slice(0, 12);
}
function sourceLink(x) {
  try {
    const url = new URL(approvedSource(x.source));
    const label = url.hostname === 'genshin.hoyoverse.com' ? 'HoYoverse' : 'HoYoLAB • wpis społeczności';
    return '[' + label + '](' + url.href.replaceAll(')', '%29').replaceAll('(', '%28') + ')';
  } catch {
    return '';
  }
}
export function eventsCard(store, g, now = Date.now(), kind = 'calendar') {
  const all = store
    .list(g, 'genshin-events', 100)
    .map((x) => x.data)
    .filter((x) => x.end > now && sourceLink(x))
    .sort((a, b) => a.start - b.start);
  const selected = all.filter((x) => {
    const banner = x.kind === 'banner' || /\b(ban{1,2}er\w*|event wish|wish banner)\b/i.test(x.name);
    if (kind === 'banners') return banner;
    if (['events', 'deadline'].includes(kind)) return !banner && x.start <= now;
    return true;
  });
  const title =
    {
      events: 'Trwające wydarzenia',
      deadline: 'Terminy wydarzeń',
      banners: 'Banery',
      news: 'Wieści z Teyvatu',
    }[kind] ?? 'Kalendarz Teyvatu';
  const lines = selected
    .slice(0, 5)
    .map(
      (x) =>
        '**' +
        cleanName(x.name) +
        '**\n' +
        (x.start <= now ? 'Trwa' : 'Start <t:' + Math.floor(x.start / 1000) + ':f>') +
        ' · do <t:' +
        Math.floor(x.end / 1000) +
        ':f>\n' +
        sourceLink(x)
    );
  const card = embed(
    title,
    lines.join('\n\n') || 'Brak wpisów z podanym źródłem. Sprawdź najnowsze komunikaty HoYoverse.'
  );
  card.footer = { text: 'Kalendarz społeczności  ·  wpisy administracji' };
  return {
    embeds: [card],
    components: [row(link(officialLinks.news, 'Ogłoszenia HoYoverse'), button('wydarzenia', 'Kalendarz'))],
    ...flags,
  };
}
export function codesCard(store, g, now = Date.now(), page = 0) {
  const all = activeCodes(store, g, now).filter((x) => sourceLink(x) && /^[A-Z0-9]{4,32}$/.test(x.code));
  const pages = Math.max(1, Math.ceil(all.length / 4));
  page = Math.min(page, pages - 1);
  const list = all.slice(page * 4, page * 4 + 4);
  const card = embed(
    'Kody i nagrody',
    list
      .map(
        (x) =>
          '**' +
          x.code +
          '**  ·  ' +
          cleanName(x.reward) +
          '\n' +
          (x.expires ? 'Do <t:' + Math.floor(x.expires / 1000) + ':f>' : 'Termin nieznany') +
          '  ·  ' +
          sourceLink(x)
      )
      .join('\n\n') || 'Brak zatwierdzonych kodów na liście.'
  );
  card.footer = {
    text:
      'Wpisy administracji  ·  działanie kodów niezweryfikowane' +
      (pages > 1 ? '  ·  ' + (page + 1) + '/' + pages : ''),
  };
  const components = [];
  if (list.length)
    components.push(
      row(...list.map((x) => link(officialLinks.redeem + '?code=' + encodeURIComponent(x.code), x.code)))
    );
  components.push(
    row(
      link(officialLinks.redeem, 'Odbierz nagrodę'),
      ...(pages > 1 ? [button('codes-page:' + ((page + 1) % pages), 'Następne kody')] : [])
    )
  );
  return { embeds: [card], components, ...flags };
}
export function withContentAdmin(i, payload) {
  if (isAdmin(i)) payload.components.push(row(button('content-admin', 'Zarządzaj wpisami')));
  return payload;
}
export function isAdmin(i) {
  return i.guild?.ownerId === i.user.id || !!i.memberPermissions?.has(PermissionFlagsBits.Administrator);
}
async function admin(i) {
  requireThat(isAdmin(i), 403);
  // Verify against the live guild before writes, not just the previously opened modal.
  const m = await i.guild.members.fetch({ user: i.user.id, force: true });
  requireThat(
    m &&
      !m.user.bot &&
      (i.guild.ownerId === i.user.id || m.permissions.has(PermissionFlagsBits.Administrator)),
    403
  );
}
const forms = {
  'passport-edit': [
    ['region', 'Region (np. Europa, Azja, Ameryka)', 16],
    ['world', 'Poziom świata (0–9)', 1],
  ],
  'code-add': [
    ['code', 'Kod', 32],
    ['reward', 'Nagroda', 100],
    ['source', 'Oficjalny adres źródła HTTPS', 500],
    ['expires', 'Koniec ISO z offsetem lub -', 40],
  ],
  'code-delete': [['code', 'Kod do usunięcia', 32]],
  'event-add': [
    ['name', 'Nazwa wydarzenia lub „Baner – nazwa”', 100],
    ['source', 'Oficjalny adres źródła HTTPS', 500],
    ['start', 'Start ISO, np. 2026-12-25T12:00+01:00', 40],
    ['end', 'Koniec ISO z offsetem', 40],
  ],
  'event-delete': [['id', 'Identyfikator wydarzenia', 14]],
};
const adminActions = ['code-add', 'code-delete', 'event-add', 'event-delete', 'content-admin'];
export async function handleTools(i, store, erase) {
  if (!i.customId?.startsWith(prefix)) return false;
  const [action, id] = i.customId.slice(prefix.length).split(':');
  const recognized =
    [
      'uid-confirm',
      'codes-page',
      'passport',
      'erase-confirm',
      'erase-now',
      'wydarzenia',
      'content-admin',
      ...Object.keys(forms),
    ].includes(action) || action === 'tools-form';
  if (!recognized) return false;
  try {
    limits.hit('tool:' + i.guildId + ':' + i.user.id, 8);
    if (action === 'uid-confirm') {
      const p = pending.get(id);
      requireThat(p && p.guild === i.guildId && p.channel === i.channelId && p.user === i.user.id, 403);
      pending.take(id);
      genshinLocal(store, i.guildId, i.user.id, 'uid', p.uid);
      await i.reply({
        ...flags,
        content: 'Zapisano UID ' + p.uid + '. Możesz go zmienić lub usunąć w ustawieniach.',
        components: [row(button('passport', 'Ustawienia'), button('build', 'Moje postacie'))],
      });
      return true;
    }
    if (action === 'codes-page') {
      requireThat(/^\d{1,2}$/.test(id));
      await i.reply(withContentAdmin(i, codesCard(store, i.guildId, Date.now(), Number(id))));
      return true;
    }
    if (action === 'passport') {
      await i.reply(passport(store, i.guildId, i.user.id));
      return true;
    }
    if (action === 'erase-confirm') {
      await i.reply({
        ...flags,
        content:
          'Usunąć zapisany UID, zgłoszenia i wyniki quizu? Opublikowane wcześniej wiadomości mogą pozostać na Discordzie.',
        components: [row(button('erase-now', 'Tak, usuń dane', ButtonStyle.Danger))],
      });
      return true;
    }
    if (action === 'erase-now') {
      await i.deferReply({ flags: MessageFlags.Ephemeral });
      await erase(i, store);
      genshinLocal(store, i.guildId, i.user.id, 'usun');
      await i.editReply({
        content: 'Usunięto zapisane dane i zamknięto własne zgłoszenia.',
        allowedMentions: { parse: [] },
      });
      return true;
    }
    if (action === 'wydarzenia') {
      await i.reply(withContentAdmin(i, eventsCard(store, i.guildId)));
      return true;
    }
    if (action === 'content-admin') {
      requireThat(isAdmin(i), 403);
      const events = eventList(store, i.guildId)
        .map((x) => x.key + ' • ' + x.data.name)
        .join('\n');
      await i.reply({
        ...flags,
        embeds: [
          embed(
            'Zarządzanie treścią',
            'Zapisujesz wyłącznie bazę Maliny, bez publikacji. Daty wpisuj z offsetem, np. 2026-12-25T12:00+01:00.\n\nWydarzenia (ID do usunięcia):\n' +
              (events || 'Brak')
          ),
        ],
        components: [
          row(
            button('code-add', 'Dodaj kod'),
            button('code-delete', 'Usuń kod'),
            button('event-add', 'Dodaj wydarzenie'),
            button('event-delete', 'Usuń wydarzenie')
          ),
        ],
      });
      return true;
    }
    if (i.isButton() && forms[action]) {
      if (adminActions.includes(action)) requireThat(isAdmin(i), 403);
      await i.showModal(
        new ModalBuilder()
          .setCustomId(prefix + 'tools-form:' + action)
          .setTitle(
            {
              'code-add': 'Dodaj kod',
              'code-delete': 'Usuń kod',
              'event-add': 'Dodaj wydarzenie',
              'event-delete': 'Usuń wydarzenie',
              'passport-edit': 'Region i poziom świata',
            }[action]
          )
          .addComponents(
            forms[action].map(([key, label, max]) =>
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
    requireThat(i.isModalSubmit() && action === 'tools-form' && forms[id]);
    const data = Object.fromEntries(forms[id].map(([key]) => [key, i.fields.getTextInputValue(key).trim()]));
    await i.deferReply({ flags: MessageFlags.Ephemeral });
    if (adminActions.includes(id)) await admin(i);
    if (id === 'passport-edit') {
      requireThat(/^\d$/.test(data.world));
      savePassport(store, i.guildId, i.user.id, normalizeRegion(data.region), Number(data.world));
    } else if (id === 'code-add')
      await codeAdmin({
        guild: i.guild,
        store,
        input: {
          action: 'code-add',
          code: data.code.toUpperCase(),
          reward: data.reward,
          source: approvedSource(data.source),
          expires: parseDeadline(data.expires, true),
        },
      });
    else if (id === 'code-delete')
      await codeAdmin({
        guild: i.guild,
        store,
        input: { action: 'code-delete', code: data.code.toUpperCase() },
      });
    else if (id === 'event-add') saveEvent(store, i.guildId, data);
    else if (id === 'event-delete')
      requireThat(/^[a-f0-9]{14}$/.test(data.id) && store.remove(i.guildId, 'genshin-events', data.id), 404);
    else requireThat(false);
    await i.editReply({
      content: '✅ Zapisano zmiany. Nic nie opublikowano automatycznie.',
      allowedMentions: { parse: [] },
    });
  } catch (e) {
    const content =
      e.status === 403
        ? 'Brak uprawnień lub potwierdzenie należy do innej osoby.'
        : e.status === 429
          ? 'Za dużo prób. Spróbuj za chwilę.'
          : 'Nie udało się zapisać. Sprawdź wymagane pola, źródło, datę albo zapis UID.';
    if (i.deferred) await i.editReply({ content, components: [], embeds: [] }).catch(() => {});
    else if (!i.replied) await i.reply({ ...flags, content }).catch(() => {});
  }
  return true;
}
