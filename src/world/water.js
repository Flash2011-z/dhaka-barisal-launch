import * as THREE from 'three';

// The small wind ripples, as a tiling texture made once at start-up (no image file).
// R, G: the slope of the ripple surface (0.5 = flat). Sampled through mipmaps, so far away the ripples
// average out to calm water instead of shimmering stripes, which is how a wide river looks from a deck.
// B: a slow, blotchy field for the patches of ruffled and glassy water that wind gusts leave.
// A: a second, finer blotchy field that bends the lines of scum and foam the current draws on the water.
function rippleTexture() {
  const N = 256, data = new Uint8Array(N * N * 4);
  let a = 9731;
  const rand = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  // whole-number wave vectors so the pattern tiles; most of them travel roughly downwind (+x)
  const waves = [];
  // (short waves only: with whole-number wave vectors, long ones would all line up with the axes and the
  // water would look woven)
  // many waves of similar strength, spread over all directions, so no few of them stand out as a grid
  for (let i = 0; i < 220; i++) {
    const k = 5 + Math.pow(rand(), 1.1) * 32;
    const th = (rand() - 0.5) * 3.0 + (rand() < 0.25 ? Math.PI / 2 : 0);
    const kx = Math.round(Math.cos(th) * k), ky = Math.round(Math.sin(th) * k);
    if (!kx && !ky) continue;
    const kk = Math.hypot(kx, ky);
    waves.push([kx, ky, Math.pow(kk, -1.1) * (0.8 + rand() * 0.4), rand() * 6.283]);
  }
  const blot = (n, kmax, seed) => {
    const out = [];
    a = seed;
    for (let i = 0; i < n; i++) {
      const kx = Math.round((rand() - 0.5) * 2 * kmax), ky = Math.round((rand() - 0.5) * 2 * kmax);
      if (!kx && !ky) { i--; continue; }
      out.push([kx, ky, 1 / Math.hypot(kx, ky), rand() * 6.283]);
    }
    return out;
  };
  const B = blot(14, 4, 4421), A = blot(18, 6, 7717);
  const gx = new Float32Array(N * N), gy = new Float32Array(N * N), fb = new Float32Array(N * N), fa = new Float32Array(N * N);
  let gm = 0;
  const range = (f) => { let lo = 1e9, hi = -1e9; for (const v of f) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi - lo || 1]; };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x / N) * 6.283185, v = (y / N) * 6.283185, i = y * N + x;
      let dx = 0, dy = 0, b = 0, al = 0;
      for (const [kx, ky, amp, ph] of waves) {
        const c = Math.cos(kx * u + ky * v + ph) * amp;
        dx += c * kx; dy += c * ky;
      }
      for (const [kx, ky, amp, ph] of B) b += Math.sin(kx * u + ky * v + ph) * amp;
      for (const [kx, ky, amp, ph] of A) al += Math.sin(kx * u + ky * v + ph) * amp;
      gx[i] = dx; gy[i] = dy; fb[i] = b; fa[i] = al;
      gm = Math.max(gm, Math.abs(dx), Math.abs(dy));
    }
  }
  const [b0, bs] = range(fb), [a0, as] = range(fa);
  for (let i = 0; i < N * N; i++) {
    data[i * 4] = Math.round(127.5 + (gx[i] / gm) * 127);
    data[i * 4 + 1] = Math.round(127.5 + (gy[i] / gm) * 127);
    data[i * 4 + 2] = Math.round(((fb[i] - b0) / bs) * 255);
    data[i * 4 + 3] = Math.round(((fa[i] - a0) / as) * 255);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

// River water: moving waves, murky river colour, reflections (high quality), shadows and sun glitter.
// The plane follows the camera; waves use world coordinates so they do not slide.
export function buildWater(quality, anisotropy = 1) {
  const high = quality !== 'low';
  const seg = high ? 160 : 80;
  // The surface reaches out to the horizon: the grid is fine near the camera and stretches out in its
  // outer part to 9 km, so the river never ends in a straight edge with bright sky showing beyond it
  // (the far water fades into the haze instead)
  const geo = new THREE.PlaneGeometry(2, 2, seg, seg);
  {
    const pa = geo.attributes.position;
    const f = (u) => { const a = Math.abs(u); return Math.sign(u) * (a * 1800 + 7200 * Math.pow(Math.max(0, (a - 0.55) / 0.45), 3)); };
    for (let i = 0; i < pa.count; i++) pa.setXY(i, f(pa.getX(i)), f(pa.getY(i)));
    geo.computeBoundingSphere();
  }
  geo.rotateX(-Math.PI / 2);
  const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, THREE.UniformsLib.lights, {
    uTime: { value: 0 },
    uWave: { value: 0.3 },
    uRip: { value: null },
    // the river's flow at the camera: direction (x, z), and how far the surface has drifted (m) for the scum lines
    uFlow: { value: new THREE.Vector2(0, -1) },
    uDrift: { value: 0 },
    uZenith: { value: new THREE.Color('#7f9fbf') },
    // the player's launch and the rival, for their wakes: (x, z, heading, speed m/s), (half beam, length, 0, 0)
    uShip: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uShipB: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunCol: { value: new THREE.Color('#fff2d0') },
    uSkyCol: { value: new THREE.Color('#9fb7c4') },
    uDeep: { value: new THREE.Color('#2f3d36') },
    uShallow: { value: new THREE.Color('#5d6650') },
    uNight: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(0.5, 0.5, -0.8).normalize() },
    uRefl: { value: null },
    uReflMat: { value: new THREE.Matrix4() },
    uReflOn: { value: 0 },
    uSpotPos: { value: new THREE.Vector3() },
    uSpotDir: { value: new THREE.Vector3(0, -1, 0) },
    uSpotI: { value: 0 },
    // the middle of the sun's shadow area (it follows your launch), and how far out it reaches (m)
    uShadowC: { value: new THREE.Vector2() },
    uShadowR: { value: 110 },
    // the lit launches nearest the camera, for the reflections of their lights (see launchLights below)
    uLA: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uLB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uLD: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
    uLC: { value: [...Array(12)].map(() => new THREE.Color()) }
  }]);
  const rip = rippleTexture();
  rip.anisotropy = anisotropy;
  uniforms.uRip.value = rip;
  const mat = new THREE.ShaderMaterial({
    uniforms,
    // Low: lighter ripples and no wake waves; Medium (phones): only the player's own wake as waves
    defines: high ? { SHIPS: quality === 'high' ? 2 : 1 } : { LOW: 1, SHIPS: 0 },
    fog: true,
    lights: true,
    vertexShader: /* glsl */`
      uniform float uTime; uniform float uWave; uniform mat4 uReflMat;
      varying vec3 vW;
      varying vec4 vRefl;
      varying vec4 worldPosition;
      #include <common>
      #include <fog_pars_vertex>
      #include <shadowmap_pars_vertex>
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vRefl = uReflMat * wp;
        float h = sin(wp.x * 0.045 + uTime * 1.1) * 0.5 + sin(wp.z * 0.06 - uTime * 0.9) * 0.6
                + sin((wp.x + wp.z) * 0.09 + uTime * 1.7) * 0.3;
        wp.y += h * 0.15 * uWave;
        vW = wp.xyz;
        worldPosition = wp;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <fog_vertex>
        #include <shadowmap_vertex>
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uWave; uniform float uNight; uniform float uReflOn;
      uniform vec3 uSunDir; uniform vec3 uMoonDir; uniform vec3 uSunCol; uniform vec3 uSkyCol; uniform vec3 uDeep; uniform vec3 uShallow;
      uniform vec3 uSpotPos; uniform vec3 uSpotDir; uniform float uSpotI;
      uniform vec2 uShadowC; uniform float uShadowR;
      uniform sampler2D uRefl; uniform sampler2D uRip;
      uniform vec2 uFlow; uniform float uDrift; uniform vec3 uZenith;
      uniform vec4 uShip[2]; uniform vec4 uShipB[2];
      // The wake of a moving hull, as real waves on the surface (a Kelvin wake): the V of short, steep
      // waves in echelon along both arms at 19.5 degrees, the long curved transverse waves inside it, and
      // the flattened, glassy band the propeller wash leaves straight behind. Returns the surface height
      // (m) and, in .y, how much of the wind chop the wash has smoothed away.
      vec2 wakeAt(vec2 p, vec4 S, vec4 B) {
        float sp = S.w;
        if (sp < 1.0) return vec2(0.0);
        vec2 fw = vec2(sin(S.z), -cos(S.z)), rt = vec2(cos(S.z), sin(S.z));
        vec2 d = p - S.xy;
        float x = -dot(d, fw) - B.y * 0.45;        // metres astern of the stern
        float y = abs(dot(d, rt));
        // the bow is 0.55 lengths ahead of this point: nothing before it, and the waves rise smoothly at the
        // stem (a hard edge here drew a straight line across the water ahead of the launch)
        float bow = -0.55 * B.y;
        if (x < bow - 12.0 || x > 520.0) return vec2(0.0);
        float ahead = smoothstep(bow - 10.0, bow + 2.0, x);
        float xa = max(x, 0.0) + 4.0;
        if (y > xa * 0.42 + B.x + 28.0) return vec2(0.0);   // outside the V: nothing to do
        float k = 9.81 / (sp * sp);                // wavenumber of waves that keep pace with the hull
        float arm = xa * 0.354 + B.x;              // the wake arm (tan 19.47 deg), starting at the hull's sides
        float fade = 1.0 / (1.0 + xa / 70.0) * min(1.0, sp / 6.0) * smoothstep(520.0, 300.0, x);
        // divergent waves: short crests lying at an angle to the track, bunched along the arm
        float e = (y - arm) / (0.08 * xa + 3.0);
        float div = sin(k * 3.6 * (xa * 0.58 + y * 0.81)) * exp(-e * e) * 0.6;
        // transverse waves: long crests across the track, between the arms
        float inside = smoothstep(arm + 4.0, arm - 0.3 * xa, y);
        // (their crests are broken up by the chop, so they do not read as neat painted rings)
        float tr = sin(k * xa + 1.3 + sin(y * 0.21) * 0.8) * inside * 0.1 * (0.6 + 0.4 * sin(y * 0.09 + xa * 0.013));
        // the bow wave along the hull itself
        float hull = smoothstep(2.0, -B.y, x) * exp(-pow((y - B.x - 1.5) / 2.5, 2.0)) * 0.4;
        float h = (div + tr) * fade * min(1.6, sp * 0.18) + hull * min(1.0, sp / 8.0);
        // the propeller wash: churned, then a long smooth strip that slowly closes up
        float strip = smoothstep(B.x * (1.0 + xa / 120.0) + 2.0, 0.0, y) * smoothstep(-2.0, 6.0, x) * smoothstep(420.0, 40.0, x) * min(1.0, sp / 4.0);
        return vec2(h, strip) * ahead;
      }
      uniform vec4 uLA[4]; uniform vec4 uLB[4]; uniform vec4 uLD[4]; uniform vec3 uLC[12];
      varying vec3 vW;
      varying vec4 vRefl;
      #include <common>
      #include <packing>
      #include <bsdfs>
      #include <fog_pars_fragment>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      vec2 wv(vec2 p, vec2 d, float f, float s, float a) { return a * f * cos(dot(d, p) * f + uTime * s) * d; }
      // The lights of the launches mirrored in the river: the reflected ray is traced to a box round each
      // launch's lit decks, and the box is painted with its LED bands and lit openings. The ripples break the
      // image into the long, wavering streaks of colour you see under a launch at night.
      vec3 launchLights(vec3 o, vec3 rd, float sig) {
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec4 A = uLA[i], B = uLB[i], D = uLD[i];
          if (B.w < 0.001) continue;
          // into the launch's own frame: x across, z along (bow is -z)
          vec2 d0 = o.xz - A.xy;
          vec3 lo = vec3(dot(d0, A.zw), o.y, dot(d0, vec2(-A.w, A.z)));
          vec3 ld = vec3(dot(rd.xz, A.zw), rd.y, dot(rd.xz, vec2(-A.w, A.z)));
          // where the ray meets the side (or the end) of the launch, seen from above; any height
          vec2 bmin = vec2(-B.z, B.x), bmax = vec2(B.z, B.y);
          vec2 inv = 1.0 / (ld.xz + vec2(1e-5));
          vec2 t0 = (bmin - lo.xz) * inv, t1 = (bmax - lo.xz) * inv;
          vec2 tn2 = min(t0, t1), tf2 = max(t0, t1);
          float tn = max(tn2.x, tn2.y), tf = min(tf2.x, tf2.y);
          if (tf < tn || tn < 0.0) continue;              // missed, or under the launch itself
          vec3 h = lo + ld * tn;
          bool side = tn2.x > tn2.y;
          float u = side ? h.z : h.x;                      // along the face that was hit
          // fade out toward the ends of the face (the decks round off at the bow)
          float ends = side ? smoothstep(B.x, B.x + 6.0, h.z) * smoothstep(B.y, B.y - 2.0, h.z)
                           : smoothstep(B.z, B.z * 0.4, abs(h.x)) * (h.z < 0.0 ? 1.0 : 0.5);
          vec3 cA = uLC[i * 3], cB = uLC[i * 3 + 1], cW = uLC[i * 3 + 2];
          // ripples smear each light into a tall column: blur the decks' lights up and down by sig metres
          vec3 c = vec3(0.0);
          float win = 0.15 + 0.85 * smoothstep(0.3, 0.45, fract(u / 1.7)) * smoothstep(0.85, 0.7, fract(u / 1.7));
          for (int k = 0; k < 5; k++) {
            float fk = float(k);
            if (fk >= D.x) break;
            float y0 = 2.35 + fk * 2.8;
            vec3 lc = mix(cA, cB, step(0.5, fract(u / 2.4 - uTime * 0.45 + fk * 0.37)));
            float dl = (h.y - (y0 + 2.7)) / sig, dw = (h.y - (y0 + 1.4)) / (sig + 0.6);
            c += lc * exp(-dl * dl) * 0.9;
            c += mix(vec3(0.85, 0.92, 1.0), cW, 0.5) * win * exp(-dw * dw) * 0.14;
          }
          // the wheelhouse and the lamps on the roof
          float dt2 = (h.y - (D.y - 1.5)) / sig;
          c += cW * 0.25 * exp(-dt2 * dt2);
          acc += c * ends * B.w * exp(-tn / 450.0);
        }
        return acc;
      }
      void main() {
        vec2 p = vW.xz;
        float dist = length(cameraPosition - vW);
        // the long swell, drawn as sines (it also lifts the surface in the vertex shader); the shortest of
        // them fades out with distance, where it would only make regular stripes
        vec2 g = vec2(0.0);
        // (from two large, slowly drifting layers of the ripple texture rather than a few sine waves: sines
        // add up to regular parallel bands that run right across the river, which real water never shows)
        {
          vec2 sw1 = texture2D(uRip, p / 173.0 + uTime * vec2(0.0041, 0.0063)).rg - 0.5;
          vec2 sw2 = texture2D(uRip, vec2(p.x * 0.6 - p.y * 0.8, p.x * 0.8 + p.y * 0.6) / 97.0 + uTime * vec2(-0.0067, 0.0031)).rg - 0.5;
          g += (sw1 * 0.11 + sw2 * 0.08) * uWave;
        }
        // the wakes of the two launches, as slopes on the surface (sampled a step either way)
        float calm = 0.0;
        #ifndef LOW
        for (int i = 0; i < SHIPS; i++) {
          if (uShip[i].w < 1.0 || distance(p, uShip[i].xy) > 650.0) continue;
          vec2 w0 = wakeAt(p, uShip[i], uShipB[i]);
          float hx = wakeAt(p + vec2(0.6, 0.0), uShip[i], uShipB[i]).x, hz = wakeAt(p + vec2(0.0, 0.6), uShip[i], uShipB[i]).x;
          g += vec2(hx - w0.x, hz - w0.x) / 0.6 * 1.8;
          calm = max(calm, w0.y);
        }
        #endif
        // wind gusts leave patches of ruffled water between smoother, glassier stretches (cat's paws)
        float gust = texture2D(uRip, p / 1300.0 + uTime * vec2(0.0011, 0.0006)).b;
        float gust2 = texture2D(uRip, p / 340.0 - uTime * vec2(0.0023, 0.0017)).b;
        float rough = mix(0.3, 1.4, smoothstep(0.2, 0.85, gust * 0.7 + gust2 * 0.45)) * (0.6 + 0.65 * uWave) * (1.0 - 0.7 * calm);
        // the wind chop: three layers of the ripple texture at different sizes, crossing and drifting at
        // different speeds, so no pattern ever repeats. Each layer fades out once its ripples are smaller
        // than a pixel, leaving the far water calm and mirror-like, as it looks from a deck.
        vec2 q = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
        vec2 r0 = texture2D(uRip, p / 5.3 + uTime * vec2(0.071, -0.043)).rg - 0.5;
        vec2 r1 = texture2D(uRip, q / 14.0 + uTime * vec2(0.031, 0.022)).rg - 0.5;
        float near = smoothstep(90.0, 15.0, dist);
        #ifdef LOW
        g += (r0 * 0.22 * near + r1 * 0.26) * rough;
        #else
        vec2 r2 = texture2D(uRip, vec2(p.x * 0.47 + p.y * 0.88, -p.x * 0.88 + p.y * 0.47) / 41.0 + uTime * vec2(-0.012, 0.017)).rg - 0.5;
        g += (r0 * 0.28 * near + r1 * 0.26 + r2 * 0.17) * rough;
        #endif
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 v = normalize(cameraPosition - vW);
        float ndv = max(dot(n, v), 0.0);
        // Fresnel from a gentler normal: at a low angle real wavelets hide each other's steep backs, so the
        // full ripple slope would make the water far too mirror-like
        float ndvF = max(dot(normalize(vec3(-g.x * 0.45, 1.0, -g.y * 0.45)), v), 0.0);
        float fres = 0.02 + 0.98 * pow(1.0 - ndvF, 5.0);
        // fade the shadows out before the edge of the shadow area: past it the water is never shaded, and
        // the change drew a straight line across the river that followed the launch
        float sEdge = length(vW.xz - uShadowC) / uShadowR;
        float shadow = mix(getShadowMask(), 1.0, smoothstep(0.6, 0.92, sEdge));
        // body colour: silty, lighter on the wave faces turned to the light (sunlight scattered by the silt)
        float sunUp = smoothstep(-0.05, 0.25, uSunDir.y);
        vec3 base = mix(uDeep, uShallow, clamp(0.45 + g.x * 1.6 + g.y * 1.0, 0.0, 1.0));
        // light scattered back out of the silty water: brighter where you look down into it, and on the
        // backs of the wavelets that face the sun
        base *= 0.85 + 0.3 * ndv;
        base *= 1.0 + 0.4 * sunUp * clamp(dot(n, uSunDir) * 2.0 - 1.1, 0.0, 1.0);
        // moon shadows are faint; at night the water turns a dark blue-grey, not brown
        base *= mix(mix(0.7, 1.0, shadow), 1.0, uNight * 0.8);
        base = mix(base, base * vec3(0.2, 0.24, 0.32), uNight);
        // what each wavelet mirrors: the sky from the bright hazy horizon up to the deeper colour overhead,
        // brightest toward the sun. Facets tilted at different angles catch different parts of it, which
        // is what gives real water its broken, glinting texture.
        vec3 rv = reflect(-v, n);
        float el = clamp(rv.y, 0.0, 1.0);
        vec3 skyG = mix(uSkyCol * 1.08, uZenith, pow(el, 0.55));
        float toSun = max(dot(normalize(rv.xz + 1e-4), normalize(uSunDir.xz + 1e-4)), 0.0);
        skyG += uSunCol * 0.18 * pow(toSun, 6.0) * (1.0 - el) * sunUp;
        vec3 sky = skyG;
        if (uReflOn > 0.5) {
          vec4 rc = vRefl;
          rc.xy += g * rc.w * 0.03;
          // fade to the sky gradient near the edges of the reflection image, so no hard border shows
          vec2 ruv = rc.xy / rc.w;
          float edge = smoothstep(0.0, 0.08, ruv.x) * smoothstep(1.0, 0.92, ruv.x) * smoothstep(0.0, 0.08, ruv.y) * smoothstep(1.0, 0.92, ruv.y);
          // the mirrored sun is far brighter than a half-float can hold: cap it, or it turns into a NaN that
          // the glow pass smears over the whole picture
          // (and the mirror's sky is the raw, very bright sky dome: keep it to the brightness of the sky
          // the water is lit by, so banks and boats are mirrored but the sky does not turn the river white)
          // Far off, the ripples smear a reflection into soft vertical streaks: the far bank shows as a
          // darker band along the shore, not as the separate blocky shapes of single trees
          float sm = smoothstep(150.0, 1400.0, dist) * 0.02 * rc.w;
          vec3 mir = (texture2DProj(uRefl, rc + vec4(0.0, -1.5 * sm, 0.0, 0.0)).rgb + texture2DProj(uRefl, rc + vec4(0.3 * sm, -0.5 * sm, 0.0, 0.0)).rgb
                    + texture2DProj(uRefl, rc + vec4(-0.3 * sm, 0.5 * sm, 0.0, 0.0)).rgb + texture2DProj(uRefl, rc + vec4(0.0, 1.5 * sm, 0.0, 0.0)).rgb) * 0.25;
          mir = min(mir, skyG * 1.3);
          // and with distance it blends into the haze along with everything else
          mir = mix(mir, skyG, smoothstep(600.0, 2400.0, dist) * 0.6);
          // the mirror image is smooth: keep the ripples' play of light from the gradient on top of it
          float var = clamp(dot(skyG, vec3(0.333)) / max(dot(uSkyCol, vec3(0.333)), 0.05), 0.7, 1.25);
          sky = mix(skyG, mir * var, edge);
        }
        // muddy river water: reflections are a little dimmer and take on the water's colour
        float lum = dot(sky, vec3(0.3, 0.59, 0.11));
        sky = mix(sky, vec3(lum), 0.25);
        sky = mix(sky, base * 1.6, 0.15 * (1.0 - uNight));
        // close by you look down into the brown water; toward the far bank it turns into a sheet of pale sky
        float refl = clamp(0.04 + fres * 0.9, 0.0, 0.8) * (1.0 - 0.3 * uNight);
        vec3 col = mix(base, sky, refl);
        // on a rough day the Meghna's chop breaks into small whitecaps on the steepest wavelets
        {
          float steep = length(r1 * 0.24 + r0 * 0.2 * near) * rough;
          float cap = smoothstep(0.07, 0.11, steep) * smoothstep(0.55, 1.4, uWave) * smoothstep(0.55, 0.85, gust2);
          col = mix(col, vec3(0.86, 0.84, 0.78) * (0.6 + 0.4 * shadow) * mix(1.0, 0.2, uNight), cap * 0.55 * smoothstep(500.0, 80.0, dist));
        }
        vec3 r = reflect(-uSunDir, n);
        float sp = pow(max(dot(r, v), 0.0), 260.0) * 4.0 + pow(max(dot(r, v), 0.0), 24.0) * 0.15;
        col += uSunCol * sp * smoothstep(-0.05, 0.1, uSunDir.y) * shadow;
        // a path of moonlight on the water at night
        vec3 rm = reflect(-uMoonDir, n);
        float mp = pow(max(dot(rm, v), 0.0), 380.0) * 0.9 + pow(max(dot(rm, v), 0.0), 40.0) * 0.025;
        col += vec3(0.75, 0.82, 1.0) * mp * uNight;
        // the launch's searchlight: a pool of warm light sweeping the water, with glitter on the ripples
        if (uSpotI > 0.001) {
          vec3 d = vW - uSpotPos;
          float dist = length(d);
          float cone = smoothstep(0.972, 0.99, dot(d / dist, uSpotDir));
          vec3 hv = normalize(normalize(uSpotPos - vW) + v);
          float gl = pow(max(dot(n, hv), 0.0), 120.0);
          col += vec3(1.0, 0.94, 0.78) * cone * uSpotI * clamp(220.0 / dist, 0.0, 1.6) * (0.55 + gl * 2.5);
        }
        if (uNight > 0.05) {
          // reflect the lights as in still water, wobbled a little by the long swell...
          vec2 gs = wv(p, normalize(vec2(0.3, 1.0)), 0.06, 1.0, 0.45 * uWave) + wv(p, normalize(vec2(-0.8, 0.6)), 0.09, 1.4, 0.3 * uWave);
          vec3 rd = reflect(-v, normalize(vec3(-gs.x * 0.5, 1.0, -gs.y * 0.5)));
          if (rd.y > 0.0) {
            vec3 ll = launchLights(vec3(vW.x, 0.0, vW.z), rd, 0.6 + 0.9 * uWave);
            // ...and broken by the ripples into short bright dashes across the line of sight
            vec2 vd = normalize(v.xz + vec2(1e-4)), vp = vec2(-vd.y, vd.x);
            float ph = dot(p, vd) * 2.1 + sin(dot(p, vp) * 0.45 + uTime * 0.7) * 2.2 + sin(dot(p, vp) * 1.7 - uTime) * 0.6 - uTime * 1.6;
            float dash = smoothstep(0.35, 0.95, sin(ph)) * (0.7 + 0.6 * smoothstep(-0.3, 0.8, sin(ph * 0.37 + dot(p, vp) * 0.9))) * 1.6 + 0.04;
            col += ll * dash * (0.06 + fres * 0.7) * uNight * (1.0 - 0.35 * uReflOn);
          }
        }
        col = clamp(col, 0.0, 3.0);
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = high;
  mesh.userData.uniforms = uniforms;
  mesh.frustumCulled = false;
  return mesh;
}

// Renders the scene upside down into a texture for the water to reflect (high quality only).
export class WaterMirror {
  constructor(scale = 0.5) {
    this.scale = scale;
    this.rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
    this.rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
    this.cam = new THREE.PerspectiveCamera();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.4);
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.dir = new THREE.Vector3();
    this.tgt = new THREE.Vector3();
  }
  setSize(w, h) { this.rt.setSize(Math.max(2, Math.floor(w * this.scale)), Math.max(2, Math.floor(h * this.scale))); }
  render(renderer, scene, camera, water) {
    const cam = this.cam;
    cam.copy(camera);
    cam.layers.set(0);
    cam.far = Math.min(camera.far, 2600);
    cam.position.y = -camera.position.y;
    camera.getWorldDirection(this.dir);
    this.tgt.copy(camera.position).add(this.dir);
    this.tgt.y = -this.tgt.y;
    cam.up.set(camera.up.x, -camera.up.y, camera.up.z);
    cam.lookAt(this.tgt);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const u = water.userData.uniforms;
    u.uReflMat.value.copy(this.bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    u.uRefl.value = this.rt.texture;
    u.uReflOn.value = 1;
    water.visible = false;
    const prevRT = renderer.getRenderTarget(), prevClip = renderer.clippingPlanes, prevShadow = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.clippingPlanes = [this.plane];
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(prevRT);
    renderer.clippingPlanes = prevClip;
    renderer.shadowMap.autoUpdate = prevShadow;
    water.visible = true;
  }
}

// Foam on the water behind moving vessels: a churned wash behind the stern, a bow wave, and wake arms
// that drift outward to make the V of a real wake. Soft foam textured quads, drawn additively.
function foamTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.globalCompositeOperation = 'lighter';
  let a = 12345;
  const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 220; i++) {
    const px = 64 + (r() - 0.5) * 100, py = 64 + (r() - 0.5) * 112;
    const e = Math.hypot((px - 64) / 50, (py - 64) / 56);
    if (e > 1) continue;
    const rad = 2 + r() * 7 * (1 - e * 0.6);
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    const al = (0.12 + r() * 0.25) * (1 - e * e);
    g.addColorStop(0, `rgba(255,255,255,${al})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Wake {
  constructor(scene, max = 900) {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: foamTexture(), color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
    this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.max = max;
    this.items = [];
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.c = new THREE.Color();
    this.v = new THREE.Vector3();
    this.sc = new THREE.Vector3();
    this.yAxis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < max; i++) this.mesh.setColorAt(i, this.c.setRGB(0, 0, 0));
    scene.add(this.mesh);
  }
  // o: { vx, vz (drift, m/s), life (s), grow (width added per second, as a fraction), spin }
  emit(x, z, rot, w, l, strength, o = {}) {
    if (this.items.length >= this.max) this.items.shift();
    this.items.push({ x, z, rot, w, l, a: strength, life: 0, vx: o.vx || 0, vz: o.vz || 0, max: o.life || 9, grow: o.grow ?? 0.5, spin: o.spin || 0 });
  }
  update(dt, brightness) {
    let i = 0;
    for (let k = this.items.length - 1; k >= 0; k--) {
      const it = this.items[k];
      it.life += dt;
      if (it.life > it.max) { this.items.splice(k, 1); continue; }
      // drift slows as the wave spends itself
      const damp = Math.max(0, 1 - dt * 0.25);
      it.x += it.vx * dt; it.z += it.vz * dt;
      it.vx *= damp; it.vz *= damp;
      it.rot += it.spin * dt;
    }
    for (const it of this.items) {
      const u = it.life / it.max;
      const grow = 1 + it.life * it.grow;
      this.q.setFromAxisAngle(this.yAxis, it.rot);
      this.m.compose(this.v.set(it.x, 0.1, it.z), this.q, this.sc.set(it.w * grow, 1, it.l * (1 + it.life * it.grow * 0.4)));
      this.mesh.setMatrixAt(i, this.m);
      // fade in quickly, then thin out slowly as the foam breaks up
      const a = Math.max(0, it.a * Math.min(1, it.life * 5) * Math.pow(1 - u, 1.6)) * 1.3 * brightness;
      this.mesh.setColorAt(i, this.c.setRGB(a, a, a * 0.96));
      i++;
    }
    this.mesh.count = i;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}

// Feeds the water the lit launches nearest the camera (up to four), for the reflections of their lights.
const LT = new THREE.Vector3();
export function launchLights(water, launches, cam) {
  const u = water.userData.uniforms;
  const ud = (m) => (m.userData.lightBox ? m.userData : m.userData.lightSrc?.userData);
  const near = launches.filter((m) => m.visible && ud(m)?.lightBox && ud(m).night > 0.05)
    .map((m) => [m, m.position.distanceToSquared(cam)])
    .sort((a, b) => a[1] - b[1]).slice(0, 4);
  for (let i = 0; i < 4; i++) {
    const e = near[i];
    if (!e || e[1] > 900 * 900) { u.uLB.value[i].w = 0; continue; }
    const m = e[0], L = ud(m).lightBox;
    // the launch's own x axis in the world (it only turns about the vertical)
    LT.set(1, 0, 0).applyQuaternion(m.quaternion);
    u.uLA.value[i].set(m.position.x, m.position.z, LT.x, LT.z);
    u.uLB.value[i].set(L.zf, L.za, L.hb, ud(m).night);
    u.uLD.value[i].set(L.decks, L.top + m.position.y, 0, 0);
    for (let k = 0; k < 3; k++) u.uLC.value[i * 3 + k].copy(L.cols[k]);
  }
}
