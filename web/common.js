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
export function character(el, name, file, description, { section, number, server, actions, status } = {}) {
  const image = el('img', 'character-image');
  image.src = '/assets/' + file + '.png';
  image.alt = '';
  image.decoding = 'async';
  image.fetchPriority = 'high';
  const banner = el(
    'section',
    'character-banner',
    el(
      'div',
      'character-copy',
      el('div', 'character-kicker', el('span', '', 'MALINA / ' + number), el('span', '', section)),
      el('div', 'character-name', name),
      el('h1', 'chapter-title', section),
      el('p', 'character-description', description),
      status,
      el('div', 'hero-server', 'SERWER', el('strong', '', server)),
      actions
    ),
    el(
      'div',
      'character-stage',
      el('span', 'stage-watermark', number),
      el('div', 'stage-halo'),
      image,
      el('span', 'stage-caption', name + ' / HELLTAKER')
    )
  );
  banner.dataset.character = file;
  return banner;
}
