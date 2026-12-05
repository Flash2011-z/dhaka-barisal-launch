import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { sunPos, sunTimes } from './climate.js';

// Sky, sun, moon, stars, fog and lights, all driven by the game clock (minutes since midnight).
// With a day of the year set (setDay), the sun follows its real path over the river on that date;
// without one, a simple day from 06:12 to 17:24.
const SUNRISE = 6.2 * 60, SUNSET = 17.4 * 60;

function mix(a, b, t) { return a.clone().lerp(b, t); }

export class SkySystem {
  constructor(scene, renderer, high = true) {
    this.scene = scene;
    this.renderer = renderer;
    this.high = high;
    this.sky = new Sky();
    this.sky.scale.setScalar(5000);
    // The sky model is calibrated for a brighter exposure than the river scene uses for its sunlit
    // banks and water, so it came out a flat white everywhere: scale it down (uSkyGain) so the blue overhead
    // and the soft haze toward the horizon come through, and lift its colour a little.
    this.sky.material.uniforms.uSkyGain = { value: 0.3 };
    this.sky.material.fragmentShader = this.sky.material.fragmentShader
      .replace('void main() {', 'uniform float uSkyGain;\nvoid main() {')
      .replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * uSkyGain, 1.0 );');
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4.2;      // a little hazy, as over the delta, but still blue overhead
    u.rayleigh.value = 2.2;
    u.mieCoefficient.value = 0.004;
    u.mieDirectionalG.value = 0.85;
    u.cloudCoverage.value = 0.35;
    u.cloudDensity.value = 0.45;
    u.cloudScale.value = 0.00025;
    scene.add(this.sky);

    this.hemi = new THREE.HemisphereLight('#cfe3ff', '#5a5030', 1.2);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1d6', 2.4);
    // shadows from the sun follow the player's launch (high quality only)
    this.sun.castShadow = high;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -110; sc.right = 110; sc.top = 110; sc.bottom = -110; sc.near = 10; sc.far = 700;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.6;

    // soft sky reflections on metal and glass, remade as the sun moves
    if (high) {
      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.envScene = new THREE.Scene();
      const s2 = new Sky();
      s2.material = this.sky.material;
      s2.scale.setScalar(4000);
      this.envScene.add(s2);
      this.envMins = -999;
      scene.environmentIntensity = 0.35;
    }
    scene.add(this.sun, this.sun.target);

    // exponential haze: clear close by and in the middle distance, closing in smoothly toward the horizon
    scene.fog = new THREE.FogExp2('#c9d4d6', 0.0005);

    // stars
    const n = 900, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.asin(0.05 + Math.random() * 0.95);
      pos[i * 3] = Math.cos(a) * Math.cos(e) * 2400;
      pos[i * 3 + 1] = Math.sin(e) * 2400;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 2400;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.layers.set(1);   // not reflected in the water
    this.stars.renderOrder = -1;
    scene.add(this.stars);

    // night sky: a deep blue glow toward the horizon instead of black, and in the twilight after sunset
    // a warm band of afterglow low over where the sun went down
    const dg = new THREE.SphereGeometry(1, 32, 16);
    this.nightDome = new THREE.Mesh(dg, new THREE.ShaderMaterial({
      uniforms: { uOpacity: { value: 0 }, uSunDir: { value: new THREE.Vector3(1, 0, 0) }, uGlow: { value: 0 }, uStorm: { value: 0 }, uFlash: { value: 0 } },
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
      // drawn on the far plane, so a camera with a shorter view (the water's reflection camera) still sees it
      vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `
        uniform float uOpacity; uniform vec3 uSunDir; uniform float uGlow; uniform float uStorm; uniform float uFlash;
        varying vec3 vD;
        void main(){
          float y = max(vD.y, 0.0);
          vec3 col = mix(vec3(0.172,0.235,0.388), vec3(0.027,0.047,0.118), pow(y, 0.6));
          // afterglow: orange at the horizon toward the sun, rose and violet above it
          vec2 h = normalize(vD.xz + 1e-4), sh = normalize(uSunDir.xz + 1e-4);
          float toward = pow(max(dot(h, sh), 0.0), 2.0);
          float band = exp(-y * 7.0);
          vec3 glow = mix(vec3(0.95,0.45,0.22), vec3(0.55,0.32,0.5), smoothstep(0.0, 0.35, y));
          col = mix(col, glow, uGlow * band * (0.35 + 0.65 * toward));
          // storm clouds: a heavy slate grey
          col = mix(col, vec3(0.2,0.22,0.25), uStorm);
          col = mix(col, vec3(0.78,0.8,0.95), uFlash * (0.5 + 0.5 * y));
          gl_FragColor = vec4(col, uOpacity);
        }`
    }));
    this.nightDome.scale.setScalar(3000);
    this.nightDome.renderOrder = -2;
    this.nightDome.frustumCulled = false;
    scene.add(this.nightDome);
    this.wx = { storm: 0, smog: 0, mist: 0, flash: 0, fog: 0, rain: 0 };
    this.doy = 0;

    // moon
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(40, 16, 12), new THREE.MeshBasicMaterial({ color: '#fff8e0', fog: false, transparent: true, opacity: 0 }));
    scene.add(this.moon);

    this.sunDir = new THREE.Vector3();
    this.night = 0;
    this.fogBoost = 0;
  }

  // the day of the year (1..365) for the real sun path; 0 for the simple one
  setDay(doy) { this.doy = doy || 0; this.times = doy ? sunTimes(doy) : null; this.envMins = -1e9; }

  // mins: clock time. focus: point the light and sky follow (the player's launch). camPos: camera position.
  update(mins, focus, camPos, water) {
    let elev;
    // the river runs north to south (-z); the sun rises in the east (-x) and sets in the west (+x), low in the south
    if (this.doy) {
      const sp = sunPos(this.doy, mins);
      elev = sp.alt;
      const er = THREE.MathUtils.degToRad(Math.max(elev, -12));
      this.sunDir.set(-Math.sin(sp.az) * Math.cos(er), Math.sin(er), Math.cos(sp.az) * Math.cos(er)).normalize();
    } else {
      const day = (mins - SUNRISE) / (SUNSET - SUNRISE);
      if (day >= 0 && day <= 1) elev = Math.sin(day * Math.PI) * 52;
      else {
        const nightLen = 1440 - (SUNSET - SUNRISE);
        let k = ((mins - SUNSET + 1440) % 1440) / nightLen;
        elev = -Math.sin(k * Math.PI) * 30;
      }
      const az = (day >= 0 && day <= 1 ? day : 1) * Math.PI;
      const er = THREE.MathUtils.degToRad(elev);
      this.sunDir.set(-Math.cos(az) * Math.cos(er), Math.sin(er), -0.45 * Math.sin(az) * Math.cos(er)).normalize();
    }
    this.elev = elev;
    this.sky.material.uniforms.sunPosition.value.copy(this.sunDir);
    this.sky.material.uniforms.time.value = performance.now() / 1000;
    this.sky.position.copy(camPos);
    this.stars.position.copy(camPos);
    this.nightDome.position.copy(camPos);

    // 0 = full day, 1 = full night
    const n = THREE.MathUtils.clamp((6 - elev) / 14, 0, 1);
    this.night = n;
    const golden = THREE.MathUtils.clamp(1 - Math.abs(elev - 4) / 14, 0, 1) * (1 - n * 0.6);

    const wx = this.wx, st = wx.storm;
    const dayFog = new THREE.Color('#a9bccb'), gold = new THREE.Color('#e3b68f'), nightFog = new THREE.Color('#25345a');
    let fog = mix(dayFog, gold, golden * 0.85);
    // Dhaka's brown smog by day
    fog = mix(fog, new THREE.Color('#b9ab90'), wx.smog * 0.55 * (1 - n));
    fog = mix(fog, nightFog, n);
    // evening mist settling on the river
    fog = mix(fog, new THREE.Color(n > 0.5 ? '#3d4658' : '#c9ccc8'), wx.mist * 0.7);
    if (this.fogBoost > 0) fog = mix(fog, new THREE.Color(n > 0.5 ? '#3a4250' : '#d4d8d6'), this.fogBoost);
    // river fog: milky white by day, gold at sunrise, a dull blue-grey glow at night
    if (wx.fog > 0) fog = mix(fog, mix(new THREE.Color(n > 0.5 ? '#3b4350' : '#d2d5d3'), new THREE.Color('#e6cfb0'), golden * 0.5), wx.fog * 0.9);
    // rain greys everything out
    if (wx.rain > 0) fog = mix(fog, new THREE.Color(n > 0.5 ? '#2a2f36' : '#8a9298'), wx.rain * 0.5);
    // a kalbaishakhi storm: slate-grey murk, lit up by lightning
    fog = mix(fog, new THREE.Color(n > 0.5 ? '#22262c' : '#5d646a'), st * 0.85);
    if (wx.flash > 0) fog = mix(fog, new THREE.Color('#c8d0e8'), wx.flash * 0.6);
    this.scene.fog.color.copy(fog);
    // about 90% haze at the edge of the view (so the far end of the world is never seen), much less nearer in
    const base = 1.5 / (3200 * Math.max(0.62, this.farMul || 1));   // Low keeps a lighter haze, so towns stay readable
    const boost = Math.max(this.fogBoost, st * 0.4, wx.mist * 0.22, wx.rain * 0.45);
    this.scene.fog.density = Math.max(THREE.MathUtils.lerp(base, 0.0055, boost) * (1 + n * 0.45) * (1 + wx.smog * 1.6 * (1 - n)), wx.fog * wx.fog * 0.0085);
    const su = this.sky.material.uniforms;
    su.turbidity.value = 4.2 + wx.smog * 5 + st * 6;
    su.cloudCoverage.value = 0.35 + st * 0.62;
    su.cloudDensity.value = 0.45 + st * 0.5;

    // snap the shadow area to texel steps so shadows do not shimmer as the launch moves
    const snap = (v) => Math.round(v / 2) * 2;
    const f = new THREE.Vector3(snap(focus.x), 0, snap(focus.z));
    this.sun.position.copy(f).addScaledVector(this.sunDir, 400);
    this.sun.target.position.copy(f);
    if (water) { const u = water.userData.uniforms; u.uShadowC.value.set(f.x, f.z); u.uShadowR.value = this.sun.shadow.camera.right; }
    this.sun.intensity = THREE.MathUtils.clamp(elev / 10, 0, 1) * 3.1;
    this.sun.color.copy(mix(new THREE.Color('#fff3df'), new THREE.Color('#ff9a52'), golden));
    if (elev < 0) {
      // moonlight takes over at night
      this.sun.position.copy(f).add(new THREE.Vector3(150, 210, -240));
      this.sun.intensity = 0.6 * n;
      this.sun.color.set('#b8c8ff');
    }
    this.sun.intensity *= (1 - st * 0.8) * (1 - wx.fog * 0.55);
    this.hemi.intensity = (0.75 - 0.1 * n) * (1 - st * 0.3) + wx.flash * 6;   // less flat fill by day, so the sun gives shape and contrast; a darker night, so the launches' lights stand out
    this.hemi.color.copy(mix(mix(new THREE.Color('#d6e6ff'), new THREE.Color('#ffc59a'), golden * 0.6), new THREE.Color('#7f93c8'), n));
    this.hemi.groundColor.copy(mix(new THREE.Color('#5c5236'), new THREE.Color('#2a3140'), n));
    this.renderer.toneMappingExposure = (0.55 + n * 0.22) * (1 - st * 0.25);
    const du = this.nightDome.material.uniforms;
    du.uOpacity.value = Math.max(THREE.MathUtils.clamp((n - 0.15) * 1.4, 0, 0.97), st * 0.94);
    du.uSunDir.value.copy(this.sunDir);
    // the afterglow is strongest just after sunset and gone by full dark
    du.uGlow.value = THREE.MathUtils.clamp(1 - Math.abs(n - 0.45) / 0.4, 0, 1) * (elev < 2 ? 1 : 0) * (1 - st);
    du.uFlash.value = wx.flash;
    du.uStorm.value = st * (1 - THREE.MathUtils.clamp((n - 0.15) * 1.4, 0, 1) * 0.5);
    if (this.pmrem && Math.abs(mins - this.envMins) > 12) {
      this.envMins = mins;
      const old = this.envRT;
      this.envRT = this.pmrem.fromScene(this.envScene, 0.02, 1, 10000);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = 0.35 * (1 - n * 0.8);
      if (old) old.dispose();
    }

    this.stars.material.opacity = THREE.MathUtils.clamp((n - 0.5) * 2, 0, 1) * (1 - this.fogBoost) * (1 - st) * (1 - wx.mist * 0.5) * (1 - wx.fog);
    const moonDir = new THREE.Vector3(0.5, 0.35 + n * 0.2, -0.8).normalize();
    this.moon.position.copy(camPos).addScaledVector(moonDir, 2200 * (this.farMul || 1));
    this.moon.material.opacity = THREE.MathUtils.clamp((n - 0.4) * 2, 0, 1) * (1 - this.fogBoost) * (1 - st) * (1 - wx.fog * 0.8);

    if (water) {
      const u = water.userData.uniforms;
      u.uSunDir.value.copy(this.sunDir);
      u.uSunCol.value.copy(this.sun.color).multiplyScalar((1 - n) * (1 - st * 0.9));
      u.uSkyCol.value.copy(fog).lerp(new THREE.Color('#a8c4d4'), (1 - n) * (1 - golden) * 0.5);
      // the sky overhead, for the water to mirror: a hazy blue by day, a warm grey at dusk, dark at night,
      // leaden under storm clouds
      u.uZenith.value.set('#6f92b6').lerp(new THREE.Color('#8c8aa0'), golden).lerp(new THREE.Color('#0d1626'), n).lerp(new THREE.Color('#3c444c'), st * (1 - n));
      u.uNight.value = n;
      u.uMoonDir.value.copy(moonDir);
    }
  }
}
