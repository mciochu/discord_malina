import { PermissionFlagsBits as P } from 'discord.js';
import { requireThat, exact, snowflake } from '../policy.js';
import { roleFields, editableRole, validatePatch, integer, nameOK } from '../management.js';
const valid = {
  name: (v) => nameOK(v) && !['@everyone', '@here'].includes(v.toLowerCase()),
  color: (v) => integer(v, 0, 0xffffff),
  hoist: (v) => typeof v === 'boolean',
};
export async function action({ guild, input, actor, member, me, access, roles }) {
  access.scope(P.ManageRoles);
  const reason = 'Malina • ' + actor;
  if (input.action === 'create') {
    exact(input, ['action', 'name', 'color', 'hoist']);
    requireThat(valid.name(input.name) && valid.color(input.color) && valid.hoist(input.hoist));
    const r = await guild.roles.create({
      name: input.name,
      colors: { primaryColor: input.color },
      hoist: input.hoist,
      permissions: [],
      mentionable: false,
      reason,
    });
    return { label: 'Utworzono rolę', created: r.id };
  }
  exact(input, ['action', 'role', 'previous', 'changes']);
  requireThat(input.action === 'edit' && snowflake(input.role));
  const role = roles.get(input.role);
  requireThat(
    [me, member].every((who) => editableRole(role, guild, who)),
    403
  );
  const patch = validatePatch(input, roleFields(role), valid);
  const options = { reason };
  if ('name' in patch) options.name = patch.name;
  if ('color' in patch) {
    requireThat(role.colors.secondaryColor == null, 409);
    options.colors = { primaryColor: patch.color };
  }
  if ('hoist' in patch) options.hoist = patch.hoist;
  await role.edit(options);
  return 'Zmieniono wygląd roli';
}
