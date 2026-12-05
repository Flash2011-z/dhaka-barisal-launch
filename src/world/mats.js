import * as THREE from 'three';

// Shared plain-colour materials. Parts with the same look share one material,
// so their meshes can be merged and drawn together.
const cache = new Map();
export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...o }));
  return cache.get(key);
}
