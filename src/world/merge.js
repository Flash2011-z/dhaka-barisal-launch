import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Merges the still (non-moving) meshes under `root` into one mesh per material.
// Fewer meshes means fewer draw calls, which matters most on phones.
// Materials are kept, so anything that changes a material later (night lights) still works.
// Instanced meshes, lights and meshes marked userData.keep are left alone.
export function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const victims = [];
  const rel = new THREE.Matrix4();

  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.keep || o === root) return;
    // skip anything under an instanced mesh or a kept node
    let a = o.parent, skip = false;
    while (a && a !== root) { if (a.userData.keep) { skip = true; break; } a = a.parent; }
    if (skip) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    rel.multiplyMatrices(inv, o.matrixWorld);
    g.applyMatrix4(rel);
    if (!g.attributes.normal) g.computeVertexNormals();
    fixNormals(g);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    // split a multi-material mesh into one piece per material
    const pieces = [];
    if (Array.isArray(o.material) && g.groups.length) {
      for (const gr of g.groups) pieces.push([sliceGeo(g, gr.start, gr.count), mats[gr.materialIndex]]);
    } else pieces.push([g, mats[0]]);
    for (const [pg, mat] of pieces) {
      if (!mat) continue;
      for (const k of Object.keys(pg.attributes)) {
        if (k !== 'position' && k !== 'normal' && k !== 'uv' && !(k === 'color' && mat.vertexColors)) pg.deleteAttribute(k);
      }
      if (mat.vertexColors && !pg.attributes.color) continue;
      pg.clearGroups();
      pg.morphAttributes = {};
      const key = mat.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '') + (mat.vertexColors ? 'v' : '');
      if (!buckets.has(key)) buckets.set(key, { mat, cast: o.castShadow, receive: o.receiveShadow, list: [] });
      buckets.get(key).list.push(pg);
    }
    victims.push(o);
  });

  if (victims.length < 2) return root;
  for (const o of victims) o.parent.remove(o);
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.list);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, b.mat);
    m.castShadow = b.cast;
    m.receiveShadow = b.receive;
    root.add(m);
  }
  return root;
}

function sliceGeo(g, start, count) {
  const out = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) {
    const a = g.attributes[k];
    const n = Math.min(count, a.count - start);
    out.setAttribute(k, new THREE.BufferAttribute(a.array.slice(start * a.itemSize, (start + n) * a.itemSize), a.itemSize, a.normalized));
  }
  return out;
}

// A zero-length normal (from a degenerate triangle) becomes NaN in the lighting, and the glow pass then
// spreads that NaN over the whole screen as black. Point any such normal straight up instead.
export function fixNormals(g) {
  const n = g.attributes.normal;
  if (!n) return g;
  for (let i = 0; i < n.count; i++) {
    const x = n.getX(i), y = n.getY(i), z = n.getZ(i), l = Math.hypot(x, y, z);
    if (!(l > 1e-6)) n.setXYZ(i, 0, 1, 0);
    else if (Math.abs(l - 1) > 1e-3) n.setXYZ(i, x / l, y / l, z / l);
  }
  n.needsUpdate = true;
  return g;
}
