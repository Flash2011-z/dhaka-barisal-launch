// Leaving a nose-in berth, the way the big launches do it at Sadarghat: back straight out until
// clear of the launches on either side, then swing the bow round to point downstream, then go ahead slowly.
// It moves the Boat directly (no physics) and reports when the captain can take over.
const smooth = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

export class Undock {
  constructor(boat, river) {
    this.b = boat;
    this.river = river;
    const fx = Math.sin(boat.heading), fs = Math.cos(boat.heading);
    this.p0 = { x: boat.x, s: boat.s, h: boat.heading };
    const D = boat.len + 14;                                    // the neighbours' sterns are about one launch-length out
    this.p1 = { x: boat.x - fx * D, s: boat.s - fs * D };
    this.p2 = { x: this.p1.x, s: this.p1.s + 55 };              // the swing carries her a little downstream
    this.hT = river.dir(this.p2.s);
    let dh = this.hT - this.p0.h;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    this.dh = dh;
    this.T1 = 12; this.T2 = 12;
    this.t = 0;
    this.done = false;
  }

  update(dt) {
    const b = this.b;
    if (this.done) return true;
    this.t += dt;
    const px = b.x, ps = b.s;
    if (this.t < this.T1) {
      const e = smooth(this.t / this.T1);
      b.x = this.p0.x + (this.p1.x - this.p0.x) * e;
      b.s = this.p0.s + (this.p1.s - this.p0.s) * e;
      b.heading = this.p0.h;
      b.throttle = -1;
    } else {
      const k = Math.min(1, (this.t - this.T1) / this.T2), e = smooth(k);
      // the pivot moves on a gentle curve: mostly downstream once the turn is under way
      const m = k * k;
      b.x = this.p1.x + (this.p2.x - this.p1.x) * m;
      b.s = this.p1.s + (this.p2.s - this.p1.s) * m;
      b.heading = this.p0.h + this.dh * e;
      b.throttle = 1;
      if (k >= 1) this.done = true;
    }
    // speed along the heading, for the wake, the engine sound and the hand-over
    const vx = (b.x - px) / Math.max(dt, 1e-4), vs = (b.s - ps) / Math.max(dt, 1e-4);
    b.v = vx * Math.sin(b.heading) + vs * Math.cos(b.heading);
    b.yawRate = 0; b.side = 0;
    b.roll *= 0.98;
    if (this.done) b.v = Math.max(b.v, 3);
    return this.done;
  }
}
