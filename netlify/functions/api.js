import express from 'express';
import serverless from 'serverless-http';
import { getStore } from '@netlify/blobs';
import { PLATFORMS, STATUS_OPTIONS } from '../../public/config.js';

const app = express();
const router = express.Router();

app.use(express.json());

const VALID_PLATFORMS = Object.keys(PLATFORMS);
const VALID_STATUSES = STATUS_OPTIONS.map(s => s.value);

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
    console.warn('Usando almacenamiento en memoria temporal:', error.message);
    return initialSeries;
  }
}

async function saveSeriesData(seriesList) {
  try {
    const store = getStore('series-tracker-db');
    await store.setJSON('series', seriesList);
  } catch (error) {
    console.warn('No se pudo persistir en Blobs:', error.message);
  }
}

router.get('/series', async (req, res) => {
  const series = await getSeriesData();
  res.json(series);
});

router.post('/series', async (req, res) => {
  const { title, platform, season, episode, status, rating } = req.body;

  if (!title || !VALID_PLATFORMS.includes(platform)) {
    return res.status(400).json({ error: 'Título o plataforma no válidos.' });
  }

  const series = await getSeriesData();
  const newSerie = {
    id: Date.now(),
    title: title.trim(),
    platform,
    season: Math.max(1, Number(season) || 1),
    episode: Math.max(1, Number(episode) || 1),
    status: VALID_STATUSES.includes(status) ? status : 'Pendiente',
    rating: Math.min(5, Math.max(0, Number(rating) || 0))
  };

  series.push(newSerie);
  await saveSeriesData(series);

  res.status(201).json(newSerie);
});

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
    id
  };

  await saveSeriesData(series);
  res.json(series[index]);
});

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

app.use('/api', router);
app.use('/.netlify/functions/api', router);

export const handler = serverless(app);