import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { facadeTex, shopTex, colonialTex, rawTex, adsTex } from './textures.js';

// Towns and cities on the banks, built from merged boxes so a whole town is a few draw calls.
// Three kinds of building, each with its own facade texture:
//   apt  painted apartment blocks with balconies (most of Dhaka)
//   col  old colonial-era buildings with arched windows and shutters (Old Dhaka)
//   raw  unpainted concrete frames with brick infill (everywhere, often still being built)
// Old Dhaka also gets its riverfront: an embankment wall, a promenade and road, steps down to the water
// and rows of small wooden boats. Keraniganj gets yards with sand, brick and tin godowns.

const FLOOR = { apt: 3.2, raw: 3.2, col: 12.8 / 3 };
const TILE_FLOORS = { apt: 4, raw: 4, col: 3 };
const PALETTE = {
  apt: ['#e3d3b0', '#c9a57a', '#efe6d6', '#c59872', '#a9bcc4', '#dcbc86', '#e8d6b0', '#d38a66', '#b7d0c4', '#e0c2bb', '#c7c3d9', '#ecebe2', '#9ec0d0', '#d9b0a0', '#bfc7a0'],
  col: ['#e2c79a', '#d9b38a', '#e8d8c0', '#c98d6a', '#d9a7a0', '#c4cfa8', '#e6d2a8', '#bfa58a'],
  raw: ['#d0cbc2', '#c4beb2', '#dad4ca', '#bdb8ae', '#cfc8b8']
};
const TIN = ['#8a9096', '#7f8a90', '#9a5a44', '#6f7a80', '#a7a28f', '#7c8a74'];
const BOAT_PAINT = ['#2f6fb2', '#2f8f5a', '#c0392b', '#e0b040', '#3aa0c8', '#7a4a2e', '#f2efe6', '#5a3d24'];
const GREY = new THREE.Color('#a8a296');

// a box whose side faces carry a facade texture sized in metres; darker toward the ground (dirt and damp)
function facadeBox(across, h, along, color, tileFloors, r) {
  const g = new THREE.BoxGeometry(across, h, along);
  const uv = g.attributes.uv, pos = g.attributes.position;
  const c = new THREE.Color(color), cols = [];
  const offU = Math.floor(r() * 4) / 4, offV = Math.floor(r() * tileFloors) / tileFloors;
  for (let f = 0; f < 6; f++) {
    const fw = f < 2 ? along : across;
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f === 2 || f === 3) uv.setXY(i, 0.008, 0.992);
      else uv.setXY(i, uv.getX(i) * fw / 16 + offU, uv.getY(i) * h / 12.8 + offV);
      const y = pos.getY(i) + h / 2;
      const v = f === 2 ? 0.72 : 0.74 + 0.26 * Math.min(1, y / 7);
      cols.push(c.r * v, c.g * v, c.b * v);
    }
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return g;
}

// a plain painted box (walls, slabs, roofs, roads), optionally darker at the bottom
function plainBox(across, h, along, color, grime = 0) {
  const g = new THREE.BoxGeometry(across, h, along);
  return tint(g, color, grime, h);
}

function tint(g, color, grime, h) {
  const pos = g.attributes.position, c = new THREE.Color(color), cols = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + h / 2;
    const v = 1 - grime * (1 - Math.min(1, y / Math.max(1, h)));
    cols.push(c.r * v, c.g * v, c.b * v);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return g;
}

export class CityGeo {
  constructor() {
    this.chunks = new Map();
    this.boats = [];
  }
  ch(z) {
    const c = Math.floor(-z / 500);
    if (!this.chunks.has(c)) this.chunks.set(c, { apt: [], col: [], raw: [], shops: [], plain: [], ads: [], glow: [] });
    return this.chunks.get(c);
  }
  // put a geometry built around its own origin at (x, y, z), turned by rot; (lx, ly, lz) is an offset in the turned frame
  put(kind, g, x, y, z, rot, lx = 0, ly = 0, lz = 0) {
    g.translate(lx, ly, lz);
    g.rotateY(rot);
    g.translate(x, y, z);
    this.ch(z)[kind].push(g);
  }
  plain(x, y, z, rot, across, h, along, color, grime = 0, lx = 0, lz = 0) {
    this.put('plain', plainBox(across, h, along, color, grime), x, y + h / 2, z, rot, lx, 0, lz);
  }
  shop(x, y, z, rot, across, along, r) {
    const g = new THREE.BoxGeometry(across + 0.3, 4, along + 0.3);
    const su = g.attributes.uv;
    const off = Math.floor(r() * 8) / 8;
    for (let f = 0; f < 6; f++) {
      const fw = f < 2 ? along : across;
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        if (f === 2 || f === 3) su.setXY(i, 0.5, 0.02);
        else su.setXY(i, su.getX(i) * fw / 16 + off, su.getY(i));
      }
    }
    this.put('shops', g, x, y + 2, z, rot);
  }
  // a rooftop advert board facing `face` (+1 or -1 along local x)
  billboard(x, y, z, rot, lx, face, idx) {
    const g = new THREE.BoxGeometry(0.3, 3.6, 8);
    const uv = g.attributes.uv;
    const u0 = (idx % 2) * 0.5, v1 = 1 - Math.floor(idx / 2) * 0.5;
    for (let f = 0; f < 6; f++) {
      for (let k = 0; k < 4; k++) {
        const i = f * 4 + k;
        if (f < 2) uv.setXY(i, u0 + 0.01 + uv.getX(i) * 0.48, v1 - 0.49 + uv.getY(i) * 0.48);
        else uv.setXY(i, 0.002, 0.998);
      }
    }
    this.put('ads', g, x, y + 4.8, z, rot, lx, 0, 0);
    for (const sz of [-3, 3]) this.plain(x, y, z, rot, 0.25, 3.2, 0.25, '#5d6166', 0, lx - face * 0.3, sz);
  }
  boat(x, z, rot, paint, roof) {
    this.boats.push({ x, z, rot, paint, roof });
  }

  build(shadows) {
    const mk = (t) => new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissive, emissive: '#ffffff', emissiveIntensity: 0, vertexColors: true, roughness: 0.9 });
    const st = shopTex();
    const mats = {
      apt: mk(facadeTex()), col: mk(colonialTex()), raw: mk(rawTex()),
      shops: new THREE.MeshStandardMaterial({ map: st.map, emissiveMap: st.emissive, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.9 }),
      plain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }),
      ads: new THREE.MeshStandardMaterial({ map: adsTex(), emissiveMap: adsTex(), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.7 }),
      glow: new THREE.MeshBasicMaterial({ color: '#4a4535' })
    };
    const out = [];
    for (const ch of this.chunks.values()) {
      for (const k of Object.keys(mats)) {
        if (!ch[k].length) continue;
        const m = new THREE.Mesh(mergeGeometries(ch[k]), mats[k]);
        m.receiveShadow = shadows;   // town blocks cast no shadow: long blocky shadows on the water looked wrong
        m.castShadow = shadows && (k === 'plain');
        out.push(m);
      }
    }
    out.push(...this.buildBoats(shadows));
    const setNight = (n) => {
      mats.apt.emissiveIntensity = mats.raw.emissiveIntensity = n * 1.25;
      mats.col.emissiveIntensity = n * 1.1;
      mats.shops.emissiveIntensity = n * 0.9;
      mats.ads.emissiveIntensity = n * 0.6;
      mats.glow.color.set(n > 0.3 ? '#ffe0a0' : '#4a4535');
    };
    return { meshes: out, setNight };
  }

  // small wooden boats tied up at the banks: painted hulls, some with a bamboo roof (chhoi)
  buildBoats(shadows) {
    if (!this.boats.length) return [];
    const L = 8.5, hw = 1.05;
    const s = new THREE.Shape();
    s.moveTo(0, -L / 2);
    s.quadraticCurveTo(hw, -L / 4, hw, 0);
    s.quadraticCurveTo(hw, L / 4, 0, L / 2);
    s.quadraticCurveTo(-hw, L / 4, -hw, 0);
    s.quadraticCurveTo(-hw, -L / 4, 0, -L / 2);
    const hull = new THREE.ExtrudeGeometry(s, { depth: 0.8, bevelEnabled: false, curveSegments: 4 });
    hull.rotateX(-Math.PI / 2);
    hull.translate(0, -0.35, 0);
    tint(hull, '#ffffff', 0.45, 0.8);
    const inside = tint(new THREE.BoxGeometry(hw * 1.5, 0.05, L * 0.62).translate(0, 0.42, 0), '#4a3524', 0, 0.05);
    hull.deleteAttribute('uv'); inside.deleteAttribute('uv');
    const hullGeo = mergeGeometries([hull.index ? hull.toNonIndexed() : hull, inside.toNonIndexed()]);
    hullGeo.computeVertexNormals();
    const roofGeo = new THREE.CylinderGeometry(0.95, 0.95, 2.8, 8, 1, true, -Math.PI / 2, Math.PI);
    roofGeo.rotateX(-Math.PI / 2);   // arch upward, running along the boat
    roofGeo.translate(0, 0.4, 0.3);
    const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#a88c55', roughness: 1, side: THREE.DoubleSide });
    const chunks = new Map();
    for (const b of this.boats) {
      const c = Math.floor(-b.z / 500);
      if (!chunks.has(c)) chunks.set(c, []);
      chunks.get(c).push(b);
    }
    const out = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), col = new THREE.Color();
    for (const list of chunks.values()) {
      const hulls = new THREE.InstancedMesh(hullGeo, hullMat, list.length);
      const roofed = list.filter((b) => b.roof);
      const roofs = roofed.length ? new THREE.InstancedMesh(roofGeo, roofMat, roofed.length) : null;
      list.forEach((b, i) => {
        q.setFromAxisAngle(Y, b.rot);
        m.compose(p.set(b.x, 0, b.z), q, one);
        hulls.setMatrixAt(i, m);
        hulls.setColorAt(i, col.set(b.paint));
      });
      roofed.forEach((b, i) => {
        q.setFromAxisAngle(Y, b.rot);
        m.compose(p.set(b.x, 0, b.z), q, one);
        roofs.setMatrixAt(i, m);
      });
      for (const im of [hulls, roofs]) {
        if (!im) continue;
        im.castShadow = shadows; im.receiveShadow = shadows;
        im.computeBoundingSphere();
        out.push(im);
      }
    }
    return out;
  }
}

// Build every town of the leg. ctx: { river, r, free, place, groundAt, low, tank(x, y, z) }.
// Returns the CityGeo (not yet built) and collision circles for the boats tied up at the banks.
export function buildTowns(leg, ctx) {
  const { river, r, free, place, groundAt, low, tank, tree } = ctx;
  const city = new CityGeo();
  const circles = [];
  const L = river.L;
  const rotAt = (s) => -river.dir(s);

  // a row of boats tied up side by side, bows to the bank
  const boatRow = (s, side, n) => {
    for (let k = 0; k < n; k++) {
      const sk = s + (k - n / 2) * 2.5;
      const dir = river.dir(sk);
      const P = place(sk, side, -4.9 - r() * 0.8);
      const rot = Math.atan2(-side * Math.cos(dir), -side * Math.sin(dir)) + (r() - 0.5) * 0.25;
      city.boat(P.x, P.z, rot, BOAT_PAINT[Math.floor(r() * BOAT_PAINT.length)], r() < 0.4);
      if (k % 2 === 0) circles.push({ x: P.x, s: -P.z, r: 3.2 });
    }
  };

  for (const town of leg.towns || []) {
    const side = town.side, kind = town.kind || 'town';
    const s0 = Math.max(-880, town.from * L), s1 = Math.min(L + 880, town.to * L);
    let dStart = 12;

    // ---- the riverfront ----
    if (kind === 'oldDhaka') {
      // Buckland Bund: embankment wall at the water, a promenade with a railing and the road behind
      dStart = 17;
      let seg = 0, nextSteps = s0 + 60 + r() * 80;
      for (let s = s0; s < s1; s += 10, seg++) {
        if (!free(s, side, 2) || !free(s, side, 15)) continue;
        const rot = rotAt(s), P = (d) => place(s, side, d);
        const steps = s > nextSteps;
        const pr = P(10.85);
        city.plain(pr.x, -0.4, pr.z, rot, 8.5, 2.05, 10.4, '#4d4d50');                 // road
        if (steps) {
          // ghat steps down into the water, and boats waiting at the bottom
          nextSteps = s + 110 + r() * 120;
          for (let k = 0; k < 8; k++) {
            const q = P(6.1 - k);
            city.plain(q.x, -1.6, q.z, rot, 1.02, 3.3 - k * 0.4, 12, '#9b958a', 0.3);
          }
          boatRow(s, side, 5 + Math.floor(r() * 9));
          continue;
        }
        const w = P(0.4), pm = P(4.1), rail = P(-0.7);
        city.plain(w.x, -1.6, w.z, rot, 2.4, 3.35, 10.4, '#8f8b80', 0.55);              // wall, stained at the waterline
        city.plain(pm.x, -0.5, pm.z, rot, 5, 2.2, 10.4, '#a8a294');                     // promenade
        city.plain(rail.x, 1.75, rail.z, rot, 0.12, 0.95, 10.4, '#d6d1c4');               // railing
        if (seg % 3 === 0) {
          const lp = P(6.4), hd = P(5.4);
          city.plain(lp.x, 1.7, lp.z, rot, 0.18, 7, 0.18, '#7d8288');
          city.put('glow', new THREE.BoxGeometry(0.7, 0.25, 0.45), hd.x, 8.6, hd.z, rot);
        }
        if (r() < 0.05) boatRow(s, side, 3 + Math.floor(r() * 4));
      }
    } else if (kind === 'keraniganj') {
      // yards along the water: sand heaps, brick stacks, tin godowns and boats pulled up on the mud
      dStart = 36;
      for (let s = s0; s < s1; s += 20) {
        if (!free(s, side, 34)) continue;
        const rot = rotAt(s), u = r();
        if (u < 0.22) {
          const P = place(s, side, 9 + r() * 12), rad = 4 + r() * 5, h = 2.5 + r() * 2.5;
          const g = tint(new THREE.ConeGeometry(rad, h, 9), r() < 0.5 ? '#d2b47a' : '#c9a464', 0.15, h);
          city.put('plain', g, P.x, groundAt(12) + h / 2 - 0.3, P.z, rot);
        } else if (u < 0.45) {
          const P = place(s, side, 14 + r() * 6), a = 12 + r() * 5, b = 15 + r() * 10, h = 5 + r() * 2.5;
          const tin = TIN[Math.floor(r() * TIN.length)];
          city.plain(P.x, groundAt(10), P.z, rot, a, h, b, tin, 0.3);
          city.plain(P.x, groundAt(10) + h, P.z, rot, a + 1.2, 0.35, b + 1.2, '#6b7075');
        } else if (u < 0.6) {
          boatRow(s, side, 3 + Math.floor(r() * 5));
        } else if (u < 0.72) {
          for (let k = 0; k < 3; k++) {
            const P = place(s + k * 4, side, 8 + r() * 10);
            city.plain(P.x, groundAt(10), P.z, rot + (r() - 0.5) * 0.3, 3, 1.4 + r(), 6, '#9b5640', 0.2);
          }
        }
      }
    } else {
      // a small town: a market of tin stalls at the landing and boats along the bank
      dStart = 15;
      for (let s = s0; s < s1; s += 26) {
        if (!free(s, side, 14)) continue;
        const rot = rotAt(s), u = r();
        if (u < 0.35) boatRow(s, side, 2 + Math.floor(r() * 5));
        else if (u < 0.6) {
          const P = place(s, side, 8 + r() * 3);
          city.plain(P.x, groundAt(8), P.z, rot, 6, 2.6, 10 + r() * 6, TIN[Math.floor(r() * TIN.length)], 0.3);
          city.plain(P.x, groundAt(8) + 2.6, P.z, rot, 7, 0.25, 12 + r() * 4, '#7f8a90');
        }
      }
    }

    // ---- rows of buildings packed along streets parallel to the river ----
    const depth = town.depth * (low ? 0.6 : 1);
    let d = dStart, row = 0;
    const face = -side;    // the river is this way along each building's local x
    while (d < depth) {
      const rowD = 9 + r() * 7;
      const far = d / depth;
      let s = s0 + r() * 6;
      while (s < s1) {
        const along = 6 + r() * 8;
        const sm = s + along / 2;
        const edge = Math.min(sm - s0, s1 - sm) / 120;
        const build = r() < town.dens * Math.min(1, edge + 0.3) * (1 - far * 0.35);
        if (!build && town.trees && r() < town.trees * 2.2 && free(sm, side, d + rowD / 2)) {
          // an empty plot: a tree or two (mango, jackfruit, coconut)
          const P = place(sm + (r() - 0.5) * 3, side, d + rowD * (0.3 + r() * 0.4));
          tree(P.x, groundAt(d), P.z);
        }
        if (build && free(sm, side, d + rowD) && free(sm, side, d)) {
          const P = place(sm, side, d + rowD / 2);
          const gy = groundAt(d);
          const u = r();
          const style = kind === 'oldDhaka' ? (u < 0.28 ? 'col' : u < 0.5 ? 'raw' : 'apt')
            : kind === 'keraniganj' ? (u < 0.5 ? 'raw' : u < 0.58 ? 'col' : 'apt')
            : kind === 'chandpur' ? (u < 0.3 ? 'raw' : u < 0.45 ? 'col' : u < 0.62 ? 'apt' : 'tin')
            : (u < 0.38 ? 'raw' : u < 0.45 ? 'col' : u < 0.75 ? 'apt' : 'tin');
          if (style === 'tin') {
            // a single-storey shop or house: brick or plastered walls under a corrugated tin roof
            const across = rowD - 1 - r() * 3, wAl = along - 0.6, h = 3 + r() * 1.2, gy = groundAt(d);
            const P = place(sm, side, d + rowD / 2);
            const rot = -river.dir(sm) + (r() - 0.5) * 0.1;
            const wall = r() < 0.5 ? '#c9c2b2' : r() < 0.5 ? '#9b5640' : '#d8cfa8';
            city.plain(P.x, gy - 0.3, P.z, rot, across, h, wAl, wall, 0.35);
            city.plain(P.x, gy - 0.3 + h, P.z, rot + (r() - 0.5) * 0.04, across + 1, 0.3, wAl + 1, TIN[Math.floor(r() * TIN.length)]);
            if (row === 0 && r() < 0.6) city.shop(P.x, gy - 0.5, P.z, rot, across, wAl, r);
            s += along + 0.3;
            continue;
          }
          let h = style === 'col'
            ? 8 + r() * 9
            : town.minH + Math.pow(r(), kind === 'chandpur' || kind === 'town' ? 1.9 : 1.3) * (town.maxH - town.minH) * (row === 0 ? 0.85 : 1);
          const floors = Math.max(1, Math.round(h / FLOOR[style]));
          h = floors * FLOOR[style] + 0.5;
          const rot = -river.dir(sm) + (r() - 0.5) * 0.06;
          const across = rowD - 0.5 - r() * 2;
          const pal = PALETTE[style];
          const color = new THREE.Color(pal[Math.floor(r() * pal.length)]);
          if (style !== 'raw') color.lerp(GREY, r() * 0.35);   // faded paint
          const base = gy - 0.6;
          const wAlong = along - 0.4;
          city.put(style, facadeBox(across, h, wAlong, color, TILE_FLOORS[style], r), P.x, base + h / 2, P.z, rot);
          if (row < 2 && r() < 0.85) city.shop(P.x, base, P.z, rot, across, wAlong, r);
          let top = base + h;
          // a narrower top on some tall blocks
          if (style !== 'col' && floors >= 7 && r() < 0.3) {
            const f2 = 2 + Math.floor(r() * 3), h2 = f2 * FLOOR[style];
            city.put(style, facadeBox(across * 0.7, h2, wAlong * 0.75, color, TILE_FLOORS[style], r), P.x, top + h2 / 2, P.z, rot);
            top += h2;
          }
          // balconies with railings on the river side of the front rows
          if (style === 'apt' && row < 2 && r() < 0.55) {
            const bc = color.clone().multiplyScalar(0.93).getStyle(), rc = r() < 0.5 ? '#3b3d40' : bc;
            for (let k = 1; k < floors; k++) {
              const y = base + k * FLOOR.apt;
              city.plain(P.x, y - 0.08, P.z, rot, 1.1, 0.16, wAlong * 0.7, bc, 0, face * (across / 2 + 0.55), 0);
              city.plain(P.x, y + 0.08, P.z, rot, 0.06, 0.95, wAlong * 0.7, rc, 0, face * (across / 2 + 1.07), 0);
            }
          }
          const cr = Math.cos(rot), sr = Math.sin(rot);
          // rooftop: water tanks, a stair room, a tin shed, now and then an advert board or a mobile mast
          const nt = r() < 0.7 ? 1 + Math.floor(r() * 3) : 0;
          for (let k = 0; k < nt; k++) {
            const ox = (r() - 0.5) * (across - 2.5), oz = (r() - 0.5) * (wAlong - 2.5);
            tank(P.x + ox * cr + oz * sr, base + h, P.z - ox * sr + oz * cr);
          }
          const roofR = r();
          if (roofR < 0.45) city.plain(P.x, base + h - 0.1, P.z, rot, 3, 2.8, 3, '#d8d2c4', 0.2, -face * 1.5, 0);
          else if (roofR < 0.62) {
            const tin = TIN[Math.floor(r() * TIN.length)];
            city.plain(P.x, base + h - 0.1, P.z, rot, across * 0.5, 2.4, wAlong * 0.5, tin, 0.2, -face * across * 0.2, 0);
          }
          if (row < 2 && h > 12 && r() < 0.09) city.billboard(P.x, top, P.z, rot, face * (across / 2 - 1.2), face, Math.floor(r() * 4));
          else if (h > 10 && r() < 0.012) {
            const mh = 16 + r() * 10;
            const mast = tint(new THREE.CylinderGeometry(0.35, 1.5, mh, 3), '#9da3a8', 0, mh);
            city.put('plain', mast, P.x, top + mh / 2, P.z, rot);
            for (let k = 0; k < 3; k++) city.plain(P.x, top + mh - 3, P.z, rot + k * 2.09, 0.25, 2, 0.7, '#ececec', 0, 0.6, 0);
          }
        }
        s += along + (r() < 0.25 ? 2 + r() * 4 : 0.3);
      }
      d += rowD + 3 + r() * 4;   // a lane between rows
      row++;
    }
  }
  return { city, circles };
}
