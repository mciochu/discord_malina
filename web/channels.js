import {channelPermissions} from './suite.js';
import { arrange, siblings, category, voice } from '../src/channel-order.js';
import { channelTypes, channelIcon, input, select, patch } from './common.js';
const selections = new Map(),
  collapsed = new Map(),
  searches = new Map(),
  filters = new Map();
export function channelWorkspace(ctx) {
  const { el, block, box, row, field, button, title, note, pill, server, active, save, toast, navigate } =
    ctx;
  if (!server.inventory)
    return box(
      note('Włącz przegląd serwera.'),
      button('Moduły', () => navigate('Moduły'))
    );
  const items = server.inventory.channels,
    groups = arrange(items),
    id = server.id;
  const categories = groups.filter((g) => g.category).map((g) => g.category);
  const closed = collapsed.get(id) || new Set();
  collapsed.set(id, closed);
  let selected =
    items.find((c) => c.id === selections.get(id)) || items.find((c) => !category(c)) || items[0];
  const query = input(searches.get(id) || '', 'search', {
    placeholder: 'Szukaj kanału lub kategorii',
  });
  query.setAttribute('aria-label', 'Szukaj kanału lub kategorii');
  const filter = select(
    [
      ['all', 'Wszystkie'],
      ['text', 'Tekstowe'],
      ['voice', 'Głosowe'],
      ['category', 'Kategorie'],
    ],
    filters.get(id) || 'all'
  );
  filter.setAttribute('aria-label', 'Typ kanału');
  const tree = el('div', 'channel-tree'),
    detail = el('div', 'channel-inspector');
  const canEdit = active('channels'),
    canArrange = active('structure');
  const catOptions = (onlyManage = true) => [
    ['', 'Bez kategorii'],
    ...categories.filter((c) => !onlyManage || (c.view && c.manage)).map((c) => [c.id, c.name]),
  ];
  const toolbar = el('div', 'tree-toolbar', query, filter);
  const createPanel = el('details', 'create-panel', el('summary', '', '+ Utwórz kategorię lub kanał'));
  if (canArrange) {
    const type = select(
      [
        ['GuildCategory', 'Kategoria'],
        ['GuildText', 'Kanał tekstowy'],
        ['GuildVoice', 'Kanał głosowy'],
      ],
      'GuildText'
    );
    const name = input('', 'text', {
      maxLength: 100,
      placeholder: 'np. rozmowy',
    });
    const parent = select(catOptions(), selected?.parentId ?? '');
    type.onchange = () => {
      parent.disabled = type.value === 'GuildCategory';
      if (parent.disabled) parent.value = '';
    };
    const create = button(
      'Utwórz',
      async () => {
        if (!name.value.trim()) return toast('Wpisz nazwę.', true);
        if (
          confirm('Utworzyć ' + type.selectedOptions[0].text.toLowerCase() + ' „' + name.value.trim() + '”?')
        )
          await save(
            'structure',
            {
              action: 'create',
              name: name.value.trim(),
              type: type.value,
              parentId: type.value === 'GuildCategory' ? null : parent.value || null,
            },
            'Utworzono element.'
          );
      },
      'primary'
    );
    createPanel.append(block(field('Typ', type), field('Nazwa', name), field('Kategoria', parent), create));
  } else
    createPanel.append(
      note('Włącz moduł „Układ serwera”, aby tworzyć i porządkować kanały.'),
      button('Przejdź do modułów', () => navigate('Moduły'))
    );
  function selectChannel(c) {
    selected = c;
    selections.set(id, c.id);
    renderTree();
    renderDetail();
  }
  let dragged=null;
  function enableDrop(node,c,group=false) {
    if(!canArrange||!c.view||!c.manage)return;
    node.draggable=true;
    node.ondragstart=e=>{dragged=c;e.dataTransfer.setData('text/plain',c.id);e.dataTransfer.effectAllowed='move';};
    node.ondragend=()=>{dragged=null;};
    node.ondragover=e=>{if(dragged&&dragged.id!==c.id){e.preventDefault();e.dataTransfer.dropEffect='move';}};
    node.ondrop=async e=>{
      e.preventDefault();e.stopPropagation();
      const from=dragged;dragged=null;
      if(!from||from.id===c.id)return;
      try{
        if(server.preview){
          const move=group&&!category(from)&&from.parentId!==c.id;
          if(!move&&!siblings(items,from).some(x=>x.id===c.id))return toast("Wybierz kategorię lub kanał tego samego typu.",true);
          const values={target:from.id,role:"",category:move?c.id:from.parentId??"",plan:move?"Przenieś":"Uporządkuj",name:from.name,position:move?0:c.position};
          return navigate("Zasoby","layout",values);
        }
        if(group&&!category(from)&&from.parentId!==c.id){
          if(confirm('Przenieść '+from.name+' do '+c.name+' bez zmiany uprawnień?'))await save('structure',{action:'move',channel:from.id,parentId:c.id,previousParentId:from.parentId??null},'Przeniesiono kanał.');
        }else if(siblings(items,from).some(x=>x.id===c.id)){
          if(confirm('Przenieść '+from.name+' na pozycję '+c.name+'?'))await save('structure',{action:'drag',channel:from.id,neighbor:c.id,position:from.position,neighborPosition:c.position,parentId:from.parentId??null},'Zmieniono kolejność.');
        }else toast('Przeciągnij kanał na nagłówek kategorii lub kanał tego samego typu.',true);
      }catch{toast('Nie udało się przenieść kanału. Odśwież widok.',true);}
    };
  }
  function node(c) {
    const b = button('', () => selectChannel(c), 'tree-channel' + (c.id === selected?.id ? ' current' : ''));
    b.replaceChildren(
      el('span', 'channel-glyph', channelIcon(c)),
      el('span', 'channel-name', c.name),
      ...(!c.view ? [el('span', 'channel-lock', '🔒')] : [])
    );
    if (c.id === selected?.id) b.setAttribute('aria-current', 'true');
    b.title = channelTypes[c.type] || c.type;
    enableDrop(b,c);
    return b;
  }
  function renderTree() {
    const term = query.value.trim().toLocaleLowerCase('pl');
    searches.set(id, query.value);
    filters.set(id, filter.value);
    const matches = (c) => c.name.toLocaleLowerCase('pl').includes(term);
    const kind = (c) =>
      filter.value === 'all' ||
      (filter.value === 'voice'
        ? voice(c)
        : filter.value === 'category'
          ? category(c)
          : !voice(c) && !category(c));
    const out = [];
    for (const g of groups) {
      const cat = g.category,
        catMatch = cat && matches(cat);
      const kids = g.children.filter((c) => kind(c) && (matches(c) || catMatch));
      if (!cat) {
        if (kids.length)
          out.push(el('div', 'channel-group', el('div', 'tree-label', 'Bez kategorii'), ...kids.map(node)));
        continue;
      }
      if (!kids.length && !(kind(cat) && catMatch)) continue;
      const isClosed = closed.has(cat.id) && !term;
      const toggle = button(
        isClosed ? '▸' : '▾',
        () => {
          closed.has(cat.id) ? closed.delete(cat.id) : closed.add(cat.id);
          renderTree();
        },
        'tree-chevron'
      );
      toggle.setAttribute('aria-expanded', String(!isClosed));
      toggle.setAttribute('aria-label', (isClosed ? 'Rozwiń ' : 'Zwiń ') + cat.name);
      const catButton = button(
        cat.name,
        () => selectChannel(cat),
        'tree-category' + (cat.id === selected?.id ? ' current' : '')
      );
      if (cat.id === selected?.id) catButton.setAttribute('aria-current', 'true');
      enableDrop(catButton,cat,true);
      out.push(
        el(
          'section',
          'channel-group',
          el(
            'div',
            'category-header',
            toggle,
            catButton,
            el('span', 'tree-count', String(g.children.length))
          ),
          ...(!isClosed ? kids.map(node) : [])
        )
      );
    }
    tree.replaceChildren(...(out.length ? out : [note('Brak pasujących kanałów.')]));
  }
  function renderDetail() {
    const c = selected;
    if (!c) {
      detail.replaceChildren(box(note('Wybierz kanał z listy albo utwórz nowy.')));
      return;
    }
    const parent = items.find((x) => x.id === c.parentId);
    const head = el(
      'div',
      'inspector-head',
      el(
        'div',
        '',
        el('span', 'tree-label', parent?.name || 'Struktura serwera'),
        title(channelIcon(c) + ' ' + c.name),
        note(channelTypes[c.type] || c.type)
      ),
      pill(c.view ? 'Widoczny' : 'Brak dostępu', c.view)
    );
    const cards = [
      head,
      el(
        'div',
        'channel-facts',
        pill(c.manage ? 'Edycja dostępna' : 'Tylko odczyt', c.manage),
        pill(
          c.synced === true
            ? 'Uprawnienia zsynchronizowane'
            : c.synced === false
              ? 'Własne uprawnienia'
              : 'Bez kategorii',
          c.synced !== false
        ),
        c.nsfw ? pill('18+', false) : null,
        el('span', 'id-label', 'ID: ' + c.id)
      ),
    ];
    if (canEdit && c.view && c.manage) {
      const name = input(c.name, 'text', { maxLength: 100 });
      const controls = [field('Nazwa', name)],
        reads = { name: () => name.value.trim() };
      if (typeof c.topic === 'string') {
        const t = el('textarea');
        t.value = c.topic;
        t.rows = 3;
        t.maxLength = ['GuildForum', 'GuildMedia'].includes(c.type) ? 4096 : 1024;
        controls.push(field('Temat / opis', t));
        reads.topic = () => t.value;
      }
      if (Number.isInteger(c.slowmode)) {
        const n = input(c.slowmode, 'number', { min: 0, max: 21600, step: 1 });
        controls.push(field('Slowmode (sekundy)', n));
        reads.slowmode = () => Number(n.value);
      }
      if (Number.isInteger(c.userLimit)) {
        const n = input(c.userLimit, 'number', {
          min: 0,
          max: c.type === 'GuildStageVoice' ? 10000 : 99,
          step: 1,
        });
        controls.push(field('Limit rozmówców (0 = bez limitu)', n));
        reads.userLimit = () => Number(n.value);
      }
      if (Number.isInteger(c.bitrate)) {
        const n = input(c.bitrate / 1000, 'number', {
          min: 8,
          max: Math.floor(
            (c.type === 'GuildStageVoice' ? 64000 : server.inventory.server.maxBitrate || 96000) / 1000
          ),
          step: 1,
        });
        controls.push(field('Bitrate (kb/s)', n));
        reads.bitrate = () => Number(n.value) * 1000;
      }
      cards.push(
        box(
          title('Ustawienia kanału'),
          ...controls,
          button(
            'Zapisz ustawienia',
            async () => {
              for (const n of controls.flatMap((f) => [...f.querySelectorAll('input,textarea')]))
                if (!n.reportValidity()) return;
              const p = patch(c, reads);
              if (!Object.keys(p.changes).length) return toast('Nie ma zmian do zapisania.');
              if (confirm('Zapisać zmiany w „' + c.name + '”?'))
                await save('channels', { channel: c.id, ...p }, 'Zapisano ustawienia kanału.');
            },
            'primary'
          )
        )
      );
    } else
      cards.push(
        box(
          note(
            canEdit
              ? 'Brak dostępu Maliny do edycji.'
              : 'Włącz moduł „Edycja kanałów”, aby zmieniać ustawienia.'
          ),
          !canEdit ? button('Moduły', () => navigate('Moduły')) : null
        )
      );
    if (canArrange && c.manage && c.view) {
      const peers = siblings(items, c),
        pos = peers.indexOf(c);
      const arrows = [-1, 1].map((direction) => {
        const other = peers[pos + direction];
        const b = button(direction < 0 ? '↑ Wyżej' : '↓ Niżej', async () => {
          if (other)
            await save(
              'structure',
              {
                action: 'reorder',
                channel: c.id,
                neighbor: other.id,
                position: c.position,
                neighborPosition: other.position,
                parentId: c.parentId ?? null,
                direction,
              },
              'Zmieniono kolejność.'
            );
        });
        b.disabled = !other || !other.manage || !other.view || other.position === c.position;
        return b;
      });
      const move = select(catOptions(), c.parentId ?? '');
      cards.push(
        box(
          title('Położenie'),
          note('Kolejność w obrębie tego samego rodzaju kanałów.'),
          el('div', 'inline-actions', ...arrows),
          !category(c) ? field('Przenieś do kategorii', move) : null,
          !category(c)
            ? button('Przenieś', async () => {
                const parentId = move.value || null;
                if (parentId === (c.parentId ?? null)) return toast('Kanał już jest w tej kategorii.');
                if (confirm('Przenieść kanał, zachowując jego dotychczasowe uprawnienia?'))
                  await save(
                    'structure',
                    {
                      action: 'move',
                      channel: c.id,
                      parentId,
                      previousParentId: c.parentId ?? null,
                    },
                    'Przeniesiono kanał.'
                  );
              })
            : null
        )
      );
    }
    const matrix=server.preview?button('Sprawdź uprawnienia kanału',()=>navigate('Uprawnienia','permissions',{target:c.id})):channelPermissions(ctx,c);
    if(matrix)cards.push(matrix);
    detail.replaceChildren(...cards);
  }
  query.oninput = renderTree;
  filter.onchange = renderTree;
  renderTree();
  renderDetail();
  return el('div', 'channel-workspace', el('section', 'tree-panel', toolbar, createPanel, tree), detail);
}
