import { catalog, accepts } from './blueprints.js';
import { arrange } from '../src/channel-order.js';
import { report } from './simulations.js';
import { playground, download } from './playground.js';

export function historySearch(ctx) {
  const { server, el, box, title, note, row, button, field, block } = ctx;
  const search = el('input'),
    since = el('input'),
    result = block();
  since.type = 'date';
  search.type = 'search';
  let rows = [];
  function update() {
    rows = server.history.filter(
      (h) =>
        (!since.value || h.time >= new Date(since.value + 'T00:00').getTime()) &&
        [h.action, h.target, h.actor].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())
    );
    result.replaceChildren(
      note('Wyniki w ostatnich wpisach: ' + rows.length + ' / ' + server.history.length),
      ...rows.map((h) =>
        row(
          block(el('strong', '', h.action), note(h.target + ' • ' + h.actor)),
          el('time', '', new Date(h.time).toLocaleString('pl-PL'))
        )
      )
    );
  }
  search.oninput = since.oninput = update;
  update();
  return box(
    title('Ostatnie zmiany'),
    row(field('Akcja, obiekt lub autor', search), field('Od dnia', since)),
    button('Pobierz wyniki JSON', () => download(rows, 'historia')),
    result
  );
}
function options(f, inv) {
  const groups =
    f.type === 'role'
      ? [['Role', [...(inv?.roles ?? [])].sort((a, b) => b.position - a.position)]]
      : f.type === 'category'
        ? [
            [
              'Kategorie',
              arrange(inv?.channels ?? [])
                .map((g) => g.category)
                .filter(Boolean),
            ],
          ]
        : arrange(inv?.channels ?? []).map((g) => [
            g.category?.name ?? 'Bez kategorii',
            [
              ...(f.type === 'any' && g.category ? [g.category] : []),
              ...g.children.filter((c) => accepts(f.type, c)),
            ],
          ]);
  return groups.filter(([, a]) => a.length);
}
function control(ctx, f, value) {
  const { el, field, server } = ctx;
  const wrap = el('div', 'draft-field');
  let c,
    read,
    valid = () => true;
  const refs = options(f, server.inventory);
  if (f.many) {
    c = el('fieldset', 'draft-list', el('legend', '', f.label));
    const checks = [];
    for (const [name, items] of refs) {
      c.append(el('strong', '', name));
      for (const r of items) {
        const k = el('input');
        k.value = r.id;
        k.type = 'checkbox';
        k.checked = value.includes(r.id);
        checks.push(k);
        c.append(el('label', 'draft-check', k, r.name));
      }
    }
    if (!checks.length) c.append(el('p', 'muted', 'Brak dostępnych pozycji.'));
    if (value.some((id) => !checks.some((k) => k.value === id)))
      c.prepend(el('p', 'muted', 'Niedostępne pozycje zostaną pominięte po zapisie.'));
    read = () => checks.filter((k) => k.checked).map((k) => k.value);
    valid = () => read().length <= 20;
    wrap.append(c);
  } else if (f.type === 'check') {
    c = el('input');
    c.type = 'checkbox';
    c.checked = value;
    read = () => c.checked;
    wrap.append(el('label', 'draft-check', c, f.label));
  } else {
    if (['string', 'area', 'number'].includes(f.type)) {
      c = el(f.type === 'area' ? 'textarea' : 'input');
      if (f.type === 'number') {
        c.type = 'number';
        c.min = f.min;
        c.max = f.max;
        c.required = true;
        read = () => c.valueAsNumber;
      } else {
        c.maxLength = f.max;
        if (f.type === 'area') {
          c.rows = 4;
          wrap.classList.add('draft-wide');
        }
      }
      c.value = value;
      valid = () => c.reportValidity();
    } else {
      c = el('select');
      if (f.options) {
        for (const x of f.options) c.add(new Option(x, x));
      } else {
        c.add(new Option('Nie wybrano', ''));
        for (const [label, items] of refs) {
          const group = el('optgroup');
          group.label = label;
          for (const r of items)
            group.append(
              new Option((f.type === 'role' ? '@' : r.type === 'GuildCategory' ? '▾ ' : '# ') + r.name, r.id)
            );
          c.append(group);
        }
      }
      c.value = value;
      if (c.selectedIndex < 0) {
        c.value = '';
        wrap.append(el('p', 'muted', 'Poprzedni wybór jest niedostępny.'));
      }
    }
    read ??= () => c.value;
    wrap.append(field(f.label, c));
  }
  c.dataset.key = f.key;
  return { wrap, read, valid };
}

export function draftView(ctx, section, wanted, seed) {
  const { server, el, block, box, title, row, pill, note, button, navigate, toast, call } = ctx;
  const subset = Object.entries(catalog).filter(([, d]) => d.section === section);
  const [id, d] = subset.find(([k]) => k === wanted) ?? subset[0];
  let saved = server.drafts[id],
    base = { ...Object.fromEntries(d.fields.map((f) => [f.key, f.value])), ...saved?.values };
  const controls = d.fields.map((f) => control(ctx, f, seed?.[f.key] ?? base[f.key]));
  const grid = el('div', 'draft-grid', ...controls.map((x) => x.wrap));
  const get = () => Object.fromEntries(d.fields.map((f, i) => [f.key, controls[i].read()]));
  const stamp = note(''),
    diff = el('div', 'draft-diff'),
    result = el('div', 'draft-report');
  const test = playground(ctx, id, get);
  const submit = button(
    'Zapisz szkic',
    async () => {
      if (!controls.every((c) => c.valid())) return toast('Sprawdź zakresy pól i limit 20 zaznaczeń.', true);
      const v = get();
      if (v.starter && v.starter === v.verified) return toast('Wybierz dwie różne role.', true);
      if (id === 'genshin' && v.spoilers && [v.codes, v.news, v.events].includes(v.spoilers))
        return toast('Wybierz osobny kanał spoilerów.', true);
      try {
        saved = await call('draft', { module: id, version: saved?.version ?? 0, values: v });
      } catch (e) {
        if (e.status === 409)
          return toast('Szkic lub zasoby zmieniły się. Zachowaj swoje dane i odśwież widok.', true);
        throw e;
      }
      server.drafts[id] = saved;
      base = saved.values;
      refresh();
      toast('Zapisano szkic na stronie. Discord pozostaje bez zmian.');
    },
    'primary'
  );
  const toolbar = row(
    submit,
    button('Cofnij edycję', () => navigate(section, id), 'ghost')
  );
  const older = row();
  const shell = block(
    subset.length > 1
      ? el(
          'div',
          'draft-tabs',
          ...subset.map(([key, x]) => {
            const b = button(x.name, () => navigate(section, key), 'secondary');
            b.setAttribute('aria-pressed', String(key === id));
            return b;
          })
        )
      : null,
    box(row(title(d.name), pill('Discord OFF', false)), note(d.about), stamp, older, grid, diff, toolbar),
    box(title('Podgląd zmian'), result),
    test
  );
  shell.classList.add('draft');
  shell.dataset.draft = id;
  function refresh() {
    const v = get();
    const changes = d.fields.filter((f) => JSON.stringify(base[f.key]) !== JSON.stringify(v[f.key]));
    shell.dataset.dirty = String(changes.length > 0);
    older.replaceChildren(
      ...(saved?.history ?? []).map((h) =>
        button('Wczytaj szkic ' + h.version, () => navigate(section, id, h.values), 'ghost')
      )
    );
    older.hidden = !older.childElementCount;
    stamp.textContent = saved
      ? 'Szkic nr ' + saved.version + ' • ' + new Date(saved.updated).toLocaleString('pl-PL')
      : 'Brak zapisanego szkicu • ustawienia domyślne';
    diff.replaceChildren(
      note(
        changes.length
          ? 'Zmienione pola (' + changes.length + '): ' + changes.map((f) => f.label).join(', ')
          : 'Zapis widzą administratorzy tego serwera. Nie wpisuj haseł ani kluczy API.'
      )
    );
    result.replaceChildren(...report(id, v, server).map((line) => el('p', '', line)));
    test?.resetResult?.();
  }
  grid.oninput = refresh;
  refresh();
  return shell;
}
