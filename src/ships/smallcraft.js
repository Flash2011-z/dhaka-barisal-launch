import * as THREE from 'three';
import { mergeStatic } from '../world/merge.js';

// Other river traffic, modelled on photos of the Buriganga and Meghna:
// wooden country boats (nouka) with bamboo roofs, engine boats ("trawlers") with tin canopies,
// and sand bulkheads. Bow points to -z, waterline at y = 0.
// Every part is painted with vertex colours and shares one material, so each boat merges into one draw call.

const VC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
const VC2 = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });

function rnd(seed) {
  let a = (seed * 2654435761 + 12345) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];

// give a geometry one flat vertex colour
function paint(geo, color) {
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
// a painted part, placed and turned
function part(g, geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, mat = VC) {
  const m = new THREE.Mesh(paint(geo, color), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}
const box = (g, w, h, d, c, x, y, z, rx, ry, rz) => part(g, new THREE.BoxGeometry(w, h, d), c, x, y, z, rx, ry, rz);
const cyl = (g, r1, r2, h, c, x, y, z, rx, ry, rz, seg = 8) => part(g, new THREE.CylinderGeometry(r1, r2, h, seg), c, x, y, z, rx, ry, rz);

// ---------------- the lofted hull ----------------
// A smooth wooden hull: pointed (or transom) ends that sweep up, a round bilge, and painted bands
// that follow the sheer line, as on real boats. Returns { sec(t), add(group) }.
//   t runs from -1 (stern, +z) to 1 (bow, -z)
function loftHull(o) {
  const { len, beam, depth, draft, bowRise, sternRise, sternW = 0, keelRise = 0.5, bands, base, bottom, inner, N = 30 } = o;
  const sec = (t) => {
    const a = Math.abs(t);
    const shape = Math.pow(Math.max(0, 1 - Math.pow(a, 2.3)), 0.55);
    const w = beam / 2 * (t < 0 && sternW ? sternW + (1 - sternW) * shape : shape);
    const top = depth - draft + (t > 0 ? bowRise : sternRise) * Math.pow(a, 2.6);
    const keel = -draft + (t < 0 && sternW ? 0.25 : 1) * keelRise * depth * Math.pow(a, 3);
    return { w, top, keel: Math.min(keel, top - 0.05) };
  };
  const xAt = (s, y) => s.w * Math.pow(Math.max(0, Math.min(1, (y - s.keel) / (s.top - s.keel))), 0.38);
  // rows from the gunwale down to the keel: crisp painted bands, then the topsides, the waterline, the bottom
  const rows = (s) => {
    const out = [];
    let d0 = 0;
    for (const b of bands) {
      out.push({ y: s.top - d0, c: b.c }, { y: s.top - b.d, c: b.c });
      d0 = b.d;
    }
    const yb = s.top - d0, wl = 0.04;
    for (let k = 0; k <= 3; k++) out.push({ y: Math.max(wl, yb + (wl - yb) * k / 3), c: base });
    for (let k = 0; k <= 3; k++) out.push({ y: wl + (s.keel - wl) * k / 3, c: bottom });
    for (const q of out) q.y = Math.max(s.keel, Math.min(s.top, q.y));
    return out;
  };
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  const push = (x, y, z, color) => { pos.push(x, y, z); c.set(color); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };

  // outer shell
  let M = 0;
  for (let i = 0; i <= N; i++) {
    const t = -1 + 2 * i / N, z = -t * len / 2, s = sec(t);
    const rs = rows(s);
    const ring = [...rs.map((q) => [-xAt(s, q.y), q.y, q.c]), ...rs.slice().reverse().map((q) => [xAt(s, q.y), q.y, q.c])];
    M = ring.length;
    for (const [x, y, cc] of ring) push(x, y, z, cc);
  }
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < M - 1; k++) {
      const a = i * M + k, b = a + 1, cc = a + M, d = cc + 1;
      idx.push(a, cc, b, b, cc, d);
    }
  }
  // inner shell (seen from above), a little inside the outer one
  const IR = 6, base0 = pos.length / 3;
  for (let i = 0; i <= N; i++) {
    const t = -1 + 2 * i / N, z = -t * len / 2, s = sec(t);
    const fl = Math.min(s.top - 0.06, s.keel + 0.14);
    for (let k = 0; k <= IR * 2; k++) {
      const u = k / IR - 1, y = s.top - 0.03 - (s.top - 0.03 - fl) * (1 - Math.abs(u));
      push(Math.sign(u) * xAt(s, y) * 0.9, y, z, inner);
    }
  }
  const IM = IR * 2 + 1;
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < IM - 1; k++) {
      const a = base0 + i * IM + k, b = a + 1, cc = a + IM, d = cc + 1;
      idx.push(a, b, cc, b, d, cc);
    }
  }
  // the gunwale cap along both sides
  const rimC = bands[0].c;
  for (const sd of [-1, 1]) {
    const r0 = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const t = -1 + 2 * i / N, z = -t * len / 2, s = sec(t);
      push(sd * s.w, s.top, z, rimC);
      push(sd * s.w * 0.88, s.top + 0.02, z, rimC);
    }
    for (let i = 0; i < N; i++) {
      const O = r0 + i * 2, I = O + 1, O2 = O + 2, I2 = O + 3;
      if (sd > 0) idx.push(O, O2, I, I, O2, I2);
      else idx.push(O, I, O2, I, I2, O2);
    }
  }
  // a transom stern: close the flat back
  if (sternW) {
    const s = sec(-1), z = len / 2, rs = rows(s);
    const ring = [...rs.map((q) => [-xAt(s, q.y), q.y, q.c]), ...rs.slice().reverse().map((q) => [xAt(s, q.y), q.y, q.c])];
    const ctr = push(0, s.top, z, base);
    const r0 = pos.length / 3;
    for (const [x, y, cc] of ring) push(x, y, z, cc);
    for (let k = 0; k < ring.length - 1; k++) idx.push(ctr, r0 + k, r0 + k + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return {
    sec,
    // inner floor height and half-width at a point along the hull (z in metres)
    floorAt: (z) => { const s = sec(-2 * z / len); return { y: Math.min(s.top - 0.06, s.keel + 0.14), w: s.w * 0.88, top: s.top }; },
    add: (g) => { const m = new THREE.Mesh(geo, VC); g.add(m); return m; }
  };
}

// ---------------- people ----------------
const SKIN = ['#8d5a3b', '#6e4428', '#a8714a', '#5b3a24'];
const SHIRT = ['#f2f0e8', '#3b6fb6', '#c94f3b', '#e0b040', '#2f8f6f', '#ffffff', '#7a3fa0', '#e8e2d0'];
const LUNGI = ['#2f4f8f', '#3a6e4a', '#6a2d3a', '#2b2f45', '#8a6a3a', '#1f5f6f'];
// a person standing (or sitting) at (x, y, z), facing -z
function person(g, r, x, y, z, sit = false, rot = 0) {
  const p = new THREE.Group();
  const skin = pick(r, SKIN), shirt = r() < 0.2 ? skin : pick(r, SHIRT), lungi = pick(r, LUNGI);
  if (sit) {
    box(p, 0.42, 0.18, 0.5, lungi, 0, 0.12, -0.18);
    cyl(p, 0.2, 0.22, 0.25, lungi, 0, 0.22, 0, 0, 0, 0, 6);
    cyl(p, 0.17, 0.21, 0.5, shirt, 0, 0.6, 0, 0, 0, 0, 6);
    part(p, new THREE.SphereGeometry(0.13, 7, 5), skin, 0, 1.0, 0);
    part(p, new THREE.SphereGeometry(0.135, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), r() < 0.25 ? '#f0eee6' : '#16110d', 0, 1.02, 0.01);
  } else {
    cyl(p, 0.17, 0.23, 0.85, lungi, 0, 0.43, 0, 0, 0, 0, 6);
    cyl(p, 0.2, 0.18, 0.6, shirt, 0, 1.15, 0, 0, 0, 0, 6);
    box(p, 0.58, 0.14, 0.14, shirt, 0, 1.36, 0);
    part(p, new THREE.SphereGeometry(0.14, 7, 5), skin, 0, 1.58, 0);
    part(p, new THREE.SphereGeometry(0.145, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), r() < 0.3 ? '#f0eee6' : '#16110d', 0, 1.6, 0.01);
    // a gamchha (checked towel) over the shoulder, sometimes
    if (r() < 0.4) box(p, 0.12, 0.5, 0.2, pick(r, ['#c0392b', '#e8a030', '#2f6fb6']), 0.16, 1.2, 0.02, 0, 0, 0.2);
  }
  p.position.set(x, y, z);
  p.rotation.y = rot;
  g.add(p);
  return p;
}

// a car tyre hung on the hull side as a fender
function tyre(g, x, y, z) {
  part(g, new THREE.TorusGeometry(0.32, 0.11, 6, 12), '#1a1a1a', x, y, z, 0, Math.PI / 2, 0);
}

// ---------------- country boat (nouka) ----------------
const NOUKA = [
  { base: '#4a3322', band: '#2f6db0', stripe: '#e8c84a', rim: '#3a2618', inner: '#6b4a2e' },
  { base: '#2b2420', band: '#b8322b', stripe: '#f0e6c8', rim: '#1e1915', inner: '#5a4230' },
  { base: '#6b4a2e', band: '#1f8a5b', stripe: '#e0b040', rim: '#4a3220', inner: '#7a5634' },
  { base: '#3a2a1e', band: '#e0a020', stripe: '#2f6db0', rim: '#2a1e14', inner: '#6a4c30' },
  { base: '#5a3d24', band: '#7a5634', stripe: '#c8b07a', rim: '#3a2618', inner: '#6b4a2e' }
];
// opts: { roof: false (no chhoi), pax: n seated passengers (a Sadarghat ferry) }
// (the fishing boats are buildIlishBoat and buildDingi, below)
export function buildNouka(seed = 0, opts = {}) {
  const r = rnd(seed + 7);
  const g = new THREE.Group();
  const len = 9 + r() * 4, beam = 2.1 + r() * 0.4;
  const pal = NOUKA[seed % NOUKA.length];
  const hull = loftHull({
    len, beam, depth: 0.95, draft: 0.32, bowRise: 0.95, sternRise: 0.8, keelRise: 0.55,
    bands: [{ d: 0.06, c: pal.rim }, { d: 0.2, c: pal.band }, { d: 0.27, c: pal.stripe }],
    base: pal.base, bottom: '#1e1a17', inner: pal.inner
  });
  hull.add(g);
  // plank floor and cross thwarts
  for (let z = -len * 0.3; z <= len * 0.3; z += 1.05) {
    const f = hull.floorAt(z);
    box(g, f.w * 1.7, 0.06, 0.95, '#8a6a48', 0, f.y + 0.12, z);
  }
  for (const z of [-len * 0.28, 0, len * 0.26]) {
    const f = hull.floorAt(z);
    box(g, f.w * 2.05, 0.08, 0.22, '#5a3d24', 0, f.top - 0.1, z);
  }
  const mid = hull.floorAt(0);
  // the chhoi: a woven bamboo (or tarpaulin) half-tube roof with ribs
  const roofKind = opts.roof === false || seed % 3 === 0 ? 'none' : seed % 5 === 1 ? 'tarp' : 'bamboo';
  if (roofKind !== 'none') {
    const rr = mid.w * 1.02, rl = len * (0.3 + r() * 0.08), rz = len * 0.02;
    const rc = roofKind === 'tarp' ? pick(r, ['#2f5f9a', '#3c7a8a', '#9a3a2a']) : pick(r, ['#b59a62', '#a88a55', '#c2a76c']);
    const rg = new THREE.CylinderGeometry(rr, rr, rl, 14, 1, true, -Math.PI / 2, Math.PI);
    rg.rotateX(-Math.PI / 2);
    part(g, rg, rc, 0, mid.top - 0.05, rz, 0, 0, 0, VC2);
    const ribC = roofKind === 'tarp' ? '#4a3a2a' : '#7a6038';
    for (let k = 0; k <= 4; k++) {
      part(g, new THREE.TorusGeometry(rr + 0.02, 0.035, 4, 14, Math.PI), ribC, 0, mid.top - 0.05, rz - rl / 2 + rl * k / 4);
    }
    // passengers sheltering under it
    const n = Math.floor(r() * 3);
    for (let i = 0; i < n; i++) person(g, r, (r() - 0.5) * 0.8, mid.y + 0.15, rz + (r() - 0.5) * rl * 0.6, true, r() * 6);
  } else if (opts.pax) {
    // a Sadarghat ferry (kheya): passengers sit on the thwarts, a few with umbrellas or bags
    for (let i = 0; i < opts.pax; i++) {
      const z = -len * 0.22 + (i / Math.max(1, opts.pax - 1)) * len * 0.42;
      person(g, r, (i % 2 ? 0.35 : -0.35), mid.y + 0.15, z, true, (r() - 0.5) * 0.8);
    }
  } else if (r() < 0.6) {
    // a load: sacks or a heap of vegetables
    for (let i = 0; i < 6; i++) {
      const sg = new THREE.SphereGeometry(0.32, 7, 5); sg.scale(1.3, 0.7, 1);
      part(g, sg, pick(r, ['#d8c8a0', '#c8b088', '#e2d6b4', '#5f8f3a']), (r() - 0.5) * 0.9, mid.y + 0.35, (r() - 0.5) * len * 0.35);
    }
  }
  // the boatman at the stern, and his long steering oar (animated)
  const sz = len * 0.34, sf = hull.floorAt(sz);
  person(g, r, 0.15, sf.y + 0.12, sz, false, Math.PI * 0.1);
  mergeStatic(g);
  const oar = new THREE.Group();
  cyl(oar, 0.05, 0.05, 4.2, '#6a4a2a', 0, 0, 2.1, Math.PI / 2, 0, 0, 5);
  box(oar, 0.04, 0.32, 0.9, '#7a5634', 0, 0, 4.1);
  mergeStatic(oar);
  oar.position.set(0.35, sf.top + 0.05, sz + 0.1);
  oar.rotation.x = 0.38;
  oar.userData.keep = true;
  g.add(oar);
  g.userData = { length: len, beam, kind: 'boat', anim: (t) => { oar.rotation.y = 0.35 * Math.sin(t * 1.6); } };
  return g;
}

// ---------------- engine boat ("trawler") ----------------
const TRAWLER = [
  { base: '#2d5f9e', band: '#e0b030', stripe: '#f2efe6', rim: '#b8322b' },
  { base: '#2f7d4f', band: '#c0392b', stripe: '#f2efe6', rim: '#1d3b2a' },
  { base: '#a8322b', band: '#2f5f9e', stripe: '#f2efe6', rim: '#3a1a16' },
  { base: '#1f6f78', band: '#e8c84a', stripe: '#c0392b', rim: '#123a40' },
  { base: '#3a3f8f', band: '#e0a020', stripe: '#f2efe6', rim: '#1e2050' }
];
export function buildTrawler(seed = 0) {
  const r = rnd(seed + 31);
  const g = new THREE.Group();
  const len = 14 + r() * 5, beam = 3.4 + r() * 0.5;
  const pal = TRAWLER[seed % TRAWLER.length];
  const hull = loftHull({
    len, beam, depth: 1.45, draft: 0.55, bowRise: 1.5, sternRise: 0.55, sternW: 0.5, keelRise: 0.35,
    bands: [{ d: 0.1, c: pal.rim }, { d: 0.32, c: pal.band }, { d: 0.42, c: pal.stripe }],
    base: pal.base, bottom: '#26211d', inner: '#6b5038'
  });
  hull.add(g);
  const mid = hull.floorAt(0);
  const deckY = mid.top - 0.35;
  // plank deck
  for (let z = -len * 0.34; z <= len * 0.42; z += 1.2) {
    const f = hull.floorAt(z);
    box(g, Math.max(0.4, f.w * 1.85), 0.08, 1.1, '#8a6a48', 0, Math.min(deckY, f.top - 0.2), z);
  }
  // tyres along both sides
  for (const z of [-len * 0.15, len * 0.08, len * 0.3]) {
    const s = hull.sec(-2 * z / len);
    for (const sd of [-1, 1]) tyre(g, sd * (s.w + 0.08), s.top - 0.45, z);
  }
  const cargo = seed % 3 === 2;
  if (!cargo) {
    // passenger canopy: a shallow tin roof on thin posts, people on benches beneath
    const z0 = -len * 0.2, z1 = len * 0.28, cl = z1 - z0, cz = (z0 + z1) / 2;
    const pw = mid.w * 0.95, ph = 1.95;
    const roofC = pick(r, ['#c9ccd0', '#2f7fc8', '#b8322b', '#d8c690', '#2f8f5f']);
    for (let z = z0; z <= z1 + 0.01; z += cl / 4) {
      for (const sd of [-1, 1]) box(g, 0.1, ph, 0.1, '#e8e2d0', sd * pw, deckY + ph / 2, z);
    }
    const arc = new THREE.CylinderGeometry(pw * 2.2, pw * 2.2, cl + 0.8, 16, 1, true, -0.47, 0.94);
    arc.rotateX(-Math.PI / 2);
    part(g, arc, roofC, 0, deckY + ph - pw * 2.2 * 0.89 + 0.12, cz, 0, 0, 0, VC2);
    // a painted fascia board along the roof edge
    for (const sd of [-1, 1]) box(g, 0.05, 0.28, cl + 0.6, pal.band, sd * (pw + 0.04), deckY + ph - 0.05, cz);
    for (const sd of [-1, 1]) box(g, 0.45, 0.35, cl * 0.9, '#6a4a2a', sd * (pw - 0.3), deckY + 0.2, cz);
    const n = 4 + Math.floor(r() * 6);
    for (let i = 0; i < n; i++) {
      const sd = i % 2 ? 1 : -1;
      person(g, r, sd * (pw - 0.3), deckY + 0.36, z0 + 0.6 + (cl - 1.2) * r(), true, sd > 0 ? -Math.PI / 2 : Math.PI / 2);
    }
  } else {
    // cargo: jute sacks stacked high, or green bananas
    const bananas = r() < 0.4;
    for (let i = 0; i < 26; i++) {
      const z = -len * 0.25 + r() * len * 0.5, f = hull.floorAt(z);
      const x = (r() - 0.5) * f.w * 1.5, lay = Math.floor(r() * 3);
      if (bananas) {
        const bg = new THREE.SphereGeometry(0.4, 7, 5); bg.scale(1, 1.3, 1);
        part(g, bg, pick(r, ['#5f8f2a', '#6fa03a', '#4f7f22']), x, deckY + 0.4 + lay * 0.55, z);
      } else {
        const sg = new THREE.BoxGeometry(0.9, 0.45, 0.6);
        part(g, sg, pick(r, ['#d8c8a0', '#c8b088', '#e2d6b4', '#bfae86']), x, deckY + 0.27 + lay * 0.45, z, 0, r() * 0.6, (r() - 0.5) * 0.2);
      }
    }
    // a small tarpaulin shelter at the stern for the crew
    const sh = new THREE.CylinderGeometry(mid.w * 0.9, mid.w * 0.9, 2.4, 10, 1, true, -Math.PI / 2, Math.PI);
    sh.rotateX(-Math.PI / 2);
    part(g, sh, pick(r, ['#2f5f9a', '#c9ccd0']), 0, deckY + 0.1, len * 0.3, 0, 0, 0, VC2);
  }
  // engine at the stern: the block, an upright exhaust and the long propeller shaft trailing into the water
  const ez = len * 0.4;
  box(g, 0.8, 0.65, 1.0, '#3b3f44', 0, deckY + 0.36, ez);
  box(g, 0.5, 0.25, 0.4, '#c0392b', 0, deckY + 0.78, ez - 0.2);
  cyl(g, 0.07, 0.07, 1.8, '#1b1b1b', 0.25, deckY + 1.5, ez - 0.25);
  cyl(g, 0.06, 0.06, 4.2, '#2b2b2b', 0, deckY - 0.5, ez + 2.3, Math.PI / 2 + 0.35, 0, 0, 6);
  person(g, r, -0.5, deckY + 0.05, ez + 0.2, false);
  // a flag on the bow
  const bz = -len * 0.42, bs = hull.sec(0.84);
  cyl(g, 0.03, 0.03, 1.6, '#e8e2d0', 0, bs.top + 0.8, bz, 0, 0, 0, 4);
  box(g, 0.02, 0.5, 0.8, '#1f6f3a', 0, bs.top + 1.35, bz + 0.42);
  part(g, new THREE.CircleGeometry(0.15, 10), '#d62828', 0.015, bs.top + 1.35, bz + 0.38, 0, Math.PI / 2, 0, VC2);
  mergeStatic(g);
  g.userData = { length: len, beam, kind: 'trawler' };
  return g;
}

// ---------------- sand bulkhead ----------------
// A long, low steel barge heaped with sand; it rides very deep. Wheelhouse and crew quarters at the stern.
export function buildBulkhead(len = 60, seed = 0) {
  const r = rnd(seed + 77);
  const g = new THREE.Group();
  const beam = 10;
  const red = seed % 2 ? '#8a2f25' : '#7a3a20';
  const hull = loftHull({
    len, beam, depth: 3.0, draft: 2.2, bowRise: 1.3, sternRise: 0.7, sternW: 0.8, keelRise: 0.15,
    bands: [{ d: 0.18, c: '#e8e2d0' }, { d: 0.5, c: red }, { d: 0.56, c: '#e8e2d0' }],
    base: '#1f2326', bottom: '#1a1c1e', inner: '#5a4a3a', N: 34
  });
  hull.add(g);
  const mid = hull.floorAt(0);
  // the sand: a long lumpy heap with two tones
  const sg = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2);
  const pa = sg.attributes.position, cols = new Float32Array(pa.count * 3);
  const c1 = new THREE.Color(seed % 3 ? '#d8b878' : '#c9a464'), c2 = new THREE.Color('#b8955a'), cc = new THREE.Color();
  for (let i = 0; i < pa.count; i++) {
    const y = pa.getY(i);
    const n = Math.sin(pa.getX(i) * 9 + seed) * Math.cos(pa.getZ(i) * 7) * 0.08;
    pa.setY(i, y * (1 + n));
    cc.copy(c1).lerp(c2, Math.max(0, Math.min(1, 0.5 + n * 5)));
    cols[i * 3] = cc.r; cols[i * 3 + 1] = cc.g; cols[i * 3 + 2] = cc.b;
  }
  sg.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  sg.computeVertexNormals();
  sg.scale(mid.w * 0.95, 2.6, len * 0.34);
  const sand = new THREE.Mesh(sg, VC);
  sand.position.set(0, mid.top - 0.3, -len * 0.08);
  g.add(sand);
  // wheelhouse block: a white cabin with a dark window band, a coloured roof and a railing
  const wz = len / 2 - 4.5, wy = mid.top;
  box(g, 7.5, 2.2, 5.5, '#e8e4da', 0, wy + 1.1, wz + 0.5);
  box(g, 5, 2.3, 3.6, '#f0ece2', 0, wy + 3.35, wz);
  box(g, 5.05, 0.7, 3.65, '#24323c', 0, wy + 3.7, wz);
  const roofC = seed % 2 ? '#2a6f9a' : '#b3342b';
  box(g, 5.8, 0.2, 4.4, roofC, 0, wy + 4.6, wz);
  box(g, 7.6, 0.15, 5.6, roofC, 0, wy + 2.28, wz + 0.5);
  for (const sd of [-1, 1]) box(g, 0.06, 0.8, 5.4, '#d8d4c8', sd * 3.7, wy + 2.7, wz + 0.5);
  // exhausts, a mast with lights, bollards and tyres
  for (const sd of [-1, 1]) {
    cyl(g, 0.2, 0.2, 2.6, '#222', sd * 1.6, wy + 5.6, wz + 1.6);
    cyl(g, 0.21, 0.21, 0.4, '#c0392b', sd * 1.6, wy + 6.3, wz + 1.6);
  }
  cyl(g, 0.06, 0.06, 3, '#d8d4c8', 0, wy + 6.1, wz - 1);
  box(g, 1.2, 0.08, 0.08, '#d8d4c8', 0, wy + 7.1, wz - 1);
  for (let z = -len * 0.4; z < len * 0.4; z += len / 6) {
    const s = hull.sec(-2 * z / len);
    for (const sd of [-1, 1]) tyre(g, sd * (s.w + 0.1), s.top - 0.4, z);
  }
  for (const z of [-len * 0.44, len * 0.3]) for (const sd of [-1, 1]) {
    const s = hull.sec(-2 * z / len);
    cyl(g, 0.22, 0.22, 0.5, '#2b2b2b', sd * (s.w - 0.6), s.top + 0.25, z);
  }
  // crew on the roof and the deck
  person(g, r, 1.4, wy + 2.35, wz + 2);
  if (r() < 0.6) person(g, r, -2.6, wy, wz - 4);
  mergeStatic(g);
  g.userData = { length: len, beam, kind: 'bulk' };
  return g;
}

// ---------------- cargo coaster / oil tanker ----------------
// The steel motor vessels that carry cement clinker, fertiliser, containers and fuel up the Meghna from
// Chittagong and Mongla: a long low hull riding deep when loaded, a raised forecastle at the bow, and
// the white accommodation block with the wheelhouse at the stern. Tankers have a pipe deck and a catwalk.
const COASTER = [
  { hull: '#1f3f6a', boot: '#8a2a22', house: '#f0ece2', trim: '#2f6fa8', funnel: '#e0b030' },
  { hull: '#2b2d30', boot: '#9a3326', house: '#ece8dc', trim: '#b8322b', funnel: '#2f6fa8' },
  { hull: '#6a1f1c', boot: '#3a3a3a', house: '#f2efe6', trim: '#2f7d4f', funnel: '#f2efe6' },
  { hull: '#2f5f3a', boot: '#8a2a22', house: '#efeadf', trim: '#e0a020', funnel: '#c0392b' },
  { hull: '#3a4048', boot: '#a03a2a', house: '#f0ece2', trim: '#1f3f6a', funnel: '#e8c84a' }
];
export function buildCoaster(seed = 0) {
  const r = rnd(seed + 113);
  const g = new THREE.Group();
  const tanker = seed % 3 === 1;
  const len = 58 + r() * 22, beam = 11 + r() * 2;
  const pal = COASTER[seed % COASTER.length];
  const hull = loftHull({
    len, beam, depth: 4.2, draft: 3.1, bowRise: 1.6, sternRise: 0.4, sternW: 0.85, keelRise: 0.12,
    bands: [{ d: 0.12, c: '#e8e2d0' }, { d: 0.9, c: pal.hull }, { d: 1.0, c: '#e8e2d0' }],
    base: pal.boot, bottom: pal.boot, inner: '#4a4c50', N: 34
  });
  hull.add(g);
  const mid = hull.floorAt(0), deck = mid.top - 0.05;
  // the main deck plating
  box(g, mid.w * 1.86, 0.1, len * 0.74, tanker ? '#7a3a2e' : '#5a5e62', 0, deck - 0.05, -len * 0.02);
  // forecastle: a raised deck at the bow with a mast and the anchor windlass
  const fz = -len * 0.34, fw = hull.sec(0.8).w * 1.75;
  box(g, fw, 1.4, len * 0.08, pal.hull, 0, deck + 0.7, fz);
  box(g, fw + 0.04, 0.12, len * 0.08, '#c9c4b6', 0, deck + 1.45, fz);
  cyl(g, 0.12, 0.14, 6, '#e8e2d0', 0, deck + 4.4, fz - 1, 0, 0, 0, 6);
  if (tanker) {
    // pipe deck: a fore-and-aft catwalk on legs, the cargo pipes and the manifold amidships
    const cl = len * 0.56, cz = -len * 0.06;
    box(g, 1.0, 0.1, cl, '#d8d4c8', 0, deck + 1.6, cz);
    for (let z = cz - cl / 2; z <= cz + cl / 2; z += 4) cyl(g, 0.06, 0.06, 1.6, '#d8d4c8', 0, deck + 0.8, z, 0, 0, 0, 4);
    for (const x of [-1.8, -1.2, 1.3, 2]) cyl(g, 0.16, 0.16, cl, '#3a3c40', x, deck + 0.35, cz, Math.PI / 2, 0, 0, 6);
    box(g, mid.w * 1.4, 0.9, 1.2, '#3a3c40', 0, deck + 0.5, cz);
    for (let z = cz - cl / 2 + 3; z < cz + cl / 2; z += cl / 6) cyl(g, 0.35, 0.35, 0.5, '#c9ccd0', mid.w * 0.6, deck + 0.3, z);
  } else {
    // cargo hatches: long raised coamings with grey covers; sometimes a few containers or a canvas tarp
    const hl = len * 0.5, hz = -len * 0.07, hw = mid.w * 1.5;
    box(g, hw, 1.4, hl, pal.hull, 0, deck + 0.7, hz);
    const cover = pick(r, ['#6a6e72', '#2f6a8a', '#7a7a6a']);
    for (let k = 0; k < 4; k++) box(g, hw - 0.2, 0.35, hl / 4 - 0.25, cover, 0, deck + 1.55, hz - hl / 2 + hl / 8 + k * hl / 4, 0, 0, 0);
    if (seed % 3 === 2) {
      const cc = ['#b8322b', '#2f6fa8', '#2f7d4f', '#d8a030', '#6a6e72', '#e8e2d0'];
      for (let k = 0; k < 6; k++) for (const x of [-1.3, 1.3]) {
        if (r() < 0.2) continue;
        box(g, 2.44, 2.6, 6, pick(r, cc), x, deck + 3.05, hz - hl / 2 + 3.2 + k * 6.3);
      }
    }
  }
  // the accommodation and wheelhouse at the stern
  const az = len * 0.36, aw = mid.w * 1.7;
  box(g, aw, 2.6, 9, pal.house, 0, deck + 1.3, az);
  box(g, aw * 0.86, 2.5, 7, pal.house, 0, deck + 3.85, az + 0.5);
  box(g, aw * 0.86 + 0.04, 0.12, 7.04, pal.trim, 0, deck + 2.6, az + 0.5);
  // the wheelhouse: a band of dark windows across the front, and bridge wings out to the sides
  box(g, aw * 0.7, 2.3, 4.6, pal.house, 0, deck + 6.25, az - 0.2);
  box(g, aw * 0.7 + 0.04, 1.0, 4.64, '#1e2a32', 0, deck + 6.65, az - 0.2);
  box(g, aw * 1.0, 0.15, 2.2, pal.house, 0, deck + 5.15, az - 1.6);
  box(g, aw * 0.8, 0.18, 5.2, pal.trim, 0, deck + 7.5, az - 0.2);
  // portholes along the accommodation
  for (const sd of [-1, 1]) for (let k = 0; k < 4; k++) {
    part(g, new THREE.CircleGeometry(0.22, 8), '#22303a', sd * (aw / 2 + 0.02), deck + 1.6, az - 3 + k * 2, 0, sd * Math.PI / 2, 0, VC2);
  }
  // the funnel with its company band, and a radar mast with a scanner
  const fz2 = az + 3.2;
  box(g, 1.8, 3.2, 2.2, pal.funnel, 0, deck + 6.6, fz2);
  box(g, 1.84, 0.6, 2.24, '#1b1b1b', 0, deck + 8.0, fz2);
  cyl(g, 0.1, 0.1, 4, '#e8e2d0', 0, deck + 9.5, az - 0.6, 0, 0, 0, 6);
  box(g, 2.2, 0.12, 0.25, '#e8e2d0', 0, deck + 10.6, az - 0.6);
  box(g, 1.6, 0.12, 0.3, '#2b2b2b', 0, deck + 11.6, az - 0.6);
  // railings round the stern, lifebuoys and a flag
  for (const sd of [-1, 1]) box(g, 0.05, 0.9, 9, '#e8e2d0', sd * (aw / 2 + 0.3), deck + 3.05, az);
  for (const sd of [-1, 1]) part(g, new THREE.TorusGeometry(0.35, 0.09, 5, 10), '#e05a20', sd * (aw / 2 + 0.05), deck + 1.6, az + 3.2, 0, Math.PI / 2, 0);
  cyl(g, 0.04, 0.04, 2.6, '#e8e2d0', 0, deck + 1.3, len * 0.49, 0, 0, 0, 4);
  box(g, 0.02, 0.8, 1.3, '#1f6f3a', 0, deck + 2.2, len * 0.49 + 0.66);
  part(g, new THREE.CircleGeometry(0.24, 10), '#d62828', 0.015, deck + 2.2, len * 0.49 + 0.6, 0, Math.PI / 2, 0, VC2);
  // tyres hung as fenders, and the crew
  for (let z = -len * 0.3; z < len * 0.3; z += len / 7) {
    const s = hull.sec(-2 * z / len);
    for (const sd of [-1, 1]) tyre(g, sd * (s.w + 0.1), s.top - 0.5, z);
  }
  person(g, r, aw * 0.45, deck + 5.25, az - 2.2, false, Math.PI / 2);
  if (r() < 0.7) person(g, r, -1.5, deck, -len * 0.25, false, r() * 6);
  mergeStatic(g);
  g.userData = { length: len, beam, kind: 'bulk', type: tanker ? 'tanker' : 'coaster' };
  return g;
}

// ---------------- sand dredger ----------------
// The dredgers that pump sand out of the riverbed all along the Meghna: a rusty steel pontoon with the
// engine and pump under a tin shed, a tall steel ladder (the suction frame) slung over the bow into the
// water, and a long floating pipe on oil drums that carries the sand-water away to a bulkhead or the bank.
export function buildDredger(seed = 0) {
  const r = rnd(seed + 211);
  const g = new THREE.Group();
  const len = 22 + r() * 6, beam = 8 + r() * 1.5;
  const rust = pick(r, ['#6a3a26', '#5a3424', '#7a4430']);
  // the pontoon: a plain box hull riding low, rust streaks on dark paint
  box(g, beam, 1.8, len, '#2b2a28', 0, -0.2, 0);
  box(g, beam + 0.04, 0.5, len + 0.04, rust, 0, 0.45, 0);
  box(g, beam - 0.3, 0.1, len - 0.3, '#4a4440', 0, 0.75, 0);
  // the shed over the engine and the pump: corrugated tin, blue or rusty
  const shedC = pick(r, ['#2f6fa8', '#8a8e92', rust, '#3a7a5a']);
  box(g, beam * 0.7, 2.6, len * 0.45, '#8a8e92', 0, 2.1, len * 0.12);
  const roof = new THREE.CylinderGeometry(beam * 0.55, beam * 0.55, len * 0.5, 10, 1, true, -0.62, 1.24);
  roof.rotateX(-Math.PI / 2);
  part(g, roof, shedC, 0, 3.4 - beam * 0.55 * 0.82 + 0.4, len * 0.12, 0, 0, 0, VC2);
  // a small cabin on the roof for the crew, with laundry on a line
  box(g, 3.2, 1.9, 3.2, '#e8e2d0', -beam * 0.12, 4.35, len * 0.28);
  box(g, 3.6, 0.12, 3.6, shedC, -beam * 0.12, 5.35, len * 0.28);
  for (let k = 0; k < 4; k++) box(g, 0.5, 0.7, 0.03, pick(r, ['#c0392b', '#e8c84a', '#2f6fa8', '#f2efe6', '#2f8f6f']), beam * 0.2, 4.4, len * 0.18 + k * 0.7);
  // the exhaust, black with soot
  cyl(g, 0.18, 0.18, 4, '#1b1b1b', beam * 0.28, 5, len * 0.02, 0, 0, 0, 6);
  // the A-frame gantry at the bow, and the suction ladder sloping from it down into the river
  const bz = -len / 2;
  for (const sd of [-1, 1]) cyl(g, 0.16, 0.2, 7.5, '#c9a030', sd * 1.6, 3.9, bz + 1.4, -0.25, 0, sd * 0.18, 6);
  box(g, 3.8, 0.3, 0.3, '#c9a030', 0, 7.4, bz + 0.5);
  const ladLen = 16;
  const lad = new THREE.Group();
  for (const sd of [-0.7, 0.7]) box(lad, 0.25, 0.35, ladLen, '#c9a030', sd, 0, -ladLen / 2);
  for (let k = 1; k < 8; k++) box(lad, 1.4, 0.12, 0.12, '#c9a030', 0, 0, -k * ladLen / 8);
  cyl(lad, 0.35, 0.35, ladLen, '#3a3c40', 0, -0.4, -ladLen / 2, Math.PI / 2, 0, 0, 8);
  lad.position.set(0, 1.4, bz + 0.5);
  lad.rotation.x = -0.42;
  g.add(lad);
  // cables from the gantry top to the ladder
  for (const sd of [-0.6, 0.6]) {
    const c = new THREE.CylinderGeometry(0.03, 0.03, 11.8, 3);
    part(g, c, '#1b1b1b', sd, 2.77, bz - 3.15, 0.668, 0, 0);
  }
  // the floating discharge pipe: a black pipe on rusty drums, snaking away from the stern to one side
  const side = seed % 2 ? 1 : -1;
  let px = side * beam * 0.3, pz = len / 2, ang = side * 0.5;
  for (let k = 0; k < 9; k++) {
    const segL = 6.5;
    const nx = px + Math.sin(ang) * segL, nz = pz + Math.cos(ang) * segL;
    const c = new THREE.CylinderGeometry(0.32, 0.32, segL, 8);
    c.rotateX(Math.PI / 2);
    part(g, c, '#1b1d20', (px + nx) / 2, 0.45, (pz + nz) / 2, 0, ang, 0);
    for (const sd of [-0.9, 0.9]) cyl(g, 0.4, 0.4, 0.9, k % 2 ? '#8a3a22' : '#2f6fa8', (px + nx) / 2 + Math.cos(ang) * sd, 0.15, (pz + nz) / 2 - Math.sin(ang) * sd, Math.PI / 2, ang, 0, 8);
    px = nx; pz = nz;
    ang += side * (0.12 + r() * 0.15) * (k > 3 ? 1 : -0.5);
  }
  // tyres, crew watching the pump
  for (let z = -len * 0.35; z < len * 0.4; z += len / 4) for (const sd of [-1, 1]) tyre(g, sd * (beam / 2 + 0.1), 0.3, z);
  person(g, r, beam * 0.3, 0.8, -len * 0.2, false, r() * 6);
  if (r() < 0.6) person(g, r, -beam * 0.3, 0.8, len * 0.38, true, r() * 6);
  mergeStatic(g);
  g.userData = { length: len, beam, kind: 'bulk', type: 'dredger' };
  return g;
}

// ---------------- ilish (hilsa) fishing boat ----------------
// The wooden boats that work the Meghna for ilish off Chandpur, Haimchar, Hizla and Bhola: a long, narrow,
// tarred hull with a high upswept bow and stern, a painted band or two, a small diesel at the stern driving a
// long-tail shaft, a low bamboo or tarpaulin shelter aft, and the drift net heaped amidships under its orange
// floats. A crew of four to seven: some haul the net over the side, one steers, the catch goes in a plastic tub.
// opts: { haul: side (-1 or 1) the crew work the net over, or 0 }
const ILISH = [
  { base: '#2a221c', band: '#2f6db0', stripe: '#e8c84a', rim: '#1e1915', inner: '#5a4230' },
  { base: '#33271d', band: '#b8322b', stripe: '#f0e6c8', rim: '#1e1915', inner: '#5f4632' },
  { base: '#2b2a24', band: '#1f8a5b', stripe: '#f2efe6', rim: '#1a1814', inner: '#5a4632' },
  { base: '#3a2c20', band: '#e0a020', stripe: '#b8322b', rim: '#241a12', inner: '#6a4c30' },
  { base: '#24221f', band: '#3a3f8f', stripe: '#e0b040', rim: '#16130f', inner: '#584330' },
  { base: '#4a3826', band: '#5a4632', stripe: '#c8b07a', rim: '#2e2216', inner: '#6b4a2e' }
];
export function buildIlishBoat(seed = 0, opts = {}) {
  const r = rnd(seed + 401);
  const g = new THREE.Group();
  const len = 10.5 + r() * 4, beam = 2.6 + r() * 0.6;
  const pal = ILISH[seed % ILISH.length];
  const hull = loftHull({
    len, beam, depth: 1.1, draft: 0.38, bowRise: 1.75 + r() * 0.4, sternRise: 1.15, keelRise: 0.5,
    bands: [{ d: 0.07, c: pal.rim }, { d: 0.24, c: pal.band }, { d: 0.31, c: pal.stripe }],
    base: pal.base, bottom: '#1a1714', inner: pal.inner
  });
  hull.add(g);
  // plank floor and thwarts
  for (let z = -len * 0.32; z <= len * 0.34; z += 1.1) {
    const f = hull.floorAt(z);
    box(g, f.w * 1.7, 0.06, 1.0, '#7a5c3e', 0, f.y + 0.14, z);
  }
  for (const z of [-len * 0.3, -len * 0.05, len * 0.22]) {
    const f = hull.floorAt(z);
    box(g, f.w * 2.05, 0.08, 0.24, '#4a3220', 0, f.top - 0.1, z);
  }
  // a carved stem post rising from the bow, painted at the tip
  const bs = hull.sec(0.97);
  box(g, 0.1, 0.7, 0.14, pal.rim, 0, bs.top + 0.25, -len * 0.485, -0.35, 0, 0);
  box(g, 0.11, 0.18, 0.15, pal.band, 0, bs.top + 0.55, -len * 0.5, -0.35, 0, 0);
  const mid = hull.floorAt(0);
  // the net, heaped amidships: dark green mesh with its float line of orange and white floats on top
  const heap = new THREE.SphereGeometry(0.8, 9, 5); heap.scale(1.35, 0.42, 1.9);
  part(g, heap, pick(r, ['#4f5d4c', '#5c5a48', '#3f4f48']), 0, mid.y + 0.32, -len * 0.08);
  for (let i = 0; i < 9; i++) {
    part(g, new THREE.SphereGeometry(0.15, 6, 4), i % 3 ? '#f0eee4' : '#e8782a', (r() - 0.5) * 1.6, mid.y + 0.62 + r() * 0.1, -len * 0.08 + (r() - 0.5) * 2.4);
  }
  // the catch: a plastic tub of silver ilish, and a bamboo basket
  const tz = len * 0.12, tub = pick(r, ['#2f6fb6', '#c0392b', '#e8c84a', '#2f8f6f']);
  cyl(g, 0.42, 0.34, 0.5, tub, 0.45, mid.y + 0.42, tz, 0, 0, 0, 10);
  cyl(g, 0.4, 0.4, 0.05, '#c9d2da', 0.45, mid.y + 0.64, tz, 0, 0, 0, 10);
  cyl(g, 0.34, 0.28, 0.42, '#b09060', -0.5, mid.y + 0.38, tz + 0.4, 0, 0, 0, 8);
  // the shelter aft: a low half-tube of bamboo matting or blue tarpaulin
  const shC = r() < 0.5 ? pick(r, ['#2f5f9a', '#3c7a8a', '#2a4f80']) : pick(r, ['#b59a62', '#a88a55', '#9a8050']);
  const sl = len * (0.18 + r() * 0.06), sz = len * 0.27, sf = hull.floorAt(sz), rr = sf.w * 0.95;
  const sg = new THREE.CylinderGeometry(rr, rr, sl, 12, 1, true, -Math.PI / 2, Math.PI);
  sg.rotateX(-Math.PI / 2);
  part(g, sg, shC, 0, sf.top - 0.08, sz, 0, 0, 0, VC2);
  // engine and long-tail shaft at the stern
  const ez = len * 0.42, ef = hull.floorAt(ez);
  box(g, 0.55, 0.45, 0.7, '#3b3f44', 0, ef.y + 0.4, ez - 0.2);
  cyl(g, 0.05, 0.05, 1.2, '#1b1b1b', 0.18, ef.y + 1.0, ez - 0.3, 0, 0, 0, 5);
  cyl(g, 0.045, 0.045, 3.4, '#2b2b2b', 0, ef.top - 0.4, ez + 1.6, Math.PI / 2 + 0.3, 0, 0, 5);
  // a bamboo pole forward with a flag (often the national flag, or a red or green rag), and the lantern hook
  const pz = -len * 0.3, pf = hull.floorAt(pz), ph = 3.4 + r() * 0.8;
  cyl(g, 0.045, 0.06, ph, '#b59a62', 0.35, pf.y + ph / 2, pz, 0, 0, 0, 5);
  const flag = r();
  if (flag < 0.45) {
    box(g, 0.02, 0.5, 0.8, '#1f6f3a', 0.35, pf.y + ph - 0.25, pz + 0.42);
    part(g, new THREE.CircleGeometry(0.14, 10), '#d62828', 0.365, pf.y + ph - 0.25, pz + 0.38, 0, Math.PI / 2, 0, VC2);
  } else box(g, 0.02, 0.45, 0.75, flag < 0.75 ? '#d62828' : flag < 0.9 ? '#1f8a3a' : '#e8c84a', 0.35, pf.y + ph - 0.25, pz + 0.4);
  // the hurricane lantern, hung from the shelter's front edge (lit at night by the fishing module)
  const lampP = new THREE.Vector3(0.2, sf.top + rr * 0.2 - 0.1, sz - sl / 2 - 0.15);
  // the crew: hauling over one side, sitting on the net, and one at the tiller
  const side = opts.haul || (r() < 0.5 ? -1 : 1);
  const nh = 2 + Math.floor(r() * 3);
  for (let i = 0; i < nh; i++) {
    const z = -len * 0.22 + i * 1.1, f = hull.floorAt(z);
    person(g, r, side * f.w * 0.55, f.y + 0.12, z, false, side * -Math.PI / 2 + (r() - 0.5) * 0.4);
  }
  if (r() < 0.7) person(g, r, -side * 0.5, mid.y + 0.4, len * 0.02, true, r() * 6);
  if (r() < 0.5) person(g, r, side * 0.3, sf.y + 0.15, sz, true, Math.PI + (r() - 0.5));
  const hz = len * 0.38, hf = hull.floorAt(hz);
  person(g, r, -0.2, hf.y + 0.12, hz, false, Math.PI * 0.05);
  mergeStatic(g);
  g.userData = { length: len, beam, kind: 'boat', type: 'ilish', lamps: [lampP], haulSide: side };
  return g;
}

// ---------------- small fishing dingi ----------------
// A small, plain rowing boat working near the bank: one man standing in the bow with a jhaki (cast net),
// another rowing at the stern. The net is thrown every few seconds: it opens into a ring on the water and sinks.
export function buildDingi(seed = 0) {
  const r = rnd(seed + 523);
  const g = new THREE.Group();
  const len = 5.4 + r() * 1.8, beam = 1.35 + r() * 0.3;
  const wood = pick(r, ['#5a3d24', '#4a3322', '#6b4a2e', '#3a2a1e']);
  const band = r() < 0.5 ? wood : pick(r, ['#2f6db0', '#b8322b', '#1f8a5b', '#e0a020']);
  const hull = loftHull({
    len, beam, depth: 0.7, draft: 0.22, bowRise: 0.55, sternRise: 0.45, keelRise: 0.6,
    bands: [{ d: 0.05, c: '#2a1e14' }, { d: 0.14, c: band }],
    base: wood, bottom: '#1e1a17', inner: '#6b4a2e', N: 20
  });
  hull.add(g);
  for (let z = -len * 0.25; z <= len * 0.25; z += 0.9) { const f = hull.floorAt(z); box(g, f.w * 1.6, 0.05, 0.8, '#8a6a48', 0, f.y + 0.1, z); }
  const mid = hull.floorAt(0);
  // a basket and a heap of spare net
  cyl(g, 0.25, 0.2, 0.3, '#b09060', 0.25, mid.y + 0.25, 0.3, 0, 0, 0, 7);
  const nh = new THREE.SphereGeometry(0.4, 7, 4); nh.scale(1, 0.4, 1.2);
  part(g, nh, '#6a6e5c', -0.2, mid.y + 0.2, -0.3);
  // the rower at the stern, and the lantern on the stern thwart
  const sz = len * 0.3, sf = hull.floorAt(sz);
  person(g, r, 0, sf.y + 0.1, sz, true, 0);
  const lampP = new THREE.Vector3(-0.3, sf.top + 0.2, sz + 0.5);
  // the thrower standing in the bow, turned toward the water on one side
  const side = r() < 0.5 ? -1 : 1;
  const bz = -len * 0.22, bf = hull.floorAt(bz);
  person(g, r, side * 0.15, bf.y + 0.1, bz, false, side * -Math.PI / 2);
  mergeStatic(g);
  // the jhaki: gathered in his hands as a hanging cone, then thrown into a wide ring that sinks
  const netMat = new THREE.MeshBasicMaterial({ color: '#c8c8b8', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const held = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 8, 1, true), netMat);
  held.position.set(side * 0.55, bf.y + 0.75, bz);
  held.userData.keep = true;
  g.add(held);
  const ringG = new THREE.RingGeometry(0.15, 1, 18, 1);
  ringG.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringG, netMat);
  ring.userData.keep = true;
  ring.visible = false;
  g.add(ring);
  const ph = r() * 9;
  g.userData = {
    length: len, beam, kind: 'boat', type: 'dingi', lamps: [lampP],
    anim: (t) => {
      // a 9 second cycle: hold, throw (the ring opens out in a second), let it sink, haul it back
      const k = (t + ph) % 9;
      held.visible = k < 3.4 || k > 7.6;
      ring.visible = k >= 3.4 && k < 7.6;
      if (ring.visible) {
        const open = Math.min(1, (k - 3.4) / 0.9), sink = Math.max(0, k - 4.6) / 3;
        ring.scale.setScalar(0.4 + 2.6 * (1 - Math.pow(1 - open, 3)) * (1 - sink * 0.35));
        ring.position.set(side * (1.6 + 2.6 * open), 0.06 - sink * 0.5, bz);
        ring.position.y += (1 - open) * 1.2;
      }
    }
  };
  return g;
}

// ---------------- bhesal jal (lift net) ----------------
// A square net hung from two crossed, bent bamboos at the tip of a long boom, worked from a bamboo platform
// at the water's edge: the boom is lowered until the net lies under the water, then levered up with the fish.
// Bank side is +x (the net reaches out toward -x). The boom pivots; userData.anim(t) works it.
let liftTex = null;
function netTexture() {
  if (liftTex) return liftTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(225,225,210,0.9)';
  x.lineWidth = 2;
  for (let i = 0; i <= 64; i += 8) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 64); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(64, i); x.stroke(); }
  liftTex = new THREE.CanvasTexture(c);
  liftTex.wrapS = liftTex.wrapT = THREE.RepeatWrapping;
  liftTex.repeat.set(6, 6);
  return liftTex;
}
export function buildLiftNet(seed = 0) {
  const r = rnd(seed + 617);
  const g = new THREE.Group();
  const bam = '#b59a62';
  // the platform on stilts at the edge, with a little thatched shelter
  for (const [x, z] of [[0, -1.2], [0, 1.2], [2.6, -1.2], [2.6, 1.2]]) cyl(g, 0.07, 0.07, 3.2, bam, x, 0.4, z, 0, 0, 0, 5);
  box(g, 3, 0.1, 2.8, '#9a8050', 1.3, 1.6, 0);
  if (r() < 0.6) {
    for (const z of [-1.1, 1.1]) for (const x of [0.4, 2.4]) cyl(g, 0.05, 0.05, 1.6, bam, x, 2.4, z, 0, 0, 0, 4);
    const roof = new THREE.ConeGeometry(2.2, 1.1, 4, 1, true); roof.rotateY(Math.PI / 4);
    part(g, roof, '#a08a5a', 1.4, 3.7, 0, 0, 0, 0, VC2);
  }
  person(g, r, 0.4, 1.65, 0.6, r() < 0.5, -Math.PI / 2);
  mergeStatic(g);
  // the boom with its counterweight end on the platform, and the crossed bamboos holding the net
  const L = 10 + r() * 4, S = 5 + r() * 2;
  const boom = new THREE.Group();
  cyl(boom, 0.07, 0.1, L + 3, bam, -(L - 3) / 2, 0, 0, 0, 0, Math.PI / 2, 5);
  box(boom, 0.4, 0.4, 0.4, '#6a5a4a', 2.6, 0, 0);
  const tip = new THREE.Group(), frame = new THREE.Group();
  // two bamboos bent into arches from corner to corner, crossing at the top where the boom holds them
  const H = S * 0.38;
  for (const k of [-1, 1]) {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-S / 2, 0, -k * S / 2), new THREE.Vector3(0, H * 2, 0), new THREE.Vector3(S / 2, 0, k * S / 2));
    part(frame, new THREE.TubeGeometry(c, 12, 0.05, 4), bam);
  }
  frame.position.y = -H;
  tip.add(frame);
  // the net, tied at the four corners and sagging in the middle
  const ng = new THREE.PlaneGeometry(S, S, 6, 6);
  const p = ng.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (S / 2), y = p.getY(i) / (S / 2); p.setZ(i, -(1 - x * x) * (1 - y * y) * S * 0.18 - (1 - (1 - x * x) * (1 - y * y)) * 0.02); }
  ng.rotateX(-Math.PI / 2);
  const net = new THREE.Mesh(ng, new THREE.MeshBasicMaterial({ map: netTexture(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, color: '#d8d4c4' }));
  frame.add(net);
  tip.position.x = -L;
  boom.add(tip);
  mergeStatic(tip);
  boom.position.set(1.4, 2.2, 0);
  boom.userData.keep = true;
  tip.userData.keep = true;
  g.add(boom);
  const ph = r() * 30, per = 24 + r() * 12;
  g.userData = {
    kind: 'liftnet', reach: L,
    anim: (t) => {
      // down in the water most of the time, then levered up, held a moment to shake out the fish, and lowered
      const k = (t + ph) % per, up = k < 4 ? k / 4 : k < 8 ? 1 : k < 12 ? 1 - (k - 8) / 4 : 0;
      const e = up * up * (3 - 2 * up);
      boom.rotation.z = 0.05 - e * 0.27;          // the net down under the water, then raised clear of it
      tip.rotation.z = -boom.rotation.z;          // the net hangs level from the tip
    }
  };
  return g;
}
