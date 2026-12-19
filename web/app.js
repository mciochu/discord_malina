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
  Wyloguj: 'M10 4H4v16h6 M9 12h12l-4-4 M21 12l-4 4',
  Odśwież: 'M3 10a9 9 0 1 1 2 8 M3 4v6h6',
};
const tabs = Object.keys(icons).slice(0, 7);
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
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session?.csrf || '' },
        body: JSON.stringify(body),
      }
    : {};
  const r = await fetch(url, { ...opt, cache: 'no-store', signal: AbortSignal.timeout(22000) });
  if (!r.ok) throw { status: r.status };
  return r.json();
}
function login() {
  document.title = 'Malina • Panel Discord';
  const art = el('div', 'art', el('i', 'seal', el('i', 'diamonds')), portrait());
  art.setAttribute('aria-hidden', 'true');
  const signIn = link('Zaloguj przez Discord', '/auth/discord');
  signIn.prepend(discordMark());
  signIn.append(el('span', 'chevron'));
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
    'entry',
    el('div', 'kicker', el('i', ''), 'Panel Discord', el('i', '')),
    el('h1', 'wordmark', 'Malina'),
    note('Zarządzaj kanałami, ogłoszeniami i modułami bota na swoim serwerze.'),
    session.oauth
      ? signIn
      : note('Logowanie przez Discord jest chwilowo niedostępne. Spróbuj ponownie później.'),
    detail
  );
  root.replaceChildren(
    el(
      'main',
      'login',
      el('div', 'scene', art, entry),
      el('footer', 'connection', icon('Bezpieczeństwo'), 'Połączenie szyfrowane')
    )
  );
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
async function load(id) {
  const n = ++revision;
  const data = await api('/api/guilds/' + id);
  if (n !== revision) return;
  server = data;
  draw();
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
function draw() {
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
  const menu = el(
    'nav',
    '',
    ...tabs.map((t) => button(t, () => navigate(t), 'nav' + (tab === t ? ' selected' : ''), t))
  );
  menu.setAttribute('aria-label', 'Menu serwera');
  menu.querySelector('.selected').setAttribute('aria-current', 'page');
  const side = el(
    'aside',
    '',
    brand(),
    el('label', 'server-picker', 'Serwer', selector),
    menu,
    el('div', 'account', el('strong', '', session.username), button('Wyloguj', logout, 'ghost', 'Wyloguj'))
  );
  const content = [overview, modules, channels, roles, announcements, historyView, security][
    tabs.indexOf(tab)
  ]();
  const head = row(
    el('div', '', tab !== 'Przegląd' ? el('div', 'eyebrow', server.name) : null, el('h1', '', tab)),
    button('Odśwież', () => load(server.id), 'secondary refresh', 'Odśwież')
  );
  const main = el('main', 'main', head, content);
  head.querySelector('.refresh').setAttribute('aria-label', 'Odśwież');
  main.dataset.section = tab;
  root.replaceChildren(el('div', 'layout', side, main));
  document.title = tab + ' • Malina';
  menu.querySelector('.selected').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  window.scrollTo(0, 0);
}
const active = (name) => server.modules.some((m) => m.id === name && m.enabled);
const textChannels = () => server.inventory?.channels.filter((c) => c.type === 'GuildText') ?? [];
function overview() {
  const inv = server.inventory;
  const stat = (value, label) => el('div', 'stat', note(label), el('b', '', value ?? '—'));
  return block(
    el(
      'div',
      'banner',
      el('div', '', pill('Malina jest online'), title(server.name), note('Masz uprawnienia administratora.')),
      portrait()
    ),
    el(
      'div',
      'stats',
      stat(server.memberCount, 'Członkowie'),
      stat(inv?.channels.filter((c) => c.type !== 'GuildCategory').length, 'Kanały'),
      stat(inv?.roles.length, 'Role'),
      stat(server.modules.filter((m) => m.enabled).length + ' / ' + server.modules.length, 'Aktywne moduły')
    ),
    server.administrator ? warning() : null,
    el(
      'div',
      'activity',
      box(
        row(
          title('Moduły'),
          button('Zarządzaj', () => navigate('Moduły'), 'ghost')
        ),
        ...server.modules.map((m) => row(el('strong', '', m.name), state(m)))
      ),
      historyView(4)
    )
  );
}
function state(m) {
  return pill(
    { ok: 'Aktywny', off: 'Wyłączony', error: 'Błąd', pending: 'Oczekuje' }[m.state] || 'Oczekuje',
    m.state === 'ok'
  );
}
function modules() {
  return block(
    note(
      'Zmiany dotyczą wyłącznie bieżącego serwera. Operacje na kanałach i ogłoszenia wymagają włączonego przeglądu serwera.'
    ),
    ...server.modules.map((m) => {
      const b = button(
        m.enabled ? 'Wyłącz' : 'Włącz',
        () => save('toggle', { id: m.id, enabled: !m.enabled }, 'Zapisano ustawienia modułu.'),
        m.enabled ? 'secondary' : 'primary'
      );
      return el('section', 'box module', row(block(title(m.name), note(m.description)), block(state(m), b)));
    })
  );
}
function disabled(name) {
  return box(
    title(name),
    note('Włącz odpowiedni moduł w ustawieniach tego serwera.'),
    button('Otwórz moduły', () => navigate('Moduły'))
  );
}
function editor(c) {
  const topic = el('textarea');
  topic.maxLength = 1024;
  topic.value = c.topic;
  const slow = el('input');
  slow.type = 'number';
  slow.min = '0';
  slow.max = '21600';
  slow.value = c.slowmode;
  const apply = button(
    'Zapisz zmiany',
    async () => {
      if (!slow.value || !slow.reportValidity()) return;
      if (confirm('Zapisać ustawienia kanału #' + c.name + ' na Discordzie?'))
        await save(
          'channels',
          {
            channel: c.id,
            topic: topic.value,
            slowmode: Number(slow.value),
            previousTopic: c.topic,
            previousSlowmode: c.slowmode,
          },
          'Zmieniono ustawienia kanału.'
        );
    },
    'primary'
  );
  return el(
    'details',
    '',
    el('summary', '', 'Edytuj kanał'),
    block(field('Temat', topic), field('Tryb powolny w sekundach (0–21600)', slow), apply)
  );
}
function listing(items, render) {
  const q = el('input');
  q.type = 'search';
  q.placeholder = 'Szukaj po nazwie';
  q.setAttribute('aria-label', 'Szukaj po nazwie');
  const list = el('div', 'list');
  q.oninput = () => {
    const rows = items
      .filter((x) => x.name.toLocaleLowerCase().includes(q.value.toLocaleLowerCase()))
      .map(render);
    list.replaceChildren(...(rows.length ? rows : [note('Brak wyników.')]));
  };
  q.oninput();
  return block(q, list);
}
function channels() {
  if (!server.inventory) return disabled('Przegląd serwera');
  return block(
    note(
      'Uprawnienia widoczne na liście dotyczą Maliny. Edycja jest dostępna dla zwykłych kanałów tekstowych.'
    ),
    listing(server.inventory.channels, (c) =>
      box(
        row(
          el('strong', '', (c.type === 'GuildText' ? '# ' : '') + c.name),
          pill(c.view ? (c.send ? 'Może pisać' : 'Odczyt') : 'Brak dostępu', c.view)
        ),
        c.type === 'GuildText' && c.view && c.manage && active('channels') ? editor(c) : null
      )
    )
  );
}
function roles() {
  if (!server.inventory) return disabled('Przegląd serwera');
  return listing(
    [...server.inventory.roles].sort((a, b) => b.position - a.position),
    (r) =>
      box(
        row(
          el('strong', '', r.name),
          r.permissions.includes('Administrator')
            ? pill('Administrator', false)
            : note(r.permissions.length + ' uprawnień')
        ),
        el(
          'details',
          '',
          el('summary', '', 'Uprawnienia'),
          note(r.permissions.join(' · ') || 'Brak nadanych uprawnień')
        )
      )
  );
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
      note('Discord OAuth2 • dostęp do administrowanych serwerów na maksymalnie godzinę.'),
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
