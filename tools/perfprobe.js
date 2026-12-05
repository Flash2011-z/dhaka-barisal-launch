// Dev helper for tools/shot.mjs: what is drawn this frame, grouped by object, with triangle counts.
import * as THREE from 'three';
export function probe(g) {
  const cam = g.camera;
  cam.updateMatrixWorld();
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const agg = {};
  let tot = 0, calls = 0;
  g.scene.traverseVisible((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine)) return;
    if (!o.layers.test(cam.layers)) return;
    if (o.frustumCulled !== false) {
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); if (!fr.intersectsSphere(o.boundingSphere.clone().applyMatrix4(o.matrixWorld))) return; }
      else if (!fr.intersectsObject(o)) return;
    }
    const geo = o.geometry;
    const tri = (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
    const mats = Array.isArray(o.material) ? o.material.length : 1;
    calls += mats;
    let p = o.parent, path = '';
    for (let i = 0; i < 3 && p; i++, p = p.parent) path = (p.name || p.type) + '/' + path;
    const k = path + (o.name || o.type) + ':' + geo.type + ':' + geo.attributes.position.count;
    agg[k] = agg[k] || [0, 0, 0];
    agg[k][0] += tri; agg[k][1] += mats; agg[k][2]++;
    tot += tri;
  });
  const top = Object.entries(agg).sort((a, b) => b[1][0] - a[1][0]).slice(0, 40).map(([k, v]) => [k, Math.round(v[0]), v[1]]);
  const topc = Object.entries(agg).sort((a, b) => b[1][1] - a[1][1]).slice(0, 10).map(([k, v]) => [k, v[1]]);
  return { tot: Math.round(tot), calls, top, topc };
}

// what the sun's shadow pass draws
export function shadowProbe(g) {
  const L = g.sky.sun, sc = L.shadow.camera;
  L.shadow.updateMatrices(L);
  const fr = L.shadow.getFrustum();
  const agg = {};
  let tot = 0;
  g.scene.traverseVisible((o) => {
    if (!o.isMesh || !o.castShadow) return;
    if (o.frustumCulled !== false) {
      if (o.isInstancedMesh) { if (!o.boundingSphere) o.computeBoundingSphere(); if (!fr.intersectsSphere(o.boundingSphere.clone().applyMatrix4(o.matrixWorld))) return; }
      else if (!fr.intersectsObject(o)) return;
    }
    const geo = o.geometry;
    const tri = (geo.index ? geo.index.count : geo.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1);
    let p = o.parent, path = '';
    for (let i = 0; i < 3 && p; i++, p = p.parent) path = (p.name || p.type) + '/' + path;
    const k = path + (o.isInstancedMesh ? 'I:' : '') + geo.type + ':' + geo.attributes.position.count;
    agg[k] = (agg[k] || 0) + tri; tot += tri;
  });
  return { tot: Math.round(tot), top: Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => [k, Math.round(v)]) };
}
