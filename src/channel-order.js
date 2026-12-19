// Shared by the panel and the bot. Keep snowflakes as decimal strings.
export const category = (c) => c.type === 'GuildCategory';
export const voice = (c) => ['GuildVoice', 'GuildStageVoice'].includes(c.type);
export const bucket = (c) => (category(c) ? 'category' : voice(c) ? 'voice' : 'text');
export function compare(a, b) {
  return (
    Number(voice(a)) - Number(voice(b)) ||
    (a.position ?? 0) - (b.position ?? 0) ||
    a.id.length - b.id.length ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}
export function arrange(items) {
  const groups = new Map(
    items
      .filter(category)
      .sort(compare)
      .map((c) => [c.id, { category: c, children: [] }])
  );
  const root = { category: null, children: [] };
  for (const item of items.filter((c) => !category(c)).sort(compare))
    (groups.get(item.parentId) ?? root).children.push(item);
  return [root, ...groups.values()];
}
export function siblings(items, selected) {
  return items
    .filter((c) => bucket(c) === bucket(selected) && (c.parentId ?? null) === (selected.parentId ?? null))
    .sort(compare);
}
