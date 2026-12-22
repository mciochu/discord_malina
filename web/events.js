const check = (value, msg = 'Nieprawidłowa zmiana stanu.') => {
  if (!value) throw Error(msg);
};
const text = (s) => typeof s === 'string' && s.trim().length > 0 && s.length <= 160;
export function election({ options, until, multiple = false, winners = 1 }) {
  check(
    Array.isArray(options) &&
      options.length >= 2 &&
      options.length <= 100 &&
      options.every(text) &&
      new Set(options).size === options.length &&
      Number.isSafeInteger(until) &&
      Number.isInteger(winners) &&
      winners >= 1 &&
      winners <= options.length
  );
  const votes = new Map();
  function result(now) {
    const count = options.map(() => 0);
    for (const ids of votes.values()) for (const id of ids) count[id]++;
    const order = options.map((name, i) => ({ name, votes: count[i] })).sort((a, b) => b.votes - a.votes);
    const tie = !!order[winners] && order[winners - 1].votes === order[winners].votes;
    return {
      order,
      participants: votes.size,
      closed: now >= until,
      tie,
      victors: now >= until && !tie ? order.slice(0, winners).filter((o) => o.votes) : [],
    };
  }
  return {
    result,
    vote(alias, ids, now) {
      check(
        text(alias) &&
          now < until &&
          Array.isArray(ids) &&
          (multiple || ids.length <= 1) &&
          ids.every((id) => Number.isInteger(id) && id >= 0 && id < options.length) &&
          new Set(ids).size === ids.length
      );
      const key = alias.trim().toLowerCase();
      check(votes.has(key) || votes.size < 5000);
      if (ids.length) votes.set(key, [...ids]);
      else votes.delete(key);
      return result(now);
    },
  };
}
export function attend(state, alias, consent, limit) {
  check(text(alias) && Number.isInteger(limit) && limit >= 2 && limit <= 100);
  const people = [...state.confirmed, ...state.waiting];
  const key = alias.trim().toLowerCase();
  if (consent === true) {
    if (!people.includes(key)) {
      check(people.length < 200);
      people.push(key);
    }
  } else if (consent === false) {
    const i = people.indexOf(key);
    if (i >= 0) people.splice(i, 1);
  } else check(false);
  return { confirmed: people.slice(0, limit), waiting: people.slice(limit) };
}
export function caseStep(state, action, actor, isStaff, allowReopen = false) {
  check(text(actor));
  if (action === 'open') {
    check(!state);
    return { phase: 'open', owner: actor, staff: null, log: ['open'] };
  }
  check(state && state.log.length < 40);
  const mine = state.owner === actor;
  const staff = isStaff && (!state.staff || actor === state.staff);
  const next = { ...state, log: [...state.log, action] };
  switch (action) {
    case 'claim':
      check(isStaff && !mine && !state.staff && state.phase === 'open');
      next.staff = actor;
      next.phase = 'claimed';
      break;
    case 'close':
      check((mine || staff) && ['open', 'claimed'].includes(state.phase));
      next.phase = 'closed';
      break;
    case 'appeal':
      check(mine && state.phase === 'closed' && !state.appealed);
      next.appealed = true;
      next.phase = 'appeal';
      break;
    case 'uphold':
    case 'reverse':
      check(isStaff && !mine && state.phase === 'appeal' && actor !== state.staff);
      next.phase = action === 'uphold' ? 'closed' : 'reversed';
      next.reviewer = actor;
      break;
    case 'reopen':
      check(state.phase === 'closed' && (staff || (mine && allowReopen)));
      next.phase = 'open';
      next.staff = null;
      break;
    default:
      check(false);
  }
  return next;
}
export function playlist(tracks, max) {
  check(tracks.length <= max && tracks.every(text));
  let current = 0,
    paused = true;
  return (action) => {
    check(tracks.length > 0, 'Lista utworów jest pusta.');
    if (action === 'next') {
      current = (current + 1) % tracks.length;
      paused = false;
    } else if (action === 'toggle') paused = !paused;
    else if (action === 'stop') {
      current = 0;
      paused = true;
    } else check(false);
    return { current: tracks[current], paused, index: current + 1, size: tracks.length };
  };
}
export function calendar(week, quiet = []) {
  check(week.length === 7 && week.every(text) && quiet.every((i) => Number.isInteger(i) && i >= 0 && i < 7));
  return week.map((title, i) => ({ day: i, title, skipped: quiet.includes(i) }));
}

export function leaguePlan(people) {
  check(
    people.length >= 2 && people.length <= 32 && new Set(people).size === people.length,
    'Podaj od 2 do 32 różnych ochotników.'
  );
  let pool = [...people];
  if (pool.length % 2) pool.push(null);
  return Array.from({ length: pool.length - 1 }, () => {
    const pairs = [];
    for (let i = 0; i < pool.length / 2; i++)
      if (pool[i] && pool[pool.length - i - 1]) pairs.push([pool[i], pool[pool.length - i - 1]]);
    pool.splice(1, 0, pool.pop());
    return pairs;
  });
}
