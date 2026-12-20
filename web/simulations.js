export const lines = (s) =>
  s
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean);
const norm = (s) => s.normalize('NFKC').toLowerCase().trim();
const bits = {
  ViewChannel: 10,
  SendMessages: 11,
  ManageMessages: 13,
  ReadMessageHistory: 16,
  Connect: 20,
  Speak: 21,
  UseApplicationCommands: 31,
};
const danger = [
  'Administrator',
  'ManageGuild',
  'ManageRoles',
  'ManageChannels',
  'ManageWebhooks',
  'BanMembers',
  'KickMembers',
  'MentionEveryone',
  'ModerateMembers',
  'CreateGuildExpressions',
  'CreateEvents',
];
export function permissions(inv, ids, channel, member) {
  const roles = inv.roles.filter((r) => r.id === inv.server.id || ids.includes(r.id));
  const flags = new Set(roles.flatMap((r) => r.permissions));
  const result = {};
  const admin = flags.has('Administrator');
  for (const [key, n] of Object.entries(bits)) {
    let yes = admin || flags.has(key);
    const mask = 1n << BigInt(n);
    const apply = (list) => {
      if (list.some((x) => BigInt(x.deny) & mask)) yes = false;
      if (list.some((x) => BigInt(x.allow) & mask)) yes = true;
    };
    const rows = channel?.overwrites;
    if (!admin && Array.isArray(rows)) {
      apply(rows.filter((x) => x.type === 0 && x.id === inv.server.id));
      apply(rows.filter((x) => x.type === 0 && ids.includes(x.id) && x.id !== inv.server.id));
      if (member) apply(rows.filter((x) => x.type === 1 && x.id === member));
    }
    result[key] = yes;
  }
  if (!result.ViewChannel) for (const k of Object.keys(result)) result[k] = false;
  if (!result.Connect) result.Speak = false;
  const complete =
    admin ||
    !!(
      Array.isArray(channel?.overwrites) &&
      roles.some((r) => r.id === inv.server.id) &&
      ids.every((id) => roles.some((r) => r.id === id))
    );
  return { result, admin, complete };
}
export function risk(role) {
  if (!role) return [];
  return [
    ...(role.managed || !role.editable ? ['rola chroniona lub poza hierarchią'] : []),
    ...role.permissions.filter((x) => danger.includes(x)),
  ];
}
export const botMap = {
  Mimu: 'Powitania • sprawdź szablony i salda',
  'carl-bot': 'Weryfikacja • potwierdź emoji i role',
  Martine: 'LIVE i poziomy • potwierdź reguły XP',
  Dyno: 'Moderacja • sprawdź wykluczenia i logi',
  OwO: 'Kolekcje • potrzebny eksport i zgody',
  '.fmbot': 'Last.fm • połączenia użytkowników',
  Musico: 'Muzyka • sprawdź listy odtwarzania i dostęp',
};
export function timetable(v) {
  if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(v.start)) return ['Podaj datę i godzinę lokalną.'];
  const base = Date.parse(v.start.replace(' ', 'T') + ':00Z');
  if (!Number.isFinite(base) || new Date(base).toISOString().slice(0, 16) !== v.start.replace(' ', 'T'))
    return ['Nieprawidłowa data.'];
  const fmt = new Intl.DateTimeFormat('sv-SE', {
    timeZone: v.zone,
    dateStyle: 'short',
    timeStyle: 'short',
    hourCycle: 'h23',
  });
  const step = v.repeat === 'Co tydzień' ? 7 : 1,
    total = v.repeat && v.repeat !== 'Jednorazowo' ? 4 : 1;
  const result = [];
  for (let day = 0; result.length < total && day < 32; day += step) {
    const wall = new Date(base + day * 86400000);
    if (v.repeat === 'W dni robocze' && [0, 6].includes(wall.getUTCDay())) continue;
    const target = wall.toISOString().slice(0, 16).replace('T', ' ');
    const matches = [];
    for (let offset = -12; offset <= 14; offset++) {
      const utc = new Date(+wall - offset * 3600000);
      if (fmt.format(utc) === target) matches.push(utc);
    }
    result.push(
      target +
        ' • ' +
        (matches.length === 0
          ? 'godzina nie istnieje'
          : matches.length > 1
            ? 'godzina dwuznaczna, wybierz inną'
            : matches[0].toISOString().slice(0, 16).replace('T', ' ') + ' UTC')
    );
  }
  return result;
}
export function automod(v, message, count, roles = []) {
  if (roles.some((r) => v.except.includes(r))) return ['Wyjątek dla roli'];
  const hits = [];
  const data = norm(message);
  if (lines(v.keywords).some((s) => data.includes(norm(s)))) hits.push('słowo z listy');
  if (v.links && /(?:https?:\/\/|www\.|discord\.gg\/)/i.test(data)) hits.push('odnośnik');
  if ((data.match(/<@!?\d+>|<@&\d+>|@(?:everyone|here)/g) || []).length > v.mentions) hits.push('wzmianki');
  if (count >= v.burst) hits.push('seria wiadomości');
  return hits.length ? [v.action, ...hits] : ['Brak trafień'];
}
export function snapshot(inv, v) {
  const channels = inv.channels.filter(
    (c) => v.scope === 'Cała struktura' || (v.category && (c.id === v.category || c.parentId === v.category))
  );
  return {
    schema: 1,
    guild: inv.server.id,
    channels: channels.map(({ id, type, name, position, parentId }) => ({
      id,
      type,
      name,
      position,
      parentId: parentId ?? null,
    })),
  };
}
export function diff(now, was) {
  if (
    was?.schema !== 1 ||
    now.guild !== was.guild ||
    !Array.isArray(was.channels) ||
    was.channels.length > 500
  )
    throw Error('Nieprawidłowa kopia lub inny serwer.');
  const seen = new Set(),
    out = [];
  for (const a of was.channels) {
    if (
      !a ||
      typeof a.name !== 'string' ||
      a.name.length > 100 ||
      !/^\d{17,20}$/.test(a.id) ||
      typeof a.id !== 'string' ||
      seen.has(a.id) ||
      typeof a.type !== 'string' ||
      a.type.length > 60 ||
      !(a.parentId === null || (typeof a.parentId === 'string' && /^\d{17,20}$/.test(a.parentId))) ||
      !(a.position === null || Number.isInteger(a.position))
    )
      throw Error('Nieprawidłowy kanał lub duplikat.');
    seen.add(a.id);
    const b = now.channels.find((x) => x.id === a.id);
    if (!b) {
      out.push(
        (now.channels.some((c) => norm(c.name) === norm(a.name)) ? 'Kolizja nazwy: ' : 'Brakuje: ') + a.name
      );
      continue;
    }
    for (const k of ['name', 'parentId', 'type', 'position'])
      if (a[k] !== b[k]) out.push(b.name + ' • ' + k + ' • ' + (b[k] ?? '—') + ' → ' + (a[k] ?? '—'));
  }
  return out.concat(now.channels.filter((x) => !seen.has(x.id)).map((x) => 'Tylko obecnie: ' + x.name));
}
export function report(id, v, s) {
  const inv = s.inventory,
    roles = inv?.roles ?? [],
    channels = inv?.channels ?? [],
    role = (k) => roles.find((r) => r.id === k),
    chan = (k) => channels.find((c) => c.id === k);
  const warnings = [...new Set([v.role, v.starter, v.verified, ...(v.roles ?? [])].filter(Boolean))].flatMap(
    (k) => risk(role(k)).map((x) => role(k).name + ' • ' + x)
  );
  const replace = (x) =>
    x
      .replaceAll('{user}', 'Podróżnik')
      .replaceAll('{server}', () => s.name)
      .replaceAll('{count}', String(s.memberCount));
  const date = v.start ? timetable(v) : [];
  const names = lines(v.lines || '');
  switch (id) {
    case 'permissions': {
      if (!inv) return ['Brak inwentaryzacji'];
      const { result, complete, admin } = permissions(inv, v.roles, chan(v.target));
      return [
        admin
          ? 'Administrator omija nadpisania.'
          : complete
            ? 'Wynik dla zestawu ról bez wyjątków użytkownika.'
            : 'Tylko flagi bazowe. Brak pełnych nadpisań kanału. Nie można potwierdzić dostępu.',
        ...Object.entries(result).map(
          ([k, y]) => (y ? '✓ ' : '— ') + k + (k === v.permission ? ' • ' + v.change : '')
        ),
        ...warnings,
      ];
    }
    case 'migration':
      return [
        ...Object.entries(botMap).map(
          ([name, label]) =>
            name +
            ' • ' +
            (roles.some((r) => norm(r.name) === norm(name)) ? 'zgodna nazwa roli' : 'brak dopasowania') +
            ' • ' +
            label
        ),
        ...warnings,
        'Sama rola nie potwierdza użycia komend. Reguły, stan i uprawnienia wymagają porównania z eksportem.',
      ];
    case 'automation':
    case 'event':
    case 'post':
    case 'contest':
      return [
        v.name || v.prize || v.title || 'Szkic',
        v.name && v.title ? v.title : '',
        v.message || '',
        v.footer || '',
        ...(date.length ? date : ['Bez terminu']),
      ].filter(Boolean);
    case 'onboarding':
      return [replace(v.welcome), replace(v.farewell), replace(v.boost), v.footer, ...warnings];
    case 'bulk':
      return v.channels.length
        ? v.channels.map((k) => {
            const c = chan(k);
            return c
              ? '#' +
                  c.name +
                  ' → #' +
                  v.prefix +
                  c.name +
                  ' • ' +
                  (c.rateLimitPerUser ?? c.slowmode ?? '—') +
                  ' → ' +
                  v.slow +
                  ' s' +
                  (!c.manage ? ' • brak zarządzania' : '') +
                  (v.prefix.length + c.name.length > 100 ? ' • za długa nazwa' : '')
              : 'Kanał niedostępny';
          })
        : ['Zaznacz kanały do porównania.'];
    case 'templates':
      return names.length
        ? names.map((l, i) => {
            const a = l.split('/').map((x) => x.trim());
            return (
              l +
              ' • ' +
              (a.length !== 2 || a.some((x) => !x || x.length > 100)
                ? 'popraw zapis'
                : names.slice(0, i).some((n) => norm(n) === norm(l)) ||
                    channels.some((c) => norm(c.name) === norm(a[1]))
                  ? 'kolizja'
                  : 'nowa pozycja')
            );
          })
        : ['Dodaj pozycje.'];
    case 'rules':
      return [v.event + ' → ' + v.condition + ' → ' + v.action, v.message, ...warnings];
    case 'archive':
      return [
        inv ? 'Kanały i kategorie w zakresie: ' + snapshot(inv, v).channels.length : 'Brak danych.',
        'Kopia układu nie zawiera wiadomości, ról ani nadpisań. Odtworzenie nie przywraca usuniętych ID.',
      ];
    case 'poll': {
      const a = lines(v.choices);
      return [
        v.question,
        ...a.map((x, i) => i + 1 + '. ' + x),
        a.length < 2 ||
        a.length > 10 ||
        new Set(a.map(norm)).size !== a.length ||
        a.some((x) => x.length > 55)
          ? 'Podaj 2–10 różnych odpowiedzi do 55 znaków.'
          : v.hours + ' godz.',
      ];
    }
    case 'stream-studio':
      return [
        v.live
          .replaceAll('{creator}', '@' + (v.handle || 'twórca'))
          .replaceAll('{url}', v.handle ? 'https://www.tiktok.com/@' + v.handle + '/live' : '[link LIVE]'),
        v.video.replaceAll('{creator}', '@' + (v.handle || 'twórca')),
        v.mode + ' • cel ' + v.likes,
        'Stan nieznany • most wyłączony',
      ];
    case 'genshin':
      return [
        v.region + ' • ' + v.approval,
        ...['codes', 'news', 'events', 'builds', 'coop', 'spoilers'].map(
          (k, i) =>
            ['Kody', 'Wiadomości', 'Wydarzenia', 'Buildy', 'Pomoc', 'Spoilery'][i] +
            ' → ' +
            (chan(v[k])?.name || 'bez kanału')
        ),
      ];
    case 'community':
      return [v.mode, ...lines(v.prompts), ...lines(v.awards)];
    case 'music':
      return [v.period + ' • kolejka ' + lines(v.tracks).length + ' / ' + v.max, ...lines(v.tracks)];
    case 'economy':
      return [v.season + ' • ' + v.daily + ' ' + v.currency + ' dziennie', ...lines(v.shop)];
    case 'adventures':
      return [v.title + ' • ' + v.element, v.mode + ' • ' + v.duration + ' min • nagroda ' + v.reward];
    case 'gaming':
      return [v.game + ' • ' + v.format + ' • ' + v.limit + ' miejsc', ...date, ...lines(v.mods)];
    case 'automod':
      return [lines(v.keywords).length + ' reguł słownych • ' + v.action];
    case 'activity':
      return [v.xp + ' XP co ' + v.cooldown + ' s • nagroda od poziomu ' + v.level, v.reply, ...warnings];
    case 'moderation':
      return [v.action + ' • próg ' + v.count, v.reason, ...warnings];
    case 'members':
      return [v.operation + ' • ' + v.days + ' dni', ...warnings];
    case 'servertools':
      return [
        'Limit pokoju: ' + v.capacity,
        'Po opróżnieniu: ' + v.empty + ' min',
        'Zgłoszenia • ' + v.claim,
        ...risk(role(v.helper)),
      ];
    case 'emoji':
      return [
        v.plan,
        /^[a-zA-Z0-9_]{2,32}$/.test(v.name) ? v.name : 'Nazwa od 2 do 32 znaków ASCII, cyfry i podkreślenia.',
        ...warnings,
      ];
    case 'gpolicy':
      return [
        s.name + ' → ' + (v.name || s.name),
        'Weryfikacja • ' + v.verification,
        'Powiadomienia • ' + v.notifications,
        'Filtr • ' + v.filter,
        ...(v.rules && v.rules === v.updates
          ? ['Regulamin i aktualizacje współdzielą kanał. Sprawdź widoczność dla członków.']
          : []),
        ...['rules', 'updates', 'system']
          .filter((k) => v[k] && !chan(v[k])?.view)
          .map((k) => 'Brak potwierdzenia widoczności • ' + k),
      ];
    case 'discussion': {
      const tags = lines(v.tags);
      return [
        v.kind + ' • ' + (v.name || 'uzupełnij nazwę'),
        v.topic,
        ...(v.kind === 'Forum'
          ? [
              tags.length + ' / 20 tagów',
              ...((v.required && !tags.length) ||
              tags.length > 20 ||
              tags.some((t) => t.length > 20) ||
              new Set(tags.map(norm)).size !== tags.length
                ? ['Sprawdź liczbę, długość i powtórzenia tagów.']
                : []),
            ]
          : []),
        ...(v.kind.startsWith('Wątek')
          ? [chan(v.parent)?.name || 'Wybierz kanał nadrzędny', v.archive]
          : [chan(v.category)?.name || 'Bez kategorii']),
      ];
    }
    case 'rankplan': {
      const r = role(v.role),
        b = role(v.below);
      if (!r) return ['Wybierz rolę.'];
      const list = [...roles].sort((a, b) => b.position - a.position).filter((x) => x.id !== r.id);
      const pos = list.findIndex((x) => x.id === v.below);
      if (v.kind === 'Przenieś' && pos >= 0) list.splice(pos + 1, 0, r);
      return [
        r.name + ' • ' + v.kind,
        ...warnings,
        ...(v.kind === 'Przenieś'
          ? pos < 0 || b.id === s.id
            ? ['Wybierz inną rolę docelową.']
            : [...risk(b), ...list.map((x, i) => i + 1 + '. ' + x.name)]
          : v.kind === 'Zmień wygląd'
            ? [(v.name || r.name) + ' • ' + v.color]
            : [
                'Utrata ID i przypisań jest nieodwracalna.',
                'Jawne nadpisania roli w dostępnych danych: ' +
                  (channels.every((c) => Array.isArray(c.overwrites))
                    ? channels.filter((c) => c.overwrites.some((o) => o.id === r.id)).length
                    : 'brak pełnych danych'),
              ]),
      ];
    }
    case 'calendar':
      return [
        'Godzina ' +
          String(v.hour).padStart(2, '0') +
          ':' +
          String(v.minute).padStart(2, '0') +
          ' • ' +
          v.zone,
        ...['Pon.', 'Wt.', 'Śr.', 'Czw.', 'Pt.', 'Sob.', 'Niedz.'].map(
          (d, i) => d + ' • ' + (v['d' + i] || 'wolne')
        ),
      ];
    case 'sources': {
      let official = false;
      try {
        const u = new URL(v.url);
        official = u.origin === 'https://genshin.hoyoverse.com' && !u.username && !u.password;
      } catch {}
      return [
        v.source + ' • ' + v.title,
        v.source === 'Spoiler'
          ? 'Materiał niepotwierdzony • osobny kanał spoilerów.'
          : official
            ? 'Domena oficjalna. Treść wymaga sprawdzenia.'
            : 'Niepotwierdzona domena • wstrzymaj publikację.',
        v.code ? 'Kod nieweryfikowany • ' + v.code : '',
        ...date,
      ];
    }
    case 'coop':
      return [
        v.region + ' • ' + v.mode + ' • ' + v.size + ' miejsca',
        'Poziom świata ' + v.world + ' • ważność ' + v.expires + ' min',
        v.goal,
      ];
    case 'seasons':
      return [
        v.name + ' • ' + v.days + ' dni',
        ...date,
        ...lines(v.quests).map((q) => q + ' • ' + v.points + ' pkt'),
        ...lines(v.awards),
      ];
    case 'obs':
      return [v.name + ' • cel ' + v.goal, v.challenge, v.palette];

    case 'layout':
      return [
        v.plan +
          ' • ' +
          (chan(v.target)?.name || role(v.role)?.name || 'wybierz obiekt') +
          ' → ' +
          (v.name || chan(v.category)?.name || v.position),
        ...warnings,
        'Usunięcie obiektu jest nieodwracalne.',
      ];
    default:
      return ['Konfiguracja próbna'];
  }
}
