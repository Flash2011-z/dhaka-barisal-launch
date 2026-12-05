import * as THREE from 'three';

// Diesel smoke from the launches' exhaust stacks: soft grey puffs that rise, spread, drift
// downwind and fade. One draw call (points with a soft round sprite), fog-aware.
export class Smoke {
  constructor(scene, max = 360) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uColor: { value: new THREE.Color('#6d6c68') },
      uScale: { value: 400 }
    }]);
    this.mat = new THREE.ShaderMaterial({
      uniforms, fog: true, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute float aSize; attribute float aAlpha;
        uniform float uScale;
        varying float vA;
        #include <fog_pars_vertex>
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = min(aSize * uScale / max(1.0, -mvPosition.z), 600.0);
          // a puff drifting right past the camera would cover the whole screen in grey: fade it out close up
          vA = aAlpha * smoothstep(6.0, 30.0, -mvPosition.z);
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor;
        varying float vA;
        #include <fog_pars_fragment>
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d) * 2.0;
          // a soft, slightly lumpy puff
          float a = smoothstep(1.0, 0.2, r) * (0.8 + 0.2 * sin(d.x * 17.0 + d.y * 11.0));
          gl_FragColor = vec4(uColor, a * vA);
          #include <fog_fragment>
        }`
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.layers.set(1);   // not reflected in the water
    scene.add(this.points);
    this.items = [];
  }
  setScale(h, fovDeg) { this.mat.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2)); }
  // (bvx, bvz): the vessel's own velocity, which the fresh exhaust carries for a moment
  emit(x, y, z, strength, bvx = 0, bvz = 0) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push({ x, y, z, vy: 1.6 + Math.random() * 0.6, vx: (Math.random() - 0.5) * 0.4 + bvx * 0.8, vz: (Math.random() - 0.5) * 0.4 + bvz * 0.8, life: 0, max: 5 + Math.random() * 3, s0: 1.3 + strength * 1.0, a: 0.26 + strength * 0.34 });
  }
  // wind: drift in (x, z) m/s; night 0..1 darkens and thins the smoke
  update(dt, windX, windZ, night) {
    const it = this.items;
    for (let k = it.length - 1; k >= 0; k--) {
      const p = it[k];
      p.life += dt;
      if (p.life > p.max) { it.splice(k, 1); continue; }
      p.x += (p.vx + windX) * dt; p.z += (p.vz + windZ) * dt; p.y += p.vy * dt;
      p.vy *= Math.max(0, 1 - dt * 0.35);
      const drag = Math.max(0, 1 - dt * 0.7);
      p.vx *= drag; p.vz *= drag;
    }
    for (let i = 0; i < it.length; i++) {
      const p = it[i], u = p.life / p.max;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.size[i] = p.s0 * (1 + u * 5);
      this.alpha[i] = p.a * Math.min(1, p.life * 4) * (1 - u) * (1 - u) * (1 - night * 0.6);
    }
    this.geo.setDrawRange(0, it.length);
    for (const k of ['position', 'aSize', 'aAlpha']) this.geo.attributes[k].needsUpdate = true;
    this.mat.uniforms.uColor.value.set(night > 0.5 ? '#2c2e34' : '#6e6d68');
  }
}

// Standing smoke plumes from brick-kiln chimneys along the banks: soft puffs that rise, lean downwind
// and fade, animated entirely on the GPU (each puff loops along its plume), so hundreds cost almost nothing.
export class Plumes {
  constructor(scene, emitters, perPlume = 14) {
    const n = emitters.length * perPlume;
    const pos = new Float32Array(n * 3), ph = new Float32Array(n), sz = new Float32Array(n);
    let i = 0;
    for (const e of emitters) {
      for (let k = 0; k < perPlume; k++, i++) {
        pos[i * 3] = e.x; pos[i * 3 + 1] = e.y; pos[i * 3 + 2] = e.z;
        ph[i] = (k + Math.random() * 0.5) / perPlume;
        sz[i] = (e.size || 1) * (0.8 + Math.random() * 0.4);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uScale: { value: 400 }, uWind: { value: new THREE.Vector2(1.0, 0.45) }, uColor: { value: new THREE.Color('#6a6862') }, uNight: { value: 0 }
      }]),
      transparent: true, depthWrite: false, fog: true,
      vertexShader: /* glsl */`
        attribute float aPhase; attribute float aSize;
        uniform float uTime; uniform float uScale; uniform vec2 uWind;
        varying float vA;
        #include <fog_pars_vertex>
        void main() {
          float t = fract(uTime * 0.035 + aPhase);
          vec3 p = position + vec3(uWind.x * t * 70.0, t * 34.0 + t * t * 10.0, uWind.y * t * 70.0);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = aSize * (3.0 + t * 16.0) * uScale / max(1.0, -mvPosition.z);
          vA = smoothstep(0.0, 0.08, t) * (1.0 - t);
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uColor; uniform float uNight;
        varying float vA;
        #include <fog_pars_fragment>
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float a = smoothstep(0.5, 0.1, length(d)) * vA * 0.42 * (1.0 - uNight * 0.6);
          gl_FragColor = vec4(uColor * (1.0 - uNight * 0.7), a);
          #include <fog_fragment>
        }`
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.layers.set(1);
    scene.add(this.points);
  }
  setScale(h, fovDeg) { this.mat.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2)); }
  update(dt, night) { this.mat.uniforms.uTime.value += dt; this.mat.uniforms.uNight.value = night; }
}
