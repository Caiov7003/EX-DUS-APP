import { MAX_GENEROS } from './profile.js';

export const GENRES = Object.freeze([
  'Gospel', 'Sertanejo', 'Pop', 'Rock', 'MPB', 'Forró',
  'Funk', 'Rap / Hip-hop', 'Pagode', 'Eletrônica', 'Reggae', 'Clássica'
]);

export const cleanGenres = list =>
  [...new Set(Array.isArray(list) ? list : [])].filter(g => GENRES.includes(g)).slice(0, MAX_GENEROS);

export const genreQuery = genre => `${genre.replace(' / ', ' ')} músicas mais tocadas`;
