import { PLATFORMS, STATUS_OPTIONS } from './config.js';

const API_URL = '/api/series';
const UNDO_MS = 6000;

let allSeries = [];
let currentFilter = 'Todas';
let currentSort = 'recent';
let currentView = readPref('view') === 'list' ? 'list' : 'grid';
let searchQuery = '';

const $ = id => document.getElementById(id);
const form = $('serie-form');
const panel = $('add-panel');
const menu = $('card-menu');
const filtersContainer = $('filters-container');
const watchingSection = $('watching-section');
const seriesListEl = $('series-list');

/* ---------- Utilidades ---------- */

function readPref(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function savePref(key, value) {
  try { localStorage.setItem(key, value); } catch { /* almacenamiento no disponible */ }
}

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

const padZero = num => String(num).padStart(2, '0');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const countByStatus = status => allSeries.filter(s => s.status === status).length;
const findSerie = id => allSeries.find(s => s.id === Number(id));

/* ---------- API ---------- */

// La API reescribe la lista completa en cada cambio, así que las escrituras
// se encolan para que dos clics rápidos no se pisen entre sí.
let writeQueue = Promise.resolve();

function request(path, options) {
  const run = writeQueue.then(async () => {
    const res = await fetch(`${API_URL}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });
    if (!res.ok) throw new Error(`Error ${res.status} en la API`);
    return res.status === 204 ? null : res.json();
  });
  writeQueue = run.catch(() => {});
  return run;
}

async function fetchSeries() {
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error('Error en la respuesta del servidor');
    const data = await res.json();
    allSeries = data.filter(s => !pendingDeletes.has(s.id));
    render();
  } catch (err) {
    console.error(err);
    $('summary').textContent = 'No se ha podido abrir el archivo.';
    watchingSection.hidden = true;
    seriesListEl.removeAttribute('aria-busy');
    seriesListEl.className = 'series-grid';
    seriesListEl.innerHTML = `
      <div class="empty-state">
        <p>Error conectando con el servidor.</p>
        <button type="button" class="btn-step" data-action="retry">Reintentar</button>
      </div>`;
  }
}

// Actualiza la interfaz al instante y sincroniza después
async function updateSerie(id, changes) {
  const serie = findSerie(id);
  if (!serie) return;
  Object.assign(serie, changes);
  render();
  try {
    await request(`/${serie.id}`, { method: 'PUT', body: JSON.stringify(changes) });
  } catch (err) {
    console.error(err);
    showToast('No se pudo guardar el cambio.');
    fetchSeries();
  }
}

/* ---------- Eliminar con «Deshacer» ---------- */

const pendingDeletes = new Map(); // id -> temporizador

function deleteSerie(serie) {
  allSeries = allSeries.filter(s => s.id !== serie.id);
  render();

  pendingDeletes.set(serie.id, setTimeout(async () => {
    try {
      await request(`/${serie.id}`, { method: 'DELETE' });
      pendingDeletes.delete(serie.id);
    } catch (err) {
      console.error(err);
      pendingDeletes.delete(serie.id);
      showToast(`No se pudo eliminar «${serie.title}».`);
      fetchSeries();
    }
  }, UNDO_MS));

  showToast(`«${serie.title}» eliminada.`, () => {
    clearTimeout(pendingDeletes.get(serie.id));
    pendingDeletes.delete(serie.id);
    allSeries.push(serie);
    render();
  });
}

// Si se cierra la página antes de que venza el plazo, se confirma el borrado
window.addEventListener('pagehide', () => {
  pendingDeletes.forEach((timer, id) => {
    clearTimeout(timer);
    fetch(`${API_URL}/${id}`, { method: 'DELETE', keepalive: true });
  });
  pendingDeletes.clear();
});

function showToast(message, onUndo) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  const text = document.createElement('span');
  text.textContent = message;
  toast.append(text);

  if (onUndo) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Deshacer';
    btn.addEventListener('click', () => { toast.remove(); onUndo(); });
    toast.append(btn);
  }

  $('toasts').append(toast);
  // Se retira un poco antes de que el borrado sea definitivo
  setTimeout(() => toast.remove(), UNDO_MS - 200);
}

/* ---------- Renderizado ---------- */

function summaryText() {
  const watching = countByStatus('Viendo');
  const pending = countByStatus('Pendiente');
  if (!allSeries.length) return 'El archivo está vacío. Añade tu primera serie.';
  if (watching && pending) {
    return `Estás viendo ${plural(watching, 'serie', 'series')} y tienes ${plural(pending, 'pendiente', 'pendientes')}.`;
  }
  if (watching) return `Estás viendo ${plural(watching, 'serie', 'series')} y no tienes nada pendiente.`;
  if (pending) return `No estás viendo nada ahora mismo. Tienes ${plural(pending, 'pendiente', 'pendientes')}.`;
  return 'Estás al día: todo lo que hay en el archivo está visto.';
}

function renderFilters() {
  filtersContainer.querySelectorAll('.filter-btn').forEach(btn => {
    const { filter } = btn.dataset;
    btn.setAttribute('aria-pressed', filter === currentFilter);
    btn.querySelector('.filter-count').textContent =
      filter === 'Todas' ? allSeries.length : countByStatus(filter);
  });
}

function cardHTML(serie) {
  const platform = PLATFORMS[serie.platform] || PLATFORMS['Otra'];
  const status = STATUS_OPTIONS.find(s => s.value === serie.status) || STATUS_OPTIONS[0];
  const title = escapeHTML(serie.title);

  const platformHTML = platform.logo
    ? `<span class="platform-logo" role="img" aria-label="${platform.label}" title="${platform.label}" style="--logo:url('${platform.logo}')"></span>`
    : `<span class="platform-name">${platform.label}</span>`;

  const starsHTML = [1, 2, 3, 4, 5].map(star => `
    <button type="button" class="star-btn ${star <= serie.rating ? 'filled' : ''}"
      aria-label="Puntuar con ${star} de 5" title="${star} de 5"
      data-action="rate" data-id="${serie.id}" data-rating="${star}">★</button>`).join('');

  return `
    <article class="serie-card" data-card="${serie.id}">
      ${platformHTML}
      <button type="button" class="status-btn" aria-haspopup="menu" title="Cambiar estado"
        data-action="status-menu" data-id="${serie.id}">
        <span class="status-dot" style="background:${status.dotColor}"></span>${status.label}<svg class="caret" viewBox="0 0 10 6" width="9" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" /></svg>
      </button>
      <h3 class="serie-title">${title}</h3>
      <p class="ep-counter">
        <span class="ep-part"><i>S</i>${padZero(serie.season)}</span><span class="ep-sep">·</span><span class="ep-part" data-ep><i>E</i>${padZero(serie.episode)}</span>
      </p>
      <div class="stars" role="group" aria-label="Nota: ${serie.rating} de 5">${starsHTML}</div>
      <div class="card-actions">
        <button type="button" class="btn-step" data-action="next-ep" data-id="${serie.id}">+1 episodio</button>
        <button type="button" class="icon-btn" aria-haspopup="menu" aria-label="Más acciones para ${title}" title="Más acciones"
          data-action="more-menu" data-id="${serie.id}">
          <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
            <circle cx="2.5" cy="8" r="1.5" /><circle cx="8" cy="8" r="1.5" /><circle cx="13.5" cy="8" r="1.5" />
          </svg>
        </button>
      </div>
    </article>`;
}

function render() {
  const focusKey = focusedControl();

  $('masthead-count').textContent = plural(allSeries.length, 'serie', 'series');
  $('summary').textContent = summaryText();
  renderFilters();

  const sorted = [...allSeries].sort((a, b) => {
    if (currentSort === 'rating') return b.rating - a.rating;
    if (currentSort === 'alpha') return a.title.localeCompare(b.title, 'es');
    return b.id - a.id; // 'recent' por defecto
  });

  // «Viendo ahora» solo acompaña a la vista general; al filtrar o buscar
  // todos los resultados van juntos en la colección.
  const query = searchQuery.trim().toLowerCase();
  const isOverview = currentFilter === 'Todas' && !query;
  const watching = isOverview ? sorted.filter(s => s.status === 'Viendo') : [];
  const collection = sorted.filter(s => isOverview
    ? s.status !== 'Viendo'
    : (currentFilter === 'Todas' || s.status === currentFilter) && s.title.toLowerCase().includes(query));

  watchingSection.hidden = watching.length === 0;
  $('watching-list').innerHTML = watching.map(cardHTML).join('');

  $('collection-heading').textContent =
    query ? 'Resultados' : currentFilter === 'Todas' ? 'Colección' : currentFilter;
  $('view-toggle').querySelectorAll('button').forEach(btn => {
    btn.setAttribute('aria-pressed', btn.dataset.view === currentView);
  });

  let emptyText = 'No se encontraron series con los filtros actuales.';
  if (!allSeries.length) emptyText = 'Todavía no hay series en el archivo.';
  else if (isOverview) emptyText = 'Todo lo que tienes en el archivo lo estás viendo ahora.';

  seriesListEl.removeAttribute('aria-busy');
  seriesListEl.className = currentView === 'list' && collection.length ? 'series-list' : 'series-grid';
  seriesListEl.innerHTML = collection.length
    ? collection.map(cardHTML).join('')
    : `<div class="empty-state"><p>${emptyText}</p></div>`;

  if (focusKey) document.querySelector(focusKey)?.focus({ preventScroll: true });
}

// Al regenerar las tarjetas se perdería el foco del teclado: se recuerda el control activo
function focusedControl() {
  const { action, id, rating } = document.activeElement?.dataset ?? {};
  if (!action || !id) return null;
  return `[data-action="${action}"][data-id="${id}"]${rating ? `[data-rating="${rating}"]` : ''}`;
}

function bumpEpisode(id) {
  document.querySelector(`[data-card="${id}"] [data-ep]`)?.classList.add('bump');
}

/* ---------- Menús de tarjeta ---------- */

let menuAnchor = null;
let menuAnchorTop = 0;
let menuClosedAt = -Infinity;

function openMenu(anchor, items) {
  // El propio clic en el botón ya cierra el menú abierto: no hay que reabrirlo
  if (menuAnchor === anchor && performance.now() - menuClosedAt < 250) return;
  menuAnchor = anchor;

  menu.replaceChildren(...items.map(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `menu-item ${item.danger ? 'danger' : ''}`;
    btn.setAttribute('role', item.checked === undefined ? 'menuitem' : 'menuitemradio');
    if (item.checked !== undefined) btn.setAttribute('aria-checked', item.checked);
    if (item.dotColor) {
      const dot = document.createElement('span');
      dot.className = 'status-dot';
      dot.style.background = item.dotColor;
      btn.append(dot);
    }
    btn.append(item.label);
    btn.addEventListener('click', () => {
      menu.hidePopover();
      item.run();
    });
    return btn;
  }));

  menu.showPopover();
  const a = anchor.getBoundingClientRect();
  menuAnchorTop = a.top;
  const m = menu.getBoundingClientRect();
  const fitsBelow = a.bottom + 6 + m.height <= window.innerHeight - 8;
  menu.style.top = `${Math.max(8, fitsBelow ? a.bottom + 6 : a.top - m.height - 6)}px`;
  menu.style.left = `${Math.max(8, Math.min(a.right - m.width, window.innerWidth - m.width - 8))}px`;
  (menu.querySelector('[aria-checked="true"]') || menu.firstElementChild).focus({ preventScroll: true });
}

menu.addEventListener('beforetoggle', e => {
  if (e.newState === 'closed') menuClosedAt = performance.now();
});

menu.addEventListener('keydown', e => {
  if (e.key === 'Tab') { menu.hidePopover(); return; }
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const items = [...menu.children];
  items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
});

// Si la página se desplaza de verdad, el menú dejaría de estar junto a su botón
window.addEventListener('scroll', () => {
  if (!menu.matches(':popover-open')) return;
  if (Math.abs(menuAnchor.getBoundingClientRect().top - menuAnchorTop) > 4) menu.hidePopover();
}, { passive: true });

/* ---------- Acciones de tarjeta ---------- */

const cardActions = {
  'next-ep'(serie) {
    updateSerie(serie.id, { episode: serie.episode + 1, status: 'Viendo' });
    bumpEpisode(serie.id);
  },
  rate(serie, btn) {
    updateSerie(serie.id, { rating: Number(btn.dataset.rating) });
  },
  'status-menu'(serie, btn) {
    openMenu(btn, STATUS_OPTIONS.map(st => ({
      label: st.label,
      dotColor: st.dotColor,
      checked: st.value === serie.status,
      run: () => { if (st.value !== serie.status) updateSerie(serie.id, { status: st.value }); }
    })));
  },
  'more-menu'(serie, btn) {
    openMenu(btn, [
      { label: '+1 temporada', run: () => nextSeason(serie) },
      { label: 'Eliminar', danger: true, run: () => deleteSerie(serie) }
    ]);
  }
};

function nextSeason(serie) {
  const { season, episode, status } = serie;
  updateSerie(serie.id, { season: season + 1, episode: 1, status: 'Viendo' });
  bumpEpisode(serie.id);
  showToast(`«${serie.title}» pasa a la temporada ${season + 1}.`,
    () => updateSerie(serie.id, { season, episode, status }));
}

document.querySelector('main').addEventListener('click', e => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'retry') {
    fetchSeries();
    return;
  }
  const serie = findSerie(btn.dataset.id);
  if (serie) cardActions[btn.dataset.action]?.(serie, btn);
});

/* ---------- Panel «Añadir serie» ---------- */

$('open-panel').addEventListener('click', () => {
  $('form-error').textContent = '';
  panel.showModal();
});
$('close-panel').addEventListener('click', () => panel.close());

// Pulsar fuera del panel lo cierra (el formulario ocupa todo su interior)
panel.addEventListener('click', e => {
  if (e.target === panel) panel.close();
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = new FormData(form);
  const payload = {
    title: data.get('title').trim(),
    platform: data.get('platform'),
    season: Number(data.get('season')),
    episode: Number(data.get('episode')),
    status: data.get('status'),
    rating: Number(data.get('rating'))
  };
  if (!payload.title) {
    $('form-error').textContent = 'Escribe el título de la serie.';
    return;
  }

  const submitBtn = form.querySelector('[type="submit"]');
  submitBtn.disabled = true;
  $('form-error').textContent = '';
  try {
    const created = await request('', { method: 'POST', body: JSON.stringify(payload) });
    allSeries.push(created);
    form.reset();
    panel.close();
    render();
    showToast(`«${created.title}» añadida al archivo.`);
  } catch (err) {
    console.error(err);
    $('form-error').textContent = 'No se pudo guardar. Inténtalo de nuevo.';
  } finally {
    submitBtn.disabled = false;
  }
});

/* ---------- Controles ---------- */

// Filtros y opciones del formulario se generan desde config.js
function initControls() {
  $('platform').innerHTML = Object.entries(PLATFORMS)
    .map(([key, cfg]) => `<option value="${key}">${cfg.label}</option>`)
    .join('');

  $('status-options').innerHTML = STATUS_OPTIONS.map(st => `
    <label>
      <input type="radio" name="status" value="${st.value}" ${st.value === 'Viendo' ? 'checked' : ''} />
      <span>${st.label}</span>
    </label>`).join('');

  $('rating-options').innerHTML = [0, 1, 2, 3, 4, 5].map(n => `
    <label class="${n ? 'star' : 'no-rating'}">
      <input type="radio" name="rating" value="${n}" aria-label="${n ? `${n} de 5` : 'Sin nota'}" ${n ? '' : 'checked'} />
      <span>${n ? '★' : 'Sin nota'}</span>
    </label>`).join('');

  filtersContainer.innerHTML = ['Todas', ...STATUS_OPTIONS.map(s => s.value)].map(f => `
    <button type="button" class="filter-btn" data-filter="${f}" aria-pressed="${f === currentFilter}">
      ${f}<span class="filter-count"></span>
    </button>`).join('');

  $('masthead-date').textContent = new Date().toLocaleDateString('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
}

filtersContainer.addEventListener('click', e => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;
  currentFilter = btn.dataset.filter;
  render();
});

$('search-input').addEventListener('input', e => {
  searchQuery = e.target.value;
  render();
});

$('sort-select').addEventListener('change', e => {
  currentSort = e.target.value;
  render();
});

$('view-toggle').addEventListener('click', e => {
  const btn = e.target.closest('button[data-view]');
  if (!btn) return;
  currentView = btn.dataset.view;
  savePref('view', currentView);
  render();
});

$('theme-toggle').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  savePref('theme', next);
});

// Mientras no se elija un tema a mano, se sigue al sistema
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
  if (!readPref('theme')) document.documentElement.dataset.theme = e.matches ? 'dark' : 'light';
});

initControls();
fetchSeries();
