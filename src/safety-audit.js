const risks = new Map([
  ['Administrator','critical'],
  ['ManageGuild','high'], ['ManageRoles','high'], ['ManageChannels','high'],
  ['ManageWebhooks','high'], ['BanMembers','high'], ['KickMembers','high'],
  ['ModerateMembers','medium'], ['MentionEveryone','medium'],
  ['ManageMessages','medium'], ['ManageGuildExpressions','medium']
]);
export function auditPermissions(inventory) {
  const findings = [];
  if (!inventory) return findings;
  for (const role of inventory.roles ?? []) {
    const permissions = role.permissions.filter(p => risks.has(p));
    if (!permissions.length) continue;
    const everyone = role.id === inventory.server.id;
    const level = everyone || permissions.includes('Administrator') ? 'critical' :
      permissions.some(p => risks.get(p)==='high') ? 'high' : 'medium';
    findings.push({role:role.name,id:role.id,level,permissions,everyone,managed:role.managed});
  }
  const order = {critical:0,high:1,medium:2};
  return findings.sort((a,b)=>order[a.level]-order[b.level] || a.role.localeCompare(b.role));
}
export function reversePatch(op, input) {
  if (!['channels','roles','settings','permissions'].includes(op) || !input?.changes || !input?.previous) return null;
  if (op === 'roles' && input.action !== 'edit') return null;
  return { op, input:{...input,previous:input.changes,changes:input.previous} };
}
