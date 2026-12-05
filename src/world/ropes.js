import * as THREE from 'three';

// Mooring ropes at the ghat: the crew heave a line from the bow and one from the stern across to the
// pontoon's bollards. Each rope flies out in an arc, lands, then is hauled taut as she is made fast.
const N = 24;

export class Ropes {
  constructor(scene) {
    this.scene = scene;
    this.sets = [];
    this.mat = new THREE.MeshStandardMaterial({ color: '#c9ae72', roughness: 1 });
    this.pts = Array.from({ length: N }, () => new THREE.Vector3());
  }

  // boat: the vessel (x, s, heading, len, beam); berth: { x, s, h }; side: the pontoon's bank (+1 right, -1 left)
  throwFrom(mesh, boat, berth, side, instant = false) {
    if (this.sets.some((st) => st.boat === boat)) return;
    const lines = [0, 1].map(() => {
      const l = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
      l.frustumCulled = false;
      l.castShadow = true;
      this.scene.add(l);
      return l;
    });
    const deckY = (mesh?.userData.deckY ?? 2.35) + 0.9;
    this.sets.push({ boat, berth, side, lines, t: instant ? 5 : 0, deckY });
  }

  release(boat) {
    this.sets = this.sets.filter((st) => {
      if (st.boat !== boat) return true;
      for (const l of st.lines) { this.scene.remove(l); l.geometry.dispose(); }
      return false;
    });
  }

  clear() { for (const st of this.sets.slice()) this.release(st.boat); }

  update(dt) {
    for (const st of this.sets) {
      st.t += dt;
      const b = st.boat, B = st.berth;
      const fx = Math.sin(b.heading), fz = -Math.cos(b.heading);
      // across to the pontoon, square to the berth
      const px = Math.cos(B.h) * st.side, pz = Math.sin(B.h) * st.side;
      const bfx = Math.sin(B.h), bfz = -Math.cos(B.h);
      st.lines.forEach((line, k) => {
        const o = k === 0 ? b.len * 0.4 : -b.len * 0.44;           // bow, stern
        const delay = k * 0.35;
        const t = Math.max(0, st.t - delay);
        // the fairlead on the launch's side, and the bollard on the pontoon a little fore or aft of it
        const ax = b.x + fx * o + px * (b.beam / 2), az = -b.s + fz * o + pz * (b.beam / 2), ay = st.deckY;
        const lead = k === 0 ? 7 : -7;
        const bx = B.x + bfx * (o + lead) + px * (b.beam / 2 + 4.5), bz = -B.s + bfz * (o + lead) + pz * (b.beam / 2 + 4.5), by = 1.7;
        const fly = Math.min(1, t / 0.7);              // the throw
        const tx = ax + (bx - ax) * fly, tz = az + (bz - az) * fly;
        const ty = ay + (by - ay) * fly + Math.sin(fly * Math.PI) * 3.5;
        // slack while it flies, then hauled in
        const sag = fly < 1 ? 1.2 : Math.max(0.15, 1.6 - (t - 0.7) * 1.1);
        line.visible = t > 0;
        // once hauled taut and still, the rope stops changing
        if (!line.visible || (st.t > 5 && line.userData.done)) return;
        for (let i = 0; i < N; i++) {
          const u = i / (N - 1);
          this.pts[i].set(ax + (tx - ax) * u, ay + (ty - ay) * u - Math.sin(u * Math.PI) * sag, az + (tz - az) * u);
        }
        line.geometry.dispose();
        line.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(this.pts), N, 0.08, 5);
        line.userData.done = st.t > 5;
      });
    }
  }
}
