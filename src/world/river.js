import * as THREE from 'three';
import { rng } from '../core/rng.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundTex, frondTex, hyacinthTex, treeLineTex, cityLineTex, shoreFoamTex, foliageTex } from './textures.js';
import { buildTowns } from './city.js';
import { mergeStatic } from './merge.js';
import { Plumes } from './smoke.js';
import { buildCrowd } from './people.js';
import { RIVERS } from '../data/rivers.js';

// The river for one leg. Distance along the leg is s (metres); the world z is -s.
// The centreline and width come from the real river (src/data/rivers.js, built from OpenStreetMap by
// tools/osm/build-rivers.mjs). A leg without map data falls back to a sum of sine waves and a width table.

function lerpTable(table, u) {
  if (u <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (u <= table[i][0]) {
      const [a, va] = table[i - 1], [b, vb] = table[i];
      const k = (u - a) / (b - a);
      const sk = k * k * (3 - 2 * k);
      return va + (vb - va) * sk;
    }
  }
  return table[table.length - 1][1];
}

function bendX(bends, s) {
  let x = 0;
  for (const [a, w, p] of bends) x += a * (Math.sin((2 * Math.PI * s) / w + p) - Math.sin(p));
  return x;
}

export { rng };

export class River {
  constructor(leg) {
    this.leg = leg;
    this.L = leg.length;
    this.path = RIVERS[leg.path || leg.id] || null;
    this.chars = leg.chars.map((c) => {
      const s = c.at * this.L;
      return { s, x: this.center(s) + c.side * this.width(s), len: c.len, wid: c.wid, ang: this.dir(s) };
    });
  }

  u(s) { return s / this.L; }
  // bends fade out near both ghats, so the river runs straight past the pontoons.
  // s is measured from the start of a stretch of river L metres long.
  fade(s, L = this.L) {
    const sm = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
    return sm((s - 120) / 450) * (1 - sm((s - (L - 650)) / 520));
  }
  // smooth (Catmull-Rom) lookup in a table sampled every path.step metres
  sampleRow(row, s) {
    const P = this.path, f = (s - P.start) / P.step, n = row.length;
    const i = Math.max(0, Math.min(n - 2, Math.floor(f))), t = Math.max(0, Math.min(1, f - i));
    const p0 = row[Math.max(0, i - 1)], p1 = row[i], p2 = row[i + 1], p3 = row[Math.min(n - 1, i + 2)];
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
  }
  // the real river shape when there is map data for the leg. Otherwise sine-wave bends: a voyage made of
  // several legs (see joinLegs) keeps each leg's own bends, and the river runs straight past the ghat
  // between two legs, as it does past the ghats at either end
  center(s) {
    if (this.path) return this.sampleRow(this.path.x, s);
    if (!this.leg.segments) return bendX(this.leg.bends, s) * this.fade(s);
    let x = 0;
    for (const g of this.leg.segments) {
      const ls = s - g.s0;
      if (ls > -200 && ls < g.L + 200) x += bendX(g.bends, ls) * this.fade(ls, g.L);
    }
    return x;
  }
  slope(s) { return (this.center(s + 1) - this.center(s - 1)) / 2; }
  dir(s) { return Math.atan(this.slope(s)); }
  width(s) { return this.path ? this.sampleRow(this.path.w, s) : lerpTable(this.leg.width, this.u(s)); }
  // the river's current (m/s, flowing downstream): gentle on the Buriganga, strong on the Meghna, slack
  // near the banks and in the lee of Chandpur ghat (it lies in the mouth of the Dakatia, out of the main stream)
  current(s, x) {
    const u = this.u(s);
    const lee = 1 - 0.65 * Math.min(1, Math.max(0, (s - (this.L - 700)) / 450));
    const flow = this.leg.current ? lerpTable(this.leg.current, u) : 0.35 + 0.6 * Math.min(1, Math.max(0, (u - 0.5) / 0.35));
    const base = flow * lee;
    const lat = Math.min(1, Math.abs(x - this.center(s)) / (this.width(s) / 2));
    return base * (1 - 0.7 * lat * lat);
  }
  // stormK (0..1) is set by the game while a kalbaishakhi storm passes: steep, short waves
  waves(s) { return lerpTable(this.leg.waves, this.u(s)) + (this.stormK || 0) * 1.1; }
  zone(s) {
    const u = this.u(s);
    for (const [to, id] of this.leg.zones) if (u < to) return id;
    return this.leg.zones[this.leg.zones.length - 1][1];
  }
  // position of a point given s and offset from the centreline (perpendicular approx.)
  point(s, off) { return { x: this.center(s) + off, z: -s }; }
  edge(s, side) { return this.center(s) + side * this.width(s) / 2; }

  // how far a point is inside a char. returns 0 outside, >1 deep inside the sand, 0..1 in the shallows ring
  charDepth(x, s) {
    let best = 0, hit = null;
    for (const c of this.chars) {
      const dz = (s - c.s), dx = (x - c.x);
      const ca = Math.cos(c.ang), sa = Math.sin(c.ang);
      // rotate into char space (length along the river direction)
      const along = dz * ca + dx * sa;
      const across = -dz * sa + dx * ca;
      const e = Math.sqrt((along / (c.len / 2)) ** 2 + (across / (c.wid / 2)) ** 2);
      // e < 1 sand, 1..1.7 shallows
      const v = e < 1 ? 1 + (1 - e) : e < 1.7 ? (1.7 - e) / 0.7 : 0;
      if (v > best) { best = v; hit = { c, e, along, across, ca, sa }; }
    }
    return { v: best, hit };
  }

  // which town (built-up area) covers s on this bank, if any
  town(s, side) {
    for (const t of this.leg.towns || []) if (t.side === side && s >= t.from * this.L && s <= t.to * this.L) return t;
    return null;
  }

  build(scene, quality, avoid = []) {
    const group = new THREE.Group();
    scene.add(group);
    this.group = group;
    this.quality = quality;
    group.add(this.buildBank(1), this.buildBank(-1));
    group.add(this.buildShore(1), this.buildShore(-1));
    for (const c of this.chars) group.add(this.buildChar(c));
    this.buildScenery(group, quality, avoid);
    this.buildHorizon(group, quality);
    return group;
  }

  // swap far scenery chunks to simple shapes, or hide them; called a few times a second
  updateLOD(cx, cz) {
    for (const L of this.lods || []) {
      const d = Math.hypot(L.x - cx, L.z - cz);
      L.im.visible = d < L.far;
      if (L.lo) {
        const g = d > L.loAt ? L.lo : L.hi;
        if (L.im.geometry !== g) L.im.geometry = g;
      }
    }
  }

  setNight(n) {
    if (this.citySetNight) this.citySetNight(n);
    if (this.skylineMat) this.skylineMat.emissiveIntensity = n * 1.1;
    if (this.kilnGlow) this.kilnGlow.color.set(n > 0.3 ? '#ff7a2a' : '#3a2a20');
  }

  buildBank(side) {
    const sMin = -900, sMax = this.L + 900, step = 12;
    // distance from the water's edge, height, colour (rural) and colour (town)
    const prof = [
      [-16, -2.8, '#2f3329', '#2f3329'], [-3, -0.6, '#4a4334', '#55524a'], [0, -0.25, '#4a4030', '#77746a'],
      [3, 0.25, '#6b5c41', '#8a877c'], [7, 0.7, '#7f6f50', '#7d786c'], [11, 1.1, '#77764a', '#6f6656'],
      [16, 1.4, '#5f7b34', '#6a6152'], [30, 1.7, '#58782f', '#66604f'], [45, 1.9, '#5b7d32', '#6a6150'],
      [90, 2.1, '#56772f', '#5f6a3a'], [160, 2.4, '#517131', '#56702f'], [300, 2.8, '#5a7a36', '#5a7a36'],
      [600, 3.5, '#5f7740', '#5f7740'], [1800, 12, '#6a7a58', '#6a7a58']
    ];
    const pos = [], col = [], uv = [], idx = [];
    const c = new THREE.Color(), c2 = new THREE.Color();
    const r = rng(side > 0 ? 11 : 23);
    let rows = 0;
    for (let s = sMin; s <= sMax; s += step, rows++) {
      const w = this.width(s) / 2, cx = this.center(s);
      const wob = Math.sin(s * 0.013 + side) * 4 + Math.sin(s * 0.051) * 2;
      const town = this.town(s, side);
      // blend into town colours near the ends of a town
      let tk = 0;
      if (town) tk = Math.min(1, Math.min(s - town.from * this.L, town.to * this.L - s) / 60 + 0.2);
      for (const [d, h, rural, urban] of prof) {
        const dd = d + (d > 10 ? wob : wob * 0.5);
        const x = cx + side * (w + dd);
        pos.push(x, h + (d > 10 ? (r() - 0.5) * 0.4 : 0), -s);
        c.set(rural); c2.set(urban); c.lerp(c2, tk);
        const v = 0.9 + r() * 0.2;
        col.push(c.r * v, c.g * v, c.b * v);
        uv.push(x / 9, s / 9);
      }
    }
    const n = prof.length;
    for (let i = 0; i < rows - 1; i++) {
      for (let j = 0; j < n - 1; j++) {
        const a = i * n + j, b = a + 1, d = a + n, e = d + 1;
        if (side > 0) idx.push(a, d, b, b, d, e);
        else idx.push(a, b, d, b, e, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    if (g.attributes.normal.getY(n * 2 + 5) < 0) { // make sure the land faces up
      const ix = g.index.array;
      for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
      g.computeVertexNormals();
    }
    // both faces: the water's mirror camera looks up at the banks from below the water, and with only the top
    // face drawn the land vanished there, leaving the trees' reflections hanging as dark scraps on the water
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: groundTex(), roughness: 1, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    return m;
  }

  // The water lapping at the bank: a thin band of dirty foam along the waterline that washes in and out.
  // One long strip per bank; the game slides its texture (see updateShore), so it costs nothing per vertex.
  buildShore(side) {
    const pos = [], uv = [], idx = [];
    let along = 0, prev = null;
    for (let s = -900; s <= this.L + 900; s += 12) {
      const w = this.width(s) / 2, cx = this.center(s);
      // the bank meets the water about 1.5 m from its edge (see buildBank); the band reaches 4 m out
      const wob = Math.sin(s * 0.013 + side) * 2 + Math.sin(s * 0.051);
      const xIn = cx + side * (w + 2.4 + wob), xOut = cx + side * (w - 3.2 + wob);
      if (prev) along += Math.hypot(xIn - prev, 12);
      prev = xIn;
      pos.push(xIn, 0.06, -s, xOut, 0.06, -s);
      uv.push(along / 22, 1, along / 22, 0);   // the top of the foam image (its waterline edge) on the bank side
    }
    for (let i = 0; i < pos.length / 6 - 1; i++) {
      const a = i * 2;
      if (side > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    if (!this.shoreMat) {
      const map = shoreFoamTex().clone();
      map.needsUpdate = true;
      this.shoreMat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, opacity: 0.7 });
    }
    const m = new THREE.Mesh(g, this.shoreMat);
    m.layers.set(1);
    m.renderOrder = 1;
    return m;
  }

  // wash the shore foam in and out (t: seconds), dimmer at night
  updateShore(t, night) {
    const M = this.shoreMat;
    if (!M) return;
    M.map.offset.set(t * 0.01, Math.sin(t * 0.9) * 0.08 + Math.sin(t * 0.37) * 0.05);
    M.opacity = 0.7 * (1 - night * 0.75);
  }

  // The horizon: rows of distant trees across the fields (and the skyline of the city behind Dhaka's
  // riverfront), drawn as long upright strips that follow the banks. They give the far view the
  // unbroken dark tree line you see from a launch, at very little cost.
  buildHorizon(group, quality) {
    const rows = quality === 'low' ? [460] : quality === 'medium' ? [380, 720] : [360, 640, 1000];
    const treeMat = solidFar(new THREE.MeshLambertMaterial({ map: treeLineTex(), alphaTest: 0.5, side: THREE.DoubleSide }), 700);
    const cl = cityLineTex();
    const cityMat = new THREE.MeshLambertMaterial({ map: cl.map, emissiveMap: cl.emissive, emissive: '#ffffff', emissiveIntensity: 0, alphaTest: 0.5, side: THREE.DoubleSide });
    this.skylineMat = cityMat;
    const gy = (d) => d <= 600 ? groundAt(d) : 3.5 + (Math.min(d, 1800) - 600) / 1200 * 8.5;
    const bigCity = (s, side) => {
      const t = this.town(s, side);
      return t && (t.kind === 'oldDhaka' || t.kind === 'keraniganj');
    };
    const step = 16;
    for (const side of [-1, 1]) {
      rows.forEach((d, ri) => {
        let run = null;
        const flush = () => {
          if (!run || run.pos.length < 12) { run = null; return; }
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.Float32BufferAttribute(run.pos, 3));
          g.setAttribute('uv', new THREE.Float32BufferAttribute(run.uv, 2));
          const idx = [];
          for (let i = 0; i < run.pos.length / 6 - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
          g.setIndex(idx);
          g.computeVertexNormals();
          const m = new THREE.Mesh(g, run.city ? cityMat : treeMat);
          group.add(m);
          run = null;
        };
        let u = ri * 0.37;
        for (let s = -900; s <= this.L + 900; s += step) {
          const city = bigCity(s, side);
          const chunk = Math.floor(s / 500);
          if (run && (run.city !== city || run.chunk !== chunk)) {
            // close this strip; the next one starts at the same point so there is no gap
            const keep = [run.pos.slice(-6), run.uv.slice(-4)];
            const wasCity = run.city;
            flush();
            if (wasCity === city) run = { city, chunk, pos: keep[0], uv: keep[1] };
          }
          if (!run) run = { city, chunk, pos: [], uv: [] };
          const w = this.width(s) / 2, cx = this.center(s);
          const dd = d + Math.sin(s * 0.004 + ri * 2 + side) * 60;
          const x = cx + side * (w + dd), y0 = gy(dd) - 1.5;
          const h = city ? 38 + 26 * (0.5 + 0.5 * Math.sin(s * 0.0031 + ri)) : 17 + 6 * Math.sin(s * 0.0023 + ri * 1.7 + side) + 3 * Math.sin(s * 0.011);
          u += step / (city ? 120 : 70);
          run.pos.push(x, y0, -s, x, y0 + h, -s);
          run.uv.push(u, 0, u, 1);
        }
        flush();
      });
    }
  }

  buildChar(c) {
    const g = new THREE.Group();
    const tex = groundTex();
    const sand = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: '#e0cc9c', map: tex, roughness: 1 }));
    sand.rotation.x = -Math.PI / 2;
    sand.scale.set(c.wid / 2, c.len / 2, 1);
    sand.position.y = 0.35;
    const wet = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: '#a08a62', roughness: 0.6 }));
    wet.rotation.x = -Math.PI / 2;
    wet.scale.set(c.wid / 2 * 1.12, c.len / 2 * 1.12, 1);
    wet.position.y = 0.12;
    const shallow = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: '#c8b48a', transparent: true, opacity: 0.3, depthWrite: false }));
    shallow.rotation.x = -Math.PI / 2;
    shallow.scale.set(c.wid / 2 * 1.7, c.len / 2 * 1.7, 1);
    shallow.position.y = 0.06;
    shallow.layers.set(1);
    sand.receiveShadow = wet.receiveShadow = true;
    g.add(shallow, wet, sand);
    // kash grass with white plumes on the char
    const r = rng(Math.floor(c.s));
    // clumps of kash: tall grass blades with feathery white plumes (crossed upright sprites)
    const N = 150;
    const tufts = new THREE.InstancedMesh(kashGeo(), kashMat(), N);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), sv = new THREE.Vector3(), pv = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.78;
      const k = 0.7 + r() * 0.7;
      q.setFromAxisAngle(Y, r() * 3);
      m.compose(pv.set(Math.cos(a) * d * c.wid / 2, 0.3, Math.sin(a) * d * c.len / 2), q, sv.set(k, k * (0.8 + r() * 0.4), k));
      tufts.setMatrixAt(i, m);
    }
    g.add(tufts);
    g.position.set(c.x, 0, -c.s);
    g.rotation.y = -c.ang;
    return g;
  }

  // trees, palms, bamboo, paddy fields, villages, towns, brick kilns, mosques, hyacinth and fishing stakes
  buildScenery(group, quality, avoid) {
    const r = rng(1234);
    const low = quality === 'low';
    const shadows = !low;
    const place = (s, side, d) => ({ x: this.center(s) + side * (this.width(s) / 2 + d), z: -s });
    const onLine = (a, s, side, d) => {
      const P = place(s, side, d), l = a.line;
      const dx = P.x - l.cx, ds = s - l.s;
      // distance across the line, and along it
      const across = Math.abs(-dx * Math.sin(l.th) - ds * Math.cos(l.th));
      const along = Math.abs(dx * Math.cos(l.th) - ds * Math.sin(l.th));
      return across < l.w && along < l.len;
    };
    const free = (s, side, d = 0) => !avoid.some((a) => a.line ? onLine(a, s, side, d) : (a.side === side || a.side === 0) && s > a.s0 && s < a.s1 && (a.d === undefined || d < a.d));
    this.free = free;

    // Instanced scenery is split into 500 m chunks along the river, so the parts
    // behind the camera or out of view are skipped when drawing.
    const kinds = [];
    const mk = (geo, mat, n, cast = false) => {
      const k = { geo, mat, cast: cast && shadows, receive: shadows, cap: n, items: [], layer: 0 };
      kinds.push(k);
      return k;
    };
    const push = (k, x, y, z, sx, sy, sz, rot = 0, color) => {
      if (k.items.length >= k.cap) return false;
      k.items.push([x, y, z, sx, sy, sz, rot, color]);
      return true;
    };
    this.lods = [];
    const finishKinds = () => {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
      const Y = new THREE.Vector3(0, 1, 0);
      for (const k of kinds) {
        const chunks = new Map();
        for (const it of k.items) {
          const c = Math.floor(-it[2] / 500);
          if (!chunks.has(c)) chunks.set(c, []);
          chunks.get(c).push(it);
        }
        for (const list of chunks.values()) {
          const im = new THREE.InstancedMesh(k.geo, k.mat, list.length);
          list.forEach(([x, y, z, sx, sy, sz, rot, color], i) => {
            q.setFromAxisAngle(Y, rot);
            m.compose(p.set(x, y, z), q, sc.set(sx, sy, sz));
            im.setMatrixAt(i, m);
            if (color) im.setColorAt(i, col.set(color));
          });
          im.castShadow = k.cast; im.receiveShadow = k.receive;
          im.layers.set(k.layer);
          im.computeBoundingSphere();
          group.add(im);
          // level of detail: far chunks swap to a simpler shape (k.lo) or are not drawn at all (k.far)
          if (k.lo || k.far) {
            let cx = 0, cz = 0;
            for (const it of list) { cx += it[0]; cz += it[2]; }
            this.lods.push({ im, x: cx / list.length, z: cz / list.length, hi: k.geo, lo: k.lo, loAt: k.loAt || 650, far: k.far || Infinity });
          }
        }
      }
    };

    // counts were set for a 2.6 km river; scale them with the length of this one
    const lenK = (this.L + 1800) / 4400;
    const N = (low ? 0.45 : 1) * lenK;
    // --- geometry ---
    // coconut palm: a curved trunk (unit height, leaning +x) and a crown of drooping fronds
    const trunkParts = [];
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4;
      const c = new THREE.CylinderGeometry(0.022 - t1 * 0.006, 0.026 - t0 * 0.006, 0.26, 6);
      const lean = (t) => 0.15 * t * t;
      const ang = Math.atan2(lean(t1) - lean(t0), 0.25);
      c.rotateZ(-ang);
      c.translate((lean(t0) + lean(t1)) / 2, (t0 + t1) / 2, 0);
      trunkParts.push(c);
    }
    const palmTrunkGeo = mergeGeometries(trunkParts);
    const fronds = [];
    for (let i = 0; i < 9; i++) {
      const f = new THREE.PlaneGeometry(1.3, 5, 1, 5);
      const pa = f.attributes.position;
      for (let k = 0; k < pa.count; k++) {
        const y = pa.getY(k) + 2.5;            // 0..5 along the frond
        pa.setXYZ(k, pa.getX(k) * (1 - y / 7), y * 0.95, -0.12 * y * y + 0.18 * y);
      }
      // lay it out: frond tips droop down and away from the crown
      f.rotateX(-Math.PI / 2 + 0.55);
      f.rotateY((i / 9) * Math.PI * 2 + (i % 2) * 0.2);
      fronds.push(f);
    }
    const palmCrownGeo = mergeGeometries(fronds);
    palmCrownGeo.computeVertexNormals();
    const frondMat = solidFar(new THREE.MeshStandardMaterial({ map: frondTex(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9 }), 90);

    // broadleaf tree: lumpy canopy of a few blobs, darker underneath
    const blobs = [];
    const br = rng(77);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.IcosahedronGeometry(0.62 + br() * 0.25, 1);
      b.translate((br() - 0.5) * 0.9, (br() - 0.3) * 0.5, (br() - 0.5) * 0.9);
      blobs.push(b);
    }
    const canopyGeo = mergeGeometries(blobs);
    {
      const pa = canopyGeo.attributes.position, cols = [];
      const nr = rng(5);
      for (let k = 0; k < pa.count; k++) {
        const y = pa.getY(k);
        const s = 1 + (nr() - 0.5) * 0.18;
        pa.setXYZ(k, pa.getX(k) * s, y * s, pa.getZ(k) * s);
        const v = 0.55 + Math.max(0, Math.min(1, (y + 0.4) / 1.2)) * 0.5;
        cols.push(v, v, v);
      }
      canopyGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      canopyGeo.computeVertexNormals();
    }
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1, 5); trunkGeo.translate(0, 0.5, 0);
    // bamboo clump (bansh jhar): a fan of thin culms splaying out from the base, each topped by a
    // drooping plume of leaves, so the clump reads as a tall, feathery, arching mass, not a cone
    const culms = [];
    {
      const br2 = rng(91);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + br2() * 0.5, lean = 0.18 + br2() * 0.22;
        const c = new THREE.CylinderGeometry(0.012, 0.03, 1, 4); c.translate(0, 0.5, 0);
        c.rotateZ(lean); c.rotateY(a);
        culms.push(c.toNonIndexed());
        // the leafy plume along the upper part of the culm, bending outward
        const f = new THREE.IcosahedronGeometry(0.2, 1).toNonIndexed();
        f.scale(1.3, 1.5, 1.3);
        f.translate(Math.sin(lean) * 0.85, 0.74 + br2() * 0.1, 0);
        f.rotateY(a);
        culms.push(f);
      }
    }
    const bambooGeo = mergeGeometries(culms);
    bambooGeo.computeVertexNormals();
    // house: walls + roof in one instanced pair
    const wallGeo = new THREE.BoxGeometry(1, 1, 1); wallGeo.translate(0, 0.5, 0);
    const roofGeo = new THREE.CylinderGeometry(0.75, 0.75, 1, 3); roofGeo.rotateY(Math.PI / 2); roofGeo.rotateZ(Math.PI / 2); roofGeo.translate(0, 0.35, 0);
    const fieldGeo = new THREE.BoxGeometry(1, 0.15, 1);

    // leafy crowns with ragged edges (not on Low: drawing both faces with holes costs more on old phones)
    const fol = low ? null : foliageTex().clone();
    if (fol) { fol.needsUpdate = true; fol.repeat.set(3, 2); }
    const palmTrunk = mk(palmTrunkGeo, new THREE.MeshStandardMaterial({ color: '#7a6a55', roughness: 1 }), Math.floor(1100 * N), true);
    const palmCrown = mk(palmCrownGeo, frondMat, Math.floor(1100 * N), true);
    const trunks = mk(trunkGeo, new THREE.MeshStandardMaterial({ color: '#4f4234', roughness: 1 }), Math.floor(2600 * N), true);
    // ragged edges (alpha test, both faces) only on High: on a phone's GPU cutting holes in every crown is
    // costly, so Medium paints the same leaves onto solid crowns
    const ragged = quality === 'high' ? { alphaTest: 0.5, side: THREE.DoubleSide } : {};
    const canopy = mk(canopyGeo, solidFar(new THREE.MeshStandardMaterial(fol
      ? { vertexColors: true, roughness: 1, map: fol, ...ragged }
      : { vertexColors: true, roughness: 1 })), Math.floor(2600 * N), true);
    const bamboo = mk(bambooGeo, solidFar(new THREE.MeshStandardMaterial(fol
      ? { color: '#ffffff', roughness: 1, map: fol, ...ragged }
      : { color: '#ffffff', roughness: 1, flatShading: true })), Math.floor(700 * N), true);
    const walls = mk(wallGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 }), Math.floor(1900 * N), true);
    const roofs = mk(roofGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, metalness: 0.35 }), Math.floor(650 * N), true);
    const fields = mk(fieldGeo, new THREE.MeshStandardMaterial({ color: '#ffffff', map: groundTex(), roughness: 1 }), Math.floor(260 * N));
    const chim = mk(new THREE.CylinderGeometry(0.42, 1, 1, 10).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#8e4630', roughness: 1 }), Math.floor(160 * lenK), true);
    const smoke = mk(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#77736c', transparent: true, opacity: 0.22, depthWrite: false, roughness: 1 }), Math.floor(200 * lenK));
    smoke.receive = false;
    const cows = mk(cowGeo(), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }), Math.floor(900 * lenK), true);
    const posts = mk(new THREE.CylinderGeometry(0.09, 0.11, 1, 5).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#8a7a52', roughness: 1 }), Math.floor(1800 * lenK));
    this.kilnSmoke = [];
    this.kilnGlow = new THREE.MeshBasicMaterial({ color: '#3a2a20' });
    const kilnFire = mk(new THREE.BoxGeometry(1, 1, 1), this.kilnGlow, Math.floor(160 * lenK));
    // village mosques: a white hall with a small onion dome and a slim minaret
    const domeGeo = new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
    domeGeo.scale(1, 1.25, 1);
    const finial = new THREE.ConeGeometry(0.12, 0.9, 5); finial.translate(0, 1.6, 0);
    const domes = mk(mergeGeometries([domeGeo.toNonIndexed(), finial.toNonIndexed()]), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6 }), Math.floor(80 * lenK), true);
    const minarets = mk(new THREE.CylinderGeometry(0.5, 0.6, 1, 8).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#f1eee4', roughness: 0.8 }), Math.floor(80 * lenK), true);
    // eroded banks: trees that have fallen into the river with their roots in the air
    const fallenGeo = mergeGeometries([
      new THREE.CylinderGeometry(0.16, 0.26, 1, 5).translate(0, 0.5, 0).toNonIndexed(),
      new THREE.IcosahedronGeometry(0.42, 0).scale(1, 0.4, 1)   // the root plate (non-indexed already)
    ]);
    fallenGeo.rotateZ(Math.PI / 2 - 0.12);    // lying across, top toward the water (-x)
    const fallen = mk(fallenGeo, new THREE.MeshStandardMaterial({ color: '#5a4a38', roughness: 1 }), Math.floor(120 * lenK), true);
    const bathers = [];
    this.mosques = [];
    this.spots = { ghat: [], mosque: [], erode: [] };   // for testing    // people at the bathing ghats, made into one crowd at the end

    const greens = ['#3a6328', '#456f2b', '#2f5523', '#4f7531', '#28481f', '#5a7f36', '#3d5a2a', '#4a6a34'];
    const palmGreens = ['#5d8a35', '#6b9640', '#4f7a2c', '#78a04a'];
    const wallsC = ['#c9b48a', '#a88b63', '#d8cdb3', '#7a8f9e', '#b0b8ae', '#c97f5a', '#d9c06a', '#8fb3a0'];
    const roofC = ['#9aa3a8', '#7f8a90', '#a8562f', '#6f7a80', '#a7a28f', '#8b4a33'];
    const fieldC = ['#7fa83a', '#8fae45', '#6e9532', '#b2a957', '#64892e', '#9a8f5a', '#7d9a4a'];

    // --- towns: water tanks on the roofs (the buildings themselves come from city.js) ---
    const tanks = mk(new THREE.CylinderGeometry(0.7, 0.7, 1.4, 6).translate(0, 0.7, 0), new THREE.MeshStandardMaterial({ color: '#1d1d1f', roughness: 0.6 }), Math.floor(3500 * N * 1.6));
    // far away, trees are a single low blob and a plain trunk; small things are not drawn at all
    {
      const lo = new THREE.IcosahedronGeometry(0.95, 0).toNonIndexed();
      lo.scale(1.1, 0.9, 1.1);
      const cols = [];
      for (let i = 0; i < lo.attributes.position.count; i++) { const v = 0.6 + Math.max(0, Math.min(1, (lo.attributes.position.getY(i) + 0.4) / 1.2)) * 0.45; cols.push(v, v, v); }
      lo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      lo.computeVertexNormals();
      canopy.lo = lo;
      const pt = new THREE.CylinderGeometry(0.018, 0.026, 1, 4, 1, true); pt.translate(0.06, 0.5, 0);
      palmTrunk.lo = pt;
      trunks.lo = new THREE.CylinderGeometry(0.16, 0.26, 1, 4, 1, true).translate(0, 0.5, 0);
      for (const k of [cows, posts, fallen]) k.far = 1100;
      tanks.far = 800;
      // tree shadows on the banks cost a lot (whole stretches of trees drawn again); only on High
      if (quality !== 'high') for (const k of [palmTrunk, palmCrown, trunks, canopy, bamboo]) k.cast = false;
      // (Medium and Low switch to the simple crowns sooner: there are more trees now, and phones feel it)
      canopy.loAt = trunks.loAt = palmTrunk.loAt = quality === 'high' ? 750 : 380;
      palmCrown.far = palmTrunk.far = 2600;
    }

    const sStep = low ? 6 : 3.4;
    for (let s = -900; s < this.L + 900; s += sStep) {
      for (const side of [-1, 1]) {
        const town = this.town(s, side);
        if (town) {
          // a few trees between the buildings
          if (r() < 0.03) {
            const d = 20 + r() * town.depth, P = place(s, side, d);
            if (free(s, side, d)) {
              const k = 3 + r() * 3;
              push(trunks, P.x, groundAt(d), P.z, k * 0.5, k * 0.9, k * 0.5, 0);
              push(canopy, P.x, groundAt(d) + k * 1.2, P.z, k, k * 0.8, k, r() * 6, greens[Math.floor(r() * greens.length)]);
            }
          }
          continue;
        }
        // the village groves: a dense belt of mango, jackfruit and rain trees just back from the bank, in
        // clusters with gaps, so from the river the shore is the unbroken dark green wall it really is
        {
          const grove = 0.5 + 0.5 * Math.sin(s * 0.0042 + side * 2.1) * Math.sin(s * 0.0011 + side);
          if (r() < (0.12 + grove * 0.35) * (quality === 'high' ? 1 : 0.6)) {
            const d = 12 + Math.pow(r(), 1.6) * 120;
            if (free(s, side, d)) {
              const P = place(s, side, d), k = 4 + r() * 4.5, ty = groundAt(d);
              push(trunks, P.x, ty, P.z, k * 0.45, k * 0.95, k * 0.45, r() * 6);
              push(canopy, P.x, ty + k * 1.2, P.z, k * (1.1 + r() * 0.3), k * (0.75 + r() * 0.25), k * (1.1 + r() * 0.3), r() * 6, greens[Math.floor(r() * greens.length)]);
            }
          }
        }
        const u = r();
        if (u < 0.3) {
          const d = 7 + Math.pow(r(), 1.8) * 320;
          if (!free(s, side, d)) continue;
          const P = place(s, side, d), h = 9 + r() * 7;
          const rot = r() * Math.PI * 2;
          push(palmTrunk, P.x, groundAt(d) - 0.2, P.z, h, h, h, rot);
          // crown sits on the leaning top of the trunk
          const tx = 0.15 * h;
          push(palmCrown, P.x + Math.cos(rot) * tx, groundAt(d) - 0.2 + h, P.z - Math.sin(rot) * tx, 0.9 + r() * 0.3, 0.8 + r() * 0.3, 0.9 + r() * 0.3, r() * 6, palmGreens[Math.floor(r() * palmGreens.length)]);
        } else if (u < 0.72) {
          const d = 14 + Math.pow(r(), 1.5) * 520;
          if (!free(s, side, d)) continue;
          const P = place(s, side, d), k = 3.5 + r() * 4.5;
          const ty = groundAt(d);
          push(trunks, P.x, ty, P.z, k * 0.45, k * 0.95, k * 0.45, r() * 6);
          push(canopy, P.x, ty + k * 1.25, P.z, k * 1.05, k * 0.8, k * 1.05, r() * 6, greens[Math.floor(r() * greens.length)]);
        } else if (u < 0.79) {
          const d = 10 + r() * 140;
          if (!free(s, side, d)) continue;
          const P = place(s, side, d);
          // bamboo grows in groves round the homesteads: a few clumps together
          const nb = 1 + Math.floor(r() * 3);
          for (let k = 0; k < nb; k++) {
            const Q = place(s + (r() - 0.5) * 16, side, d + (r() - 0.5) * 10), hb = 12 + r() * 8;
            push(bamboo, Q.x, groundAt(d), Q.z, hb * 0.75, hb, hb * 0.75, r() * 6, ['#5d7f34', '#6a8a3a', '#56763a', '#738f3f'][Math.floor(r() * 4)]);
          }
        } else if (u < 0.88) {
          // some houses stand on bamboo stilts right at the water's edge, as along the Meghna
          const stilt = r() < 0.28;
          const d = stilt ? 1 + r() * 4 : 18 + r() * 180;
          if (!free(s, side, d)) continue;
          const P = place(s, side, d);
          const w = 4 + r() * 4, dp = 5 + r() * 4, h = 2.4 + r() * 1.2, rot = -this.dir(s) + (r() < 0.5 ? 0 : Math.PI / 2);
          let gy = groundAt(d);
          if (stilt) {
            const top = 2.2;
            for (const [ox, oz] of [[-w / 2, -dp / 2], [w / 2, -dp / 2], [-w / 2, dp / 2], [w / 2, dp / 2], [0, -dp / 2], [0, dp / 2]]) {
              const cs = Math.cos(rot), sn = Math.sin(rot);
              push(posts, P.x + ox * cs + oz * sn, -1, P.z - ox * sn + oz * cs, 1, top + 1, 1, 0);
            }
            push(walls, P.x, top - 0.15, P.z, w + 0.6, 0.15, dp + 0.6, rot, '#7a5634');
            gy = top;
          }
          push(walls, P.x, gy, P.z, w, h, dp, rot, wallsC[Math.floor(r() * wallsC.length)]);
          push(roofs, P.x, gy + h, P.z, w * 1.15, 1.2, dp * 1.15, rot, roofC[Math.floor(r() * roofC.length)]);
        } else if (u < 0.92) {
          // paddy field
          const d = 50 + r() * 450;
          if (!free(s, side, d)) continue;
          const P = place(s, side, d);
          push(fields, P.x, groundAt(d) + 0.05, P.z, 30 + r() * 40, 1, 30 + r() * 50, -this.dir(s) + (r() - 0.5) * 0.3, fieldC[Math.floor(r() * fieldC.length)]);
          // cattle grazing on the grass between the fields and the river
          if (r() < 0.45) {
            const n = 1 + Math.floor(r() * 4), d0 = 8 + r() * 30;
            for (let k = 0; k < n; k++) {
              const dd = d0 + (r() - 0.5) * 10;
              if (!free(s, side, dd)) continue;
              const Q = place(s + (r() - 0.5) * 14, side, dd);
              push(cows, Q.x, groundAt(dd), Q.z, 1, 1, 1, r() * 6.28, ['#f0ece2', '#8a5a3a', '#2b2622', '#c9a27a', '#6e4a32'][Math.floor(r() * 5)]);
            }
          }
        } else if (u < 0.94 && s > 700 && s < this.L * (this.leg.kilnsTo ?? 0.72)) {
          // a brick kiln, as all along the rivers south of Dhaka: a tall tapered chimney trailing smoke,
          // the long low kiln mound, and stacks of fresh bricks drying round it
          const d = 110 + r() * 330;
          if (!free(s, side, d)) continue;
          const P = place(s, side, d), H = 30 + r() * 12, gy = groundAt(d);
          const rot = -this.dir(s);
          push(chim, P.x, gy, P.z, 2.4, H, 2.4, 0);
          push(walls, P.x, gy, P.z, 48, 3.2, 20, rot, '#7e4332');
          push(walls, P.x, gy + 3.2, P.z, 44, 0.6, 16, rot, '#5a3a2e');
          push(kilnFire, P.x + 6, gy + 1.1, P.z + 10.05, 3, 1.2, 0.3, 0);
          for (let k = 0; k < 10; k++) {
            const bx = P.x + (r() - 0.5) * 90, bz = P.z + (r() < 0.5 ? -1 : 1) * (16 + r() * 22);
            push(walls, bx, gy, bz, 6 + r() * 6, 1.6 + r() * 0.8, 2.2, rot, r() < 0.5 ? '#b5553a' : '#a8643f');
          }
          this.kilnSmoke.push({ x: P.x, y: gy + H + 1, z: P.z, size: 1.2 + r() * 0.6 });
        } else if (u < 0.946) {
          // a brick bathing ghat: a flight of steps into the river with low side walls, where the village
          // bathes, washes clothes and fills water pots
          if (!free(s, side, -4) || !free(s, side, 6)) continue;
          const rot = -this.dir(s), cs = Math.cos(rot), sn = Math.sin(rot);
          const W = 5 + r() * 3, old = r() < 0.5;
          this.spots.ghat.push([Math.round(s), side]);
          const brick = old ? '#9a6a52' : '#b8aea0';
          for (let k = 0; k < 9; k++) {
            const d = 5 - k * 1.05, P = place(s, side, d);
            push(walls, P.x, -2.2, P.z, 1.1, 2.2 + 1.15 - k * 0.33, W, rot, brick);
          }
          for (const e of [-1, 1]) {
            const P = place(s, side, 1);
            const ox = 0, oz = e * (W / 2 + 0.35);
            push(walls, P.x + ox * cs + oz * sn, -2.2, P.z - ox * sn + oz * cs, 10.5, 3.4, 0.6, rot, brick);
          }
          // people: some waist-deep in the water, some on the steps
          const n = 2 + Math.floor(r() * 6);
          for (let k = 0; k < n; k++) {
            const inWater = r() < 0.55;
            const d = inWater ? -(3.5 + r() * 4) : -1 + r() * 5;
            const along = (r() - 0.5) * (inWater ? W + 6 : W - 1);
            const P = place(s, side, d);
            const y = inWater ? -0.95 - r() * 0.3 : Math.max(-0.2, 1.15 - (5 - d) / 1.05 * 0.33);
            bathers.push({ x: P.x + along * sn, y, z: P.z + along * cs, rot: r() * 6.28 });
          }
        } else if (u < 0.952) {
          // a small village mosque among the houses
          const d = 30 + r() * 160;
          if (!free(s, side, d + 8)) continue;
          const P = place(s, side, d), gy = groundAt(d), rot = -this.dir(s);
          const w = 8 + r() * 4, h = 4 + r() * 1.5;
          this.spots.mosque.push([Math.round(s), side, Math.round(d)]);
          this.mosques.push({ x: P.x, z: P.z, h: gy + 14 });   // for the calls to prayer (world/azan.js)
          const green = r() < 0.35;
          push(walls, P.x, gy, P.z, w, h, w * 0.9, rot, '#f2efe6');
          push(walls, P.x, gy + h, P.z, w + 0.4, 0.4, w * 0.9 + 0.4, rot, green ? '#3f8a5a' : '#d9d2bf');
          const dr = w * 0.26;
          push(domes, P.x, gy + h + 0.4, P.z, dr, dr, dr, 0, green ? '#4c9a68' : '#f4f1ea');
          const cs = Math.cos(rot), sn = Math.sin(rot), ox = -w / 2, oz = w * 0.45;
          const mh = 11 + r() * 6;
          push(minarets, P.x + ox * cs + oz * sn, gy, P.z - ox * sn + oz * cs, 1, mh, 1, 0);
          push(domes, P.x + ox * cs + oz * sn, gy + mh, P.z - ox * sn + oz * cs, 0.75, 0.75, 0.75, 0, green ? '#4c9a68' : '#f4f1ea');
        } else if (u < 0.962 && s > this.L * 0.5) {
          // river erosion on the Meghna: a raw cut bank of grey-brown earth, slumped blocks at its foot,
          // and trees toppled into the water
          if (!free(s, side, 0)) continue;
          const rot = -this.dir(s), len = 18 + r() * 30;
          this.spots.erode.push([Math.round(s), side]);
          const P = place(s, side, 2.5);
          push(walls, P.x, -1.5, P.z, 5, 3.4, len, rot, '#6d5f4c');
          for (let k = 0; k < 3; k++) {
            const Q = place(s + (r() - 0.5) * len, side, -1.5 - r() * 3);
            push(walls, Q.x, -1.4, Q.z, 2 + r() * 2.5, 1.6 + r(), 2 + r() * 3, rot + (r() - 0.5), '#5f523f');
          }
          const nf = 1 + Math.floor(r() * 3);
          for (let k = 0; k < nf; k++) {
            const ss = s + (r() - 0.5) * len, Q = place(ss, side, 3), L = 7 + r() * 6;
            // the fallen trunk points out over the water; its crown lies half sunk at the tip
            const a = rot + (side > 0 ? 0 : Math.PI) + (r() - 0.5) * 0.6;
            push(fallen, Q.x, 0.4, Q.z, L, 1.3, 1.3, a);
            const tip = place(ss, side, 3 - L * 0.95);
            push(canopy, tip.x, -0.4, tip.z, 2.4, 1.1, 2.4, r() * 6, '#4a5a2a');
          }
        }
      }
    }
    const towns = buildTowns(this.leg, { river: this, r, free, place, groundAt, low, tank: (x, y, z) => push(tanks, x, y, z, 1, 1, 1, 0),
      // a tree in a gap between buildings
      tree: (x, y, z) => {
        const k = 3.5 + r() * 3.5;
        if (r() < 0.3) {
          const h = 9 + r() * 6, rot = r() * 6.28;
          push(palmTrunk, x, y - 0.2, z, h, h, h, rot);
          push(palmCrown, x + Math.cos(rot) * 0.15 * h, y - 0.2 + h, z - Math.sin(rot) * 0.15 * h, 1, 0.9, 1, r() * 6, palmGreens[Math.floor(r() * palmGreens.length)]);
        } else {
          push(trunks, x, y, z, k * 0.45, k * 0.95, k * 0.45, r() * 6);
          push(canopy, x, y + k * 1.25, z, k * 1.1, k * 0.85, k * 1.1, r() * 6, greens[Math.floor(r() * greens.length)]);
        }
      } });
    const built = towns.city.build(shadows);
    for (const cm of built.meshes) group.add(cm);
    this.citySetNight = built.setNight;
    this.circles = towns.circles;      // boats tied up at the banks are solid


    // floating water hyacinth near the banks, and bamboo fishing stakes
    const hy = mk(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: hyacinthTex(), alphaTest: 0.4, roughness: 0.9 }), Math.floor((low ? 160 : 380) * lenK));
    hy.layer = 1; hy.receive = false;
    // the hyacinth drifts down the river on the current: each raft slides along the flow for a stretch,
    // shrinking away at the end of it and growing back further up (the shader moves them; nothing per frame in JS)
    this.floatU = { uT: { value: 0 }, uFlow: { value: new THREE.Vector2(0, -1) } };
    hy.mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.floatU);
      sh.vertexShader = 'uniform float uT; uniform vec2 uFlow;\n' + sh.vertexShader.replace('#include <project_vertex>', `
        vec3 ip = instanceMatrix[3].xyz;
        float ph = fract(uT * 0.006 + fract(dot(ip.xz, vec2(0.0131, 0.0173))));
        float grow = smoothstep(0.0, 0.12, ph) * smoothstep(1.0, 0.88, ph);
        vec4 wpos = instanceMatrix * vec4(transformed * vec3(grow, 1.0, grow), 1.0);
        wpos.xz += uFlow * (ph - 0.5) * 70.0;
        wpos.y += sin(uT * 1.3 + ip.x * 0.3) * 0.04;
        vec4 mvPosition = modelViewMatrix * wpos;
        gl_Position = projectionMatrix * mvPosition;`);
    };
    const stakes = mk(new THREE.CylinderGeometry(0.07, 0.09, 1, 4).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#8a7350', roughness: 1 }), Math.floor((low ? 200 : 500) * lenK));
    for (let i = 0; i < hy.cap; i++) {
      const s = -300 + r() * (this.L + 400), side = r() < 0.5 ? -1 : 1;
      const d = -(4 + Math.pow(r(), 2) * 28);
      const P = place(s, side, d), k = 1.5 + r() * 4.5;
      push(hy, P.x, 0.32, P.z, k, 1, k * (0.6 + r() * 0.6), r() * 6);
    }
    for (let i = 0; i < 60 * lenK; i++) {
      const s = 700 + r() * (this.L - 1100), side = r() < 0.5 ? -1 : 1;
      if (!free(s, side, 0)) continue;
      const d0 = -(6 + r() * 14);
      for (let k = 0; k < 8; k++) {
        const P = place(s + k * 2.2, side, d0 + (r() - 0.5) * 1.5);
        push(stakes, P.x, -1, P.z, 1, 3.5 + r() * 1.5, 1, 0);
      }
    }
    finishKinds();
    if (bathers.length) group.add(buildCrowd(bathers.length, (i) => bathers[i], r, { shadows: false }));
    // the kiln smoke, rising and drifting downwind
    this.plumes = this.kilnSmoke.length ? new Plumes(group, this.kilnSmoke, low ? 8 : 14) : null;

    // a few mosques with domes and minarets on the banks
    const mosqueAt = [0.27, 0.35, 0.53, 0.6, 0.7, 0.81, 0.9].map((u) => u * this.L);
    for (let i = 0; i < mosqueAt.length; i++) {
      const s = mosqueAt[i], side = i % 2 ? 1 : -1;
      if (!free(s, side, 80)) continue;
      const P = place(s, side, 60 + i * 25);
      const mq = buildMosque(P.x, P.z, -this.dir(s), i);
      this.mosques.push({ x: P.x, z: P.z, h: 20 });
      mq.traverse((o) => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = shadows; } });
      mergeStatic(mq);
      group.add(mq);
    }
  }
}

// Leaves cut out with alpha test thin out to scattered pixels far away, as the texture's small mip levels
// average the leaves and the gaps together: thicken the alpha with distance so far crowns stay solid.
function solidFar(mat, k = 120) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>',
      `diffuseColor.a = min(1.0, diffuseColor.a * (1.0 + (1.0 / gl_FragCoord.w) / ${k.toFixed(1)}));\n#include <alphatest_fragment>`);
  };
  return mat;
}

// ground height this far from the water's edge (matches the bank profile)
function groundAt(d) {
  const pts = [[0, -0.25], [3, 0.25], [7, 0.7], [11, 1.1], [16, 1.4], [30, 1.7], [45, 1.9], [90, 2.1], [160, 2.4], [300, 2.8], [600, 3.5]];
  if (d <= 0) return -0.25;
  for (let i = 1; i < pts.length; i++) if (d <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (d - a) / (b - a); }
  return 3.5;
}

function buildMosque(x, z, rot, seed) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: seed % 2 ? '#f2efe6' : '#e8e0c8', roughness: 0.8 });
  const green = new THREE.MeshStandardMaterial({ color: seed % 2 ? '#3f8f5a' : '#e9e4d6', roughness: 0.6 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 14), white);
  base.position.y = 5.5;
  g.add(base);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), green);
  dome.position.y = 9.5;
  g.add(dome);
  for (const [mx, mz] of [[-9, -7], [9, -7], [-9, 7], [9, 7]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 16, 8), white);
    t.position.set(mx, 9.5, mz);
    g.add(t);
    const c = new THREE.Mesh(new THREE.ConeGeometry(1, 2.4, 8), green);
    c.position.set(mx, 18.7, mz);
    g.add(c);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  return g;
}

// kash grass: a clump of thin blades with white plumes, on a canvas; drawn on two crossed upright planes
let kashG, kashM;
function kashGeo() {
  if (kashG) return kashG;
  const a = new THREE.PlaneGeometry(3.2, 3.2); a.translate(0, 1.6, 0);
  const b = a.clone(); b.rotateY(Math.PI / 2);
  kashG = mergeGeometries([a, b]);
  return kashG;
}
function kashMat() {
  if (kashM) return kashM;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  let s = 99;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 70; i++) {
    const bx = 64 + (r() - 0.5) * 60, lean = (r() - 0.5) * 50, h = 60 + r() * 55;
    x.strokeStyle = ['#7d8f45', '#97a356', '#6b7c3a', '#a9ae6a'][i % 4]; x.lineWidth = 1.5 + r() * 1.5;
    x.beginPath(); x.moveTo(bx, 128); x.quadraticCurveTo(bx + lean * 0.3, 128 - h * 0.6, bx + lean, 128 - h); x.stroke();
    // a feathery plume on the taller stems
    if (h > 85 && r() < 0.7) {
      x.fillStyle = 'rgba(245,242,232,0.9)';
      for (let k = 0; k < 9; k++) { x.beginPath(); x.ellipse(bx + lean + (r() - 0.5) * 6, 128 - h - k * 2.2, 2.2, 4, lean * 0.01, 0, 7); x.fill(); }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  kashM = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
  return kashM;
}
// a grazing cow: body, legs, head and horns, facing +x
function cowGeo() {
  const parts = [];
  const b = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); parts.push(g); };
  b(1.9, 0.85, 0.72, 0, 1.15, 0);
  for (const lx of [-0.7, 0.7]) for (const lz of [-0.24, 0.24]) b(0.16, 0.8, 0.16, lx, 0.4, lz);
  b(0.55, 0.42, 0.38, 1.12, 0.95, 0);   // head, lowered to graze
  b(0.08, 0.2, 0.5, 1.2, 1.25, 0);      // horns
  b(0.06, 0.6, 0.06, -0.98, 0.95, 0);   // tail
  return mergeGeometries(parts);
}
