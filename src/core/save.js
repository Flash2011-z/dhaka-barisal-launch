// Progress kept in the browser.
const KEY = 'launch_captain_v1';

const defaults = {
  lang: 'en',
  mute: false,
  controls: 'drag',
  quality: 'auto',
  weather: 'auto',   // auto: the real seasons (world/climate.js); clear; rain (monsoon); storm (kalbaishakhi); fog (winter)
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
// The first guess, from what the browser tells us about the device. Auto-adjust fixes it during play.
//   phones: medium, or low if the phone is weak (4 cores or fewer, or 3 GB of memory or less)
//   tablets and computers: high, or medium if weak (an old tablet or a cheap laptop)
// navigator.deviceMemory is only given by Chrome-based browsers (rounded, 8 at most); others count as not weak on it.
if (!['low', 'medium', 'high'].includes(save.quality)) {
  const small = Math.min(screen.width, screen.height) < 500;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 8;
  const weak = cores <= 4 || mem <= 3;
  save.quality = small ? (weak ? 'low' : 'medium') : (weak ? 'medium' : 'high');
}

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
}
