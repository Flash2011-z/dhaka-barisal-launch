import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../core/rng.js';
import { Bridge, groundY, worldUV } from './bridge.js';
import { mergeStatic } from './merge.js';
import { mat } from './mats.js';
import { buildCrowd } from './people.js';
import { buildNouka } from '../ships/smallcraft.js';
import { palaceTex, redHallTex, brickTex, blocksTex, concreteTex, signTex } from './textures.js';

// Famous places on the banks, village ghats with name boards, and the bridges.
// Each building is made in a local frame: the origin is on the water's edge, +x goes inland,
// z runs along the river. The frame is then turned to sit on the left or right bank.

const M = (color, o = {}) => mat(color, o);

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  return m;
}

// onion dome made by spinning a profile
function dome(r, h, mat, segs = 16) {
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const rr = r * (t < 0.35 ? 1 + 0.12 * Math.sin((t / 0.35) * Math.PI / 2) : 1.12 * Math.cos(((t - 0.35) / 0.65) * Math.PI / 2) ** 1.4);
    pts.push(new THREE.Vector2(Math.max(0.05, rr), t * h));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, segs), mat));
  const fin = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, h * 0.25, 6), M('#d8b24a', { metalness: 0.6, roughness: 0.4 }));
  fin.position.y = h * 1.1;
  g.add(fin);
  return g;
}

function signBoard(bn, en, w = 9, h = 2.8, bg = '#0b5d3b') {
  const g = new THREE.Group();
  // the name boards stay clear of the haze, so the place names can be read from mid-river on every setting
  const mat = new THREE.MeshStandardMaterial({ map: signTex(bn, en, bg), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6, fog: false });
  mat.emissiveMap = mat.map;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  board.rotation.y = -Math.PI / 2;   // faces the river (-x)
  const cy = 2.6 + h / 2;     // the board's centre: its foot clears the people on the bank
  board.position.y = cy;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.15, h + 0.2, w + 0.2), M('#2c2c2c'));
  back.position.set(0.1, cy, 0);
  g.add(board, back);
  for (const z of [-w / 2 + 0.5, w / 2 - 0.5]) g.add(box(0.18, cy, 0.18, M('#4a4a4a'), 0.1, cy / 2, z));
  g.userData.mat = mat;
  return g;
}

// ---------------- buildings ----------------

function ahsanManzil(def) {
  const g = new THREE.Group();
  const back = def.back, gy = groundY(back);
  const pinkM = M('#e48c97');
  const whiteM = M('#f3eee4');
  const pt = palaceTex();
  const face = (rx) => { const t = pt.clone(); t.needsUpdate = true; t.repeat.set(rx, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }); };
  // lawn and riverside wall
  g.add(box(back + 70, 0.6, 170, M('#5f8a3a', { roughness: 1 }), (back + 70) / 2 + 6, groundY(10), 0));
  g.add(box(1, 1.6, 170, whiteM, 7, groundY(7) + 0.8, 0));
  // main block, two storeys with verandas facing the river
  const mf = face(2);
  const main = new THREE.Mesh(new THREE.BoxGeometry(30, 14, 125), [face(0.5), mf, whiteM, whiteM, pinkM, pinkM]);
  main.position.set(back + 15, gy + 7, 0);
  g.add(main);
  // parapet with little posts
  g.add(box(31, 1, 126, whiteM, back + 15, gy + 14.5, 0));
  // the central block stands forward, with the grand staircase down to the lawn
  const cf = face(0.45);
  const portico = new THREE.Mesh(new THREE.BoxGeometry(12, 16, 28), [whiteM, cf, whiteM, whiteM, pinkM, pinkM]);
  portico.position.set(back - 6, gy + 8, 0);
  g.add(portico);
  g.add(box(13, 1.2, 29, whiteM, back - 6, gy + 16.4, 0));
  for (let i = 0; i < 9; i++) {
    const h = 7 - i * 0.75;
    g.add(box(1.8, h, 18 + i * 1.2, i % 2 ? whiteM : M('#d97f8a'), back - 13 - i * 1.7, gy + h / 2, 0));
  }
  // drum and the famous dome
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 6, 8), pinkM);
  drum.position.set(back + 12, gy + 17, 0);
  g.add(drum);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const w = box(0.3, 3, 1.8, M('#4b2a2c'), back + 12 + Math.cos(a) * 6.3, gy + 17.2, Math.sin(a) * 6.3);
    w.rotation.y = -a;
    g.add(w);
  }
  const d = dome(6.4, 11, M('#d0677a', { roughness: 0.7 }), 16);
  d.position.set(back + 12, gy + 20, 0);
  g.add(d);
  // corner pavilions
  for (const z of [-60, 60]) {
    g.add(box(10, 16, 10, pinkM, back + 5, gy + 8, z));
    g.add(box(11, 1, 11, whiteM, back + 5, gy + 16.4, z));
  }
  return g;
}

function lalkuthi(def) {
  const g = new THREE.Group();
  const back = def.back, gy = groundY(back);
  const t = redHallTex().clone(); t.needsUpdate = true; t.repeat.set(1, 1);
  const face = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
  const red = M('#b5392f'), cream = M('#f0e6d2');
  const main = new THREE.Mesh(new THREE.BoxGeometry(20, 14, 58), [red, face, cream, cream, red, red]);
  main.position.set(back + 10, gy + 7, 0);
  g.add(main);
  g.add(box(21, 0.8, 59, cream, back + 10, gy + 14.3, 0));
  for (const z of [-29, -10, 10, 29]) {
    const tw = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 18, 8), z === -29 || z === 29 ? cream : red);
    tw.position.set(back - 0.5, gy + 9, z);
    g.add(tw);
    const d = dome(1.3, 2.4, cream, 10);
    d.position.set(back - 0.5, gy + 18, z);
    g.add(d);
  }
  // clock tower in the middle
  g.add(box(7, 6, 7, red, back + 4, gy + 17, 0));
  const c = new THREE.Mesh(new THREE.CircleGeometry(1.8, 20), cream);
  c.rotation.y = -Math.PI / 2;
  c.position.set(back + 0.45, gy + 17.5, 0);
  g.add(c);
  const d = dome(3.2, 4, cream, 12);
  d.position.set(back + 4, gy + 20, 0);
  g.add(d);
  return g;
}

function dockyard(def, r) {
  const g = new THREE.Group();
  const rust = M('#8a3b24', { roughness: 0.9 }), dark = M('#2d2a28'), steel = M('#6a6e70', { metalness: 0.4 });
  for (let i = 0; i < 3; i++) {
    const z = -70 + i * 70, len = 44 + i * 4, beam = 10;
    const s = new THREE.Shape();
    s.moveTo(-beam / 2, 0); s.lineTo(beam / 2, 0); s.lineTo(beam / 2, len * 0.8);
    s.quadraticCurveTo(beam / 2, len, 0, len); s.quadraticCurveTo(-beam / 2, len, -beam / 2, len * 0.8); s.closePath();
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 4.2, bevelEnabled: false }), rust);
    hull.geometry.rotateX(-Math.PI / 2);   // shape y -> -z; turn it to point inland (+x)
    hull.geometry.rotateY(-Math.PI / 2);
    const hg = new THREE.Group();
    hg.add(hull);
    // the first deck frames going up
    for (let k = 4; k < len - 8; k += 3.5) {
      for (const sd of [-1, 1]) hg.add(box(0.25, 3 + (i === 2 ? 3 : 0), 0.25, steel, k, 5.6 + (i === 2 ? 1.5 : 0), sd * (beam / 2 - 0.4)));
    }
    // the hull's white topsides and, on the older builds, the first decks
    hg.add(box(len * 0.82, 1.2, beam + 0.1, M('#e8e4da'), len * 0.42, 3.7, 0));
    if (i > 0) hg.add(box(len * 0.7, 2.6, beam - 0.4, M('#d8d4ca'), len * 0.42, 5.6, 0));
    if (i === 2) hg.add(box(len * 0.55, 2.6, beam - 0.8, M('#c9c4b8'), len * 0.45, 8.3, 0));
    hg.add(box(len * 0.3, 0.1, beam + 1, M('#2f5fa8'), len * 0.6, 7 + i * 1.5, 0));   // tarpaulin
    // scaffolding poles
    for (let k = 0; k < len; k += 4) for (const sd of [-1, 1]) hg.add(box(0.12, 9, 0.12, M('#a58a5c'), k, 3.5, sd * (beam / 2 + 1.2)));
    hg.position.set(1, 0.3, z);
    hg.rotation.z = 0.04;
    g.add(hg);
  }
  // tin sheds and stacks of steel plate
  for (let i = 0; i < 4; i++) {
    const z = -90 + i * 60 + r() * 10;
    g.add(box(18, 5, 22, M(['#7f8a90', '#8f4a3a', '#6f7a80'][i % 3], { metalness: 0.2 }), 70 + r() * 10, groundY(70) + 2.5, z));
  }
  for (let i = 0; i < 6; i++) g.add(box(6, 0.8 + r(), 2.5, steel, 52 + r() * 8, groundY(55) + 0.5, -80 + i * 30));
  return g;
}

function idrakpur(def) {
  const g = new THREE.Group();
  const back = def.back, gy = groundY(back);
  const t = brickTex().clone(); t.needsUpdate = true; t.repeat.set(4, 1);
  const wall = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  const t2 = brickTex().clone(); t2.needsUpdate = true; t2.repeat.set(6, 1);
  const drumM = new THREE.MeshStandardMaterial({ map: t2, roughness: 0.95 });
  const cx = back + 32;
  // raised mound
  g.add(box(80, 2, 66, M('#6d7f3a', { roughness: 1 }), cx, gy + 0.5, 0));
  // curtain walls with merlons
  const W = 62, D = 46, H = 5;
  const merlons = [];
  const addWall = (x, z, w, d) => {
    g.add(box(w, H, d, wall, x, gy + 1.5 + H / 2, z));
    const along = w > d;
    const n = Math.floor((along ? w : d) / 2.2);
    for (let i = 0; i < n; i++) {
      const o = -((along ? w : d) / 2) + 1.1 + i * 2.2;
      const b = new THREE.BoxGeometry(along ? 1.1 : d + 0.1, 1.2, along ? d + 0.1 : 1.1);
      b.translate(x + (along ? o : 0), gy + 1.5 + H + 0.6, z + (along ? 0 : o));
      merlons.push(b);
    }
  };
  addWall(cx, -D / 2, W, 1.6); addWall(cx, D / 2, W, 1.6);
  addWall(cx - W / 2, 0, 1.6, D); addWall(cx + W / 2, 0, 1.6, D);
  g.add(new THREE.Mesh(mergeGeometries(merlons), M('#e9e4d6')));
  // round bastions at the corners
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 4, H + 1.5, 16), drumM);
    b.position.set(cx + (dx * W) / 2, gy + 1.5 + (H + 1.5) / 2, (dz * D) / 2);
    g.add(b);
  }
  // the great drum tower facing the river, on its own round base
  const base = new THREE.Mesh(new THREE.CylinderGeometry(14, 15, 4, 32), drumM);
  base.position.set(back + 2, gy + 2.5, 0);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10, 10, 32), drumM);
  drum.position.set(back + 2, gy + 9.5, 0);
  g.add(base, drum);
  const ring = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const b = new THREE.BoxGeometry(1.1, 1.3, 1.1);
    b.rotateY(-a); b.translate(back + 2 + Math.cos(a) * 9.6, gy + 15.1, Math.sin(a) * 9.6);
    ring.push(b);
  }
  g.add(new THREE.Mesh(mergeGeometries(ring), M('#e9e4d6')));
  // gate
  g.add(box(2, 6, 7, M('#e9e4d6'), cx - W / 2 - 0.6, gy + 4.5, 12));
  return g;
}

// tall river-crossing power towers on both banks with sagging cables
function powerline(def, river, s) {
  const g = new THREE.Group();
  const half = river.width(s) / 2;
  const red = M('#d8432f'), white = M('#eeeeee');
  const H = 92;
  const tips = [];
  for (const sd of [-1, 1]) {
    const x0 = sd * (half + 40);
    const legs = [];
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      // tapered leg from a 16 m base to a 3 m top, in bands of red and white
      for (let k = 0; k < 6; k++) {
        const t0 = k / 6, t1 = (k + 1) / 6;
        const w0 = 8 - 6.5 * t0, w1 = 8 - 6.5 * t1;
        const a = new THREE.Vector3(x0 + lx * w0, H * t0, lz * w0), b = new THREE.Vector3(x0 + lx * w1, H * t1, lz * w1);
        const len = a.distanceTo(b);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, len, 4), k % 2 ? white : red);
        leg.position.copy(a).add(b).multiplyScalar(0.5);
        leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.add(leg);
        legs.push([a, b]);
      }
    }
    // cross bracing drawn as lines
    const pts = [];
    for (let k = 0; k < 12; k++) {
      const t0 = k / 12, t1 = (k + 1) / 12, w0 = 8 - 6.5 * t0, w1 = 8 - 6.5 * t1;
      for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
        pts.push(x0 + ax * w0, H * t0, az * w0, x0 + bx * w1, H * t1, bz * w1);
        pts.push(x0 + bx * w0, H * t0, bz * w0, x0 + ax * w1, H * t1, az * w1);
      }
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: '#6d7276' })));
    // cross arms
    for (const [y, w] of [[H * 0.72, 20], [H * 0.86, 16], [H * 0.98, 12]]) {
      g.add(box(1, 1, w * 2, k2(white, red, y), x0, y, 0));
      tips.push({ sd, y, w });
    }
    g.add(box(1.2, 4, 1.2, red, x0, H + 2, 0));
  }
  function k2(a, b, y) { return y > H * 0.9 ? b : a; }
  // cables between matching arm tips
  // thin and a little see-through, so the 1-pixel lines do not break up into dashes against the sky
  const cm = new THREE.LineBasicMaterial({ color: '#3a3a3a', transparent: true, opacity: 0.5 });
  for (const t of tips.filter((t) => t.sd < 0)) {
    for (const z of [-t.w + 1, t.w - 1]) {
      const pts = [];
      const x0 = -(half + 40), x1 = half + 40;
      for (let i = 0; i <= 40; i++) {
        const k = i / 40;
        pts.push(new THREE.Vector3(x0 + (x1 - x0) * k, t.y - 1 - 38 * Math.sin(Math.PI * k), z));
      }
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cm);
      ln.layers.set(1);   // not mirrored in the water, where the thin line broke up into dark dashes
      g.add(ln);
    }
  }
  return g;
}

function molehead(def, r, shadows) {
  const g = new THREE.Group();
  // concrete block revetment, then a paved promenade with railings, lamps and people
  const bt = blocksTex().clone(); bt.needsUpdate = true; bt.repeat.set(2, 36);
  const sg = new THREE.PlaneGeometry(12, 220);
  sg.rotateX(-Math.PI / 2);
  sg.rotateZ(0.2);   // rises inland
  const slope = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: bt, roughness: 1 }));
  slope.position.set(3, 1.0, 0);
  g.add(slope);
  const ct = concreteTex().clone(); ct.needsUpdate = true; ct.repeat.set(4, 20);
  g.add(box(26, 1, 220, new THREE.MeshStandardMaterial({ map: ct, color: '#bdb6a8', roughness: 1 }), 21, 2.2, 0));
  g.add(box(0.2, 1, 220, M('#e8e2d0'), 8.3, 3.2, 0));
  const lampM = new THREE.MeshBasicMaterial({ color: '#4a4535' });
  for (let z = -100; z <= 100; z += 20) {
    g.add(box(0.15, 5, 0.15, M('#333'), 9, 5, z));
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.4, 8, 6), lampM);
    l.position.set(9, 7.6, z);
    g.add(l);
  }
  g.add(buildCrowd(70, () => ({ x: 10 + r() * 22, y: 2.7, z: (r() - 0.5) * 200 }), r, { shadows }));
  // the confluence monument: a tall white pylon with a red sun
  const mon = new THREE.Group();
  mon.add(box(6, 1.2, 6, M('#e8e2d0'), 0, 0.6, 0));
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.8, 16, 4), M('#f4f1ea'));
  p.position.y = 9; p.rotation.y = Math.PI / 4;
  mon.add(p);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(2.2, 24), M('#d42a2a', { side: THREE.DoubleSide }));
  sun.position.set(-1.4, 10, 0); sun.rotation.y = -Math.PI / 2;
  mon.add(sun);
  mon.position.set(24, 2.7, 60);
  g.add(mon);
  const sb = signBoard('মোলহেড', 'Molehead, Chandpur', 10, 3, '#7a1f1f');
  sb.position.set(9.5, 2.7, -30);
  g.add(sb);
  g.userData.lamps = lampM;
  g.userData.signs = [sb.userData.mat];
  return g;
}

function ilish(def) {
  const g = new THREE.Group();
  const back = def.back, gy = groundY(back);
  const x = back;
  g.add(box(26, 0.4, 26, M('#8a8a82'), x, gy + 0.2, 0));
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 0.7, 32), M('#4f7d34'));
  grass.position.set(x, gy + 0.5, 0);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 3.6, 16), M('#f0ede6'));
  ped.position.set(x, gy + 2.6, 0);
  g.add(grass, ped);
  // the hilsa: a silver fish leaping, with a forked tail
  const silver = M('#d8dde6', { metalness: 0.85, roughness: 0.28 });
  const fish = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), silver);
  body.scale.set(5.2, 1.9, 0.9);
  fish.add(body);
  const back2 = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), M('#7a8fa8', { metalness: 0.8, roughness: 0.3 }));
  back2.scale.set(4.6, 0.7, 0.75); back2.position.y = 1.1;
  fish.add(back2);
  const ts = new THREE.Shape();
  ts.moveTo(0, 0); ts.lineTo(2.6, 1.9); ts.lineTo(1.9, 0); ts.lineTo(2.6, -1.9); ts.closePath();
  const tail = new THREE.Mesh(new THREE.ExtrudeGeometry(ts, { depth: 0.25, bevelEnabled: false }), silver);
  tail.position.set(4.8, 0, -0.12);
  fish.add(tail);
  const fs = new THREE.Shape();
  fs.moveTo(-1, 0); fs.lineTo(0.4, 1.4); fs.lineTo(1.1, 0); fs.closePath();
  const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(fs, { depth: 0.15, bevelEnabled: false }), silver);
  fin.position.set(0, 1.6, -0.07);
  fish.add(fin);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), M('#111'));
  eye.position.set(-4.1, 0.35, 0.62);
  fish.add(eye);
  const eye2 = eye.clone(); eye2.position.z = -0.62; fish.add(eye2);
  fish.rotation.set(0, Math.PI / 2 + 0.3, 0.42);   // head toward the river, leaping up
  fish.scale.setScalar(1.5);
  fish.position.set(x, gy + 10.5, 0);
  g.add(fish);
  // a small flower ring
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 4), M(i % 2 ? '#e84a6a' : '#ffd24a'));
    f.position.set(x + Math.cos(a) * 7.5, gy + 1, Math.sin(a) * 7.5);
    g.add(f);
  }
  return g;
}

// a village landing: bamboo jetty, tea stall, name board, people and country boats
function villageGhat(place, r, shadows, withPontoon) {
  const g = new THREE.Group();
  const bamboo = M('#a88a56'), tin = M('#8c969c', { metalness: 0.3, roughness: 0.6 });
  const out = [];
  if (withPontoon) {
    // a small steel pontoon for the local launches, with a blue shed
    g.add(box(6, 1.6, 34, M('#2f3438', { metalness: 0.3 }), -4, 0.2, 0));
    g.add(box(6, 0.12, 34, M('#6c6a62'), -4, 1.06, 0));
    g.add(box(5.4, 0.15, 30, M('#2f6fa8', { metalness: 0.2 }), -4, 4.4, 0));
    for (let z = -14; z <= 14; z += 7) for (const x of [-6.4, -1.6]) g.add(box(0.2, 3.3, 0.2, M('#2f6fa8'), x, 2.7, z));
    g.add(box(8, 0.25, 2.6, M('#4a4f52'), 2, 1.4, 6));
    for (let z = -15; z <= 15; z += 6) out.push({ x: -4, z, r: 3.4 });
  } else {
    // bamboo jetty along the bank
    g.add(box(2.2, 0.2, 14, bamboo, -1.2, 1.2, 0));
    for (let z = -6; z <= 6; z += 3) for (const x of [-2.2, -0.2]) g.add(box(0.14, 2.6, 0.14, bamboo, x, 0.3, z));
  }
  // tea stall with a tin roof
  g.add(box(5, 2.6, 4, M('#b48a5a'), 9, groundY(9) + 1.3, -8));
  const roof = box(6, 0.15, 5, tin, 9, groundY(9) + 2.8, -8);
  roof.rotation.x = 0.1;
  g.add(roof);
  const sb = signBoard(place.bn, place.en, 14, 4.4, withPontoon ? '#1d4f9c' : '#0b5d3b');
  sb.position.set(withPontoon ? 6 : 5, groundY(6), 6);
  g.add(sb);
  g.add(buildCrowd(withPontoon ? 26 : 12, () => withPontoon && r() < 0.5 ? { x: -4 + (r() - 0.5) * 4, y: 1.1, z: (r() - 0.5) * 30 } : { x: 4 + r() * 10, y: groundY(8), z: (r() - 0.5) * 20 }, r, { shadows }));
  // country boats tied up beside the landing
  for (let i = 0; i < 2; i++) {
    const b = buildNouka(Math.floor(r() * 100));
    b.position.set(-3.2 - i * 0.4, 0, 10 + i * 6);
    b.rotation.y = 0.15;
    g.add(b);
  }
  g.userData.signs = [sb.userData.mat];
  g.userData.circles = out;
  return g;
}

// ---------------- the set ----------------
export function buildLandmarks(scene, river, leg, quality) {
  const L = river.L;
  const group = new THREE.Group();
  scene.add(group);
  const shadows = quality !== 'low';
  const signs = [], lamps = [], circles = [];
  const r = rng(321);

  // frame on a bank at river distance s
  const place = (obj, s, side) => {
    obj.position.set(side === 0 ? river.center(s) : river.edge(s, side), 0, -s);
    obj.rotation.y = -river.dir(s) + (side < 0 ? Math.PI : 0);
    obj.updateMatrixWorld(true);
    group.add(obj);
  };
  const toWorld = (obj, list) => {
    const v = new THREE.Vector3();
    for (const c of list) { v.set(c.x, 0, c.z); obj.localToWorld(v); circles.push({ x: v.x, s: -v.z, r: c.r }); }
  };

  const landmarks = [];
  for (const def of leg.landmarks) {
    const s = def.at * L + (def.offS || 0);
    let obj;
    if (def.kind === 'ahsanManzil') obj = ahsanManzil(def);
    else if (def.kind === 'lalkuthi') obj = lalkuthi(def);
    else if (def.kind === 'dockyard') obj = dockyard(def, r);
    else if (def.kind === 'idrakpur') obj = idrakpur(def);
    else if (def.kind === 'powerline') obj = powerline(def, river, s);
    else if (def.kind === 'molehead') obj = molehead(def, r, shadows);
    else if (def.kind === 'ilish') obj = ilish(def);
    if (!obj) continue;
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = shadows; } });
    mergeStatic(obj);
    place(obj, s, def.side);
    if (obj.userData.lamps) lamps.push(obj.userData.lamps);
    if (obj.userData.signs) signs.push(...obj.userData.signs);
    if (def.en) landmarks.push({ s, def });
  }

  for (const p of leg.places) {
    if (!p.sign) continue;
    const s = p.at * L;
    const obj = villageGhat(p, r, shadows, !!p.ghat);
    obj.traverse((o) => { if (o.isMesh) o.receiveShadow = shadows; });
    mergeStatic(obj);
    place(obj, s, p.side);
    signs.push(...obj.userData.signs);
    toWorld(obj, obj.userData.circles);
  }

  const bridges = [];
  for (const def of leg.bridges) {
    const b = new Bridge(river, def, def.at * L);
    group.add(b.build(quality));
    bridges.push(b);
    if (def.at > 0) circles.push(...b.circles);
  }

  return {
    group, bridges, circles, landmarks,
    setNight(n) {
      for (const m of signs) m.emissiveIntensity = n * 0.7;
      for (const m of lamps) m.color.set(n > 0.3 ? '#ffe0a0' : '#4a4535');
      for (const b of bridges) b.setNight(n);
    },
    update(dt, night, camS) {
      for (const b of bridges) if (Math.abs(b.s - camS) < 1600) b.update(dt, night);
    }
  };
}
