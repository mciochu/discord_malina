const labels = {
  channelCreate: 'Utworzono kanał',
  channelDelete: 'Usunięto kanał',
  roleCreate: 'Utworzono rolę',
  roleDelete: 'Usunięto rolę',
};
export function event({ store, guildId }, type, item) {
  if (Object.hasOwn(labels, type)) store.record(guildId, 'Discord', labels[type], item.name.slice(0, 100));
}
