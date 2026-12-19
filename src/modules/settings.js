import { ChannelType as T, PermissionFlagsBits as P } from 'discord.js';
import { requireThat, exact, snowflake } from '../policy.js';
import { guildFields, nameOK, validatePatch } from '../management.js';
const nullable = (id) => id === null || snowflake(id);
export async function action({ guild, input, actor, access }) {
  exact(input, ['previous', 'changes']);
  access.scope(P.ManageGuild);
  const fresh = await guild.fetch();
  requireThat(fresh.id === guild.id, 403);
  const patch = validatePatch(input, guildFields(fresh), {
    name: (v) => nameOK(v, 2),
    afkChannelId: nullable,
    systemChannelId: nullable,
    afkTimeout: (v) => [60, 300, 900, 1800, 3600].includes(v),
  });
  const options = { reason: 'Malina • ' + actor };
  if ('name' in patch) options.name = patch.name;
  if ('afkTimeout' in patch) options.afkTimeout = patch.afkTimeout;
  for (const [key, field, type] of [
    ['afkChannelId', 'afkChannel', T.GuildVoice],
    ['systemChannelId', 'systemChannel', T.GuildText],
  ]) {
    if (!(key in patch)) continue;
    if (patch[key] !== null) requireThat((await access.get(patch[key], P.ViewChannel)).type === type, 403);
    options[field] = patch[key];
  }
  await fresh.edit(options);
  return 'Zmieniono ustawienia serwera';
}
