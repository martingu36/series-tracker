const API_URL = '/api/series';
let allSeries = [];
let currentFilter = 'Todas';

const form = document.getElementById('serie-form');
const seriesListEl = document.getElementById('series-list');
const filterButtons = document.querySelectorAll('.filter-btn');

// Cargar series desde el backend
async function fetchSeries() {
  try {
    const res = await fetch(API_URL);
    if (!res.ok) throw new Error('Error en la respuesta del servidor');
    allSeries = await res.json();
    updateStats();
    renderSeries();
  } catch (err) {
    console.error(err);
    seriesListEl.innerHTML = `<div class="empty-state" style="color: #ef4444;">⚠️ Error conectando con la API.</div>`;
  }
}

// Actualizar contadores superiores
function updateStats() {
  document.getElementById('stat-total').textContent = allSeries.length;
  document.getElementById('stat-watching').textContent = allSeries.filter(s => s.status === 'Viendo').length;
  document.getElementById('stat-completed').textContent = allSeries.filter(s => s.status === 'Completada').length;
}

// Dibujar tarjetas en pantalla
function renderSeries() {
  const filtered = currentFilter === 'Todas'
    ? allSeries
    : allSeries.filter(s => s.status === currentFilter);

  if (filtered.length === 0) {
    seriesListEl.innerHTML = `<div class="empty-state">No hay series en esta categoría.</div>`;
    return;
  }

  seriesListEl.innerHTML = filtered.map(serie => {
    const stars = serie.rating > 0 ? '★'.repeat(serie.rating) + '☆'.repeat(5 - serie.rating) : 'Sin valorar';
    return `
      <article class="serie-card">
        <div>
          <div class="card-top">
            <span class="platform-tag">${escapeHTML(serie.platform)}</span>
            <span class="status-badge status-${serie.status}">${serie.status}</span>
          </div>
          <h2 class="serie-title">${escapeHTML(serie.title)}</h2>
          <div class="serie-meta">
            <span>Temp. <strong>${serie.season}</strong> · Ep. <strong>${serie.episode}</strong></span>
            <span class="stars">${stars}</span>
          </div>
        </div>

        <div class="card-actions">
          <button class="btn-sm" onclick="nextEpisode(${serie.id}, ${serie.episode})">+1 Ep.</button>
          <button class="btn-sm" onclick="cycleStatus(${serie.id}, '${serie.status}')">Cambiar estado</button>
          <button class="btn-sm btn-delete" title="Eliminar" onclick="deleteSerie(${serie.id})">✕</button>
        </div>
      </article>
    `;
  }).join('');
}

// Crear nueva serie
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

// Avanzar +1 episodio
async function nextEpisode(id, currentEp) {
  await fetch(`${API_URL}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ episode: currentEp + 1, status: 'Viendo' })
  });
  fetchSeries();
}

// Rotar estado: Pendiente -> Viendo -> Completada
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

// Eliminar serie
async function deleteSerie(id) {
  if (!confirm('¿Eliminar esta serie de tu catálogo?')) return;
  await fetch(`${API_URL}/${id}`, { method: 'DELETE' });
  fetchSeries();
}

// Filtros
filterButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    filterButtons.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderSeries();
  });
});

// Evitar inyección XSS básica
function escapeHTML(str) {
  return str.replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

// Inicializar la aplicación
fetchSeries();