import { randomUUID } from 'node:crypto';
import { requireThat } from './policy.js';
const hour = 3600000,
  day = 24 * hour;
const clean = (value, max = 200) => {
  requireThat(typeof value === 'string' && value.trim() && value.trim().length <= max);
  return value.trim();
};
const short = () => randomUUID().replaceAll('-', '').slice(0, 10);
function prune(store, guild, ns, now) {
  for (const x of store.list(guild, ns, 100))
    if (x.data.expires && x.data.expires <= now) store.remove(guild, ns, x.key);
}
export function social(store, guild, user, action, text, now) {
  const cfg = store.get(guild, 'community', 'settings') || {};
  if (['lfg', 'ekipy', 'dolacz'].includes(action)) {
    requireThat(cfg.gaming, 403);
    prune(store, guild, 'lfg', now);
    if (action === 'lfg') {
      const description = clean(text, 160);
      const old = store.list(guild, 'lfg').find((x) => x.data.owner === user);
      const key = old?.key || short();
      store.put(
        guild,
        'lfg',
        key,
        { description, owner: user, members: [user], expires: now + 6 * hour },
        100
      );
      return 'Ogłoszenie LFG ' + key + ': ' + description + ' (6 godzin).';
    }
    if (action === 'ekipy')
      return (
        store
          .list(guild, 'lfg')
          .slice(0, 12)
          .map((x) => x.key + ' • ' + x.data.description + ' • ' + x.data.members.length + ' osób')
          .join('\n') || 'Nie ma aktywnych ekip.'
      );
    const id = clean(text, 10),
      entry = store.get(guild, 'lfg', id);
    requireThat(entry && entry.expires > now, 404);
    if (entry.members.includes(user)) return 'Już należysz do ekipy.';
    requireThat(entry.members.length < 20, 409);
    entry.members.push(user);
    store.put(guild, 'lfg', id, entry, 100);
    return 'Dołączono do: ' + entry.description + '. Uczestnicy mogą sprawdzić ogłoszenie komendą ekipy.';
  }
  if (['ankieta', 'glos', 'wyniki'].includes(action)) {
    requireThat(cfg.polls, 403);
    if (action === 'ankieta') {
      const [question, ...options] = text.split('|').map((x) => x.trim());
      clean(question, 100);
      requireThat(
        options.length >= 2 &&
          options.length <= 5 &&
          options.every((x) => x && x.length <= 40) &&
          new Set(options).size === options.length
      );
      prune(store, guild, 'polls', now);
      const id = short();
      store.put(guild, 'polls', id, { question, options, votes: {}, expires: now + day }, 100);
      return (
        'Ankieta ' +
        id +
        ': ' +
        question +
        '\n' +
        options.map((x, i) => i + 1 + '. ' + x).join('\n') +
        '\nGłos: ' +
        id +
        ' 1'
      );
    }
    if (action === 'glos' || action === 'wyniki') {
      prune(store, guild, 'polls', now);
      if (action === 'wyniki' && !text.trim())
        return (
          store
            .list(guild, 'polls')
            .slice(0, 12)
            .map((x) => x.key + ' • ' + x.data.question)
            .join('\n') || 'Brak aktywnych ankiet.'
        );
      const [id, n] = text.trim().split(/\s+/),
        p = store.get(guild, 'polls', id);
      requireThat(p && p.expires > now, 404);
      if (action === 'glos') {
        const choice = Number(n);
        requireThat(Number.isInteger(choice) && choice >= 1 && choice <= p.options.length);
        requireThat(Object.hasOwn(p.votes, user) || Object.keys(p.votes).length < 5000, 409);
        p.votes[user] = choice;
        store.put(guild, 'polls', id, p, 100);
        return 'Głos zapisany.';
      }
      return (
        p.question +
        '\n' +
        p.options
          .map((x, i) => x + ': ' + Object.values(p.votes).filter((v) => v === i + 1).length)
          .join('\n')
      );
    }
  }
  if (action === 'zadanie') {
    requireThat(cfg.tasks, 403);
    const tasks = [
      'Pomóż komuś znaleźć ekipę.',
      'Odpowiedz na pytanie w kanale pomocy.',
      'Przywitaj nową osobę na serwerze.',
    ];
    return 'Zadanie dnia • ' + tasks[Math.floor(now / day) % tasks.length];
  }
  return null;
}
