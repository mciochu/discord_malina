import { AuditLogEvent, PermissionFlagsBits as P } from 'discord.js';
import { requireThat } from './policy.js';
const key = (member, role) => member + ':' + role;
const namespace = 'temporary-role-ownership';
export function revokeLease(store, g, member, role) {
  store.remove(g, namespace, key(member, role));
}
export function memberRolesChanged(store, before, after) {
  for (const role of before.roles.cache.keys())
    if (!after.roles.cache.has(role)) revokeLease(store, after.guild.id, after.id, role);
}
export function reason(id) {
  return 'Malina temporary grant ' + id;
}
export async function grant(store, guild, target, r, me, actor, minutes, id) {
  requireThat(me.permissions.has(P.ViewAuditLog), 403);
  const k = key(target.id, r.id);
  const data = { kind: 'temporaryRole', member: target.id, role: r.id };
  const expires = Date.now() + minutes * 60000;
  // A crash cannot orphan the grant without a job. Unknown outcomes require audit evidence.
  store.enqueue(id, guild.id, actor, expires, data);
  store.put(guild.id, namespace, k, { id, expires }, 100);
  await target.roles.add(r, reason(id));
}
export async function expire(store, g, job) {
  const { member: user, role } = job.data;
  const owned = () => store.get(g.id, namespace, key(user, role))?.id === job.id;
  if (!owned()) return 'unowned';
  const done = (status) => {
    if (owned()) revokeLease(store, g.id, user, role);
    return status;
  };
  const me = await g.members.fetchMe({ force: true });
  requireThat(me.permissions.has([P.ViewAuditLog, P.ManageRoles]), 403);
  let r, member;
  try {
    r = await g.roles.fetch(role, { force: true });
    if (!r) return done('absent');
    member = await g.members.fetch({ user, force: true });
  } catch (e) {
    if (e.status === 404 && [10007, 10011].includes(e.code)) return done('absent');
    throw e;
  }
  requireThat(member, 503);
  if (!member.roles.cache.has(role)) return done('absent');
  requireThat(
    !r.managed && r.id !== g.id && me.roles.highest.comparePositionTo(r) > 0 && member.manageable,
    403
  );
  const audit = await g.fetchAuditLogs({ type: AuditLogEvent.MemberRoleUpdate, limit: 100 });
  const latest = [...audit.entries.values()].find(
    (e) =>
      e.targetId === user &&
      e.changes?.some((c) => ['$add', '$remove'].includes(c.key) && c.new?.some((x) => x.id === role))
  );
  if (!latest) throw Error('Missing audit evidence');
  if (
    latest.executorId !== me.id ||
    latest.reason !== reason(job.id) ||
    !latest.changes.some((c) => c.key === '$add' && c.new?.some((x) => x.id === role))
  )
    return done('changed');
  if (!owned()) return 'unowned';
  await member.roles.remove(r, 'Malina • wygaśnięcie potwierdzonego przydziału');
  return done('expired');
}
export function roomSignature(c) {
  return JSON.stringify([
    c.name,
    c.parentId,
    c.bitrate,
    c.userLimit,
    c.rtcRegion,
    c.nsfw,
    c.videoQualityMode,
    [...(c.permissionOverwrites?.cache?.values() ?? [])]
      .map((o) => [o.id, o.type, String(o.allow.bitfield), String(o.deny.bitfield)])
      .sort((a, b) => a[0].localeCompare(b[0])),
  ]);
}
export async function cleanupOne(g, store, x, now, enabled) {
  const forget = () => store.remove(g.id, 'rooms', x.key);
  const owned = () => store.get(g.id, 'rooms', x.key)?.signature === x.data.signature;
  const valid = (c) => c && c.type === 2 && c.guildId === g.id && roomSignature(c) === x.data.signature;
  if (!x.data.signature || !owned()) return;
  const first = await g.channels.fetch(x.key, { force: true });
  if (!valid(first)) {
    if (owned()) forget();
    return;
  }
  if (!owned()) return;
  if (first.members.size || !first.deletable) {
    if (x.data.emptySince) store.put(g.id, 'rooms', x.key, { ...x.data, emptySince: null });
    return;
  }
  if (!x.data.emptySince) {
    store.put(g.id, 'rooms', x.key, { ...x.data, emptySince: now });
    return;
  }
  if (now - x.data.emptySince < 90000) return;
  const latest = await g.channels.fetch(x.key, { force: true });
  if (
    !valid(latest) ||
    latest.members.size ||
    !latest.deletable ||
    !enabled() ||
    !owned() ||
    store.get(g.id, 'rooms', x.key).emptySince !== x.data.emptySince
  )
    return;
  await latest.delete('Malina • pusty pokój tymczasowy');
  forget();
}
