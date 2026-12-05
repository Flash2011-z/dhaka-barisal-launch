import * as THREE from 'three';
import { buildBulkhead, buildNouka, buildTrawler, buildCoaster, buildDredger, buildIlishBoat, buildDingi } from './smallcraft.js';
import { rng } from '../world/river.js';
import { mergeStatic } from '../world/merge.js';
import { pontoonPush } from './solids.js';

// River traffic: sand bulkheads, country boats and trawlers that keep to lanes and give way when you sound the horn.
export class Traffic {
  constructor(scene, river, leg) {
    this.scene = scene;
    this.river = river;
    this.leg = leg;
    this.list = [];
    this.r = rng(99);
    this.seed = 0;
    this.fishSeed = (Math.random() * 1e5) | 0;   // the fishing boats look different every trip
  }

  make(kind, opts = {}) {
    const seed = this.seed++;
    const m = opts.type === 'coaster' ? buildCoaster(seed) : opts.type === 'dredger' ? buildDredger(seed)
      : opts.type === 'ilish' ? buildIlishBoat(seed + this.fishSeed) : opts.type === 'dingi' ? buildDingi(seed + this.fishSeed)
      : kind === 'bulk' ? buildBulkhead(52 + this.r() * 20, seed) : kind === 'trawler' ? buildTrawler(seed)
      : opts.ferry ? buildNouka(seed, { roof: false, pax: 2 + Math.floor(this.r() * 5) })
      : buildNouka(seed);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = this.shadows; o.receiveShadow = this.shadows; } });
    return mergeStatic(m);
  }

  spawn(kind, s, opts = {}) {
    const r = this.r, river = this.river;
    const mesh = this.make(kind, opts);
    const half = river.width(s) / 2;
    const v = {
      mesh, kind, len: mesh.userData.length, beam: mesh.userData.beam, s,
      dir: opts.dir ?? (kind === 'bulk' ? (r() < 0.65 ? -1 : 1) : r() < 0.5 ? -1 : 1),
      v: opts.v ?? (kind === 'bulk' ? 3.5 + r() * 3 : kind === 'trawler' ? 6 + r() * 3 : 1 + r() * 1.5),
      off: opts.off ?? (r() - 0.5) * (half * 1.4),
      cross: opts.cross ?? (opts.ferry ? (r() < 0.5 ? -1 : 1) : kind === 'boat' && r() < 0.4 ? (r() < 0.5 ? -1 : 1) : 0),
      ferry: !!opts.ferry, fishOwned: !!opts.fishOwned, type: opts.type, moored: !!opts.moored,
      horned: false, headOn: !!opts.headOn, hitCD: 0, phase: r() * 6, washT: 0
    };
    // never start on (or right next to) a sandbank
    for (let k = 0; k < 20 && river.charDepth(river.center(s) + v.off, s).v > 0; k++) {
      const hit = river.charDepth(river.center(s) + v.off, s).hit;
      v.off += (hit.across >= 0 ? 1 : -1) * 12;
    }
    v.targetOff = v.off;
    v.latV = 0; v.yaw = 0; v.reactT = 0;
    this.scene.add(mesh);
    this.list.push(v);
    this.place(v, 0);
    return v;
  }

  populate(fromS, toS) {
    const { bulk, boat } = this.leg.traffic;
    const L = this.river.L;
    // Sadarghat's ferry boats (kheya), rowing passengers across the Buriganga to Keraniganj and back
    for (let i = 0; i < 14; i++) {
      const s = 230 + this.r() * 700, half = this.river.width(s) / 2;
      this.spawn('boat', s, { ferry: true, off: (this.r() - 0.5) * half * 1.4, v: 1.4 + this.r() * 1.2 });
    }

    for (let i = 0; i < bulk; i++) this.spawn('bulk', fromS + this.r() * (toS - fromS));
    for (let i = 0; i < boat; i++) this.spawn(this.r() < 0.3 ? 'trawler' : 'boat', fromS + this.r() * (toS - fromS));
  }

  // the big river's own traffic, kept up ahead of the launch while it is on the Meghna: a couple of cargo
  // coasters or tankers in the channel, and a dredger or two at work near the banks
  keepBigRiver(player, dt) {
    const [m0, m1] = this.bigRiver();
    if (m1 <= m0 || player.s < m0 - 2200 || player.s > m1) return;
    this.coasterT = (this.coasterT ?? 0) - dt;
    this.dredgerT = (this.dredgerT ?? 0) - dt;
    const ns = player.s + 1700 + this.r() * 400;
    let nc = 0, nd = 0, close = false;
    for (const v of this.list) {
      if (v.type === 'coaster') nc++; else if (v.type === 'dredger') nd++;
      if ((v.type === 'coaster' || v.type === 'dredger') && Math.abs(v.s - ns) < 400) close = true;
    }
    if (close) return;
    if (nc < 2 && this.coasterT <= 0 && ns > m0 && ns < m1 - 200) { this.spawnCoaster(ns); this.coasterT = 20 + this.r() * 25; }
    else if (nd < 2 && this.dredgerT <= 0 && ns > m0 + 250 && ns < m1 - 400) { this.spawnDredger(ns); this.dredgerT = 35 + this.r() * 40; }
  }

  // where the wide river (the Meghna) runs on this leg, in metres
  bigRiver() {
    const L = this.river.L, z = this.leg.zones;
    let a = 0, b = 0;
    for (let i = 0; i < z.length; i++) {
      if (z[i][1] !== 'z_meg') continue;
      a = i ? z[i - 1][0] : 0;
      while (i + 1 < z.length && z[i + 1][1] === 'z_meg') i++;   // a voyage lists the Meghna once per leg
      b = Math.min(1, z[i][0]);
      break;
    }
    return [a * L, b * L];
  }

  // a cargo coaster or oil tanker, going up or down the main channel at a steady 8 to 11 knots
  spawnCoaster(s) {
    const half = this.river.width(s) / 2;
    return this.spawn('bulk', s, { type: 'coaster', v: 4 + this.r() * 1.8, off: (this.r() - 0.5) * half * 0.9 });
  }

  // a sand dredger at work, moored out of the channel near one bank
  spawnDredger(s) {
    const half = this.river.width(s) / 2;
    if (half < 150) return null;
    const off = (this.r() < 0.5 ? -1 : 1) * (half - 45 - this.r() * 50);
    return this.spawn('bulk', s, { type: 'dredger', v: 0, off, moored: true, dir: -1 });
  }

  remove(v) {
    this.scene.remove(v.mesh);
    v.mesh.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); } });
    this.list.splice(this.list.indexOf(v), 1);
  }

  // the player sounded the horn: vessels ahead near the player's line move aside
  horn(px, ps, heading) {
    let moved = null;
    for (const v of this.list) {
      if (v.moored) continue;
      const ds = v.s - ps;
      if (ds < -20 || ds > 420) continue;
      const vx = this.river.center(v.s) + v.off;
      const predicted = this.river.center(v.s) + (px - this.river.center(ps)) + Math.tan(heading) * ds;
      if (Math.abs(vx - predicted) > 70) continue;
      const away = vx >= predicted ? 1 : -1;
      // the crew react after a moment (a big bulkhead is slower to answer than a boatman).
      // A vessel already warned (by the rival's horn, a bump, or giving way earlier) still answers the
      // player's horn when it is heading back into the player's line.
      const pOff = predicted - this.river.center(v.s);
      const aim = v.pendingOff ?? v.targetOff;
      const inTheWay = Math.abs(aim - pOff) < 45 + v.beam;
      if (!v.horned || (inTheWay && !(v.reactT > 0))) {
        v.pendingOff = v.off + away * (60 + v.beam * 2);
        v.reactT = (v.kind === 'bulk' ? 0.7 : 0.4) + this.r() * 0.7;
      }
      v.horned = true;
      if (v.headOn) moved = v;
    }
    return moved;
  }

  place(v, t) {
    const river = this.river;
    const x = river.center(v.s) + v.off;
    // a fishing boat lying at the end of its net, or casting, keeps its own heading across the stream
    const h = v.fixH !== undefined ? river.dir(v.s) + v.fixH + Math.sin(t * 0.07 + v.phase) * 0.08
      : river.dir(v.s) + (v.dir < 0 ? Math.PI : 0) + (v.cross ? v.cross * 1.2 : 0) + (v.yaw || 0)
      + (v.moored ? Math.sin(t * 0.05 + v.phase) * 0.06 : 0);
    v.x = x;
    v.heading = h;
    v.mesh.position.set(x, Math.sin(t * 1.3 + v.phase) * 0.08, -v.s);
    v.mesh.rotation.set(0, -h, 0);
    const roll = Math.sin(t * 1.1 + v.phase) * (v.kind === 'bulk' ? 0.01 : 0.04) + (v.rock || 0) * Math.sin(t * 6) + (v.yaw || 0) * (v.kind === 'bulk' ? 0.05 : 0.15);
    v.mesh.rotation.z = roll;
    if (v.mesh.userData.anim) v.mesh.userData.anim(t + v.phase);
  }

  update(dt, t, player, waveAmp) {
    const river = this.river;
    // the fishing boats and their nets (ships/fishing.js) are laid out and drift first
    this.fishing?.update(dt, t, player);
    const nets = this.fishing?.nets || [];
    // the player's launch, as points across the river (lat = offset from the centre line)
    // (at speed the player must use the horn; when manoeuvring slowly, everyone gives way)
    // A launch backing out or swinging round sweeps across the channel, so where she will be in the next
    // few seconds counts too, not only where she is now.
    const pc = [];
    for (const b of [player, this.rival]) {
      if (!b || Math.abs(b.v) >= 5) continue;
      const vx = b.fwdX * b.v + Math.cos(b.heading) * b.side, vs = -(b.fwdZ * b.v + Math.sin(b.heading) * b.side);
      for (const T of [0, 4, 8]) {
        if (T && Math.hypot(vx, vs) < 0.5) break;
        for (const c of b.circles()) { const s = -c.z + vs * T, x = c.x + vx * T; pc.push({ s, lat: x - river.center(s), r: c.r }); }
      }
    }
    for (const v of this.list) {
      v.hitCD = Math.max(0, v.hitCD - dt);
      if (v.moored) {
        v.latV = 0; v.targetOff = v.off;
        if (!v.fishOwned && (v.s < player.s - 700 || v.s > player.s + 2200)) v.dead = true;
        continue;
      }
      if (v.reactT > 0) { v.reactT -= dt; if (v.reactT <= 0 && v.pendingOff !== undefined) { v.targetOff = v.pendingOff; v.pendingOff = undefined; } }
      v.rock = Math.max(0, (v.rock || 0) - dt * 0.15);
      if (v.cross) {
        v.targetOff += v.cross * v.v * dt;
        const half = river.width(v.s) / 2 - 30;
        if (Math.abs(v.targetOff) > half) v.cross = -v.cross;
      }
      v.s += v.dir * v.v * dt * (v.cross ? 0.15 : 1) * (v.ease ?? 1);
      const half = river.width(v.s) / 2 - v.beam - 12;
      // keep off the chars: look ahead along the line we are steering for, and turn away early
      for (const ahead of [40, 90, 150]) {
        const ls = v.s + v.dir * ahead;
        const look = river.charDepth(river.center(ls) + v.targetOff, ls);
        if (look.v > 0) {
          v.targetOff += (look.hit.across >= 0 ? 1 : -1) * 25 * dt * 3;
          if (v.cross) v.cross = (look.hit.across >= 0 ? 1 : -1);   // a crossing boat turns back
          break;
        }
      }
      // a head-on bulkhead follows the player's line until it is warned
      if (v.headOn && !v.horned) {
        const pOff = player.x - river.center(player.s);
        if (v.s - player.s > 160) v.targetOff += (pOff - v.targetOff) * Math.min(1, dt * 0.6);
      }
      // go round the end of a fishing net lying ahead across the line, by the nearer end with room
      for (const n of nets) {
        const ahead = (n.s0 - v.s) * v.dir;
        if (ahead < -10 || ahead > 120 + v.v * 10) continue;
        const m = v.beam / 2 + 10;
        if (v.targetOff < n.lo - m || v.targetOff > n.hi + m) continue;
        const a = n.lo - m - 4, b = n.hi + m + 4, lim = river.width(v.s) / 2 - v.beam - 12;
        v.targetOff = (Math.abs(v.off - a) < Math.abs(v.off - b) && a > -lim) || b > lim ? a : b;
      }
      const want0 = v.targetOff;
      v.targetOff = Math.max(-half, Math.min(half, v.targetOff));
      // stay away from the ghat pontoons
      for (const k of this.keepClear || []) {
        if (v.s > k.s0 && v.s < k.s1) {
          const lim = half - (k.d || 110);
          if (k.side > 0) v.targetOff = Math.min(v.targetOff, lim); else v.targetOff = Math.max(v.targetOff, -lim);
        }
      }
      // waved off by the rival berthing at the ghat: head out to where she asked, at once
      const waved = v.dockWaved && v.dockWaved.holding && v.dockTarget !== undefined;
      if (waved) v.targetOff = Math.max(-half, Math.min(half, v.dockTarget));
      // give way to the player's launch (for example while it backs out of a ghat across the channel):
      // steer round the side with room, or ease off and wait when there is none
      let lo = Infinity, hi = -Infinity, near = Infinity;
      for (const c of pc) {
        const ahead = (c.s - v.s) * v.dir;
        if (ahead > -v.len * 0.5 - c.r && ahead < 150 + v.v * 6) { lo = Math.min(lo, c.lat - c.r); hi = Math.max(hi, c.lat + c.r); near = Math.min(near, ahead - c.r); }
      }
      let easeT = 1;
      v.giving = false;
      if (lo < hi && !(v.headOn && !v.horned) && !waved && !v.moored) {
        const m = v.beam / 2 + 10;
        if (v.targetOff > lo - m && v.targetOff < hi + m) {
          const a = lo - m, b = hi + m;
          const okA = a > -half, okB = b < half;
          v.giving = true;
          if (okA && (!okB || Math.abs(v.off - a) < Math.abs(v.off - b))) v.targetOff = a;
          else if (okB) v.targetOff = b;
          else easeT = 0.15;
          // still in the way: slow down until there is room
          if (near > v.len * 0.5 && v.off > lo - v.beam / 2 - 2 && v.off < hi + v.beam / 2 + 2) easeT = Math.min(easeT, 0.3);
          if (near <= v.len * 0.5) easeT = 1;   // already alongside: carry on past rather than linger
        }
      }
      v.ease = (v.ease ?? 1) + (easeT - (v.ease ?? 1)) * Math.min(1, dt * 0.6);
      // a crossing boat that has reached its limit (a bank, a ghat) turns round
      if (v.cross && Math.sign(want0 - v.targetOff) === v.cross && Math.abs(want0 - v.targetOff) > 0.5) v.cross = -v.cross;
      // line up with a gap between the piers before reaching a bridge
      for (const b of this.bridges || []) {
        const ahead = (b.s - v.s) * v.dir;
        if (ahead > -v.len - 60 && ahead < 260) v.targetOff = b.gapOff(v.targetOff, v.beam);
      }
      // sideways motion builds up and dies away smoothly, as a hull turns and straightens
      const maxLat = (v.horned || v.giving ? { bulk: 4.2, trawler: 4.5, boat: 2.4 } : { bulk: 1.6, trawler: 2.5, boat: 1.4 })[v.kind] || 2;
      const accel = { bulk: 0.65, trawler: 1.1, boat: 0.9 }[v.kind] || 0.8;
      const want = Math.max(-maxLat, Math.min(maxLat, (v.targetOff - v.off) * 0.3));
      v.latV += Math.max(-accel * dt, Math.min(accel * dt, want - v.latV));
      v.off += v.latV * dt;
      if (Math.abs(v.off) > half + 6) { v.off = Math.sign(v.off) * (half + 6); v.latV = 0; }
      // the bow points where the vessel is going
      const along = Math.max(1.5, v.v * (v.cross ? 0.15 : 1));
      const yawT = v.cross ? 0 : v.dir * Math.atan2(v.latV, along);
      v.yaw += (yawT - v.yaw) * Math.min(1, dt * 1.2);
      // keep the river busy around the player
      if (v.s < player.s - 700 || v.s > player.s + 2200) v.dead = true;
    }
    this.keepBigRiver(player, dt);
    this.separate();
    for (const v of this.list) this.place(v, t);
    for (const v of this.list.slice()) {
      if (!v.dead) continue;
      const kind = v.kind === 'trawler' ? 'trawler' : v.kind;
      this.remove(v);
      if (v.ferry || v.fishOwned) continue;   // the ferries stay at Sadarghat; the fishing module keeps its own
      const ns = player.s + 1200 + this.r() * 900;
      if (v.type) continue;   // replaced by keepBigRiver
      if (player.s < river.L - 500) this.spawn(kind, ns);
    }
  }

  // Vessels are solid: they never overlap bridge piers, landings, sandbanks or each other.
  // Overlaps are pushed apart along the line between the touching parts (heavier vessels move less).
  separate() {
    const list = this.list, river = this.river;
    const mass = { bulk: 4, trawler: 1.5, boat: 0.6 };
    for (const v of list) {
      v.x = river.center(v.s) + v.off;
      v.cs = this.circles(v);
    }
    for (const v of list) {
      // sandbanks: pushed back out into deep water, and steering away
      for (const c of v.cs) {
        const cd = river.charDepth(c.x, -c.z);
        if (cd.v > 0.35) {
          const sg = cd.hit.across >= 0 ? 1 : -1;
          v.off += sg * Math.min(3, cd.v * 2);
          v.latV = sg * Math.max(Math.abs(v.latV), 0.5);
          if ((v.targetOff - v.off) * sg < 15) v.targetOff = v.off + sg * 25;
          break;
        }
      }
      // piers, landings, moored launches and boats tied up at the bank
      for (const o of this.obstacles || []) {
        if (Math.abs(o.s - v.s) > v.len / 2 + o.r + 2) continue;
        for (const c of v.cs) {
          const dx = c.x - o.x, ds = -c.z - o.s, d = Math.hypot(dx, ds), min = c.r + o.r + 1;
          if (d >= min || d < 0.001) continue;
          const push = min - d;
          v.off += (dx / d) * push;
          v.s += (ds / d) * push * 0.5;
          const sg = dx >= 0 ? 1 : -1;
          if ((v.targetOff - v.off) * sg < 0) v.targetOff = v.off;
          break;
        }
      }
    }
    // the rival launch is solid and heavy: traffic is pushed off it (a bulk carrier shares the shove)
    const rv = this.rival;
    // only a launch under way can be shoved; moored, backing out on her lines or berthing she holds her place
    const rvFree = rv && this.rivalAI && this.rivalAI.mode === 'race';
    if (rv) {
      const rc = rv.circles();
      for (const v of list) {
        if (Math.abs(v.s - rv.s) > (v.len + rv.len) / 2 + 4) continue;
        for (const c of v.cs) {
          for (const a of rc) {
            const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz), min = c.r + a.r + 0.5;
            if (d >= min || d < 0.001) continue;
            const push = min - d, kv = v.kind === 'bulk' && rvFree ? 0.6 : 1;
            v.off += (dx / d) * push * kv;
            v.s -= (dz / d) * push * kv * 0.5;
            if (kv < 1) { rv.x -= (dx / d) * push * (1 - kv); rv.s += (dz / d) * push * (1 - kv); }
            const sg = dx >= 0 ? 1 : -1;
            if ((v.targetOff - v.off) * sg < 10) v.targetOff = v.off + sg * 15;
          }
        }
      }
    }
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (Math.abs(a.s - b.s) > (a.len + b.len) / 2 + 4) continue;
        let hit = null;
        for (const ca of a.cs) for (const cb of b.cs) {
          const dx = cb.x - ca.x, ds = -cb.z + ca.z, d = Math.hypot(dx, ds), min = ca.r + cb.r + 1.5;
          if (d < min && (!hit || min - d > hit.pen)) hit = { dx, ds, d: Math.max(d, 0.001), pen: min - d };
        }
        if (!hit) continue;
        const ma = mass[a.kind] || 1, mb = mass[b.kind] || 1, ka = mb / (ma + mb), kb = ma / (ma + mb);
        const nx = hit.dx / hit.d, ns = hit.ds / hit.d;
        a.off -= nx * hit.pen * ka; a.s -= ns * hit.pen * ka * 0.5;
        b.off += nx * hit.pen * kb; b.s += ns * hit.pen * kb * 0.5;
        // both keep steering away from each other
        const sg = nx >= 0 ? 1 : -1;
        if (sg > 0) { a.targetOff = Math.min(a.targetOff, a.off - 4); b.targetOff = Math.max(b.targetOff, b.off + 4); }
        else { a.targetOff = Math.max(a.targetOff, a.off + 4); b.targetOff = Math.min(b.targetOff, b.off - 4); }
        // a crossing boat that bumps something turns back
        if (a.cross) a.cross = -sg; if (b.cross) b.cross = sg;
      }
    }
    // Last, the things that never move: pontoons, piers, moored launches and the bank itself. Whatever
    // shoved a vessel this frame (the rival, another vessel), it ends up outside them. If the rival is the
    // one pressing it there, the rival is pushed back instead, so nothing is ever squeezed through a pontoon.
    for (const v of list) {
      const pinned = this.fixSolids(v);
      if (!pinned || !rv) continue;
      for (const c of this.circles(v)) {
        for (const a of rv.circles()) {
          const dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz), min = c.r + a.r + 0.5;
          if (d >= min || d < 0.001) continue;
          if (rvFree) { rv.x += (dx / d) * (min - d); rv.s -= (dz / d) * (min - d); rv.v *= 0.9; }
        }
      }
    }
  }

  // push a vessel out of pontoons, fixed obstacles and the banks; returns true if it had to be moved
  fixSolids(v) {
    const river = this.river;
    let moved = false;
    for (let iter = 0; iter < 3; iter++) {
      v.x = river.center(v.s) + v.off;
      let any = false;
      for (const c of this.circles(v)) {
        const hit = pontoonPush(this.ghats, c.x, c.z, c.r + 1);
        if (hit) {
          v.off += hit.nx * hit.pen;
          v.s -= hit.nz * hit.pen;
          // and it steers off the pontoon, out into the river
          const sg = -hit.side;
          if ((v.targetOff - v.off) * sg < 20) v.targetOff = v.off + sg * 30;
          v.latV = sg * Math.max(0, sg * v.latV);
          if (v.cross) v.cross = sg;
          any = true;
          break;
        }
        for (const o of this.obstacles || []) {
          if (Math.abs(o.s + c.z) > c.r + o.r + 2) continue;
          const dx = c.x - o.x, ds = -c.z - o.s, d = Math.hypot(dx, ds), min = c.r + o.r + 1;
          if (d >= min || d < 0.001) continue;
          v.off += (dx / d) * (min - d);
          v.s += (ds / d) * (min - d);
          any = true;
        }
      }
      // the bank: no part of the hull goes ashore
      const half = river.width(v.s) / 2 - v.beam / 2 - 4;
      if (Math.abs(v.off) > half) { v.off = Math.sign(v.off) * half; v.latV = 0; any = true; }
      if (!any) break;
      moved = true;
    }
    v.x = river.center(v.s) + v.off;
    return moved;
  }

  circles(v) {
    const n = Math.max(2, Math.round(v.len / v.beam));
    const fx = Math.sin(v.heading), fz = -Math.cos(v.heading);
    const out = [];
    for (let i = 0; i < n; i++) {
      const o = (i / (n - 1) - 0.5) * (v.len - v.beam);
      out.push({ x: v.x + fx * o, z: -v.s + fz * o, r: v.beam / 2 });
    }
    return out;
  }
}

// Steers a Boat (the rival launch) along the river, around traffic and chars, and into its berth.
export class RivalAI {
  constructor(boat, river) {
    this.b = boat;
    this.river = river;
    this.lane = -0.12;     // fraction of the river width from the centreline
    this.mode = 'moored';
    this.berth = null;
    this.docked = false;
    this.honk = () => {};
  }

  update(dt, traffic, player) {
    const b = this.b, river = this.river;
    if (this.mode === 'moored') return 0;
    if (this.mode === 'dock') return this.dock(dt, traffic);

    const w = river.width(b.s);
    let laneOff = this.lane * w;
    const half0 = w / 2 - b.beam - 20;
    // look for trouble ahead: where will each vessel be when we meet it?
    const ahead0 = traffic.list
      .map((v) => ({ v, ds: v.s - b.s }))
      .filter((o) => o.ds > -b.len * 0.6 && o.ds < 420)
      .sort((a, c) => a.ds - c.ds);
    for (const { v, ds } of ahead0) {
      const clear = v.beam / 2 + b.beam / 2 + 14;
      // a vessel moving aside occupies everything between where it is and where it is going
      // (a fishing boat's net counts as part of it: she goes round the end, not through the floats)
      const lo = Math.min(v.off, v.targetOff ?? v.off, v.net ? v.net.lo : Infinity), hi = Math.max(v.off, v.targetOff ?? v.off, v.net ? v.net.hi : -Infinity);
      const vOff = (lo + hi) / 2;
      if (laneOff > lo - clear && laneOff < hi + clear) {} else continue;
      // sound the horn at vessels close ahead: they move aside, as they do for the player
      if (this.honk && ds > 0 && ds < 260 && !v.horned && v.kind !== 'boat') { v.targetOff = v.off + (v.off >= laneOff ? 1 : -1) * (50 + v.beam * 2); v.horned = true; this.honk(); }
      const left = lo - clear - 4, right = hi + clear + 4;
      const goLeft = Math.abs(left - laneOff) < Math.abs(right - laneOff);
      laneOff = goLeft ? (left > -half0 ? left : right) : (right < half0 ? right : left);
    }
    // keep well clear of the player: never ram them from behind or squeeze alongside
    const pds = player.s - b.s;
    const pOff = player.x - river.center(player.s);
    const need = b.beam / 2 + player.beam / 2 + 18;
    this.blocked = false;
    if (pds > -b.len - 20 && pds < 200 && Math.abs(pOff - laneOff) < need) {
      // stay on the side we are already on, never cut across the player's bow
      const myOff = b.x - river.center(b.s);
      const half1 = w / 2 - b.beam - 20;
      let goLeft = myOff < pOff;
      if (goLeft && pOff - need < -half1) goLeft = pds < 0;      // no room on the left: only if we are ahead
      if (!goLeft && pOff + need > half1) goLeft = !(pds < 0);
      laneOff = goLeft ? pOff - need : pOff + need;
      // the player is right ahead and we cannot get round yet: ease off
      if (pds > 0 && pds < b.len + 50 && Math.abs(pOff - (this.curOff ?? laneOff)) < need) this.blocked = true;
    }
    const ahead = b.s + 90 + Math.max(0, b.v) * 3;
    const cd = river.charDepth(river.center(ahead) + laneOff, ahead);
    if (cd.v > 0) laneOff += (cd.hit.across >= 0 ? 1 : -1) * (cd.hit.c.wid * 0.9);
    const half = w / 2 - b.beam - 20;
    laneOff = Math.max(-half, Math.min(half, laneOff));
    // go through the navigation span of a bridge ahead
    for (const br of this.bridges || []) {
      const ds = br.s - b.s;
      if (ds > -b.len && ds < 220) {
        const lim = br.navHalf - b.beam / 2 - 7;
        laneOff = Math.max(-lim, Math.min(lim, laneOff));
      }
    }
    this.curOff = this.curOff === undefined ? laneOff : this.curOff + (laneOff - this.curOff) * Math.min(1, dt * 1.6);

    const tx = river.center(ahead) + this.curOff;
    const desired = Math.atan2(tx - b.x, ahead - b.s);
    let err = desired - b.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, err * 3.2));

    // pace: race hard, ease off when far ahead so the player has a chance
    const lead = b.s - player.s;
    b.throttle = this.blocked ? 1 : lead > 380 ? 2 : 3;
    // the player's launch close under her bow (just out of the berth, or swinging across): ease off,
    // and go astern if she would hit it. She keeps a safe stopping distance like a real master.
    {
      const fx = Math.sin(b.heading), fs = Math.cos(b.heading);
      const dx = player.x - b.x, ds = player.s - b.s;
      const along = dx * fx + ds * fs, across = Math.abs(dx * fs - ds * fx);
      // how wide the player looks from here (she may lie across our course)
      const rel = player.heading - b.heading;
      const halfW = Math.abs(Math.sin(rel)) * player.len / 2 + Math.abs(Math.cos(rel)) * player.beam / 2;
      const gap = along - b.len / 2 - (Math.abs(Math.cos(rel)) * player.len / 2 + Math.abs(Math.sin(rel)) * player.beam / 2);
      const closing = b.v - player.v * Math.cos(rel);
      this.yielding = false;
      if (along > 0 && across < halfW + b.beam / 2 + 8 && gap < 40 + Math.max(0, closing) * 8) {
        this.yielding = true;
        b.throttle = closing > 0.5 && gap < 15 + closing * 5 ? -1 : closing > 0 ? 0 : Math.min(b.throttle, 1);
      }
    }
    // a crew that waited at the ghat for you to pass pushes her engines harder to catch up
    this.speedMul = lead < -150 ? 1.05 + Math.min(0.07, (-lead - 150) / 4000) : 1;
    if (this.berth && this.berth.s - b.s < 260) { this.mode = 'dock'; this.dockFrom = { x: b.x, s: b.s, h: b.heading, v: b.v }; this.dockT = 0; }
    return steer;
  }

  // Berthing: she slows from her racing speed and glides alongside the pontoon. Like a real master she
  // will not push through a vessel lying in her way: she holds, sounds her horn and waits for it to move off,
  // and the vessel is waved out into the river, never onto the pontoon or the bank.
  dock(dt, traffic) {
    const b = this.b, f = this.dockFrom, B = this.berth;
    const dist = Math.hypot(B.x - f.x, B.s - f.s);
    const dur = dist / 7;
    const pose = (T) => {
      const k = T / dur, e = 1 - Math.pow(1 - k, 2);
      return { x: f.x + (B.x - f.x) * e, s: f.s + (B.s - f.s) * e, h: f.h + (B.h - f.h) * Math.min(1, k * 1.5), k };
    };
    const next = pose(Math.min(dur, this.dockT + dt));
    // look a little further along the approach for anything in the way
    const look = pose(Math.min(dur, this.dockT + 6));
    const blocker = traffic && this.inWay([next, look], traffic);
    this.holding = !!blocker;
    if (blocker) {
      // stop where she is and clear the berth
      b.v *= Math.max(0, 1 - dt * 1.5);
      // her approach runs from where she lies now in toward the bank, so anything waved out past
      // her own river-side beam is clear of it
      const toBank = Math.sign(B.x - f.x) || 1;
      const myOff = b.x - this.river.center(b.s);
      for (const v of blocker) {
        // one lying between her and the pontoon cannot cross her bows: it keeps its line and carries on past
        if ((v.off - myOff) * toBank > 0) {
          v.horned = true; v.dockWaved = this; v.dockTarget = v.off;
          v.v = Math.max(v.v, v.kind === 'boat' ? 1.5 : 3);
          continue;
        }
        const clearOff = myOff - toBank * (b.beam / 2 + v.beam / 2 + 25);
        if (v.dockWaved !== this || (v.targetOff - clearOff) * toBank > 1) {
          v.horned = true; v.dockWaved = this;
          v.targetOff = v.dockTarget = Math.min(clearOff * toBank, (v.off - toBank * (v.beam + 40)) * toBank) * toBank;
          v.pendingOff = undefined;
          if (v.cross) v.cross = -toBank;
        }
      }
      if ((this.holdHonkT = (this.holdHonkT || 0) - dt) <= 0) { this.holdHonkT = 6; this.honk(); }
      // a vessel right under her bow cannot get out of the way: she goes slow astern to give it room,
      // and plans a fresh approach from wherever she ends up
      const under = this.inWay([{ x: b.x, s: b.s, h: b.heading }], traffic, 6);
      if (under && under.some((v) => (v.s - b.s) * Math.cos(b.heading) + (v.x - b.x) * Math.sin(b.heading) > 0)) {
        const back = Math.min(1.5, (this.astern || 0) + dt * 0.6);
        this.astern = back;
        b.x -= Math.sin(b.heading) * back * dt;
        b.s -= Math.cos(b.heading) * back * dt;
        b.v = -back;
        this.replan = true;
      } else this.astern = 0;
      return 0;
    }
    this.astern = 0;
    if (this.replan) {
      this.replan = false;
      this.dockFrom = { x: b.x, s: b.s, h: b.heading, v: b.v };
      this.dockT = 0;
      return 0;
    }
    this.dockT = Math.min(dur, this.dockT + dt);
    const p = pose(this.dockT);
    b.x = p.x; b.s = p.s; b.heading = p.h;
    b.v = 7 * (1 - p.k);
    b.roll *= 0.98;
    if (p.k >= 1 && !this.docked) { this.docked = true; b.v = 0; }
    return 0;
  }

  // traffic that the rival's hull would touch at any of these poses (with a couple of metres to spare)
  inWay(poses, traffic, margin = 2) {
    const b = this.b, save = { x: b.x, s: b.s, h: b.heading };
    let out = null;
    for (const q of poses) {
      b.x = q.x; b.s = q.s; b.heading = q.h;
      const rc = b.circles();
      for (const v of traffic.list) {
        if (Math.abs(v.s - q.s) > (b.len + v.len) / 2 + 6) continue;
        const vc = traffic.circles(v);
        if (rc.some((a) => vc.some((c) => Math.hypot(a.x - c.x, a.z - c.z) < a.r + c.r + margin))) (out ||= new Set()).add(v);
      }
    }
    b.x = save.x; b.s = save.s; b.heading = save.h;
    return out && [...out];
  }
}

export const tmpV = new THREE.Vector3();
