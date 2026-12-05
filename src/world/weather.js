import * as THREE from 'three';

// Weather on the voyage: Dhaka's smog, evening mist on the river, and the kalbaishakhi, the sudden
// pre-monsoon squall that sweeps in from the north-west with black cloud, driving rain, lightning and
// steep waves. The storm (if this run has one) is placed along the route and builds, peaks and passes.

// Rain: streaks falling round the camera, slanted by the wind. One draw call; not reflected in the water.
export class Rain {
  constructor(scene, n = 2400) {
    this.n = n;
    const pos = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const x = (Math.random() - 0.5) * 80, y = Math.random() * 40, z = (Math.random() - 0.5) * 80;
      pos.set([x, y, z, x, y, z], i * 6);   // both ends start together; the shader draws the streak
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const end = new Float32Array(n * 2), sp = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { end[i * 2] = 0; end[i * 2 + 1] = 1; sp[i * 2] = sp[i * 2 + 1] = Math.random(); }
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    g.setAttribute('aSeed', new THREE.BufferAttribute(sp, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(6, 3) }, uAmt: { value: 0 }, uCol: { value: new THREE.Color('#c8d0d8') } },
      transparent: true, depthWrite: false,
      vertexShader: `
        attribute float aEnd; attribute float aSeed;
        uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; uniform float uAmt;
        varying float vA;
        void main() {
          float fall = 22.0 + aSeed * 6.0;
          // wrap the drops in an 80 m box that moves with the camera
          vec3 p = position;
          p.y = mod(p.y - uTime * fall, 40.0);
          p.x += uWind.x * (40.0 - p.y) / fall;
          p.z += uWind.y * (40.0 - p.y) / fall;
          p.xz = mod(p.xz - uCam.xz + 40.0, 80.0) - 40.0 + uCam.xz;
          p.y += uCam.y - 14.0;
          // the streak: 0.9 m long, along the fall direction
          vec3 dir = normalize(vec3(uWind.x, -fall, uWind.y));
          p -= dir * aEnd * 0.9;
          vA = (aSeed < uAmt ? 1.0 : 0.0) * (0.35 + aEnd * 0.4);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uCol; varying float vA;
        void main() { if (vA < 0.01) discard; gl_FragColor = vec4(uCol, vA * 0.55); }`
    });
    this.lines = new THREE.LineSegments(g, this.mat);
    this.lines.frustumCulled = false;
    this.lines.layers.set(1);
    this.lines.visible = false;
    scene.add(this.lines);
  }
  update(dt, amount, camPos, windX, windZ, night) {
    const u = this.mat.uniforms;
    u.uTime.value += dt;
    u.uAmt.value = amount;
    u.uCam.value.copy(camPos);
    u.uWind.value.set(windX, windZ);
    u.uCol.value.set(night > 0.5 ? '#6a7484' : '#c8d0d8');
    this.lines.visible = amount > 0.01;
  }
}

// The storm plan for one run. mode: 'auto' (sometimes), 'clear' (never), 'storm' (always).
export function planStorm(mode, L) {
  const on = mode === 'storm' || (mode !== 'clear' && Math.random() < 0.3);
  if (!on) return null;
  // somewhere on the open river, after Munshiganj, with time to ride it out before Chandpur
  const s0 = L * (0.42 + Math.random() * 0.2);
  return { s0, rise: 700, hold: 900 + Math.random() * 500, fall: 800 };
}

// storm strength 0..1 at river distance s
export function stormAt(plan, s) {
  if (!plan) return 0;
  const { s0, rise, hold, fall } = plan;
  const sm = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  if (s < s0) return sm((s - (s0 - rise)) / rise);
  if (s < s0 + hold) return 1;
  return 1 - sm((s - s0 - hold) / fall);
}
