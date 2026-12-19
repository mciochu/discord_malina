export const channelTypes = {
  GuildText: 'Tekstowy',
  GuildVoice: 'Głosowy',
  GuildCategory: 'Kategoria',
  GuildAnnouncement: 'Ogłoszeniowy',
  GuildStageVoice: 'Scena',
  GuildForum: 'Forum',
  GuildMedia: 'Media',
};
export const channelIcon = (c) =>
  ({
    GuildText: '#',
    GuildVoice: '◖))',
    GuildCategory: '▾',
    GuildAnnouncement: '◈',
    GuildStageVoice: '◉',
    GuildForum: '▤',
    GuildMedia: '▧',
  })[c.type] || '◇';
export function input(value = '', type = 'text', opts = {}) {
  const x = document.createElement('input');
  x.type = type;
  if (type === 'checkbox') x.checked = !!value;
  else x.value = value ?? '';
  Object.assign(x, opts);
  if (type === 'number') x.required = true;
  return x;
}
export function select(items, value) {
  const s = document.createElement('select');
  for (const [id, label] of items) s.add(new Option(label, id, false, String(value ?? '') === String(id)));
  return s;
}
export function patch(current, fields) {
  const previous = {},
    changes = {};
  for (const [key, read] of Object.entries(fields)) {
    const value = read();
    if (value !== current[key]) {
      previous[key] = current[key];
      changes[key] = value;
    }
  }
  return { previous, changes };
}
export function character(el, name, file, description) {
  const image = el('img', 'character-image');
  image.src = '/assets/' + file + '.png';
  image.alt = '';
  image.loading = 'lazy';
  return el(
    'section',
    'character-banner',
    el(
      'div',
      'character-copy',
      el('span', 'character-kicker', 'Helltaker • ' + name),
      el('p', '', description)
    ),
    image
  );
}
