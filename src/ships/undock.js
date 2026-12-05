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
    // a big launch backs out slowly (about 2 to 3 m/s at most) and swings round on her engines over half a minute
    this.T1 = Math.max(12, D / 4.5 * 1.5); this.T2 = 18;
    this.t = 0;
    this.done = false;
  }

  // where she is at time T of the manoeuvre
  pose(T) {
    if (T < this.T1) {
      const e = smooth(T / this.T1);
      return { x: this.p0.x + (this.p1.x - this.p0.x) * e, s: this.p0.s + (this.p1.s - this.p0.s) * e, h: this.p0.h, back: true };
    }
    const k = Math.min(1, (T - this.T1) / this.T2), e = smooth(k), m = k * k;
    // the pivot moves on a gentle curve: mostly downstream once the turn is under way
    return { x: this.p1.x + (this.p2.x - this.p1.x) * m, s: this.p1.s + (this.p2.s - this.p1.s) * m, h: this.p0.h + this.dh * e, k };
  }

  // clear(poses): true when nothing (the player's launch) is in the way of those poses.
  // A master does not back a 70 m launch out into a channel with another launch in it: she waits on her
  // lines until the water astern is clear, and stops the manoeuvre if somebody comes across.
  update(dt, clear) {
    const b = this.b;
    if (this.done) return true;
    const end = this.T1 + this.T2;
    // before letting go she checks the whole way out astern; once moving, the next stretch
    const span = this.t === 0 ? [0.5, 0.25, 0.5, 0.75, 1].map((f) => this.T1 * f) : [dt, 3, 6, 10].map((x) => this.t + x);
    const ahead = span.map((T) => this.pose(Math.min(T, end)));
    this.holding = clear ? !clear(ahead, this.t === 0) : false;
    // somebody is right on top of her while she is still backing out: she goes ahead again, back
    // toward her berth, to open the channel (the swing, once begun, is finished or held)
    const retreat = this.holding && this.t > 0 && this.t < this.T1 && clear && !clear([this.pose(this.t)]);
    const want = retreat ? -0.6 : this.holding ? 0 : 1;
    this.rate = (this.rate ?? 0) + (want - (this.rate ?? 0)) * Math.min(1, dt * (want < (this.rate ?? 0) ? 2 : 0.9));
    this.t = Math.max(0, this.t + dt * this.rate);
    if (this.t === 0 && this.rate < 0) this.rate = 0;
    const px = b.x, ps = b.s;
    const q = this.pose(this.t);
    b.x = q.x; b.s = q.s; b.heading = q.h;
    b.throttle = Math.abs(this.rate) < 0.05 ? 0 : (q.back === (this.rate > 0)) ? -1 : 1;
    if (!q.back && q.k >= 1) this.done = true;
    // speed along the heading, for the wake, the engine sound and the hand-over
    const vx = (b.x - px) / Math.max(dt, 1e-4), vs = (b.s - ps) / Math.max(dt, 1e-4);
    b.v = vx * Math.sin(b.heading) + vs * Math.cos(b.heading);
    b.yawRate = 0; b.side = 0;
    b.roll *= 0.98;
    if (this.done) b.v = Math.max(b.v, 3);
    return this.done;
  }
}
