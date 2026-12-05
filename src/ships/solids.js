import * as THREE from 'three';

// The ghats' floating pontoons are solid steel boxes: from the bank edge (the ghat's local x = 0)
// out to the pontoon's outer edge, along the whole length of the ghat. The water gap between the
// pontoon and the bank is spanned by gangways and moored boats, so it is treated as solid too.
// Everything (the player, the rival, bulkheads, trawlers, country boats) is kept out of it.

const v3 = new THREE.Vector3();

// ghats: [{ g, len, side }]. Returns how far to move the circle (world x, river distance s) to clear the
// nearest pontoon, with the outward normal, or null if it does not touch one.
export function pontoonPush(ghats, x, z, r) {
  let best = null;
  for (const gh of ghats || []) {
    const g = gh.g, side = gh.side, ox = g.userData.outerX;
    v3.set(x, 0, z);
    g.worldToLocal(v3);
    const hz = gh.len / 2;
    if (Math.abs(v3.z) > hz + r) continue;
    // the box spans local x from the outer edge to a little inside the bank
    const x0 = Math.min(ox, side * 4), x1 = Math.max(ox, side * 4);
    const cx = Math.max(x0, Math.min(x1, v3.x)), cz = Math.max(-hz, Math.min(hz, v3.z));
    let nx = v3.x - cx, nz = v3.z - cz, d = Math.hypot(nx, nz), pen;
    if (d > 1e-4) {
      if (d >= r) continue;
      pen = r - d; nx /= d; nz /= d;
    } else {
      // the centre is inside the box: leave by the nearest open face (the water side or an end, never the bank)
      const out = side > 0 ? v3.x - x0 : x1 - v3.x;        // distance to the water face
      const ends = hz - Math.abs(v3.z);
      if (out <= ends) { nx = -side; nz = 0; pen = out + r; }
      else { nx = 0; nz = Math.sign(v3.z) || 1; pen = ends + r; }
    }
    if (best && best.pen >= pen) continue;
    // local normal to world (the ghat is only rotated about y)
    const th = g.rotation.y, c = Math.cos(th), s = Math.sin(th);
    const wx = nx * c + nz * s, wz = -nx * s + nz * c;
    best = { pen, nx: wx, nz: wz, side };
  }
  return best;
}
