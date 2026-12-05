import * as THREE from 'three';

// Night lighting for the launches, after night photos of the Dhaka–Barisal launches:
//   - rope lights of coloured LEDs along every deck edge, chasing, washing through colours or twinkling
//   - navigation lights: red to port, green to starboard, white on the masthead and at the stern
//   - a halo round each bright lamp, so lamps glow even on phones where the bloom is switched off
//   - the searchlight's beam, seen in the haze over the river
// All of it is unlit (no real lights), so it costs almost nothing on phones.

// ---------- LED rope lights ----------
// mode 0: colours chase along the strip; 1: the whole launch washes slowly through the palette;
// 2: steady colours with bulbs that twinkle; 3: each deck a single colour, pulsing gently
export function ledMaterial(pal, mode) {
  const cols = [];
  for (let i = 0; i < 6; i++) cols.push(new THREE.Color(pal[i % pal.length]));
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uPal: { value: cols }, uN: { value: pal.length }, uMode: { value: mode } },
    toneMapped: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec2 vUv; varying float vY;
      void main() {
        vUv = uv; vY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uOn; uniform vec3 uPal[6]; uniform float uN; uniform float uMode;
      varying vec2 vUv; varying float vY;
      vec3 pal(float k) {
        k = mod(k, uN);
        float i = floor(k), f = fract(k);
        vec3 a = uPal[0], b = uPal[0];
        for (int j = 0; j < 6; j++) {
          if (float(j) == i) a = uPal[j];
          if (float(j) == mod(i + 1.0, uN)) b = uPal[j];
        }
        return mix(a, b, smoothstep(0.75, 1.0, f));
      }
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        float x = vUv.x;                    // metres along the strip
        float deck = floor(vY / 2.8);       // which deck the strip runs along
        // bulbs every 16 cm, joined by a dimmer glow, as on a rope light
        float b = abs(fract(x / 0.16) - 0.5) * 2.0;
        float bulb = 0.3 + 0.7 * pow(1.0 - b, 2.0);
        vec3 c;
        if (uMode < 0.5) {
          c = pal(x / 1.2 - uTime * 2.2 + deck * 0.5);
        } else if (uMode < 1.5) {
          c = pal(uTime * 0.35 + deck * 0.6 + x * 0.015);
        } else if (uMode < 2.5) {
          float id = floor(x / 0.16);
          c = pal(floor(hash(id * 7.1 + deck) * uN));
          bulb *= 0.45 + 0.55 * step(0.25, fract(hash(id) + uTime * (0.4 + hash(id + 3.0))));
        } else {
          c = pal(deck);
          bulb *= 0.65 + 0.35 * sin(uTime * 1.8 - deck * 1.3 + x * 0.06);
        }
        gl_FragColor = vec4(c * bulb * uOn, 1.0);
      }`
  });
}

// ---------- halos ----------
let haloTex = null;
function halo() {
  if (haloTex) return haloTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  haloTex = new THREE.CanvasTexture(c);
  haloTex.colorSpace = THREE.SRGBColorSpace;
  return haloTex;
}
// a glowing lamp: a small bright bulb and a soft halo round it; size in metres
export function lamp(col, size) {
  const m = new THREE.SpriteMaterial({ map: halo(), color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 });
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  s.userData.keep = true;
  s.castShadow = false;
  return s;
}

// ---------- navigation lights ----------
// p: { whW, whL, whFore, topY, mastZ, mastTop, hl, deckY }
export function navLights(body, p) {
  const out = [];
  const bulbG = new THREE.SphereGeometry(0.14, 6, 4);
  const add = (col, x, y, z, size) => {
    const bm = new THREE.MeshBasicMaterial({ color: '#333333', toneMapped: false });
    const bulb = new THREE.Mesh(bulbG, bm);
    bulb.position.set(x, y, z);
    body.add(bulb);
    const h = lamp(col, size);
    h.position.set(x, y, z);
    body.add(h);
    out.push({ bulb: bm, halo: h.material, col: new THREE.Color(col) });
  };
  // sidelights on the wheelhouse wings: red to port (left, -x), green to starboard
  add('#ff2a1a', -(p.whW / 2 + 0.35), p.topY + 1.9, p.whFore + 1.2, 2.6);
  add('#22ff6a', p.whW / 2 + 0.35, p.topY + 1.9, p.whFore + 1.2, 2.6);
  // masthead light, all round white, and the stern light
  add('#fff6e0', 0, p.mastTop + 0.25, p.mastZ, 3.2);
  add('#fff6e0', 0, p.deckY + 1.2, p.hl - 0.4, 2.2);
  return {
    set(n) {
      for (const l of out) {
        l.bulb.color.copy(l.col).multiplyScalar(0.2 + n * 2.6);
        l.halo.opacity = n * 0.95;
      }
    }
  };
}

// ---------- the searchlight's beam ----------
// a long, faint cone, brightest near the lamp, fading out along its length; seen best side-on and in mist
export function searchBeam(len) {
  const g = new THREE.CylinderGeometry(0.4, len * 0.055, len, 20, 1, true);
  g.translate(0, -len / 2, 0);
  g.rotateX(-Math.PI / 2);          // points along -z (ahead), from the lamp
  const m = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 0 }, uLen: { value: len } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    vertexShader: /* glsl */`
      varying float vK; varying vec3 vN; varying vec3 vV;
      uniform float uLen;
      void main() {
        vK = clamp(-position.z / uLen, 0.0, 1.0);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uI;
      varying float vK; varying vec3 vN; varying vec3 vV;
      void main() {
        // soft edges: the beam is thickest (brightest) where you look through its middle
        float core = pow(abs(dot(normalize(vN), normalize(vV))), 1.6);
        float a = core * pow(1.0 - vK, 1.8) * (0.25 + 0.75 * smoothstep(0.0, 0.04, vK));
        gl_FragColor = vec4(vec3(1.0, 0.95, 0.82) * a * uI, 1.0);
      }`
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.userData.keep = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  return mesh;
}
