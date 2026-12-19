import { ChannelType as T, PermissionFlagsBits as P } from 'discord.js';
import { exact, requireThat, snowflake } from './policy.js';

export const types = [
  T.GuildCategory,
  T.GuildText,
  T.GuildVoice,
  T.GuildStageVoice,
  T.GuildAnnouncement,
  T.GuildForum,
  T.GuildMedia,
];
export const hasTopic = (c) =>
  [T.GuildText, T.GuildAnnouncement, T.GuildForum, T.GuildMedia].includes(c.type);
export const hasSlowmode = (c) => [T.GuildText, T.GuildForum, T.GuildMedia].includes(c.type);
export const audio = (c) => [T.GuildVoice, T.GuildStageVoice].includes(c.type);
export function channelFields(c) {
  const data = { name: c.name };
  if (hasTopic(c)) data.topic = c.topic ?? '';
  if (hasSlowmode(c)) data.slowmode = c.rateLimitPerUser ?? 0;
  if (audio(c)) {
    data.userLimit = c.userLimit ?? 0;
    data.bitrate = c.bitrate;
  }
  return data;
}
export function roleFields(r) {
  return { name: r.name, color: r.colors.primaryColor, hoist: r.hoist };
}
export function guildFields(g) {
  return {
    name: g.name,
    afkChannelId: g.afkChannelId ?? null,
    afkTimeout: g.afkTimeout,
    systemChannelId: g.systemChannelId ?? null,
  };
}
export function editableRole(r, g, who) {
  return !!(
    r &&
    r.guild?.id === g.id &&
    r.id !== g.id &&
    !r.managed &&
    !r.permissions.any([P.Administrator, P.ManageRoles, P.ManageGuild]) &&
    who.permissions.has(P.ManageRoles) &&
    (who.id === g.ownerId || who.roles.highest.comparePositionTo(r) > 0)
  );
}
export function nameOK(value, min = 1) {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    value.length >= min &&
    value.length <= 100 &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value) &&
    /[^\p{Cf}\s]/u.test(value)
  );
}
export const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
export function validatePatch(input, current, allowed) {
  const next = input.changes;
  requireThat(next && typeof next === 'object' && !Array.isArray(next));
  const keys = Object.keys(next);
  requireThat(keys.length > 0 && keys.every((k) => Object.hasOwn(allowed, k) && Object.hasOwn(current, k)));
  exact(input.previous, keys);
  for (const key of keys) {
    requireThat(allowed[key](next[key]) && next[key] !== input.previous[key]);
    requireThat(current[key] === input.previous[key], 409);
  }
  return next;
}
export function guard(guild, member, me) {
  const both = [member, me];
  function scope(permission) {
    for (const who of both) requireThat(who.permissions.has(permission), 403);
  }
  function check(c, permission = P.ManageChannels) {
    requireThat(c?.guildId === guild.id && types.includes(c.type), 403);
    for (const who of both) requireThat(c.permissionsFor(who)?.has([P.ViewChannel, permission]), 403);
    return c;
  }
  async function get(id, permission) {
    requireThat(snowflake(id));
    const c = await guild.channels.fetch(id, { force: true }).catch(() => null);
    return check(c, permission);
  }
  async function parent(id) {
    if (id === null) {
      scope(P.ManageChannels);
      return null;
    }
    const c = await get(id);
    requireThat(c.type === T.GuildCategory, 403);
    return c;
  }
  return { scope, check, get, parent };
}
