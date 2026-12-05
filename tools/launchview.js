// Dev helper: one launch on its own, for checking the model. Open /tools/launchview.html?id=mkhan7&detail=1
// URL: id, detail (1/0), load, night (0..1), az, el, dist (camera, degrees and metres), ty (look-at height),
// tz (look-at z along the ship, +z = stern)
import * as THREE from 'three';
import { buildLaunch } from '../src/ships/launchBuilder.js';
import { launchById } from '../src/data/launches.js';
const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? +q.get(k) : d);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const night = num('night', 0);
scene.background = new THREE.Color(night > 0.5 ? '#0b1420' : '#9cc3d8');
scene.add(new THREE.HemisphereLight('#dfefff', '#4a5a50', night > 0.5 ? 0.15 : 1.1));
const sun = new THREE.DirectionalLight('#fff4e0', night > 0.5 ? 0.1 : 2.2);
sun.position.set(60, 90, 40);
scene.add(sun);
const water = new THREE.Mesh(new THREE.PlaneGeometry(2000, 2000), new THREE.MeshStandardMaterial({ color: '#4b6a6a', roughness: 0.4, transparent: true, opacity: 0.85 }));
water.rotation.x = -Math.PI / 2;
scene.add(water);
const spec = launchById(q.get('id') || 'mkhan7');
const m = buildLaunch(spec, { detail: q.get('detail') !== '0', load: num('load', 0.5) });
m.userData.setNight(night);
scene.add(m);
const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 3000);
const az = THREE.MathUtils.degToRad(num('az', 150)), el = THREE.MathUtils.degToRad(num('el', 18)), d = num('dist', 110);
const tgt = new THREE.Vector3(0, num('ty', 8), num('tz', 0));
cam.position.set(tgt.x + Math.sin(az) * Math.cos(el) * d, tgt.y + Math.sin(el) * d, tgt.z + Math.cos(az) * Math.cos(el) * d);
cam.lookAt(tgt);
let tris = 0, calls = 0;
m.traverse((o) => { if (o.isMesh && o.visible) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); calls += Array.isArray(o.material) ? o.material.length : 1; } });
document.getElementById('info').textContent = `${spec.id} tris ${Math.round(tris)} meshes ${calls}`;
window.stats = { tris: Math.round(tris), calls };
let t = 0;
renderer.setAnimationLoop(() => { t += 0.016; m.userData.tick(0.016); renderer.render(scene, cam); });
document.fonts.ready.then(() => { window.ready = true; });
