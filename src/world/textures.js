import * as THREE from 'three';
import { rng } from '../core/rng.js';

// Textures drawn in code on canvases, so the game needs no image files.

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function finish(c, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const cache = {};
const once = (k, f) => cache[k] || (cache[k] = f());

// The lap of the water against the bank: a ragged band of dirty foam, densest at the waterline (top
// of the image) and breaking up toward the river; clear above and below so it can slide in and out.
export const shoreFoamTex = () => once('shoreFoam', () => {
  const W = 256, H = 64, c = cv(W, H), x = c.getContext('2d'), r = rng(321);
  x.clearRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    const v = Math.pow(r(), 1.7);                 // 0 at the waterline, 1 out in the river
    const px = r() * W, py = 10 + v * 40;
    const rad = 1 + r() * 3.5 * (1 - v * 0.6);
    const a = (0.25 + r() * 0.4) * (1 - v * 0.85);
    x.fillStyle = `rgba(236,230,214,${a})`;
    x.beginPath(); x.ellipse(px, py, rad * (1.5 + r() * 2), rad, 0, 0, 7); x.fill();
    if (px < 8) { x.beginPath(); x.ellipse(px + W, py, rad * 2, rad, 0, 0, 7); x.fill(); }
  }
  const t = finish(c, { repeat: false, aniso: 4 });
  t.wrapS = THREE.RepeatWrapping;
  return t;
});

// Ground: soft noise in grey, tinted by vertex colours (grass, mud, sand).
export const groundTex = () => once('ground', () => {
  const S = 256, c = cv(S, S), x = c.getContext('2d'), r = rng(5);
  x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const px = r() * S, py = r() * S, s = 1 + r() * 3;
    const v = 150 + Math.floor(r() * 105);
    x.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`;
    x.fillRect(px, py, s, s * (0.5 + r()));
  }
  // grass blades
  for (let i = 0; i < 1400; i++) {
    const px = r() * S, py = r() * S;
    const v = r() < 0.5 ? 255 : 140;
    x.strokeStyle = `rgba(${v},${v},${v},0.35)`;
    x.lineWidth = 1;
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 3, py - 2 - r() * 4); x.stroke();
  }
  return finish(c);
});

// Building fronts: 4 window bays by 4 floors. Tinted per building by vertex colour.
// Old Dhaka style: window grills, balconies, a few AC boxes and drying clothes.
export const facadeTex = () => once('facade', () => {
  const S = 512, c = cv(S, S), x = c.getContext('2d'), r = rng(17);
  const e = cv(S, S), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
  x.fillStyle = '#eeeeee'; x.fillRect(0, 0, S, S);
  // grime streaks
  for (let i = 0; i < 90; i++) {
    x.fillStyle = `rgba(60,55,45,${0.04 + r() * 0.08})`;
    const px = r() * S;
    x.fillRect(px, r() * S, 2 + r() * 10, 20 + r() * 120);
  }
  const bw = S / 4, fh = S / 4;
  for (let fl = 0; fl < 4; fl++) {
    // floor band
    x.fillStyle = 'rgba(0,0,0,0.12)';
    x.fillRect(0, fl * fh + fh - 10, S, 6);
    for (let b = 0; b < 4; b++) {
      const wx = b * bw + bw * 0.2, wy = fl * fh + fh * 0.22, ww = bw * 0.6, wh = fh * 0.5;
      const kind = r();
      x.fillStyle = '#2a3036';
      x.fillRect(wx, wy, ww, wh);
      x.fillStyle = 'rgba(160,190,210,0.25)';
      x.fillRect(wx + 3, wy + 3, ww - 6, wh * 0.35);
      // grills
      x.strokeStyle = 'rgba(30,30,30,0.9)'; x.lineWidth = 2;
      for (let k = 1; k < 5; k++) { x.beginPath(); x.moveTo(wx + (ww * k) / 5, wy); x.lineTo(wx + (ww * k) / 5, wy + wh); x.stroke(); }
      if (kind < 0.35) {
        // balcony with railing and drying clothes
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(wx - 8, wy + wh, ww + 16, 6);
        x.fillStyle = '#cfcfcf'; x.fillRect(wx - 8, wy + wh - 16, ww + 16, 3);
        for (let k = 0; k < 4; k++) {
          x.fillStyle = ['#c0392b', '#2e86c1', '#f1c40f', '#27ae60', '#8e44ad', '#e67e22'][Math.floor(r() * 6)];
          x.fillRect(wx + 4 + k * (ww / 4), wy + wh - 13, ww / 6, 12 + r() * 8);
        }
      } else if (kind < 0.5) {
        x.fillStyle = '#d0d0d0'; x.fillRect(wx + ww - 22, wy + wh + 6, 26, 16);  // AC unit
      }
      x.fillStyle = 'rgba(255,255,255,0.4)'; x.fillRect(wx - 3, wy - 5, ww + 6, 4);   // lintel
      // lit at night?
      if (r() < 0.55) {
        const warm = r() < 0.7;
        ex.fillStyle = warm ? '#ffcf86' : '#dff3ff';
        ex.globalAlpha = 0.55 + r() * 0.45;
        ex.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        ex.globalAlpha = 1;
        ex.fillStyle = '#000';
        for (let k = 1; k < 5; k++) ex.fillRect(wx + (ww * k) / 5 - 1, wy, 2, wh);
      }
    }
  }
  // keep the top-left corner plain wall (roof and floor faces sample it)
  x.fillStyle = '#e4e4e2'; x.fillRect(0, 0, 8, 8);
  return { map: finish(c), emissive: finish(e) };
});

// Shop front strip for ground floors: shutters and colourful signboards.
export const shopTex = () => once('shop', () => {
  const W = 512, H = 128, c = cv(W, H), x = c.getContext('2d'), r = rng(29);
  const e = cv(W, H), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  x.fillStyle = '#5a5248'; x.fillRect(0, 0, W, H);
  const n = 8, w = W / n;
  const signs = ['#c0392b', '#1f7a4a', '#2e5aa8', '#f1c40f', '#e67e22', '#ffffff', '#8e44ad'];
  for (let i = 0; i < n; i++) {
    const col = signs[Math.floor(r() * signs.length)];
    x.fillStyle = col; x.fillRect(i * w + 2, 6, w - 4, 26);
    x.fillStyle = col === '#ffffff' || col === '#f1c40f' ? '#222' : '#fff';
    for (let k = 0; k < 5; k++) x.fillRect(i * w + 8 + k * 11, 14, 7, 10);
    ex.fillStyle = col; ex.globalAlpha = 0.7; ex.fillRect(i * w + 2, 6, w - 4, 26); ex.globalAlpha = 1;
    if (r() < 0.5) {
      x.fillStyle = '#8c8c84'; x.fillRect(i * w + 4, 38, w - 8, 86);
      x.fillStyle = 'rgba(0,0,0,0.25)';
      for (let k = 40; k < 124; k += 5) x.fillRect(i * w + 4, k, w - 8, 2);
    } else {
      x.fillStyle = '#2b2520'; x.fillRect(i * w + 4, 38, w - 8, 86);
      x.fillStyle = '#b08a5a'; x.fillRect(i * w + 8, 80, w - 16, 40);
      ex.fillStyle = '#ffd890'; ex.fillRect(i * w + 4, 38, w - 8, 86);
    }
  }
  return { map: finish(c), emissive: finish(e) };
});

// Palm frond: a midrib with leaflets, cut out with alpha.
export const frondTex = () => once('frond', () => {
  const W = 64, H = 256, c = cv(W, H), x = c.getContext('2d'), r = rng(41);
  x.clearRect(0, 0, W, H);
  for (let y = 8; y < H - 4; y += 4) {
    const k = y / H;
    const len = (W / 2 - 2) * Math.sin(Math.PI * (0.15 + k * 0.85)) * (0.8 + r() * 0.2);
    const g = 70 + Math.floor(r() * 50);
    x.strokeStyle = `rgb(${g - 20},${g + 40},${g - 40})`;
    x.lineWidth = 2.2;
    for (const sd of [-1, 1]) {
      x.beginPath(); x.moveTo(W / 2, y); x.lineTo(W / 2 + sd * len, y + 10 + k * 6); x.stroke();
    }
  }
  x.strokeStyle = '#8a9a50'; x.lineWidth = 3;
  x.beginPath(); x.moveTo(W / 2, 0); x.lineTo(W / 2, H); x.stroke();
  return finish(c, { repeat: false, aniso: 4 });
});

// Leaf clumps for broadleaf trees: blotchy leaves with holes.
export const leafTex = () => once('leaf', () => {
  const S = 128, c = cv(S, S), x = c.getContext('2d'), r = rng(57);
  x.clearRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const px = 8 + r() * (S - 16), py = 8 + r() * (S - 16);
    const d = Math.hypot(px - S / 2, py - S / 2) / (S / 2);
    if (d > 0.95) continue;
    const g = 150 + Math.floor(r() * 105);
    x.fillStyle = `rgb(${g},${g},${g})`;
    x.beginPath(); x.ellipse(px, py, 3 + r() * 4, 2 + r() * 3, r() * 3, 0, 7); x.fill();
  }
  return finish(c, { repeat: false, aniso: 4 });
});

// Foliage for the tree crowns: overlapping leaf clusters in light and dark greys (the vertex colour gives
// the green), with gaps between them. Tiled over each crown with alpha test and both faces drawn, so the
// crown has a ragged edge and you glimpse the shaded far side through the gaps, as in a real tree.
export const foliageTex = () => once('foliage', () => {
  const S = 256, c = cv(S, S), x = c.getContext('2d'), r = rng(63);
  x.clearRect(0, 0, S, S);
  const leaf = (px, py, sz, v) => {
    for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
      if (px + ox < -20 || px + ox > S + 20 || py + oy < -20 || py + oy > S + 20) continue;
      x.fillStyle = `rgb(${v},${v},${v})`;
      x.beginPath(); x.ellipse(px + ox, py + oy, sz, sz * 0.55, r() * 3.14, 0, 7); x.fill();
    }
  };
  // clusters of leaves, darker inside a cluster and lit at its top edge
  for (let i = 0; i < 70; i++) {
    const cx = r() * S, cy = r() * S, R = 10 + r() * 16;
    for (let k = 0; k < 28; k++) {
      const a = r() * 6.283, d = Math.sqrt(r()) * R;
      const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.8;
      const lit = (cy - py) / R;   // top of the cluster catches the light
      leaf(px, py, 2.5 + r() * 3.5, Math.max(70, Math.min(255, Math.floor(165 + lit * 70 + (r() - 0.5) * 60))));
    }
  }
  return finish(c, { repeat: true, aniso: 4 });
});

// Concrete with seams for bridges and embankments.
export const concreteTex = () => once('concrete', () => {
  const S = 256, c = cv(S, S), x = c.getContext('2d'), r = rng(71);
  x.fillStyle = '#c9c6bd'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 1800; i++) {
    const v = 150 + Math.floor(r() * 90);
    x.fillStyle = `rgba(${v},${v - 4},${v - 10},0.25)`;
    x.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3);
  }
  for (let i = 0; i < 30; i++) {
    x.fillStyle = `rgba(70,64,52,${0.05 + r() * 0.1})`;
    x.fillRect(r() * S, r() * S, 4 + r() * 20, 30 + r() * 140);
  }
  x.fillStyle = 'rgba(0,0,0,0.18)';
  x.fillRect(0, 0, S, 2); x.fillRect(0, 0, 2, S);
  return finish(c);
});

// River-bank concrete blocks (CC blocks) laid on the slope.
export const blocksTex = () => once('blocks', () => {
  const S = 256, c = cv(S, S), x = c.getContext('2d'), r = rng(83);
  x.fillStyle = '#6d6a62'; x.fillRect(0, 0, S, S);
  const n = 8, b = S / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 160 + Math.floor(r() * 60);
    x.fillStyle = `rgb(${v},${v - 3},${v - 10})`;
    x.fillRect(i * b + 2 + (j % 2) * 4, j * b + 2, b - 5, b - 5);
  }
  return finish(c);
});

// Old red brick for the Mughal fort and kilns.
export const brickTex = () => once('brick', () => {
  const W = 256, H = 256, c = cv(W, H), x = c.getContext('2d'), r = rng(97);
  x.fillStyle = '#d9d2c2'; x.fillRect(0, 0, W, H);
  const bh = 12, bw = 32;
  for (let row = 0; row < H / bh; row++) {
    for (let k = -1; k < W / bw + 1; k++) {
      const v = r();
      x.fillStyle = v < 0.6 ? `rgb(${230 + r() * 20},${226 + r() * 20},${212 + r() * 20})` : `rgb(${190 + r() * 30},${120 + r() * 30},${90 + r() * 20})`;
      x.fillRect(k * bw + (row % 2) * bw / 2 + 1, row * bh + 1, bw - 2, bh - 2);
    }
  }
  return finish(c);
});

// Ahsan Manzil front: pink walls, arched verandas, white columns.
export const palaceTex = () => once('palace', () => {
  const W = 1024, H = 256, c = cv(W, H), x = c.getContext('2d');
  x.fillStyle = '#e48c97'; x.fillRect(0, 0, W, H);
  const bays = 16, bw = W / bays;
  for (let fl = 0; fl < 2; fl++) {
    const y0 = fl * H / 2;
    x.fillStyle = '#f4efe6'; x.fillRect(0, y0 + H / 2 - 14, W, 14);  // cornice
    for (let b = 0; b < bays; b++) {
      const cx = b * bw + bw / 2;
      // arch
      x.fillStyle = '#4b2a2c';
      x.beginPath();
      x.moveTo(cx - bw * 0.32, y0 + H / 2 - 18);
      x.lineTo(cx - bw * 0.32, y0 + 44);
      x.arc(cx, y0 + 44, bw * 0.32, Math.PI, 0);
      x.lineTo(cx + bw * 0.32, y0 + H / 2 - 18);
      x.fill();
      // columns
      x.fillStyle = '#f4efe6';
      x.fillRect(b * bw, y0 + 14, 7, H / 2 - 28);
      // shutters behind the arch
      x.fillStyle = '#2f6b4f';
      x.fillRect(cx - bw * 0.16, y0 + 62, bw * 0.32, H / 2 - 82);
    }
    // balustrade
    x.fillStyle = '#f4efe6';
    for (let k = 0; k < W; k += 9) x.fillRect(k, y0 + H / 2 - 34, 4, 16);
    x.fillRect(0, y0 + H / 2 - 36, W, 4);
  }
  return finish(c, { repeat: true });
});

// Lalkuthi: red walls with tall arched windows.
export const redHallTex = () => once('redhall', () => {
  const W = 512, H = 256, c = cv(W, H), x = c.getContext('2d');
  x.fillStyle = '#b5392f'; x.fillRect(0, 0, W, H);
  const bays = 8, bw = W / bays;
  for (let b = 0; b < bays; b++) {
    const cx = b * bw + bw / 2;
    x.fillStyle = '#f0e6d2';
    x.fillRect(b * bw, 0, 6, H);
    for (const y0 of [30, 150]) {
      x.fillStyle = '#f0e6d2';
      x.beginPath(); x.arc(cx, y0 + 18, bw * 0.26, Math.PI, 0); x.fill();
      x.fillRect(cx - bw * 0.26, y0 + 18, bw * 0.52, 76);
      x.fillStyle = '#3a2422';
      x.beginPath(); x.arc(cx, y0 + 20, bw * 0.2, Math.PI, 0); x.fill();
      x.fillRect(cx - bw * 0.2, y0 + 20, bw * 0.4, 70);
    }
  }
  x.fillStyle = '#f0e6d2'; x.fillRect(0, 124, W, 10); x.fillRect(0, 0, W, 10);
  return finish(c, { repeat: true });
});

// Signboard with Bangla on top and English below.
export function signTex(bn, en, bg = '#0b5d3b', fg = '#ffffff') {
  const c = cv(512, 160), x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, 512, 160);
  x.strokeStyle = fg; x.lineWidth = 6; x.strokeRect(8, 8, 496, 144);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'bold 58px "Hind Siliguri", Arial, sans-serif'; x.fillText(bn, 256, 62, 480);
  x.font = 'bold 32px Arial, sans-serif'; x.fillText(en.toUpperCase(), 256, 122, 480);
  return finish(c, { repeat: false });
}

// Water lilies and hyacinth for floating clumps.
export const hyacinthTex = () => once('hyacinth', () => {
  const S = 128, c = cv(S, S), x = c.getContext('2d'), r = rng(111);
  x.clearRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 50;
    const px = S / 2 + Math.cos(a) * d, py = S / 2 + Math.sin(a) * d;
    const g = 110 + Math.floor(r() * 60);
    x.fillStyle = `rgb(${g - 50},${g},${g - 70})`;
    x.beginPath(); x.ellipse(px, py, 5 + r() * 4, 4 + r() * 3, r() * 3, 0, 7); x.fill();
  }
  for (let i = 0; i < 8; i++) {
    const px = S / 2 + (r() - 0.5) * 70, py = S / 2 + (r() - 0.5) * 70;
    x.fillStyle = '#b9a0e8';
    x.beginPath(); x.arc(px, py, 3, 0, 7); x.fill();
  }
  return finish(c, { repeat: false, aniso: 2 });
});

// Old colonial-era fronts of Old Dhaka: 4 bays by 3 tall floors (16 m by 12.8 m), arched windows with
// wooden shutters, cornices, damp stains and plaster fallen away to show the brick underneath.
export const colonialTex = () => once('colonial', () => {
  const S = 512, c = cv(S, S), x = c.getContext('2d'), r = rng(61);
  const e = cv(S, S), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
  x.fillStyle = '#ece6d8'; x.fillRect(0, 0, S, S);
  // patches where the plaster has gone: brick shows through
  for (let i = 0; i < 16; i++) {
    const px = r() * S, py = r() * S, w = 20 + r() * 60, h = 14 + r() * 40;
    x.save();
    x.beginPath(); x.ellipse(px, py, w / 2, h / 2, r() * 3, 0, 7); x.clip();
    x.fillStyle = '#9a5a44'; x.fillRect(px - w, py - h, w * 2, h * 2);
    x.fillStyle = 'rgba(60,30,20,0.5)';
    for (let yy = py - h; yy < py + h; yy += 6) {
      x.fillRect(px - w, yy, w * 2, 1.2);
      for (let xx = px - w + ((yy / 6) % 2) * 7; xx < px + w; xx += 14) x.fillRect(xx, yy, 1.2, 6);
    }
    x.restore();
  }
  const bw = S / 4, fh = S / 3;
  for (let fl = 0; fl < 3; fl++) {
    // cornice with its shadow
    x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(0, fl * fh, S, 7);
    x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(0, fl * fh + 7, S, 5);
    for (let b = 0; b < 4; b++) {
      const wx = b * bw + bw * 0.24, ww = bw * 0.52, wy = fl * fh + fh * 0.26, wh = fh * 0.6;
      // arch moulding
      x.fillStyle = 'rgba(255,255,255,0.5)';
      x.beginPath(); x.moveTo(wx - 5, wy + wh); x.lineTo(wx - 5, wy + ww / 2); x.arc(wx + ww / 2, wy + ww / 2, ww / 2 + 5, Math.PI, 0); x.lineTo(wx + ww + 5, wy + wh); x.closePath(); x.fill();
      // the opening
      x.fillStyle = '#1f2224';
      x.beginPath(); x.moveTo(wx, wy + wh); x.lineTo(wx, wy + ww / 2); x.arc(wx + ww / 2, wy + ww / 2, ww / 2, Math.PI, 0); x.lineTo(wx + ww, wy + wh); x.closePath(); x.fill();
      const shut = ['#3d6b4f', '#4f6f3a', '#6b4a32', '#3a5a6b', '#5d7a5a'][Math.floor(r() * 5)];
      const open = r();
      if (open < 0.6) {
        // closed louvred shutters
        x.fillStyle = shut; x.fillRect(wx + 2, wy + ww / 2, ww - 4, wh - ww / 2 - 2);
        x.fillStyle = 'rgba(0,0,0,0.3)';
        for (let k = wy + ww / 2 + 4; k < wy + wh - 4; k += 5) x.fillRect(wx + 2, k, ww - 4, 1.5);
        x.fillRect(wx + ww / 2 - 1, wy + ww / 2, 2, wh - ww / 2);
      } else {
        // open: shutters folded back on both sides
        x.fillStyle = shut; x.fillRect(wx - 12, wy + ww / 2, 10, wh - ww / 2); x.fillRect(wx + ww + 2, wy + ww / 2, 10, wh - ww / 2);
        if (r() < 0.6) {
          ex.fillStyle = '#ffc878'; ex.globalAlpha = 0.6 + r() * 0.4;
          ex.fillRect(wx + 2, wy + ww / 2, ww - 4, wh - ww / 2 - 2);
          ex.globalAlpha = 1;
        }
      }
      // small iron balcony on some upper windows
      if (fl < 2 && r() < 0.35) {
        x.fillStyle = 'rgba(25,25,25,0.85)';
        x.fillRect(wx - 8, wy + wh - 18, ww + 16, 2);
        for (let k = wx - 8; k < wx + ww + 8; k += 4) x.fillRect(k, wy + wh - 18, 1.2, 18);
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(wx - 10, wy + wh, ww + 20, 5);
      }
    }
  }
  // damp: dark streaks from every ledge, green-black at the bottom
  for (let i = 0; i < 120; i++) {
    const px = r() * S, py = Math.floor(r() * 3) * fh + 12;
    const g = x.createLinearGradient(0, py, 0, py + 40 + r() * 90);
    g.addColorStop(0, `rgba(40,42,30,${0.12 + r() * 0.2})`); g.addColorStop(1, 'rgba(40,42,30,0)');
    x.fillStyle = g; x.fillRect(px, py, 3 + r() * 12, 130);
  }
  // keep the top-left corner plain wall (roof and floor faces sample it)
  x.fillStyle = '#ece6d8'; x.fillRect(0, 0, 8, 8);
  return { map: finish(c), emissive: finish(e) };
});

// Unpainted concrete frames with brick infill: columns and floor slabs in grey, red brick between,
// small grilled windows, a few bays still open. 4 bays by 4 floors (16 m by 12.8 m).
export const rawTex = () => once('raw', () => {
  const S = 512, c = cv(S, S), x = c.getContext('2d'), r = rng(83);
  const e = cv(S, S), ex = e.getContext('2d');
  ex.fillStyle = '#000'; ex.fillRect(0, 0, S, S);
  x.fillStyle = '#d6d3cc'; x.fillRect(0, 0, S, S);
  const bw = S / 4, fh = S / 4;
  for (let fl = 0; fl < 4; fl++) {
    for (let b = 0; b < 4; b++) {
      const bx = b * bw + 9, by = fl * fh + 12, w = bw - 18, h = fh - 12;
      const kind = r();
      if (kind < 0.12) {
        // unfinished: open and dark inside
        x.fillStyle = '#26262a'; x.fillRect(bx, by, w, h);
        continue;
      }
      // brick infill
      const plastered = kind > 0.6;
      x.fillStyle = plastered ? '#c9c4b8' : '#9b5640'; x.fillRect(bx, by, w, h);
      if (!plastered) {
        x.fillStyle = 'rgba(50,25,15,0.45)';
        for (let yy = by; yy < by + h; yy += 5) {
          x.fillRect(bx, yy, w, 1);
          for (let xx = bx + ((yy / 5) % 2) * 6; xx < bx + w; xx += 12) x.fillRect(xx, yy, 1, 5);
        }
      }
      // window with grill
      const ww = w * 0.5, wh = h * 0.5, wx = bx + (w - ww) / 2, wy = by + h * 0.22;
      x.fillStyle = '#23272b'; x.fillRect(wx, wy, ww, wh);
      x.strokeStyle = 'rgba(70,70,70,0.9)'; x.lineWidth = 1.5;
      for (let k = 1; k < 6; k++) { x.beginPath(); x.moveTo(wx + (ww * k) / 6, wy); x.lineTo(wx + (ww * k) / 6, wy + wh); x.stroke(); }
      x.beginPath(); x.moveTo(wx, wy + wh / 2); x.lineTo(wx + ww, wy + wh / 2); x.stroke();
      if (r() < 0.45) {
        ex.fillStyle = r() < 0.6 ? '#e6f4ff' : '#ffd79a'; ex.globalAlpha = 0.6 + r() * 0.4;
        ex.fillRect(wx + 1, wy + 1, ww - 2, wh - 2); ex.globalAlpha = 1;
      }
      if (r() < 0.25) {
        // clothes hung out to dry
        for (let k = 0; k < 3; k++) {
          x.fillStyle = ['#c0392b', '#2e86c1', '#f1c40f', '#27ae60', '#ecf0f1'][Math.floor(r() * 5)];
          x.fillRect(wx + k * ww / 3 + 2, wy + wh + 2, ww / 4, 10 + r() * 6);
        }
      }
    }
  }
  // rust and rain stains down the columns
  for (let i = 0; i < 70; i++) {
    const px = Math.floor(r() * 5) * bw + (r() - 0.5) * 10, py = r() * S;
    x.fillStyle = `rgba(${r() < 0.4 ? '110,60,30' : '50,50,45'},${0.08 + r() * 0.15})`;
    x.fillRect(px, py, 2 + r() * 5, 30 + r() * 80);
  }
  x.fillStyle = '#d6d3cc'; x.fillRect(0, 0, 8, 8);
  return { map: finish(c), emissive: finish(e) };
});

// Rooftop advert boards (4 boards in a 2 by 2 sheet). Made-up shops and products, not real brands.
export const adsTex = () => once('ads', () => {
  const W = 1024, H = 512, c = cv(W, H), x = c.getContext('2d');
  const ads = [
    ['#c0392b', '#ffffff', 'সেরা সিমেন্ট', 'মজবুত ঘরের জন্য'],
    ['#1f6fb2', '#ffffff', 'মোবাইল রিচার্জ', 'সব অপারেটর এখানে'],
    ['#f1c40f', '#1a1a1a', 'নদী রড ও স্টিল', 'শক্ত ভিত, নিশ্চিন্ত জীবন'],
    ['#1f7a4a', '#ffffff', 'লঞ্চ টিকেট', 'ঢাকা - চাঁদপুর - বরিশাল']
  ];
  ads.forEach(([bg, fg, a, b], i) => {
    const ox = (i % 2) * 512, oy = Math.floor(i / 2) * 256;
    x.fillStyle = bg; x.fillRect(ox, oy, 512, 256);
    x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(ox, oy, 512, 90);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 86px "Hind Siliguri", Arial, sans-serif'; x.fillText(a, ox + 256, oy + 100, 480);
    x.font = 'bold 44px "Hind Siliguri", Arial, sans-serif'; x.fillText(b, ox + 256, oy + 190, 480);
    x.strokeStyle = 'rgba(0,0,0,0.5)'; x.lineWidth = 10; x.strokeRect(ox + 5, oy + 5, 502, 246);
  });
  return finish(c, { repeat: false });
});

// Distant tree line seen across the fields: overlapping crowns with a few palms above them,
// solid at the bottom so it hides the ground behind. 1024 px = 70 m along the bank.
export const treeLineTex = () => once('treeline', () => {
  const W = 1024, H = 128, c = cv(W, H), x = c.getContext('2d'), r = rng(131);
  x.clearRect(0, 0, W, H);
  const greens = ['#2f4a22', '#38562a', '#2a4220', '#3f5f2e', '#33502a', '#456a33'];
  // back layer: big low crowns
  for (let i = 0; i < 90; i++) {
    const px = r() * W, py = 70 + r() * 30, rad = 18 + r() * 26;
    x.fillStyle = greens[Math.floor(r() * greens.length)];
    for (let k = 0; k < 5; k++) { x.beginPath(); x.arc(px + (r() - 0.5) * rad, py + (r() - 0.3) * rad * 0.6, rad * (0.5 + r() * 0.4), 0, 7); x.fill(); }
  }
  // palms standing out above the crowns
  for (let i = 0; i < 14; i++) {
    const px = r() * W, top = 8 + r() * 30;
    x.strokeStyle = '#4a4436'; x.lineWidth = 2.5;
    x.beginPath(); x.moveTo(px, 90); x.quadraticCurveTo(px + (r() - 0.5) * 14, (90 + top) / 2, px + (r() - 0.5) * 8, top); x.stroke();
    x.fillStyle = '#3c5c2a';
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      x.beginPath(); x.ellipse(px + Math.cos(a) * 9, top + Math.sin(a) * 4 + 2, 11, 2.6, a, 0, 7); x.fill();
    }
  }
  // front layer, lit a little more on top
  for (let i = 0; i < 70; i++) {
    const px = r() * W, py = 92 + r() * 20, rad = 12 + r() * 18;
    x.fillStyle = greens[Math.floor(r() * greens.length)];
    x.beginPath(); x.arc(px, py, rad, 0, 7); x.fill();
    x.fillStyle = 'rgba(160,190,110,0.18)';
    x.beginPath(); x.arc(px - rad * 0.2, py - rad * 0.35, rad * 0.55, 0, 7); x.fill();
  }
  x.fillStyle = '#2a3f20'; x.fillRect(0, 110, W, 18);
  const t = finish(c, { srgb: true });
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
});

// Distant city skyline (the rest of Dhaka behind the riverfront): grey and faded blocks with windows.
export const cityLineTex = () => once('cityline', () => {
  const W = 1024, H = 256, c = cv(W, H), x = c.getContext('2d'), r = rng(137);
  const e = cv(W, H), ex = e.getContext('2d');
  x.clearRect(0, 0, W, H);
  ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  const cols = ['#b8b2a6', '#c9bfae', '#a9a59c', '#d2c6b4', '#9fa6a8', '#c4b39c', '#b9a69a', '#aab0a4'];
  for (let layer = 0; layer < 2; layer++) {
    let px = -10;
    while (px < W) {
      const w = 16 + r() * 34, h = (layer ? 50 : 90) + r() * (layer ? 90 : 120);
      const top = H - h;
      x.fillStyle = cols[Math.floor(r() * cols.length)];
      if (layer) x.globalAlpha = 1; else x.globalAlpha = 0.85;
      x.fillRect(px, top, w, h);
      x.globalAlpha = 1;
      // windows
      for (let wy = top + 6; wy < H - 6; wy += 9) for (let wx = px + 3; wx < px + w - 4; wx += 6) {
        x.fillStyle = 'rgba(40,45,50,0.55)'; x.fillRect(wx, wy, 3, 4);
        if (r() < 0.25) { ex.fillStyle = r() < 0.7 ? '#ffd38a' : '#e8f4ff'; ex.fillRect(wx, wy, 3, 4); }
      }
      // water tanks and a mast now and then
      if (r() < 0.4) { x.fillStyle = '#2a2a2a'; x.fillRect(px + w * 0.3, top - 4, 4, 4); }
      if (r() < 0.05) { x.fillStyle = '#8a8f94'; x.fillRect(px + w / 2, top - 30, 2, 30); }
      px += w + (r() < 0.2 ? 4 : 0);
    }
  }
  const t = finish(c), te = finish(e);
  t.wrapT = te.wrapT = THREE.ClampToEdgeWrapping;
  return { map: t, emissive: te };
});
