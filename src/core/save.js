// Progress kept in the browser.
const KEY = 'launch_captain_v1';

const defaults = {
  lang: 'en',
  mute: false,
  controls: 'drag',
  quality: 'auto',
  weather: 'auto',   // auto: a storm sometimes; clear; storm: always
  launch: 'mkhan7',
  bank: 0,
  runs: 0,
  best: {},       // best score per leg id
  sunk: 0
};

export const save = { ...defaults };

try {
  const raw = localStorage.getItem(KEY);
  if (raw) Object.assign(save, JSON.parse(raw));
} catch (e) { /* private mode or bad data: start fresh */ }

// Graphics: low (no shadows or effects), medium (shadows and glow), high (adds water reflections).
// Phones start on medium, weak phones on low; computers on high.
if (!['low', 'medium', 'high'].includes(save.quality)) {
  const small = Math.min(screen.width, screen.height) < 500;
  const weak = (navigator.hardwareConcurrency || 4) <= 4;
  save.quality = small ? (weak ? 'low' : 'medium') : 'high';
}

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
}
