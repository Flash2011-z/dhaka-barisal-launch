import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Road vehicles for the bridges: Bangladeshi buses, painted trucks, CNG auto-rickshaws and cars.
// Each type has two geometries: `paint` (the body, tinted per vehicle by the instance colour)
// and `fixed` (glass, wheels, trim, truck art, in their own vertex colours).
// Vehicles face +x, their width runs along z, and they stand on y = 0.

function piece(geo, x, y, z, color, rx = 0, ry = 0, rz = 0) {
  geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz);
  geo.translate(x, y, z);
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}
const B = (w, h, d, x, y, z, c, rx, ry, rz) => piece(new THREE.BoxGeometry(w, h, d), x, y, z, c, rx, ry, rz);
// a wheel: axis across the vehicle (z)
const W = (r, wd, x, z) => [
  piece(new THREE.CylinderGeometry(r, r, wd, 12), x, r, z, '#151515', Math.PI / 2),
  piece(new THREE.CylinderGeometry(r * 0.5, r * 0.5, wd + 0.02, 8), x, r, z, '#9a9a9a', Math.PI / 2)
];
const WHITE = '#ffffff';
const GLASS = '#1c2a34';

function bus() {
  const l = 11, w = 2.5, P = [], F = [];
  P.push(B(l, 1.3, w, 0, 1.0, 0, WHITE));                 // lower body
  P.push(B(l, 0.42, w, 0, 2.78, 0, WHITE));               // roof
  for (let x = -l / 2 + 0.3; x <= l / 2 - 0.3; x += 1.15) P.push(B(0.16, 0.95, w + 0.01, x, 2.12, 0, WHITE));  // window pillars
  F.push(B(l - 0.3, 0.92, w - 0.04, 0, 2.12, 0, GLASS));  // window band
  F.push(B(0.05, 1.0, w - 0.2, l / 2 + 0.01, 2.1, 0, '#2a3c48'));  // windscreen
  F.push(B(l + 0.02, 0.16, w + 0.03, 0, 1.5, 0, '#f0c419'));       // side stripe
  F.push(B(l + 0.02, 0.1, w + 0.03, 0, 1.25, 0, '#c0392b'));
  F.push(B(0.12, 0.3, w, l / 2 + 0.05, 0.5, 0, '#2b2b2b'), B(0.12, 0.3, w, -l / 2 - 0.05, 0.5, 0, '#2b2b2b'));  // bumpers
  F.push(B(0.06, 0.32, 1.6, l / 2 + 0.03, 3.0, 0, '#111'));         // destination board
  for (const z of [-0.85, 0.85]) F.push(B(0.06, 0.18, 0.32, l / 2 + 0.03, 0.85, z, '#fff6d0'));
  F.push(B(4.5, 0.25, 1.6, -1, 3.1, 0, '#5a5f63'));                 // roof rack
  for (const x of [3.6, -3.4]) for (const z of [-1.1, 1.1]) F.push(...W(0.5, 0.32, x, z));
  return { l, w, P, F, colors: ['#c0392b', '#1f6fb2', '#2f8f4f', '#e8e2d0', '#e07a20', '#7a3fa0'] };
}

function truck() {
  const l = 8, w = 2.4, P = [], F = [];
  P.push(B(1.7, 1.55, w, 3.0, 1.55, 0, WHITE));            // cab
  P.push(B(2.0, 0.42, w + 0.1, 3.15, 2.62, 0, WHITE));     // the visor ("hood") over the windscreen
  P.push(B(5.6, 1.7, w, -0.95, 2.0, 0, WHITE));            // cargo body with high wooden sides
  F.push(B(0.05, 0.75, w - 0.3, 3.86, 1.95, 0, GLASS));    // windscreen
  F.push(B(1.0, 0.6, 0.04, 3.1, 1.95, w / 2 + 0.01, GLASS), B(1.0, 0.6, 0.04, 3.1, 1.95, -w / 2 - 0.01, GLASS));
  F.push(B(0.08, 0.55, w - 0.4, 3.88, 1.0, 0, '#c8c8c8'));  // grille
  F.push(B(0.15, 0.25, w, 3.92, 0.6, 0, '#2b2b2b'));       // bumper
  F.push(B(7.6, 0.35, 1.2, 0, 0.75, 0, '#2a2a2a'));        // chassis
  // truck art: painted bands and panels along the cargo sides and the back
  const art = ['#f0c419', '#c0392b', '#2f8f4f', '#1f6fb2', '#ffffff'];
  for (const sd of [-1, 1]) {
    F.push(B(5.62, 0.14, 0.03, -0.95, 1.3, sd * (w / 2 + 0.005), art[0]));
    F.push(B(5.62, 0.14, 0.03, -0.95, 2.72, sd * (w / 2 + 0.005), art[1]));
    for (let i = 0; i < 5; i++) F.push(B(0.8, 0.9, 0.03, -3.3 + i * 1.15, 2.0, sd * (w / 2 + 0.01), art[(i + 2) % art.length]));
  }
  F.push(B(0.03, 1.0, 1.8, -3.77, 2.0, 0, art[3]));
  F.push(B(4.8, 0.5, w - 0.3, -1.0, 3.0, 0, '#3f5a3a'));    // a tarpaulin over the load
  for (const z of [-0.85, 0.85]) F.push(B(0.06, 0.18, 0.3, 3.9, 1.0, z, '#fff6d0'));
  F.push(...W(0.48, 0.3, 2.9, -1.05), ...W(0.48, 0.3, 2.9, 1.05));
  for (const x of [-1.9, -2.9]) for (const z of [-1.05, 1.05]) F.push(...W(0.48, 0.3, x, z));
  return { l, w, P, F, colors: ['#e0a030', '#d35400', '#2f6f9f', '#7a3fa0', '#c0392b', '#2f8f4f'] };
}

function cng() {
  const l = 2.7, w = 1.4, P = [], F = [];
  P.push(B(2.1, 0.55, w, -0.25, 0.6, 0, WHITE));           // body
  P.push(B(0.55, 0.85, 0.9, 1.05, 0.75, 0, WHITE));        // nose
  P.push(B(0.6, 0.35, w, -1.0, 1.05, 0, WHITE));           // back panel
  F.push(B(2.25, 0.08, w + 0.08, -0.15, 1.72, 0, '#151515'));   // black canopy roof
  F.push(B(0.05, 0.65, w - 0.1, 0.78, 1.32, 0, '#2a3c48'));     // windscreen
  for (const sd of [-1, 1]) {
    for (let x = -0.9; x <= 0.5; x += 0.2) F.push(B(0.03, 0.75, 0.03, x, 1.3, sd * (w / 2 - 0.02), '#222'));   // the side grille
    F.push(B(1.6, 0.04, 0.04, -0.2, 1.68, sd * (w / 2 - 0.02), '#222'));
  }
  F.push(B(0.06, 0.12, 0.25, 1.33, 0.95, 0, '#fff6d0'));
  F.push(...W(0.24, 0.16, 1.1, 0), ...W(0.24, 0.16, -0.85, -0.6), ...W(0.24, 0.16, -0.85, 0.6));
  return { l, w, P, F, colors: ['#2e8b3e', '#2a7f38', '#34914a'] };
}

function car() {
  const l = 4.3, w = 1.8, P = [], F = [];
  P.push(B(l, 0.62, w, 0, 0.62, 0, WHITE));               // body
  // the glass cabin: a trapezoid with a raked windscreen and rear window, and a painted roof on top
  const cs = new THREE.Shape();
  cs.moveTo(-1.45, 0); cs.lineTo(1.05, 0); cs.lineTo(0.4, 0.5); cs.lineTo(-1.0, 0.5); cs.closePath();
  const cg = new THREE.ExtrudeGeometry(cs, { depth: 1.6, bevelEnabled: false }); cg.translate(0, 0, -0.8);
  F.push(piece(cg, 0, 0.93, 0, GLASS));
  P.push(B(1.45, 0.07, 1.62, -0.3, 1.45, 0, WHITE));       // roof
  for (const sd of [-1, 1]) P.push(B(0.1, 0.5, 0.06, -0.3, 1.18, sd * 0.79, WHITE));   // door pillars
  P.push(B(0.9, 0.12, w, 1.7, 0.98, 0, WHITE, 0, 0, -0.12));   // sloping bonnet
  F.push(B(0.1, 0.18, w, l / 2 + 0.02, 0.45, 0, '#2b2b2b'), B(0.1, 0.18, w, -l / 2 - 0.02, 0.45, 0, '#2b2b2b'));
  for (const z of [-0.65, 0.65]) {
    F.push(B(0.05, 0.12, 0.35, l / 2 + 0.01, 0.75, z, '#fff6d0'));
    F.push(B(0.05, 0.12, 0.35, -l / 2 - 0.01, 0.75, z, '#b81818'));
  }
  for (const x of [1.35, -1.35]) for (const z of [-0.8, 0.8]) F.push(...W(0.32, 0.22, x, z));
  return { l, w, P, F, colors: ['#f0f0f0', '#9aa4ad', '#202428', '#b8b0a0', '#8a1f1f', '#2f4f7f'] };
}

let cache;
export function vehicleTypes() {
  if (cache) return cache;
  cache = [bus(), truck(), cng(), car()].map((t) => {
    const paint = mergeGeometries(t.P); paint.deleteAttribute('color'); paint.computeVertexNormals();
    const fixed = mergeGeometries(t.F); fixed.computeVertexNormals();
    return { l: t.l, w: t.w, colors: t.colors, paint, fixed };
  });
  return cache;
}
