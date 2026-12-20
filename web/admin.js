import {rolePermissions} from './suite.js';
import { input, select, patch } from './common.js';
const roleSelection = new Map();
export function roleWorkspace(ctx) {
  const { el, block, box, row, field, button, title, note, pill, server, active, save, toast, navigate } =
    ctx;
  if (!server.inventory)
    return box(
      note('Włącz przegląd serwera.'),
      button('Moduły', () => navigate('Moduły'))
    );
  const roles = [...server.inventory.roles].sort((a, b) => b.position - a.position),
    enabled = active('roles');
  const list = el('div', 'role-tree'),
    detail = el('div', 'channel-inspector'),
    q = input('', 'search', { placeholder: 'Szukaj roli' });
  q.setAttribute('aria-label', 'Szukaj roli');
  let chosen = roles.find((r) => r.id === roleSelection.get(server.id)) || roles[0];
  function draw() {
    list.replaceChildren(
      ...roles
        .filter((r) => r.name.toLowerCase().includes(q.value.toLowerCase()))
        .map((r) => {
          const b = button(
            '',
            () => {
              chosen = r;
              roleSelection.set(server.id, r.id);
              draw();
            },
            'tree-channel' + (r.id === chosen?.id ? ' current' : '')
          );
          b.replaceChildren(
            el('span', 'channel-glyph', '◆'),
            el('span', 'channel-name', r.name),
            ...(r.managed ? [el('span', 'tree-count', 'Bot')] : [])
          );
          return b;
        })
    );
    const r = chosen;
    if (!r) {
      detail.replaceChildren(note('Brak ról.'));
      return;
    }
    const cards = [
      box(
        title(r.name),
        row(
          pill(
            r.permissions.includes('Administrator') ? 'Administrator' : 'Rola',
            !r.permissions.includes('Administrator')
          ),
          pill(r.editable ? 'Edytowalna' : 'Chroniona', r.editable)
        ),
        note('Pozycja: ' + r.position + ' · ID: ' + r.id),
        title('Uprawnienia'),
        el('div', 'permission-tags', ...r.permissions.map((p) => el('span', 'permission-tag', p)))
      ),
    ];
    if (enabled && r.editable) {
      const name = input(r.name, 'text', { maxLength: 100 }),
        color = input('#' + (r.color ?? 0).toString(16).padStart(6, '0'), 'color'),
        hoist = input(r.hoist, 'checkbox');
      color.disabled = !!r.multiColor;
      cards.push(
        box(
          title('Wygląd roli'),
          field('Nazwa', name),
          field('Kolor', color),
          field('Wyświetl oddzielnie', hoist),
          r.multiColor ? note('Kolor wielotonowy jest chroniony.') : null,
          button(
            'Zapisz rolę',
            async () => {
              const p = patch(r, {
                name: () => name.value.trim(),
                color: () => (color.disabled ? r.color : parseInt(color.value.slice(1), 16)),
                hoist: () => hoist.checked,
              });
              if (!Object.keys(p.changes).length) return toast('Brak zmian.');
              if (confirm('Zapisać wygląd roli „' + r.name + '”?'))
                await save('roles', { action: 'edit', role: r.id, ...p }, 'Zapisano rolę.');
            },
            'primary'
          )
        )
      );
    } else
      cards.push(
        box(
          note(
            enabled
              ? 'Ta rola jest zarządzana przez integrację, ma ważne uprawnienia lub znajduje się poza hierarchią Maliny.'
              : 'Włącz moduł „Zarządzanie rolami”.'
          ),
          !enabled ? button('Moduły', () => navigate('Moduły')) : null
        )
      );
    const matrix=server.preview?button('Sprawdź uprawnienia roli',()=>ctx.navigate('Uprawnienia','permissions',{roles:[r.id]})):rolePermissions(ctx,r);
    if(matrix)cards.push(matrix);
    detail.replaceChildren(...cards);
  }
  q.oninput = draw;
  draw();
  const create = el('details', 'create-panel', el('summary', '', '+ Utwórz rolę'));
  if (enabled) {
    const name = input('', 'text', { maxLength: 100 }),
      color = input('#000000', 'color'),
      hoist = input(false, 'checkbox');
    create.append(
      block(
        field('Nazwa', name),
        field('Kolor', color),
        field('Wyświetl oddzielnie', hoist),
        note('Nowa rola nie otrzyma dodatkowych uprawnień.'),
        button(
          'Utwórz rolę',
          async () => {
            if (!name.value.trim()) return toast('Wpisz nazwę.', true);
            if (confirm('Utworzyć rolę bez dodatkowych uprawnień?'))
              await save(
                'roles',
                {
                  action: 'create',
                  name: name.value.trim(),
                  color: parseInt(color.value.slice(1), 16),
                  hoist: hoist.checked,
                },
                'Utworzono rolę.'
              );
          },
          'primary'
        )
      )
    );
  } else create.append(note('Włącz moduł zarządzania rolami.'));
  return el('div', 'channel-workspace', el('section', 'tree-panel', q, create, list), detail);
}
export function guildSettings(ctx) {
  const { el, box, block, field, button, title, note, server, active, save, toast, navigate } = ctx;
  if (!server.inventory)
    return box(
      note('Włącz przegląd serwera.'),
      button('Moduły', () => navigate('Moduły'))
    );
  const g = server.inventory.server,
    channels = server.inventory.channels,
    enabled = active('settings');
  const options = (type, current) => [
    ['', 'Brak'],
    ...channels.filter((c) => c.type === type && (c.view || c.id === current)).map((c) => [c.id, c.name]),
  ];
  const name = input(g.name, 'text', { maxLength: 100 }),
    afk = select(options('GuildVoice', g.afkChannelId), g.afkChannelId),
    system = select(options('GuildText', g.systemChannelId), g.systemChannelId),
    time = select(
      [
        [60, '1 minuta'],
        [300, '5 minut'],
        [900, '15 minut'],
        [1800, '30 minut'],
        [3600, '1 godzina'],
      ],
      g.afkTimeout
    );
  for (const x of [name, afk, system, time]) x.disabled = !enabled;
  return block(
    box(
      title('Ustawienia ogólne'),
      field('Nazwa serwera', name),
      field('Kanał systemowy', system),
      field('Kanał AFK', afk),
      field('Czas bezczynności', time),
      enabled
        ? button(
            'Zapisz ustawienia serwera',
            async () => {
              const p = patch(g, {
                name: () => name.value.trim(),
                afkChannelId: () => afk.value || null,
                systemChannelId: () => system.value || null,
                afkTimeout: () => Number(time.value),
              });
              if (!Object.keys(p.changes).length) return toast('Brak zmian.');
              if (confirm('Zapisać ustawienia serwera?'))
                await save('settings', p, 'Zmieniono ustawienia serwera.');
            },
            'primary'
          )
        : button('Włącz moduł ustawień', () => navigate('Moduły'))
    ),
    box(
      title('Zakres zmian'),
      note('Panel nie zmienia właściciela, nie usuwa serwera ani nie nadaje uprawnień administratora.')
    )
  );
}
