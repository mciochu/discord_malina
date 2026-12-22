// Public metadata must be refreshed or removed. Batch videos.list, never re-run search.
const day = 86400000;
export function refreshTracks(room, now) {
  return [
    room.current,
    ...room.queue,
    ...room.pending,
    ...room.history,
    ...room.lists.flatMap((l) => l.tracks),
  ].filter((t) => t && now - t.checked >= 25 * day);
}
export function updateTracks(room, now, updates) {
  const refresh = (t) => {
    if (!t) return null;
    if (updates.has(t.video)) {
      const row = updates.get(t.video);
      return row ? { ...t, ...row } : null;
    }
    return now - t.checked < 29 * day ? t : null;
  };
  const list = (rows) => rows.map(refresh).filter(Boolean);
  room.current = refresh(room.current);
  room.pending = list(room.pending);
  room.history = list(room.history);
  room.queue = list(room.queue);
  for (const l of room.lists) {
    l.tracks = list(l.tracks);
    if (!l.tracks.length && room.config.fallback === l.id) room.config.fallback = '';
  }
}
