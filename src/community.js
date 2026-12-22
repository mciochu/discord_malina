import { social } from './community-social.js';
import { ApplicationCommandOptionType as O, MessageFlags } from 'discord.js';
import { randomInt } from 'node:crypto';
import { Expiring, requireThat } from './policy.js';

const lines = {
  postac: [
    'Lucifer: porządek w piekle musi być.',
    'Cerberus: trzy razy więcej chaosu!',
    'Justice: ktoś chętny na grę?',
    'Malina: sprawdźmy, kto jest w ekipie.',
  ],
};
const actions = ['postac', 'pomoc', 'ankieta', 'glos', 'wyniki', 'lfg', 'ekipy', 'dolacz', 'zadanie'];
const command = {
  name: 'tawerna',
  description: 'Malina • ekipy i ankiety społeczności',
  options: [
    {
      type: O.String,
      name: 'akcja',
      description: 'Wybierz działanie',
      required: true,
      choices: actions.map((value) => ({ name: value, value })),
    },
    {
      type: O.String,
      name: 'tekst',
      description: 'Opis ekipy, ankieta albo identyfikator',
      maxLength: 200,
      required: false,
    },
  ],
};
const limiter = new Expiring(10000);
const commandsByGuild = new Map();
export async function registerCommunity(guild, commands) {
  const found = commands.find((c) => c.name === command.name);
  commandsByGuild.delete(guild.id);
  if (!found) {
    const c = await guild.commands.create(command);
    commandsByGuild.set(guild.id, c.id);
  } else if (
    guild.client?.user?.id &&
    found.applicationId === guild.client.user.id &&
    found.guildId === guild.id &&
    found.type === 1
  ) {
    if (found.description === 'Malina • dobrowolna rozrywka w tawernie') {
      const updated = await found.edit(command);
      if (updated.id === found.id && updated.description === command.description)
        commandsByGuild.set(guild.id, updated.id);
      return;
    }
    if (found.description !== command.description) return;
    const actual = found.options?.[0]?.choices?.map((c) => c.value) || [];
    if (JSON.stringify(actual) !== JSON.stringify(actions)) return;
    commandsByGuild.set(guild.id, found.id);
  }
}
export function play(store, guild, user, action, text = '', now = Date.now(), pick = randomInt) {
  const config = store.get(guild, 'community', 'settings') || {};
  const pickOne = (a) => a[pick(a.length)];
  requireThat(actions.includes(action), 403);
  const extra = social(store, guild, user, action, text, now);
  if (extra !== null) return extra;
  if (action === 'pomoc') return 'Dostępne: ' + actions.join(', ') + '. Funkcje uruchamia administrator.';
  if (action === 'postac') {
    requireThat(config.living, 403);
    return pickOne(lines.postac);
  }
  requireThat(false, 403);
}
export async function handleCommunity(i, host, store) {
  if (host.preview || !i.commandId || commandsByGuild.get(i.guildId) !== i.commandId) return;
  try {
    limiter.hit(i.guildId + ':' + i.user.id, 8);
    const action = i.options.getString('akcja', true);
    requireThat(
      host.configured(i.guildId).some((m) => m.id === 'community' && m.enabled),
      403
    );
    const result = play(store, i.guildId, i.user.id, action, i.options.getString('tekst') || '');
    await i.reply({ content: result, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  } catch {
    if (!i.replied)
      await i
        .reply({
          content: 'Funkcja wyłączona, nieprawidłowa lub limit prób. Sprawdź ustawienia wspólnego grania.',
          flags: MessageFlags.Ephemeral,
          allowedMentions: { parse: [] },
        })
        .catch(() => {});
  }
}
