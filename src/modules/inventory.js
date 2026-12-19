import { inspect } from '../inventory.js';
export async function run({ client, guildId }) {
  return inspect(client, guildId);
}
