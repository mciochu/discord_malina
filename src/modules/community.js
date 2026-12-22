import { exact, requireThat } from '../policy.js';
export async function action({ guild, input, store }) {
  exact(input, ['action', 'setting', 'enabled']);
  requireThat(
    input.action === 'configure' &&
      ['polls', 'tasks', 'gaming', 'living'].includes(input.setting) &&
      typeof input.enabled === 'boolean'
  );
  const current = store.get(guild.id, 'community', 'settings') || {};
  store.put(guild.id, 'community', 'settings', { ...current, [input.setting]: input.enabled });
  return 'Zmieniono ustawienia wspólnego grania';
}
