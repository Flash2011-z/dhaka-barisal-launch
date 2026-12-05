// A simple ship model on the water plane.
// heading 0 = moving down the river (-z). Positive heading turns toward +x (starboard).
// Roll is a damped spring: turns, waves, wind and wash push it; load makes the spring weaker.

export const THROTTLE = [-1, 0, 1, 2, 3];          // astern, stop, slow, half, full
const TARGET_SPEED = { '-1': -3.5, 0: 0, 1: 5, 2: 10.5, 3: 15 };   // m/s for an average launch

export class Boat {
  constructor(spec) {
    this.spec = spec;
    this.len = spec.len;
    this.beam = spec.beam;
    this.x = 0; this.s = 0;
    this.heading = 0;
    this.v = 0;           // forward speed
    this.side = 0;        // sideways drift speed (+ = starboard)
    this.yawRate = 0;
    this.roll = 0; this.rollV = 0;   // radians; + = leaning to starboard
    this.pitch = 0;
    this.throttle = 0;
    this.lf = 0.5;        // load factor: passengers / licensed
    this.kick = 0;
  }

  get fwdX() { return Math.sin(this.heading); }
  get fwdZ() { return -Math.cos(this.heading); }

  setLoad(lf) { this.lf = lf; }

  // how strongly the launch wants to come back upright (falls fast past the licensed load)
  stiffness() {
    const lf = this.lf;
    const k = lf <= 1 ? 1.0 - 0.25 * lf : 0.75 - (lf - 1) * 0.95;
    return Math.max(0.12, k) * this.spec.stab;
  }
  // how much outside forces push the roll
  sensitivity() { return 0.75 + 0.45 * this.lf; }
  // roll angle (radians) beyond which the launch capsizes
  capsizeAngle() { return (0.52 - Math.max(0, this.lf - 1) * 0.12) ; }

  update(dt, steer, env) {
    const sp = this.spec;
    const target = TARGET_SPEED[this.throttle] * sp.speed * (1 - Math.max(0, this.lf - 1) * 0.12) * (env.speedMul ?? 1);
    // heavy ships speed up slowly and slow down a little faster
    const acc = target > this.v ? 0.16 : 0.24;
    this.v += (target - this.v) * Math.min(1, dt * acc / (0.8 + this.lf * 0.25));
    if (env.drag) this.v *= Math.max(0, 1 - env.drag * dt);

    // rudder: needs water flowing past it, so turning is weak when slow
    const flow = Math.min(1, Math.abs(this.v) / 6) * 0.85 + 0.15 * Math.min(1, Math.abs(this.throttle));
    const maxYaw = 0.16 * sp.turn * (1.1 - Math.min(0.3, this.lf * 0.15));
    const want = steer * maxYaw * flow * (this.v < -0.3 ? -0.6 : 1);
    this.yawRate += (want - this.yawRate) * Math.min(1, dt * 0.9);
    this.heading += this.yawRate * dt;

    // sideways slip in turns and from current/wind
    const slipTarget = -this.yawRate * this.v * 0.18 + (env.pushSide || 0);
    this.side += (slipTarget - this.side) * Math.min(1, dt * 0.8);

    const fx = this.fwdX, fz = this.fwdZ;
    // starboard vector = (cos h, sin h) in (x, z)
    const rx = Math.cos(this.heading), rz = Math.sin(this.heading);
    const dx = fx * this.v + rx * this.side + (env.currentX || 0);
    const dz = fz * this.v + rz * this.side + (env.currentZ || 0);
    this.x += dx * dt;
    this.s -= dz * dt;

    // roll forces: a turning ship leans outward; waves and wash rock it
    const k = this.stiffness() * 1.1;
    const turnForce = -this.yawRate * this.v * 0.05;   // heels outward, away from the turn
    const force = (turnForce + (env.rollForce || 0)) * this.sensitivity() + this.kick;
    this.kick *= Math.max(0, 1 - dt * 6);
    const damp = 0.55 + 0.25 * this.stiffness();
    this.rollV += (force - k * this.roll - damp * this.rollV) * dt;
    this.roll += this.rollV * dt;
    this.pitch = (env.pitch || 0) * (0.6 + 0.2 * this.lf);
  }

  // circles along the hull for collision tests
  circles() {
    const out = [];
    const n = 5, r = this.beam * 0.5;
    for (let i = 0; i < n; i++) {
      const o = (i / (n - 1) - 0.5) * (this.len - this.beam);
      out.push({ x: this.x + this.fwdX * o, z: -this.s + this.fwdZ * o, r });
    }
    return out;
  }
}
