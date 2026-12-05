import { Sound } from '../core/audio.js';

// The calls to prayer on a run (planned in climate.js planAzan). When a mosque's turn comes, it is given a
// real mosque on the bank near the launch (or, out where the map shows none close by, one in a village just
// back from the bank), and its voice is placed there: louder and clearer as you pass it, fading and
// muffled behind, panned to its side of the river.
export class AzanCalls {
  constructor(prayers, river, origin) {
    this.prayers = prayers || [];
    this.river = river;
    this.origin = origin;   // the ghat's own mosques, for the calls heard while boarding
    this.voices = [];
    this.used = new Set();
  }
  // mins: the clock. player: { s, x }. cam: the camera. onCall(prayer): the first call of each prayer.
  update(mins, player, cam, onCall) {
    for (const P of this.prayers) {
      for (const c of P.callers) {
        if (c.started || mins < c.at) continue;
        c.started = true;
        if (mins > c.at + 6) continue;   // long past (the run skipped ahead)
        if (!P.said) { P.said = true; onCall?.(P.name); }
        const spot = this.place(player, c.far);
        const v = Sound.azanVoice({ gain: c.gain });
        if (v) this.voices.push({ v, x: spot.x, z: spot.z, h: spot.h });
      }
    }
    if (!this.voices.length) return;
    // the camera's right, flat on the water, for the panning
    const dir = cam.getWorldDirection(this.tmp || (this.tmp = cam.position.clone()));
    const rx = -dir.z, rz = dir.x, rl = Math.hypot(rx, rz) || 1;
    for (let i = this.voices.length - 1; i >= 0; i--) {
      const a = this.voices[i];
      if (a.v.done) { this.voices.splice(i, 1); continue; }
      const dx = a.x - cam.position.x, dz = a.z - cam.position.z, d = Math.hypot(dx, dz, a.h - cam.position.y);
      const level = 320 / (320 + d);
      const pan = (dx * rx + dz * rz) / rl / Math.max(d, 1);
      a.v.set(level, pan, Math.min(1, d / 1800));
    }
  }
  // a mosque near the launch, nearest first but not always the very nearest; each used once
  // (far: one of the farther ones, for the later callers)
  place(player, far) {
    const r = this.river, list = r.mosques || [];
    const near = [];
    for (let i = 0; i < list.length; i++) {
      if (this.used.has(i)) continue;
      const m = list[i], d = Math.hypot(m.x - player.x, -m.z - player.s);
      if (d < 2600) near.push([d, i]);
    }
    near.sort((a, b) => a[0] - b[0]);
    if (near.length && Math.random() < 0.85) {
      const k = far ? Math.min(near.length - 1, 2 + Math.floor(Math.random() * 3)) : 0;
      const [, i] = near[k];
      this.used.add(i);
      return list[i];
    }
    // a village mosque just back from either bank, somewhere around the launch
    const s = Math.max(0, Math.min(r.L, player.s + (Math.random() - 0.3) * (far ? 2400 : 900)));
    const side = Math.random() < 0.5 ? -1 : 1;
    return { x: r.edge(s, side) + side * (60 + Math.random() * (far ? 500 : 200)), z: -s, h: 14 };
  }
  stop() { for (const a of this.voices) a.v.stop(1.5); this.voices.length = 0; }
}
