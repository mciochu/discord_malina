import { botMap, risk, lines } from './simulations.js';
const check = (condition, message = 'Nieprawidłowe dane') => {
  if (!condition) throw Error(message);
};
export function migrationCheck(doc, inventory) {
  check(
    doc?.schema === 1 &&
      doc.guild === inventory.server.id &&
      Array.isArray(doc.entries) &&
      doc.entries.length <= 500,
    'Sprawdź identyfikator serwera i format zestawienia.'
  );
  const result = [],
    keys = new Set();
  for (const x of doc.entries) {
    check(
      x &&
        Object.keys(x).every((k) => ['integration', 'feature', 'role', 'channel', 'confirmed'].includes(k)) &&
        typeof x.integration === 'string' &&
        Object.hasOwn(botMap, x.integration) &&
        typeof x.feature === 'string' &&
        x.feature.trim() &&
        x.feature.length <= 80 &&
        typeof x.confirmed === 'boolean'
    );
    const label = x.integration + ' • ' + x.feature;
    const key = label.toLowerCase();
    check(!keys.has(key), 'Powtórzony wpis');
    keys.add(key);
    const warnings = [];
    if (x.role != null) {
      const r = inventory.roles.find((a) => a.id === x.role);
      if (!r) warnings.push('brak roli');
      else warnings.push(...risk(r));
    }
    if (x.channel != null) {
      const c = inventory.channels.find((a) => a.id === x.channel);
      if (!c) warnings.push('brak kanału');
      else if (!c.view) warnings.push('brak wglądu');
      else if (!c.send) warnings.push('brak wysyłania');
    }
    result.push(
      label +
        ' • ' +
        (x.confirmed ? 'potwierdzenie administratora' : 'do potwierdzenia') +
        (warnings.length ? ' • ' + warnings.join(', ') : '')
    );
  }
  return result;
}
export function csvCheck(text) {
  const rows = lines(text);
  const header=rows.shift();
  const old=header==='user_id,xp,coins';
  check((header==='user_id,xp'||old) && rows.length > 0 && rows.length <= 10000);
  let xp = 0;
  const ids = new Set();
  for (const row of rows) {
    // Older exports can carry one extra numeric field. Only XP is imported for analysis.
    const match = (old ? /^([1-9]\d{16,19}),(\d{1,9}),\d{1,9}$/ : /^([1-9]\d{16,19}),(\d{1,9})$/).exec(row);
    check(
      match && !ids.has(match[1]),
      'Błędny lub powtórzony wiersz ' + (ids.size + 2)
    );
    ids.add(match[1]);
    xp += Number(match[2]);
  }
  return { rows: ids.size, xp };
}
export function liveState(previous = {}, event, now = Date.now()) {
  const state = { ...previous };
  if (event?.kind === 'pulse' || event?.kind === 'end') {
    check(typeof event.room === 'string' && /^[1-9]\d{8,24}$/.test(event.room));
    if (event.kind === 'end') {
      if (state.room === event.room && !state.ended) state.ended = now;
    } else if (!state.room || state.room !== event.room) {
      if (!(state.closed || []).includes(event.room))
        return {
          room: event.room,
          started: now,
          last: now,
          closed: [...(state.closed || []), state.room].filter(Boolean).slice(-20),
          status: 'online',
        };
    } else if (!state.ended) state.last = now;
  }
  state.status = state.ended
    ? 'offline'
    : state.last != null && now - state.last < 60000
      ? 'online'
      : 'unknown';
  return state;
}
export function votePack(votes) {
  const result = [];
  for (const [id, vote] of votes) {
    result.push(vote);
    votes.delete(id);
    if (result.length === 50) break;
  }
  return result;
}
export const retryMs = (attempt, rand = Math.random) =>
  Math.min(120000, 1000 * 2 ** Math.min(7, attempt) + Math.floor(rand() * 1000));
export function makeStudio() {
  let session,
    markers = [],
    series = [],
    q = [],
    likes = 0,
    peak = 0,
    viewers = 0,
    votes = new Map();
  function inspect(now) {
    session = liveState(session, null, now);
    q = q.filter((x) => x.expires > now);
    return {
      status: session.status,
      likes,
      viewers,
      peak,
      markers: [...markers],
      series: [...series],
      questions: q.filter((x) => x.ok).map((x) => x.text),
      pending: q.filter((x) => !x.ok).length,
      counts: Array.from({ length: 5 }, (_, i) => [...votes.values()].filter((x) => x === i + 1).length),
    };
  }
  return {
    inspect,
    run(action, payload = {}, now = Date.now()) {
      if (action === 'pulse' || action === 'end') {
        const next = liveState(session, { kind: action, room: payload.room }, now);
        if (next.room !== session?.room) {
          markers = [];
          series = [];
          q = [];
          votes.clear();
          likes = 0;
          peak = 0;
          viewers = 0;
        }
        session = next;
        if (action === 'pulse' && session.room === payload.room && session.status === 'online') {
          check(
            [payload.likes, payload.viewers].every((n) => Number.isSafeInteger(n) && n >= 0 && n <= 100000000)
          );
          likes = Math.max(likes, payload.likes);
          viewers = payload.viewers;
          peak = Math.max(peak, viewers);
          series = [...series.slice(-59), { time: now, viewers, likes }];
        }
      } else {
        check(inspect(now).status === 'online', 'Brak bieżącego sygnału');
        if (action === 'mark') {
          check(markers.length < 100);
          markers.push({
            second: Math.floor((now - session.started) / 1000),
            label: String(payload.label || 'Klip').slice(0, 80),
          });
        }
        if (action === 'ask') {
          check(
            payload.consent === true &&
              typeof payload.text === 'string' &&
              payload.text.trim() &&
              payload.text.length <= 240 &&
              q.length < 20
          );
          q.push({ text: payload.text.trim().replaceAll('@', '＠'), expires: now + 120000, ok: false });
        }
        if (['approve', 'reject'].includes(action)) {
          const x = q.find((y) => !y.ok);
          check(x, 'Kolejka jest pusta');
          if (action === 'approve') x.ok = true;
          else q = q.filter((y) => y !== x);
        }
        if (action === 'vote') {
          check(
            typeof payload.alias === 'string' &&
              payload.alias.length <= 32 &&
              payload.alias.trim() &&
              Number.isInteger(payload.choice) &&
              payload.choice >= 1 &&
              payload.choice <= 5
          );
          votes.set(payload.alias, payload.choice);
        }
      }
      if (session?.ended) q = [];
      return inspect(now);
    },
  };
}
export function compareBuilds(left, right) {
  const names = ['CR (%)', 'CD (%)', 'ER (%)', 'ATK', 'EM'];
  const parse = (text) => {
    const a = text.split('/').map((x) => x.trim());
    check(
      a.length === 5 && a.every((x) => /^\d{1,6}([.,]\d{1,3})?$/.test(x)),
      'Podaj pięć statystyk rozdzielonych ukośnikiem.'
    );
    return a.map((x) => Number(x.replace(',', '.')));
  };
  const a = parse(left),
    b = parse(right);
  return names.map(
    (k, i) =>
      k +
      ' • ' +
      a[i] +
      ' → ' +
      b[i] +
      ' (' +
      (b[i] > a[i] ? '+' : '') +
      Number((b[i] - a[i]).toFixed(3)) +
      ')'
  );
}
export function resinTime(current, goal, minutes) {
  check(
    Number.isInteger(current) &&
      current >= 0 &&
      current <= 1000 &&
      Number.isInteger(goal) &&
      goal >= current &&
      goal <= 1000 &&
      Number.isInteger(minutes) &&
      minutes > 0 &&
      minutes <= 60
  );
  return (goal - current) * minutes;
}
export function pity(pulls, cap, guaranteed) {
  check(
    Number.isInteger(pulls) && Number.isInteger(cap) && cap >= 1 && cap <= 500 && pulls >= 0 && pulls < cap
  );
  return { toRarity: cap - pulls, toTarget: guaranteed ? cap - pulls : null };
}
export function materials(text) {
  return lines(text).map((row) => {
    const [name, have, need, ...extra] = row.split('/').map((x) => x.trim());
    check(name && /^\d{1,7}$/.test(have) && /^\d{1,7}$/.test(need) && !extra.length);
    return name + ' • brakuje ' + Math.max(0, Number(need) - Number(have));
  });
}
export function teams(data, limit = 100) {
  const people = lines(data).map((row) => {
    const [name, n, ...extra] = row.split('/').map((x) => x.trim());
    check(name.length > 0 && name.length <= 40 && /^\d{1,4}$/.test(n) && !extra.length);
    return { name, score: Number(n) };
  });
  check(
    people.length >= 2 &&
      people.length <= limit &&
      new Set(people.map((x) => x.name.toLowerCase())).size === people.length,
    'Sprawdź liczbę osób lub powtórzenia.'
  );
  const sorted = people.sort((a, b) => b.score - a.score);
  const groups = [
    { total: 0, members: [] },
    { total: 0, members: [] },
  ];
  for (const p of sorted) {
    const [a, b] = groups;
    const g =
      a.members.length !== b.members.length
        ? a.members.length < b.members.length
          ? a
          : b
        : a.total <= b.total
          ? a
          : b;
    g.total += p.score;
    g.members.push(p.name);
  }
  return groups;
}
export function bracket(people) {
  check(
    Array.isArray(people) &&
      people.length >= 2 &&
      people.length <= 100 &&
      new Set(people).size === people.length
  );
  return people
    .slice(0, Math.ceil(people.length / 2))
    .map((name, i) => [name, i === people.length - 1 - i ? null : people[people.length - 1 - i]]);
}
export function draw(pool, n, random = Math.random) {
  const entries = [...new Set(lines(pool))];
  check(Number.isInteger(n) && n >= 1 && entries.length >= n && entries.length <= 1000);
  return Array.from({ length: n }, () => entries.splice(Math.floor(random() * entries.length), 1)[0]);
}
