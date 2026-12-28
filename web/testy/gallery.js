(() => {
  'use strict';
  const names = Object.freeze({
    tabler: 'Pulpit operacyjny', shadcn: 'Analiza transmisji',
    uiverse: 'Interaktywne studio', control: 'Stanowisko prowadzącego', mobile: 'Malina pod ręką'
  });
  const keys = Object.keys(names);
  const known = value => keys.includes(value);
  const storageKey = 'malina-ui-gallery-favorites-v1';
  const cards = [...document.querySelectorAll('.card[data-variant]')];
  const count = document.getElementById('favorite-count');
  const clear = document.getElementById('clear-favorites');
  const compare = document.getElementById('enable-b');
  const panes = document.getElementById('panes');
  const paneB = document.getElementById('pane-b');
  const favs = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(saved)) saved.filter(known).forEach(id => favs.add(id));
  } catch { /* localStorage may be unavailable in private mode. In-memory still works. */ }
  function updateFavorites() {
    cards.forEach(card => {
      const id = card.dataset.variant;
      const button = card.querySelector('.favorite');
      const selected = favs.has(id);
      card.classList.toggle('is-favorite', selected);
      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', (selected ? 'Usuń z ulubionych: ' : 'Dodaj do ulubionych: ') + names[id]);
      button.firstElementChild.textContent = selected ? '★' : '☆';
    });
    count.textContent = 'Ulubione: ' + favs.size + ' z ' + keys.length;
    clear.disabled = favs.size === 0;
  }
  function save() {
    try { localStorage.setItem(storageKey, JSON.stringify([...favs])); } catch {}
    updateFavorites();
  }
  cards.forEach(card => card.querySelector('.favorite').addEventListener('click', () => {
    const id = card.dataset.variant;
    if (favs.has(id)) favs.delete(id); else favs.add(id);
    save();
  }));
  clear.addEventListener('click', () => { favs.clear(); save(); });
  function render(slot) {
    const selector = document.getElementById('variant-' + slot);
    const device = document.getElementById('device-' + slot);
    const frame = document.getElementById('preview-' + slot);
    const link = document.getElementById('open-' + slot);
    const dimensions = document.getElementById('dimensions-' + slot);
    const id = known(selector.value) ? selector.value : 'tabler';
    const mode = device.value === 'mobile' ? 'mobile' : 'desktop';
    const url = '/testy/' + id;
    frame.parentElement.dataset.device = mode;
    frame.title = 'Podgląd ' + slot.toUpperCase() + ': ' + names[id] + ', ' + (mode === 'mobile' ? 'telefon' : 'komputer');
    dimensions.textContent = mode === 'mobile' ? '390 × 720 px' : '1200 × 760 px';
    link.setAttribute('href', url);
    // Keep an interactive session alive when only the viewport changes.
    if (slot === 'a' || compare.checked) {
      if (frame.getAttribute('src') !== url) frame.setAttribute('src', url);
    }
    const a = document.getElementById('variant-a').value;
    cards.forEach(card => card.classList.toggle('is-selected', card.dataset.variant === a));
  }
  for (const slot of ['a','b']) {
    document.getElementById('variant-' + slot).addEventListener('change', () => render(slot));
    document.getElementById('device-' + slot).addEventListener('change', () => render(slot));
  }
  compare.addEventListener('change', () => {
    paneB.hidden = !compare.checked;
    panes.classList.toggle('compare', compare.checked);
    if (compare.checked) render('b');
    else document.getElementById('preview-b').removeAttribute('src');
  });
  document.querySelectorAll('.select-preview').forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.select;
    if (!known(id)) return;
    document.getElementById('variant-a').value = id;
    render('a');
    document.getElementById('compare-heading').focus({preventScroll:true});
    document.getElementById('compare').scrollIntoView({block:'start'});
  }));
  render('a');
  updateFavorites();
})();
