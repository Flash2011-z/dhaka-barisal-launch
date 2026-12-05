import * as THREE from 'three';
import { planHalfWidth, STEM_RAKE } from '../ships/launchBuilder.js';

// White water that clings to a moving launch: the bow wave piling up at the stem, foam streaming
// down both sides and spreading away from the hull, and the churned propeller water behind the stern.
// The foam texture scrolls back along the hull at the launch's speed, so it stays still on the water
// while the launch moves through it. Also: spray thrown up at the bow.

let foamTex;
function streakFoam() {
  if (foamTex) return foamTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  let a = 777;
  const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  x.globalCompositeOperation = 'lighter';
  // lacy foam: many small blobs, stretched along the flow (v), drawn wrapped so the texture tiles
  for (let i = 0; i < 900; i++) {
    const px = r() * 256, py = r() * 256, rw = 2 + r() * 6, rh = rw * (1.5 + r() * 2.5);
    const al = 0.05 + r() * 0.16;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
      const cx = px + ox, cy = py + oy;
      if (cx < -20 || cx > 276 || cy < -40 || cy > 296) continue;
      x.save(); x.translate(cx, cy); x.scale(1, rh / rw);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, rw);
      g.addColorStop(0, `rgba(255,255,255,${al})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, rw, 0, Math.PI * 2); x.fill();
      x.restore();
    }
  }
  foamTex = new THREE.CanvasTexture(c);
  foamTex.wrapS = foamTex.wrapT = THREE.RepeatWrapping;
  foamTex.colorSpace = THREE.SRGBColorSpace;
  return foamTex;
}

function foamMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTex: { value: streakFoam() }, uOff: { value: 0 }, uOpacity: { value: 0 }, uBright: { value: 1 }, uTime: { value: 0 }
    }]),
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      attribute float aAlpha;
      varying vec2 vUv; varying float vA;
      #include <fog_pars_vertex>
      void main() {
        vUv = uv; vA = aAlpha;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uTex; uniform float uOff; uniform float uOpacity; uniform float uBright; uniform float uTime;
      varying vec2 vUv; varying float vA;
      #include <fog_pars_fragment>
      void main() {
        // two layers of foam moving at slightly different rates, so it churns instead of sliding
        float f1 = texture2D(uTex, vec2(vUv.x, vUv.y + uOff)).a;
        float f2 = texture2D(uTex, vec2(vUv.x * 1.7 + 0.3, vUv.y * 1.3 + uOff * 1.15 + uTime * 0.05)).a;
        float f = clamp((f1 + f2) * 1.8, 0.0, 1.0);
        // a soft white sheet next to the hull, broken up into lace further out
        float a = clamp(0.3 * vA + f * 1.3, 0.0, 1.0) * vA * uOpacity;
        gl_FragColor = vec4(vec3(0.95, 0.97, 0.96) * uBright, a);
        #include <fog_fragment>
      }`
  });
}

// a strip of quads from a list of [innerX, outerX, z, alphaInner, alphaOuter, v]
function ribbon(rows) {
  const pos = [], uv = [], al = [], idx = [];
  rows.forEach(([xi, xo, z, ai, ao, v], i) => {
    pos.push(xi, 0, z, xo, 0, z);
    uv.push(0, v, 1, v);
    al.push(ai, ao);
    if (i > 0) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(al, 1));
  g.setIndex(idx);
  return g;
}

// len, beam: the launch. The hull's waterline: parallel sides, a full round bow (bow at -z).
export function buildHullFoam(len, beam) {
  const hl = len / 2, hw = beam / 2 * 0.95;
  // half-width of the waterline at z (bow -hl .. stem), from the launch's own hull plan (raked stem, flared sides)
  const halfW = (z) => planHalfWidth(-z + hl * STEM_RAKE * 0.56, hl, beam / 2) * 0.96;
  const g = new THREE.Group();
  const sideM = foamMaterial(), bowM = foamMaterial(), sternM = foamMaterial();
  const UV = 7;   // metres of water per texture repeat

  // the two sides: narrow and bright at the bow, spreading and thinning toward the stern and beyond
  for (const sd of [-1, 1]) {
    const rows = [];
    const z0 = -hl * 0.985, z1 = hl + 18;
    for (let i = 0; i <= 48; i++) {
      const z = z0 + (z1 - z0) * i / 48;
      const inner = Math.min(halfW(Math.min(z, hl)), hw) + 0.05;
      const tAlong = (z - z0) / (z1 - z0);
      const width = 1.2 + tAlong * 6.5;
      // the bow wave is the brightest; the foam breaks up toward the stern and behind it
      const ai = (z > hl ? Math.max(0, 1 - (z - hl) / 18) : 1) * (0.55 + 0.45 * Math.exp(-(((z - z0) / (len * 0.12)) ** 2)));
      rows.push([sd * inner, sd * (inner + width), z, ai, 0, (z - z0) / UV]);
    }
    const m = new THREE.Mesh(ribbon(rows), sideM);
    g.add(m);
  }
  // the bow cushion: a pile of white water pushed ahead of the stem
  {
    const rows = [];
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI / 2 + Math.PI * i / 24;
      // a fan around the stem, drawn as a ribbon from the hull outward
      const z = -hl * 0.9 - Math.cos(a) * hw * 0.3;
      rows.push([Math.sin(a) * hw * 0.6, Math.sin(a) * (hw * 0.6 + 2.2), z, 0.9, 0, i / 6]);
    }
    const geo = ribbon(rows);
    // turn the ribbon so its outer edge points away from the stem
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i += 2) {
      const a = -Math.PI / 2 + Math.PI * (i / 2) / 24;
      const r0 = hw * 0.55, r1 = hw * 0.55 + 2.6;
      p.setXYZ(i, Math.sin(a) * r0, 0, -hl * 0.86 - Math.cos(a) * r0 * 0.9);
      p.setXYZ(i + 1, Math.sin(a) * r1, 0, -hl * 0.86 - Math.cos(a) * r1 * 0.9);
    }
    g.add(new THREE.Mesh(geo, bowM));
  }
  // the propeller wash: a churning white band behind the stern, widening and fading,
  // brightest down the middle (each half is a ribbon from the centre line out to its edge)
  for (const sd of [-1, 1]) {
    const rows = [], core = [];
    const L = 45;
    for (let i = 0; i <= 30; i++) {
      const t = i / 30, z = hl - 1 + t * L;
      rows.push([0, sd * hw * (0.6 + t * 0.9), z, Math.pow(1 - t, 1.3), 0, t * L / UV]);
    }
    for (let i = 0; i <= 16; i++) {
      const t = i / 16, z = hl - 0.5 + t * 18;
      core.push([0, sd * hw * (0.35 + t * 0.4), z, 1 - t, 0.2 * (1 - t), t * 18 / (UV * 0.6)]);
    }
    g.add(new THREE.Mesh(ribbon(rows), sternM), new THREE.Mesh(ribbon(core), sternM));
  }
  g.position.y = 0.32;
  g.traverse((o) => { if (o.isMesh) { o.renderOrder = 2; o.layers.set(1); o.frustumCulled = false; } });
  g.layers.set(1);

  let off = 0, soff = 0, time = 0;
  g.userData.update = (dt, speed, power, night) => {
    time += dt;
    off += speed * dt / UV;
    soff += (speed + Math.sign(speed || 1) * 4 * power) * dt / UV;
    const sp = Math.abs(speed);
    const k = THREE.MathUtils.smoothstep(sp, 0.6, 9);
    const bright = 1 - night * 0.55;
    sideM.uniforms.uOff.value = -off; sideM.uniforms.uOpacity.value = k * 0.95; sideM.uniforms.uBright.value = bright;
    bowM.uniforms.uOff.value = -off * 0.5; bowM.uniforms.uOpacity.value = THREE.MathUtils.smoothstep(sp, 2, 10) * 0.95; bowM.uniforms.uBright.value = bright;
    sternM.uniforms.uOff.value = -soff; sternM.uniforms.uOpacity.value = Math.min(1, 0.25 * power + k * 0.75) * 0.9; sternM.uniforms.uBright.value = bright;
    for (const m of [sideM, bowM, sternM]) m.uniforms.uTime.value = time;
  };
  return g;
}

// Spray thrown up at the bow: small white droplets that fly out and fall back.
export class Spray {
  constructor(scene, max = 300) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.alpha = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 400 }, uBright: { value: 1 } }]),
      transparent: true, depthWrite: false, fog: true,
      vertexShader: /* glsl */`
        attribute float aAlpha; uniform float uScale; varying float vA;
        #include <fog_pars_vertex>
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = 0.5 * uScale / max(1.0, -mvPosition.z);
          vA = aAlpha;
          #include <fog_vertex>
        }`,
      fragmentShader: /* glsl */`
        uniform float uBright; varying float vA;
        #include <fog_pars_fragment>
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(vec3(0.96) * uBright, smoothstep(1.0, 0.3, r) * vA);
          #include <fog_fragment>
        }`
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.layers.set(1);
    scene.add(this.points);
    this.items = [];
  }
  setScale(h, fovDeg) { this.mat.uniforms.uScale.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(fovDeg) / 2)); }
  emit(x, y, z, vx, vy, vz) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push({ x, y, z, vx, vy, vz, life: 0 });
  }
  update(dt, night) {
    const it = this.items;
    for (let k = it.length - 1; k >= 0; k--) {
      const p = it[k];
      p.life += dt;
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0 || p.life > 2) it.splice(k, 1);
    }
    for (let i = 0; i < it.length; i++) {
      const p = it[i];
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.alpha[i] = 0.75 * (1 - p.life / 2);
    }
    this.geo.setDrawRange(0, it.length);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.mat.uniforms.uBright.value = 1 - night * 0.6;
  }
}
