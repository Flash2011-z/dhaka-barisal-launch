import * as THREE from 'three';

// What the weather looks like: rain, the splashes it makes on the river, lightning bolts and the rainbow
// after a shower. What the weather does, and when, is planned in climate.js.

// Rain: drops falling round the camera, each drawn as a thin, soft streak (the blur a drop leaves in the
// eye), facing the camera, brighter in its middle and fading at both ends. Near drops are long and clear,
// far ones short and faint, so the rain has depth; with the wind they slant and drift. Some drops catch the
// light more than others. One draw call; not reflected in the water.
export class Rain {
  constructor(scene, n = 2400) {
    this.n = n;
    const base = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, -0.5, 0);   // x: across, y: 0 (head) .. -1 (tail)
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    const off = new Float32Array(n * 3), seed = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      // more drops close to the camera, where they are seen one by one
      const r = 3 + Math.pow(Math.random(), 1.6) * 42, a = Math.random() * Math.PI * 2;
      off.set([Math.cos(a) * r, Math.random() * 30, Math.sin(a) * r], i * 3);
      seed.set([Math.random(), Math.random()], i * 2);
    }
    g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 2));
    g.instanceCount = n;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(6, 3) }, uAmt: { value: 0 }, uCol: { value: new THREE.Color('#c8d0d8') }, uLen: { value: 0.9 }, uFall: { value: 9 }, uHail: { value: 0 }, uPx: { value: 0.002 }, uDrop: { value: 0 }, uDrift: { value: new THREE.Vector2() } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: `
        attribute vec3 aOff; attribute vec2 aSeed;
        uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; uniform float uAmt; uniform float uLen; uniform float uFall; uniform float uHail; uniform float uPx; uniform float uDrop; uniform vec2 uDrift;
        varying vec2 vUv; varying float vA;
        void main() {
          float fall = uFall * (0.8 + aSeed.y * 0.4);
          vec3 vel = vec3(uWind.x, -fall, uWind.y);
          // wrap the drops in a fixed column from the water up to 50 m (a chase camera high over the deck
          // looks down through all of it) that moves sideways with the camera. How far the rain has fallen
          // and drifted is added up frame by frame (uDrop, uDrift), so a change in the rain's strength or a
          // gust never makes the drops jump back up; each drop falls a little faster or slower than the rest.
          const float H = 50.0;
          vec3 p = aOff;
          float k = 0.8 + aSeed.y * 0.4;
          p.y = mod(p.y / 30.0 * H - uDrop * k - aSeed.x * 300.0, H);
          p.xz += uDrift * k;
          p.xz = mod(p.xz - uCam.xz + 45.0, 90.0) - 45.0 + uCam.xz;
          vec3 dir = normalize(vel);
          vec3 toCam = p - cameraPosition;
          float dist = length(toCam);
          vec3 side = normalize(cross(dir, toCam));
          // the streak: as long as the drop falls in about a 30th of a second, at least a few pixels wide
          float len = uLen * length(vel) * (uHail > 0.5 ? 0.012 : 0.034) * (0.7 + aSeed.y * 0.6);
          // never thinner than about a pixel and a half (thinner triangles are not drawn at all)
          float wid = max(0.004, dist * uPx * 1.6) * (uHail > 0.5 ? 2.0 : 1.0);
          vec3 w = p + side * position.x * wid + dir * position.y * len;
          vUv = vec2(position.x * 2.0, -position.y);
          // a drop only shows while it is raining hard enough for it; far drops and drops very close fade
          float on = smoothstep(aSeed.x - 0.04, aSeed.x + 0.04, uAmt);   // drops fade in and out as the rain swells, never blink
          vA = on * (0.4 + 0.6 * fract(aSeed.y * 7.13)) * smoothstep(0.6, 2.0, dist) * (1.0 - smoothstep(25.0, 45.0, dist));
          vA *= clamp(0.008 / wid, 0.3, 1.0);   // far streaks, widened to a pixel and more, stay faint rather than turning into bars
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uCol; varying vec2 vUv; varying float vA;
        void main() {
          if (vA < 0.005) discard;
          float across = 1.0 - smoothstep(0.2, 1.0, abs(vUv.x));
          float along = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
          float a = vA * across * along;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uCol, min(1.0, a * 0.95));
        }`
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
    this.mesh.visible = false;
    this.lines = this.mesh;
    scene.add(this.mesh);
  }
  // light: the colour of the light the drops catch (the fog colour: bright grey by day, dark at night)
  // px: the size of one screen pixel at 1 m (2 tan(fov / 2) / height)
  update(dt, amount, camPos, windX, windZ, night, hail = 0, light = null, px = 0.002) {
    const u = this.mat.uniforms;
    u.uPx.value = px;
    u.uTime.value += dt;
    u.uAmt.value = amount;
    // the distance fallen and drifted, added up (see the shader)
    const fallNow = hail > 0.3 ? 14 : 5 + amount * 4.5;
    u.uDrop.value = (u.uDrop.value + dt * fallNow) % 1e5;
    u.uDrift.value.x = (u.uDrift.value.x + dt * windX) % 9e3;
    u.uDrift.value.y = (u.uDrift.value.y + dt * windZ) % 9e3;
    // drizzle: fine and slow; a downpour: heavy drops near terminal speed; hail: short white pellets
    u.uHail.value = hail > 0.3 ? 1 : 0;
    u.uLen.value = 0.6 + amount * 0.5;
    u.uFall.value = hail > 0.3 ? 14 : 5 + amount * 4.5;
    u.uCam.value.copy(camPos);
    u.uWind.value.set(windX, windZ);
    if (hail > 0.3) u.uCol.value.set('#f2f5f8');
    else if (light) u.uCol.value.copy(light).multiplyScalar(night > 0.5 ? 1.8 : 1.5).lerp(new THREE.Color(night > 0.5 ? '#9aa4b4' : '#f2f5f8'), 0.45);
    else u.uCol.value.set(night > 0.5 ? '#8a94a4' : '#dde3ea');
    this.mesh.visible = amount > 0.01;
  }
}

// Raindrops hitting the river round the camera: small rings that open and fade. One draw call.
export class Splashes {
  constructor(scene, n = 900) {
    const pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * 70, 0.06, (Math.random() - 0.5) * 70], i * 3); seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uScale: { value: 600 }, uCol: { value: new THREE.Color('#dfe6ea') } },
      transparent: true, depthWrite: false,
      vertexShader: `
        attribute float aSeed;
        uniform float uTime; uniform vec3 uCam; uniform float uAmt; uniform float uScale;
        varying float vPh; varying float vOn; varying float vSq;
        void main() {
          float rate = 1.6 + aSeed * 1.4;
          float cyc = uTime * rate + aSeed * 17.0;
          vPh = fract(cyc);
          // each cycle the drop lands somewhere new
          float k = floor(cyc);
          vec3 p = position;
          p.x += fract(sin(k * 12.9898 + aSeed * 78.233) * 43758.5453) * 9.0;
          p.z += fract(sin(k * 39.346 + aSeed * 11.135) * 24634.6345) * 9.0;
          p.xz = mod(p.xz - uCam.xz + 35.0, 70.0) - 35.0 + uCam.xz;
          vOn = aSeed < uAmt ? 1.0 : 0.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          // the ring lies flat on the water: squash it as the camera looks across it
          vSq = clamp(abs(normalize(uCam - p).y) * 1.2, 0.12, 1.0);
          gl_PointSize = vOn * uScale * 0.45 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uCol; varying float vPh; varying float vOn; varying float vSq;
        void main() {
          if (vOn < 0.5) discard;
          vec2 c = gl_PointCoord - 0.5;
          c.y /= vSq;
          float r = length(c);
          float rad = 0.08 + vPh * 0.4;
          float ring = 1.0 - smoothstep(0.0, 0.05, abs(r - rad));
          // the little crown of spray at the start
          float dot = (1.0 - smoothstep(0.0, 0.1, r)) * (1.0 - smoothstep(0.0, 0.2, vPh));
          float a = max(ring * (1.0 - vPh), dot) * 0.5;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uCol, a);
        }`
    });
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false;
    this.pts.layers.set(1);
    this.pts.visible = false;
    scene.add(this.pts);
  }
  update(dt, amount, camPos, night, viewH) {
    const u = this.mat.uniforms;
    u.uTime.value += dt;
    u.uAmt.value = amount;
    u.uCam.value.copy(camPos);
    u.uScale.value = viewH || 600;
    u.uCol.value.set(night > 0.5 ? '#7a8494' : '#dfe6ea');
    this.pts.visible = amount > 0.02 && camPos.y < 60;
  }
}

// A lightning bolt: a jagged, branching ribbon of light from the cloud base to the ground, facing the
// camera, that flickers through two or three strokes in a third of a second.
export class Bolts {
  constructor(scene) {
    this.scene = scene;
    this.mat = new THREE.MeshBasicMaterial({ color: '#eef1ff', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
    this.mesh = null;
    this.t = 1;
  }
  // strike at bearing (radians, 0 = +z) and distance (m) from the camera
  strike(cam, bearing, dist) {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
    const base = new THREE.Vector3(cam.x + Math.sin(bearing) * dist, 0, cam.z + Math.cos(bearing) * dist);
    const top = 380 + Math.random() * 260;
    const w = Math.max(1.2, dist * 0.0026);
    const tri = [];
    const view = new THREE.Vector3(), side = new THREE.Vector3(), seg = new THREE.Vector3();
    const strip = (pts, width) => {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        seg.subVectors(b, a); view.subVectors(a, cam);
        side.crossVectors(seg, view).normalize();
        const wa = width * (1 - i / pts.length * 0.5), wb = width * (1 - (i + 1) / pts.length * 0.5);
        const a1 = a.clone().addScaledVector(side, wa), a2 = a.clone().addScaledVector(side, -wa);
        const b1 = b.clone().addScaledVector(side, wb), b2 = b.clone().addScaledVector(side, -wb);
        tri.push(a1, a2, b1, a2, b2, b1);
      }
    };
    const path = (from, to, n, jag) => {
      const pts = [from.clone()];
      for (let i = 1; i < n; i++) {
        const p = from.clone().lerp(to, i / n);
        p.x += (Math.random() - 0.5) * jag; p.z += (Math.random() - 0.5) * jag; p.y += (Math.random() - 0.5) * jag * 0.3;
        pts.push(p);
      }
      pts.push(to.clone());
      return pts;
    };
    const start = base.clone().add(new THREE.Vector3((Math.random() - 0.5) * 120, top, (Math.random() - 0.5) * 120));
    const main = path(start, base, 18, 70);
    strip(main, w);
    // a few branches that fork off and die out in the air
    const nb = 2 + Math.floor(Math.random() * 4);
    for (let k = 0; k < nb; k++) {
      const i = 2 + Math.floor(Math.random() * 10), from = main[i];
      const to = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 220, -60 - Math.random() * 140, (Math.random() - 0.5) * 220));
      strip(path(from, to, 7, 40), w * 0.45);
    }
    const g = new THREE.BufferGeometry().setFromPoints(tri);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.layers.set(1);
    this.scene.add(this.mesh);
    this.t = 0;
    this.fade = Math.max(0.25, 1 - dist / 4000);
  }
  update(dt) {
    if (!this.mesh) return;
    this.t += dt;
    const t = this.t;
    // return strokes: on, off, on, off, a last fading glow
    const k = t < 0.06 ? 1 : t < 0.1 ? 0.1 : t < 0.16 ? 0.9 : t < 0.21 ? 0.15 : t < 0.36 ? 0.8 * (1 - (t - 0.21) / 0.15) : 0;
    this.mat.opacity = k * this.fade;
    if (t > 0.4) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh = null; }
  }
}

// The rainbow after a shower: on the far side of the sky from the sun, 42 degrees from the point
// opposite it, red on the outside; a fainter second bow at 51 degrees with its colours reversed.
export class Rainbow {
  constructor(scene) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uAnti: { value: new THREE.Vector3(0, -1, 0) }, uAmt: { value: 0 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() { vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition); gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uAnti; uniform float uAmt; varying vec3 vDir;
        vec3 spectrum(float t) {   // 0 violet .. 1 red
          float hue = (1.0 - t) * 0.76;
          vec3 k = clamp(abs(fract(hue + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
          return k * k * (3.0 - 2.0 * k);
        }
        void main() {
          vec3 d = normalize(vDir);
          float ang = degrees(acos(clamp(dot(d, uAnti), -1.0, 1.0)));
          float t1 = (ang - 40.4) / 2.0;
          float p1 = smoothstep(0.0, 0.15, t1) * (1.0 - smoothstep(0.85, 1.0, t1));
          float t2 = (ang - 50.2) / 3.2;
          float p2 = smoothstep(0.0, 0.15, t2) * (1.0 - smoothstep(0.85, 1.0, t2)) * 0.35;
          vec3 col = spectrum(clamp(t1, 0.0, 1.0)) * p1 + spectrum(1.0 - clamp(t2, 0.0, 1.0)) * p2;
          // the sky inside the bow is a little brighter, and Alexander's dark band lies between the two
          col += vec3(0.05) * (1.0 - smoothstep(30.0, 40.5, ang)) * step(ang, 40.5);
          float a = uAmt * smoothstep(0.0, 0.06, d.y) * (1.0 - smoothstep(0.55, 0.95, d.y));
          gl_FragColor = vec4(col * a * 0.8, 1.0);
        }`
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
    this.mesh.layers.set(1);
    scene.add(this.mesh);
  }
  update(amount, sunDir, camPos, far) {
    this.mat.uniforms.uAmt.value = amount;
    this.mat.uniforms.uAnti.value.copy(sunDir).negate();
    this.mesh.position.copy(camPos);
    this.mesh.scale.setScalar(far * 0.8);
    this.mesh.visible = amount > 0.01;
  }
}

// A veil over the sky dome: river fog and heavy rain swallow the sky as well as the land; and the wall of
// a storm on its way, dark slate with a ragged top edge and grey shafts of rain hanging under it, climbing
// from the horizon it comes from until it covers the sky, then sinking away the way it goes.
export class SkyVeil {
  constructor(scene) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uFogCol: { value: new THREE.Color() }, uFog: { value: 0 }, uRain: { value: 0 }, uTime: { value: 0 },
        uWall: { value: 0 }, uWallDir: { value: new THREE.Vector2(1, 0) }, uWallDark: { value: 1 }, uFlash: { value: 0 }
      },
      transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() { vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uFogCol; uniform float uFog; uniform float uRain; uniform float uTime;
        uniform float uWall; uniform vec2 uWallDir; uniform float uWallDark; uniform float uFlash;
        varying vec3 vDir;
        float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }
        void main() {
          vec3 d = normalize(vDir);
          float el = d.y;
          // fog and rain: thickest at the horizon
          float veil = max(uFog * mix(1.0, 0.82, smoothstep(0.0, 0.7, el)), uRain * 0.75 * (1.0 - smoothstep(-0.05, 0.45, el)));
          vec3 col = uFogCol;
          float a = veil;
          if (uWall > 0.001) {
            vec2 hz = normalize(d.xz + vec2(1e-5));
            float ca = dot(hz, uWallDir);
            float az = atan(d.z, d.x);
            float th = mix(0.35, -1.3, pow(uWall, 1.4));
            float sector = smoothstep(th, th + 0.55, ca);
            // a ragged, towering top: big cells along the horizon with smaller billows on them, and a soft
            // edge that fades over several degrees, so it never reads as a line
            float cells = fbm(vec2(az * 2.2, 0.0) + vec2(uTime * 0.006, 3.1));
            float nz = fbm(vec2(az * 6.0, el * 7.0) + vec2(uTime * 0.015, 0.0));
            float top = mix(0.03, 1.05, uWall) * (0.3 + 0.7 * smoothstep(th, th + 1.2, ca)) * (0.55 + 0.9 * cells) + (nz - 0.5) * 0.22 * (0.4 + uWall);
            float soft = 0.07 + 0.12 * (1.0 - uWall);
            float cloud = (1.0 - smoothstep(top - soft, top + soft * 0.6, el + (nz - 0.5) * 0.05)) * sector;
            // the shelf cloud's lighter, layered underside just below the leading edge
            float shelf = smoothstep(top - 0.2, top - 0.04, el) * (1.0 - smoothstep(top - 0.04, top + 0.02, el));
            vec3 dark = uFogCol * mix(0.68, 0.42, uWallDark);
            vec3 wc = mix(dark, uFogCol * 0.92, shelf * (0.25 + 0.35 * nz));
            // soft, slanting veils of rain hanging from the cloud base, faint and blurred
            float shafts = fbm(vec2(az * 9.0 + el * 3.0, el * 0.8 - uTime * 0.03));
            float low = 1.0 - smoothstep(0.0, max(0.06, top * 0.6), el);
            wc = mix(wc, uFogCol * 0.8, low * smoothstep(0.4, 0.8, shafts) * 0.3);
            // lightning inside the cloud
            wc += vec3(0.75, 0.8, 1.0) * uFlash * 0.55 * (0.4 + nz);
            // a far-off storm is a haze of cloud, not a solid wall; it darkens as it comes
            float wa = cloud * mix(0.55, 0.96, uWallDark * smoothstep(0.0, 0.6, uWall));
            col = mix(col, wc, wa);
            a = max(a, wa);
          }
          if (a < 0.003) discard;
          gl_FragColor = vec4(col, a);
        }`
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  update(dt, w, fogCol, flash, camPos, far) {
    const u = this.mat.uniforms;
    u.uTime.value += dt;
    u.uFogCol.value.copy(fogCol);
    u.uFog.value = w.fog;
    u.uRain.value = w.rain;
    u.uWall.value = w.wall;
    u.uWallDark.value = w.wallDark;
    u.uWallDir.value.set(Math.sin(w.wallDir), Math.cos(w.wallDir));
    u.uFlash.value = flash;
    this.mesh.position.copy(camPos);
    this.mesh.scale.setScalar(far * 0.95);
    this.mesh.visible = w.fog > 0.01 || w.rain > 0.01 || w.wall > 0.005;
  }
}
