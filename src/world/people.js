import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Simple people for crowds: a body in clothes colour and a head with dark hair.
// Two instanced meshes (bodies, heads) so a crowd of hundreds is two draw calls.
export const CLOTHES = ['#d94f4f', '#4f8fd9', '#e0c050', '#6fbf73', '#c47bd1', '#f2f0e8', '#e58a3a', '#2f2f3a', '#9b2d5a', '#3a7d7a', '#ffffff', '#1f6f50', '#c0392b', '#f5d0a0'];
export const SKIN = ['#8d5a3b', '#6e4428', '#a8714a', '#5b3a24', '#7a4c30'];

let bodyGeo, headGeo;
function geos() {
  if (bodyGeo) return;
  // body: legs (lungi/saree reaches the ground) and shoulders, 1.65 m tall in all
  const legs = new THREE.CylinderGeometry(0.2, 0.26, 0.85, 6); legs.translate(0, 0.425, 0);
  const torso = new THREE.CylinderGeometry(0.24, 0.2, 0.6, 6); torso.translate(0, 1.15, 0);
  const arms = new THREE.BoxGeometry(0.62, 0.5, 0.16); arms.translate(0, 1.15, 0);
  bodyGeo = mergeGeometries([legs, torso, arms]);
  headGeo = new THREE.SphereGeometry(0.15, 7, 5);
  headGeo.translate(0, 1.56, 0);
}
export function personGeos() { geos(); return { body: bodyGeo, head: headGeo }; }

// place(i) -> { x, y, z, rot, scale, sy, lie }   (sy squashes the figure: about 0.6 reads as sitting;
// lie lays the figure flat on its back, as deck passengers sleep on their mats)
export function buildCrowd(n, place, r, { shadows = false } = {}) {
  geos();
  const g = new THREE.Group();
  const bodies = new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), n);
  const heads = new THREE.InstancedMesh(headGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const o = place(i);
    const k = o.scale ?? (0.85 + r() * 0.25);
    q.setFromAxisAngle(up, o.rot ?? r() * 6.28);
    if (o.lie) {
      // on the back, head toward the pillow, a little thinner so the figure lies on the mat, not above it
      q.multiply(flat);
      m.compose(p.set(o.x, o.y + 0.17 * k, o.z), q, s.set(k, k * 0.95, k * 0.7));
    } else m.compose(p.set(o.x, o.y, o.z), q, s.set(k, k * (o.sy ?? 1), k));     // sy < 1: sitting
    bodies.setMatrixAt(i, m);
    heads.setMatrixAt(i, m);
    bodies.setColorAt(i, c.set(CLOTHES[Math.floor(r() * CLOTHES.length)]));
    // most heads show dark hair; some wear a white cap or a coloured scarf
    const h = r();
    heads.setColorAt(i, c.set(h < 0.7 ? '#1b1612' : h < 0.85 ? '#f0eee6' : SKIN[Math.floor(r() * SKIN.length)]));
  }
  bodies.castShadow = heads.castShadow = shadows;
  g.add(bodies, heads);
  g.userData.count = (v) => { bodies.count = heads.count = v; };
  return g;
}
