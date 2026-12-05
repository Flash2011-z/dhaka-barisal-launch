import * as THREE from 'three';
import { mat } from '../world/mats.js';

// Fittings added to every launch by launchBuilder.js: the stern (rudders, the name and port of
// registry on the transom, mooring bollards, the national flag on a staff at the stern), the life-raft
// canisters on the roof, and the black plastic water tanks on the top cabin roof.
//
// Phone performance: everything here uses shared geometry and the shared plain materials from mats.js
// (the same colours the launch already uses), so after mergeStatic it adds at most two draw calls per
// launch: the transom lettering, and the orange raft straps on launches without 3D lifebuoys. The flag
// material is now shared by every launch, which saves one. The moored launches get lower-polygon versions.

const DARK = () => mat('#222');                                   // same as the bollards
const WHITE = () => mat('#f6f4ee', { roughness: 0.5 });           // same as the wheelhouse
const STEEL = () => mat('#6f747a', { roughness: 0.95 });          // same as the bow flagpole
const ORANGE = () => mat('#ff5a14', { roughness: 0.6 });          // same as the lifebuoys

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// the Bangladesh flag: one material for every launch
let flagM;
export function flagMaterial() {
  if (flagM) return flagM;
  const c = canvas(60, 36), x = c.getContext('2d');
  x.fillStyle = '#006a4e'; x.fillRect(0, 0, 60, 36);
  x.fillStyle = '#f42a41'; x.beginPath(); x.arc(27, 18, 11, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  flagM = new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide });
  return flagM;
}

// ---------------- the stern ----------------
// opts: hl, B, sheer(v), hw0 (half-width of the transom at the deck), topY, topAft, detail
export function addStern(body, spec, o) {
  const { hl, sheer, hw0, topY, topAft, detail } = o;
  const yDeck = sheer(-hl);
  // the name and the port of registry painted across the transom, as on the real launches
  {
    const W = hw0 * 1.6, H = Math.min(1.35, yDeck - 1.25);
    const PW = 1024, PH = Math.round(PW * H / W);
    const c = canvas(PW, PH), x = c.getContext('2d');
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = spec.nameCol || spec.stripe;
    x.font = `bold ${Math.round(PH * 0.58)}px "Hind Siliguri", Arial, sans-serif`;
    x.fillText(spec.bn, PW / 2, PH * 0.35, PW * 0.94);
    x.font = `bold ${Math.round(PH * 0.3)}px "Hind Siliguri", Arial, sans-serif`;
    x.fillText(`${spec.name}  ·  ঢাকা`, PW / 2, PH * 0.78, PW * 0.8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H),
      new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.3, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(0, 1.05 + H / 2, hl + 0.03);
    body.add(m);
  }
  // twin rudders behind the transom: the tops of the blades show at the waterline, the stocks run up
  // into the hull
  {
    const blade = new THREE.BoxGeometry(0.14, 2.6, 1.5);
    const stock = new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6);
    for (const sx of [-1, 1]) {
      const bx = sx * hw0 * 0.42;
      const b = new THREE.Mesh(blade, DARK());
      b.position.set(bx, -0.75, hl + 0.55);
      body.add(b);
      const s = new THREE.Mesh(stock, DARK());
      s.position.set(bx, 1.0, hl + 0.12);
      body.add(s);
    }
  }
  // mooring bollards at the stern corners
  {
    const g = new THREE.CylinderGeometry(0.28, 0.28, 0.55, detail ? 8 : 6);
    for (const sx of [-1, 1]) {
      const b = new THREE.Mesh(g, DARK());
      b.position.set(sx * (hw0 - 0.8), sheer(-hl + 0.7) + 0.27, hl - 0.7);
      body.add(b);
    }
  }
  // the national flag on a staff at the after end of the roof, streaming aft
  {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 5), STEEL());
    pole.position.set(0, topY + 2.3, topAft - 0.45);
    body.add(pole);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.96), flagMaterial());
    f.position.set(0, topY + 4.1, topAft - 0.45 + 0.82);
    f.rotation.y = Math.PI / 2;
    body.add(f);
  }
}

// ---------------- life rafts ----------------
// White glass-fibre canisters with orange straps, in cradles tilted outboard along both edges of the
// roof, so the crew can roll them over the side. More rafts on launches licensed for more passengers.
const raftGeo = {};
function raftParts(detail) {
  const k = detail ? 'd' : 's';
  if (raftGeo[k]) return raftGeo[k];
  const seg = detail ? 10 : 6;
  const can = new THREE.CapsuleGeometry(0.34, 0.95, detail ? 3 : 2, seg);
  can.rotateX(Math.PI / 2);
  const strap = new THREE.CylinderGeometry(0.355, 0.355, 0.08, seg, 1, true);
  strap.rotateX(Math.PI / 2);
  const cradle = new THREE.BoxGeometry(0.85, 0.1, 0.12);
  const leg = new THREE.BoxGeometry(0.08, 0.32, 0.08);
  raftGeo[k] = { can, strap, cradle, leg };
  return raftGeo[k];
}

// z0..z1: the free stretch of roof (bow is -z); x: distance of the rack from the centre line
export function addLifeRafts(body, spec, { topY, x, z0, z1, detail }) {
  const P = raftParts(detail);
  let n = Math.max(2, Math.min(5, Math.round((spec.capacity || 900) / 230)));
  if (!detail) n = Math.min(n, 3);
  const gap = 1.95, span = (n - 1) * gap;
  const zc = (z0 + z1) / 2;
  if (z1 - z0 < span + 1.5) n = Math.max(1, Math.floor((z1 - z0 - 1.5) / gap) + 1);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const z = zc - ((n - 1) * gap) / 2 + i * gap;
      const g = new THREE.Group();
      g.position.set(sx * x, topY, z);
      for (const dz of [-0.45, 0.45]) {
        for (const lx of [-0.36, 0.36]) {
          const l = new THREE.Mesh(P.leg, STEEL());
          // the outboard legs are shorter, so the cradle leans toward the side
          const h = lx * sx > 0 ? 0.2 : 0.32;
          l.scale.y = h / 0.32;
          l.position.set(lx, h / 2, dz);
          g.add(l);
        }
        const c = new THREE.Mesh(P.cradle, STEEL());
        c.position.set(0, 0.3, dz);
        c.rotation.z = -sx * 0.16;
        g.add(c);
      }
      const can = new THREE.Group();
      can.position.set(0, 0.68, 0);
      can.rotation.z = -sx * 0.16;
      can.add(new THREE.Mesh(P.can, WHITE()));
      for (const dz of [-0.32, 0.32]) {
        const s = new THREE.Mesh(P.strap, ORANGE());
        s.position.z = dz;
        can.add(s);
      }
      g.add(can);
      body.add(g);
    }
  }
}

// ---------------- water tanks ----------------
// Black ribbed plastic tanks (the kind seen on every Dhaka roof) on a low steel stand, on the top cabin
// roof behind the name board. They hold the washing water for the toilets.
const tankGeo = {};
function tankParts(detail) {
  const k = detail ? 'd' : 's';
  if (tankGeo[k]) return tankGeo[k];
  const R = 0.55, pts = [new THREE.Vector2(0, 0), new THREE.Vector2(R * 0.9, 0), new THREE.Vector2(R, 0.06)];
  const ribs = detail ? 5 : 3;
  for (let i = 0; i < ribs; i++) {
    const y = 0.1 + i * (0.95 / ribs);
    pts.push(new THREE.Vector2(R, y), new THREE.Vector2(R * 0.94, y + 0.95 / ribs * 0.5));
  }
  pts.push(new THREE.Vector2(R, 1.06), new THREE.Vector2(R * 0.82, 1.17), new THREE.Vector2(R * 0.36, 1.23),
    new THREE.Vector2(R * 0.3, 1.23), new THREE.Vector2(R * 0.3, 1.3), new THREE.Vector2(0, 1.3));
  const tank = new THREE.LatheGeometry(pts, detail ? 10 : 7);
  const stand = new THREE.BoxGeometry(1.25, 0.22, 1.25);
  tankGeo[k] = { tank, stand };
  return tankGeo[k];
}

// spots: [[x, z], ...] on a roof at height y
export function addWaterTanks(body, { y, spots, detail }) {
  const P = tankParts(detail);
  for (const [x, z] of spots) {
    const s = new THREE.Mesh(P.stand, STEEL());
    s.position.set(x, y + 0.11, z);
    body.add(s);
    const t = new THREE.Mesh(P.tank, DARK());
    t.position.set(x, y + 0.22, z);
    body.add(t);
  }
}
