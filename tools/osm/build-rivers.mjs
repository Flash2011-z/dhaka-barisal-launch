// Builds the game's river shapes from real map data.
//
// Source: OpenStreetMap (© OpenStreetMap contributors, ODbL).
//  - track.txt: the BIWTC Dhaka to Barisal launch route (relation 4669141), "km:lat,lon" from Sadarghat.
//  - xsec.txt:  every 150 m along that track, the distance in metres to the water's edge on the left and
//               on the right (looking downstream), measured against the mapped river banks (natural=water,
//               waterway=riverbank). The nearest edge counts, so a char (sandbank island) is a bank too.
//
// The real trip is 158 km; the game squeezes it into 14.8 km (Sadarghat to Chandpur into 7.2 km, Chandpur to
// Barisal into 7.6 km). Squeezing the length makes every bend 10 times tighter, so instead of shrinking the
// map we keep the river's real turns (which way, in what order, how sharp compared with each other), soften
// them to fit, and keep the real widths, squeezed less (wide water stays wide, narrow water stays narrow).
//
// A second track, track-bhola.txt / xsec-bhola.txt, is the Dhaka to Bhola launch route: the same track as far
// as Chandpur, then on down the Meghna to Ilisha launch ghat on Bhola (119 km in all). It was traced from the
// mapped launch routes (route=ferry) and its cross-sections measured against the mapped river banks, both from
// Overture Maps' OpenStreetMap-derived base and transportation layers (release 2026-11-18), the same way.
//
// Run: node tools/osm/build-rivers.mjs --write   (writes src/data/rivers.js)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const R = 6371000, rad = Math.PI / 180, lat0 = 23.2;
const kx = rad * Math.cos(lat0 * rad) * R, ky = rad * R;

// real stops along the track (km), from the mapped launch terminals
export const KM = { sadarghat: 0, chandpur: 66.5, barisal: 157.75, ilisha: 119.05 };

// ---- helpers ----
const gauss = (arr, sigma) => {
  const r = Math.ceil(sigma * 3), w = [];
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  return arr.map((_, i) => {
    let a = 0, b = 0;
    for (let k = -r; k <= r; k++) {
      const j = Math.min(arr.length - 1, Math.max(0, i + k));
      a += arr[j] * w[k + r]; b += w[k + r];
    }
    return a / b;
  });
};
const median = (arr, r) => arr.map((_, i) => {
  const win = [];
  for (let k = -r; k <= r; k++) win.push(arr[Math.min(arr.length - 1, Math.max(0, i + k))]);
  win.sort((a, b) => a - b);
  return win[r];
});
const smooth = (t) => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- a track and its cross-sections ----
// gaps: [from, to] real metres where the track loops into a side channel at a ghat; widths and heading are
// carried straight across them
const XS = 150;
function loadTrack(trackFile, xsecFile, gaps) {
  // ---- the track ----
  const track = readFileSync(join(here, trackFile), 'utf8').trim().split(/\s+/).map((t) => {
    const [, ll] = t.split(':');
    const [la, lo] = ll.split(',').map(Number);
    return [lo * kx, la * ky];   // x east, y north, metres
  });
  const cum = [0];
  for (let i = 1; i < track.length; i++) cum.push(cum[i - 1] + Math.hypot(track[i][0] - track[i - 1][0], track[i][1] - track[i - 1][1]));
  const TOTAL = cum[cum.length - 1];
  const at = (s) => {
    s = Math.max(0, Math.min(TOTAL, s));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    return [track[i - 1][0] + (track[i][0] - track[i - 1][0]) * t, track[i - 1][1] + (track[i][1] - track[i - 1][1]) * t];
  };

  // ---- cross-sections (left, right) every 150 m ----
  const xs = readFileSync(join(here, xsecFile), 'utf8').trim().split(',').map((p) => p.trim().split(/\s+/).map(Number));

  // ---- clean the cross-sections ----
  // Rays that found no bank within 9 km, or slipped through a gap in the mapped banks, read far too wide.
  // Cap each side, take a running median to drop spikes, then smooth.
  let left = xs.map(([l]) => Math.min(l, 4000));
  let right = xs.map(([, r]) => Math.min(r, 4000));
  // where the launch track loops into a side channel (the Dakatia mouth at Chandpur ghat): bridge it
  const bridgeGap = (arr, a, b) => {
    const i0 = Math.floor(a / XS), i1 = Math.ceil(b / XS);
    for (let i = i0; i <= i1; i++) arr[i] = arr[i0] + (arr[i1] - arr[i0]) * (i - i0) / (i1 - i0);
  };
  for (const [a, b] of gaps) { bridgeGap(left, a, b); bridgeGap(right, a, b); }
  left = gauss(median(left, 6), 2.5);
  right = gauss(median(right, 6), 2.5);

  // ---- heading of the real river, and its bends ----
  // heading every 150 m, measured over +-450 m of track
  const N = xs.length;
  const head = [];
  for (let i = 0; i < N; i++) {
    const s = i * XS;
    const a = at(s - 450), b = at(s + 450);
    head.push(Math.atan2(b[0] - a[0], b[1] - a[1]));   // bearing: 0 = north, +90 deg = east
  }
  // unwrap
  for (let i = 1; i < N; i++) {
    while (head[i] - head[i - 1] > Math.PI) head[i] -= 2 * Math.PI;
    while (head[i] - head[i - 1] < -Math.PI) head[i] += 2 * Math.PI;
  }
  // the Dakatia loop at Chandpur would read as a U-turn: hold the heading straight across it
  for (const [a, b] of gaps) bridgeGap(head, a, b);
  const hSm = gauss(head, 4);          // the bends you see (about 600 m of real river)
  const hTrend = gauss(head, 60);      // the general direction over about 9 km
  const bendAngle = hSm.map((h, i) => h - hTrend[i]);

  return { at, TOTAL, left, right, bendAngle, N };
}

// the Dhaka to Barisal launch route, and the Dhaka to Bhola one (Sadarghat to Chandpur is the same water;
// the Bhola track leaves Chandpur ghat straight down the Meghna instead of looping into the Dakatia mouth)
const BARISAL = loadTrack('track.txt', 'xsec.txt', [[65600, 68900]]);
const BHOLA = loadTrack('track-bhola.txt', 'xsec-bhola.txt', [[65600, 68400]]);

// ---- game metres <-> real metres ----
// Each leg is squeezed on its own, so Chandpur lands exactly on the leg boundary, and by river: the
// crowded Buriganga past Old Dhaka gets more game metres per real kilometre than the open Meghna.
// knots: [real km, game metres]
const LEGS = [
  { id: 'sad_cha', L: 7200, knots: [[0, 0], [12.5, 2600], [28.5, 4150], [KM.chandpur, 7200]] },        // Buriganga, Dhaleshwari, Meghna
  { id: 'cha_bar', L: 7600, knots: [[KM.chandpur, 0], [118, 4000], [140, 6000], [KM.barisal, 7600]] },  // Meghna, Kalabadar, Kirtankhola
  // Chandpur to Ilisha: 52.5 km of the lower Meghna squeezed into 4.6 km (the same squeeze as the Meghna
  // below Chandpur on the Barisal leg)
  { id: 'cha_bho', L: 4600, track: BHOLA, knots: [[KM.chandpur, 0], [KM.ilisha, 4600]] }
];
for (const l of LEGS) l.track = l.track || BARISAL;
const interp = (knots, v, from, to) => {
  if (v <= knots[0][from]) return knots[0][to] + (v - knots[0][from]) * (knots[1][to] - knots[0][to]) / (knots[1][from] - knots[0][from]);
  for (let i = 1; i < knots.length; i++) {
    if (v <= knots[i][from] || i === knots.length - 1) {
      const [a, b] = [knots[i - 1], knots[i]];
      return a[to] + (v - a[from]) * (b[to] - a[to]) / (b[from] - a[from]);
    }
  }
};
const realMetres = (leg, s) => interp(leg.knots, s, 1, 0) * 1000;
export const gameAt = (leg, km) => interp(leg.knots, km, 0, 1) / leg.L;
const sample = (T, arr, s) => {
  const N = T.N, f = clamp(s / XS, 0, N - 1), i = Math.floor(f), t = f - i;
  return arr[i] + ((arr[Math.min(N - 1, i + 1)] ?? arr[i]) - arr[i]) * t;
};

// how wide the water is in the game: real up to 450 m, then squeezed (2.4 km of Meghna reads as 1.3 km)
const gameWidth = (w) => w <= 450 ? w : Math.min(1500, 450 + (w - 450) * 0.45);
const MIN_W = 240;   // narrower than this and two launches cannot pass
const GAIN = 1.1;    // how much of the real bend angle survives the squeeze
const MAX_ANG = 0.55;
const ANG_SIGMA = 6, W_SIGMA = 5, SHARE_SIGMA = 10;   // in 40 m samples // radians; the game's river is a function of distance, so no bend may turn back on itself

function buildLeg(leg) {
  const L = leg.L, T = leg.track;
  const STEP = 40;   // game metres between samples
  const n = Math.round(L / STEP) + 1;
  const x = [], w = [];
  let cx = 0;
  // run-ups before and after the leg (the world extends 900 m past each end)
  const PAD = 1000;
  const out = [];
  for (let s = -PAD; s <= L + PAD; s += STEP) {
    const r = clamp(realMetres(leg, s), 0, T.TOTAL);
    // bends straighten out at the ghats, so the pontoons lie along the river
    const fade = smooth(clamp((s - 150) / 600, 0, 1)) * (1 - smooth(clamp((s - (L - 750)) / 600, 0, 1)));
    const ang = clamp(GAIN * sample(T, T.bendAngle, r), -MAX_ANG, MAX_ANG) * fade;
    const L_ = sample(T, T.left, r), R_ = sample(T, T.right, r);
    const realW = L_ + R_;
    let gw = Math.max(MIN_W, gameWidth(realW));
    // the launch track's place across the river: keep the same share of water on each side
    const share = realW > 0 ? (R_ - L_) / 2 / realW : 0;   // + means more water to the right of the track
    out.push({ s, ang, gw, share });
  }
  // integrate the bends into a centreline; the track (where launches run) sits at x(s), the river's middle
  // is shifted from it by the share
  // Smooth again in game metres: a real 2 km bend squeezed tenfold would be a kink, so no bend in the
  // game is shorter than about half a kilometre.
  const angs = gauss(out.map((o) => o.ang), ANG_SIGMA);
  let trackX = 0;
  for (let i = 0; i < out.length; i++) {
    if (i > 0) trackX += Math.tan((angs[i] + angs[i - 1]) / 2) * STEP;
    out[i].trackX = trackX;
  }
  const gws = gauss(out.map((o) => o.gw), W_SIGMA);
  const shares = gauss(out.map((o) => o.share), SHARE_SIGMA);
  // keep x(0) = 0 at the origin ghat
  const i0 = Math.round(PAD / STEP);
  const base = out[i0].trackX;
  for (let i = 0; i < out.length; i++) {
    const s = out[i].s;
    const fade = smooth(clamp((s - 150) / 600, 0, 1)) * (1 - smooth(clamp((s - (L - 750)) / 600, 0, 1)));
    const off = shares[i] * gws[i] * fade;          // centre of the water relative to the track
    x.push(Math.round((out[i].trackX - base + off) * 10) / 10);
    w.push(Math.round(gws[i]));
  }
  return { start: -PAD, step: STEP, x, w };
}

const result = {};
for (const leg of LEGS) result[leg.id] = buildLeg(leg);
// the whole voyages in one: Sadarghat to Chandpur, then on to Barisal (or Bhola) without a break
// blend: samples over which a jump in width at the join is eased out (the two tracks measure Chandpur's
// width differently: the Barisal one loops into the Dakatia mouth, the Bhola one does not)
const joinPaths = (a, b, La, blend = 0) => {
  const cut = Math.round((La - a.start) / a.step);            // sample at Chandpur on the first leg
  const join = Math.round((0 - b.start) / b.step);            // and on the second
  const dx = a.x[cut] - b.x[join];
  const dw = a.w[cut - 1] - b.w[join];
  return {
    start: a.start, step: a.step,
    x: a.x.slice(0, cut).concat(b.x.slice(join).map((v) => Math.round((v + dx) * 10) / 10)),
    w: a.w.slice(0, cut).concat(b.w.slice(join).map((v, j) => blend ? Math.round(v + dw * (1 - smooth(clamp(j / blend, 0, 1)))) : v))
  };
};
result.sad_bar = joinPaths(result.sad_cha, result.cha_bar, 7200);
result.sad_bho = joinPaths(result.sad_cha, result.cha_bho, 7200, 20);

// print where real places fall in each leg (fraction of the leg), for routes.js
if (process.argv.includes('--at')) {
  const km = process.argv.slice(process.argv.indexOf('--at') + 1).map(Number);
  for (const k of km) {
    // below Chandpur, the place is given for both the Barisal and the Bhola leg
    const legs = k <= KM.chandpur ? [LEGS[0]] : LEGS.slice(1);
    for (const leg of legs) console.log(k, leg.id, gameAt(leg, k).toFixed(4));
  }
  process.exit(0);
}

// stats
for (const [id, r] of Object.entries(result)) {
  const xs_ = r.x, ws = r.w;
  console.log(id, 'samples', xs_.length, 'x range', Math.min(...xs_).toFixed(0), Math.max(...xs_).toFixed(0), 'width', Math.min(...ws), Math.max(...ws));
  const line = [];
  for (let i = 0; i < xs_.length; i += 25) line.push(`${r.start + i * r.step}:${xs_[i].toFixed(0)}/${ws[i]}`);
  console.log(line.join(' '));
}

if (process.argv.includes('--write')) {
  const enc = (a) => '[' + a.join(',') + ']';
  let js = `// River shapes for each leg, built from OpenStreetMap by tools/osm/build-rivers.mjs. Do not edit by hand.\n`;
  js += `// Map data © OpenStreetMap contributors (ODbL). x: the river's middle (m, across); w: its width (m).\n`;
  js += `// Sample i is at s = start + i * step game metres along the leg.\n\n`;
  js += `export const RIVERS = {\n`;
  for (const [id, r] of Object.entries(result)) js += `  ${id}: { start: ${r.start}, step: ${r.step},\n    x: ${enc(r.x)},\n    w: ${enc(r.w)} },\n`;
  js += `};\n`;
  writeFileSync(join(here, '../../src/data/rivers.js'), js);
  console.log('wrote src/data/rivers.js', js.length, 'bytes');
}
