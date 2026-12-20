import { character } from './common.js';
import { channelWorkspace } from './channels.js';
import { roleWorkspace, guildSettings } from './admin.js';
const root = document.querySelector('#app'),
  notice = document.querySelector('#notice');
let session,
  server,
  tab = 'Przegląd',
  timer,
  revision = 0,
  busy = false;
const icons = {
  Przegląd: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  Moduły: 'M12 2l10 5-10 5L2 7z M2 12l10 5 10-5 M2 17l10 5 10-5',
  Kanały: 'M4 8h16M3 16h16M10 3L6 21M18 3l-4 18',
  Role: 'M12 3l8 3v6q0 6-8 10-8-4-8-10V6z M9 12l2 2 4-5',
  Ogłoszenia: 'M3 9h6l11-5v16L9 15H3z M9 9v6 M5 15l2 6h4l-2-6',
  Historia: 'M3 10a9 9 0 1 1 2 8 M3 4v6h6 M12 7v5l3 2',
  Bezpieczeństwo: 'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  Ustawienia:
    'M12 2l2 3 4 1 1 4 3 2-3 2-1 4-4 1-2 3-2-3-4-1-1-4-3-2 3-2 1-4 4-1z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',
  Wyloguj: 'M10 4H4v16h6 M9 12h12l-4-4 M21 12l-4 4',
  Odśwież: 'M3 10a9 9 0 1 1 2 8 M3 4v6h6',
};
const cast = {
  Przegląd: [
    'Malina',
    'malina',
    'Twoje centrum dowodzenia. Wszystkie najważniejsze informacje w jednym miejscu.',
  ],
  Moduły: ['Loremaster', 'loremaster', 'Eksperymentuj z funkcjami i wybierz, które moduły mają działać.'],
  Kanały: [
    'Pandemonica',
    'pandemonica',
    'Perfekcyjny porządek. Kategorie, kanały i ustawienia w jednym miejscu.',
  ],
  Role: ['Cerberus', 'cerberus', 'Strażniczki porządku. Przegląd hierarchii i zarządzanie rolami.'],
  Ogłoszenia: ['Lucifer', 'lucifer', 'Głos administracji. Przygotuj i opublikuj wiadomości.'],
  Historia: ['Azazel', 'azazel', 'Obserwuj zdarzenia i sprawdzaj, co zmieniło się na serwerze.'],
  Bezpieczeństwo: ['Judgement', 'judgement', 'Kontrola dostępu, uprawnienia i ochrona serwera.'],
  Ustawienia: ['Justice', 'justice', 'Dopasuj podstawowe zasady działania serwera.'],
};
const castOrder = ['Kanały', 'Role', 'Ogłoszenia', 'Historia', 'Bezpieczeństwo', 'Moduły', 'Ustawienia'];
const tabs = ['Przegląd', ...castOrder];
const sectionDescription = {
  Przegląd: 'Stan serwera, aktywne funkcje i ostatnie zmiany.',
  Kanały: 'Zarządzaj kategoriami, kolejnością i ustawieniami kanałów.',
  Role: 'Przeglądaj hierarchię, uprawnienia i wygląd ról.',
  Ogłoszenia: 'Przygotuj wiadomość i opublikuj ją na wybranym kanale.',
  Historia: 'Sprawdź operacje zapisane przez Malinę.',
  Bezpieczeństwo: 'Kontroluj dostęp do panelu i uprawnienia bota.',
  Moduły: 'Wybierz funkcje dostępne na tym serwerze.',
  Ustawienia: 'Dostosuj podstawowe ustawienia Discorda.',
};
const navGroups = [
  ['Serwer', ['Przegląd', 'Kanały', 'Role', 'Ustawienia']],
  ['Automatyzacja', ['Ogłoszenia', 'Moduły']],
  ['Administracja', ['Historia', 'Bezpieczeństwo']],
];

const moduleCast = {
  inventory: 'Przegląd',
  changes: 'Historia',
  announcements: 'Ogłoszenia',
  channels: 'Kanały',
  structure: 'Kanały',
  roles: 'Role',
  settings: 'Ustawienia',
};
function context() {
  return {
    el,
    block,
    box,
    row,
    field,
    button,
    title,
    note,
    pill,
    server,
    active,
    save,
    toast,
    navigate,
  };
}

function el(tag, cls, ...kids) {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  x.append(...kids.filter((k) => k !== undefined && k !== null && k !== false));
  return x;
}
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', icons[name]);
  svg.append(p);
  return svg;
}
const block = (...x) => el('div', 'block', ...x);
const row = (...x) => el('div', 'row', ...x);
const box = (...x) => el('section', 'box', ...x);
const title = (x) => el('h2', '', x);
const note = (x) => el('p', 'muted', x);
const pill = (x, on = true) => el('span', on ? 'pill ok' : 'pill', x);
const field = (label, input) => el('label', 'field', label, input);
function brand(label = 'Malina') {
  const logo = el('span', 'crest', 'M');
  logo.setAttribute('aria-hidden', 'true');
  return el('div', 'brand', logo, el('span', '', label));
}
function portrait() {
  const img = el('img', 'portrait');
  img.src = '/assets/malina.png';
  img.width = 437;
  img.height = 550;
  img.alt = '';
  img.fetchPriority = 'high';
  return img;
}
function discordMark() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 25');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('discord');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('fill-rule', 'evenodd');
  p.setAttribute(
    'd',
    'M7 3Q10 1.3 13 1L14 3.3Q16 3 18 3.3L19 1Q22 1.3 25 3Q31 10 31 20Q27 23 22 24L20 21L23 19.5L22 19Q16 22 10 19L9 19.5L12 21L10 24Q5 23 1 20Q1 10 7 3ZM8.1 13.4a2.8 3.3 0 1 0 5.6 0 2.8 3.3 0 1 0-5.6 0Zm10.2 0a2.8 3.3 0 1 0 5.6 0 2.8 3.3 0 1 0-5.6 0Z'
  );
  svg.append(p);
  return svg;
}
function toast(msg, error = false) {
  clearTimeout(timer);
  notice.hidden = false;
  notice.className = error ? 'error' : '';
  notice.textContent = msg;
  timer = setTimeout(() => (notice.hidden = true), 5500);
}
function button(label, fn, cls = 'secondary', symbol) {
  const b = el('button', cls, symbol ? icon(symbol) : null, label);
  b.type = 'button';
  b.onclick = async () => {
    if (b.disabled) return;
    b.disabled = true;
    try {
      await fn();
    } catch (e) {
      issue(e);
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
function link(text, href) {
  const a = el('a', 'primary', text);
  a.href = href;
  return a;
}
const errors = {
  400: 'Sprawdź poprawność wpisanych danych.',
  401: 'Sesja wygasła. Zaloguj się ponownie.',
  403: 'Brak dostępu. Sprawdź uprawnienia na Discordzie.',
  409: 'Dane się zmieniły. Odśwież widok przed zapisem.',
  413: 'Wiadomość jest za długa.',
  429: 'Zbyt wiele prób. Odczekaj minutę.',
  502: 'Discord nie potwierdził operacji. Sprawdź kanał przed kolejną próbą.',
  503: 'Malina jest chwilowo niedostępna. Spróbuj ponownie.',
};
function issue(e) {
  if (e.status === 401 && session?.loggedIn) {
    session = null;
    server = null;
    root.replaceChildren();
    start().catch(() => location.reload());
  } else if (e.status === 403 && server) {
    server = null;
    root.replaceChildren(
      box(title('Brak dostępu'), button('Wróć do listy serwerów', start), button('Wyloguj', logout))
    );
  }
  toast(errors[e.status] || 'Nie udało się połączyć. Sprawdź połączenie i spróbuj ponownie.', true);
}
async function api(url, body) {
  const opt = body
    ? {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': session?.csrf || '',
        },
        body: JSON.stringify(body),
      }
    : {};
  const r = await fetch(url, {
    ...opt,
    cache: 'no-store',
    signal: AbortSignal.timeout(22000),
  });
  if (!r.ok) throw { status: r.status };
  return r.json();
}
function login() {
  document.title = 'Malina • Panel Discord';
  const signIn = link('Zaloguj przez Discord', '/auth/discord');
  signIn.prepend(discordMark());
  const detail = el(
    'details',
    '',
    el('summary', '', 'Kto ma dostęp?'),
    note(
      'Właściciele i administratorzy serwerów, na których jest Malina. Przed każdą zmianą bot sprawdza Twoje uprawnienia na Discordzie.'
    )
  );
  const entry = el(
    'section',
    'auth-entry',
    brand(),
    el(
      'div',
      'auth-copy',
      el('span', 'auth-kicker', 'Panel administracyjny'),
      el('h1', '', 'Twój Discord.\nPod kontrolą.'),
      note('Kanały, role, ustawienia i moduły w jednym miejscu.'),
      session.oauth ? signIn : note('Logowanie przez Discord jest chwilowo niedostępne.'),
      detail
    ),
    el('div', 'auth-footer', icon('Bezpieczeństwo'), 'Bezpieczne logowanie przez Discord')
  );
  const art = el('div', 'auth-art', portrait(), el('span', '', 'Malina · Helltaker'));
  root.replaceChildren(el('main', 'auth-shell', el('div', 'auth-frame', entry, art)));
  if (location.search) {
    history.replaceState(null, '', '/');
    toast('Logowanie przerwane lub wygasło. Spróbuj ponownie.', true);
  }
}
async function logout() {
  await api('/auth/logout', {});
  server = null;
  session = null;
  tab = tabs[0];
  await start();
}
async function start() {
  const n = ++revision;
  const s = await api('/api/session');
  if (n !== revision) return;
  session = s;
  server = null;
  tab = tabs[0];
  if (!s.loggedIn) return login();
  if (s.guilds.length === 1) return load(s.guilds[0].id);
  root.replaceChildren(
    el(
      'main',
      'chooser',
      row(brand(), button('Wyloguj', logout, 'ghost', 'Wyloguj')),
      el('h1', '', 'Wybierz serwer'),
      note('Tu zobaczysz serwery z Maliną, na których masz uprawnienia administratora.'),
      ...s.guilds.map((g) => button(g.name, () => load(g.id), 'choice', 'Role')),
      !s.guilds.length ? box(title('Brak dostępnych serwerów'), button('Sprawdź ponownie', start)) : null
    )
  );
}
async function load(id, fresh = false) {
  const n = ++revision;
  const data = await api('/api/guilds/' + id + (fresh ? '?fresh=1' : ''));
  if (n !== revision) return;
  const preserveScroll = server?.id === id && root.querySelector('main')?.dataset.section === tab;
  server = data;
  draw({ preserveScroll });
}
async function save(op, body, msg) {
  if (busy || !server) return;
  busy = true;
  const id = server.id;
  try {
    await api('/api/guilds/' + id + '/' + op, body);
    toast(msg);
    if (server?.id === id) {
      if (op === 'announcements') tab = 'Historia';
      await load(id);
    }
  } finally {
    busy = false;
  }
}
function navigate(name) {
  tab = name;
  draw();
}
function draw({ preserveScroll = false } = {}) {
  const scrollY = preserveScroll ? window.scrollY : 0;
  const selector = el('select');
  selector.setAttribute('aria-label', 'Serwer');
  for (const g of session.guilds) selector.add(new Option(g.name, g.id, false, g.id === server.id));
  selector.onchange = async () => {
    const id = selector.value;
    selector.disabled = true;
    tab = tabs[0];
    try {
      await load(id);
    } catch (e) {
      selector.value = server?.id ?? '';
      issue(e);
    } finally {
      selector.disabled = false;
    }
  };
  const navButton = (t) => {
    const b = button(t, () => navigate(t), 'nav' + (tab === t ? ' selected' : ''), t);
    if (t === tab) b.setAttribute('aria-current', 'page');
    return b;
  };
  const menu = el(
    'nav',
    'workbench-nav',
    ...navGroups.map(([label, items]) =>
      el('div', 'nav-group', el('span', 'nav-group-title', label), ...items.map(navButton))
    )
  );
  menu.setAttribute('aria-label', 'Menu serwera');
  const home = button('', () => navigate('Przegląd'), 'workbench-brand');
  home.replaceChildren(brand());
  home.setAttribute('aria-label', 'Malina — przegląd');
  const sidebar = el(
    'div',
    'workbench-sidebar',
    home,
    el('div', 'workspace-selector', el('label', 'server-picker', 'Serwer', selector)),
    menu,
    el('div', 'sidebar-footer', el('span', 'connection-dot'), el('span', '', 'Dostęp zweryfikowany'))
  );
  const view = {
    Przegląd: overview,
    Kanały: channels,
    Role: roles,
    Ogłoszenia: announcements,
    Historia: historyView,
    Bezpieczeństwo: security,
    Moduły: modules,
    Ustawienia: settings,
  };
  const content = el('div', 'chapter-content', view[tab]());
  content.id = 'chapter-workspace';
  const refresh = button('Odśwież', () => load(server.id, true), 'secondary page-refresh', 'Odśwież');
  const pageHead = el(
    'div',
    'page-head',
    el(
      'div',
      'page-head-copy',
      el('div', 'breadcrumb', server.name, el('span', '', '/'), tab),
      el('h1', '', tab),
      note(sectionDescription[tab])
    ),
    refresh
  );
  const guide = character(el, ...cast[tab]);
  const top = el(
    'header',
    'workbench-top',
    el(
      'div',
      'top-context',
      el('span', 'top-label', 'Panel administracyjny'),
      el('span', 'top-divider'),
      el('span', 'top-server', server.name)
    ),
    el(
      'div',
      'top-account',
      el('span', 'user-name', session.username),
      button('Wyloguj', logout, 'ghost', 'Wyloguj')
    )
  );
  const main = el('main', 'main workbench-main', guide, el('div', 'page-grid', pageHead, content));
  main.dataset.section = tab;
  main.dataset.character = cast[tab][1];
  root.replaceChildren(el('div', 'workbench off-frame', sidebar, el('div', 'workbench-body', top, main)));
  document.title = tab + ' • Malina';
  const selected = menu.querySelector('.selected');
  if (selected && typeof selected.scrollIntoView === 'function' && menu.scrollWidth > menu.clientWidth)
    selected.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  window.scrollTo(0, scrollY);
}

const active = (name) => server.modules.some((m) => m.id === name && m.enabled);
const textChannels = () =>
  server.inventory?.channels.filter((c) => ['GuildText', 'GuildAnnouncement'].includes(c.type)) ?? [];
function overview() {
  const inv = server.inventory;
  const stat = (value, label, symbol) =>
    el('div', 'stat', el('div', 'stat-label', note(label), icon(symbol)), el('b', '', value ?? '—'));
  const actions = [
    ['Kanały', 'Struktura i ustawienia'],
    ['Role', 'Hierarchia i uprawnienia'],
    ['Ogłoszenia', 'Publikowanie wiadomości'],
    ['Ustawienia', 'Konfiguracja serwera'],
  ];
  const shortcuts = box(
    title('Szybkie działania'),
    el(
      'div',
      'shortcut-list',
      ...actions.map(([name, description]) => {
        const b = button('', () => navigate(name), 'shortcut');
        b.replaceChildren(
          el('span', 'shortcut-symbol', icon(name)),
          el('span', 'shortcut-copy', el('strong', '', name), el('small', '', description)),
          el('span', 'shortcut-arrow', '›')
        );
        return b;
      })
    )
  );
  const modulesSummary = box(
    row(
      title('Stan modułów'),
      button('Zarządzaj', () => navigate('Moduły'), 'ghost')
    ),
    ...server.modules.map((m) => row(el('strong', '', m.name), state(m)))
  );
  return block(
    el(
      'div',
      'stats',
      stat(server.memberCount, 'Członkowie', 'Przegląd'),
      stat(inv?.channels.filter((c) => c.type !== 'GuildCategory').length, 'Kanały', 'Kanały'),
      stat(inv?.roles.length, 'Role', 'Role'),
      stat(
        server.modules.filter((m) => m.enabled).length + ' / ' + server.modules.length,
        'Aktywne moduły',
        'Moduły'
      )
    ),
    shortcuts,
    el('div', 'activity', modulesSummary, historyView(4)),
    server.administrator ? warning() : null
  );
}
function state(m) {
  return pill(
    { ok: 'Aktywny', off: 'Wyłączony', error: 'Błąd', pending: 'Oczekuje' }[m.state] || 'Oczekuje',
    m.state === 'ok'
  );
}
function modules() {
  const groups = new Map();
  for (const m of server.modules) {
    const section = moduleCast[m.id] || 'Moduły';
    if (!groups.has(section)) groups.set(section, []);
    groups.get(section).push(m);
  }
  return block(
    el(
      'div',
      'module-summary',
      el(
        'div',
        '',
        el('strong', '', String(server.modules.filter((m) => m.enabled).length)),
        note('Aktywne')
      ),
      el(
        'div',
        '',
        el('strong', '', String(server.modules.filter((m) => !m.enabled).length)),
        note('Wyłączone')
      ),
      note('Moduły zapisu wymagają włączonego przeglądu serwera.')
    ),
    ...[...groups].map(([section, entries]) =>
      el(
        'section',
        'box module-group',
        el(
          'div',
          'module-group-head',
          el('span', 'shortcut-symbol', icon(section)),
          title(section),
          section !== 'Moduły' ? button('Otwórz', () => navigate(section), 'ghost') : null
        ),
        ...entries.map((m) => {
          const toggle = button(
            '',
            () => save('toggle', { id: m.id, enabled: !m.enabled }, 'Zapisano ustawienia modułu.'),
            'module-toggle'
          );
          toggle.setAttribute('role', 'switch');
          toggle.setAttribute('aria-checked', String(m.enabled));
          toggle.setAttribute('aria-label', m.name);
          toggle.append(el('span', 'switch-knob'));
          return el(
            'div',
            'module-control',
            el('div', 'module-copy', el('strong', '', m.name), note(m.description)),
            el('div', 'module-switch-row', state(m), toggle)
          );
        })
      )
    )
  );
}
function disabled(name) {
  return box(
    title(name),
    note('Włącz odpowiedni moduł w ustawieniach tego serwera.'),
    button('Otwórz moduły', () => navigate('Moduły'))
  );
}
function channels() {
  return channelWorkspace(context());
}
function roles() {
  return roleWorkspace(context());
}
function settings() {
  return guildSettings(context());
}
function announcements() {
  if (!active('announcements') || !server.inventory) return disabled('Ogłoszenia i przegląd serwera');
  const select = el('select'),
    message = el('textarea'),
    preview = el('p', 'preview', 'Treść ogłoszenia');
  message.rows = 5;
  message.maxLength = 2000;
  for (const c of textChannels().filter((c) => c.send && c.view)) select.add(new Option('# ' + c.name, c.id));
  if (!select.options.length) return box(note('Brak kanałów tekstowych z uprawnieniami do wysyłania.'));
  message.oninput = () => (preview.textContent = message.value);
  return box(
    field('Kanał', select),
    field('Wiadomość (do 2000 znaków)', message),
    title('Podgląd tekstu'),
    preview,
    note('Malina nie wywoła powiadomień ze wzmianek. Discord może sformatować tekst.'),
    button(
      'Opublikuj',
      async () => {
        if (!message.value.trim()) return toast('Wpisz wiadomość.', true);
        if (confirm('Opublikować wiadomość na kanale ' + select.selectedOptions[0].text + '?'))
          await save(
            'announcements',
            { channel: select.value, content: message.value },
            'Opublikowano wiadomość.'
          );
      },
      'primary'
    )
  );
}
function historyView(count = 50) {
  return box(
    title('Ostatnie zmiany'),
    ...server.history
      .slice(0, count)
      .map((h) =>
        row(
          block(el('strong', '', h.action), note(h.target + ' • ' + h.actor)),
          el('time', '', new Date(h.time).toLocaleString('pl-PL'))
        )
      ),
    !server.history.length ? note('Brak zapisanych zmian na tym serwerze.') : null
  );
}
function warning() {
  return el(
    'section',
    'warn',
    el('h2', '', icon('Bezpieczeństwo'), 'Malina ma rolę administratora'),
    note(
      'Ogranicz uprawnienia bota w ustawieniach ról na Discordzie. Do edycji kanałów wystarczy „Zarządzanie kanałami”, a do ogłoszeń „Wyświetlanie kanałów” i „Wysyłanie wiadomości”.'
    )
  );
}
function security() {
  return block(
    box(
      title('Twoja sesja'),
      note('Discord OAuth2 • logowanie zapamiętane do 30 dni. Uprawnienia są sprawdzane na bieżąco.'),
      button('Wyloguj się', logout)
    ),
    server.administrator ? warning() : null,
    box(
      title('Uprawnienia Maliny'),
      note(server.inventory?.permissions.join(' · ') || 'Włącz przegląd serwera, aby odczytać uprawnienia.')
    )
  );
}
start().catch((e) => {
  issue(e);
  root.replaceChildren(box(title('Panel chwilowo niedostępny'), button('Połącz ponownie', start)));
});
