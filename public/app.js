import { PLATFORMS, STATUS_OPTIONS } from './config.js';

const API_URL = '/api/series';
let allSeries = [];
let currentFilter = 'Todas';
let currentSort = 'recent';
let searchQuery = '';

const form = document.getElementById('serie-form');
const platformSelect = document.getElementById('platform');
const statusSelect = document.getElementById('status');
const filtersContainer = document.getElementById('filters-container');
const seriesListEl = document.getElementById('series-list');
const searchInput = document.getElementById('search-input');
const sortSelect = document.getElementById('sort-select');

// Inicializar selectores y botones de filtro desde config.js
function initControlsFromConfig() {
  platformSelect.innerHTML = Object.entries(PLATFORMS)
    .map(([key, cfg]) => `<option value="${key}">${cfg.label}</option>`)
    .join('');

  statusSelect.innerHTML = STATUS_OPTIONS
    .map(st => `<option value="${st.value}" ${st.value === 'Viendo' ? 'selected' : ''}>${st.label}</option>`)
    .join('');

  const filterOptions = ['Todas', ...STATUS_OPTIONS.map(s => s.value)];
  filtersContainer.innerHTML = filterOptions
    .map(f => `<button class="filter-btn ${f === 'Todas' ? 'active' : ''}" data-filter="${f}">${f}</button>`)
    .join('');

  filtersContainer.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      filtersContainer.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.filter;
      renderSeries();
    });
  });
}

async function fetchSeries() {
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error('Error en la respuesta del servidor');
    allSeries = await res.json();
    updateStats();
    renderSeries();
  } catch (err) {
    console.error(err);
    seriesListEl.innerHTML = `<div class="empty-state" style="color: #d9381e;">Error conectando con el servidor.</div>`;
  }
}

function updateStats() {
  document.getElementById('stat-total').textContent = allSeries.length;
  document.getElementById('stat-watching').textContent = allSeries.filter(s => s.status === 'Viendo').length;
  document.getElementById('stat-completed').textContent = allSeries.filter(s => s.status === 'Completada').length;
}

function padZero(num) {
  return String(num).padStart(2, '0');
}

function renderSeries() {
  let filtered = allSeries.filter(s => {
    const matchesStatus = currentFilter === 'Todas' || s.status === currentFilter;
    const matchesSearch = s.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  // Ordenación
  filtered.sort((a, b) => {
    if (currentSort === 'rating') return b.rating - a.rating;
    if (currentSort === 'alpha') return a.title.localeCompare(b.title);
    return b.id - a.id; // 'recent' por defecto
  });

  if (filtered.length === 0) {
    seriesListEl.innerHTML = `<div class="empty-state">No se encontraron series con los filtros actuales.</div>`;
    return;
  }

  seriesListEl.innerHTML = filtered.map(serie => {
    const platCfg = PLATFORMS[serie.platform] || PLATFORMS['Otra'];
    const statusCfg = STATUS_OPTIONS.find(s => s.value === serie.status) || STATUS_OPTIONS[0];

    const logoHTML = platCfg.logo
      ? `<img src="${platCfg.logo}" alt="${escapeHTML(platCfg.label)}" class="platform-logo" />`
      : '';

    const starsHTML = [1, 2, 3, 4, 5].map(star => `
      <button
        type="button"
        class="star-btn ${star <= serie.rating ? 'filled' : ''}"
        title="Puntuar con ${star} estrellas"
        data-action="rate"
        data-id="${serie.id}"
        data-rating="${star}"
      >★</button>
    `).join('');

    return `
      <article class="serie-card">
        <div>
          <div class="card-top">
            <span class="platform-badge" style="background:${platCfg.bg}; color:${platCfg.color};">
              ${logoHTML}
              <span>${escapeHTML(platCfg.label)}</span>
            </span>
            <span class="status-pill">
              <span class="status-dot" style="background:${statusCfg.dotColor};"></span>
              ${serie.status}
            </span>
          </div>

          <h2 class="serie-title">${escapeHTML(serie.title)}</h2>

          <div class="serie-meta">
            <span class="ep-counter">S<strong>${padZero(serie.season)}</strong> · E<strong>${padZero(serie.episode)}</strong></span>
            <div class="stars-interactive">${starsHTML}</div>
          </div>
        </div>

        <div class="card-actions">
          <button class="btn-sm" data-action="next-ep" data-id="${serie.id}" data-ep="${serie.episode}">+1 Ep.</button>
          <button class="btn-sm" data-action="next-season" data-id="${serie.id}" data-season="${serie.season}">+1 Temp.</button>
          <button class="btn-sm" data-action="cycle-status" data-id="${serie.id}" data-status="${serie.status}">Estado</button>
          <button class="btn-sm btn-delete" title="Eliminar" data-action="delete" data-id="${serie.id}">✕</button>
        </div>
      </article>
    `;
  }).join('');
}

// Delegación de eventos en las tarjetas (necesario al usar type="module")
seriesListEl.addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;

  const { action, id } = btn.dataset;

  if (action === 'next-ep') {
    await updateSerie(id, { episode: Number(btn.dataset.ep) + 1, status: 'Viendo' });
  } else if (action === 'next-season') {
    await updateSerie(id, { season: Number(btn.dataset.season) + 1, episode: 1, status: 'Viendo' });
  } else if (action === 'rate') {
    await updateSerie(id, { rating: Number(btn.dataset.rating) });
  } else if (action === 'cycle-status') {
    const order = STATUS_OPTIONS.map(s => s.value);
    const nextStatus = order[(order.indexOf(btn.dataset.status) + 1) % order.length];
    await updateSerie(id, { status: nextStatus });
  } else if (action === 'delete') {
    if (!confirm('¿Eliminar esta serie del archivo?')) return;
    await fetch(`${API_URL}/${id}`, { method: 'DELETE' });
    fetchSeries();
  }
});

async function updateSerie(id, payload) {
  await fetch(`${API_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  fetchSeries();
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    title: document.getElementById('title').value.trim(),
    platform: platformSelect.value,
    season: Number(document.getElementById('season').value),
    episode: Number(document.getElementById('episode').value),
    status: statusSelect.value,
    rating: Number(document.getElementById('rating').value)
  };

  if (!payload.title) return;

  await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  form.reset();
  document.getElementById('season').value = 1;
  document.getElementById('episode').value = 1;
  statusSelect.value = 'Viendo';
  document.getElementById('rating').value = 5;
  fetchSeries();
});

searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderSeries();
});

sortSelect.addEventListener('change', (e) => {
  currentSort = e.target.value;
  renderSeries();
});

function escapeHTML(str) {
  return str.replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

initControlsFromConfig();
fetchSeries();