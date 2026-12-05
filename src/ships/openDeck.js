import * as THREE from 'three';
import { mat } from '../world/mats.js';

// The main (lowest) deck of a Dhaka launch is not cabins: it is one long open hall under the deck above.
// Deck passengers, who pay the cheapest fare, spread mats, blankets and bags on the floor and sit or
// lie on them; cargo (sacks of rice, potatoes, bundles under tarpaulin) is stacked among them; steel
// pillars hold up the deck above; tube lights hang from the ceiling; a stair at the front leads up to
// the cabin decks, and aft is a closed block with the canteen, the toilets and the engine-room hatch.
//
// Phone performance: the floor is one strip mesh with one tiled texture, everything else uses shared
// plain materials and is merged with the rest of the launch; the seated passengers are one instanced
// crowd, shown in proportion to the load.

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function rnd(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

// the deck floor covered with mats: woven reed mats (shital pati), plastic mats, cotton blankets and
// bedrolls, bags; one tile covers 6 m across by 8 m along
const TILE_X = 6, TILE_Z = 8;
let floorM;
function floorMaterial() {
  if (floorM) return floorM;
  const PX = 64;   // pixels per metre
  const c = canvas(TILE_X * PX, TILE_Z * PX), x = c.getContext('2d');
  const r = rnd(77);
  x.fillStyle = '#6b6d6c'; x.fillRect(0, 0, c.width, c.height);          // painted steel deck
  x.fillStyle = 'rgba(0,0,0,0.12)';
  for (let k = 0; k < c.height; k += PX * 1.2) x.fillRect(0, k, c.width, 2);
  // muted, sun-faded colours: reed mats, old plastic mats, cotton kantha and blankets
  const mats = [
    ['#bfa673', '#9c8350'], ['#c8b585', '#8a5a3e'], ['#9a4a40', '#c9b893'], ['#4f6f93', '#b9b5a8'],
    ['#5b7f62', '#b8ad86'], ['#76567d', '#bca77a'], ['#a8703e', '#6a4a30'], ['#cfc8b6', '#8a4a50']
  ];
  for (let i = 0; i < 34; i++) {
    const [a, b] = mats[Math.floor(r() * mats.length)];
    const w = (0.9 + r() * 0.9) * PX, h = (1.6 + r() * 0.5) * PX;
    const px = r() * c.width, py = r() * c.height, rot = (r() - 0.5) * 0.5 + (r() < 0.3 ? Math.PI / 2 : 0);
    x.save(); x.translate(px, py); x.rotate(rot);
    x.fillStyle = a; x.fillRect(-w / 2, -h / 2, w, h);
    // woven stripes or a checked pattern, and a border
    x.fillStyle = b;
    if (r() < 0.75) for (let k = -h / 2 + 6; k < h / 2; k += 9) x.fillRect(-w / 2, k, w, 2);
    else for (let u = -w / 2; u < w / 2; u += 14) for (let v = -h / 2 + ((u / 14) & 1) * 14; v < h / 2; v += 28) x.fillRect(u, v, 7, 14);
    x.strokeStyle = b; x.lineWidth = 4; x.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
    // a pillow, or a bag at the head of the mat
    if (r() < 0.7) { x.fillStyle = r() < 0.5 ? '#efe9dc' : '#3a3d48'; x.fillRect(-w * 0.35, -h / 2 + 4, w * 0.7, 14); }
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  floorM = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 });
  return floorM;
}

let geos;
function parts() {
  if (geos) return geos;
  geos = {
    pillar: new THREE.CylinderGeometry(0.09, 0.09, 1, 6),
    sack: new THREE.BoxGeometry(0.72, 0.36, 0.48),
    bundle: new THREE.BoxGeometry(1.1, 0.8, 0.9),
    step: new THREE.BoxGeometry(1.2, 0.08, 0.32),
    stringer: new THREE.BoxGeometry(0.08, 0.3, 1)
  };
  return geos;
}

// o: { r (half-width inside the walls), y (deck level), fore (z of the rounded front), zc (centre of the
//      front's curve), aft, Hf (clear height), sheer(v), seed, roomM (the material for the aft block),
//      lampM (ceiling lamp material) }
// returns the spots for the seated passengers
export function buildOpenDeck(body, o) {
  const { r, y, zc, aft, Hf, sheer, roomM, lampM } = o;
  const rand = rnd(o.seed);
  const P = parts();
  const floorY = (z) => Math.max(y, sheer(-z)) + 0.03;
  const steel = mat('#e9e6df', { roughness: 0.6 });
  const spots = [];

  // the aft block: canteen, toilets and the engine-room hatch, across the middle of the deck
  const roomL = 6, roomW = Math.min(2 * r - 4.2, 7.5), roomZ0 = aft - 2.2 - roomL;
  const room = new THREE.Mesh(new THREE.BoxGeometry(roomW, Hf, roomL), roomM);
  room.position.set(0, y + Hf / 2, roomZ0 + roomL / 2);
  // the cabin texture repeats every cabTile metres
  const uv = room.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (i < 8 ? roomL : roomW) / (o.cabTile || 4));
  body.add(room);

  // the floor with its mats: from just behind the curved front to the stern gallery
  const z0 = zc - r * 0.6, z1 = aft + 1.0, hw = r - 0.55, N = Math.ceil((z1 - z0) / 2);
  {
    const pos = [], uvs = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const z = z0 + (z1 - z0) * i / N;
      // the front is round: narrow the floor near it
      const dz = Math.max(0, zc - z), half = dz > 0 ? Math.sqrt(Math.max(0, r * r - dz * dz)) - 0.55 : hw;
      const fy = floorY(z);
      pos.push(-half, fy, z, half, fy, z);
      uvs.push(-half / TILE_X, -z / TILE_Z, half / TILE_X, -z / TILE_Z);
    }
    for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    body.add(new THREE.Mesh(g, floorMaterial()));
  }

  // two rows of pillars holding up the deck above
  const px = r * 0.42;
  for (let z = zc + 1.5; z < roomZ0 - 0.5; z += 4.2) {
    for (const sx of [-1, 1]) {
      const fy = floorY(z) - 0.03, h = y + Hf - fy;
      const p = new THREE.Mesh(P.pillar, steel);
      p.scale.y = h;
      p.position.set(sx * px, fy + h / 2, z);
      body.add(p);
    }
  }
  // tube lights down the middle of each half of the hall
  for (const sx of [-1, 1]) {
    const L = roomZ0 - zc;
    const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.5, L), lampM);
    const u = lp.geometry.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setY(i, u.getY(i) * L / 2.5);
    lp.rotation.x = Math.PI / 2;
    lp.position.set(sx * px * 1.25, y + Hf - 0.02, zc + L / 2);
    body.add(lp);
  }

  // the stair up to the cabin decks, on the centre line near the front
  {
    const sz = zc + 1.2, rise = Hf + 0.7, run = 3.6, n = 12;
    const sy0 = floorY(sz + run) - 0.03;
    for (let k = 0; k < n; k++) {
      const s = new THREE.Mesh(P.step, steel);
      s.position.set(0, sy0 + (k + 1) * rise / (n + 1), sz + run - (k + 0.5) * run / n);
      body.add(s);
    }
    for (const sx of [-1, 1]) {
      const st = new THREE.Mesh(P.stringer, steel);
      st.scale.z = Math.hypot(run, rise);
      st.rotation.x = Math.atan2(rise, run);
      st.position.set(sx * 0.64, sy0 + rise / 2, sz + run / 2);
      body.add(st);
    }
  }

  // cargo: piles of jute sacks and bundles under blue tarpaulin, beside the aft block and near the front
  const jute = mat('#c9b48a', { roughness: 1 }), jute2 = mat('#b39a6a', { roughness: 1 }), tarp = mat('#2f5fa0', { roughness: 0.8 });
  const pile = (cx, cz, nx, nz, layers) => {
    for (let l = 0; l < layers; l++) for (let a = 0; a < nx - l; a++) for (let b = 0; b < nz; b++) {
      const s = new THREE.Mesh(P.sack, (a + b + l) % 3 ? jute : jute2);
      s.position.set(cx + (a - (nx - l - 1) / 2) * 0.74, floorY(cz) + 0.18 + l * 0.34, cz + (b - (nz - 1) / 2) * 0.5);
      s.rotation.y = (rand() - 0.5) * 0.15;
      body.add(s);
    }
  };
  const side = roomW / 2 + 1.0;
  pile(side + 0.4, roomZ0 + 2.0, 3, 4, 3);
  pile(-side - 0.4, roomZ0 + 3.5, 3, 3, 2);
  for (const [bx, bz] of [[-px - 1.2, zc + 3], [px + 1.1, zc + 5.5], [-px + 1.4, roomZ0 - 2]]) {
    const b = new THREE.Mesh(P.bundle, tarp);
    b.position.set(bx, floorY(bz) + 0.4, bz);
    b.rotation.y = rand() * 0.6;
    body.add(b);
  }

  // where deck passengers sit on their mats: a loose grid, clear of the stair, the pillars and the cargo
  for (let z = zc + 0.5; z < roomZ0 - 0.6; z += 1.25) {
    for (let x = -hw + 0.7; x < hw - 0.6; x += 1.15) {
      const zz = z + (rand() - 0.5) * 0.7, xx = x + (rand() - 0.5) * 0.6;
      if (Math.abs(xx) < 1.0 && zz < zc + 5.2) continue;                  // the stair
      if (Math.abs(xx) < 0.6) continue;                                     // the gangway down the middle, where the hawkers walk
      if (Math.abs(Math.abs(xx) - px) < 0.35) continue;                     // a pillar row
      if (zz < zc && Math.hypot(xx, zz - zc) > r - 1.0) continue;          // the round front
      // about a third are lying down asleep on their mats, the rest sit
      const lie = rand() < 0.32;
      spots.push({ x: xx, y: floorY(zz) - 0.03, z: zz, rot: lie ? (rand() < 0.5 ? 0 : Math.PI) + (rand() - 0.5) * 0.3 : rand() * 6.28, sy: 0.6, lie });
    }
  }
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  const out = spots.slice(0, 110);
  // the middle gangway, for the people who walk about the hall (deckLife.js)
  out.aisle = { z0: zc + 5.6, z1: roomZ0 - 0.8, y: floorY, side: px + 0.55 };
  return out;
}
