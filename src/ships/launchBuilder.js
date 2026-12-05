import * as THREE from 'three';
import { mergeStatic, fixNormals } from '../world/merge.js';
import { mat } from '../world/mats.js';
import { buildCrowd } from '../world/people.js';
import { buildOpenDeck } from './openDeck.js';
import { DeckLife } from '../world/life.js';
import { addStern, addLifeRafts, addWaterTanks, flagMaterial } from './launchFittings.js';
import { ledMaterial, navLights, searchBeam, lamp } from './nightLights.js';

// Builds a Bangladeshi river launch (multi-deck passenger vessel) from a spec in data/launches.js.
// Modelled on photos of the Dhaka–Chandpur and Dhaka–Barisal launches at Sadarghat:
//   - a long white hull with a coloured band at the waterline and the name painted big near the bow
//   - the main deck with rows of grilled window openings
//   - upper decks with rows of arched openings, railings and lifebuoys
//   - rounded fronts on every deck, stepping back in tiers, open balconies full of ceiling lights,
//     and a curved board with the route ("ঢাকা - চাঁদপুর - ঢাকা")
//   - a rounded wheelhouse on top, an LED name board, searchlight, mast and flag
// Model space: bow points to -z, starboard is +x, waterline at y = 0 when empty.

const DECK_H = 2.8;
const FWD = new THREE.Vector3(0, 0, -1), AIM = new THREE.Vector3();
const MAIN_DECK_Y = 2.35;   // low freeboard, as on the real launches: the first deck is not far above the water
const CLOTHES = ['#d94f4f', '#4f8fd9', '#e0c050', '#6fbf73', '#c47bd1', '#f2f0e8', '#e58a3a', '#2f2f3a', '#9b2d5a', '#3a7d7a'];
const SKIN = ['#8d5a3b', '#6e4428', '#a8714a', '#5b3a24'];
let ROUTE_BN = 'ঢাকা - চাঁদপুর - ঢাকা';
// the route board follows the leg being played (set before the launches are built)
export function setRouteBoard(text) { if (text) ROUTE_BN = text; }

function rnd(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

// plan view of the hull: square stern with rounded corners, long parallel sides, full rounded bow
function hullShape(hw, hl) {
  const s = new THREE.Shape();
  s.moveTo(-hw * 0.9, -hl);
  s.lineTo(hw * 0.9, -hl);
  s.quadraticCurveTo(hw, -hl, hw, -hl + 2.5);
  s.lineTo(hw, hl * 0.35);
  s.bezierCurveTo(hw, hl * 0.78, hw * 0.55, hl, 0, hl);
  s.bezierCurveTo(-hw * 0.55, hl, -hw, hl * 0.78, -hw, hl * 0.35);
  s.lineTo(-hw, -hl + 2.5);
  s.quadraticCurveTo(-hw, -hl, -hw * 0.9, -hl);
  return s;
}

// ---------------- the hull, as on the real Dhaka launches ----------------
// Plan: a long parallel body, then a fine entry to a sharp stem; a broad transom stern with rounded corners.
// v = distance forward of the centre (v = -z). Returns the half-width at the deck edge.
export const STEM_RAKE = 0.07;   // the stem rakes forward: at the keel the bow ends this fraction of the half-length further aft
export function planHalfWidth(v, hl, hw) {
  if (v < -hl + 2.5) return hw * (0.9 + 0.1 * Math.sqrt(Math.max(0, (v + hl) / 2.5)));
  if (v <= hl * 0.3) return hw;
  const t = Math.min(1, (v - hl * 0.3) / (hl * 0.7));
  return hw * Math.pow(Math.max(0, 1 - Math.pow(t, 1.8)), 0.62);
}
// The shell: the sheer rises to a tall bow with a white bulwark, the forefoot lifts (a raked stem),
// the sides flare a little, and the paint follows the photos: dark bottom, a coloured boot-top band
// at the waterline, white topsides and a coloured sheer stripe under the deck edge.
function buildHull(spec) {
  const hl = spec.len / 2, hw = spec.beam / 2, N = 64;
  const BOT = -2.4;
  const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const sheer = (v) => MAIN_DECK_Y + 2.1 * Math.pow(Math.max(0, (v - hl * 0.2) / (hl * 0.8)), 2) + 0.35 * Math.pow(Math.max(0, (-v - hl * 0.6) / (hl * 0.4)), 2);
  const keel = (v) => BOT + 3.6 * Math.pow(Math.max(0, (v - hl * 0.6) / (hl * 0.4)), 1.7);
  const bulw = (v) => 1.3 * sm(hl * 0.18, hl * 0.45, v);   // a long white bow bulwark, where the name is painted
  const rake = hl * STEM_RAKE;
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  const push = (x, y, z, color) => { pos.push(x, y, z); c.set(color); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
  const rowsAt = (v) => {
    const top = sheer(v), kl = Math.min(keel(v), top - 0.1), bt = top + bulw(v);
    // white topsides, a coloured stripe, (on some launches a pale band above the waterline), then the boot-top
    const lo = spec.lower || spec.hull;    // some launches paint the hull below the stripe grey
    const band = spec.band ? [[1.45, lo], [1.45, spec.band], [0.9, spec.band]] : [[0.9, lo]];
    const L = [[bt, spec.hull], [top, spec.hull], [top, spec.stripe], [top - 0.38, spec.stripe], [top - 0.38, lo],
      ...band, [0.9, spec.boot], [-0.3, spec.boot], [-0.3, spec.bottom], [kl + 0.35, spec.bottom], [kl, spec.bottom]];
    return L.map(([y, cc]) => {
      const yy = Math.max(kl, Math.min(bt, y));
      const frac = Math.min(1, (yy - kl) / Math.max(0.01, top - kl));
      // lower down, the bow ends further aft (raked stem); the sides flare out toward the deck; the bilge is rounded
      let x = planHalfWidth(v + rake * (1 - frac), hl, hw) * (0.93 + 0.07 * frac);
      if (yy < kl + 0.35) x *= 0.75 + 0.25 * (yy - kl) / 0.35;
      return [x, yy, cc];
    });
  };
  let M = 0;
  for (let i = 0; i <= N; i++) {
    const v = -hl + 2 * hl * i / N, z = -v;
    const rs = rowsAt(v);
    const ring = [...rs.map(([x, y, cc]) => [-x, y, cc]), [0, rs[rs.length - 1][1], spec.bottom], ...rs.slice().reverse().map(([x, y, cc]) => [x, y, cc])];
    M = ring.length;
    for (const [x, y, cc] of ring) push(x, y, z, cc);
  }
  for (let i = 0; i < N; i++) for (let k = 0; k < M - 1; k++) {
    const a = i * M + k, b = a + 1, cc = a + M, d = cc + 1;
    idx.push(a, cc, b, b, cc, d);
  }
  // the transom: close the flat stern
  {
    const rs = rowsAt(-hl), z = hl;
    const ring = [...rs.map(([x, y, cc]) => [-x, y, cc]), [0, rs[rs.length - 1][1], spec.bottom], ...rs.slice().reverse().map(([x, y, cc]) => [x, y, cc])];
    const ctr = push(0, sheer(-hl), z, spec.hull);
    const r0 = pos.length / 3;
    for (const [x, y, cc] of ring) push(x, y, z, cc);
    for (let k = 0; k < ring.length - 1; k++) idx.push(ctr, r0 + k, r0 + k + 1);
  }
  // the deck: grey plating at the sheer line, rising to the bow
  {
    const d0 = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const v = -hl + 2 * hl * i / N, z = -v, y = sheer(v) - 0.02, w = planHalfWidth(v, hl, hw);
      push(-w, y, z, '#7d8186'); push(w, y, z, '#7d8186');
    }
    for (let i = 0; i < N; i++) {
      const P = d0 + i * 2, S = P + 1, P2 = P + 2, S2 = P + 3;
      idx.push(P, S, P2, S, S2, P2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08, side: THREE.DoubleSide }));
  m.userData.sheer = sheer;
  return m;
}

// The launch's name painted big on the white bow bulwark, on a ribbon that follows the curve of the hull
// and rises with the sheer, as on the real launches (M Khan-7, Adventure-9).
function bowName(spec, sheer, hl, hw) {
  const v0 = hl * (spec.style ? 0.44 : 0.34), v1 = hl * (spec.style ? 0.93 : 0.8), H = 1.1, N = 24;
  const PW = 2048, PH = 256, L = (v1 - v0) * 1.03;
  const ratio = (PW / L) / (PH / H);       // keep the letters their true shape on the long ribbon
  const txt = spec.bowName || spec.bn;
  // one sheet per side: the owners' round badge sits at the bow end of the name
  const sheet = (bowRight) => {
    const c = canvas(PW, PH), x = c.getContext('2d');
    x.font = 'bold 210px "Hind Siliguri", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    // big and broad, as painted on the real bows: fill most of the ribbon, letters up to twice their usual width
    const tw = x.measureText(txt).width;
    const logo = !!spec.logo;
    const span = PW * (spec.style ? (logo ? 0.7 : 0.82) : 0.6);
    const sxx = Math.min(span / tw, ratio * 2.1);
    const cxp = PW / 2 + (logo ? (bowRight ? -1 : 1) * PW * 0.07 : 0);
    x.setTransform(sxx, 0, 0, 1, 0, 0);
    if (spec.nameEdge) { x.lineWidth = 26; x.lineJoin = 'round'; x.strokeStyle = spec.nameEdge; x.strokeText(txt, cxp / sxx, 140); }
    x.fillStyle = spec.nameCol || spec.stripe; x.fillText(txt, cxp / sxx, 140);
    if (logo) {
      // a white disc ringed in blue with the owners' initial and an anchor
      const lx = bowRight ? PW * 0.89 : PW * 0.11;
      x.setTransform(ratio, 0, 0, 1, 0, 0);
      const X = lx / ratio, Y = 132, R = 96;
      x.fillStyle = '#fbfbf8'; x.beginPath(); x.arc(X, Y, R, 0, 7); x.fill();
      x.lineWidth = 12; x.strokeStyle = spec.logoCol || '#2a62b8'; x.beginPath(); x.arc(X, Y, R - 8, 0, 7); x.stroke();
      x.fillStyle = spec.logoCol || '#2a62b8';
      x.font = 'italic bold 120px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText(spec.logo, X - 14, Y + 4);
      x.strokeStyle = '#1f8a4a'; x.lineWidth = 7;
      x.beginPath(); x.moveTo(X + 38, Y - 44); x.lineTo(X + 38, Y + 40); x.moveTo(X + 22, Y - 26); x.lineTo(X + 54, Y - 26); x.stroke();
      x.beginPath(); x.arc(X + 38, Y + 16, 26, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
    }
    return new THREE.MeshStandardMaterial({ map: tex(c), transparent: true, alphaTest: 0.3, roughness: 0.6, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  };
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    const m = sheet(sx > 0);
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const v = v0 + (v1 - v0) * i / N, xw = sx * (planHalfWidth(v, hl, hw) + 0.04), y = sheer(v) + 0.12;
      pos.push(xw, y, -v, xw, y + H, -v);
      const u = sx > 0 ? i / N : 1 - i / N;       // reads bow-wards on starboard, stern-wards on port
      uv.push(u, 0, u, 1);
    }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m);
    mesh.userData.keep = true;
    g.add(mesh);
    // two hawse pipes (the anchor-chain holes) near the top of the bow, ringed in steel
    for (const v of [hl * 0.83, hl * 0.875]) {
      const xw = planHalfWidth(v, hl, hw), dx = (planHalfWidth(v + 0.2, hl, hw) - planHalfWidth(v - 0.2, hl, hw)) / 0.4;
      const ang = Math.atan2(dx, 1);      // the hull side turns inward toward the stem
      const y = sheer(v) - 0.2;
      const ringM = mat('#c9ccce', { roughness: 0.4, metalness: 0.5 }), holeM = mat('#141414', { roughness: 1 });
      const ringG = new THREE.CircleGeometry(0.26, 14), holeG = new THREE.CircleGeometry(0.18, 14);
      for (const [gg, mm, off] of [[ringG, ringM, 0.03], [holeG, holeM, 0.045]]) {
        const d = new THREE.Mesh(gg, mm);
        d.position.set(sx * (xw + off), y, -v);
        d.rotation.y = sx * (Math.PI / 2 - ang);
        g.add(d);
      }
    }
  }
  return g;
}

// the underside of a deck's rounded overhang: a ceiling full of round lights, as in the photos
const ceilCache = new Map();
function ceilingLights(pal) {
  const key = pal ? pal.join() : '';
  if (ceilCache.has(key)) return ceilCache.get(key);
  const ceilTex = makeCeiling(pal);
  ceilCache.set(key, ceilTex);
  return ceilTex;
}
function makeCeiling(pal) {
  let ceilTex;
  const c = canvas(256, 256), x = c.getContext('2d');
  const e = canvas(256, 256), ex = e.getContext('2d');
  x.fillStyle = '#e9e5dc'; x.fillRect(0, 0, 256, 256);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, 256, 256);
  // decorative wavy coves, and rings of round lights following the curve of the deck
  for (let ring = 0; ring < 4; ring++) {
    const R = 120 - ring * 26;
    x.strokeStyle = ring % 2 ? '#cfc8b8' : '#d9d2c2'; x.lineWidth = 6;
    x.beginPath(); x.arc(128, 128, R - 12, 0, Math.PI * 2); x.stroke();
    // coloured LED coves (green and purple rings on Adventure-9), or one blue ring
    const cove = pal ? pal[ring % pal.length] : ring === 0 ? '#2a8cff' : '#000';
    ex.strokeStyle = cove; ex.lineWidth = pal ? 6 : 3;
    ex.beginPath(); ex.arc(128, 128, R - 12, 0, Math.PI * 2); ex.stroke();
    if (pal) { x.strokeStyle = cove; x.lineWidth = 6; x.beginPath(); x.arc(128, 128, R - 12, 0, Math.PI * 2); x.stroke(); }
    const n = 26 - ring * 5;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, px = 128 + Math.cos(a) * R, py = 128 + Math.sin(a) * R;
      x.fillStyle = '#fffbe8'; x.beginPath(); x.arc(px, py, 4, 0, 7); x.fill();
      const g = ex.createRadialGradient(px, py, 0, px, py, 7);
      g.addColorStop(0, '#fff6d8'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ex.fillStyle = g; ex.beginPath(); ex.arc(px, py, 7, 0, 7); ex.fill();
    }
  }
  ceilTex = { map: tex(c), emissive: tex(e) };
  return ceilTex;
}

function hullLayer(spec, y0, y1, scale, color, rough = 0.6) {
  const hw = (spec.beam / 2) * scale;
  const hl = (spec.len / 2) * (0.97 + 0.03 * scale);
  const g = new THREE.ExtrudeGeometry(hullShape(hw, hl), { depth: y1 - y0, bevelEnabled: false, curveSegments: 14 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  return new THREE.Mesh(g, mat(color, { roughness: rough, metalness: 0.1 }));
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function tex(c, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = THREE.RepeatWrapping;
  return t;
}

function person(x, px, bottom, h, r) {
  x.fillStyle = CLOTHES[Math.floor(r() * CLOTHES.length)];
  x.fillRect(px - h * 0.11, bottom - h * 0.74, h * 0.22, h * 0.74);
  x.fillStyle = SKIN[Math.floor(r() * SKIN.length)];
  x.fillRect(px - h * 0.08, bottom - h * 0.92, h * 0.16, h * 0.18);
  x.fillStyle = '#141414';
  x.fillRect(px - h * 0.08, bottom - h, h * 0.16, h * 0.08);
}

function lifebuoy(x, px, py, rad) {
  x.fillStyle = '#ff6a1a'; x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
  x.fillStyle = '#ffffff';
  for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(px, py); x.arc(px, py, rad, k * Math.PI / 2 + 0.2, k * Math.PI / 2 + 0.6); x.fill(); }
  x.fillStyle = '#2a2826'; x.beginPath(); x.arc(px, py, rad * 0.55, 0, 7); x.fill();
}

// Side wall of one deck, drawn along its whole length.
// kind: 'main' (grilled openings), 'arch' (rows of arched openings), 'top' (arches and the top rail)
function deckSide(spec, kind, len, crowd, seed) {
  // drawn in a 1024 x 128 layout on a canvas twice that size, so the long walls stay sharp up close
  const W = 1024, H = 128, K = 2;
  const c = canvas(W * K, H * K), x = c.getContext('2d');
  const e = canvas(W * K, H * K), ex = e.getContext('2d');
  x.scale(K, K); ex.scale(K, K);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  const r = rnd(seed), rp = rnd(seed + 99);
  const pxm = W / len;
  x.fillStyle = spec.hull; x.fillRect(0, 0, W, H);

  if (kind === 'main') {
    // grilled openings with the crowded lower deck behind them, a blue-grey band below
    const bay = 3.2;
    for (let m = 0.8; m + 2.4 < len; m += bay) {
      const ox = m * pxm, ow = 2.5 * pxm, oy = 20, oh = 74;
      x.fillStyle = '#2a2a2c'; x.fillRect(ox, oy, ow, oh);
      // the open lower deck under white tube lights: brightest under the ceiling, here and there a warm bulb
      const lg = ex.createLinearGradient(0, oy, 0, oy + oh);
      const lc = r() < 0.25 ? '255,190,110' : '225,238,255';
      lg.addColorStop(0, `rgba(${lc},0.75)`); lg.addColorStop(0.35, `rgba(${lc},0.4)`); lg.addColorStop(1, `rgba(${lc},0.12)`);
      ex.fillStyle = lg; ex.fillRect(ox, oy, ow, oh);
      ex.fillStyle = '#ffffff'; ex.fillRect(ox + ow * 0.2, oy + 2, ow * 0.6, 2);      // the tube light
      const n = Math.floor(rp() * 3 * (0.2 + crowd));
      for (let k = 0; k < n; k++) person(x, ox + 4 + rp() * (ow - 8), oy + oh, 40 + rp() * 14, rp);
      x.fillStyle = 'rgba(210,210,200,0.85)';
      for (let k = ox + 5; k < ox + ow; k += 7) x.fillRect(k, oy, 1.5, oh);
      x.fillRect(ox, oy + oh * 0.45, ow, 2);
    }
    x.fillStyle = '#7f93a8'; x.fillRect(0, 100, W, 28);
    x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, 100, W, 2);
  } else {
    // arched openings: a pier of white wall between each, an inner wall with doors and windows,
    // a railing with a red top rail, and lifebuoys here and there
    // big round-topped openings with only a narrow pier of wall between them, as on the real launches
    // (Parabat, Sundarban, Surovi); on the top deck the name runs along the wall above them
    const top = kind === 'top';
    const bay = top ? 3.2 : 2.9;
    const oy0 = top ? 30 : 14;
    for (let m = 0.6; m + 2.2 < len; m += bay) {
      const ox = m * pxm, ow = (bay - 0.5) * pxm, oy = oy0, oh = 116 - oy0, ar = Math.min(ow / 2, oh * 0.45);
      x.fillStyle = '#26231f';
      x.beginPath(); x.moveTo(ox, oy + oh); x.lineTo(ox, oy + ar); x.arc(ox + ar, oy + ar, ar, Math.PI, 0); x.lineTo(ox + ow, oy + oh); x.closePath(); x.fill();
      // the cabin wall behind, in shadow: wooden doors and green-glass windows
      const door = r() < 0.5;
      x.fillStyle = door ? '#4e3220' : '#2c4f40';
      x.fillRect(ox + ow * 0.28, oy + ar * 0.9, ow * 0.44, oh - ar * 0.9 - 2);
      if (!door) { x.fillStyle = 'rgba(255,255,255,0.1)'; x.fillRect(ox + ow * 0.28, oy + ar * 0.9, ow * 0.44, 5); }
      // the walkway is lit by a lamp in the ceiling of each arch: a soft wash, brightest at the top
      ex.save();
      ex.beginPath(); ex.moveTo(ox, oy + oh); ex.lineTo(ox, oy + ar); ex.arc(ox + ar, oy + ar, ar, Math.PI, 0); ex.lineTo(ox + ow, oy + oh); ex.closePath(); ex.clip();
      const wg = ex.createRadialGradient(ox + ow / 2, oy + 8, 2, ox + ow / 2, oy + 8, oh * 0.95);
      wg.addColorStop(0, 'rgba(235,244,255,0.55)'); wg.addColorStop(0.5, 'rgba(235,244,255,0.16)'); wg.addColorStop(1, 'rgba(235,244,255,0.04)');
      ex.fillStyle = wg; ex.fillRect(ox, oy, ow, oh);
      ex.restore();
      // the cabin door or window: white tube light, a warm bulb, or curtains drawn with the light off
      const dx = ox + ow * 0.28, dy = oy + ar * 0.9, dw = ow * 0.44, dh = oh - ar * 0.9 - 2;
      const lit = r();
      if (lit < 0.75) {
        const col = lit < 0.4 ? '238,246,255' : lit < 0.62 ? '255,214,140' : '255,240,210';
        const dg = ex.createLinearGradient(0, dy, 0, dy + dh);
        dg.addColorStop(0, `rgba(${col},0.95)`); dg.addColorStop(0.6, `rgba(${col},0.7)`); dg.addColorStop(1, `rgba(${col},0.3)`);
        ex.fillStyle = dg; ex.fillRect(dx, dy, dw, dh);
        if (!door) {
          // curtains at the sides, glowing faintly with the light behind them
          const cc = ['#8c3b4a', '#4a6aa0', '#b8865a', '#6d8f5a'][Math.floor(r() * 4)];
          x.fillStyle = cc; x.fillRect(dx, dy, dw * 0.22, dh); x.fillRect(dx + dw * 0.78, dy, dw * 0.22, dh);
          ex.fillStyle = 'rgba(0,0,0,0.55)'; ex.fillRect(dx, dy, dw * 0.22, dh); ex.fillRect(dx + dw * 0.78, dy, dw * 0.22, dh);
        }
      } else if (lit < 0.85) { ex.fillStyle = 'rgba(120,150,220,0.25)'; ex.fillRect(dx, dy, dw, dh); }   // a TV's glow
      ex.fillStyle = '#ffffff'; ex.fillRect(ox + ow / 2 - 4, oy + 5, 8, 2);       // the tube light in the arch
      // people at the railing
      const n = Math.floor(rp() * 2.4 * crowd);
      for (let k = 0; k < n; k++) person(x, ox + 5 + rp() * (ow - 10), oy + oh, 44 + rp() * 12, rp);
      if (r() < 0.12) lifebuoy(x, ox + ow / 2, oy + oh - 26, 9);
    }
    // railing along the front of the walkway
    x.fillStyle = '#f4f2ec'; x.fillRect(0, 84, W, 3); x.fillRect(0, 100, W, 2);
    for (let k = 0; k < W; k += 6) x.fillRect(k, 84, 1.5, 30);
    x.fillStyle = '#c8322a'; x.fillRect(0, 82, W, 3);
    // a deck edge band
    x.fillStyle = spec.stripe2; x.fillRect(0, 118, W, 10);
    if (top) {
      // the launch's name in big letters along the top deck, in English and Bangla
      x.textBaseline = 'middle'; x.textAlign = 'center';
      x.font = 'bold 30px "Hind Siliguri", Arial, sans-serif';
      const label = `${spec.name}  ${spec.bn}`;
      for (const f of len > 40 ? [0.28, 0.72] : [0.5]) {
        x.fillStyle = spec.stripe2; x.fillText(label, f * W, 17, W * 0.42);
      }
    }
  }
  x.fillStyle = spec.stripe; x.fillRect(0, 0, W, 5);
  // strings of coloured lights under the deck edge (they glow at night)
  const led = ['#ff3b6b', '#3bd1ff', '#ffe14d', '#6bff7a', '#ff9b3b'];
  for (let m = 0.4; m < len; m += 0.9) { ex.fillStyle = led[Math.floor(m * 7) % led.length]; ex.fillRect(m * pxm, 6, 3, 2); }
  return { map: tex(c), emissive: tex(e), canvas: c };
}

// a rounded rectangle path
function rrPath(g, x0, y0, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x0 + r, y0);
  g.arcTo(x0 + w, y0, x0 + w, y0 + h, r);
  g.arcTo(x0 + w, y0 + h, x0, y0 + h, r);
  g.arcTo(x0, y0 + h, x0, y0, r);
  g.arcTo(x0, y0, x0 + w, y0, r);
  g.closePath();
}
// lettering hM metres tall (em size) centred at (cx, cy), in a metre-scaled canvas
function wallText(g, txt, cx, cy, hM, col, maxW, edge) {
  g.save(); g.translate(cx, cy); g.scale(hM / 100, hM / 100);
  g.font = 'bold 100px "Hind Siliguri", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (edge) { g.lineWidth = 12; g.lineJoin = 'round'; g.strokeStyle = edge; g.strokeText(txt, 0, 0, maxW * 100 / hM); }
  g.fillStyle = col; g.fillText(txt, 0, 0, maxW * 100 / hM);
  g.restore();
}

// Side wall of one deck for the launches copied from photos (spec.style: 'mkhan' or 'adventure').
// Drawn in metres (the canvas is scaled so 1 unit = 1 m along the deck and down the wall), so round
// openings come out round on the ship. y is measured down from the top of the wall.
//   mkhan:     rows of tall rounded openings close together, a white wall band with the name or route
//              in blue, red-and-blue diagonal stripes across the decks, a white lattice on the top deck
//   adventure: wider rounded-rectangle openings outlined in light blue, orange lifebuoys at the railings,
//              curtains drawn across the lower deck, the name and route in red on the wall bands
function deckSideStyled(spec, kind, len, crowd, seed, di) {
  const PW = 3072, PH = 192, HM = DECK_H - 0.2;
  const c = canvas(PW, PH), x = c.getContext('2d');
  const e = canvas(PW, PH), ex = e.getContext('2d');
  x.setTransform(PW / len, 0, 0, PH / HM, 0, 0); ex.setTransform(PW / len, 0, 0, PH / HM, 0, 0);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, len, HM);
  x.fillStyle = spec.hull; x.fillRect(0, 0, len, HM);
  const r = rnd(seed), rp = rnd(seed + 99);
  const adv = spec.style === 'adventure', top = kind === 'top', main = kind === 'main';
  const lattice = top && spec.lattice;
  const O = adv ? { bay: 2.25, w: 1.86, y0: 0.55, y1: 2.48, rad: 0.42 } : { bay: 1.66, w: 1.38, y0: 0.44, y1: 2.5, rad: 0.56 };
  if (lattice) Object.assign(O, { bay: 3.4, w: 3.2, y0: 0.32, rad: 0.12 });
  const rail = '#e3e6e6';
  for (let m = 0.8; m + O.w + 0.6 < len; m += O.bay) {
    const ox = m, oy = O.y0, w = O.w, h = O.y1 - O.y0;
    if (spec.trim) { x.fillStyle = spec.trim; rrPath(x, ox - 0.07, oy - 0.07, w + 0.14, h + 0.14, O.rad + 0.07); x.fill(); }
    x.fillStyle = '#24231f'; rrPath(x, ox, oy, w, h, O.rad); x.fill();
    if (main && spec.curtains) {
      // curtains drawn across the lower deck's openings, now and then tied back
      x.save(); rrPath(x, ox, oy, w, h, O.rad); x.clip();
      const gap = r() < 0.3 ? 0.35 + r() * 0.3 : 0;
      const pw = (w - gap) / 2;
      for (const [px, pww] of [[ox, pw], [ox + pw + gap, pw]]) {
        x.fillStyle = spec.curtains; x.fillRect(px, oy, pww, h);
        x.fillStyle = 'rgba(80,60,60,0.22)';
        for (let k = px + 0.06; k < px + pww; k += 0.16) x.fillRect(k, oy, 0.05, h);
      }
      if (gap) person(x, ox + pw + gap / 2, O.y1, 1.55, rp);
      x.restore();
      ex.globalAlpha = 0.3; ex.fillStyle = '#ffd9a0'; rrPath(ex, ox, oy, w, h, O.rad); ex.fill(); ex.globalAlpha = 1;
      continue;
    }
    if (main) {
      // the open hall of the main deck: light from the far side's openings, a pillar, people sitting on
      // mats, and now and then a pile of sacks
      x.fillStyle = '#3a3a36'; x.fillRect(ox + w * 0.15, oy + h * 0.35, w * 0.7, h * 0.4);
      ex.globalAlpha = 0.35; ex.fillStyle = '#ffd9a0'; ex.fillRect(ox + w * 0.15, oy + h * 0.35, w * 0.7, h * 0.4); ex.globalAlpha = 1;
      x.fillStyle = '#d8d4ca'; x.fillRect(ox + w * (0.3 + r() * 0.4), oy, 0.07, h);
      if (r() < 0.3) { x.fillStyle = '#c9b48a'; x.fillRect(ox + 0.15, O.y1 - 0.5, w * 0.45, 0.5); }
      const ns = Math.floor(rp() * 3.2 * (0.3 + crowd) * w / 1.5);
      for (let k = 0; k < ns; k++) person(x, ox + 0.2 + rp() * (w - 0.4), O.y1, 0.95 + rp() * 0.15, rp);
    }
    // the cabin wall at the back: wooden doors and windows, lit at night
    const n = main ? 0 : lattice ? 3 : 1;
    for (let k = 0; k < n; k++) {
      const iw = Math.min(0.85, w * 0.5), ix = ox + (w / n) * (k + 0.5) - iw / 2, iy = oy + (lattice ? 0.6 : 0.4);
      const door = r() < 0.5;
      x.fillStyle = door ? '#5a3a24' : '#33524a'; x.fillRect(ix, iy, iw, O.y1 - iy - 0.02);
      if (r() < 0.75) { ex.globalAlpha = 0.7; ex.fillStyle = adv && r() < 0.35 ? '#9dffc8' : '#ffd890'; ex.fillRect(ix, iy, iw, O.y1 - iy - 0.02); ex.globalAlpha = 1; }
    }
    ex.fillStyle = '#ffffff'; ex.fillRect(ox + w / 2 - 0.1, oy + 0.1, 0.2, 0.05);     // ceiling lamp
    const np = Math.floor(rp() * 2.6 * crowd * w / 1.5);
    for (let k = 0; k < np; k++) person(x, ox + 0.25 + rp() * (w - 0.5), O.y1, 1.45 + rp() * 0.25, rp);
    // stainless railing
    const ry = O.y1 - 1.0;
    x.fillStyle = rail;
    x.fillRect(ox, ry, w, 0.05); x.fillRect(ox, ry + 0.5, w, 0.03);
    for (let k = ox + 0.06; k < ox + w; k += 0.13) x.fillRect(k, ry, 0.025, O.y1 - ry);
    if (r() < (adv ? 0.6 : 0.1)) lifebuoy(x, ox + w * (0.3 + r() * 0.4), ry + 0.42, 0.27);
  }
  if (lattice) {
    // a screen of white interlocking arches across the top of the top deck (fish-scale lattice)
    x.save(); x.beginPath(); x.rect(0, O.y0, len, 0.95); x.clip();
    x.strokeStyle = spec.hull; x.lineWidth = 0.07;
    const R = 0.5;
    for (let row = 0; row < 3; row++) for (let cx = (row % 2) * R; cx < len + R; cx += 2 * R) {
      x.beginPath(); x.arc(cx, O.y0 + 0.05 + row * R, R, 0, Math.PI * 2); x.stroke();
    }
    x.restore();
    x.fillStyle = spec.hull; x.fillRect(0, O.y0 + 0.9, len, 0.07);
  }
  // red-and-blue diagonal stripes painted across the decks (M Khan-7); measured from the aft end,
  // continued deck to deck, so they run up the whole side
  if (spec.diag && !top) {
    const k = 0.55, hb = di * DECK_H;
    for (let u = 9; u < len + 4; u += 13) {
      spec.diag.forEach((col, j) => {
        const u0 = u + j * 0.5;
        x.fillStyle = col; x.beginPath();
        x.moveTo(u0 + (hb + HM) * k, 0); x.lineTo(u0 + 0.32 + (hb + HM) * k, 0);
        x.lineTo(u0 + 0.32 + hb * k, HM); x.lineTo(u0 + hb * k, HM); x.closePath(); x.fill();
      });
    }
  }
  // the name and the route painted on the wall band above the openings
  const txt = spec.walls && spec.walls[di];
  if (txt) for (const f of [0.3, 0.72]) wallText(x, txt, f * len, O.y0 / 2 + 0.02, O.y0 - 0.06, spec.wallCol || spec.stripe, len * 0.3, null);
  x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, 0, len, 0.04);        // shadow under the slab
  // strings of coloured lights under the deck edge (they glow at night)
  const led = ['#ff3b6b', '#3bd1ff', '#ffe14d', '#6bff7a', '#ff9b3b'];
  for (let m = 0.4; m < len; m += 0.9) { ex.fillStyle = led[Math.floor(m * 7) % led.length]; ex.fillRect(m, 0.06, 0.1, 0.05); }
  return { map: tex(c), emissive: tex(e), canvas: c };
}

function sideTexture(spec, kind, len, crowd, seed, di) {
  return spec.style ? deckSideStyled(spec, kind, len, crowd, seed, di) : deckSide(spec, kind, len, crowd, seed);
}

// The rounded open front of a deck for the photo-matched launches: a balcony full of coloured ceiling
// lights behind a stainless railing, above a white board with the route or the name in one colour.
function deckFrontStyled(spec, text, col) {
  const W = 1024, H = 128;
  const c = canvas(W, H), x = c.getContext('2d');
  const e = canvas(W, H), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  const r = rnd(spec.len * 7 + (text || '').length * 31);
  x.fillStyle = '#2b2a2c'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#ecebe6'; x.fillRect(0, 0, W, 12);
  const cc = spec.ceil || ['#fff6d8'];
  for (let i = 0; i < 90; i++) {
    const px = r() * W, py = 14 + r() * 14, k = cc[i % cc.length];
    x.fillStyle = k; x.fillRect(px, py, 5, 3);
    ex.fillStyle = k; ex.fillRect(px - 1, py - 1, 7, 5);
  }
  ex.globalAlpha = 0.6; ex.fillStyle = cc[0]; ex.fillRect(0, 12, W, 3); ex.globalAlpha = 1;
  for (let px = 30; px < W; px += 92) {
    x.fillStyle = r() < 0.5 ? '#5a3a24' : '#33524a'; x.fillRect(px, 30, 26, 44);
    ex.globalAlpha = 0.6; ex.fillStyle = '#ffd890'; ex.fillRect(px, 30, 26, 44); ex.globalAlpha = 1;
  }
  for (let i = 0; i < 9; i++) person(x, r() * W, 74, 40 + r() * 8, r);
  x.fillStyle = '#e3e6e6'; x.fillRect(0, 48, W, 3); x.fillRect(0, 61, W, 2);
  for (let k = 0; k < W; k += 6) x.fillRect(k, 48, 1.5, 27);
  x.fillStyle = spec.hull; x.fillRect(0, 75, W, 53);
  if (spec.trim) { x.fillStyle = spec.trim; x.fillRect(0, 123, W, 5); }
  if (text) {
    x.font = 'bold 46px "Hind Siliguri", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const cx of [W * 0.17, W * 0.5, W * 0.83]) { x.fillStyle = col; x.fillText(text, cx, 101, W * 0.3); }
  }
  ex.globalAlpha = 0.22; ex.fillStyle = '#ffffff'; ex.fillRect(0, 75, W, 53); ex.globalAlpha = 1;
  return { map: tex(c), emissive: tex(e) };
}

// The rounded open front of a deck: a balcony with a lattice railing, pillars and a ceiling full of
// spotlights, above a curved board with the route (or, on the top deck, the launch's name).
function deckFront(spec, kind, board) {
  const W = 1024, H = 128;
  const c = canvas(W, H), x = c.getContext('2d');
  const e = canvas(W, H), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  const r = rnd(spec.len * 13 + board.length);
  // the open balcony
  x.fillStyle = '#2f2c2a'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#e9e3d6'; x.fillRect(0, 0, W, 14);                    // ceiling edge
  for (let i = 0; i < 70; i++) {                                      // ceiling spotlights
    const px = r() * W, py = 16 + r() * 22;
    x.fillStyle = '#f6efd8'; x.fillRect(px, py, 4, 3);
    ex.fillStyle = '#ffffff'; ex.fillRect(px - 1, py - 1, 6, 5);
  }
  ex.globalAlpha = 0.4; ex.fillStyle = '#9fd8ff'; ex.fillRect(0, 12, W, 4); ex.globalAlpha = 1;   // blue strip light
  for (let px = 64; px < W; px += 170) { x.fillStyle = '#d9b860'; x.fillRect(px, 14, 8, 60); }  // golden pillars
  for (let i = 0; i < 10; i++) person(x, r() * W, 72, 40 + r() * 10, r);
  // lattice railing
  x.strokeStyle = 'rgba(230,230,225,0.9)'; x.lineWidth = 1.5;
  for (let k = 0; k < W; k += 10) { x.beginPath(); x.moveTo(k, 52); x.lineTo(k + 10, 72); x.moveTo(k + 10, 52); x.lineTo(k, 72); x.stroke(); }
  x.fillStyle = '#f4f2ec'; x.fillRect(0, 50, W, 3);
  // the board with the route or name, repeated so it reads from any angle
  if (kind === 'name') {
    x.fillStyle = '#16191c'; x.fillRect(0, 76, W, 52);
    x.font = 'bold 40px "Hind Siliguri", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const [cx, txt, col] of [[W * 0.25, spec.bn, '#ff3b3b'], [W * 0.75, spec.name, '#3bff7a']]) {
      x.fillStyle = col; x.fillText(txt, cx, 103, W * 0.45);
      ex.fillStyle = col; ex.font = x.font; ex.textAlign = 'center'; ex.textBaseline = 'middle'; ex.fillText(txt, cx, 103, W * 0.45);
    }
  } else {
    x.fillStyle = '#f7f5ef'; x.fillRect(0, 76, W, 52);
    x.fillStyle = spec.stripe; x.fillRect(0, 122, W, 6);
    x.font = 'bold 40px "Hind Siliguri", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const parts = board.split(' - ');
    for (const cx of [W * 0.25, W * 0.75]) {
      // "ঢাকা" in dark blue, the destination in red, as painted on the real boards
      const total = x.measureText(board).width;
      let px = cx - total / 2;
      parts.forEach((p, i) => {
        x.fillStyle = i === 1 ? '#c81e1e' : '#1d3f8f';
        x.textAlign = 'left'; x.fillText(p, px, 101);
        px += x.measureText(p).width;
        if (i < parts.length - 1) { x.fillStyle = '#333'; x.fillText(' - ', px, 101); px += x.measureText(' - ').width; }
      });
    }
    ex.globalAlpha = 0.25; ex.fillStyle = '#ffffff'; ex.fillRect(0, 76, W, 52); ex.globalAlpha = 1;
  }
  return { map: tex(c), emissive: tex(e) };
}

function ledBoard(spec) {
  const c = canvas(1024, 128), x = c.getContext('2d');
  const b = spec.board || { bg: '#121416', fg: '#ff3030', frame: '#3a3d40' };
  x.fillStyle = b.bg; x.fillRect(0, 0, 1024, 128);
  x.strokeStyle = b.frame; x.lineWidth = 10; x.strokeRect(5, 5, 1014, 118);
  x.font = 'bold 80px "Hind Siliguri", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = b.fg; x.fillText(spec.boardText || `এম.ভি ${spec.bn}`, 512, 68, 970);
  // at night only the LED letters light up (and the board's face a little), not the whole board
  const e = canvas(1024, 128), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, 1024, 128);
  ex.globalAlpha = 0.12; ex.fillStyle = b.bg; ex.fillRect(0, 0, 1024, 128); ex.globalAlpha = 1;
  ex.font = x.font; ex.textAlign = 'center'; ex.textBaseline = 'middle';
  ex.fillStyle = b.fg; ex.fillText(spec.boardText || `এম.ভি ${spec.bn}`, 512, 68, 970);
  return new THREE.MeshStandardMaterial({ map: tex(c), emissiveMap: tex(e), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5 });
}

// a box with a rounded (half-cylinder) front at -z. Materials: [side, front, top, bottom]
function roundedBlock(w, h, len, y, zFore, mats, segs = 20) {
  const r = w / 2;
  const boxLen = Math.max(0.1, len - r);
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, boxLen), [mats[0], mats[0], mats[2], mats[3], mats[0], mats[0]]);
  box.position.set(0, y + h / 2, zFore + r + boxLen / 2);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segs, 1, false, Math.PI / 2, Math.PI), [mats[1], mats[2], mats[3]]);
  cyl.position.set(0, y + h / 2, zFore + r);
  g.add(box, cyl);
  return g;
}

function emissiveMat(t) {
  return new THREE.MeshStandardMaterial({ map: t.map, emissive: new THREE.Color('#ffffff'), emissiveMap: t.emissive, emissiveIntensity: 0, roughness: 0.75 });
}

// LED light strips, as on Dhaka launches at night: colours chase along every deck edge.
const LED_PALETTES = [
  ['#ff2a2a', '#ffb020', '#f8f040', '#30e060', '#2aa0ff', '#a040ff'],   // rainbow
  ['#2a7bff', '#ffffff', '#2a7bff', '#40e0ff'],                          // blue and white
  ['#ff3030', '#30ff60', '#ff3030', '#ffe040'],                          // red, green and gold
  ['#ff30c0', '#30f0ff', '#ff30c0', '#ffffff'],                          // magenta and cyan
  ['#ffd060', '#ffffff', '#ffb030', '#ffffff']                           // warm white and gold
];
// a thin tube around a rounded deck outline: down one side, round the front, back along the other
function ledStrip(halfW, zCentre, zAft, y, matl, segLen) {
  const pts = [];
  for (let z = zAft; z > zCentre; z -= 2) pts.push(new THREE.Vector3(-halfW, y, z));
  for (let k = 0; k <= 24; k++) {
    const a = Math.PI * k / 24;
    pts.push(new THREE.Vector3(-Math.cos(a) * halfW, y, zCentre - Math.sin(a) * halfW));
  }
  for (let z = zCentre + 2; z <= zAft; z += 2) pts.push(new THREE.Vector3(halfW, y, z));
  // and across the stern, closing the loop
  for (let x = halfW - 1.5; x > -halfW + 0.5; x -= 1.5) pts.push(new THREE.Vector3(x, y, zAft + 0.05));
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  const len = curve.getLength();
  const geo = new THREE.TubeGeometry(curve, Math.ceil(len / 0.6), 0.07, 3, false);
  // u runs in metres along the strip (the LED shader spaces the bulbs and the colours by it)
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len);
  const m = new THREE.Mesh(geo, matl);
  m.castShadow = false;
  return m;
}

// ======================= detailed decks (the player's and the rival's launch) =======================
// Built as real structure, not painted boxes, after photos of M Khan-7 and Adventure-9:
//   - an outer wall with real openings cut through it (rounded or arched), framed in the trim colour
//   - behind it a walkway, with stainless railings, lifebuoys, passengers standing at the rail,
//     a row of ceiling lamps, and the cabin wall with doors and windows that light up at night
//   - a thick white deck edge (band) at the top of every deck, where the name and route are painted
//   - open, rounded balconies at the front with railings and ceilings full of coloured lights
const BAND = 0.7;    // the deck edge
const REC = 1.5;     // the walkway between the outer wall and the cabins
const GALLERY = 2.2; // the open stern gallery behind the cabins on every deck
const OPEN_STYLES = {
  adventure: { w: 1.92, bay: 2.36, rad: 0.42, b0: 0.1, t0: 0.06, shape: 'rr' },
  mkhan: { w: 1.42, bay: 1.74, rad: 0.6, b0: 0.08, t0: 0.06, shape: 'rr' },
  lattice: { w: 3.25, bay: 3.5, rad: 0.2, b0: 0.08, t0: 0.06, shape: 'rr' },
  classic: { w: 2.2, bay: 2.8, rad: 1.1, b0: 0.12, t0: 0.1, shape: 'arch' }
};

function holePath(x0, y0, w, h, O) {
  const p = new THREE.Path();
  if (O.shape === 'arch') {
    const r = Math.min(w / 2, h * 0.5);
    p.moveTo(x0, y0); p.lineTo(x0 + w, y0); p.lineTo(x0 + w, y0 + h - r);
    p.absarc(x0 + w / 2, y0 + h - r, r, 0, Math.PI, false);
    p.lineTo(x0, y0);
    return p;
  }
  const r = Math.min(O.rad, w / 2, h / 2);
  p.moveTo(x0 + r, y0); p.lineTo(x0 + w - r, y0);
  p.absarc(x0 + w - r, y0 + r, r, -Math.PI / 2, 0, false);
  p.lineTo(x0 + w, y0 + h - r);
  p.absarc(x0 + w - r, y0 + h - r, r, 0, Math.PI / 2, false);
  p.lineTo(x0 + r, y0 + h);
  p.absarc(x0 + r, y0 + h - r, r, Math.PI / 2, Math.PI, false);
  p.lineTo(x0, y0 + r);
  p.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return p;
}

// the outer wall of one side of a deck: L long, H tall, with a row of openings cut through it;
// the rim of each opening (bevel and reveal) takes the second material, the trim colour
function facadeGeo(L, H, O) {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(L, 0); s.lineTo(L, H); s.lineTo(0, H); s.lineTo(0, 0);
  const n = Math.max(0, Math.floor((L - 1.0 + (O.bay - O.w)) / O.bay));
  const used = n * O.bay - (O.bay - O.w), start = (L - used) / 2;
  const xs = [];
  for (let k = 0; k < n; k++) {
    const x0 = start + k * O.bay;
    xs.push(x0 + O.w / 2);
    s.holes.push(holePath(x0, O.b0, O.w, H - O.b0 - O.t0, O));
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, curveSegments: 3, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.06, bevelSegments: 1 });
  fixNormals(g);
  return { g, xs };
}

// white paint with the red-and-blue diagonal stripes (M Khan-7) and a coloured line, drawn in metres.
// The stripes are fixed in the ship's own space (world z), so they run on from wall to deck edge.
// map: z = a + b * x for a point x metres along this surface; h0: its bottom's height above the main deck
function paintTex(spec, L, H, h0, a, b, metresUV, line) {
  const PW = 2048, PH = Math.max(32, Math.min(256, Math.round(PW * H / L * 1.5)));
  const c = canvas(PW, PH), x = c.getContext('2d');
  x.fillStyle = spec.hull; x.fillRect(0, 0, PW, PH);
  x.setTransform(PW / L, 0, 0, -PH / H, 0, PH);       // metres, y up
  if (spec.diag) {
    const k = 0.55;
    for (const zs of spec._stripeZ) spec.diag.forEach((col, j) => {
      const z0 = zs - j * 0.5;
      const X = (z, y) => (z - k * (h0 + y) - a) / b;
      x.fillStyle = col; x.beginPath();
      x.moveTo(X(z0, 0), 0); x.lineTo(X(z0 - 0.34, 0), 0); x.lineTo(X(z0 - 0.34, H), H); x.lineTo(X(z0, H), H); x.closePath(); x.fill();
    });
  }
  if (line) { x.fillStyle = line[0]; x.fillRect(0, 0, L, line[1]); }
  const t = tex(c);
  if (metresUV) t.repeat.set(1 / L, 1 / H);
  return t;
}

// stainless railing: posts and rails on a see-through sheet, one tile per metre
let railTexC;
function railTex() {
  if (railTexC) return railTexC;
  const c = canvas(128, 128), x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  x.fillStyle = '#dfe3e4';
  x.fillRect(0, 0, 128, 7); x.fillRect(0, 60, 128, 4); x.fillRect(0, 118, 128, 4);
  for (let k = 4; k < 128; k += 16) x.fillRect(k, 0, 3, 128);
  x.fillStyle = '#9aa0a3'; x.fillRect(0, 6, 128, 2);
  railTexC = tex(c, true);
  railTexC.wrapT = THREE.ClampToEdgeWrapping;
  return railTexC;
}
let railMat;
function railMaterial() {
  if (!railMat) railMat = new THREE.MeshStandardMaterial({ map: railTex(), alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.35 });
  return railMat;
}
function scaleU(geo, k) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * k); return geo; }
function scaleV(geo, k) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * k); return geo; }

// a white fish-scale lattice of arches (top deck of M Khan-7), one tile per metre
let latTex;
function latticeTex(col) {
  if (latTex) return latTex;
  const c = canvas(128, 128), x = c.getContext('2d');
  x.clearRect(0, 0, 128, 128);
  x.strokeStyle = col; x.lineWidth = 7;
  for (const [cx, cy] of [[0, 0], [128, 0], [64, 64], [0, 128], [128, 128], [64, -64], [64, 192]]) { x.beginPath(); x.arc(cx, cy, 64, 0, Math.PI * 2); x.stroke(); }
  x.fillStyle = col; x.fillRect(0, 0, 128, 6); x.fillRect(0, 122, 128, 6);
  latTex = tex(c, true);
  return latTex;
}

// the cabin wall behind the walkway: doors and windows, one tile per 4 m; windows glow at night
const cabinCache = new Map();
const CAB_TILE = 16;      // metres of cabin wall in one texture tile (four bays, each lit differently)
function cabinTex(glow) {
  if (cabinCache.has(glow)) return cabinCache.get(glow);
  const W = 1024;
  const c = canvas(W, 140), x = c.getContext('2d');
  const e = canvas(W, 140), ex = e.getContext('2d');
  const m = 256 / 4;      // pixels per metre (the wall is 2.2 m tall)
  const r = rnd(glow.length * 17 + 3);
  x.fillStyle = '#a49c8e'; x.fillRect(0, 0, W, 140);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, 140);
  x.fillStyle = '#7d766a'; x.fillRect(0, 128, W, 12);      // skirting
  // the light inside a cabin at night: white tube lights in most, warm bulbs in some, a few with the
  // curtains drawn and the light off (people asleep); each lit window brightest near the top, under the tube
  const lights = ['#eaf4ff', '#f4f8ff', glow, glow, '#ffc27a', '#dff0ff'];
  const curtains = ['#c9a77a', '#8c3b4a', '#4a6aa0', '#b8865a', '#6d8f5a', '#c9a77a'];
  for (let bay = 0; bay < 4; bay++) {
    const o = bay * 4 * m;
    // a door
    x.fillStyle = r() < 0.5 ? '#6a4024' : '#5a3a28'; x.fillRect(o + 0.4 * m, 12, 0.85 * m, 128);
    x.fillStyle = '#4e2f1a'; x.fillRect(o + 0.4 * m + 4, 18, 0.85 * m - 8, 2); x.fillRect(o + 0.4 * m + 4, 70, 0.85 * m - 8, 2);
    x.fillStyle = '#d8b25a'; x.fillRect(o + 0.4 * m + 0.85 * m - 10, 76, 4, 4);
    // two windows with curtains
    for (const wx of [1.7, 2.85]) {
      const px = o + wx * m, ww = 0.9 * m;
      const dark = r() < 0.18, col = lights[Math.floor(r() * lights.length)], cur = curtains[Math.floor(r() * curtains.length)];
      const open = 8 + r() * 14;
      x.fillStyle = '#cfc8b8'; x.fillRect(px - 3, 30, ww + 6, 56);
      x.fillStyle = '#2d4a44'; x.fillRect(px, 33, ww, 50);
      x.fillStyle = cur; x.fillRect(px, 33, open, 50); x.fillRect(px + ww - open, 33, open, 50);
      if (dark) {
        x.fillStyle = cur; x.fillRect(px, 33, ww, 50);                     // curtains drawn
        ex.globalAlpha = 0.12; ex.fillStyle = col; ex.fillRect(px, 33, ww, 50); ex.globalAlpha = 1;
        continue;
      }
      const g = ex.createLinearGradient(0, 33, 0, 83);
      g.addColorStop(0, col); g.addColorStop(0.5, col); g.addColorStop(1, 'rgba(0,0,0,1)');
      ex.fillStyle = g; ex.fillRect(px + open, 33, ww - 2 * open, 50);
      // the curtains glow a little with the light behind them
      ex.globalAlpha = 0.35; ex.fillStyle = cur; ex.fillRect(px, 33, open, 50); ex.fillRect(px + ww - open, 33, open, 50); ex.globalAlpha = 1;
      // the tube light itself, seen through the glass
      ex.fillStyle = '#ffffff'; ex.fillRect(px + open + 2, 36, ww - 2 * open - 4, 3);
    }
    // a wall lamp by the door, now and then a coloured one
    const lc = r() < 0.3 ? ['#7dff9a', '#ff7ad0', '#7ad8ff'][Math.floor(r() * 3)] : '#fff4d0';
    x.fillStyle = '#fff8e0'; x.fillRect(o + 1.45 * m, 22, 6, 6);
    ex.fillStyle = lc; ex.fillRect(o + 1.45 * m - 2, 20, 10, 10);
  }
  const res = { map: tex(c, true), emissive: tex(e, true) };
  cabinCache.set(glow, res);
  return res;
}

// a row of ceiling lamps along the walkway, one every 2.5 m
let lampTexC;
function lampTex() {
  if (lampTexC) return lampTexC;
  const c = canvas(32, 64), x = c.getContext('2d');
  const e = canvas(32, 64), ex = e.getContext('2d');
  x.fillStyle = '#8d887e'; x.fillRect(0, 0, 32, 64);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, 32, 64);
  x.fillStyle = '#fffbe8'; x.fillRect(11, 26, 10, 12);
  // the lamp lights up the ceiling round it, so the walkways read as lit at night
  const g = ex.createRadialGradient(16, 32, 2, 16, 32, 30);
  g.addColorStop(0, 'rgba(255,246,225,0.6)'); g.addColorStop(0.5, 'rgba(255,246,225,0.18)'); g.addColorStop(1, 'rgba(255,246,225,0.04)');
  ex.fillStyle = g; ex.fillRect(0, 0, 32, 64);
  ex.fillStyle = '#fff3cf'; ex.fillRect(10, 25, 12, 14);
  const t = tex(c, true), te = tex(e, true);
  t.wrapT = te.wrapT = THREE.RepeatWrapping;
  lampTexC = { map: t, emissive: te };
  return lampTexC;
}

// lettering on a see-through sheet, hM metres tall; bg: a board behind the letters
function textSheet(txt, col, hM, { edge, bg, pad = 0.3 } = {}) {
  const probe = canvas(8, 8).getContext('2d');
  const font = 'bold 100px "Hind Siliguri", Arial, sans-serif';
  probe.font = font;
  const padPx = pad * 100 / hM;
  const W = Math.ceil(probe.measureText(txt).width + padPx * 2), H = 136;
  const c = canvas(W, H), x = c.getContext('2d');
  if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
  x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (edge) { x.lineWidth = 12; x.lineJoin = 'round'; x.strokeStyle = edge; x.strokeText(txt, W / 2, H / 2 + 4); }
  x.fillStyle = col; x.fillText(txt, W / 2, H / 2 + 4);
  const m = new THREE.MeshStandardMaterial({ map: tex(c), transparent: !bg, alphaTest: bg ? 0 : 0.35, roughness: 0.6 });
  const geo = new THREE.PlaneGeometry(W / 100 * hM, H / 100 * hM);
  return new THREE.Mesh(geo, m);
}
// put a sheet flat on the side of the ship (sx = +1 starboard, -1 port), facing out, at world z
function onSide(mesh, sx, xOut, y, z) {
  mesh.position.set(sx * xOut, y, z);
  mesh.rotation.y = sx * Math.PI / 2;
  return mesh;
}

// a white board along the front of a deck edge, with the route or name in one colour
function frontBoard(spec, text, col, arcLen, H) {
  const PW = 2048, PH = 96;
  const c = canvas(PW, PH), x = c.getContext('2d');
  x.fillStyle = spec.hull; x.fillRect(0, 0, PW, PH);
  if (spec.bandLine) { x.fillStyle = spec.bandLine; x.fillRect(0, PH - 8, PW, 8); }
  if (text) {
    const ratio = (PW / arcLen) / (PH / H);
    x.save(); x.scale(ratio, 1);
    x.font = 'bold 74px "Hind Siliguri", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = col;
    for (const f of [0.27, 0.73]) x.fillText(text, PW * f / ratio, PH / 2 + 3, PW * 0.42 / ratio);
    x.restore();
  }
  const t = tex(c), t2 = tex(c);
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t2, emissive: '#666666', emissiveIntensity: 0, roughness: 0.55 });
}

function buildDecks3D(spec, body, ctx) {
  const { hl, B, emissiveMats, leds, ledM, ledSeg, rand } = ctx;
  const n = spec.decks, Hf = DECK_H - BAND;
  const tier = spec.tier ?? 0.02;
  const white = mat(spec.hull, { roughness: 0.5 });
  const trimM = spec.trim ? mat(spec.trim, { roughness: 0.45 }) : white;
  const underM = mat('#9e998f', { roughness: 0.9 }), topM = mat('#bdb8ae', { roughness: 0.95 }), floorM = mat('#6b6b66', { roughness: 1 });
  const railM = railMaterial();
  const buoyM = mat('#ff5a14', { roughness: 0.6 }), buoyW = mat('#f4f4f0', { roughness: 0.6 });
  const buoyGeo = new THREE.TorusGeometry(0.27, 0.07, 6, 14), buoyBand = new THREE.TorusGeometry(0.272, 0.074, 6, 2, 0.35);
  const cab = cabinTex(spec.glow || '#ffd890');
  const cabM = new THREE.MeshStandardMaterial({ map: cab.map, emissiveMap: cab.emissive, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.8 });
  const lt = lampTex();
  const lampM = new THREE.MeshStandardMaterial({ map: lt.map, emissiveMap: lt.emissive, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.9 });
  emissiveMats.push(cabM, lampM);
  spec._stripeZ = [];
  for (let z = hl - 10; z > -hl * 0.55; z -= 13.5) spec._stripeZ.push(z);
  const spots = [];      // where passengers stand: at the rails and on the balconies
  let hall = [];         // where deck passengers sit on the main deck
  const walks = [];      // walkways along the cabins
  const fronts = [];
  let top = null;
  for (let i = 0; i < n; i++) {
    const isTop = i === n - 1;
    const fore = -hl * ((spec.fore ?? 0.7) - i * tier);
    const aft = hl - 1.4 - (isTop ? 3 : 0);
    const w = B * (i === 0 ? 0.97 : 1.0) - (isTop ? 0.8 : 0);
    const r = w / 2, zc = fore + r, L = aft - zc;
    const y = MAIN_DECK_Y + i * DECK_H;
    const O = isTop && spec.lattice ? OPEN_STYLES.lattice : OPEN_STYLES[spec.open || spec.style] || OPEN_STYLES.classic;
    // the outer walls, port and starboard, with real openings
    const { g: fg, xs } = facadeGeo(L, Hf, O);
    for (const sx of [-1, 1]) {
      // starboard runs aft to fore from x = 0; port runs fore to aft (so both read the right way outside)
      const a = sx > 0 ? aft : zc, b = sx > 0 ? -1 : 1;
      const capM = spec.diag && !isTop ? new THREE.MeshStandardMaterial({ map: paintTex(spec, L, Hf, i * DECK_H, a, b, true), roughness: 0.5 }) : white;
      const f = new THREE.Mesh(fg, [capM, trimM]);
      f.rotation.y = sx * Math.PI / 2;
      f.position.set(sx * (r - 0.13), y, a);
      body.add(f);
      const zAt = (u) => a + b * u;
      // railing (or, on Adventure-9's lower deck, curtains) just inside the wall
      if (i === 0 && spec.curtains) {
        const cc = canvas(2048, 64), cx = cc.getContext('2d');
        cx.setTransform(2048 / L, 0, 0, 64 / (Hf - 0.2), 0, 0);
        const rc = rnd(i * 7 + (sx > 0 ? 1 : 2));
        for (const xc of xs) {
          const gap = rc() < 0.3 ? 0.35 + rc() * 0.4 : 0, pw = (O.w + 0.3 - gap) / 2, x0 = xc - O.w / 2 - 0.15;
          for (const [px] of [[x0], [x0 + pw + gap]]) {
            cx.fillStyle = spec.curtains; cx.fillRect(px, 0, pw, Hf);
            cx.fillStyle = 'rgba(90,70,70,0.25)';
            for (let k = px + 0.05; k < px + pw; k += 0.15) cx.fillRect(k, 0, 0.05, Hf);
          }
        }
        const ct = tex(cc);
        const cm = new THREE.MeshStandardMaterial({ map: ct, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95, emissiveMap: tex(cc), emissive: '#ffdcae', emissiveIntensity: 0 });
        emissiveMats.push(cm);
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(L, Hf - 0.2), cm);
        body.add(onSide(pl, sx, r - 0.32, y + 0.1 + (Hf - 0.2) / 2, zc + L / 2));
      } else {
        const rail = new THREE.Mesh(scaleU(new THREE.PlaneGeometry(L, 1.05), L), railM);
        body.add(onSide(rail, sx, r - 0.45, y + 0.525, zc + L / 2));
        // lifebuoys hung on the rail
        xs.forEach((xc) => {
          if (rand() > (spec.buoys ?? 0.12)) return;
          const z = zAt(xc + (rand() - 0.5) * 0.6);
          const t = new THREE.Mesh(buoyGeo, buoyM);
          t.position.set(sx * (r - 0.38), y + 0.72, z); t.rotation.y = Math.PI / 2;
          body.add(t);
          for (let k = 0; k < 4; k++) {
            const bb = new THREE.Mesh(buoyBand, buoyW);
            bb.position.copy(t.position); bb.rotation.set(0, Math.PI / 2, 0); bb.rotateZ(k * Math.PI / 2 + 0.6);
            body.add(bb);
          }
        });
      }
      // a white lattice of arches across the top of the top deck's openings (M Khan-7)
      if (isTop && spec.lattice) {
        const lt2 = latticeTex(spec.hull);
        const lm = new THREE.MeshStandardMaterial({ map: lt2, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.5 });
        const lp = new THREE.Mesh(scaleU(new THREE.PlaneGeometry(L, 0.95), L), lm);
        body.add(onSide(lp, sx, r + 0.005, y + Hf - O.t0 - 0.48, zc + L / 2));
      }
      // ceiling lamps along the walkway
      const lp = new THREE.Mesh(scaleV(new THREE.PlaneGeometry(REC - 0.35, L), L / 2.5), lampM);
      lp.rotation.x = Math.PI / 2;
      lp.position.set(sx * (r - REC / 2 - 0.1), y + Hf - 0.01, zc + L / 2);
      body.add(lp);
      // passengers at the rail, here and there
      for (let u = 1.2; u < L - 1; u += 2.1) {
        const z = zAt(u + rand() * 0.8);
        spots.push({ x: sx * (r - 0.7 - rand() * 0.4), y: i === 0 ? Math.max(y, ctx.sheer(-z)) : y, z, rot: sx * Math.PI / 2 + (rand() - 0.5) });
      }
    }
    if (i === 0) {
      // the main deck has no cabins: it is the open hall of the deck passengers, with their mats and cargo
      hall = buildOpenDeck(body, { r: r - 0.3, y, zc, aft, Hf, sheer: ctx.sheer, seed: rand() * 1e9, roomM: cabM, lampM, cabTile: CAB_TILE });
    } else {
      // the cabins behind the walkway: doors and windows
      // they stop short of the stern, leaving an open gallery across the after end of every deck
      const wi = w - 2 * REC, foreI = fore + REC + 1.8;
      const lenI = aft - GALLERY - foreI;
      // the walkway along the cabins on the first cabin deck, for the hawker who works it (deckLife.js)
      if (i === 1) walks.push({ x: r - REC + 0.4, y, z0: foreI + 0.5, z1: aft - 1.0 });
      const inner = roundedBlock(wi, Hf, lenI, y, foreI, [cabM, cabM, underM, floorM]);
      scaleU(inner.children[0].geometry, Math.max(0.1, lenI - wi / 2) / CAB_TILE);
      scaleU(inner.children[1].geometry, Math.PI * wi / 2 / CAB_TILE);
      body.add(inner);
    }
    // the stern gallery: a railing across the after end (the main deck's runs on to the transom rail)
    // and passengers leaning on it, watching the wake
    if (i > 0) {
      const sr = new THREE.Mesh(scaleU(new THREE.PlaneGeometry(w - 0.5, 1.05), w - 0.5), railM);
      sr.position.set(0, y + 0.525, aft - 0.08);
      body.add(sr);
    }
    for (let x = -r + 1.0; x < r - 0.9; x += 1.15) {
      const z = (i === 0 ? hl - 1.0 : aft - 0.55) - rand() * (i === 0 ? 0.5 : GALLERY - 1.0);
      spots.push({ x: x + (rand() - 0.5) * 0.4, y: i === 0 ? Math.max(y, ctx.sheer(-z)) : y, z, rot: (rand() - 0.5) * 1.2 });
    }
    if (i === 0) {
      // the main deck's front is closed: a white wall
      const fr = new THREE.Mesh(new THREE.CylinderGeometry(r, r, Hf, 32, 1, true, Math.PI / 2, Math.PI), white);
      fr.position.set(0, y + Hf / 2, zc);
      body.add(fr);
    } else {
      // an open balcony round the front: a curved railing, passengers looking ahead
      const rr = r - 0.3;
      const ring = new THREE.Mesh(scaleU(new THREE.CylinderGeometry(rr, rr, 1.05, 36, 1, true, Math.PI / 2, Math.PI), Math.PI * rr), railM);
      ring.position.set(0, y + 0.525, zc);
      body.add(ring);
      for (let k = 0; k < 9; k++) {
        const a = (rand() - 0.5) * Math.PI * 0.95, rad = rr - 0.5 - rand() * 1.2;
        spots.push({ x: Math.sin(a) * rad, y, z: zc - Math.cos(a) * rad, rot: Math.PI + a });
      }
    }
    // the deck edge: a thick white band all round, with the route or name on the front
    const extra = isTop ? (spec.roofOver || 0) : 0;
    const wB = w + 0.3, rB = wB / 2, foreB = fore - 0.15 - extra, aftB = aft + 0.15, zcB = foreB + rB, LB = aftB - zcB;
    const yb = y + Hf, line = spec.bandLine ? [spec.bandLine, 0.07] : !spec.style ? [spec.stripe2, 0.16] : null;
    const bandM = [aftB, zcB].map((a, k) => new THREE.MeshStandardMaterial({ map: paintTex(spec, LB, BAND, i * DECK_H + Hf, a, k ? 1 : -1, false, line), roughness: 0.5 }));
    const box = new THREE.Mesh(new THREE.BoxGeometry(wB, BAND, LB), [bandM[0], bandM[1], topM, underM, white, white]);
    box.position.set(0, yb + BAND / 2, zcB + LB / 2);
    body.add(box);
    const ft = (spec.fronts && spec.fronts[i]) || (!spec.style ? (isTop ? [spec.bn, spec.stripe] : i === 0 ? [spec.routeBoard || ROUTE_BN, spec.stripe] : null) : null);
    const boardM = frontBoard(spec, ft ? ft[0] : '', ft ? ft[1] : '#000', Math.PI * rB, BAND);
    emissiveMats.push(boardM);
    const fcyl = new THREE.Mesh(new THREE.CylinderGeometry(rB, rB, BAND, 40, 1, false, Math.PI / 2, Math.PI), [boardM, topM, underM]);
    fcyl.position.set(0, yb + BAND / 2, zcB);
    body.add(fcyl);
    // names and the route painted on the sides of the deck edge, toward the bow on both sides
    const wt = spec.walls && spec.walls[i] || (!spec.style && isTop ? spec.name : null);
    if (wt) for (const sx of [-1, 1]) for (const f of [0.3, 0.7]) {
      const s = textSheet(wt, spec.wallCol || spec.stripe, BAND * 0.86, { pad: 0.1 });
      body.add(onSide(s, sx, rB + 0.012, yb + BAND / 2, aftB - f * LB));
    }
    // the ceiling under the balcony's roof: rings of lights
    const ctl = ceilingLights(spec.ceil);
    const ceilM = new THREE.MeshStandardMaterial({ map: ctl.map, emissiveMap: ctl.emissive, emissive: '#ffffff', emissiveIntensity: 0.2, roughness: 0.8 });
    emissiveMats.push(ceilM);
    const cg = new THREE.CircleGeometry(rB - 0.05, 40, Math.PI, Math.PI);
    cg.rotateX(Math.PI / 2);
    const ceil = new THREE.Mesh(cg, ceilM);
    ceil.position.set(0, yb - 0.01, zcB);
    body.add(ceil);
    // LED strips along the deck edge and along the foot of the wall
    leds.push(ledStrip(rB + 0.04, zcB, aftB, yb + 0.03, ledM, ledSeg));
    if (i > 0) leds.push(ledStrip(r + 0.03, zc, aft, y + 0.06, ledM, ledSeg));
    fronts.push({ fore, w, y, zc, r, zcB, rB });
    if (isTop) top = { topFore: fore, topAft: aft, topY: y + DECK_H, topW: w };
  }
  // tall coloured pillars in front of the open balconies (purple and teal on Adventure-9)
  if (spec.pillars && n > 1) {
    const f = fronts[1], R = f.r - 0.12, y0 = f.y, h = top.topY - y0;
    [-62, -24, 24, 62].forEach((deg, k) => {
      const a = THREE.MathUtils.degToRad(deg);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, h, 12), mat(spec.pillars[k % spec.pillars.length], { roughness: 0.35, metalness: 0.2 }));
      p.position.set(Math.sin(a) * R, y0 + h / 2, f.zc - Math.cos(a) * R);
      body.add(p);
    });
  }
  // LED signs hung under a balcony roof (Adventure-9): the name on black, and a red scrolling sign
  const scroll = [];
  if (spec.signs && n > 1) {
    const f = fronts[1], R = f.r + 0.02, yS = f.y + Hf - 0.45;
    const nameS = textSheet(spec.bn, '#f4f4f4', 0.5, { bg: '#0d0e10', pad: 0.25 });
    nameS.material.emissiveMap = nameS.material.map; nameS.material.emissive = new THREE.Color('#ffffff'); nameS.material.emissiveIntensity = 0.2;
    emissiveMats.push(nameS.material);
    const c = canvas(1024, 64), x = c.getContext('2d');
    x.fillStyle = '#120404'; x.fillRect(0, 0, 1024, 64);
    x.font = 'bold 46px "Hind Siliguri", Arial, sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#ff2a1a';
    x.fillText(spec.sign || 'দেশের সর্ববৃহৎ বিলাসবহুল লঞ্চ', 10, 34);
    const st = tex(c, true); st.repeat.x = 0.4;
    scroll.push(st);
    const sm = new THREE.MeshStandardMaterial({ map: st, emissiveMap: st, emissive: '#ffffff', emissiveIntensity: 0.6, roughness: 0.5 });
    for (const sx of [-1, 1]) {
      for (const [deg, mesh] of [[46, nameS.clone()], [72, new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.45), sm)]]) {
        const a = THREE.MathUtils.degToRad(deg) * sx;
        mesh.position.set(Math.sin(a) * R, yS, f.zc - Math.cos(a) * R);
        mesh.rotation.y = Math.PI - a;
        mesh.userData.keep = true;
        body.add(mesh);
      }
    }
  }
  return { ...top, fronts, spots, hall, scroll, walks };
}

export function buildLaunch(spec, opts = {}) {
  const group = new THREE.Group();
  const body = new THREE.Group();   // rolls and pitches; the group itself yaws
  group.add(body);
  const hl = spec.len / 2, B = spec.beam;
  const emissiveMats = [];
  const seed = spec.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);
  const ledPal = LED_PALETTES[Math.abs(seed) % LED_PALETTES.length];
  const ledM = ledMaterial(ledPal, Math.abs(seed >> 3) % 4);
  ledM.visible = false;
  const ledSeg = ledPal.length * 0.5;
  const leds = [];

  // hull: dark bottom, coloured band at the waterline, white topsides, sheer stripe, deck
  const hull = buildHull(spec);
  body.add(hull);
  const sheer = hull.userData.sheer;
  // rubbing strake: tyres hung along the side as fenders
  const tyreGeo = new THREE.TorusGeometry(0.42, 0.16, 6, 10);
  for (let z = hl * 0.25; z < hl - 6; z += 5.5) {
    for (const sx of [-1, 1]) {
      const t = new THREE.Mesh(tyreGeo, mat('#1c1c1c', { roughness: 0.95 }));
      t.position.set(sx * (B / 2 + 0.12), 1.1, z);
      t.rotation.y = Math.PI / 2;
      body.add(t);
    }
  }
  // the name painted big on both sides of the bow
  body.add(bowName(spec, sheer, hl, B / 2));

  // passenger decks: rounded fronts stepping back in tiers
  const kinds = [];
  for (let i = 0; i < spec.decks; i++) kinds.push(i === 0 ? 'main' : i === spec.decks - 1 ? 'top' : 'arch');
  const decks = [];
  const frontRoute = deckFront(spec, 'route', spec.routeBoard || ROUTE_BN);
  const frontName = deckFront(spec, 'name', spec.name);
  const frontRouteM = emissiveMat(frontRoute), frontNameM = emissiveMat(frontName);
  emissiveMats.push(frontRouteM, frontNameM);
  let topFore = 0, topAft = 0, topY = 0, topW = 0;
  const fronts = [];
  const detail = !!opts.detail;
  let d3 = null;
  if (detail) {
    // the player's and the rival's launch: real 3D decks
    d3 = buildDecks3D(spec, body, { hl, B, emissiveMats, leds, ledM, ledSeg, rand: rnd(seed + 5), sheer });
    ({ topFore, topAft, topY, topW } = d3);
  }
  const tier = spec.tier ?? 0.045;     // how far each deck's front steps back from the one below
  for (let i = 0; !detail && i < spec.decks; i++) {
    const fore = -hl * ((spec.fore ?? 0.78) - i * tier);              // z of the rounded front (bow is -z)
    const aft = hl - 1.4 - (i === spec.decks - 1 ? 3 : 0);
    const len = aft - fore;
    const w = B * (i === 0 ? 0.97 : 1.0) - (i === spec.decks - 1 ? 0.8 : 0);
    const y = MAIN_DECK_Y + i * DECK_H;
    // photo-matched launches are drawn in true metres over the straight part of the wall
    const sideLen = spec.style ? Math.max(0.1, len - w / 2) : len;
    const side = sideTexture(spec, kinds[i], sideLen, 0, seed + i * 13, i);
    const sideM = emissiveMat(side);
    emissiveMats.push(sideM);
    let frontM = i === 0 ? sideM : i === spec.decks - 1 ? frontNameM : frontRouteM;
    if (spec.fronts && i > 0) {
      // spec.fronts is per deck edge; a painted deck front shows the board at its foot (the edge below)
      const [txt, col] = spec.fronts[i - 1] || ['', '#000'];
      frontM = emissiveMat(deckFrontStyled(spec, txt, col));
      emissiveMats.push(frontM);
    }
    const roofM = mat('#d8d4ca', { roughness: 0.9 }), floorM = mat('#4a4a4a', { roughness: 1 });
    const blk = roundedBlock(w, DECK_H - 0.2, len, y, fore, [sideM, frontM, roofM, floorM]);
    // the main deck's front is closed: a plain white wall
    if (i === 0) blk.children[1].material = [mat(spec.hull, { roughness: 0.6 }), roofM, floorM];
    body.add(blk);
    // deck slab with a coloured edge, rounded like the deck
    const slabM = mat(spec.slab || spec.stripe2, { roughness: 0.6 });
    const slab = roundedBlock(w + 0.6, 0.22, len + 0.5, y + DECK_H - 0.22, fore - 0.3, [slabM, slabM, mat('#cfcac0'), mat('#cfcac0')]);
    body.add(slab);
    fronts.push({ fore, w, y });
    // the ceiling under the rounded front of this deck's roof: rings of lights
    const ct = ceilingLights(spec.ceil);
    const ceilM = new THREE.MeshStandardMaterial({ map: ct.map, emissiveMap: ct.emissive, emissive: '#ffffff', emissiveIntensity: 0.2, roughness: 0.8 });
    emissiveMats.push(ceilM);
    const cg = new THREE.CircleGeometry((w + 0.6) / 2 - 0.05, 40, Math.PI, Math.PI);
    cg.rotateX(Math.PI / 2);
    const ceil = new THREE.Mesh(cg, ceilM);
    ceil.position.set(0, y + DECK_H - 0.23, fore - 0.3 + (w + 0.6) / 2);
    body.add(ceil);
    // LED strips along the slab edge, and along the deck floor below the openings
    const rs = (w + 0.6) / 2;
    leds.push(ledStrip(rs + 0.05, fore - 0.3 + rs, fore - 0.3 + len + 0.5, y + DECK_H - 0.11, ledM, ledSeg));
    if (i > 0) leds.push(ledStrip(w / 2 + 0.06, fore + w / 2, aft, y + 0.12, ledM, ledSeg));
    decks.push({ side, kind: kinds[i], len: sideLen, seed: seed + i * 13, di: i });
    if (i === spec.decks - 1) { topFore = fore; topAft = aft; topY = y + DECK_H; topW = w; }
  }
  // tall coloured pillars in front of the open balconies (purple and teal on Adventure-9)
  if (!detail && spec.pillars && spec.decks > 1) {
    const f = fronts[1], R = f.w / 2 - 0.2, zc = f.fore + f.w / 2, y0 = f.y, h = topY - y0;
    [-64, -26, 26, 64].forEach((deg, k) => {
      const a = THREE.MathUtils.degToRad(deg);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, h, 10), mat(spec.pillars[k % spec.pillars.length], { roughness: 0.45 }));
      p.position.set(Math.sin(a) * R, y0 + h / 2, zc - Math.cos(a) * R);
      body.add(p);
    });
  }

  // roof: railings round the edge, a canopy over the back half
  const railM = mat('#f2f0ea', { roughness: 0.6 }), redRail = mat('#c8322a', { roughness: 0.6 });
  const roofLen = topAft - topFore;
  if (detail) {
    // stainless railing round the roof edge
    const rm = railMaterial(), rr = topW / 2 - 0.1, zc = topFore + topW / 2, L = topAft - zc;
    for (const sx of [-1, 1]) body.add(onSide(new THREE.Mesh(scaleU(new THREE.PlaneGeometry(L, 1.05), L), rm), sx, rr, topY + 0.525, zc + L / 2));
    const ring = new THREE.Mesh(scaleU(new THREE.CylinderGeometry(rr, rr, 1.05, 36, 1, true, Math.PI / 2, Math.PI), Math.PI * rr), rm);
    ring.position.set(0, topY + 0.525, zc);
    body.add(ring);
    const back = new THREE.Mesh(scaleU(new THREE.PlaneGeometry(topW - 0.2, 1.05), topW), rm);
    back.position.set(0, topY + 0.525, topAft - 0.05);
    body.add(back);
  }
  for (const sx of detail ? [] : [-1, 1]) {
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, roofLen - topW / 2), redRail);
    rl.position.set(sx * (topW / 2 - 0.1), topY + 1.05, topFore + topW / 2 + (roofLen - topW / 2) / 2);
    body.add(rl);
    for (let z = topFore + topW / 2; z < topAft; z += 1.6) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), railM);
      post.position.set(sx * (topW / 2 - 0.1), topY + 0.52, z);
      body.add(post);
    }
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(topW - 1, 0.2, roofLen * 0.42), mat(spec.roof, { roughness: 0.7 }));
  canopy.position.set(0, topY + 2.6, topAft - roofLen * 0.24);
  body.add(canopy);
  for (const sx of [-1, 1]) for (const k of [0.05, 0.5, 0.95]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.6, 0.15), railM);
    p.position.set(sx * (topW / 2 - 0.8), topY + 1.3, topAft - roofLen * 0.45 + k * roofLen * 0.42);
    body.add(p);
  }

  // rounded wheelhouse at the front of the roof, with a band of dark windows
  // (on the detailed launches: a long top cabin, the wheelhouse at its front, as in the photos)
  const whW = detail ? topW * 0.64 : B * 0.5, whL = detail ? Math.min(15, roofLen * 0.3) : 6;
  const whFore = topFore + topW / 2 - whW / 2 + (detail ? 1.4 : 0.5);
  const glassM = mat('#1d2a33', { roughness: 0.15, metalness: 0.4 });
  const whM = mat('#f6f4ee', { roughness: 0.5 });
  body.add(roundedBlock(whW, 2.4, whL, topY, whFore, [whM, whM, mat(spec.roof, { roughness: 0.7 }), mat('#444')]));
  const glass = roundedBlock(whW + 0.08, 0.9, detail ? whL - 0.6 : whL * 0.75, topY + 1.15, whFore - 0.04, [glassM, glassM, glassM, glassM]);
  body.add(glass);
  if (detail && spec.company) {
    // the owners' board along the top of the cabin (Adventure-9: "মেসার্স নিজাম শিপিং লাইন্স")
    for (const sx of [-1, 1]) {
      const cb = textSheet(spec.company, spec.wallCol || '#d8232a', 0.42, { bg: '#f7f7f4', pad: 0.4 });
      body.add(onSide(cb, sx, whW / 2 + 0.05, topY + 2.05, whFore + whL * 0.6));
    }
  }
  // LED name board on the wheelhouse roof, facing both sides and ahead
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.4, 9), [ledBoard(spec), ledBoard(spec), mat('#222'), mat('#222'), mat('#222'), mat('#222')]);
  board.position.set(0, topY + 3.3, whFore + whL / 2 + 1);
  emissiveMats.push(board.material[0], board.material[1]);
  body.add(board);
  // searchlight
  const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 0.6, 10), new THREE.MeshStandardMaterial({ color: '#ddd', emissive: '#fff3c0', emissiveIntensity: 0 }));
  sl.rotation.x = Math.PI / 2;
  sl.position.set(0, topY + 2.75, whFore + 0.8);
  sl.userData.keep = true;
  body.add(sl);
  emissiveMats.push(sl.material);
  const spot = new THREE.SpotLight('#fff3c8', 0, 520, 0.22, 0.5, 1.2);
  spot.position.set(0, topY + 2.75, whFore + 0.8);
  spot.target.position.set(0, 0, whFore - 260);
  if (opts.searchlight) body.add(spot, spot.target);
  // the beam itself, seen in the haze, and a glare round the lamp
  const beam = opts.searchlight ? searchBeam(170) : null;
  const aimBeam = () => beam.quaternion.setFromUnitVectors(FWD, AIM.copy(spot.target.position).sub(spot.position).normalize());
  if (beam) { beam.position.copy(spot.position); aimBeam(); body.add(beam); }
  const glare = lamp('#fff1d0', 4.5);
  glare.position.set(0, topY + 2.75, whFore + 0.35);
  body.add(glare);

  // mast with a radar bar and the Bangladesh flag
  const mastZ = whFore + whL - 1;
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5, 6), railM);
  mast.position.set(0, topY + 2.4 + 2.5, mastZ);
  body.add(mast);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.15, 0.3), mat('#e8e8e8'));
  radar.position.set(0, topY + 6.2, mastZ);
  body.add(radar);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.08), flagMaterial());
  flag.position.set(0, topY + 6.8, mastZ + 0.95);
  flag.rotation.y = Math.PI / 2;
  body.add(flag);
  const nav = navLights(body, { whW, whL, whFore, topY, mastZ, mastTop: topY + 7.4, hl, deckY: MAIN_DECK_Y + DECK_H });
  // small exhaust stacks at the stern
  const stacks = [];
  for (const sx of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 2, 8), mat(spec.funnel, { roughness: 0.6 }));
    f.position.set(sx * (topW / 2 - 1.2), topY + 1, topAft - 1.5);
    body.add(f);
    const top = new THREE.Object3D();
    top.position.set(sx * (topW / 2 - 1.2), topY + 2.1, topAft - 1.5);
    body.add(top);
    stacks.push(top);
  }
  // the stern: a railing along the top of the transom, rudders, the name on the transom, the stern flag
  const hw0 = planHalfWidth(-hl, hl, B / 2), yStern = sheer(-hl);
  if (detail) {
    const sr = new THREE.Mesh(scaleU(new THREE.PlaneGeometry(2 * hw0 - 0.3, 1.05), 2 * hw0 - 0.3), railMaterial());
    sr.position.set(0, yStern + 0.525, hl - 0.12);
    body.add(sr);
  } else {
    const rl = new THREE.Mesh(new THREE.BoxGeometry(2 * hw0 - 0.3, 0.08, 0.08), redRail);
    rl.position.set(0, yStern + 1.05, hl - 0.12);
    body.add(rl);
    for (let x = -hw0 + 0.2; x <= hw0 - 0.2; x += 1.6) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.05, 0.06), railM);
      post.position.set(x, yStern + 0.52, hl - 0.12);
      body.add(post);
    }
  }
  addStern(body, spec, { hl, sheer, hw0, topY, topAft, detail });
  // life rafts in racks along both roof edges, between the top cabin and the canopy
  const raftZ0 = whFore + whL + 1.2, raftZ1 = topAft - roofLen * 0.45 - 0.4;
  addLifeRafts(body, spec, { topY, x: topW / 2 - 0.85, z0: raftZ0, z1: raftZ1, detail });
  // black water tanks on the top cabin roof, behind the name board
  const tx = whW / 2 - (detail ? 0.95 : 0.8), tz = whFore + whL - (detail ? 1.4 : 1.1);
  const tankSpots = [[-tx, tz], [tx, tz]];
  if (detail) tankSpots.push([seed % 2 ? tx : -tx, tz - 1.5]);
  addWaterTanks(body, { y: topY + 2.4, spots: tankSpots, detail });

  // LED strips round the roof edge and the wheelhouse
  leds.push(ledStrip(topW / 2 - 0.1, topFore + topW / 2, topAft, topY + 1.12, ledM, ledSeg));
  leds.push(ledStrip(whW / 2 + 0.1, whFore + whW / 2, whFore + whL, topY + 2.45, ledM, ledSeg));

  // bollards, anchor and windlass on the short open foredeck
  const bm = mat('#222');
  for (const [bx, bz] of [[-B * 0.28, -hl * 0.82], [B * 0.28, -hl * 0.82], [0, -hl * 0.9]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.6, 8), bm);
    b.position.set(bx, MAIN_DECK_Y + 0.3, bz);
    body.add(b);
  }
  // the tall flagpole at the bow, flying the company flag (white, with a red anchor)
  {
    const fv = hl * 0.84, fy = sheer(fv);
    // a dull grey steel pole (white paint would flare in the searchlight beam at night)
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 11, 6), mat('#6f747a', { roughness: 0.95 }));
    pole.position.set(0, fy + 5.5, -fv);
    body.add(pole);
    const cf = canvas(96, 64), cx = cf.getContext('2d');
    cx.fillStyle = '#f4f2ec'; cx.fillRect(0, 0, 96, 64);
    cx.strokeStyle = '#d0242c'; cx.lineWidth = 5; cx.lineCap = 'round';
    cx.beginPath(); cx.moveTo(48, 12); cx.lineTo(48, 52); cx.moveTo(36, 22); cx.lineTo(60, 22); cx.stroke();
    cx.beginPath(); cx.arc(48, 40, 13, 0.15 * Math.PI, 0.85 * Math.PI); cx.stroke();
    cx.beginPath(); cx.arc(48, 9, 4, 0, 7); cx.stroke();
    const cflag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshStandardMaterial({ map: tex(cf), side: THREE.DoubleSide }));
    cflag.position.set(0, fy + 10.1, -fv + 1.35);
    cflag.rotation.y = Math.PI / 2;
    body.add(cflag);
  }
  // bow railing
  const bowRail = new THREE.Mesh(new THREE.TorusGeometry(B * 0.42, 0.05, 4, 20, Math.PI), railM);
  bowRail.rotation.x = Math.PI / 2;
  bowRail.position.set(0, MAIN_DECK_Y + 1, -hl * 0.78);
  body.add(bowRail);

  // deck passengers on the roof (always some, many when crowded) and on the bow when overloaded
  const maxExtra = 170;
  const r = rnd(seed + 1);
  const roofZ0 = whFore + whL + 1, roofZ1 = topAft - 2;
  const extra = buildCrowd(maxExtra, (i) => {
    if (i % 4 === 3) {
      // on the open foredeck: standing on the deck as it rises to the bow, inside the narrowing bulwarks
      const v = hl * ((spec.fore ?? 0.78) + 0.03 + r() * (0.9 - (spec.fore ?? 0.78) - 0.03));
      const half = Math.max(0.3, planHalfWidth(v, hl, B / 2) - 0.9);
      return { x: (r() * 2 - 1) * half, y: sheer(v), z: -v };
    }
    if (i % 12 === 1) {
      // at the stern rail on the main deck, watching the wake
      const z = hl - 0.5 - r() * 0.8;
      return { x: (r() * 2 - 1) * (hw0 - 0.9), y: sheer(-z), z, rot: (r() - 0.5) * 1.2 };
    }
    // on the roof, clear of the life-raft racks along the edges
    return { x: (r() - 0.5) * (topW - 3.2), y: topY + 0.05, z: roofZ0 + r() * (roofZ1 - roofZ0) };
  }, r, { shadows: !!opts.shadows });
  extra.userData.count(0);
  extra.userData.keep = true;
  body.add(extra);
  // passengers standing along the walkways and on the balconies (detailed decks)
  let walk = null;
  if (detail && d3.spots.length) {
    const sp = d3.spots;
    for (let i = sp.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [sp[i], sp[j]] = [sp[j], sp[i]]; }
    walk = buildCrowd(sp.length, (i) => sp[i], r, { shadows: false });
    walk.userData.keep = true;
    body.add(walk);
  }
  // deck passengers sitting on their mats in the open main-deck hall
  let hallCrowd = null;
  if (detail && d3.hall.length) {
    hallCrowd = buildCrowd(d3.hall.length, (i) => d3.hall[i], r, { shadows: false });
    hallCrowd.userData.keep = true;
    body.add(hallCrowd);
  }

  body.traverse((o) => { if (o.isMesh) { o.castShadow = !!opts.shadows; o.receiveShadow = !!opts.shadows; } });
  mergeStatic(body);
  // the LED strips stay separate (not merged), so they can be switched on and off as one
  for (const l of leds) body.add(l);
  // hawkers and passengers walking about the decks (only your own launch: the one the camera is on)
  const life = opts.life && d3 ? new DeckLife(body, { aisle: d3.hall.aisle, walks: d3.walks }, { low: opts.low }) : null;

  let lastCrowd = -1, sweepT = (seed & 255) / 10;
  group.userData = {
    spec, body, length: spec.len, beam: B, emissiveMats, topY, spot, searchMat: sl.material, stacks,
    // the searchlight's visible beam: i = how bright (0..1), mist = how hazy the air is
    setBeam(i, mist) {
      if (!beam) return;
      beam.visible = i > 0.01;
      beam.material.uniforms.uI.value = i * (0.2 + 0.3 * mist);
      glare.material.opacity = i * 0.9;
    },
    // where the lit decks are, for the reflections of the lights in the water (local box, colours)
    lightBox: { zf: -hl * (spec.fore ?? 0.78), za: hl - 1.4, hb: B / 2, decks: spec.decks, top: topY + 2.5,
      cols: [new THREE.Color(ledPal[0]), new THREE.Color(ledPal[1 % ledPal.length]), new THREE.Color(spec.glow || '#ffd890')] },
    night: 0,
    // chase the LED colours along the strips
    life,
    tick(dt) {
      ledM.uniforms.uTime.value += dt;
      life?.update(dt);
      // the captain sweeps the searchlight slowly from side to side, looking for the channel markers
      if (beam) {
        sweepT += dt;
        const yaw = Math.sin(sweepT * 0.21) * 0.16 + Math.sin(sweepT * 0.53) * 0.05;
        spot.target.position.set(Math.sin(yaw) * 260, 0, whFore + 0.8 - Math.cos(yaw) * 260);
        aimBeam();
      }
      if (d3) for (const t of d3.scroll) t.offset.x += dt * 0.12;     // the scrolling LED sign
    },
    bridgeZ: -(whFore + whL / 2),      // how far ahead of the centre the wheelhouse is (for the wheelhouse camera)
    eyeZ: -(whFore + 0.9),             // the helmsman's eye, just behind the front windows
    // lf = passengers / licensed capacity
    setLoad(lf) {
      group.userData.lf = lf;
      body.position.y = 0.2 - 0.6 * lf;
      extra.userData.count(Math.max(0, Math.min(maxExtra, Math.round(6 + lf * 26 + Math.max(0, lf - 1.05) * 170))));
      const crowd = Math.min(1, lf * 0.8);
      if (hallCrowd) hallCrowd.userData.count(Math.round(d3.hall.length * Math.min(1, 0.1 + lf * 0.75)));
      if (walk) walk.userData.count(Math.round(d3.spots.length * Math.min(1, 0.15 + lf * 0.55)));
      if (!detail && Math.abs(crowd - lastCrowd) > 0.08) {
        lastCrowd = crowd;
        for (const d of decks) {
          const n = sideTexture(spec, d.kind, d.len, crowd, d.seed, d.di);
          const cx2 = d.side.canvas.getContext('2d');
          cx2.setTransform(1, 0, 0, 1, 0, 0);    // the canvas was drawn scaled; copy pixel for pixel
          cx2.drawImage(n.canvas, 0, 0);
          d.side.map.needsUpdate = true;
          n.map.dispose(); n.emissive.dispose();
        }
      }
    },
    setNight(n) {
      for (const m of emissiveMats) m.emissiveIntensity = n * 1.6;
      emissiveMats.forEach((m) => { if (m.map && m.emissiveMap === m.map) m.emissiveIntensity = 0.25 + n * 1.4; });
      spot.intensity = opts.searchlight ? n * 9000 : 0;
      ledM.visible = n > 0.08;
      ledM.uniforms.uOn.value = Math.min(1, n * 1.4) * 1.25;
      nav.set(n);
      group.userData.night = n;
    }
  };
  group.userData.setLoad(opts.load ?? 0.5);
  return group;
}
