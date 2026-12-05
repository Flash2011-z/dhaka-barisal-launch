import * as THREE from 'three';
import { buildLiftNet } from './smallcraft.js';
import { rng } from '../core/rng.js';

// The river's fishermen, laid out ahead of the launch as it goes, new every trip:
//   - ilish (hilsa) boats on the Meghna with their drift nets out: a long line of floats laid across the
//     stream, a flag on a bamboo pole and a jerrycan float marking the far end. Thickest round Chandpur,
//     where the Padma comes in, and down the lower Meghna past Haimchar and Hizla toward Bhola. After a
//     while the crew haul the net in, working along it, and then motor off to lay it again.
//   - small dingis near the banks, a man in the bow throwing a jhaki (cast net)
//   - bhesal jal (lift nets) on bamboo platforms at the water's edge, on the narrower rivers
// At night every boat and every net end shows a hurricane lantern, and each lantern a trembling streak on the
// water. Floats, poles, flags and lanterns are each one instanced draw call, so a busy river stays cheap.
// The season counts: during the October ilish ban (the 22 days round the full moon of Ashwin, when the fish
// spawn) the nets stay ashore, and in March and April the lower Meghna is a sanctuary.

const CELL = 120;          // metres of river per spawn roll
const AHEAD = 2300, BEHIND = 600;
const SPACING = 3.2;       // metres between floats

// where the ilish grounds are (extra fishing round these places, by name in the leg's places list)
const HOT = [
  [/^Chandpur/, 0.9, 1100], [/Horina|Harina|Alu Bazar/, 0.5, 700], [/Haimchar/, 0.7, 900], [/Hizla/, 0.6, 900],
  [/Char Bhairabi|Nilkamal/, 0.5, 800], [/Majuchowdhurirhat|Ilisha/, 0.6, 900], [/Lower Meghna/, 0.4, 900], [/Eklaspur|Mohanpur/, 0.25, 600]
];
const ZONE_K = { z_bur: 0.08, z_dhal: 0.45, z_meg: 0.55, z_lmeg: 0.9, z_kal: 0.6, z_kir: 0.5 };
const ILISH_SHARE = { z_bur: 0, z_dhal: 0.2, z_meg: 0.8, z_lmeg: 0.85, z_kal: 0.45, z_kir: 0.2 };
const LIFT_K = { z_bur: 0, z_dhal: 0.35, z_meg: 0.12, z_lmeg: 0.15, z_kal: 0.4, z_kir: 0.45 };

// the ilish season on a day of the year (0 = 1 January): how many ilish boats are out, and why
export function ilishSeason(doy) {
  if (doy >= 284 && doy <= 305) return { k: 0.06, ban: 'w_fishBan' };          // about 12 October to 2 November
  if (doy >= 59 && doy <= 119) return { k: 0.25, ban: 'w_fishSanct' };         // March and April: the sanctuaries
  if (doy >= 181 && doy < 284) return { k: 1.2 };                              // July to early October: the season
  if (doy >= 305 || doy < 59) return { k: 0.8 };                               // winter
  return { k: 1 };
}

export class Fishing {
  constructor(scene, river, leg, traffic, quality) {
    this.scene = scene;
    this.river = river;
    this.leg = leg;
    this.traffic = traffic;
    this.quality = quality;
    this.cap = { low: 9, medium: 15, high: 20 }[quality] || 15;
    this.dens = { low: 0.5, medium: 0.7, high: 0.8 }[quality] || 0.7;
    this.nets = [];
    this.lifts = [];
    this.hot = [];
    for (const p of leg.places || []) {
      const h = HOT.find(([re]) => re.test(p.en));
      if (h) this.hot.push({ s: p.at * river.L, k: h[1], w: h[2] });
    }
    // floats, poles, flags and the jerrycans at the net ends: one instanced mesh each
    const maxF = quality === 'low' ? 520 : 1100;
    const fg = new THREE.IcosahedronGeometry(0.27, 0); fg.scale(1, 0.75, 1);
    this.floats = new THREE.InstancedMesh(fg, new THREE.MeshStandardMaterial({ roughness: 0.6 }), maxF);
    const pg = new THREE.CylinderGeometry(0.035, 0.05, 1, 4); pg.translate(0, 0.5, 0);
    this.poles = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ color: '#b59a62', roughness: 0.9 }), 160);
    const flg = new THREE.PlaneGeometry(0.75, 0.45); flg.translate(0.375, 0, 0);
    this.flags = new THREE.InstancedMesh(flg, new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), 160);
    this.cans = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.55, 0.32), new THREE.MeshStandardMaterial({ roughness: 0.5 }), 80);
    for (const m of [this.floats, this.poles, this.flags, this.cans]) {
      m.frustumCulled = false;
      m.count = 0;
      m.castShadow = false;
      m.setColorAt(0, new THREE.Color('#ffffff'));
      scene.add(m);
    }
    // the head rope the floats are strung on, sagging between them
    this.ropeMax = maxF * 2;
    this.ropePos = new Float32Array(this.ropeMax * 3);
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.BufferAttribute(this.ropePos, 3));
    this.rope = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#cfc8b4', transparent: true, opacity: 0.75 }));
    this.rope.frustumCulled = false;
    scene.add(this.rope);
    this.lanterns = new Lanterns(scene, quality === 'low' ? 40 : 80);
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v3 = new THREE.Vector3(); this.sc = new THREE.Vector3(); this.col = new THREE.Color();
    this.e = new THREE.Euler();
    this.night = 0;
    this.reset(0);
  }

  // a new trip: new boats and nets (the old ones are removed by the traffic reset)
  reset(doy, startS = 0) {
    for (const l of this.lifts) this.scene.remove(l.g);
    this.lifts = [];
    this.nets = [];
    this.r = rng((Math.random() * 1e9) | 0);
    this.season = ilishSeason(doy);
    this.next = Math.floor(Math.max(0, startS - BEHIND) / CELL);
    this.said = false;
  }

  // how much fishing goes on at s (0 .. about 1.6), and the share of it that is ilish boats on the big river
  density(s) {
    const z = this.river.zone(s);
    let k = ZONE_K[z] ?? 0.35;
    for (const h of this.hot) k += h.k * Math.exp(-(((s - h.s) / h.w) ** 2));
    return k;
  }

  // a spot near s that is open water: not on a char, not by a ghat or a bridge
  clear(s, off, pad = 20) {
    const river = this.river, T = this.traffic;
    if (river.charDepth(river.center(s) + off, s).v > 0) return false;
    for (const k of T.keepClear || []) if (s > k.s0 - 60 && s < k.s1 + 60) return false;
    for (const b of T.bridges || []) if (Math.abs(b.s - s) < 160) return false;
    for (const n of this.nets) if (Math.abs(n.s0 - s) < 60 && off > n.lo - pad && off < n.hi + pad) return false;
    for (const v of T.list) if (Math.abs(v.s - s) < 40 && Math.abs(v.off - off) < pad + v.beam) return false;
    return true;
  }

  spawnCell(c, player) {
    const r = this.r, river = this.river;
    const s = (c + r()) * CELL;
    if (s < 150 || s > river.L - 250) return;
    const z = river.zone(s);
    const K = this.density(s);
    const share = (ILISH_SHARE[z] ?? 0.4) * Math.min(1.4, 0.6 + K * 0.5);
    const ilishK = share * this.season.k, otherK = 1 - share;
    const n = Math.floor(K * this.dens * (ilishK + otherK) + r());
    const owned = this.traffic.list.filter((v) => v.fishOwned).length;
    for (let i = 0; i < n && owned + i < this.cap; i++) {
      const ss = s + (r() - 0.5) * CELL * 0.8;
      if (r() < ilishK / (ilishK + otherK)) this.spawnIlish(ss); else this.spawnDingi(ss);
    }
    // a lift net at the edge of one bank or the other
    if (this.lifts.length < (this.quality === 'low' ? 3 : 6) && r() < (LIFT_K[z] ?? 0.2) * Math.min(1.3, K + 0.4) * 0.5) this.spawnLift(s + (r() - 0.5) * CELL);
  }

  // an ilish boat: most with the net out, some hauling it in, a few motoring to the grounds
  spawnIlish(s) {
    const r = this.r, river = this.river, half = river.width(s) / 2;
    const mode = r();
    if (mode < 0.15) {
      const off = (r() - 0.5) * half * 1.3;
      if (!this.clear(s, off)) return;
      return this.traffic.spawn('boat', s, { type: 'ilish', fishOwned: true, cross: 0, off, v: 3 + r() * 2, dir: r() < 0.5 ? -1 : 1 });
    }
    // the net: laid from the boat across the stream, never across more than about 40% of the river
    const len = Math.min(half * 0.8, 50 + r() * 120);
    const offA = (r() < 0.5 ? -1 : 1) * (half - 30 - r() * half * 0.5);
    let sd = -Math.sign(offA);
    if (r() < 0.3) sd = -sd;                                  // some lie along the bank's edge water instead
    let offB = offA + sd * len;
    offB = Math.max(-half + 25, Math.min(half - 25, offB));
    if (Math.abs(offB - offA) < 35) return;
    const skew = (r() - 0.5) * len * 0.5;
    for (let k = 0; k <= 4; k++) if (!this.clear(s + skew * k / 4, offA + (offB - offA) * k / 4, 12)) return;
    const net = {
      s0: s, offA, offB, skew, bow: Math.abs(offB - offA) * (0.08 + r() * 0.08), phase: r() * 6,
      haul: mode > 0.75, haulT: 30 + r() * 120, cuts: [], flagC: ['#d62828', '#1b1b1b', '#e8c84a', '#1f8a3a'][Math.floor(r() * 4)],
      canC: ['#2f6fb6', '#e8c84a', '#d8d8d0', '#d06a20'][Math.floor(r() * 4)]
    };
    if (net.haul) net.offA += (net.offB - net.offA) * r() * 0.5;   // already partly hauled in
    const v = this.traffic.spawn('boat', s, { type: 'ilish', fishOwned: true, moored: true, cross: 0, off: offA, v: 0, dir: 1 });
    v.net = net;
    net.boat = v;
    this.setNet(net);
    this.nets.push(net);
    return v;
  }

  // a dingi: casting near the bank, or rowing along it
  spawnDingi(s) {
    const r = this.r, half = this.river.width(s) / 2;
    const off = (r() < 0.5 ? -1 : 1) * (half - 14 - r() * Math.min(60, half * 0.3));
    if (!this.clear(s, off, 10)) return;
    if (r() < 0.7) {
      const v = this.traffic.spawn('boat', s, { type: 'dingi', fishOwned: true, moored: true, cross: 0, off, v: 0, dir: 1 });
      v.fixH = (r() - 0.5) * 1.2 + (r() < 0.5 ? Math.PI : 0);
      v.cast = { s, off };
      return v;
    }
    return this.traffic.spawn('boat', s, { type: 'dingi', fishOwned: true, cross: 0, off, v: 0.6 + r() * 0.7 });
  }

  spawnLift(s) {
    const river = this.river, r = this.r;
    const side = r() < 0.5 ? -1 : 1;
    if (!this.clear(s, side * (river.width(s) / 2 - 10), 30)) return;
    const g = buildLiftNet((r() * 1e6) | 0);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = this.traffic.shadows; o.receiveShadow = this.traffic.shadows; } });
    const x = river.edge(s, side) - side * 5;   // the platform stands in the shallows, a few metres out
    g.position.set(x, 0, -s);
    // the model's bank side is +x: turn it so the net reaches out over the river
    g.rotation.y = -river.dir(s) + (side > 0 ? 0 : Math.PI);
    this.scene.add(g);
    this.lifts.push({ g, s });
  }

  // the boat lies at the near end of its net, bow pointing away from it
  setNet(n) {
    const v = n.boat, sd = Math.sign(n.offB - n.offA) || 1;
    n.lo = Math.min(n.offA, n.offB); n.hi = Math.max(n.offA, n.offB);
    v.s = n.s0;
    v.off = v.targetOff = n.offA - sd * (v.len / 2 + 1.5);
    v.fixH = sd > 0 ? -Math.PI / 2 : Math.PI / 2;
  }

  // points along the float line, from the far end (B, u = 0) to the boat (A)
  netPoint(n, d, out) {
    const span = Math.max(1, Math.abs(n.offB - n.offA));
    const off = n.offB + (n.offA - n.offB) * (d / span);
    const s = n.s0 + n.skew * (1 - d / span) + n.bow * Math.sin(Math.PI * Math.min(1, d / span));
    out.x = this.river.center(s) + off; out.s = s; out.off = off;
    return out;
  }

  update(dt, t, player) {
    const river = this.river, r = this.r;
    // lay out the river ahead (after a jump, from just behind the launch)
    this.next = Math.max(this.next, Math.floor((player.s - BEHIND) / CELL));
    while (this.next * CELL < player.s + AHEAD) this.spawnCell(this.next++, player);
    for (let i = this.lifts.length - 1; i >= 0; i--) {
      const l = this.lifts[i];
      if (l.s < player.s - BEHIND || l.s > player.s + AHEAD + 400) { this.scene.remove(l.g); this.lifts.splice(i, 1); continue; }
      l.g.userData.anim(t);
    }
    for (let i = this.nets.length - 1; i >= 0; i--) {
      const n = this.nets[i], v = n.boat;
      if (!this.traffic.list.includes(v) || n.s0 < player.s - BEHIND || n.s0 > player.s + AHEAD + 400) {
        if (this.traffic.list.includes(v)) this.traffic.remove(v);
        this.nets.splice(i, 1);
        continue;
      }
      // the net and its boat drift down with the current
      n.s0 += river.current(n.s0, river.center(n.s0) + (n.offA + n.offB) / 2) * 0.5 * dt;
      // hauling: the boat works along the float line toward the far end, taking the net in
      if (!n.haul && (n.haulT -= dt) <= 0) n.haul = true;
      if (n.haul) {
        const sd = Math.sign(n.offB - n.offA) || 1;
        n.offA += sd * 0.45 * dt;
        n.s0 += n.skew * 0.45 * dt / Math.max(10, Math.abs(n.offB - n.offA));
        n.skew -= n.skew * 0.45 * dt / Math.max(10, Math.abs(n.offB - n.offA));
        if (Math.abs(n.offB - n.offA) < 8) {
          // all in: off to lay it again somewhere else
          v.moored = false; v.fixH = undefined; v.net = null;
          v.v = 3 + r() * 1.8; v.dir = r() < 0.65 ? -1 : 1; v.targetOff = v.off; v.latV = 0; v.yaw = 0;
          this.nets.splice(i, 1);
          continue;
        }
      }
      this.setNet(n);
    }
    // cast-net dingis drift a little and swing
    for (const v of this.traffic.list) {
      if (!v.cast) continue;
      if (v.s < player.s - BEHIND || v.s > player.s + AHEAD + 400) { v.dead = true; continue; }
      v.s = v.cast.s += river.current(v.cast.s, river.center(v.cast.s) + v.cast.off) * 0.35 * dt;
      v.off = v.targetOff = v.cast.off;
    }
    // the first ilish grounds of the trip, or the ban
    if (!this.said && this.onSay) {
      const K = this.density(player.s + 600), z = river.zone(player.s + 600);
      if ((ILISH_SHARE[z] ?? 0) >= 0.6 && K > 0.5) {
        if (this.onSay(this.season.ban || 'w_fish')) this.said = true;
      }
    }
  }

  // the player's launch running over a net cuts it: the floats there sink out of sight, and the fishermen
  // want paying (pen: it was the player). Called with a launch's hull circles; returns how many nets it cut.
  cutBy(circles, s, pen = true) {
    let cut = 0;
    const P = this.pt || (this.pt = {});
    for (const n of this.nets) {
      if (n.s0 + Math.min(0, n.skew) > s + 120 || n.s0 + Math.max(0, n.skew) + n.bow < s - 120) continue;
      const span = Math.abs(n.offB - n.offA);
      for (let d = 0; d <= span; d += SPACING) {
        this.netPoint(n, d, P);
        let hit = false;
        for (const c of circles) if (Math.hypot(c.x - P.x, -c.z - P.s) < c.r + 0.4) { hit = true; break; }
        if (!hit) continue;
        if (n.cuts.some((k) => Math.abs(k - d) < 14)) break;
        n.cuts.push(d);
        cut++;
        if (pen) n.cutByPlayer = true;
        break;
      }
    }
    return cut;
  }

  setNight(n) {
    this.night = n;
    this.rope.material.color.set('#cfc8b4').multiplyScalar(1 - 0.85 * n);
  }
  setScale(h, fov) { this.lanterns.setScale(h, fov); }

  // after the traffic has moved and placed its boats: the floats, markers and lanterns
  draw(t, cam, fogD) {
    const m4 = this.m4, q = this.q, sc = this.sc, P = this.pt || (this.pt = {});
    let nf = 0, np = 0, nfl = 0, nc = 0, nr = 0;
    const F = this.floats, maxF = F.instanceMatrix.count;
    const L = this.lanterns;
    L.begin();
    const pole = (x, y, z, h, flagC, yaw) => {
      if (np >= 160) return;
      q.identity(); sc.set(1, h, 1);
      this.poles.setMatrixAt(np++, m4.compose(this.v3.set(x, y, z), q, sc));
      if (flagC && nfl < 160) {
        q.setFromEuler(this.e.set(0, yaw + Math.sin(t * 3 + x) * 0.25, 0)); sc.set(1, 1, 1);
        this.flags.setMatrixAt(nfl, m4.compose(this.v3.set(x, y + h - 0.25, z), q, sc));
        this.flags.setColorAt(nfl++, this.col.set(flagC));
      }
    };
    const camS = -cam.position.z;
    for (const n of this.nets) {
      const span = Math.abs(n.offB - n.offA);
      // floats too far off to make out are not drawn (the marker and its lantern still are)
      const nF = Math.abs(n.s0 - camS) < 1300 ? Math.floor(span / SPACING) : -1;
      let lx = 0, ly = 0, lz = 0;
      for (let k = 0; k <= nF && nf < maxF; k++) {
        const d = k * SPACING;
        if (n.cuts.some((c) => Math.abs(c - d) < 6)) continue;
        this.netPoint(n, d, P);
        const y = 0.12 + 0.06 * Math.sin(t * 1.7 + k * 0.6 + n.phase);
        // the rope from the last float to this one (not across a cut)
        if (k && nr < this.ropeMax - 2 && !n.cuts.some((c) => Math.abs(c - d + SPACING) < 6)) {
          this.ropePos.set([lx, ly, lz, P.x, y, -P.s], nr * 3);
          nr += 2;
        }
        lx = P.x; ly = y; lz = -P.s;
        q.identity(); sc.set(1, 1, 1);
        F.setMatrixAt(nf, m4.compose(this.v3.set(P.x, y, -P.s), q, sc));
        F.setColorAt(nf++, this.col.set(k % 4 === 0 ? '#e8782a' : '#efece2'));
        // a small black flag on a stick every 40 m or so, so the line can be seen from a launch's bridge
        if (k && k % 13 === 0) pole(P.x, 0, -P.s, 1.6, '#1b1b1b', 0.6);
      }
      // the far end: a jerrycan float with a tall bamboo, its flag and (at night) a lantern
      this.netPoint(n, 0, P);
      const bob = 0.1 * Math.sin(t * 1.3 + n.phase);
      if (nc < 80) {
        q.setFromEuler(this.e.set(0, n.phase, 0)); sc.set(1, 1, 1);
        this.cans.setMatrixAt(nc, m4.compose(this.v3.set(P.x, 0.12 + bob, -P.s), q, sc));
        this.cans.setColorAt(nc++, this.col.set(n.canC));
      }
      pole(P.x, 0.2 + bob, -P.s, 3.2, n.flagC, n.phase);
      L.add(P.x, 3.3 + bob, -P.s, n.phase, 0.8);
    }
    // a lantern on each fishing boat
    if (this.night > 0.02) {
      for (const v of this.traffic.list) {
        const lamps = v.fishOwned && v.mesh.userData.lamps;
        if (!lamps) continue;
        v.mesh.updateMatrixWorld();
        for (const lp of lamps) {
          this.v3.copy(lp).applyMatrix4(v.mesh.matrixWorld);
          L.add(this.v3.x, this.v3.y, this.v3.z, v.phase, 1);
        }
      }
    }
    for (const [m, c] of [[F, nf], [this.poles, np], [this.flags, nfl], [this.cans, nc]]) {
      m.count = c;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    this.rope.geometry.setDrawRange(0, nr);
    this.rope.geometry.attributes.position.needsUpdate = true;
    L.end(t, this.night, fogD);
  }

  dispose() {
    for (const l of this.lifts) this.scene.remove(l.g);
    for (const m of [this.floats, this.poles, this.flags, this.cans, this.rope, this.lanterns.points]) this.scene.remove(m);
  }
}

// ---------- hurricane lanterns ----------
// A warm, flickering point for each lantern, and below it a trembling streak of its light on the water.
// One draw call for all of them; the size is in metres, so they shrink with distance (never below a
// couple of pixels, so far-off lanterns still prick the dark).
class Lanterns {
  constructor(scene, max) {
    this.max = max;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 2 * 3);
    this.data = new Float32Array(max * 2 * 3);   // kind (0 lamp, 1 reflection), size, phase
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aData', new THREE.BufferAttribute(this.data, 3));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uOn: { value: 0 }, uTime: { value: 0 }, uFogD: { value: 0 }, uCol: { value: new THREE.Color('#ffb04a') } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false,
      vertexShader: /* glsl */`
        attribute vec3 aData;
        uniform float uScale; uniform float uTime; uniform float uFogD;
        varying float vKind; varying float vFl; varying float vFade; varying float vPh;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = -mv.z;
          vKind = aData.x; vPh = aData.z;
          gl_PointSize = max(aData.x > 0.5 ? 7.0 : 4.5, aData.y * uScale / max(d, 1.0));
          gl_Position = projectionMatrix * mv;
          // a reflection lies on the water and runs toward the viewer, so the water in front of its anchor
          // must not hide it: give it the depth of a point a fifth nearer the camera
          if (aData.x > 0.5) { vec4 nc = projectionMatrix * vec4(mv.xyz * 0.8, 1.0); gl_Position.z = nc.z / nc.w * gl_Position.w; }
          // a hurricane lamp's flame breathes and flutters
          vFl = 0.82 + 0.1 * sin(uTime * 7.3 + aData.z * 3.0) + 0.08 * sin(uTime * 13.1 + aData.z * 5.0);
          // lamps carry further through the haze than the boats themselves
          float fd = d * uFogD * 0.6;
          vFade = exp(-fd * fd) * smoothstep(2.0, 8.0, d);
        }`,
      fragmentShader: /* glsl */`
        uniform float uOn; uniform float uTime; uniform vec3 uCol;
        varying float vKind; varying float vFl; varying float vFade; varying float vPh;
        void main() {
          vec2 c = gl_PointCoord * 2.0 - 1.0;
          float a;
          if (vKind < 0.5) {
            float d2 = dot(c, c);
            a = exp(-d2 * 14.0) * 2.6 + exp(-d2 * 3.5) * 0.55;
          } else {
            // the streak hangs down from the water under the lamp, broken by the ripples
            float x = c.x / (0.12 + 0.16 * (c.y + 1.0) * 0.5);
            float y = c.y;
            a = exp(-x * x) * smoothstep(-0.05, 0.1, y) * (1.0 - y) * (0.4 + 0.6 * sin(y * 22.0 - uTime * 3.2 + vPh * 4.0)) * 1.3;
            a = max(a, 0.0);
          }
          gl_FragColor = vec4(uCol * a * vFl * vFade * uOn, 1.0);
        }`
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
    scene.add(this.points);
    this.n = 0;
  }
  setScale(h, fovDeg) { this.mat.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2)); }
  begin() { this.n = 0; }
  add(x, y, z, ph, size) {
    if (this.n >= this.max) return;
    let i = this.n * 2;
    this.pos.set([x, y, z], i * 3); this.data.set([0, 2.4 * size, ph], i * 3);
    i++;
    this.pos.set([x, 0.3, z], i * 3); this.data.set([1, (3 + y * 2) * size, ph], i * 3);
    this.n++;
  }
  end(t, night, fogD) {
    const on = Math.min(1, Math.max(0, (night - 0.05) * 2));
    this.points.visible = on > 0 && this.n > 0;
    if (!this.points.visible) return;
    const u = this.mat.uniforms;
    u.uOn.value = on; u.uTime.value = t; u.uFogD.value = fogD;
    this.geo.setDrawRange(0, this.n * 2);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aData.needsUpdate = true;
  }
}
