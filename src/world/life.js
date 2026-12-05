import * as THREE from 'three';
import { personGeos, CLOTHES } from './people.js';

// People who move: hawkers working the launch's decks, passengers streaming over the gangways, porters
// running for a launch as she comes in, a crowd on the pontoon waving.
//
// Phone performance: every group of movers is five instanced meshes (bodies, heads, a waving arm, boxes,
// round things), so one ghat's whole bustle is five draw calls. Only a few dozen figures move at once,
// a group far from the camera is hidden and not updated, and the meshes cast no shadows.

const _m = new THREE.Matrix4(), _f = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const PORTER = ['#c8261e', '#a51c18', '#b3221b'];

let armGeo, boxGeo, cylGeo;
function geos() {
  if (armGeo) return;
  armGeo = new THREE.BoxGeometry(0.11, 0.62, 0.11); armGeo.translate(0, 0.28, 0);     // pivots at the shoulder
  boxGeo = new THREE.BoxGeometry(1, 1, 1); boxGeo.translate(0, 0.5, 0);
  cylGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8); cylGeo.translate(0, 0.5, 0);
}

// A pool of up to n figures. add() puts one in a free slot; each has a path of points to walk through
// and does something when it gets to the end (done), or stands, serves or waves.
export class Movers {
  constructor(n, ground) {
    geos();
    const { body, head } = personGeos();
    this.n = n;
    this.list = [];
    this.free = [];
    for (let i = n - 1; i >= 0; i--) this.free.push(i);
    this.ground = ground || (() => 0);
    this.group = new THREE.Group();
    const mk = (g) => {
      const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.85 }), n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;    // the figures move: the bounds worked out at the start would be wrong
      for (let i = 0; i < n; i++) { m.setMatrixAt(i, ZERO); m.setColorAt(i, _c.set('#ffffff')); }
      this.group.add(m);
      return m;
    };
    this.bodies = mk(body); this.heads = mk(head); this.arms = mk(armGeo); this.boxes = mk(boxGeo); this.cyls = mk(cylGeo);
    this.t = 0;
  }

  // o: { x, z, rot, k (size), cloth, hair, speed, path: [{x, z, wait}], done(m), item: { cyl, w, h, d, color, at: 'head'|'hand'|'chest' }, wave }
  add(o) {
    if (!this.free.length) return null;
    const m = Object.assign({ rot: 0, k: 0.92 + Math.random() * 0.16, speed: 1.2 + Math.random() * 0.4, path: [], wait: 0, wave: 0, sy: 1, ph: Math.random() * 6 }, o);
    m.i = this.free.pop();
    this.bodies.setColorAt(m.i, _c.set(m.cloth || CLOTHES[Math.floor(Math.random() * CLOTHES.length)]));
    this.heads.setColorAt(m.i, _c.set(m.hair || (Math.random() < 0.8 ? '#1b1612' : '#f0eee6')));
    this.arms.setColorAt(m.i, _c.set(m.arm || '#7a4c30'));
    if (m.item) (m.item.cyl ? this.cyls : this.boxes).setColorAt(m.i, _c.set(m.item.color));
    for (const x of [this.bodies, this.heads, this.arms, this.boxes, this.cyls]) x.instanceColor.needsUpdate = true;
    this.list.push(m);
    return m;
  }

  remove(m) {
    const k = this.list.indexOf(m);
    if (k < 0) return;
    this.list.splice(k, 1);
    for (const x of [this.bodies, this.heads, this.arms, this.boxes, this.cyls]) x.setMatrixAt(m.i, ZERO);
    this.free.push(m.i);
  }

  clear() { for (const m of this.list.slice()) this.remove(m); }

  update(dt) {
    this.t += dt;
    for (const m of this.list.slice()) {
      let moving = false;
      if (m.wait > 0) m.wait -= dt;
      else if (m.path.length) {
        const w = m.path[0], dx = w.x - m.x, dz = w.z - m.z, d = Math.hypot(dx, dz), step = m.speed * dt;
        if (d <= step) {
          m.x = w.x; m.z = w.z;
          m.path.shift();
          if (w.wait) m.wait = w.wait;
          if (w.rot !== undefined) m.rot = w.rot;
          if (w.serve !== undefined) m.serve = w.serve;
        } else {
          m.x += dx / d * step; m.z += dz / d * step;
          // turn toward where they are going, quickly but not in one frame
          let da = Math.atan2(dx, dz) - m.rot;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          m.rot += da * Math.min(1, dt * 10);
          moving = true;
          m.serve = 0;
        }
      } else if (m.done) {
        const f = m.done; m.done = null;
        f(m, this);
        if (!this.list.includes(m)) continue;
      }
      // walking: a bob and a sway; serving: bent over the tray
      if (moving) m.ph += dt * m.speed * 5.2;
      const bob = moving ? Math.abs(Math.sin(m.ph)) * 0.05 * Math.min(1.6, m.speed) : 0;
      const sway = moving ? Math.sin(m.ph) * 0.04 : 0;
      const sy = m.serve ? 0.86 : m.sy;
      _q.setFromAxisAngle(Y, m.rot);
      if (sway || m.serve) _q.multiply(_qz(sway)).multiply(_qx(m.serve ? 0.28 : moving ? 0.05 * Math.min(2, m.speed - 0.6) : 0));
      _f.compose(_p.set(m.x, this.ground(m.x, m.z, m) + bob, m.z), _q, _s.set(m.k, m.k * sy, m.k));
      this.bodies.setMatrixAt(m.i, _f);
      this.heads.setMatrixAt(m.i, _f);
      // a raised arm, waving
      if (m.wave > 0) {
        const a = -0.25 - Math.sin(this.t * 9 + m.ph) * 0.38 * m.wave;
        _m.makeRotationZ(a).setPosition(0.27, 1.36, 0);
        this.arms.setMatrixAt(m.i, _m.premultiply(_f));
      } else this.arms.setMatrixAt(m.i, ZERO);
      // what they carry: a load on the head, a kettle in the hand, a tin at the chest
      if (m.item) {
        const it = m.item, at = it.at || 'head';
        const ox = at === 'hand' ? 0.42 : 0, oy = at === 'head' ? 1.7 : at === 'hand' ? 0.42 : 0.92, oz = at === 'chest' ? 0.32 : 0;
        _m.makeScale(it.w, it.h, it.d).setPosition(ox, oy, oz);
        (it.cyl ? this.cyls : this.boxes).setMatrixAt(m.i, _m.premultiply(_f));
      }
    }
    for (const x of [this.bodies, this.heads, this.arms, this.boxes, this.cyls]) x.instanceMatrix.needsUpdate = true;
  }
}
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
function _qz(a) { return _qa.setFromAxisAngle(Z, a); }
function _qx(a) { return _qb.setFromAxisAngle(X, a); }

// ---------------------------------------------------------------------------------------------------
// Life at a ghat. Local space of the ghat group: the bank edge is x = 0, the bank is +x*side, the
// gangways cross the water to the pontoon, and the launches lie off its outer edge.
//   idle: people milling about the pontoon; wavers: a line along the outer edge who wave when a launch
//   comes in or leaves; streams: passengers boarding and leaving, porters running for an arriving launch.
export class GhatLife {
  constructor(g, { low = false } = {}) {
    const u = g.userData;
    this.g = g;
    this.side = u.side;
    this.len = u.len;
    this.gap = u.gap;
    this.W = u.W;
    this.outerX = u.outerX;
    this.gangZ = u.gangZ;
    const sd = this.side;
    this.mv = new Movers(low ? 48 : 72, (x, z, m) => {
      const d = x * sd;                       // + toward the bank
      if (d > 0.3) return 1.4;               // the bank
      if (d > -this.gap - 0.2) return 1.6 + (m.gw || 0);   // the gangway
      if (d < -this.gap - this.W) return m.deckY ?? 1.35;  // stepped off the pontoon onto a launch
      return 1.35;                            // the pontoon deck
    });
    g.add(this.mv.group);
    this.low = low;
    this.waving = 0;
    this.waveT = 0;
    // people milling about on the pontoon: they walk to a spot, stand a while, walk on
    const idle = low ? 6 : 12;
    for (let i = 0; i < idle; i++) {
      const p = this.pontoonPt();
      this.mv.add({ x: p.x, z: p.z, rot: Math.random() * 6.3, speed: 0.8 + Math.random() * 0.5, done: (m) => this.mill(m) });
    }
    // a line of people along the outer edge, watching the river
    this.wavers = [];
    const nw = low ? 10 : 18;
    for (let i = 0; i < nw; i++) {
      const z = (Math.random() - 0.5) * (this.len - 20);
      const m = this.mv.add({ x: this.outerX + sd * (0.8 + Math.random() * 1.6), z, rot: -sd * Math.PI / 2 + (Math.random() - 0.5) * 0.8 });
      if (m) this.wavers.push(m);
    }
  }

  pontoonPt() {
    const x0 = -this.side * this.gap, x1 = this.outerX;
    const k = 0.15 + Math.random() * 0.7;
    return { x: x0 + (x1 - x0) * k, z: (Math.random() - 0.5) * (this.len - 14) };
  }

  mill(m) {
    const p = this.pontoonPt();
    // keep to their part of the pontoon
    p.z = Math.max(-this.len / 2 + 6, Math.min(this.len / 2 - 6, m.z + (p.z - m.z) * 0.25));
    m.path = [p];
    m.wait = 2 + Math.random() * 7;
    m.done = (mm) => this.mill(mm);
  }

  gangFor(z) {
    let best = this.gangZ[0];
    for (const gz of this.gangZ) if (Math.abs(gz - z) < Math.abs(best - z)) best = gz;
    return best;
  }

  // the way from the bank to the pontoon over the gangway nearest z (and back, reversed)
  shoreLeg(z) {
    const sd = this.side, gz = this.gangFor(z), j = (Math.random() - 0.5) * 1.6;
    return [{ x: sd * 0.2, z: gz + j }, { x: -sd * (this.gap + 1.2), z: gz + j }];
  }

  // one passenger (or a porter with a load) walks from the bank onto the launch whose bow or side is at z
  board(z, { porter = false, run = false, deckY } = {}) {
    const sd = this.side, gz = this.gangFor(z);
    const start = { x: sd * (4 + Math.random() * 16), z: gz + (Math.random() - 0.5) * 14 };
    const jz = z + (Math.random() - 0.5) * 3;
    const path = [...this.shoreLeg(z), { x: this.outerX + sd * 0.4, z: jz }, { x: this.outerX - sd * 1.6, z: jz }];
    return this.mv.add({
      x: start.x, z: start.z, path, deckY: deckY ?? this.deckY ?? 1.9, stream: true,
      speed: run ? 2.9 + Math.random() * 0.6 : 1.15 + Math.random() * 0.4,
      cloth: porter ? PORTER[Math.floor(Math.random() * 3)] : undefined,
      item: porter ? { w: 0.8 + Math.random() * 0.4, h: 0.4 + Math.random() * 0.25, d: 0.55, color: ['#d8c8a0', '#8a5a3a', '#2f4f8a', '#e8e2d0'][Math.floor(Math.random() * 4)] }
        : Math.random() < 0.4 ? { w: 0.4, h: 0.32, d: 0.2, color: ['#3a3d48', '#8a2a2a', '#2f5f8a', '#d8c8a0'][Math.floor(Math.random() * 4)], at: 'hand' } : null,
      done: (m, mv) => mv.remove(m)
    });
  }

  // one passenger steps off the launch at z and walks up the gangway to the town
  land(z) {
    const sd = this.side, jz = z + (Math.random() - 0.5) * 4;
    const path = [{ x: this.outerX + sd * 0.6, z: jz }, ...this.shoreLeg(z).reverse(), { x: sd * (6 + Math.random() * 18), z: this.gangFor(z) + (Math.random() - 0.5) * 16 }];
    return this.mv.add({
      x: this.outerX - sd * 1.4, z: jz, path, deckY: this.deckY ?? 1.9, stream: true,
      item: Math.random() < 0.6 ? { w: 0.45, h: 0.35, d: 0.25, color: ['#3a3d48', '#8a2a2a', '#2f5f8a', '#d8c8a0', '#4a6a3a'][Math.floor(Math.random() * 5)], at: Math.random() < 0.3 ? 'head' : 'hand' } : null,
      done: (m, mv) => mv.remove(m)
    });
  }

  // a launch has tied up alongside at z: porters race aboard for the luggage, passengers pour off,
  // the people on the pontoon wave
  arrive(z, { porters = 8, people = 30, deckY = 1.9 } = {}) {
    this.deckY = deckY;
    this.queue = [];
    for (let i = 0; i < porters; i++) this.queue.push({ t: i * 0.35, f: () => this.board(z, { porter: true, run: true }) });
    for (let i = 0; i < people; i++) this.queue.push({ t: 1.5 + i * 0.55 + Math.random() * 0.3, f: () => this.land(z) });
    this.queue.sort((a, b) => a.t - b.t);
    this.qt = 0;
    this.wave(9);
  }

  // a new run: nobody left half-way over a gangway
  reset() {
    this.queue = [];
    this.waveT = 0;
    for (const m of this.mv.list.slice()) if (m.stream) this.mv.remove(m);
  }

  // wave for sec seconds (the line on the edge, and some of the people milling about)
  wave(sec) { this.waveT = Math.max(this.waveT, sec); }

  update(dt) {
    if (this.queue?.length) {
      this.qt += dt;
      while (this.queue.length && this.queue[0].t <= this.qt) this.queue.shift().f();
    }
    this.waveT = Math.max(0, this.waveT - dt);
    const target = this.waveT > 0 ? 1 : 0;
    this.waving += (target - this.waving) * Math.min(1, dt * 3);
    this.wavers.forEach((m, i) => { m.wave = (i % 3 === 2 ? 0 : 1) * this.waving; });
    this.mv.update(dt);
  }
}

// ---------------------------------------------------------------------------------------------------
// Life on board: hawkers working the main-deck hall and the cabin walkway (tea from a big aluminium
// kettle, jhalmuri mixed in a tin, peanuts in a basket on the head), and passengers walking aft to the
// canteen and back. In the launch body's local space, so they roll and pitch with her.
export class DeckLife {
  constructor(body, { aisle, walks }, { low = false } = {}) {
    this.aisle = aisle;
    const lanes = [];
    if (aisle) lanes.push({ x: 0, z0: aisle.z0, z1: aisle.z1, y: (z) => aisle.y(z) - 0.03, hall: true });
    for (const w of walks || []) for (const sx of [-1, 1]) lanes.push({ x: sx * w.x, z0: w.z0, z1: w.z1, y: () => w.y });
    this.lanes = lanes;
    this.mv = new Movers(low ? 6 : 9, (x, z, m) => m.lane.y(z));
    body.add(this.mv.group);
    if (!lanes.length) return;
    const hall = lanes[0].hall ? lanes[0] : null, walk = lanes.find((l) => !l.hall);
    const sellers = [
      // the tea seller: a white lungi and vest, the kettle in one hand
      { lane: hall, cloth: '#efece2', item: { cyl: true, w: 0.26, h: 0.34, d: 0.26, color: '#b9bcbf', at: 'hand' } },
      // the jhalmuri man: a tin canister held at the chest, shaking the mix
      { lane: hall, cloth: '#3a6a8a', item: { cyl: true, w: 0.3, h: 0.38, d: 0.3, color: '#c9c3a8', at: 'chest' } },
      // peanuts (badam) in a flat basket on the head
      { lane: walk || hall, cloth: '#7a5a3a', hair: '#f0eee6', item: { cyl: true, w: 0.62, h: 0.12, d: 0.62, color: '#a8834a', at: 'head' } }
    ];
    if (!low && walk) sellers.push({ lane: lanes.find((l) => !l.hall && l.x < 0) || walk, cloth: '#efece2', item: { cyl: true, w: 0.24, h: 0.32, d: 0.24, color: '#b9bcbf', at: 'hand' } });
    for (const s of sellers) {
      const z = s.lane.z0 + Math.random() * (s.lane.z1 - s.lane.z0);
      this.mv.add({ ...s, x: s.lane.x, z, speed: 0.75 + Math.random() * 0.25, done: (m) => this.hawk(m) });
    }
    // passengers going aft to the canteen and the toilets, and back
    if (hall) {
      for (let i = 0; i < (low ? 2 : 4); i++) {
        const z = hall.z0 + Math.random() * (hall.z1 - hall.z0);
        this.mv.add({ lane: hall, x: hall.x, z, speed: 1 + Math.random() * 0.3, wait: Math.random() * 20, done: (m) => this.stroll(m) });
      }
    }
  }

  // walk a few metres along the lane, stop, turn to one side and serve, and go on; turn at the ends
  hawk(m) {
    const L = m.lane;
    m.dir = m.dir || (Math.random() < 0.5 ? 1 : -1);
    let z = m.z + m.dir * (2 + Math.random() * 4);
    if (z > L.z1 || z < L.z0) { m.dir = -m.dir; z = Math.max(L.z0, Math.min(L.z1, m.z + m.dir * 3)); }
    // on the walkway, serve the cabins (inboard); in the hall, whichever side calls
    const face = L.hall ? (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2 : (L.x > 0 ? -Math.PI / 2 : Math.PI / 2);
    m.path = [{ x: L.x + (L.hall ? (Math.random() - 0.5) * 0.25 : 0), z, wait: 2 + Math.random() * 5, rot: face, serve: Math.random() < 0.7 ? 1 : 0 }];
    m.done = (mm) => this.hawk(mm);
  }

  stroll(m) {
    const L = m.lane;
    const z = m.z < (L.z0 + L.z1) / 2 ? L.z1 : L.z0 + Math.random() * (L.z1 - L.z0) * 0.6;
    m.path = [{ x: L.x + (Math.random() - 0.5) * 0.3, z, wait: z === L.z1 ? 6 + Math.random() * 10 : 15 + Math.random() * 40 }];
    m.done = (mm) => this.stroll(mm);
  }

  update(dt) { this.mv.update(dt); }
}
