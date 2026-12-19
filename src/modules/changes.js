const labels = {
  channelCreate: 'Utworzono kanał',
  channelDelete: 'Usunięto kanał',
  roleCreate: 'Utworzono rolę',
  roleUpdate: 'Zmieniono rolę',
  channelUpdate: 'Zmieniono kanał',
  roleDelete: 'Usunięto rolę',
};
export function event({ store, guildId }, type, item) {
  if (Object.hasOwn(labels, type))
    store.record(guildId, 'Discord', labels[type], (item.name ?? item.id).slice(0, 100));
}
