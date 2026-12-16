const API_URL = '/api/series';
let allSeries = [];
let currentFilter = 'Todas';
let searchQuery = '';

const form = document.getElementById('serie-form');
const seriesListEl = document.getElementById('series-list');
const filterButtons = document.querySelectorAll('.filter-btn');
const searchInput = document.getElementById('search-input');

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

function getPlatformClass(platform) {
  const firstWord = platform.split(' ')[0].replace('+', '');
  return `plat-${firstWord}`;
}

function padZero(num) {
  return String(num).padStart(2, '0');
}

function renderSeries() {
  const filtered = allSeries.filter(s => {
    const matchesStatus = currentFilter === 'Todas' || s.status === currentFilter;
    const matchesSearch = s.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    seriesListEl.innerHTML = `<div class="empty-state">No se encontraron series con los filtros actuales.</div>`;
    return;
  }

  seriesListEl.innerHTML = filtered.map(serie => {
    // Generamos 5 botones de estrella clicables
    const starsHTML = [1, 2, 3, 4, 5].map(star => `
      <button
        type="button"
        class="star-btn ${star <= serie.rating ? 'filled' : ''}"
        title="Puntuar con ${star} estrellas"
        onclick="updateRating(${serie.id}, ${star})"
      >★</button>
    `).join('');

    return `
      <article class="serie-card">
        <div>
          <div class="card-top">
            <span class="platform-tag ${getPlatformClass(serie.platform)}">${escapeHTML(serie.platform)}</span>
            <span class="status-pill">
              <span class="status-dot dot-${serie.status}"></span>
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
          <button class="btn-sm" onclick="nextEpisode(${serie.id}, ${serie.episode})">+1 Episodio</button>
          <button class="btn-sm" onclick="cycleStatus(${serie.id}, '${serie.status}')">Estado</button>
          <button class="btn-sm btn-delete" title="Eliminar" onclick="deleteSerie(${serie.id})">✕</button>
        </div>
      </article>
    `;
  }).join('');
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    title: document.getElementById('title').value.trim(),
    platform: document.getElementById('platform').value,
    season: Number(document.getElementById('season').value),
    episode: Number(document.getElementById('episode').value),
    status: document.getElementById('status').value,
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
  document.getElementById('status').value = 'Viendo';
  document.getElementById('rating').value = 5;
  fetchSeries();
});

async function nextEpisode(id, currentEp) {
  await fetch(`${API_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ episode: currentEp + 1, status: 'Viendo' })
  });
  fetchSeries();
}

async function updateRating(id, newRating) {
  await fetch(`${API_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rating: newRating })
  });
  fetchSeries();
}

async function cycleStatus(id, currentStatus) {
  const order = ['Pendiente', 'Viendo', 'Completada'];
  const nextStatus = order[(order.indexOf(currentStatus) + 1) % order.length];
  await fetch(`${API_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: nextStatus })
  });
  fetchSeries();
}

async function deleteSerie(id) {
  if (!confirm('¿Eliminar esta serie del archivo?')) return;
  await fetch(`${API_URL}/${id}`, { method: 'DELETE' });
  fetchSeries();
}

filterButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    filterButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderSeries();
  });
});

searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  renderSeries();
});

function escapeHTML(str) {
  return str.replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

fetchSeries();