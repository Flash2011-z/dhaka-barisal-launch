import * as THREE from 'three';
import { save, persist } from '../core/save.js';
import { t, setLang, getLang, launchName, num, money } from '../core/i18n.js';
import { Sound } from '../core/audio.js';
import { Speech } from '../core/speech.js';
import { announceText } from '../data/announce.js';
import { Input } from '../core/input.js';
import { LAUNCHES, launchById, fleetOf, mooredPicker } from '../data/launches.js';
import { ROUTES, LEGS, RIVER_MIN_PER_SEC, GHAT_MIN_PER_SEC } from '../data/routes.js';
import { River } from '../world/river.js';
import { buildWater, Wake, WaterMirror, launchLights } from '../world/water.js';
import { Smoke } from '../world/smoke.js';
import { buildHullFoam, Spray } from '../world/hullFoam.js';
import { buildLandmarks } from '../world/landmarks.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SkySystem } from '../world/sky.js';
import { Rain, Splashes, Bolts, Rainbow, SkyVeil } from '../world/weather.js';
import { planWeather, shiftWeather, weatherAt, weatherNotes, planAzan, monthOf, dayOfMonth } from '../world/climate.js';
import { AzanCalls } from '../world/azan.js';
import { Ropes } from '../world/ropes.js';
import { buildGhat } from '../world/ghat.js';
import { GhatLife } from '../world/life.js';
import { buildLaunch, setRouteBoard } from '../ships/launchBuilder.js';
import { Boat } from '../ships/physics.js';
import { Traffic, RivalAI } from '../ships/traffic.js';
import { Fishing } from '../ships/fishing.js';
import { pontoonPush } from '../ships/solids.js';
import { Undock } from '../ships/undock.js';
import { HUD, show } from '../ui/hud.js';

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FUEL_POWER = { '-1': 0.45, 0: 0.06, 1: 0.35, 2: 0.7, 3: 1.2 };
const FUEL_RATE = 190;        // taka per second at power 1 for a 75 m launch
const REPAIR_PER_PCT = 1500;  // taka per percent of hull damage
// the most hull one knock can take: a hard hit hurts badly, but a sound launch survives a single one
const MAX_HIT = { bank: 20, pier: 30, vessel: 38 };
const NET_FINE = 1500;   // taka the fishermen ask for a net run over (a gill net costs thousands to mend)
const GANGWAY_RATE = 70;      // passengers boarding per game minute

const CAM_MODES = ['chase', 'high', 'bridge', 'wingL', 'wingR'];

export class Game {
  constructor() {
    this.quality = save.quality;
    this.camMode = CAM_MODES.includes(save.cam) ? save.cam : 'chase';
    const canvas = $('c');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.quality !== 'low', powerPreference: 'high-performance' });
    this.high = this.quality !== 'low';
    this.basePR = Math.min(window.devicePixelRatio || 1, { low: 1, medium: 1.25, high: 1.5 }[this.quality]);
    this.resScale = 1;          // lowered automatically if the phone cannot keep up (see adapt)
    this.qLevel = 0;
    this.renderer.setPixelRatio(this.basePR);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = this.high;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.5, 3600);
    this.camera.layers.enable(1);   // layer 1: wakes and floating things that the water does not reflect
    if (this.high) {
      // reflections in the water, and a soft glow around lights (strongest at night)
      if (this.quality === 'high') { this.mirror = new WaterMirror(0.5); this.mirrorOn = true; }
      const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: this.quality === 'high' ? 4 : 2 });
      this.composer = new EffectComposer(this.renderer, rt);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.55, 2.5);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.clockT = 0;
    // the chosen route (its first leg). The world is built for one leg, so changing route reloads the page.
    // ?route=barisal in the address opens a route for testing, even if it is still locked.
    const asked = new URLSearchParams(location.search).get('route');
    // the old Chandpur to Barisal route is now the second half of Dhaka to Barisal: send its players there
    if (save.route === 'barisal') { save.route = 'dhaka_barisal'; persist(); }
    const route = ROUTES.find((r) => r.id === asked) || ROUTES.find((r) => r.id === save.route && this.routeOpen(r)) || ROUTES[0];
    this.routeId = route.id;
    this.leg = LEGS[route.legs[0]];
    this.sideA = this.leg.origin.side ?? this.leg.pierSide;   // the bank of the ghat you leave from
    this.sideB = this.leg.dest.side ?? this.leg.pierSide;     // the bank of the ghat you sail to
    setRouteBoard(this.leg.board);
    this.river = new River(this.leg);
    this.hud = new HUD();
    this.input = new Input(canvas);
    // the ship's wheel is the default from now on (older saves had 'drag')
    if (!save.ctrlV2) { save.controls = 'wheel'; save.ctrlV2 = true; persist(); }
    this.input.mode = ['wheel', 'drag', 'buttons'].includes(save.controls) ? save.controls : 'wheel';
    this.input.onCamReset = () => { this.camYaw = 0; this.camPitch = 0; this.camZoom = 0; };
    this.camYaw = 0; this.camPitch = 0; this.camZoom = 0;
    this.input.onThrottle = (d) => this.throttle(d);
    this.input.onHorn = () => this.horn();
    // only the launches that really run this route can be picked (data/launches.js FLEETS); each route
    // remembers its own choice
    this.fleet = fleetOf(this.leg.fleet);
    const want = (save.launchBy || {})[this.leg.fleet] || save.launch;
    this.launchIdx = LAUNCHES.indexOf(this.fleet.find((l) => l.id === want) || this.fleet[0]);
    this.state = 'menu';
    this.paused = false;
    this.meshCache = {};

    setLang(save.lang);
    Sound.setMuted(save.mute);
    Speech.setMuted(save.mute);
    this.buildWorld();
    this.wire();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.toMenu();
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'voyage') this.setPaused(true); });
  }

  // ---------------- world ----------------
  buildWorld() {
    const { scene, river, leg } = this;
    const side = this.sideA, sideB = this.sideB, A = leg.origin, B = leg.dest;
    this.sky = new SkySystem(scene, this.renderer, this.high);
    if (this.quality === 'medium') this.sky.sun.shadow.mapSize.set(1024, 1024);
    // phones (low and medium) see less far: the haze closes in sooner and far scenery is not drawn
    this.viewFar = this.quality === 'high' ? 3200 : this.quality === 'medium' ? 2200 : 1600;
    this.sky.farMul = this.viewFar / 3200;
    // the stars, night dome and moon move in too (same look, just closer), so they stay inside the view
    const k = this.sky.farMul;
    this.sky.stars.scale.setScalar(k);
    this.sky.nightDome.scale.setScalar(3000 * k);
    this.sky.moon.scale.setScalar(k);
    // the water reaches the horizon (see buildWater), so the far plane does too; scenery further than viewFar
    // is still left out by the haze and the scenery's own distance limits
    this.camera.far = this.viewFar * 2;
    this.camera.updateProjectionMatrix();
    this.water = buildWater(this.quality, Math.min(this.quality === 'low' ? 2 : 8, this.renderer.capabilities.getMaxAnisotropy()));
    scene.add(this.water);
    this.wake = new Wake(scene, this.quality === 'low' ? 700 : 1400);
    this.smoke = new Smoke(scene, this.quality === 'low' ? 160 : 360);
    this.spray = new Spray(scene, this.quality === 'low' ? 120 : 300);
    this.rain = new Rain(scene, this.quality === 'low' ? 4000 : 10000);
    this.splashes = new Splashes(scene, this.quality === 'low' ? 400 : 900);
    this.bolts = new Bolts(scene);
    this.rainbow = new Rainbow(scene);
    this.veil = new SkyVeil(scene);
    this.ropes = new Ropes(scene);

    this.fromS = 10;
    this.toS = river.L + 45;
    this.fromGhat = buildGhat({ len: A.len, side, crowd: this.quality === 'low' ? A.crowd / 2 : A.crowd, big: A.big, bn: A.bn, en: A.en, seed: A.seed });
    this.toGhat = buildGhat({ len: B.len, side: sideB, crowd: this.quality === 'low' ? B.crowd / 2 : B.crowd, big: B.big, bn: B.bn, en: B.en, seed: B.seed });
    this.fromGhat.userData.side = side;
    this.toGhat.userData.side = sideB;
    for (const [g, s] of [[this.fromGhat, this.fromS], [this.toGhat, this.toS]]) {
      g.position.set(river.edge(s, g.userData.side), 0, -s);
      g.rotation.y = -river.dir(s);
      g.updateMatrixWorld(true);
      scene.add(g);
    }
    this.ghats = [{ g: this.fromGhat, len: A.len, side }, { g: this.toGhat, len: B.len, side: sideB }];
    // a long voyage passes the ghats between its legs (Chandpur on the way to Barisal): the pontoon, its
    // crowd and lights, and launches lying at it. You sail past; they are solid like any other ghat.
    this.stopGhats = (leg.stops || []).map((st) => {
      const G = st.ghat, s = st.at * river.L + 45;
      const g = buildGhat({ len: G.len, side: st.side, crowd: this.quality === 'low' ? G.crowd / 2 : G.crowd, big: G.big, bn: G.bn, en: G.en, seed: G.seed });
      g.userData.side = st.side;
      g.position.set(river.edge(s, st.side), 0, -s);
      g.rotation.y = -river.dir(s);
      g.updateMatrixWorld(true);
      scene.add(g);
      this.ghats.push({ g, len: G.len, side: st.side });
      return { g, s, side: st.side, def: G, slots: (st.next?.origin?.slots || []).slice(0, this.quality === 'low' ? 3 : 6) };
    });
    for (const gh of [this.fromGhat, this.toGhat, ...this.stopGhats.map((x) => x.g)]) gh.traverse((o) => { if (o.isMesh) { o.castShadow = this.high; o.receiveShadow = this.high; } });
    // the people who move about each ghat (life.js): added after the shadows are set, as they cast none
    const low = this.quality === 'low';
    for (const gh of [this.fromGhat, this.toGhat, ...this.stopGhats.map((x) => x.g)]) {
      gh.userData.life = new GhatLife(gh, { low });
      gh.userData.life.mv.group.traverse((o) => { o.castShadow = false; o.receiveShadow = this.high; });
    }
    this.stopGhats.forEach((x) => { x.life = x.g.userData.life; });
    // keep trees and houses off the ghats, the landmarks and the bridge approaches
    const L = river.L;
    const avoid = [
      // the pontoons, and the terminal building behind them; the city comes right up behind
      ...[[side, this.fromS, A], [sideB, this.toS, B], ...this.stopGhats.map((x) => [x.side, x.s, x.def])].flatMap(([sd, s, g]) => [
        { side: sd, s0: s - g.len / 2 - 15, s1: s + g.len / 2 + 15, d: 46 },
        { side: sd, s0: s - (g.big ? 95 : 40), s1: s + (g.big ? 95 : 40), d: g.big ? 92 : 64 }
      ])
    ];
    // a bridge and its approach roads: a band along the bridge's own line (it crosses at an angle)
    for (const b of leg.bridges) {
      const sB = b.at * L;
      avoid.push({ line: { cx: river.center(sB), s: sB, th: river.dir(sB), w: 20, len: 900 } });
    }
    for (const lm of leg.landmarks) {
      const s = lm.at * L + (lm.offS || 0);
      const span = { ahsanManzil: 105, lalkuthi: 45, dockyard: 110, idrakpur: 55, powerline: 14, molehead: 120, ilish: 22 }[lm.kind] || 40;
      const deep = { ahsanManzil: 150, lalkuthi: 90, dockyard: 105, idrakpur: 140, powerline: 70, molehead: 45, ilish: 95 }[lm.kind] || 80;
      avoid.push({ side: lm.side, s0: s - span, s1: s + span, d: deep });
    }
    for (const pl of leg.places) if (pl.sign) avoid.push({ side: pl.side, s0: pl.at * L - 22, s1: pl.at * L + 22, d: 24 });
    river.build(scene, this.quality, avoid);
    this.lm = buildLandmarks(scene, river, leg, this.quality);
    this.bridges = this.lm.bridges.filter((b) => b.def.at > 0);
    this.obstacles = [...this.lm.circles, ...(river.circles || [])];
    // place names and title cards along the way
    const bigs = [
      ...leg.bridges.filter((b) => b.at > 0).map((b) => ({ s: b.at * L - 120, en: b.en, bn: b.bn, sub_en: b.sub_en, sub_bn: b.sub_bn, big: true })),
      ...leg.landmarks.filter((l) => l.en && l.at > 0).map((l) => ({ s: l.at * L + (l.offS || 0) - 150, en: l.en, bn: l.bn, sub_en: l.sub_en, sub_bn: l.sub_bn, big: true }))
    ];
    // a place right beside a bridge or landmark only changes the name in the top bar (no second big card)
    const placeEv = leg.places.filter((p) => p.at > 0.02 && p.at < 0.95)
      .map((p) => ({ s: p.at * L, en: p.en, bn: p.bn, quiet: bigs.some((b) => Math.abs(b.s - p.at * L) < 90) }));
    this.events = [...placeEv, ...bigs].sort((a, b) => a.s - b.s);

    // other launches moored at the ghats, nose-in to the pontoon side by side (as in photos of the
    // terminals), and two at the far bank of the first ghat. Every berth holds a different real launch,
    // never yours or the rival's: the ghat's own route first (Chandpur launches at Chandpur), then, at
    // Sadarghat, launches of the other routes. The choice is new each time the game loads.
    this.picker = mooredPicker();
    this.reserved = [];
    this.reserveRun(LAUNCHES[this.launchIdx]);
    const originFleet = A.moored || leg.fleet;
    this.mooredSlots = [
      ...A.slots.map((s, i) => ({ at: 'origin', fleet: originFleet, own: !!A.moored, g: this.fromGhat, s0: this.fromS, s, side, turn: 0, load: 0.3 + (i % 3) * 0.2 })),
      ...[0, 1].map((i) => ({ at: 'origin', fleet: originFleet, own: !!A.moored, far: true, s: -120 + i * 190, side, load: 0.2 }))
    ];
    this.mooredStops = this.stopGhats.map((st) => {
      const fleet = st.def.moored || st.next?.origin?.moored || leg.fleet;
      const slots = st.slots.map((s, i) => ({ at: 'stop', fleet, own: true, g: st.g, s0: st.s, s: st.s + s, side: st.side, turn: river.dir(st.s), load: 0.3 + (i % 3) * 0.2 }));
      this.mooredSlots.push(...slots);
      return { s: st.s, g: st.g, slots, list: [] };
    });
    for (const sl of this.mooredSlots) this.mooredMesh(sl, this.picker.take(sl.fleet, { own: sl.own }));
    this.mooredLists();
    this.traffic = new Traffic(scene, river, leg);
    this.traffic.obstacles = this.obstacles;
    this.traffic.ghats = this.ghats;
    this.traffic.keepClear = [{ s0: this.fromS - 260, s1: this.fromS + 260, side, d: 150 }, { s0: this.toS - 320, s1: this.toS + 200, side: sideB, d: 110 },
      ...this.stopGhats.map((x) => ({ s0: x.s - 300, s1: x.s + 300, side: x.side, d: 130 }))];
    this.traffic.bridges = this.bridges;
    this.traffic.shadows = this.high;
    // ilish boats with their nets out, cast-net dingis and lift nets, laid out ahead as you go
    this.fishing = new Fishing(scene, river, leg, this.traffic, this.quality);
    this.traffic.fishing = this.fishing;
    this.fishing.onSay = (k) => { if (this.state !== 'voyage') return false; this.hud.toast(t(k), '', 6, 1); return true; };

    // docking target marker on the water
    const mk = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 4, 1, Math.PI / 4), new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.8, depthWrite: false, fog: false }));
    mk.rotation.x = -Math.PI / 2;
    this.marker = mk;
    mk.visible = false;
    scene.add(mk);
  }

  // put a launch in a berth (replacing the one there): placed nose-in at the pontoon, or along the far
  // bank, and solid like any moored launch
  mooredMesh(sl, spec) {
    const { scene, river } = this;
    if (sl.m) scene.remove(sl.m);
    const m = buildLaunch(spec, { load: sl.load, shadows: this.high });
    m.userData.specId = spec.id; m.userData.length = spec.len; m.userData.beam = spec.beam;
    if (sl.far) {
      m.position.set(river.edge(sl.s, -sl.side) + sl.side * (spec.beam / 2 + 10), 0, -sl.s);
      m.rotation.y = -river.dir(sl.s);
    } else {
      const edge = this.ghatPoint(sl.g, sl.s0, sl.s, 0);
      m.position.set(edge.x - sl.side * (spec.len / 2 + 0.6), 0, -edge.s);
      m.rotation.y = -(sl.side > 0 ? Math.PI / 2 : -Math.PI / 2) - sl.turn;
    }
    if (this.R?.night !== undefined) m.userData.setNight?.(this.R.night);
    scene.add(m);
    sl.m = m; sl.spec = spec;
    // four circles along the hull (kept in the shared obstacle list, updated in place on a swap)
    if (!sl.obs) { sl.obs = [0, 1, 2, 3].map(() => ({ x: 0, s: 0, r: 1, launch: true })); this.obstacles.push(...sl.obs); }
    const h = -m.rotation.y;
    sl.obs.forEach((o, i) => {
      const off = (i / 3 - 0.5) * (spec.len - spec.beam);
      Object.assign(o, { x: m.position.x + Math.sin(h) * off, s: -m.position.z + Math.cos(h) * off, r: spec.beam / 2 });
    });
    return m;
  }

  // the lists the frame loop uses: the first ghat's launches (hidden when far), every moored launch
  // (night lights), and the launches at each ghat on the way
  mooredLists() {
    this.moored = this.mooredSlots.filter((x) => x.at === 'origin').map((x) => x.m);
    this.mooredSrc = this.mooredSlots.map((x) => x.m);
    for (const st of this.mooredStops) st.list = st.slots.map((x) => x.m);
  }

  // the rival for a player's launch: the route's usual rival, or another launch of the same route
  rivalFor(spec) {
    const r = launchById(this.leg.rival);
    if (r.id !== spec.id && this.fleet.includes(r)) return r;
    return this.fleet.find((l) => l.id !== spec.id && l.id !== r.id) || LAUNCHES.find((l) => l.id !== spec.id);
  }

  // your launch and the rival are at the ghat as themselves, so no berth may hold them: a berth holding
  // the launch you just picked gets another launch (often the one you had before)
  reserveRun(spec) {
    const want = [spec, this.rivalFor(spec)].map((l) => l.id);
    for (const id of want) this.picker.used.add(id);
    for (const id of this.reserved) if (!want.includes(id)) this.picker.free(id);
    this.reserved = want;
    if (!this.mooredSlots) return;
    let changed = false;
    for (const sl of this.mooredSlots) {
      if (!want.includes(sl.spec.id)) continue;
      this.mooredMesh(sl, this.picker.take(sl.fleet, { own: sl.own }));
      changed = true;
    }
    if (changed) this.mooredLists();
  }

  // world position on a ghat's outer (water) edge at river distance s, pushed out by `out` metres
  ghatPoint(ghat, s0, s, out) {
    const side = ghat.userData.side;
    const v = new THREE.Vector3(ghat.userData.outerX - side * out, 0, -(s - s0));
    ghat.localToWorld(v);
    return { x: v.x, s: -v.z };
  }

  // nose-in berth: bow against the pontoon, the launch at right angles to the river
  noseBerth(ghat, s0, s, spec) {
    const side = ghat.userData.side;
    const p = this.ghatPoint(ghat, s0, s, spec.len / 2 + 0.6);
    return { x: p.x, s: p.s, h: this.river.dir(s0) + side * Math.PI / 2 };
  }

  berth(ghat, s0, s, spec) {
    const p = this.ghatPoint(ghat, s0, s, spec.beam / 2 + 0.8);
    return { x: p.x, s: p.s, h: this.river.dir(s0) };
  }

  launchMesh(spec, key) {
    const k = key + spec.id;
    if (!this.meshCache[k]) {
      const m = buildLaunch(spec, { shadows: this.quality !== 'low', load: 0.3, searchlight: key === 'p' || key === 'r', detail: true, life: key === 'p', low: this.quality === 'low' });
      // white water round the hull (it yaws with the launch but does not roll)
      m.userData.foam = buildHullFoam(spec.len, spec.beam);
      m.add(m.userData.foam);
      this.meshCache[k] = m;
    }
    return this.meshCache[k];
  }

  // a route can be played once it is free or bought
  routeOpen(r) { return !r.unlock || (save.unlocked || []).includes(r.id); }

  // tap a route in the menu: buy it if it is locked and the bank has enough, then switch to it
  pickRoute(id) {
    const r = ROUTES.find((x) => x.id === id);
    if (!r) return;
    if (!this.routeOpen(r)) {
      if (save.bank < r.unlock) return;
      save.bank -= r.unlock;
      save.unlocked = [...(save.unlocked || []), r.id];
    }
    if (r.id === this.routeId && !new URLSearchParams(location.search).get('route')) { persist(); this.renderMenu(); return; }
    save.route = r.id;
    persist();
    // the river, towns and ghats are built for one leg: rebuild by reloading (without a ?route= override)
    $('loading')?.classList.remove('hide');
    location.href = location.pathname;
  }

  // ---------------- run setup ----------------
  setupRun() {
    const { river, leg, scene } = this;
    const spec = LAUNCHES[this.launchIdx];
    // the rival is a launch of the same route (another one if you picked the route's usual rival)
    const rspec = this.rivalFor(spec);
    this.reserveRun(spec);
    if (this.pMesh) scene.remove(this.pMesh);
    if (this.rMesh) scene.remove(this.rMesh);
    this.pMesh = this.launchMesh(spec, 'p');
    this.rMesh = this.launchMesh(rspec, 'r');
    scene.add(this.pMesh, this.rMesh);

    this.player = new Boat(spec);
    this.rival = new Boat(rspec);
    this.traffic.rival = this.rival;
    const pb = this.noseBerth(this.fromGhat, this.fromS, 40, spec);
    const rb = this.noseBerth(this.fromGhat, this.fromS, 150, rspec);
    this.undock = null; this.rivalUndock = null; this.rivalWaitFrom = null;
    Object.assign(this.player, { x: pb.x, s: pb.s, heading: pb.h });
    Object.assign(this.rival, { x: rb.x, s: rb.s, heading: rb.h });
    this.ai = new RivalAI(this.rival, river);
    this.traffic.rivalAI = this.ai;
    this.ai.bridges = this.bridges;
    this.ai.berth = this.berth(this.toGhat, this.toS, river.L + 92, rspec);
    this.dockBerth = this.berth(this.toGhat, this.toS, river.L, spec);

    for (const v of this.traffic.list.slice()) this.traffic.remove(v);
    this.traffic.populate(260, 2300);

    const depart = leg.departHour * 60;
    // the day of the year and its weather, new every run
    const wxPlan = planWeather(save.weather || 'auto', leg);
    this.R = {
      mins: depart - leg.ghatLead, sched: depart, due: depart + leg.dueMinutes,
      fare: leg.fareBase - 10, rivalFare: leg.fareBase, fareT: 4,
      limit: spec.capacity, pool: leg.crowd * 0.12, rpool: leg.crowd * 0.1, boarded: 0, rboarded: 0,
      rivalDepart: depart + 2, rivalLeft: false, shoutT: 2,
      fuel: 0, hull: 100, comfort: 100, fines: 0, washes: 0, boatHits: 0, netsCut: 0, maxRoll: 0,
      headOn: null, headOnDone: false, dockSaid: false, dockHold: 0, docked: false,
      rivalDocked: false, rivalFirst: false, aheadSign: 0, zone: '', sunsetSaid: false,
      bankCD: 0, groundCD: 0, shallowSaid: {}, passedSaid: false, wrongCD: 0, rollSaid: 0, panicSaid: false, washSaid: false,
      wakeT: 0, night: -1, eventI: 0, placeName: null, pierCD: 0,
      // the season's wind (climate.js): the winter northerly, the southerly off the Bay before the monsoon,
      // the south-west monsoon; and on top of it whatever squall or shower the day brings
      windA: wxPlan.wind.a + (Math.random() - 0.5) * 0.3, windV: wxPlan.wind.v, windX: 0, windZ: 0,
      wxPlan, wx: weatherAt(wxPlan, depart - leg.ghatLead), storm: 0, flash: 0, flashT: 3, farT: 5, fogHornT: 12
    };
    river.stormK = 0;
    this.sky.setDay(wxPlan.doy);
    // the fishermen are out according to the season (the October ilish ban, the spring sanctuaries)
    this.fishing.reset(wxPlan.doy, this.player.s);
    // the calls to prayer that fall during this run, at the real times for the date
    this.azan?.stop();
    this.azan = new AzanCalls(planAzan(wxPlan.sun, depart - leg.ghatLead, depart + leg.dueMinutes + 60, !!leg.origin.big), river);
    this.player.setLoad(0);
    this.pMesh.userData.setLoad(0);
    this.rMesh.userData.setLoad(0.4);
    this.marker.visible = false;
    this.wake.items.length = 0; this.smoke.items.length = 0; this.spray.items.length = 0;
    this.ropes.clear();
    for (const g of this.ghats) g.g.userData.life?.reset();
    for (const st of this.stopGhats) st.said = false;
    this.syncMeshes(0);
  }

  // ---------------- state changes ----------------
  toMenu() {
    this.state = 'menu';
    clearTimeout(this.paTimer); Speech.stop();
    this.setPaused(false);
    this.input.enabled = false;
    show('hud', false); show('ghatUI', false); show('results', false); show('sunk', false);
    show('menu', true);
    this.hud.clearMessages();
    this.setupRun();
    this.renderMenu();
    Sound.set({ engine: 0.1, water: 0.3, crowd: 0.4, rpm: 0.1 });
    Sound.near({});
  }

  renderMenu() {
    this.hud.menu({
      bank: save.bank, best: save.best[this.leg.id] || 0, launchIdx: this.launchIdx, route: this.routeId, unlocked: (save.unlocked || []).concat(this.routeId),
      controls: save.controls, quality: this.quality, mute: save.mute, weather: save.weather || 'auto', fps: !!save.fps, autoQ: save.autoQ !== false
    });
    document.querySelectorAll('#routes .route').forEach((b) => { b.onclick = () => this.pickRoute(b.dataset.route); });
  }

  startGhat() {
    Sound.init();
    this.state = 'ghat';
    show('menu', false); show('ghatUI', true); show('hud', false);
    const R = this.R, spec = this.player.spec, leg = this.leg;
    const f = $('gFare'); f.min = leg.fareMin; f.max = leg.fareMax; f.value = R.fare;
    const l = $('gLimit'); l.min = 0; l.max = spec.capacity * 2; l.value = R.limit;
    this.hud.gToast(t(leg.text.calls[0]));
    // the date, the season and the morning's forecast
    const P = R.wxPlan;
    $('gWx').textContent = t('fc_line', { d: num(dayOfMonth(P.doy)), m: t('mo_' + monthOf(P.doy)), s: t('s_' + P.season), f: t(P.forecast) });
    Sound.horn(true);
  }

  depart() {
    if (this.state !== 'ghat') return;
    const R = this.R, p = this.player, spec = p.spec;
    this.state = 'voyage';
    R.departMin = R.mins;
    // the weather on the river is timed from when she actually casts off, early or late
    shiftWeather(R.wxPlan, R.mins - R.sched);
    R.boarded = Math.floor(R.boarded);
    R.lf = R.boarded / spec.capacity;
    p.setLoad(R.lf);
    this.pMesh.userData.setLoad(R.lf);
    show('ghatUI', false); show('hud', true);
    show('steerBtns', this.input.mode === 'buttons');
    show('wheel', this.input.mode === 'wheel');
    this.camYaw = 0; this.camPitch = 0; this.camZoom = 0;
    this.hud.clearCache();
    this.hud.setupRoll(p.capsizeAngle());
    this.input.reset();
    // the launch is parked nose-first: the player backs her out and turns her downstream by hand
    this.input.enabled = true;
    p.throttle = 0; p.v = 0;
    R.undockStage = 1;
    R.berthX = p.x; R.berthS = p.s;
    Sound.horn(true);
    // the people on the pontoon wave you off, and a launch or two lying alongside answers your horn
    this.fromGhat.userData.life?.wave(25);
    this.ghatHorns(this.moored, p.s);
    R.paT = 22;
    if (R.lf > 1.25 && Math.random() < 0.45) {
      R.fines += 25000;
      this.hud.toast(t('inspector', { m: '৳25,000' }), 'warn', 5, 3);
    } else if (R.lf > 1.05) {
      this.hud.toast(t('tipOver'), '', 5, 2);
    } else {
      this.hud.toast(t('v_backout'), '', 6, 2);
      if (this.input.mode !== 'drag' && !save.lookHint) { save.lookHint = true; persist(); setTimeout(() => this.hud.toast(t('v_look'), '', 6, 1), 6500); }
    }
  }

  throttle(d) {
    if (this.state !== 'voyage' || this.paused) return;
    const was = this.player.throttle;
    this.player.throttle = clamp(this.player.throttle + d, -1, 3);
    // ring the order down to the engine room: stop or slow 1, half 2, full 3, astern 4
    if (this.player.throttle !== was) Sound.bell({ '-1': 4, 0: 1, 1: 1, 2: 2, 3: 3 }[this.player.throttle]);
  }

  // the sounds of the other vessels: the nearest trawler's engine hammering past, the throb of a big
  // vessel's diesel, the water rushing along the hull, and now and then a horn somewhere on the river
  riverSounds(dt) {
    const p = this.player, cam = this.camera, R = this.R;
    const right = this.tmpR || (this.tmpR = new THREE.Vector3());
    right.setFromMatrixColumn(cam.matrixWorld, 0);
    const pan = (x, z) => { const dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz) || 1; return (dx * right.x + dz * right.z) / d; };
    let tr = null, td = 200, big = null, bd = 350;
    for (const v of this.traffic.list) {
      if (v.kind === 'boat') continue;
      const d = Math.hypot(v.x - cam.position.x, -v.s - cam.position.z);
      if (v.kind === 'trawler' && d < td) { td = d; tr = v; }
      if (v.kind === 'bulk' && !v.moored && d < bd) { bd = d; big = v; }
    }
    const fall = (d, r) => Math.pow(Math.max(0, 1 - d / r), 2);
    Sound.near({
      thump: tr ? fall(td, 200) : 0, thumpPan: tr ? pan(tr.x, -tr.s) : 0, beat: tr ? 7.5 + (tr.phase % 1) * 2.5 : 8.5,
      rumble: big ? fall(bd, 350) : 0, rumblePan: big ? pan(big.x, -big.s) : 0,
      wash: Math.min(1, Math.pow(Math.abs(p.v) / 14, 2)) * (this.camMode === 'bridge' ? 0.6 : 1)
    });
    // a horn from somewhere on the river every half minute or so: a bulkhead warning a nouka, a launch
    // far off answering another
    R.farHornT = (R.farHornT ?? 12 + Math.random() * 15) - dt;
    if (R.farHornT <= 0) {
      R.farHornT = 20 + Math.random() * 35;
      const cands = this.traffic.list.filter((v) => v.kind !== 'boat' && !v.moored && Math.abs(v.s - p.s) < 1500);
      const v = cands[Math.floor(Math.random() * cands.length)];
      if (v) Sound.otherHorn(clamp(Math.abs(v.s - p.s) / 1500, 0.1, 1), pan(v.x, -v.s), v.type === 'coaster', Math.random() < 0.4);
    }
    // a vessel that was horned out of the way answers with a short toot
    if (R.answer && (R.answer.t -= dt) <= 0) {
      const v = R.answer.v;
      R.answer = null;
      if (this.traffic.list.includes(v)) Sound.otherHorn(clamp(Math.abs(v.s - p.s) / 900, 0, 0.8), pan(v.x, -v.s), v.type === 'coaster');
    }
  }

  horn() {
    if (this.state !== 'voyage' || this.paused) return;
    if (this.hornCD > 0) return;
    this.hornCD = 1.2;
    Sound.horn();
    const p = this.player;
    const rel = p.heading - this.river.dir(p.s);
    const moved = this.traffic.horn(p.x, p.s, rel);
    // the nearest bulkhead or trawler that was asked to move sometimes answers
    if (!this.R.answer && Math.random() < 0.6) {
      const ans = this.traffic.list.filter((v) => v.horned && v.kind !== 'boat' && v.s > p.s).sort((a, b) => a.s - b.s)[0];
      if (ans) this.R.answer = { v: ans, t: 1.4 + Math.random() * 1.2 };
    }
    if (moved) this.hud.toast(t('w_bulkMove'), 'good', 3, 3);
    else this.hud.toast(t('w_hornFree'), '', 1.6, 0);
  }

  setPaused(on) {
    this.paused = on && (this.state === 'voyage' || this.state === 'ghat');
    Speech.pause(this.paused);
    show('pause', this.paused);
    if (this.paused) { Sound.set({}); Sound.near({}); for (const a of this.azan?.voices || []) a.v.set(0, 0, 1); }
  }

  // ---------------- per-frame ----------------
  // Keep the game smooth on slow phones. Only if it stays clearly slow (under 28 fps for a few seconds) does
  // it step down; very slow (under 18 fps) skips a step. The steps depend on the chosen quality (see qLevels):
  // the water reflection goes first on High, then shadows, then a little resolution, then the glow, then
  // more resolution. When frames are fast again for a while it steps back up. The level it settles on is
  // remembered, so the next trip starts there instead of stuttering while it finds it again.
  // 28, not 30: phones in battery saver run at 30 fps and would otherwise step down on every small dip.
  // Settings can switch it off.
  adapt(raw) {
    if (this.paused || document.hidden || raw > 0.5) { this.adaptT = 0; this.adaptSum = 0; this.adaptN = 0; return; }
    if (this.state !== 'voyage' && this.state !== 'ghat') { this.adaptGrace = 6; return; }
    if (this.noAdapt || save.autoQ === false) { if (this.qLevel) this.setLevel(0); return; }
    // the first seconds of a trip are busy (loading shaders, building the ghat): do not judge them
    if ((this.adaptGrace ?? 6) > 0) {
      this.adaptGrace = (this.adaptGrace ?? 6) - raw;
      // start from the level this phone settled on last time
      const start = Math.min(save.qStart?.[this.quality] || 0, this.qLevels().length - 1);
      if (!this.qStarted) { this.qStarted = true; if (start !== this.qLevel) this.setLevel(start); }
      return;
    }
    this.adaptT = (this.adaptT || 0) + raw; this.adaptSum = (this.adaptSum || 0) + raw; this.adaptN = (this.adaptN || 0) + 1;
    if (this.adaptT < 3) return;
    const fps = this.adaptN / this.adaptSum;
    this.adaptT = this.adaptSum = this.adaptN = 0;
    this.upCD = Math.max(0, (this.upCD || 0) - 3);
    const top = this.qLevels().length - 1;
    if (fps < 28 && this.qLevel < top) {
      // if we had just stepped up and it was too much, stay at this level for a minute
      if (this.justUp) this.upCD = 60;
      this.justUp = false;
      this.fastT = 0;
      this.setLevel(Math.min(top, this.qLevel + (fps < 18 ? 2 : 1)));
      this.rememberLevel();
    } else if (fps > 50) {
      this.fastT = (this.fastT || 0) + 3;
      if (this.fastT >= 9 && this.qLevel > 0 && this.upCD <= 0) { this.fastT = 0; this.justUp = true; this.setLevel(this.qLevel - 1); this.rememberLevel(); }
    } else { this.fastT = 0; this.justUp = false; }
  }

  rememberLevel() {
    save.qStart = { ...(save.qStart || {}), [this.quality]: this.qLevel };
    persist();
  }

  // the steps, from the chosen quality down. Each step must save something on this quality:
  // Low has no shadows, glow or reflection, so it only steps down the resolution.
  qLevels() {
    if (this.quality === 'low') {
      return [
        { res: 1, shadows: false, bloom: false, mirror: false },
        { res: 0.85, shadows: false, bloom: false, mirror: false },
        { res: 0.7, shadows: false, bloom: false, mirror: false }
      ];
    }
    const L = [
      { res: 1, shadows: true, bloom: true, mirror: true },
      // the reflection draws the whole scene a second time: the biggest single saving
      { res: 1, shadows: true, bloom: true, mirror: false },
      { res: 1, shadows: false, bloom: true, mirror: false },
      { res: 0.85, shadows: false, bloom: true, mirror: false },
      { res: 0.85, shadows: false, bloom: false, mirror: false },
      { res: 0.7, shadows: false, bloom: false, mirror: false }
    ];
    return this.mirror ? L : L.slice(1);
  }

  setLevel(i) {
    this.qLevel = i;
    const L = this.qLevels()[i];
    const sh = this.high && L.shadows;
    if (this.sky.sun.castShadow !== sh) { this.sky.sun.castShadow = sh; this.renderer.shadowMap.enabled = sh; }
    if (this.bloom) this.bloom.enabled = L.bloom;
    this.mirrorOn = !!(this.mirror && L.mirror);
    if (!this.mirrorOn) this.water.userData.uniforms.uReflOn.value = 0;
    if (this.resScale !== L.res) { this.resScale = L.res; this.applyRes(); }
  }

  applyRes() {
    this.renderer.setPixelRatio(this.basePR * this.resScale);
    this.resize();
  }

  frame() {
    const now = performance.now();
    this.adaptFn(now - this.last);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.paused) {
      this.clockT += dt;
      this.hornCD = Math.max(0, (this.hornCD || 0) - dt);
      if (this.state === 'ghat') this.updateGhat(dt);
      else if (this.state === 'voyage') this.updateVoyage(dt);
      else if (this.state === 'sinking') this.updateSinking(dt);
      else if (this.state === 'results' || this.state === 'menu') this.updateIdle(dt);
      this.syncMeshes(dt);
      this.updateCamera(dt);
      this.updateWorld(dt);
      this.hud.tick(dt);
    }
    if (this.mirrorOn) this.mirror.render(this.renderer, this.scene, this.camera, this.water);
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    if (!this.shown) { this.shown = true; show('loading', false); }
  }

  adaptFn(ms) {
    const raw = ms / 1000;
    this.adapt(raw);
    if (save.fps) {
      this.fpsN = (this.fpsN || 0) + 1; this.fpsT = (this.fpsT || 0) + raw;
      if (this.fpsT > 0.5) {
        const el = $('fps');
        el.classList.remove('hide');
        el.textContent = `${Math.round(this.fpsN / this.fpsT)} fps · ${t(save.autoQ === false ? 'fpsFixed' : 'fpsAuto')} ${this.qLevel ? this.qLevel + '/' + (this.qLevels().length - 1) : t('fpsFull')}${this.resScale < 1 ? ' · ' + Math.round(this.resScale * 100) + '%' : ''}${this.high && !this.sky.sun.castShadow ? ' · ' + t('fpsNoSh') : ''}${this.mirror && !this.mirrorOn ? ' · ' + t('fpsNoRefl') : ''}`;
        this.fpsN = 0; this.fpsT = 0;
      }
    } else $('fps')?.classList.add('hide');
  }

  updateIdle(dt) {
    // the rival and traffic keep moving gently behind menus; after you dock, the rival carries on to her berth
    if (this.state === 'results' && this.R.rivalLeft) this.stepRival(dt);
    this.traffic.update(dt, this.clockT, this.player, 0.2);
  }

  updateGhat(dt) {
    const R = this.R, leg = this.leg, spec = this.player.spec;
    const dm = dt * GHAT_MIN_PER_SEC;
    R.mins += dm;
    R.fare = +$('gFare').value;
    R.limit = +$('gLimit').value;
    // passengers arrive; more pick the cheaper launch
    const rate = R.mins < R.sched ? (leg.crowd * 0.78) / leg.ghatLead : leg.lateCrowd;
    const arrivals = rate * dm;
    const share = R.rivalLeft ? 0.97 : clamp(0.5 + (R.rivalFare - R.fare) * 0.009, 0.08, 0.92);
    R.pool += arrivals * share;
    if (!R.rivalLeft) R.rpool += arrivals * (1 - share);
    const target = Math.min(R.pool, R.limit);
    if (R.boarded < target) R.boarded = Math.min(target, R.boarded + GANGWAY_RATE * dm);
    if (!R.rivalLeft) R.rboarded = Math.min(R.rpool, this.rival.spec.capacity * 1.15, R.rboarded + GANGWAY_RATE * dm);
    const lf = R.boarded / spec.capacity;
    this.player.setLoad(lf);
    this.pMesh.userData.setLoad(lf);
    this.rMesh.userData.setLoad(R.rboarded / this.rival.spec.capacity);

    // the rival reacts to your fare
    R.fareT -= dt;
    if (R.fareT <= 0 && !R.rivalLeft) {
      R.fareT = 5;
      const name = launchName(this.rival.spec);
      if (R.fare < R.rivalFare - 15 && R.rivalFare > leg.fareMin + 20) {
        R.rivalFare -= 10;
        this.hud.gToast(t('g_priceCut', { name, f: '৳' + R.rivalFare }));
      } else if (R.fare > R.rivalFare + 30 && R.rivalFare < leg.fareBase + 30) {
        R.rivalFare += 10;
        this.hud.gToast(t('g_priceUp', { name, f: '৳' + R.rivalFare }));
      }
    }
    R.shoutT -= dt;
    if (R.shoutT <= 0) { R.shoutT = 6 + Math.random() * 4; if (this.hud.gToastT <= 0) this.hud.gToast(t(leg.text.calls[Math.floor(Math.random() * leg.text.calls.length)])); }
    this.updateRivalDeparture();
    this.stepRival(dt);
    this.traffic.update(dt, this.clockT, this.player, 0.2);
    this.boardingStreams(dt);

    this.hud.ghat({
      title: leg.text.ghat, mins: R.mins, sched: R.sched, fare: R.fare, rivalFare: R.rivalFare, rivalName: launchName(this.rival.spec), rivalLeft: R.rivalLeft,
      limit: R.limit, boarded: R.boarded, cap: spec.capacity, waiting: R.pool - R.boarded
    });
    this.updateWind();
    for (const [k] of weatherNotes(R.wxPlan, R.mins, R.wx)) this.hud.gToast(t(k));
    Sound.set({ engine: 0.2, rpm: 0.1, water: 0.3, crowd: 1 - R.wx.rain * 0.5, wind: this.windSound(0.1), rain: R.wx.rain });
  }

  // the wind: the season's breeze with slow gusts, hushed before a squall, and the squall or shower's own
  // wind on top. R.storm (0..1) is the squall's strength, for the waves and the launch's slamming.
  // passengers walking over the gangway and along the pontoon to your bow and to the rival's, one figure
  // for every few who board, now and then a porter with a trunk on his head
  boardingStreams(dt) {
    const R = this.R, life = this.fromGhat.userData.life;
    if (!life) return;
    const B = this.boardingS || (this.boardingS = { p: R.boarded, r: R.rboarded, ap: 0, ar: 0, tp: 0, tr: 0 });
    if (B.run !== R) Object.assign(B, { run: R, p: R.boarded, r: R.rboarded, ap: 0, ar: 0 });
    B.ap += R.boarded - B.p; B.ar += R.rboarded - B.r;
    B.p = R.boarded; B.r = R.rboarded;
    B.tp -= dt; B.tr -= dt;
    const per = this.quality === 'low' ? 5 : 3;
    const lz = (s) => -(s - this.fromS);
    if (B.ap >= per && B.tp <= 0) { B.ap -= per; B.tp = 0.45; life.board(lz(40), { porter: Math.random() < 0.15, deckY: 2.2 }); }
    if (!R.rivalLeft && B.ar >= per && B.tr <= 0) { B.ar -= per; B.tr = 0.45; life.board(lz(150), { porter: Math.random() < 0.15, deckY: 2.2 }); }
    B.ap = Math.min(B.ap, per * 4); B.ar = Math.min(B.ar, per * 4);
  }

  // one or two of the launches lying at a ghat sound their horns, a moment apart
  ghatHorns(list, s) {
    const near = (list || []).filter((m) => m && Math.abs(-m.position.z - s) < 260).sort(() => Math.random() - 0.5).slice(0, 2);
    // no launch lying close: one somewhere along the ghat answers instead
    if (!near.length) { setTimeout(() => { if (this.state === 'voyage' || this.state === 'results') Sound.otherHorn(0.45, (Math.random() - 0.5), false, true); }, 2200); return; }
    near.forEach((m, i) => setTimeout(() => {
      if (this.state !== 'voyage' && this.state !== 'results') return;
      const cam = this.camera, right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      const dx = m.position.x - cam.position.x, dz = m.position.z - cam.position.z, d = Math.hypot(dx, dz) || 1;
      Sound.otherHorn(clamp(d / 600, 0.05, 0.8), (dx * right.x + dz * right.z) / d, false, i === 0);
    }, 1800 + i * 1500 + Math.random() * 900));
  }

  // the supervisor's announcements over the launch's loudspeaker: a chime, then the announcement spoken in
  // Bangla by the device's Bangla voice (core/speech.js), with the words on screen in the game's language.
  // It waits while a more urgent message is on screen, so it is not lost under it.
  // vars(lang) gives the names to fill in, in that language.
  // file: the name of a recording to play instead, if there is one (public/audio/pa/<file>.mp3)
  announce(key, vars = () => ({}), pri = 1, file = key) {
    if (this.hud.toastT > 0 && pri < this.hud.toastPri) return false;
    Sound.pa();
    const spoken = announceText(key, 'bn', vars('bn'));
    clearTimeout(this.paTimer);
    this.paTimer = setTimeout(() => { if (!this.paused && (this.state === 'voyage' || this.state === 'results')) Speech.sayOr(file, spoken); }, 1500);
    const shown = announceText(key, getLang(), vars(getLang()), true);
    this.hud.toast('📢 ' + shown, '', clamp(shown.length / 12, 5, 8), pri);
    return true;
  }

  // a place as a file name: 'ILISHA, BHOLA' -> 'ilisha-bhola'
  slug(g) { return g.en.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, ''); }

  placeName(g, lang = getLang()) {
    if (lang === 'bn') return g.bn;
    return g.en.toLowerCase().replace(/(^|[\s,(])\S/g, (c) => c.toUpperCase());
  }

  updateAnnouncements(dt) {
    const R = this.R, p = this.player;
    if (this.undock || R.docked) return;
    const to = (l) => ({ to: this.placeName(this.leg.dest, l), launch: (l === 'bn' ? p.spec.bn : p.spec.name).replace(/[.-]/g, ' ') });
    R.paCD = Math.max(0, (R.paCD || 0) - dt);
    // once she is under way: welcome aboard, where she is bound, mind your bags and your children
    if (R.paT > 0 && (R.paT -= dt) <= 0 && !this.announce('depart', to, 1, 'depart-' + this.slug(this.leg.dest))) R.paT = 1;
    // a seller comes round with tea a little later
    if (!R.teaSaid && R.departMin !== undefined && R.mins - R.departMin > 25) { R.teaSaid = true; this.hud.toast(t('pa_tea'), '', 4, 0); }
    if (!R.paNight && this.sky.night > 0.6 && R.mins - (R.departMin ?? R.mins) > 15 && R.paCD <= 0 && this.announce('night')) { R.paNight = true; R.paCD = 25; }
    // passing a ghat where this launch does not stop
    for (const st of this.stopGhats) {
      if (st.said || st.s - p.s > 700 || st.s - p.s < 0 || R.paCD > 0) continue;
      if (this.announce('pass', (l) => ({ name: this.placeName(st.def, l) }), 1, 'pass-' + this.slug(st.def))) { st.said = true; R.paCD = 25; }
    }
    // coming in: get your things together
    if (!R.paArrive && this.dockBerth.s - p.s < 1600 && this.announce('arrive', to, 2, 'arrive-' + this.slug(this.leg.dest))) { R.paArrive = true; R.paCD = 20; }
    // rolling hard with a crowd on board
    if (R.lf > 0.9 && Math.abs(p.roll) / p.capsizeAngle() > 0.5 && R.paCD <= 0 && !(R.paRollCD > 0) && this.announce('roll', undefined, 3)) { R.paRollCD = 45; R.paCD = 8; }
    R.paRollCD = Math.max(0, (R.paRollCD || 0) - dt);
  }

  updateWind() {
    const R = this.R, w = R.wx;
    const gust = 1 + 0.25 * Math.sin(this.clockT * 0.31) + 0.15 * Math.sin(this.clockT * 1.07);
    const base = R.windV * gust * (1 - w.calm * 0.85) * (w.fog > 0.3 ? 0.4 : 1);
    const sq = w.wind * (1 + 0.25 * Math.sin(this.clockT * 0.9) + 0.12 * Math.sin(this.clockT * 2.7));
    R.windX = Math.sin(R.windA) * base + Math.sin(w.windDir) * sq;
    R.windZ = Math.cos(R.windA) * base + Math.cos(w.windDir) * sq;
    R.storm = w.storm;
    this.river.stormK = w.storm + R.wxPlan.rough + (w.wind > 6 ? (w.wind - 6) / 40 : 0);
  }
  windSound(base) { return base + Math.min(1, Math.hypot(this.R.windX, this.R.windZ) / 18) * 0.7; }

  updateRivalDeparture() {
    const R = this.R;
    if (!R.rivalLeft && R.mins >= R.rivalDepart) {
      R.rivalLeft = true;
      this.ai.mode = 'undock';
      this.rivalUndock = new Undock(this.rival, this.river);
      this.rival.setLoad(R.rboarded / this.rival.spec.capacity);
      this.rival.throttle = 2;
      const msg = t('g_rivalLeft', { name: launchName(this.rival.spec) });
      if (this.state === 'ghat') this.hud.gToast(msg); else this.hud.toast(msg, '', 3, 1);
    }
  }

  stepRival(dt) {
    if (this.ai.mode === 'undock') {
      if (this.rivalUndock.update(dt, (poses, starting) => this.rivalPathClear(poses, starting))) { this.ai.mode = 'race'; this.rival.throttle = 2; }
      return;
    }
    const steer = this.ai.update(dt, this.traffic, this.player);
    if (this.ai.mode === 'race') {
      const w = this.river.waves(this.rival.s);
      const rc = this.river.current(this.rival.s, this.rival.x), rd = this.river.dir(this.rival.s);
      this.rival.update(dt, steer, { speedMul: this.ai.speedMul || 1, rollForce: w * 0.04 * Math.sin(this.clockT * 0.9 + 2), currentX: Math.sin(rd) * rc, currentZ: -Math.cos(rd) * rc });
      this.rival.roll = clamp(this.rival.roll, -0.15, 0.15);
      this.collideRival(dt);
    }
  }

  // Is the water the rival is about to move through free of the player's launch, now and where she
  // will be in the next few seconds? (Used while the rival backs out of her berth and swings round.)
  rivalPathClear(poses, starting) {
    const p = this.player, b = this.rival;
    if (this.state !== 'voyage') return true;
    // Before letting go, she lets a launch that is under way go past first: the vessel leaving a berth
    // gives way to the one in the channel. That covers the player backing out of her own berth, swinging
    // round, or coming down from upstream in time to meet her while she is still across the channel.
    if (starting) {
      const ds = b.s - p.s;
      const ud = this.rivalUndock, busy = ud ? ud.T1 + ud.T2 : 60;
      const eta = ds / Math.max(1, p.v * Math.cos(p.heading - this.river.dir(p.s)));
      const underWay = Math.abs(p.v) > 0.8 || Math.abs(p.yawRate) > 0.02 || p.throttle !== 0;
      if (underWay && ds > -b.len - 20 && (ds < 160 || eta < busy)) { this.rivalWaitFrom = this.clockT; return false; }
      // the player has stopped out in the channel just upstream: she will move any moment, so wait for her
      // (for a while: if she just sits there, the rival goes, and it is up to the player to keep clear)
      const R = this.R, offBerth = R && Math.hypot(p.x - R.berthX, p.s - R.berthS) > 15;
      if (offBerth && ds > -b.len - 20 && ds < 260) {
        if (this.rivalWaitFrom == null) this.rivalWaitFrom = this.clockT;
        if (this.clockT - this.rivalWaitFrom < 45) return false;
      }
    }
    const vx = p.fwdX * p.v + Math.cos(p.heading) * p.side, vz = p.fwdZ * p.v + Math.sin(p.heading) * p.side;
    const pc = [];
    for (const T of [0, 2, 4, 6]) for (const c of p.circles()) pc.push({ x: c.x + vx * T, z: c.z + vz * T, r: c.r });
    const save = { x: b.x, s: b.s, h: b.heading };
    let clear = true;
    for (const q of poses) {
      b.x = q.x; b.s = q.s; b.heading = q.h;
      if (b.circles().some((a) => pc.some((c) => Math.hypot(a.x - c.x, a.z - c.z) < a.r + c.r + 10))) { clear = false; break; }
    }
    b.x = save.x; b.s = save.s; b.heading = save.h;
    return clear;
  }

  // The rival is solid too: it cannot pass through banks, bridge piers, landings, sandbanks or other boats.
  collideRival(dt) {
    const b = this.rival, river = this.river;
    const circles = b.circles();
    let slow = 0;
    for (const c of circles) {
      // banks
      const s = -c.z, lat = c.x - river.center(s);
      const pen = Math.abs(lat) + c.r / Math.cos(river.dir(s)) - (river.width(s) / 2 - 3);
      if (pen > 0) { b.x -= Math.sign(lat) * pen; slow = Math.max(slow, 0.6); }
      // ghat pontoons
      const ph = pontoonPush(this.ghats, c.x, c.z, c.r);
      if (ph) { b.x += ph.nx * ph.pen; b.s -= ph.nz * ph.pen; slow = Math.max(slow, 1.2); }
      // piers, jetties and moored launches
      for (const o of this.obstacles) {
        if (Math.abs(o.s - s) > 40) continue;
        const dx = c.x - o.x, dz = c.z + o.s, d = Math.hypot(dx, dz), min = c.r + o.r;
        if (d >= min || d < 0.001) continue;
        b.x += (dx / d) * (min - d);
        b.s -= (dz / d) * (min - d);
        slow = Math.max(slow, 1.2);
      }
    }
    // the player's launch: if the rival runs into her, the rival is stopped, not the player shoved along
    {
      const pcs = this.player.circles();
      for (const a of b.circles()) for (const c of pcs) {
        const dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz), min = a.r + c.r;
        if (d >= min || d < 0.001) continue;
        b.x += (dx / d) * (min - d);
        b.s -= (dz / d) * (min - d);
        slow = Math.max(slow, 2.5);
      }
    }
    // sandbanks: run aground, like the player
    const bow = circles[circles.length - 1];
    if (river.charDepth(bow.x, -bow.z).v > 1) slow = Math.max(slow, 2);
    // traffic: the smaller vessel is shoved aside, the rival slows down
    for (const v of this.traffic.list) {
      if (Math.abs(v.s - b.s) > b.len + v.len) continue;
      const vc = this.traffic.circles(v);
      let hit = false;
      for (const a of circles) {
        for (const c of vc) {
          const dx = a.x - c.x, dz = a.z - c.z, d = Math.hypot(dx, dz), min = a.r + c.r;
          if (d >= min || d < 0.001) continue;
          const push = min - d;
          const k = v.kind === 'boat' ? 0.15 : v.kind === 'bulk' ? 0.9 : 0.5;    // how much of the overlap the rival takes (a heavy bulk carrier barely gives way)
          b.x += (dx / d) * push * k;
          b.s -= (dz / d) * push * k;
          const away = v.x > a.x ? 1 : -1;
          v.off += away * push * (1 - k);
          v.targetOff = v.off + away * 30;
          v.horned = true;
          hit = true;
        }
      }
      if (hit) slow = Math.max(slow, v.kind === 'boat' ? 0.4 : 1.4);
    }
    if (slow) b.v *= Math.max(0, 1 - slow * dt);
  }

  envFor(p) {
    const river = this.river, tt = this.clockT;
    const w = river.waves(p.s);
    const waveDir = river.dir(p.s) + 0.9;
    const beamOn = 0.35 + 0.65 * Math.abs(Math.sin(p.heading - waveDir));
    let rollForce = w * beamOn * (0.06 * Math.sin(tt * 0.83) + 0.035 * Math.sin(tt * 1.37 + 1.3) + 0.02 * Math.sin(tt * 2.9));
    // in a storm, driving hard into the steep waves makes her slam and lurch: slowing down helps
    const st = (this.R && p === this.player) ? this.R.storm || 0 : 0;
    if (st > 0) rollForce *= 1 + st * Math.max(0, Math.abs(p.v) - 5) / 14;
    // the rival's wash when it passes close
    const r = this.rival;
    const ds = r.s - p.s, dx = r.x - p.x;
    if (Math.abs(ds) < p.len && Math.abs(dx) < 50 && Math.abs(r.v) > 5) rollForce += -Math.sign(dx) * 0.05 * (1 - Math.abs(dx) / 50);
    // the wake of a big vessel that has gone by: a short train of waves that rocks and pitches her as it
    // arrives (strongest just astern of the vessel and close to it), then dies away
    let wakePitch = 0;
    if (p === this.player && this.traffic) {
      for (const v of this.traffic.list) {
        if (v.kind === 'boat' || v.moored) continue;
        const sp = v.v * (v.ease ?? 1) * (v.cross ? 0.15 : 1);
        if (sp < 2.5) continue;
        const behind = (p.s - v.s) * v.dir, dx = p.x - v.x;
        if (behind < -v.len * 0.3 || behind > 260 || Math.abs(dx) > 90) continue;
        // the wake arms spread at about 20 degrees either side of the track
        const arm = Math.abs(Math.abs(dx) - Math.max(0, behind) * 0.36);
        const k = Math.max(0, 1 - arm / 30) * Math.max(0, 1 - behind / 260) * Math.min(1, sp / 6) * (v.type === 'coaster' ? 1.4 : 1);
        if (k <= 0) continue;
        rollForce += -Math.sign(dx || 1) * 0.045 * k * Math.sin(tt * 2.4 + v.phase);
        wakePitch += 0.012 * k * Math.sin(tt * 2.1 + v.phase);
      }
    }
    // the current carries her downstream; the wind pushes her high sides sideways (most when she is slow)
    const c = river.current(p.s, p.x), d = river.dir(p.s);
    const env = { rollForce, pitch: w * 0.02 * Math.sin(tt * 1.1) + wakePitch, drag: this.drag || 0, currentX: Math.sin(d) * c, currentZ: -Math.cos(d) * c };
    if (this.R) {
      const cross = this.R.windX * Math.cos(p.heading) + this.R.windZ * Math.sin(p.heading);
      env.pushSide = cross * 0.045 / (1 + Math.abs(p.v) / 6);
      env.rollForce += cross * 0.0025;
    }
    return env;
  }

  updateVoyage(dt) {
    const R = this.R, p = this.player, river = this.river, spec = p.spec;
    R.mins += dt * (this.leg.minPerSec ?? RIVER_MIN_PER_SEC);
    this.input.update(dt);
    this.updateWind();
    this.updateRivalDeparture();

    if (this.undock) {
      if (this.undock.update(dt)) {
        this.undock = null;
        this.input.reset();
        this.input.enabled = true;
        p.throttle = 1;
        this.hud.toast(t('v_go'), 'good', 4, 2);
      }
    } else {
      p.update(dt, this.input.steer, this.envFor(p));
      this.drag = 0;
      this.collide(dt);
    }
    // coaching while the player backs out of the berth
    if (R.undockStage === 1 && Math.hypot(p.x - R.berthX, p.s - R.berthS) > p.len + 22) {
      R.undockStage = 2;
      const rel = Math.atan2(Math.sin(river.dir(p.s) - p.heading), Math.cos(river.dir(p.s) - p.heading));
      this.hud.toast(t('v_clear', { d: t(rel > 0 ? 'dir_R' : 'dir_L') }), 'good', 6, 2);
    } else if (R.undockStage === 2 && Math.abs(Math.atan2(Math.sin(p.heading - river.dir(p.s)), Math.cos(p.heading - river.dir(p.s)))) < 0.45 && p.v > 0.5) {
      R.undockStage = 3;
      this.hud.toast(t('v_go'), 'good', 4, 2);
    }
    this.updateAnnouncements(dt);
    this.stepRival(dt);
    if (this.ai.docked && !R.rivalDocked) {
      R.rivalDocked = true;
      this.ropes.throwFrom(this.rMesh, this.rival, this.ai.berth, this.sideB);
      if (!R.docked) { R.rivalFirst = true; this.hud.toast(t('w_rivalDocked', { name: launchName(this.rival.spec) }), '', 3.5, 1); }
    }
    this.traffic.update(dt, this.clockT, p, river.waves(p.s));

    // the bulkhead that comes down your lane
    if (!R.headOnDone && p.s > this.leg.headOnAt * river.L) {
      R.headOnDone = true;
      const off = p.x - river.center(p.s + 620);
      R.headOn = this.traffic.spawn('bulk', p.s + 620, { dir: -1, v: 5.5, off, headOn: true });
      this.hud.toast(t('w_bulk'), 'warn', 4.5, 3);
      Sound.horn();
    }
    const ho = R.headOn;
    const hornUrgent = ho && !ho.horned && this.traffic.list.includes(ho) && ho.s - p.s > 0 && ho.s - p.s < 600;

    // roll and comfort
    const cap = p.capsizeAngle();
    const frac = Math.abs(p.roll) / cap;
    R.maxRoll = Math.max(R.maxRoll, Math.abs(p.roll));
    if (frac > 0.45) R.comfort -= (frac - 0.45) * 22 * dt;
    if (R.lf > 1) R.comfort -= (R.lf - 1) * 0.5 * dt;
    R.comfort = clamp(R.comfort, 0, 100);
    R.rollSaid = Math.max(0, R.rollSaid - dt);
    if (frac > 0.8 && R.rollSaid <= 0) { this.hud.toast(t('w_capsize'), 'warn', 2.5, 4); R.rollSaid = 3; }
    else if (frac > 0.55 && R.rollSaid <= 0) { this.hud.toast(t('w_roll'), 'warn', 2.5, 3); R.rollSaid = 4; }
    if (frac > 0.62 && R.lf > 1.1 && !R.panicSaid) { R.panicSaid = true; setTimeout(() => this.state === 'voyage' && this.hud.toast(t('w_panic'), 'warn', 2.5, 2), 1500); }
    Sound.alarm(frac > 0.55 ? frac : R.hull < 25 ? 0.5 : 0, dt);
    if (frac >= 1) { this.startSinking('roll'); return; }
    if (R.hull <= 0) { this.startSinking('hull'); return; }
    if (R.hull < 25 && !R.leakSaid) { R.leakSaid = true; this.hud.toast(t('w_leak'), 'warn', 4, 4); }

    // places along the way
    const zone = river.zone(p.s);
    if (zone !== R.zone) {
      const msg = this.leg.zones.find((z) => z[1] === zone)?.[2];
      if (R.zone && msg) this.hud.toast(t(msg), '', 4, 1);
      R.zone = zone;
    }
    // title cards for towns, bridges and landmarks as they come into view
    while (R.eventI < this.events.length && p.s > this.events[R.eventI].s - 150) {
      const e = this.events[R.eventI++];
      if (p.s < e.s + 200 && !e.quiet) this.hud.title(e);
      if (!e.big) R.placeName = e;
    }
    // warn before each bridge
    for (const b of this.bridges) {
      const ahead = b.s - p.s;
      if (ahead > 0 && ahead < 300 && !R['br' + b.s]) {
        R['br' + b.s] = true;
        this.hud.toast(t('w_bridge', { name: getLang() === 'bn' ? b.def.bn : b.def.en }), '', 4.5, 2);
      }
    }
    if (!this.leg.night && !R.sunsetSaid && this.sky.night > 0.3) { R.sunsetSaid = true; this.hud.toast(t('w_sunset'), '', 3.5, 1); }
    // a night leg: first light before you reach the ghat
    if (this.leg.night && !R.dawnSaid && this.sky.night < 0.5) { R.dawnSaid = true; this.hud.toast(t('w_dawn'), 'good', 3.5, 1); }
    // the weather's news: a squall coming, the gust front, rain, fog, the rainbow after
    for (const [k, kind] of weatherNotes(R.wxPlan, R.mins, R.wx)) this.hud.toast(t(k), kind, kind === 'warn' ? 6 : 4.5, kind === 'warn' ? 3 : 1);

    // rival position messages
    const lead = p.s - this.rival.s;
    const sign = lead > 25 ? 1 : lead < -25 ? -1 : R.aheadSign;
    if (R.rivalLeft && sign !== R.aheadSign && R.aheadSign !== 0 && !this.ai.docked) {
      const name = launchName(this.rival.spec);
      this.hud.toast(sign > 0 ? t('w_youPass', { name }) : t('w_rivalPass', { name }), sign > 0 ? 'good' : '', 2.5, 1);
    }
    R.aheadSign = sign;

    // wrong way
    let rel = p.heading - river.dir(p.s);
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    R.wrongCD = Math.max(0, R.wrongCD - dt);
    if (Math.abs(rel) > 2 && p.v > 2 && R.wrongCD <= 0) { this.hud.toast(t('w_wrongWay'), 'warn', 2.5, 2); R.wrongCD = 6; }

    this.updateDocking(dt);
    if (this.state !== 'voyage') return;

    R.fuel += FUEL_POWER[p.throttle] * FUEL_RATE * (spec.len / 75) * dt;

    this.hud.river({
      zone, place: R.placeName, toName: 'p_' + this.leg.to, km: Math.max(0, (this.dockBerth.s - p.s) / this.dockBerth.s * this.leg.km).toFixed(1),   // the real length of the trip
      mins: R.mins, due: R.due, me: clamp(p.s / this.dockBerth.s, 0, 1), riv: clamp(this.rival.s / this.dockBerth.s, 0, 1),
      roll: p.roll, pax: R.boarded, cap: spec.capacity, comfort: R.comfort, hull: R.hull, speed: p.v, throttle: p.throttle, hornUrgent,
      windRel: Math.atan2(R.windX, -R.windZ) - p.heading, windKmh: Math.hypot(R.windX, R.windZ) * 3.6
    });
    Sound.set({ engine: 0.45 + Math.abs(p.throttle) * 0.15, rpm: Math.abs(p.throttle) / 3, water: 0.35 + Math.abs(p.v) / 30, crowd: 0.08 + (frac > 0.6 ? 0.5 : 0) + R.storm * 0.3, wind: this.windSound(river.waves(p.s) * 0.6), rain: R.wx.rain });
    this.riverSounds(dt);
  }

  updateDocking(dt) {
    const R = this.R, p = this.player, B = this.dockBerth;
    const toGo = B.s - p.s;
    if (toGo < 1400 && !R.currentSaid) { R.currentSaid = true; this.hud.toast(t(this.leg.text.current), '', 6, 2); }
    if (toGo < 650 && !R.dockSaid) { R.dockSaid = true; this.hud.toast(t(this.leg.text.dock), '', 5, 2); }
    this.marker.visible = toGo < 900 && !R.docked;
    if (this.marker.visible) {
      // a rectangle on the water the size of the launch
      this.marker.position.set(B.x, 0.25, -B.s);
      this.marker.scale.set(p.beam * 0.75, p.len * 0.72, 1);
      this.marker.rotation.z = -B.h;
      this.marker.material.opacity = 0.5 + Math.sin(this.clockT * 4) * 0.3;
    }
    const dx = p.x - B.x, ds = p.s - B.s;
    let dh = p.heading - B.h;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    const inZone = Math.abs(dx) < 9 && Math.abs(ds) < 18;
    if (inZone && Math.abs(dh) < 0.3) {
      if (Math.abs(p.v) < 2.4) {
        R.dockHold += dt;
        if (R.dockHold < 0.1) { this.hud.toast(t('w_docking'), 'good', 2, 2); this.ropes.throwFrom(this.pMesh, p, B, this.sideB); }
        if (R.dockHold > 1.2 && !R.ropesSaid) { R.ropesSaid = true; this.hud.toast(t('w_ropes'), 'good', 2.5, 2); }
        // the ropes hold her against the current
        p.v *= Math.max(0, 1 - dt * 1.5); p.side *= Math.max(0, 1 - dt * 2);
        p.s += (B.s - p.s) * Math.min(1, dt * 0.6);
        // the crew pull her in
        p.x += (B.x - p.x) * Math.min(1, dt * 0.8);
        p.heading += (B.h - p.heading) * Math.min(1, dt * 0.8);
        if (R.dockHold > 2.4) this.finishRun();
      } else {
        if (R.dockHold > 0) this.ropes.release(p);
        R.dockHold = 0;
        if (!R.slowSaid) { R.slowSaid = true; this.hud.toast(t('w_dockSlow'), 'warn', 2, 2); setTimeout(() => { if (this.R) this.R.slowSaid = false; }, 3000); }
      }
    } else { if (R.dockHold > 0) { this.ropes.release(p); R.ropesSaid = false; } R.dockHold = 0; }
    if (ds > 160 && !R.passedSaid) { R.passedSaid = true; this.hud.toast(t('w_passed'), 'warn', 4, 2); }
    if (ds < 100) R.passedSaid = false;
  }

  // banks, pontoons, chars, traffic and the rival
  collide(dt) {
    const R = this.R, p = this.player, river = this.river;
    R.bankCD = Math.max(0, R.bankCD - dt);
    R.groundCD = Math.max(0, R.groundCD - dt);
    const circles = p.circles();
    R.wallTouchNow = false;
    // banks and pontoons
    const hitWall = (sgn, rel, pontoon, impactIn) => {
      const impact = impactIn ?? Math.max(0, sgn * Math.sin(rel) * p.v + Math.abs(p.side) * 0.5);
      // a fresh knock does damage; leaning against the bank or the pontoon afterwards only scrapes
      const fresh = this.clockT - (R.wallTouch ?? -9) > 0.6;
      R.wallTouchNow = true;
      if (impact > 1.6 && R.bankCD <= 0 && fresh) {
        R.bankCD = 2;
        R.hull -= Math.min(MAX_HIT.bank, impact * 2.2);
        R.comfort -= impact * 2;
        p.kick += -sgn * impact * 0.015;
        Sound.crash(impact / 6);
        this.hud.toast(t(pontoon ? 'w_hardDock' : 'w_bank'), 'warn', 2.5, 3);
      }
      // scraping slows the launch a little; a real impact slows it a lot
      this.drag = Math.max(this.drag, impact > 1.6 ? 1.2 : 0.25);
      p.yawRate *= 0.95;
    };
    const v3 = this.tmpV || (this.tmpV = new THREE.Vector3());
    for (const c of circles) {
      // beside a pontoon the bank behind it is out of reach: only the pontoon itself counts there
      let atPontoon = 0;
      for (const gh of this.ghats) {
        v3.set(c.x, 0, c.z);
        gh.g.worldToLocal(v3);
        if (Math.abs(v3.z) <= gh.len / 2 + c.r) atPontoon = gh.side;
      }
      // pontoons are solid boxes: her side, her bow or her stern can touch the face or either end
      const ph = pontoonPush(this.ghats, c.x, c.z, c.r);
      if (ph) {
        p.x += ph.nx * ph.pen;
        p.s -= ph.nz * ph.pen;
        // speed into the pontoon (sliding along its face is only a scrape)
        const impact = Math.max(0, -(p.fwdX * ph.nx + p.fwdZ * ph.nz) * p.v) + Math.abs(p.side) * 0.5;
        // which way she is knocked: the push in her own starboard direction
        const st = ph.nx * Math.cos(p.heading) + ph.nz * Math.sin(p.heading);
        hitWall(-Math.sign(st) || 1, 0, true, impact);
      }
      // banks
      const s = -c.z;
      const lat = c.x - river.center(s);
      const sgn = Math.sign(lat);
      if (atPontoon && sgn === atPontoon) continue;
      const cosT = Math.cos(river.dir(s));
      const pen = Math.abs(lat) + c.r / cosT - (river.width(s) / 2 - 3);
      if (pen > 0) {
        p.x -= sgn * pen;
        hitWall(sgn, p.heading - river.dir(s), false);
      }
    }
    // chars: the bow and the middle of the hull
    const bow = circles[circles.length - 1], mid = circles[2];
    let ground = 0;
    for (const c of [bow, mid]) {
      const cd = river.charDepth(c.x, -c.z);
      if (cd.v > 1) ground = Math.max(ground, cd.v);
      else if (cd.v > 0.2 && !R.shallowSaid[cd.hit.c.s]) { R.shallowSaid[cd.hit.c.s] = true; this.hud.toast(t('w_shallow'), 'warn', 2.5, 2); }
    }
    if (ground) {
      if (p.v > 0) {
        if (R.groundCD <= 0 && p.v > 2) {
          R.groundCD = 4;
          R.hull -= p.v * 1.3;
          R.comfort -= 6 + p.v;
          p.kick += 0.05;
          Sound.crash(0.6);
          this.hud.toast(t('w_ground'), 'warn', 4, 3);
        }
        p.v = Math.max(0, p.v - 9 * dt * ground);
        p.yawRate *= 0.85;
      }
    }
    if (R.wallTouchNow) R.wallTouch = this.clockT;
    // bridge piers and landing stages
    R.pierCD = Math.max(0, R.pierCD - dt);
    let touching = false;
    const freshPier = this.clockT - (R.pierTouch ?? -9) > 0.6;
    for (const o of this.obstacles) {
      if (Math.abs(o.s - p.s) > p.len) continue;
      for (const c of circles) {
        const dx = c.x - o.x, dz = c.z + o.s, d = Math.hypot(dx, dz), min = c.r + o.r;
        if (d >= min || d < 0.001) continue;
        const nx = dx / d, nz = dz / d;
        p.x += nx * (min - d);
        p.s -= nz * (min - d);
        touching = true;
        // how hard we ran into it: speed along the line into the obstacle
        const impact = Math.max(0, -(p.fwdX * nx + p.fwdZ * nz) * p.v) + Math.abs(p.side) * 0.5;
        this.drag = Math.max(this.drag, impact > 1.6 ? 1.4 : 0.3);
        // only a fresh knock does damage: pushing on against it (engine still ahead) just grinds to a stop
        if (!freshPier) { if (impact > 1) p.v *= Math.max(0, 1 - 4 * dt); break; }
        if (impact > 1.6 && R.pierCD <= 0) {
          R.pierCD = 2;
          R.hull -= Math.min(MAX_HIT.pier, impact * 2.2);
          R.comfort -= impact * 2.5;
          p.kick += (nx * Math.cos(p.heading) + nz * Math.sin(p.heading)) * impact * 0.02;
          p.v *= 0.4;
          Sound.crash(impact / 6);
          this.hud.toast(t(o.pier ? 'w_pier' : o.launch ? 'w_hitMoored' : 'w_obstacle'), 'warn', 3, 3);
        }
        break;
      }
    }
    if (touching) R.pierTouch = this.clockT;
    // other vessels
    // push the player clear of another hull: the deepest overlap first, a few passes so that
    // a hull touching along its length (alongside, or lying across her) is fully cleared
    const hitWith = (circlesB, kind, onHit) => {
      let hitN = null;
      for (let pass = 0; pass < 4; pass++) {
        let best = null;
        for (const a of p.circles()) for (const b of circlesB) {
          const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz), min = a.r + b.r;
          if (d < min && d > 0.001 && (!best || min - d > best.pen)) best = { nx: dx / d, nz: dz / d, pen: min - d };
        }
        if (!best) break;
        p.x += best.nx * best.pen;
        p.s -= best.nz * best.pen;
        hitN ||= best;
      }
      if (hitN) onHit(hitN.nx, hitN.nz);
      return !!hitN;
    };
    // running over a fishing net cuts it: the fishermen want paying for it (the rival's cuts are her own affair)
    if (Math.abs(p.v) > 0.5 && this.fishing.cutBy(p.circles(), p.s)) {
      R.netsCut++;
      R.fines += NET_FINE;
      this.hud.toast(t('w_netCut', { fine: money(NET_FINE) }), 'warn', 4, 3);
    }
    this.fishing.cutBy(this.rival.circles(), this.rival.s, false);
    for (const v of this.traffic.list) {
      if (Math.abs(v.s - p.s) > 120) continue;
      const dist = Math.hypot(v.x - p.x, v.s - p.s);
      if (v.kind === 'boat' && dist < 32 && p.v > 9 && !v.washed) {
        v.washed = true; v.rock = 0.12; R.washes++;
        if (!R.washSaid) { R.washSaid = true; this.hud.toast(t('w_wash'), '', 2.5, 1); }
      }
      hitWith(this.traffic.circles(v), v.kind, (nx, nz) => {
        // the other vessel is shoved aside too, so nothing gets pinned
        const away = v.x > p.x ? 1 : -1;
        v.off += away * (v.kind === 'boat' ? 1.5 : 0.5);
        v.targetOff = v.off + away * 40;
        v.horned = true;
        // a vessel that ran into her throttles back (instead of grinding on along her side); one she ran
        // into from behind keeps going, so it does not stop dead in front of her
        if (v.kind !== 'boat' && Math.sign(p.s - v.s) === v.dir) v.ease = Math.min(v.ease ?? 1, 0.25);
        // only a fresh knock counts: two hulls still pressed together after it do no more damage
        const fresh = this.clockT - (v.touchT ?? -9) > 0.6;
        v.touchT = this.clockT;
        if (!fresh || v.hitCD > 0) return;
        // how fast the two hulls are really closing on each other (a scrape alongside barely counts)
        const tv = v.v * (v.ease ?? 1) * (v.cross ? 0.15 : 1);
        const rvx = p.fwdX * p.v - Math.sin(v.heading) * tv, rvz = p.fwdZ * p.v + Math.cos(v.heading) * tv;
        const closing = Math.max(0, -(rvx * nx + rvz * nz)) + 0.25 * Math.hypot(rvx, rvz);
        if (closing < 2) return;   // a gentle nudge, not a collision
        v.hitCD = 2.5;
        const big = v.kind !== 'boat';
        const rel = Math.max(1, closing);
        R.hull -= big ? Math.min(MAX_HIT.vessel * (v.kind === 'trawler' ? 0.7 : 1), rel * 2.6) : rel * 0.15;
        R.comfort -= big ? rel * 2.2 : 3;
        if (!big) R.boatHits++;
        p.kick += nx * rel * (big ? 0.02 : 0.006);
        p.v *= big ? 0.35 : 0.8;
        Sound.crash(big ? rel / 8 : 0.25);
        this.hud.toast(t(big ? 'w_hit' : 'w_hitSmall'), 'warn', 3, 3);
      });
    }
    // the rival is solid always: moored at the ghat, backing out, racing or docking
    {
      const rv = this.rival;
      hitWith(rv.circles(), 'rival', (nx, nz) => {
        // how fast the two hulls are closing (backing gently against her is a nudge, not a crash)
        const rvx = p.fwdX * p.v - rv.fwdX * rv.v, rvz = p.fwdZ * p.v - rv.fwdZ * rv.v;
        const closing = Math.max(0, -(rvx * nx + rvz * nz));
        this.drag = Math.max(this.drag, closing > 1.2 ? 1.4 : 0.4);
        const fresh = this.clockT - (this.rivalTouchT ?? -9) > 0.6;
        this.rivalTouchT = this.clockT;
        if (!fresh || closing < 1.2 || (this.rivalHitCD || 0) > this.clockT) return;
        this.rivalHitCD = this.clockT + 2.5;
        const rel = Math.max(1, closing + 1);
        R.hull -= Math.min(MAX_HIT.vessel, rel * 2);
        R.comfort -= rel * 2;
        p.kick += nx * rel * 0.02;
        p.v *= 0.4;
        // a racing rival is knocked aside; a moored or berthing one is held by her ropes
        if (this.ai.mode === 'race') rv.x -= nx * 2;
        Sound.crash(rel / 8);
        this.hud.toast(t('w_hit'), 'warn', 3, 3);
      });
    }
    R.hull = clamp(R.hull, 0, 100);
  }

  startSinking(cause) {
    this.state = 'sinking';
    clearTimeout(this.paTimer); Speech.stop();
    this.R.sinkCause = cause;
    this.input.enabled = false;
    this.R.sinkT = 0;
    this.R.sinkDir = Math.sign(this.player.roll) || 1;
    Sound.fadeAll(4);
    Sound.crash(1);
    show('hud', false);
    this.marker.visible = false;
    $('vignette').style.opacity = 0;
  }

  updateSinking(dt) {
    const R = this.R, p = this.player;
    R.sinkT += dt;
    p.v *= 1 - dt * 0.6;
    p.roll += R.sinkDir * (0.18 + R.sinkT * 0.12) * dt;
    p.roll = clamp(p.roll, -1.45, 1.45);
    p.x += p.fwdX * p.v * dt;
    p.s += Math.cos(p.heading) * p.v * dt;
    this.sinkY = R.sinkT > 2.2 ? -(R.sinkT - 2.2) * 0.9 : 0;
    if (R.sinkT > 6.5 && !R.sunkShown) {
      R.sunkShown = true;
      save.sunk++; save.runs++; persist();
      this.hud.sunk({ pax: R.boarded, cap: p.spec.capacity, cause: R.sinkCause, over: R.lf > 1.05 });
      show('sunk', true);
      $('sunkAgain').onclick = () => { show('sunk', false); this.again(); };
      $('sunkMenu').onclick = () => this.toMenu();
    }
  }

  finishRun() {
    const R = this.R, p = this.player, spec = p.spec;
    this.state = 'results';
    R.docked = true;
    this.input.enabled = false;
    p.throttle = 0; p.v = 0;
    this.marker.visible = false;
    show('hud', false);
    $('vignette').style.opacity = 0;
    Sound.horn(true);
    Sound.ding();
    Sound.set({ engine: 0.1, rpm: 0, water: 0.3, crowd: 0.8 });
    // porters race aboard for the luggage, passengers stream off up the gangways, the pontoon waves,
    // and a launch lying nearby sounds her horn
    this.toGhat.userData.life?.arrive(-(this.dockBerth.s - this.toS), {
      porters: this.quality === 'low' ? 5 : 9, people: clamp(Math.round(R.boarded / 25), 8, this.quality === 'low' ? 22 : 36), deckY: 2.35 + 0.2 - 0.6 * R.lf
    });
    this.ghatHorns(this.mooredSrc, this.dockBerth.s);
    // "we have arrived": spoken once the ropes are fast
    clearTimeout(this.paTimer);
    this.paTimer = setTimeout(() => {
      if (this.state !== 'results') return;
      Sound.pa();
      setTimeout(() => this.state === 'results' && Speech.sayOr('arrived-' + this.slug(this.leg.dest), announceText('arrived', 'bn', { to: this.leg.dest.bn })), 1500);
    }, 2500);
    Sound.near({});

    const beatRival = !R.rivalFirst;
    const late = R.mins - R.due;
    const fares = R.boarded * R.fare;
    const fuel = Math.round(R.fuel);
    const damage = Math.round((100 - R.hull) * REPAIR_PER_PCT);
    const profit = fares - fuel - damage - R.fines;
    const pts = {
      profit: Math.round(profit / 100),
      time: late <= 0 ? 600 + Math.min(150, Math.round(-late * 5)) : Math.max(0, Math.round(600 - late * 20)),
      safety: Math.max(0, Math.round(R.comfort * 5 + R.hull * 3 - Math.max(0, R.lf - 1) * 600 - R.washes * 40 - R.boatHits * 120 - R.netsCut * 60)),
      rival: beatRival ? 400 : 0
    };
    const score = Math.max(0, pts.profit + pts.time + pts.safety + pts.rival);
    const prev = save.best[this.leg.id] || 0;
    const newBest = score > prev;
    if (newBest) save.best[this.leg.id] = score;
    save.bank = Math.max(0, save.bank + profit);
    save.runs++;
    persist();
    this.hud.results({
      title: this.leg.text.result, arrive: R.mins, due: R.due, late, pax: R.boarded, fare: R.fare, fares, fuel, damage, fines: R.fines, profit,
      pts, score, newBest, beatRival, rivalName: launchName(this.rival.spec)
    });
    setTimeout(() => {
      if (this.state !== 'results') return;
      show('results', true);
      show('hud', false);
      $('resAgain').onclick = () => { show('results', false); this.again(); };
      $('resMenu').onclick = () => this.toMenu();
    }, 1800);
    show('hud', true);
    this.hud.toast(t(this.leg.text.docked), 'good', 2, 4);
  }

  again() {
    clearTimeout(this.paTimer); Speech.stop();
    this.hud.clearMessages();
    this.setupRun();
    this.startGhat();
  }

  // ---------------- meshes, camera, world ----------------
  syncMeshes(dt) {
    const tt = this.clockT;
    for (const [b, m, ph] of [[this.player, this.pMesh, 0], [this.rival, this.rMesh, 1.7]]) {
      m.position.set(b.x, Math.sin(tt * 1.2 + ph) * 0.12 + (b === this.player ? (this.sinkY || 0) : 0), -b.s);
      m.rotation.set(0, -b.heading, 0);
      m.userData.body.rotation.z = -b.roll;
      m.userData.body.rotation.x = b.pitch + Math.sin(tt * 0.9 + ph) * 0.004;
    }
    if (this.state !== 'sinking') this.sinkY = 0;
    // white water at the bow, along the sides and behind the stern; spray flying off the bow
    const night = this.sky ? this.sky.night : 0;
    for (const [b, m] of [[this.player, this.pMesh], [this.rival, this.rMesh]]) {
      m.userData.foam?.userData.update(dt, b.v, Math.abs(b.throttle) / 3, night);
      const sp = b.v;
      if (sp > 4.5 && Math.abs(b.s - this.player.s) < 400) {
        const waves = this.river.waves(b.s);
        const rate = (sp - 4.5) * (1.2 + waves * 3) * dt;
        const n = Math.floor(rate) + (Math.random() < rate % 1 ? 1 : 0);
        const fx = b.fwdX, fz = b.fwdZ, rx = Math.cos(b.heading), rz = Math.sin(b.heading), hl = b.len / 2;
        for (let i = 0; i < n; i++) {
          const sd = Math.random() < 0.5 ? -1 : 1, along = 0.78 + Math.random() * 0.15;
          const off = b.beam * 0.5 * (1 - (along - 0.78) * 3.5);
          const out = 1.5 + Math.random() * 2.5, up = 1.5 + Math.random() * (2 + waves * 3);
          this.spray.emit(b.x + fx * hl * along + rx * sd * off, 0.6, -b.s + fz * hl * along + rz * sd * off,
            rx * sd * out + fx * sp * 0.6, up, rz * sd * out + fz * sp * 0.6);
        }
      }
    }
    // diesel smoke from the exhaust stacks: thicker when the engine works harder
    this.R.smokeT = (this.R.smokeT || 0) - dt;
    if (this.R.smokeT <= 0 && this.state !== 'menu') {
      this.R.smokeT = 0.16;
      const v = this.tmpS || (this.tmpS = new THREE.Vector3());
      for (const [b, m] of [[this.player, this.pMesh], [this.rival, this.rMesh]]) {
        const st = m.userData.stacks;
        if (!st || Math.abs(b.s - this.player.s) > 900) continue;
        const k = Math.abs(b.throttle) / 3;
        for (const s of st) { s.getWorldPosition(v); this.smoke.emit(v.x, v.y, v.z, k, b.fwdX * b.v, b.fwdZ * b.v); }
      }
    }
    // foam on the water: propeller wash, bow waves and the spreading V of the wake
    this.R.wakeT -= dt;
    if (this.R.wakeT <= 0) {
      this.R.wakeT = 0.14;
      const rnd = Math.random;
      const foam = (b, len, beam, h, sp, scale, full = true) => {
        const fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
        const k = Math.min(1, Math.abs(sp) / 12);
        // churned water behind the stern (ahead of it when going astern)
        const st = sp > 0 ? -0.5 : -0.4;
        this.wake.emit(b.x + fx * len * st + (rnd() - 0.5) * beam * 0.3, -b.s + fz * len * st, -h + (rnd() - 0.5) * 0.6, beam * 0.85, beam * 1.3,
          (0.35 + 0.6 * k) * scale, { life: full ? 6 + 7 * k : 5, grow: 0.2, spin: (rnd() - 0.5) * 0.15 });
        if (sp < 2) return;
        for (const sd of [-1, 1]) {
          if (!full) {
            const bx = b.x + fx * len * 0.4 + rx * sd * beam * 0.5, bz = -b.s + fz * len * 0.4 + rz * sd * beam * 0.5;
            this.wake.emit(bx, bz, -h + sd * 0.35, 2 * scale, 6 * scale, 0.5 * k * scale, { vx: rx * sd * sp * 0.3, vz: rz * sd * sp * 0.3, life: 4, grow: 0.2 });
            continue;
          }
          // wake arms leave the bow shoulders and drift outward: the V of a real wake
          const bx = b.x + fx * len * 0.4 + rx * sd * beam * 0.5, bz = -b.s + fz * len * 0.4 + rz * sd * beam * 0.5;
          const out = sp * 0.3;
          this.wake.emit(bx, bz, -h + sd * 0.35, 2.6 * scale, 8 * scale, 0.65 * k * scale, { vx: rx * sd * out, vz: rz * sd * out, life: 8, grow: 0.22 });
          // the bow wave curling along the hull
          const wx = b.x + fx * len * 0.3 + rx * sd * beam * 0.56, wz = -b.s + fz * len * 0.3 + rz * sd * beam * 0.56;
          this.wake.emit(wx, wz, -h + sd * 0.12, 1.6 * scale, len * 0.3, 0.5 * k, { vx: rx * sd * 1.2, vz: rz * sd * 1.2, life: 1.8, grow: 0.6 });
        }
      };
      for (const b of [this.player, this.rival]) if (Math.abs(b.v) > 0.8) foam(b, b.len, b.beam, b.heading, b.v, 1);
      // other vessels are slower: foam every third tick keeps their trails continuous at a third of the cost
      this.R.wakeTick = ((this.R.wakeTick || 0) + 1) % 3;
      for (const v of this.traffic.list) {
        if (this.R.wakeTick !== 0) break;
        if (Math.abs(v.s - this.player.s) > 500) continue;
        if (v.kind === 'boat') continue;   // rowing boats barely leave a trace
        const sp = v.v * (v.ease ?? 1) * (v.cross ? 0.15 : 1);
        if (sp < 1.2) continue;
        foam(v, v.len, v.beam, v.heading, sp, v.kind === 'bulk' ? 0.8 : 0.55, false);
      }
    }
  }

  updateCamera(dt) {
    const p = this.player, cam = this.camera, tt = this.clockT;
    const portrait = this.aspect < 1;
    const base = new THREE.Vector3(p.x, 0, -p.s);
    const fwd = new THREE.Vector3(p.fwdX, 0, p.fwdZ);
    // the ghat side of the launch: the start ghat before the trip, the end ghat after it
    const side = this.state === 'results' ? this.sideB : this.sideA;
    let pos, look, k = 2.2;
    if (this.state === 'menu' || this.state === 'ghat') {
      const a = tt * (this.state === 'menu' ? 0.06 : 0.1);
      const out = this.state === 'menu' ? 95 : 70;
      pos = base.clone().add(new THREE.Vector3(-side * (out + Math.sin(a) * 25), (this.state === 'menu' ? 30 : 22) + Math.sin(a * 0.7) * 5, -(60 + Math.cos(a) * 35)));
      // in landscape the ghat panel sits on the right, so keep the launch left of centre
      look = base.clone().add(new THREE.Vector3(side * (portrait || this.state === 'menu' ? 10 : 34), 9, 40));
      k = 1;
    } else if (this.state === 'sinking') {
      const s = Math.min(1, this.R.sinkT / 6);
      pos = base.clone().addScaledVector(fwd, -(110 + s * 90)).add(new THREE.Vector3(0, 40 + s * 70, 0));
      look = base.clone().add(new THREE.Vector3(0, 4, 0));
      k = 0.8;
    } else if (this.state === 'results') {
      const a = tt * 0.08;
      pos = base.clone().add(new THREE.Vector3(-side * (80 + Math.sin(a) * 20), 30, 60 + Math.cos(a) * 30));
      look = base.clone().add(new THREE.Vector3(0, 8, 0));
      k = 0.8;
    } else {
      // the player can turn the camera right round the launch (drag), tilt it and zoom (pinch / wheel)
      const gst = this.input.takeCamera();
      if (gst.dx || gst.dy || gst.zoom) this.camTouchT = 1.2;
      this.camYaw -= gst.dx * 0.006;
      this.camPitch = clamp(this.camPitch + gst.dy * 0.004, -0.6, 1.0);
      this.camZoom = clamp(this.camZoom + gst.zoom, -0.6, 1.6);
      this.camTouchT = Math.max(0, (this.camTouchT || 0) - dt);
      const right = new THREE.Vector3(Math.cos(p.heading), 0, Math.sin(p.heading));
      const rot = (v, a) => v.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -a);
      const ud = this.pMesh.userData, bodyY = ud.body.position.y || 0;
      if (this.camMode === 'chase' || this.camMode === 'high') {
        const high = this.camMode === 'high';
        // the usual spot behind (high: higher and further), as a distance and an elevation angle
        const back = high ? (p.len * 0.95 + 28) * (portrait ? 1.3 : 1) : (p.len * 0.62 + 24) * (portrait ? 1.25 : 1);
        const up = high ? p.len * 0.38 + 14 + (portrait ? 14 : 0) : p.len * 0.2 + 11 + (portrait ? 8 : 0);
        const dist = Math.hypot(back, up) * (1 + this.camZoom);
        const elev = clamp(Math.atan2(up, back) + this.camPitch * 0.6, 0.04, 1.45);
        const dir = rot(fwd.clone().negate(), this.camYaw);
        pos = base.clone().addScaledVector(dir, Math.cos(elev) * dist).add(new THREE.Vector3(0, Math.sin(elev) * dist, 0));
        // looking far ahead from behind; looking at the launch when the view is turned round
        const ahead = high ? base.clone().addScaledVector(fwd, p.len * 0.6).add(new THREE.Vector3(0, 6, 0))
          : base.clone().addScaledVector(fwd, p.len * 0.5 + 150).add(new THREE.Vector3(0, portrait ? -14 : -9, 0));
        const w = clamp(Math.abs(Math.atan2(Math.sin(this.camYaw), Math.cos(this.camYaw))) / 0.7 + Math.max(0, this.camPitch) * 0.6, 0, 1);
        look = ahead.lerp(base.clone().add(new THREE.Vector3(0, 7, 0)), w);
        if (this.camTouchT > 0) k = 6;
      } else {
        // on board: the wheelhouse, or out on the left or right bridge wing, free to look all round
        const wing = this.camMode === 'wingL' ? -1 : this.camMode === 'wingR' ? 1 : 0;
        // inside the wheelhouse at eye height (it is 2.4 m tall), or standing on the wing
        const y = (ud.topY || 12) + bodyY + (wing ? 1.6 : 1.75);
        const z = wing ? ud.bridgeZ : (ud.eyeZ ?? ud.bridgeZ);
        pos = base.clone().addScaledVector(fwd, z ?? p.len * 0.3).add(new THREE.Vector3(0, y, 0));
        // the wings stand out past the hull side, so the captain can look down the side to the water
        if (wing) pos.addScaledVector(right, wing * (p.beam / 2 + 2.2));
        const yaw = this.camYaw + wing * 0.06;
        const pitch = -0.05 - (wing ? 0.2 : 0) - this.camPitch * 0.8;
        const dir = rot(fwd, yaw);
        look = pos.clone().addScaledVector(dir, 100 * Math.cos(pitch)).add(new THREE.Vector3(0, 100 * Math.sin(pitch), 0));
        k = 8;
      }
    }
    pos.y = Math.max(pos.y, 2);
    if (!this.camInit) { cam.position.copy(pos); this.camLook = look.clone(); this.camInit = true; }
    cam.position.lerp(pos, Math.min(1, dt * k));
    this.camLook.lerp(look, Math.min(1, dt * k * 1.5));
    // the camera leans a little with the launch
    const lean = this.state === 'voyage' ? -p.roll * 0.35 : 0;
    cam.up.set(Math.sin(lean) * Math.cos(p.heading), Math.cos(lean), Math.sin(lean) * Math.sin(p.heading));
    cam.lookAt(this.camLook);
  }

  // lightning: strikes near the launch at the height of a storm (a bolt, a flash, thunder seconds later),
  // and the flicker of storms far off on the horizon (a glow in the cloud, a low rumble, or nothing at all)
  updateLightning(dt, W) {
    const R = this.R, cam = this.camera.position;
    R.flash = Math.max(0, R.flash - dt * 5);
    this.bolts.update(dt);
    if (this.paused) return;
    if (W.near > 0.05) {
      R.flashT -= dt * W.near;
      if (R.flashT <= 0) {
        R.flashT = 2.5 + Math.random() * 8;
        const dist = 350 + Math.random() ** 1.5 * 3200;
        const bearing = Math.random() * Math.PI * 2;
        R.flash = clamp(1.1 - dist / 3600, 0.25, 1);
        if (Math.random() < 0.7) this.bolts.strike(cam, bearing, dist);
        // a second flash in the same cloud, sometimes
        if (Math.random() < 0.35) setTimeout(() => { if (this.R === R) R.flash = Math.max(R.flash, 0.5); }, 140 + Math.random() * 200);
        const far = clamp(dist / 3500, 0, 1);
        setTimeout(() => { if (!this.paused) Sound.thunder(far); }, 1000 * Math.min(dist / 343, 9));
      }
    }
    if (W.far > 0.05) {
      R.farT -= dt * W.far;
      if (R.farT <= 0) {
        R.farT = 1.5 + Math.random() * 5;
        R.flash = Math.max(R.flash, 0.12 + Math.random() * 0.18);
        if (Math.random() < 0.3) setTimeout(() => { if (!this.paused) Sound.thunder(1); }, 4000 + Math.random() * 5000);
      }
    }
  }

  updateWorld(dt) {
    const p = this.player, cam = this.camera, river = this.river;
    const R = this.R, mins = R.mins;
    // weather: the day's plan (climate.js) at this minute, Dhaka's smog, and mist on the river after dusk
    const W = R.wx = weatherAt(R.wxPlan, mins, R.wx);
    const st = W.dark;
    const nPrev = this.sky.night;
    this.updateLightning(dt, W);
    const wx = this.sky.wx;
    wx.storm = st;
    wx.rain = W.rain;
    wx.fog = W.fog;
    wx.smog = this.leg.smog ? clamp(1 - p.s / this.leg.smog, 0, 1) : 0;
    wx.mist = Math.max(clamp((nPrev - 0.35) / 0.4, 0, 1) * (0.55 + 0.45 * clamp(p.s / river.L, 0, 1)), R.wxPlan.haze * 0.35 * (1 - nPrev)) * (1 - st);
    wx.flash = R.flash;
    this.sky.update(mins % 1440, new THREE.Vector3(p.x, 0, -p.s), cam.position, this.water);
    this.veil.update(dt, W, this.scene.fog.color, R.flash, cam.position, this.camera.far);
    // the rain drives along with the wind
    this.rain.update(dt, W.rain, cam.position, (R.windX || 0) * 0.5, (R.windZ || 0) * 0.5, nPrev, W.hail, this.scene.fog.color, 2 * Math.tan(this.camera.fov * Math.PI / 360) / this.renderer.domElement.height);
    this.splashes.update(dt, W.rain * (W.hail > 0.3 ? 0.5 : 1), cam.position, nPrev, this.renderer.domElement.height);
    // a rainbow needs the sun low and out, behind you, and rain still falling in front
    {
      const sunUp = clamp((this.sky.elev - 1) / 4, 0, 1) * clamp((44 - this.sky.elev) / 8, 0, 1);
      R.wx.rainbowSeen = W.rainbow * sunUp * clamp(1 - (W.cloud - 0.45) * 2.5, 0, 1) * (1 - W.rain * 0.7);
      this.rainbow.update(R.wx.rainbowSeen, this.sky.sunDir, cam.position, this.camera.far);
    }
    // the calls to prayer from the mosques on the banks
    if (this.state === 'ghat' || this.state === 'voyage') {
      this.azan?.update(mins, p, cam, (name) => {
        const k = 'w_azan_' + name;
        if (this.state === 'ghat') this.hud.gToast(t(k)); else this.hud.toast(t(k), '', 5, 1);
      });
    }
    // in fog, the horns of vessels feeling their way along the river
    if (W.fog > 0.45 && this.state === 'voyage') {
      R.fogHornT -= dt;
      if (R.fogHornT <= 0) { R.fogHornT = 9 + Math.random() * 18; Sound.otherHorn(0.45 + Math.random() * 0.5, Math.random() * 2 - 1, Math.random() < 0.5, true); }
    }
    const n = this.sky.night;
    if (Math.abs(n - this.R.night) > 0.02) {
      this.R.night = n;
      for (const m of [this.pMesh, this.rMesh, ...this.mooredSrc]) m.userData.setNight(n);
      this.river.setNight(n);
      this.fishing.setNight(n);
      this.lm.setNight(n);
      this.fromGhat.userData.setNight(n);
      this.toGhat.userData.setNight(n);
      for (const x of this.stopGhats) x.g.userData.setNight(n);
    }
    const u = this.water.userData.uniforms;
    u.uTime.value += dt;
    const w = river.waves(p.s);
    u.uWave.value = 0.3 + w * 0.9;
    // the flow at the camera, for the lines of scum drifting down the river
    {
      const cs = clamp(-cam.position.z, 0, river.L), d = river.dir(cs);
      u.uFlow.value.set(Math.sin(d), -Math.cos(d));
      u.uDrift.value += dt * river.current(cs, river.center(cs)) * 1.6;
      // the two launches, for their wakes drawn as waves on the water
      [p, this.rival].forEach((b, i) => {
        if (!b) return;
        u.uShip.value[i].set(b.x, -b.s, b.heading, Math.max(0, b.v));
        u.uShipB.value[i].set(b.beam / 2, b.len, 0, 0);
      });
      if (river.floatU) { river.floatU.uT.value = u.uTime.value; river.floatU.uFlow.value.copy(u.uFlow.value); }
      river.updateShore(u.uTime.value, n);
    }
    const k = clamp(p.s / river.L, 0, 1);
    // the Buriganga is dark and grey-green; the Meghna is wide and silty brown (each leg can set its own)
    // a long voyage lists a colour at each point along it (water.at), changing river by river
    const wc = this.leg.water || { deep: ['#2a302a', '#4d4535'], shallow: ['#46503f', '#7d6f52'] };
    const wat = wc.at || [0, 1];
    let wi = 0;
    while (wi < wat.length - 2 && k > wat[wi + 1]) wi++;
    const wk = clamp((k - wat[wi]) / (wat[wi + 1] - wat[wi] || 1), 0, 1);
    const wcol = this.tmpC1 || (this.tmpC1 = new THREE.Color());
    u.uDeep.value.set(wc.deep[wi]).lerp(wcol.set(wc.deep[wi + 1]), wk);
    u.uShallow.value.set(wc.shallow[wi]).lerp(wcol.set(wc.shallow[wi + 1]), wk);
    this.water.position.set(Math.round(cam.position.x / 20) * 20, 0, Math.round(cam.position.z / 20) * 20);
    this.wake.update(dt, 1 - n * 0.6);
    this.smoke.update(dt, (R.windX || 0) * 0.5, (R.windZ || 0) * 0.5, n);
    this.spray.update(dt, n);
    this.ropes.update(dt);
    // the people at the ghats: only the ones near enough to see move (and are drawn)
    for (const gh of this.ghats) {
      const life = gh.g.userData.life;
      if (!life) continue;
      const near = Math.hypot(gh.g.position.x - cam.position.x, gh.g.position.z - cam.position.z) < 650 + gh.len / 2;
      life.mv.group.visible = near;
      if (near) life.update(dt);
    }
    // the crowd on the pontoon waves as you come in, and as you sail past a ghat
    if (this.state === 'voyage') {
      if (this.dockBerth.s - p.s < 450) this.toGhat.userData.life?.wave(1.5);
      for (const st of this.stopGhats) if (Math.abs(st.s - p.s) < 220) st.life?.wave(1.5);
    }
    // scenery level of detail, a few times a second
    this.lodT = (this.lodT || 0) - dt;
    if (this.lodT <= 0) { this.lodT = 0.25; river.updateLOD(cam.position.x, cam.position.z); }
    if (this.river.plumes && !this.river.plumes.scaled) {
      this.river.plumes.scaled = true;
      this.river.plumes.setScale(this.renderer.domElement.height, this.camera.fov);
    }
    this.river.plumes?.update(dt, n);
    for (const m of [this.pMesh, this.rMesh, ...this.mooredSrc]) m.userData.tick?.(dt);
    this.lm.update(dt, n, -cam.position.z);
    // the searchlight goes on once clear of the ghat (it would only dazzle on the pontoon roof)
    for (const [b, m, berthS] of [[p, this.pMesh, 40], [this.rival, this.rMesh, 150]]) {
      const away = clamp((b.s - berthS - 60) / 120, 0, 1) * clamp((this.dockBerth.s - b.s) / 150, 0, 1);
      m.userData.spot.intensity = n * 7000 * away;
      m.userData.setBeam?.(n * away, wx.mist);
      m.userData.searchMat.emissiveIntensity = n * (0.3 + 0.9 * away);
      if (b === p) {
        // the water lights up where the searchlight falls
        const sp = m.userData.spot, wu = this.water.userData.uniforms;
        sp.getWorldPosition(wu.uSpotPos.value);
        sp.target.getWorldPosition(this.tmpT || (this.tmpT = new THREE.Vector3()));
        wu.uSpotDir.value.copy(this.tmpT).sub(wu.uSpotPos.value).normalize();
        wu.uSpotI.value = n * away;
      }
    }
    if (n > 0.05) launchLights(this.water, [this.pMesh, this.rMesh, ...this.moored], cam.position);
    this.fishing.draw(this.clockT, cam, this.scene.fog.density);
    if (this.bloom) {
      // by day only the sun itself glows (a lower threshold lets the whole bright sky bleed a milky veil over
      // the picture); at night the lamps and LED strips do
      this.bloom.threshold = THREE.MathUtils.lerp(14, 0.85, Math.min(1, n * 1.6));
      this.bloom.strength = THREE.MathUtils.lerp(0.06, 0.85, n);
    }
    // hide the Sadarghat launches once far away
    const far = p.s > 1300;
    for (const m of this.moored) m.visible = !far;
    this.fromGhat.visible = p.s < 1800;
    for (const st of this.mooredStops) {
      const near = Math.abs(p.s - st.s) < 2600;
      st.g.visible = near;
      for (const m of st.list) m.visible = near;
    }
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.aspect = w / h;
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
      this.bloom.resolution.set(w / 2, h / 2);
      const pr = this.renderer.getPixelRatio();
      if (this.mirror) this.mirror.setSize(w * pr, h * pr);
    }
    this.camera.aspect = this.aspect;
    this.camera.fov = (this.aspect < 1 ? 72 : 60) + (['bridge', 'wingL', 'wingR'].includes(this.camMode) ? 6 : 0);
    this.smoke.setScale(h * (this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1), this.camera.fov);
    this.spray.setScale(h * (this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1), this.camera.fov);
    this.fishing?.setScale(h * (this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1), this.camera.fov);
    this.river?.plumes?.setScale(h * (this.renderer.getPixelRatio ? this.renderer.getPixelRatio() : 1), this.camera.fov);
    this.camera.updateProjectionMatrix();
  }

  // ---------------- buttons ----------------
  wire() {
    $('playB').onclick = () => { Sound.init(); this.startGhat(); };
    $('departB').onclick = () => this.depart();
    $('thrUp').onclick = () => this.throttle(1);
    $('thrDn').onclick = () => this.throttle(-1);
    $('hornB').onclick = () => this.horn();
    $('pauseB').onclick = () => this.setPaused(true);
    $('camB').onclick = () => this.cycleCam();
    $('pzResume').onclick = () => { this.setPaused(false); this.last = performance.now(); };
    $('pzQuit').onclick = () => this.toMenu();
    $('pPrev').onclick = () => this.pickLaunch(-1);
    $('pNext').onclick = () => this.pickLaunch(1);
    $('sCtrl').onclick = () => {
      save.controls = { wheel: 'drag', drag: 'buttons', buttons: 'wheel' }[save.controls] || 'wheel';
      this.input.mode = save.controls;
      persist(); this.renderMenu();
    };
    $('sQual').onclick = () => { save.quality = { low: 'medium', medium: 'high', high: 'low' }[this.quality]; persist(); location.reload(); };
    const toggleAuto = () => { save.autoQ = save.autoQ === false; persist(); this.renderMenu(); };
    const toggleFps = () => { save.fps = !save.fps; persist(); this.renderMenu(); };
    const toggleSnd = () => { save.mute = !save.mute; Sound.setMuted(save.mute); Speech.setMuted(save.mute); persist(); this.renderMenu(); };
    $('sAutoQ').onclick = toggleAuto; $('pzAuto').onclick = toggleAuto;
    $('pzFps').onclick = toggleFps; $('pzSnd').onclick = toggleSnd;
    $('sFps').onclick = toggleFps;
    $('sWx').onclick = () => { save.weather = { auto: 'clear', clear: 'rain', rain: 'storm', storm: 'fog', fog: 'auto' }[save.weather] || 'clear'; persist(); this.renderMenu(); };
    $('sSnd').onclick = toggleSnd;
    $('sLang').onclick = () => {
      setLang(getLang() === 'en' ? 'bn' : 'en');
      save.lang = getLang(); persist();
      this.hud.clearCache(); this.renderMenu();
    };
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (this.state === 'voyage' || this.state === 'ghat') this.setPaused(!this.paused);
      }
      if (e.code === 'Enter' && this.state === 'ghat' && !this.paused) this.depart();
      if (e.code === 'KeyC' && this.state === 'voyage') this.cycleCam();
    });
  }

  // camera views: behind (default), high, wheelhouse, and the two bridge wings
  cycleCam() {
    const order = CAM_MODES;
    this.camMode = order[(order.indexOf(this.camMode) + 1) % order.length];
    this.camYaw = 0; this.camPitch = 0; this.camZoom = 0;
    save.cam = this.camMode; persist();
    this.resize();
    this.hud.toast(t('cam_' + this.camMode), '', 1.5, 0);
  }

  pickLaunch(d) {
    const f = this.fleet, n = f.length;
    const spec = f[((f.indexOf(LAUNCHES[this.launchIdx]) + d) % n + n) % n];
    this.launchIdx = LAUNCHES.indexOf(spec);
    save.launch = spec.id;
    save.launchBy = { ...(save.launchBy || {}), [this.leg.fleet]: spec.id };
    persist();
    this.setupRun();
    this.renderMenu();
  }
}
