// Dev helper: the river traffic models side by side. Open /tools/craftview.html?k=coaster,dredger&seed=0&az=140&el=16&dist=120
import * as THREE from 'three';
import * as C from '../src/ships/smallcraft.js';
const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? +q.get(k) : d);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#b9c9cf');
scene.add(new THREE.HemisphereLight('#dfefff', '#4a5a50', 1.1));
const sun = new THREE.DirectionalLight('#fff4e0', 2.2);
sun.position.set(60, 90, 40);
scene.add(sun);
const water = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: '#6b5f48', roughness: 0.5 }));
water.rotation.x = -Math.PI / 2;
scene.add(water);
const build = { ilish: C.buildIlishBoat, dingi: C.buildDingi, lift: C.buildLiftNet, coaster: C.buildCoaster, dredger: C.buildDredger, trawler: C.buildTrawler, bulk: (s) => C.buildBulkhead(60, s), nouka: C.buildNouka };
const kinds = (q.get('k') || 'coaster,dredger').split(',');
const seed = num('seed', 0);
let x = 0;
for (const k of kinds) {
  const m = build[k](seed);
  m.position.x = x;
  x += (m.userData.beam || 12) + 30;
  scene.add(m);
}
const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 3000);
const az = THREE.MathUtils.degToRad(num('az', 140)), el = THREE.MathUtils.degToRad(num('el', 16)), d = num('dist', 120);
const tgt = new THREE.Vector3((x - 30) / 2 - 10, 4, 0);
cam.position.set(tgt.x + Math.sin(az) * Math.cos(el) * d, tgt.y + Math.sin(el) * d, tgt.z + Math.cos(az) * Math.cos(el) * d);
cam.lookAt(tgt);
const T0 = num('t', -1);
renderer.setAnimationLoop((ms) => { for (const o of scene.children) o.userData.anim?.(T0 >= 0 ? T0 : ms / 1000); renderer.render(scene, cam); });
window.ready = true;
window.stats = {};
scene.traverse((o) => { if (o.isMesh) { let p = o; while (p.parent !== scene) p = p.parent; const k = p.userData.type || p.userData.kind; const g = o.geometry; const st = window.stats[k] || (window.stats[k] = { tris: 0, meshes: 0 }); st.tris += (g.index ? g.index.count : g.attributes.position.count) / 3; st.meshes++; } });
