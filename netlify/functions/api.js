import express from 'express';
import serverless from 'serverless-http';
import { getStore } from '@netlify/blobs';

const app = express();
const router = express.Router();

app.use(express.json());

// Datos iniciales por defecto si la base de datos está vacía
const initialSeries = [
  {
    id: 1700000000001,
    title: 'Severance',
    platform: 'Apple TV+',
    season: 2,
    episode: 1,
    status: 'Viendo',
    rating: 5
  },
  {
    id: 1700000000002,
    title: 'Dark',
    platform: 'Netflix',
    season: 3,
    episode: 8,
    status: 'Completada',
    rating: 5
  }
];

// Función auxiliar para leer las series desde Netlify Blobs
async function getSeriesData() {
  try {
    const store = getStore('series-tracker-db');
    const data = await store.get('series', { type: 'json' });
    if (!data) {
      await store.setJSON('series', initialSeries);
      return initialSeries;
    }
    return data;
  } catch (error) {
    // Respaldo en memoria por si se ejecuta sin entorno Netlify Blobs
    console.warn('Usando almacenamiento en memoria temporal:', error.message);
    return initialSeries;
  }
}

// Función auxiliar para guardar las series en Netlify Blobs
async function saveSeriesData(seriesList) {
  try {
    const store = getStore('series-tracker-db');
    await store.setJSON('series', seriesList);
  } catch (error) {
    console.warn('No se pudo persistir en Blobs:', error.message);
  }
}

// 1. GET: Obtener todas las series
router.get('/series', async (req, res) => {
  const series = await getSeriesData();
  res.json(series);
});

// 2. POST: Añadir una nueva serie
router.post('/series', async (req, res) => {
  const { title, platform, season, episode, status, rating } = req.body;

  if (!title || !platform) {
    return res.status(400).json({ error: 'El título y la plataforma son obligatorios.' });
  }

  const series = await getSeriesData();
  const newSerie = {
    id: Date.now(),
    title: title.trim(),
    platform,
    season: Number(season) || 1,
    episode: Number(episode) || 1,
    status: status || 'Pendiente',
    rating: Number(rating) || 0
  };

  series.push(newSerie);
  await saveSeriesData(series);

  res.status(201).json(newSerie);
});

// 3. PUT: Actualizar una serie (estado, episodio, temporada o puntuación)
router.put('/series/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const updates = req.body;

  const series = await getSeriesData();
  const index = series.findIndex(s => s.id === id);

  if (index === -1) {
    return res.status(404).json({ error: 'Serie no encontrada.' });
  }

  series[index] = {
    ...series[index],
    ...updates,
    id // Mantenemos el ID original intacto
  };

  await saveSeriesData(series);
  res.json(series[index]);
});

// 4. DELETE: Eliminar una serie
router.delete('/series/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  const series = await getSeriesData();
  const filteredSeries = series.filter(s => s.id !== id);

  if (filteredSeries.length === series.length) {
    return res.status(404).json({ error: 'Serie no encontrada.' });
  }

  await saveSeriesData(filteredSeries);
  res.status(204).send();
});

// Montamos las rutas tanto en /api como en la raíz de la función
app.use('/api', router);
app.use('/.netlify/functions/api', router);

export const handler = serverless(app);