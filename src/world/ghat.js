import * as THREE from 'three';
import { rng } from '../core/rng.js';
import { buildCrowd } from './people.js';
import { facadeTex } from './textures.js';
import { mergeStatic } from './merge.js';

// A launch ghat: floating steel pontoons, a tin shed, gangways to the bank, a terminal, crowds and a sign.
// Built in local space with the river direction along -z and the water side toward -x*side.
const CLOTHES = ['#d94f4f', '#4f8fd9', '#e0c050', '#6fbf73', '#c47bd1', '#f2f0e8', '#e58a3a', '#2f2f3a', '#9b2d5a', '#3a7d7a', '#ffffff'];

function signTexture(bn, en) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#0b5d3b'; x.fillRect(0, 0, 512, 128);
  x.strokeStyle = '#f5f0e0'; x.lineWidth = 6; x.strokeRect(6, 6, 500, 116);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'bold 50px "Hind Siliguri", Arial, sans-serif'; x.fillText(bn, 256, 48);
  x.font = 'bold 28px Arial, sans-serif'; x.fillText(en, 256, 98);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// opts: { len, side (1 right bank / -1 left), gap (water between pontoon and bank), crowd (people count), big (terminal size), bn, en }
export function buildGhat(opts) {
  const { len, side, gap = 14, crowd = 300, big = false, seed = 1 } = opts;
  const g = new THREE.Group();
  const r = rng(seed);
  const W = 12;   // pontoon width
  const px = side * (gap + W / 2);  // pontoon centre measured from the bank edge toward the water (negative side)

  // the group origin is the bank edge; water is at x*side < 0
  const steel = new THREE.MeshStandardMaterial({ color: '#2f3438', roughness: 0.7, metalness: 0.3 });
  const deck = new THREE.MeshStandardMaterial({ color: '#6c6a62', roughness: 0.95 });
  const yellow = new THREE.MeshStandardMaterial({ color: '#d9b23a', roughness: 0.6 });
  const segs = Math.max(1, Math.round(len / 40));
  const segL = len / segs;
  for (let i = 0; i < segs; i++) {
    const z = -len / 2 + segL * (i + 0.5);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(W, 2.2, segL - 1.2), steel);
    hull.position.set(-px, 0.1, z);
    const top = new THREE.Mesh(new THREE.BoxGeometry(W, 0.15, segL - 1.2), deck);
    top.position.set(-px, 1.28, z);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, segL - 1.2), yellow);
    edge.position.set(-px - side * (W / 2 - 0.2), 1.45, z);
    g.add(hull, top, edge);
  }
  // tin shed roof on posts
  // Sadarghat's sheds are grey steel; small-town ghats like Chandpur have bright blue tin
  const roofM = new THREE.MeshStandardMaterial({ color: big ? '#6f7a80' : '#2f7fc8', roughness: 0.6, metalness: 0.2 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 1, 0.2, len - 6), roofM);
  roof.position.set(-px, 5.3, 0);
  roof.rotation.z = side * 0.06;
  g.add(roof);
  const postM = new THREE.MeshStandardMaterial({ color: '#3b6e8f' });
  const postGeo = new THREE.BoxGeometry(0.3, 4, 0.3);
  for (let z = -len / 2 + 4; z < len / 2 - 3; z += 8) {
    for (const dx of [-W / 2 + 1, W / 2 - 1]) {
      const p = new THREE.Mesh(postGeo, postM);
      p.position.set(-px + dx, 3.3, z);
      g.add(p);
    }
  }
  // gangways from the pontoon to the bank
  const gw = new THREE.MeshStandardMaterial({ color: '#4a4f52', roughness: 0.8 });
  const blue = new THREE.MeshStandardMaterial({ color: '#2f6fb8', roughness: 0.6, metalness: 0.2 });
  const gangZ = [];
  for (let z = -len / 2 + 20; z < len / 2 - 10; z += 55) {
    gangZ.push(z);
    const b = new THREE.Mesh(new THREE.BoxGeometry(gap + 2, 0.3, 3.2), gw);
    b.position.set(-side * (gap / 2), 1.6, z);
    g.add(b);
    if (!big) {
      // covered walkway: a blue steel frame with a tin roof, as at Chandpur and Barisal
      const roofW = new THREE.Mesh(new THREE.BoxGeometry(gap + 3, 0.15, 4.4), roofM);
      roofW.position.set(-side * (gap / 2), 4.4, z);
      g.add(roofW);
      for (const dz of [-2, 2]) {
        for (let k = 0; k <= 2; k++) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.8, 0.2), blue);
          post.position.set(-side * (k * gap / 2), 3, z + dz);
          g.add(post);
        }
        // a banner along each side, under the roof
        const ban = new THREE.Mesh(new THREE.BoxGeometry(gap + 1, 0.9, 0.08), blue);
        ban.position.set(-side * (gap / 2), 3.8, z + dz * 1.05);
        g.add(ban);
      }
    }
  }
  // crowd on the pontoon and the bank: porters, families, hawkers
  const crowdG = buildCrowd(crowd, (i) => {
    const onPontoon = i < crowd * 0.6;
    return {
      x: onPontoon ? -px + (r() - 0.5) * (W - 2) : side * (4 + r() * 30),
      y: onPontoon ? 1.35 : 1.4,
      z: (r() - 0.5) * (len - 8)
    };
  }, r, { shadows: true });
  g.add(crowdG);
  if (big) {
    // Sadarghat's porters (kuli) in red shirts, carrying trunks and sacks on their heads
    const np = 46, spots = [];
    for (let i = 0; i < np; i++) {
      const onP = r() < 0.6;
      spots.push({ x: onP ? -px + (r() - 0.5) * (W - 2) : side * (2 + r() * 22), y: onP ? 1.35 : 1.4, z: (r() - 0.5) * (len - 8), rot: r() * 6.28, scale: 0.95 + r() * 0.1 });
    }
    const pg = buildCrowd(np, (i) => spots[i], r, { shadows: true });
    const bodies = pg.children[0], cc = new THREE.Color();
    for (let i = 0; i < np; i++) bodies.setColorAt(i, cc.set(i % 3 ? '#c8261e' : '#a51c18'));
    g.add(pg);
    const loads = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), np);
    const lm = new THREE.Matrix4(), lq = new THREE.Quaternion(), ls = new THREE.Vector3(), lp = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    spots.forEach((o, i) => {
      lq.setFromAxisAngle(Y, o.rot);
      lm.compose(lp.set(o.x, o.y + 1.7 * o.scale, o.z), lq, ls.set(0.9 + r() * 0.5, 0.4 + r() * 0.3, 0.55 + r() * 0.3));
      loads.setMatrixAt(i, lm);
      loads.setColorAt(i, cc.set(['#d8c8a0', '#8a5a3a', '#2f4f8a', '#e8e2d0', '#6a7a3a'][Math.floor(r() * 5)]));
    });
    loads.castShadow = true;
    g.add(loads);
    // hawkers under big faded umbrellas along the bank: tea, peanuts, fruit, paan
    const nu = 18;
    const canopy = new THREE.InstancedMesh(new THREE.ConeGeometry(1.6, 0.7, 8).translate(0, 2.6, 0), new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), nu);
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 4).translate(0, 1.3, 0), new THREE.MeshStandardMaterial({ color: '#3a3530' }), nu);
    const stall = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.8, 1).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), nu);
    for (let i = 0; i < nu; i++) {
      lp.set(side * (5 + r() * 18), 1.4, (r() - 0.5) * (len - 20));
      lq.setFromAxisAngle(Y, r() * 6);
      lm.compose(lp, lq, ls.set(1, 1, 1));
      canopy.setMatrixAt(i, lm); pole.setMatrixAt(i, lm); stall.setMatrixAt(i, lm);
      canopy.setColorAt(i, cc.set(['#2f6fb8', '#c0392b', '#e0b030', '#2f8a5a', '#7a3a8a', '#d86a2a'][Math.floor(r() * 6)]));
      stall.setColorAt(i, cc.set(['#8a6a4a', '#b89a6a', '#5a4a3a'][Math.floor(r() * 3)]));
    }
    canopy.castShadow = true;
    g.add(canopy, pole, stall);
  }
  // luggage, sacks and boxes on the pontoon
  const lug = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), 60);
  const m = new THREE.Matrix4(), c = new THREE.Color(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  for (let i = 0; i < 60; i++) {
    const k = 0.5 + r() * 0.6;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6);
    m.compose(pv.set(-px + (r() - 0.5) * (W - 3), 1.35, (r() - 0.5) * (len - 10)), q, sv.set(k * 1.4, k * 0.8, k));
    lug.setMatrixAt(i, m);
    lug.setColorAt(i, c.set(['#d8c8a0', '#8a6a4a', '#3b5a7a', '#b8423a', '#e8e2d0'][Math.floor(r() * 5)]));
  }
  g.add(lug);

  // terminal building on the bank. Small ghats: a long low building with a red tiled roof and a verandah.
  const tw = big ? 40 : 16, tl = big ? Math.min(len, 160) : 70, th = big ? 14 : 4.6;
  const ft = facadeTex();
  const fm = ft.map.clone(); fm.needsUpdate = true; fm.repeat.set(tl / 16, th / 12.8);
  const fe = ft.emissive.clone(); fe.needsUpdate = true; fe.repeat.copy(fm.repeat);
  const faceM = big
    ? new THREE.MeshStandardMaterial({ map: fm, emissiveMap: fe, emissive: '#ffffff', emissiveIntensity: 0, color: '#eadfc6', roughness: 0.9 })
    : new THREE.MeshStandardMaterial({ color: '#efebe2', emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.9 });
  const plainM = new THREE.MeshStandardMaterial({ color: big ? '#e8dcc0' : '#e0d6c2', roughness: 0.9 });
  const term = new THREE.Mesh(new THREE.BoxGeometry(tw, th, tl), [faceM, faceM, plainM, plainM, plainM, plainM]);
  term.position.set(side * (40 + tw / 2), 1.5 + th / 2, 0);
  g.add(term);
  if (big) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(tw + 0.4, 1.2, tl + 0.4), new THREE.MeshStandardMaterial({ color: '#0b5d3b' }));
    band.position.set(side * (40 + tw / 2), 1.5 + th - 1, 0);
    g.add(band);
  } else {
    // red tiled hip roof (a long ridge) overhanging a verandah with a dark railing
    const rs = new THREE.Shape();
    const hw = tw / 2 + 2.2;
    rs.moveTo(-hw, 0); rs.lineTo(hw, 0); rs.lineTo(0, 3.4); rs.closePath();
    const rg = new THREE.ExtrudeGeometry(rs, { depth: tl + 3, bevelEnabled: false });
    rg.translate(0, 0, -(tl + 3) / 2);
    const roofT = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: '#b5523b', roughness: 0.85 }));
    roofT.position.set(side * (40 + tw / 2), 1.5 + th, 0);
    g.add(roofT);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1, tl), new THREE.MeshStandardMaterial({ color: '#2b2f33' }));
    rail.position.set(side * 38.2, 2.1, 0);
    g.add(rail);
    for (let z = -tl / 2; z <= tl / 2; z += 5) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(0.35, th, 0.35), plainM);
      c.position.set(side * 38, 1.5 + th / 2, z);
      g.add(c);
    }
  }
  // arched windows painted as dark boxes
  const win = new THREE.MeshStandardMaterial({ color: '#33424a', emissive: '#ffcf80', emissiveIntensity: 0 });
  for (let z = -tl / 2 + 5; z < tl / 2 - 3; z += 6) {
    for (let fl = 0; fl < (big ? 3 : 1); fl++) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.2, big ? 2.4 : 1.6), win);
      w.position.set(side * 40 - side * 0.1, (big ? 3.4 : 3.2) + fl * 4, z);
      g.add(w);
    }
  }
  g.userData.windowMat = win;
  // sign on the pontoon roof
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshStandardMaterial({ map: signTexture(opts.bn, opts.en), emissive: '#ffffff', emissiveIntensity: 0, side: THREE.DoubleSide, fog: false }));
  sign.material.emissiveMap = sign.material.map;
  sign.position.set(-px, 8, 0);
  sign.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
  g.add(sign);
  g.userData.signMat = sign.material;
  // lamp posts that light up at night
  const lampM = new THREE.MeshBasicMaterial({ color: '#332a1a' });
  for (let z = -len / 2 + 10; z < len / 2; z += 30) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.5, 6, 4), lampM);
    l.position.set(-px, 5, z);
    g.add(l);
  }
  g.userData.lampMat = lampM;
  g.userData.pontoonX = -px;    // local x of the pontoon centre
  g.userData.outerX = -px - side * (W / 2);  // local x of the outer (water) edge
  g.userData.W = W;
  g.userData.len = len; g.userData.gap = gap; g.userData.gangZ = gangZ;   // for the people walking about (life.js)
  g.userData.setNight = (n) => {
    win.emissiveIntensity = n * 1.5;
    faceM.emissiveIntensity = n * 1.2;
    sign.material.emissiveIntensity = n * 0.9;
    lampM.color.set(n > 0.3 ? '#ffd890' : '#332a1a');
  };
  g.traverse((o) => { if (o.isMesh && !o.isInstancedMesh) { o.castShadow = true; o.receiveShadow = true; } });
  mergeStatic(g);
  return g;
}
