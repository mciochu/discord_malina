// The only operations supported by the already deployed Discord process.
export const legacy = Object.freeze([
  'inventory',
  'changes',
  'announcements',
  'channels',
  'structure',
  'roles',
  'settings',
]);
export function allowed(op, input) {
  if (['guilds', 'view', 'refresh'].includes(op)) return true;
  if (op === 'toggle') return legacy.includes(input?.id);
  if (op === 'announcements') return !Object.hasOwn(input ?? {}, 'embed');
  if (op === 'structure') return input?.action !== 'drag';
  return ['roles', 'channels', 'settings'].includes(op);
}
