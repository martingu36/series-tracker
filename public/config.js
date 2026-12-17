// Los logos se pintan como máscara CSS con el color del texto,
// por lo que solo importa su silueta y sirven para ambos temas.
export const PLATFORMS = {
  'Netflix': { label: 'Netflix', logo: 'logos/netflix.svg' },
  'HBO Max': { label: 'HBO Max', logo: 'logos/hbo-max.svg' },
  'Prime Video': { label: 'Prime Video', logo: 'logos/prime-video-white.png' },
  'Disney+': { label: 'Disney+', logo: 'logos/disney-plus-white.svg' },
  'Apple TV+': { label: 'Apple TV+', logo: 'logos/apple-tv.svg' },
  'Movistar+': { label: 'Movistar+', logo: 'logos/movistar-plus.svg' },
  'Crunchyroll': { label: 'Crunchyroll', logo: 'logos/crunchyroll.svg' },
  'Hulu': { label: 'Hulu', logo: 'logos/hulu.svg' },
  'SkyShowtime': { label: 'SkyShowtime', logo: 'logos/skyshowtime.png' },
  'Otra': { label: 'Otra', logo: null }
};

export const STATUS_OPTIONS = [
  { value: 'Pendiente', label: 'Pendiente', dotColor: '#a8a29e' },
  { value: 'Viendo', label: 'Viendo', dotColor: '#f59e0b' },
  { value: 'Completada', label: 'Completada', dotColor: '#10b981' }
];
