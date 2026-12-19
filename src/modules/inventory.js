import { inspect } from '../inventory.js';
export async function run({client,guildId}) {
  const snapshot = await inspect(client,guildId);
  return {channels:snapshot.channels.length,roles:snapshot.roles.length,members:snapshot.server.memberCount};
}
