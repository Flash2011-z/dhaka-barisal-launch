import * as THREE from 'three';
import { vehicleTypes } from './vehicles.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng } from '../core/rng.js';
import { concreteTex } from './textures.js';
import { mergeStatic } from './merge.js';

// A concrete road bridge across the river, with piers in the water, lamps and moving traffic.
// Local frame: the span runs along x (across the river), the river flows along -z. y = 0 is the water.
// Launches pass through the wide navigation span in the middle.
export const NAV_HALF = 42;      // half width of the navigation span (between the two middle piers)
const PIER_STEP = 40;
const CLEAR = 23;                // underside of the deck above the water in the middle
const DECK_W = 12;

export class Bridge {
  constructor(river, def, s) {
    this.def = def;
    this.s = s;
    this.river = river;
    this.cx = river.center(s);
    this.theta = river.dir(s);
    // Where the water really ends along the bridge's own line, on each side. The river is not
    // perfectly straight, so the two banks can be at different distances from the centre.
    const bankAt = (sgn) => { let x = 0; while (x < 1500 && this.inWater(sgn * x)) x += 1; return x; };
    this.halfR = bankAt(1);
    this.halfL = bankAt(-1);
    this.half = Math.max(this.halfL, this.halfR);
    this.ramp = 230;
    this.flatR = this.halfR + 30;
    this.flatL = this.halfL + 30;
    this.endR = this.flatR + this.ramp;
    this.endL = this.flatL + this.ramp;
    this.end = Math.max(this.endL, this.endR);
    this.r = rng(Math.floor(s * 7 + 3));
    // pier positions across the span (local x)
    const xs = [];
    for (let x = NAV_HALF; x < this.endR - 10; x += PIER_STEP) xs.push(x);
    for (let x = NAV_HALF; x < this.endL - 10; x += PIER_STEP) xs.push(-x);
    this.pierX = xs.sort((a, b) => a - b);
    this.waterPiers = this.pierX.filter((x) => this.inWater(x, 2));
    this.navHalf = NAV_HALF;
  }

  // world position of a point on the bridge's line, x metres from the river centre
  worldAt(x) {
    return { x: this.cx + x * Math.cos(this.theta), s: this.s - x * Math.sin(this.theta) };
  }

  // is this point of the bridge line over water (with a margin in metres)?
  inWater(x, margin = 0) {
    const p = this.worldAt(x), rv = this.river;
    return Math.abs(p.x - rv.center(p.s)) < rv.width(p.s) / 2 - margin;
  }

  // how far past the bank this point of the line is (0 or less over water)
  landDist(x) {
    return x >= 0 ? x - this.halfR : -x - this.halfL;
  }

  deckY(x) {
    const flat = x >= 0 ? this.flatR : this.flatL, a = Math.abs(x);
    if (a <= flat) return CLEAR + 2.2 + 1.6 * (1 - (a / flat) ** 2);
    const k = Math.min(1, (a - flat) / this.ramp);
    return CLEAR + 2.2 + (groundY(a - (x >= 0 ? this.halfR : this.halfL)) + 0.25 - CLEAR - 2.2) * k;
  }

  build(quality) {
    const g = new THREE.Group();
    this.group = g;
    const conc = new THREE.MeshStandardMaterial({ color: '#d4d0c6', map: concreteTex(), roughness: 0.92 });
    const road = new THREE.MeshStandardMaterial({ color: '#3a3b3d', roughness: 0.95 });
    const rail = new THREE.MeshStandardMaterial({ color: this.def.rail || '#cfcac0', roughness: 0.7 });

    // deck as short boxes following the deck height
    const girders = [], roads = [], rails = [];
    const step = 8;
    for (let x = -this.endL; x < this.endR - 0.01; x += step) {
      const x1 = Math.min(this.endR, x + step);
      const y0 = this.deckY(x), y1 = this.deckY(x1);
      const len = Math.hypot(x1 - x, y1 - y0) + 0.2;
      const ang = Math.atan2(y1 - y0, x1 - x);
      const mx = (x + x1) / 2, my = (y0 + y1) / 2;
      const gb = new THREE.BoxGeometry(len, 2.2, DECK_W);
      gb.rotateZ(ang); gb.translate(mx, my - 1.1, 0);
      girders.push(gb);
      const rb = new THREE.BoxGeometry(len, 0.12, DECK_W - 1.4);
      rb.rotateZ(ang); rb.translate(mx, my + 0.02, 0);
      roads.push(rb);
      for (const z of [-DECK_W / 2 + 0.3, DECK_W / 2 - 0.3]) {
        const top = new THREE.BoxGeometry(len, 0.18, 0.3); top.rotateZ(ang); top.translate(mx, my + 1.1, z); rails.push(top);
        const wall = new THREE.BoxGeometry(len, 0.55, 0.22); wall.rotateZ(ang); wall.translate(mx, my + 0.3, z); rails.push(wall);
      }
    }
    // uvs of the girders in metres so the concrete texture does not stretch
    const gm = new THREE.Mesh(mergeGeometries(girders), conc);
    worldUV(gm.geometry, 10);
    // the road carries on over land past both ends, on a low earth embankment
    const appr = [], banks = [];
    for (const sgn of [-1, 1]) {
      const e = sgn > 0 ? this.endR : this.endL, len = 180;
      const y = this.deckY(sgn * e);
      const rb = new THREE.BoxGeometry(len, 0.4, DECK_W - 1.4); rb.translate(sgn * (e + len / 2 - 1), y - 0.1, 0); appr.push(rb);
      const eb = new THREE.BoxGeometry(len, 1.6, DECK_W + 6); eb.translate(sgn * (e + len / 2 - 1), y - 1.1, 0); banks.push(eb);
      // and the embankment under the end of the ramp, where the deck is low
      const eb2 = new THREE.BoxGeometry(70, 3, DECK_W + 4); eb2.translate(sgn * (e - 30), y - 1.2, 0); banks.push(eb2);
    }
    roads.push(...appr);
    g.add(gm, new THREE.Mesh(mergeGeometries(roads), road), new THREE.Mesh(mergeGeometries(rails), rail));
    g.add(new THREE.Mesh(mergeGeometries(banks), new THREE.MeshStandardMaterial({ color: '#6f6450', roughness: 1 })));

    // piers: two round columns under a cap beam, on a pile cap with a pointed cutwater in the water
    const cols = [], caps = [], foots = [];
    for (const x of this.pierX) {
      const top = this.deckY(x) - 2.2;
      const inWater = this.inWater(x, 2);
      const base = inWater ? 0.9 : groundY(this.landDist(x)) - 0.3;
      const h = top - 1.3 - base;
      if (h < 0.5) continue;
      for (const z of [-3.4, 3.4]) {
        const c = new THREE.CylinderGeometry(1.05, 1.15, h, 12); c.translate(x, base + h / 2, z); cols.push(c);
      }
      const cap = new THREE.BoxGeometry(2.6, 1.4, DECK_W - 0.5); cap.translate(x, top - 0.7, 0); caps.push(cap);
      if (inWater) {
        const s = new THREE.Shape();
        s.moveTo(-1.8, -5.2); s.lineTo(1.8, -5.2); s.lineTo(1.8, 4); s.lineTo(0, 6.4); s.lineTo(-1.8, 4); s.closePath();
        const f = new THREE.ExtrudeGeometry(s, { depth: 2.6, bevelEnabled: false });
        // the cutwater points upstream (+z) because the river flows toward -z
        f.rotateX(Math.PI / 2); f.translate(x, 0.9, 0);
        foots.push(f);
      }
    }
    const pm = new THREE.Mesh(mergeGeometries(cols), conc); worldUV(pm.geometry, 8);
    g.add(pm, new THREE.Mesh(mergeGeometries(caps), conc));
    if (foots.length) {
      const fm = new THREE.Mesh(mergeGeometries(foots), new THREE.MeshStandardMaterial({ color: '#6f6a5c', roughness: 1 }));
      g.add(fm);
    }
    // navigation lights and channel signs on the two middle piers
    const navM = new THREE.MeshBasicMaterial({ color: '#2a2a2a' });
    this.navM = navM;
    for (const x of [-NAV_HALF, NAV_HALF]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 3, 3), new THREE.MeshStandardMaterial({ color: '#e8e2d0' }));
      b.position.set(x, this.deckY(x) - 4.4, 6.3);
      g.add(b);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), navM);
      l.position.set(x, this.deckY(x) - 2.6, 6.6);
      g.add(l);
    }

    // lamp posts
    const lampN = Math.floor((this.endL + this.endR) / 28);
    const poleGeo = new THREE.CylinderGeometry(0.1, 0.14, 7, 5); poleGeo.translate(0, 3.5, 0);
    const armGeo = new THREE.BoxGeometry(0.12, 0.12, 2); armGeo.translate(0, 7, 1);
    const pole = mergeGeometries([poleGeo, armGeo]);
    const headGeo = new THREE.BoxGeometry(0.5, 0.25, 0.9); headGeo.translate(0, 6.85, 1.9);
    const poles = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: '#8c9196', metalness: 0.4, roughness: 0.5 }), lampN);
    this.lampMat = new THREE.MeshBasicMaterial({ color: '#4a4535' });
    const heads = new THREE.InstancedMesh(headGeo, this.lampMat, lampN);
    const m = new THREE.Matrix4();
    for (let i = 0; i < lampN; i++) {
      const x = -this.endL + 14 + i * 28, sd = i % 2 ? 1 : -1;
      m.makeRotationY(sd > 0 ? Math.PI : 0);
      m.setPosition(x, this.deckY(x), sd * (DECK_W / 2 - 0.4));
      poles.setMatrixAt(i, m);
      heads.setMatrixAt(i, m);
    }
    g.add(poles, heads);

    // traffic on the bridge: buses, trucks, CNG auto-rickshaws, cars (src/world/vehicles.js)
    const types = vehicleTypes();
    const n = quality === 'low' ? 8 : 18;
    const order = [];
    for (let i = 0; i < n; i++) order.push(i % 7 === 0 ? 0 : i % 5 === 0 ? 1 : i % 2 ? 2 : 3);
    const counts = [0, 0, 0, 0];
    for (const k of order) counts[k]++;
    const paintM = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.1 });
    const fixedM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    this.vehMeshes = types.map((tp, k) => {
      const pm = new THREE.InstancedMesh(tp.paint, paintM, Math.max(1, counts[k]));
      const fm = new THREE.InstancedMesh(tp.fixed, fixedM, Math.max(1, counts[k]));
      pm.count = fm.count = counts[k];
      pm.frustumCulled = fm.frustumCulled = false;
      g.add(pm, fm);
      return { pm, fm };
    });
    this.vehLights = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#fff4cc' }), n);
    this.vehLights.visible = false;
    this.cars = [];
    const col = new THREE.Color(), used = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const k = order[i], tp = types[k];
      const dir = i % 2 ? 1 : -1;
      this.cars.push({ tp, k, slot: used[k]++, dir, x: -this.endL - 160 + this.r() * (this.endL + this.endR + 320), v: (tp.l > 6 ? 9 : 11) + this.r() * 4, lane: dir * 2.6 });
      this.vehMeshes[k].pm.setColorAt(this.cars[i].slot, col.set(tp.colors[Math.floor(this.r() * tp.colors.length)]));
    }
    this.vehLights.frustumCulled = false;
    g.add(this.vehLights);
    this.update(0);

    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    for (const v of this.vehMeshes) { v.pm.castShadow = v.fm.castShadow = false; }
    this.vehLights.castShadow = false;
    mergeStatic(g);
    g.position.set(this.cx, 0, -this.s);
    g.rotation.y = -this.theta;
    g.updateMatrixWorld(true);

    // collision circles for the water piers, in world (x, s)
    const v = new THREE.Vector3();
    this.circles = [];
    for (const x of this.waterPiers) {
      for (const z of [-3.6, 0, 3.6]) {
        v.set(x, 0, z);
        g.localToWorld(v);
        this.circles.push({ x: v.x, s: -v.z, r: 2.1, pier: true });
      }
    }
    return g;
  }

  update(dt, night = 0) {
    const m = this.mtx || (this.mtx = new THREE.Matrix4());
    const q = this.q || (this.q = new THREE.Quaternion());
    const p = new THREE.Vector3(), s = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1);
    const one = this.one || (this.one = new THREE.Vector3(1, 1, 1));
    const flip = this.flip || (this.flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI));
    this.cars.forEach((c, i) => {
      c.x += c.dir * c.v * dt;
      const a = this.endL + 160, b = this.endR + 160;
      if (c.x > b) c.x = -a;
      if (c.x < -a) c.x = b;
      const y = this.deckY(c.x);
      const ang = Math.atan2(this.deckY(c.x + 1) - this.deckY(c.x - 1), 2);
      q.setFromAxisAngle(z, ang);
      if (c.dir < 0) q.multiply(flip);
      m.compose(p.set(c.x, y + 0.12, c.lane), q, one);
      const vm = this.vehMeshes[c.k];
      vm.pm.setMatrixAt(c.slot, m);
      vm.fm.setMatrixAt(c.slot, m);
      if (night > 0.3) {
        q.setFromAxisAngle(z, ang);
        m.compose(p.set(c.x + c.dir * (c.tp.l / 2 + 0.05), y + 0.85, c.lane), q, s.set(0.12, 0.22, c.tp.w * 0.8));
        this.vehLights.setMatrixAt(i, m);
      }
    });
    for (const vm of this.vehMeshes) vm.pm.instanceMatrix.needsUpdate = vm.fm.instanceMatrix.needsUpdate = true;
    this.vehLights.visible = night > 0.3;
    if (this.vehLights.visible) this.vehLights.instanceMatrix.needsUpdate = true;
  }

  setNight(n) {
    this.lampMat.color.set(n > 0.3 ? '#ffe0a0' : '#4a4535');
    this.navM.color.set(n > 0.2 ? '#ff3b2f' : '#5a2a2a');
  }

  // a safe lateral offset (from the river centre) near this bridge for a vessel of the given beam
  gapOff(off, beam) {
    const need = beam / 2 + 4;
    let best = off, hit = false;
    for (const x of this.waterPiers) if (Math.abs(off - x) < need) hit = true;
    if (!hit) return off;
    // the nearest gap centre
    const xs = [-this.halfL, ...this.waterPiers, this.halfR];
    let bd = 1e9;
    for (let i = 0; i < xs.length - 1; i++) {
      const c = (xs[i] + xs[i + 1]) / 2;
      if (xs[i + 1] - xs[i] < beam + 8) continue;
      if (Math.abs(c - off) < bd) { bd = Math.abs(c - off); best = c; }
    }
    return best;
  }
}

// ground height of the bank this far from the water's edge (matches River.buildBank)
export function groundY(d) {
  if (d <= 0) return -0.25;
  const pts = [[0, -0.25], [7, 0.7], [16, 1.4], [45, 1.9], [160, 2.4], [600, 3.5]];
  for (let i = 1; i < pts.length; i++) {
    if (d <= pts[i][0]) { const [a, va] = pts[i - 1], [b, vb] = pts[i]; return va + (vb - va) * (d - a) / (b - a); }
  }
  return 3.5;
}

// planar uvs in metres (box-mapped by the normal) so textures keep their size
export function worldUV(geo, scale) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i)), nz = Math.abs(nor.getZ(i));
    let u, v;
    if (ny > nx && ny > nz) { u = x; v = z; } else if (nx > nz) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / scale; uv[i * 2 + 1] = v / scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
