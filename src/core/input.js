// Steering, throttle and camera input from touch, mouse and keyboard.
// steer: -1 (hard to port) .. 1 (hard to starboard). Throttle steps are handled by the game through onThrottle.
// Modes:
//   'wheel'   (default) a ship's wheel on screen: drag round it to turn; let go and it springs back to
//             the middle. Dragging anywhere else turns the camera round the launch (360°),
//             and a pinch (or the mouse wheel) zooms.
//   'drag'    drag left/right anywhere on the screen to steer (springs back).
//   'buttons' hold ◀ ▶ to steer; dragging the screen turns the camera.
const WHEEL_TURN = 160;   // degrees of wheel from centre to hard over

export class Input {
  constructor(surface) {
    this.steer = 0;
    this.mode = 'wheel';
    this.enabled = false;
    this.keys = {};
    this.dragId = null;
    this.dragX0 = 0;
    this.dragSteer = 0;
    this.btnSteer = 0;
    this.wheelAngle = 0;          // degrees, + = starboard
    this.orbitDX = 0; this.orbitDY = 0; this.zoom = 0;   // camera gestures, consumed by the game
    this.onThrottle = () => {};
    this.onHorn = () => {};
    this.onCamReset = () => {};
    this.surface = surface;
    this.knob = document.getElementById('dragKnob');
    this.pointers = new Map();

    // ---- the screen: steering drag, or camera orbit and pinch zoom ----
    surface.addEventListener('pointerdown', (e) => {
      if (!this.enabled) return;
      surface.setPointerCapture?.(e.pointerId);
      if (this.mode === 'drag') {
        if (this.dragId !== null) return;
        this.dragId = e.pointerId;
        this.dragX0 = e.clientX;
        this.dragSteer = 0;
        this.showKnob(e.clientX, e.clientY, 0);
        return;
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // a double tap puts the camera back behind the launch
      const now = performance.now();
      if (now - (this.lastTap || 0) < 300) this.onCamReset();
      this.lastTap = now;
    });
    surface.addEventListener('pointermove', (e) => {
      if (this.mode === 'drag') {
        if (e.pointerId !== this.dragId) return;
        const range = Math.min(110, window.innerWidth * 0.22);
        this.dragSteer = Math.max(-1, Math.min(1, (e.clientX - this.dragX0) / range));
        this.showKnob(null, null, this.dragSteer);
        return;
      }
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      if (this.pointers.size === 1) {
        this.orbitDX += e.clientX - p.x;
        this.orbitDY += e.clientY - p.y;
      } else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        const d0 = Math.hypot(a.x - b.x, a.y - b.y);
        p.x = e.clientX; p.y = e.clientY;
        const [a2, b2] = [...this.pointers.values()];
        const d1 = Math.hypot(a2.x - b2.x, a2.y - b2.y);
        this.zoom += (d0 - d1) / 200;
        return;
      }
      p.x = e.clientX; p.y = e.clientY;
    });
    const end = (e) => {
      this.pointers.delete(e.pointerId);
      if (e.pointerId !== this.dragId) return;
      this.dragId = null; this.dragSteer = 0;
      this.knob?.classList.add('hide');
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
    surface.addEventListener('wheel', (e) => { if (this.enabled) { this.zoom += e.deltaY / 600; e.preventDefault(); } }, { passive: false });

    // ---- the ship's wheel ----
    this.wheelEl = document.getElementById('wheel');
    this.wheelSvg = document.getElementById('wheelSvg');
    this.wheelRot = document.getElementById('wheelRot');
    this.rudderEl = document.querySelector('#rudder i');
    if (this.wheelSvg) {
      let wid = null, lastA = 0, moved = 0, onHub = false;
      const ang = (e) => {
        const r = this.wheelSvg.getBoundingClientRect();
        return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
      };
      this.wheelSvg.addEventListener('pointerdown', (e) => {
        if (!this.enabled || wid !== null) return;
        e.preventDefault(); e.stopPropagation();
        wid = e.pointerId; lastA = ang(e); moved = 0; this.centreT = 0;
        const r = this.wheelSvg.getBoundingClientRect();
        onHub = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width * 0.22;
        this.wheelSvg.setPointerCapture?.(e.pointerId);
        this.wheelEl.classList.add('on');
      });
      this.wheelSvg.addEventListener('pointermove', (e) => {
        if (e.pointerId !== wid) return;
        const a = ang(e);
        let d = a - lastA;
        if (d > 180) d -= 360;
        if (d < -180) d += 360;
        lastA = a;
        // ignore the finger passing over the hub: near the centre a tiny move is a huge angle
        const r = this.wheelSvg.getBoundingClientRect();
        if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < r.width * 0.2) return;
        d = Math.max(-30, Math.min(30, d));
        moved += Math.abs(d);
        if (!onHub) this.wheelAngle = Math.max(-WHEEL_TURN, Math.min(WHEEL_TURN, this.wheelAngle + d));
      });
      const wend = (e) => {
        if (e.pointerId !== wid) return;
        wid = null;
        this.wheelEl.classList.remove('on');
        this.centreT = 1;   // let go: the wheel springs back to the middle
      };
      this.wheelSvg.addEventListener('pointerup', wend);
      this.wheelSvg.addEventListener('pointercancel', wend);
    }

    window.addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      if (e.repeat) return;
      this.keys[e.code] = true;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.onThrottle(1);
      if (e.code === 'ArrowDown' || e.code === 'KeyS') this.onThrottle(-1);
      if (e.code === 'Space' || e.code === 'KeyH') { this.onHorn(); e.preventDefault(); }
      if (e.code === 'KeyX') this.centreT = 1;
    });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    window.addEventListener('blur', () => { this.keys = {}; this.btnSteer = 0; });

    // hold-to-steer buttons
    const hold = (id, dir) => {
      const b = document.getElementById(id);
      if (!b) return;
      const on = (e) => { e.preventDefault(); this.btnSteer = dir; b.classList.add('on'); };
      const off = () => { if (this.btnSteer === dir) this.btnSteer = 0; b.classList.remove('on'); };
      b.addEventListener('pointerdown', on);
      b.addEventListener('pointerup', off);
      b.addEventListener('pointerleave', off);
      b.addEventListener('pointercancel', off);
    };
    hold('stL', -1);
    hold('stR', 1);
  }

  showKnob(x, y, s) {
    const k = this.knob;
    if (!k) return;
    if (x !== null) { k.style.left = x + 'px'; k.style.top = y + 'px'; }
    k.classList.remove('hide');
    k.firstElementChild.style.transform = `translateX(${s * 40}px)`;
  }

  // the camera gestures since the last call
  takeCamera() {
    const o = { dx: this.orbitDX, dy: this.orbitDY, zoom: this.zoom };
    this.orbitDX = this.orbitDY = this.zoom = 0;
    return o;
  }

  update(dt) {
    let target = 0;
    const kl = this.keys.ArrowLeft || this.keys.KeyA;
    const kr = this.keys.ArrowRight || this.keys.KeyD;
    if (this.mode === 'wheel') {
      // keys turn the wheel (it stays where it is left, like the real thing)
      if (kl || kr) { this.wheelAngle = Math.max(-WHEEL_TURN, Math.min(WHEEL_TURN, this.wheelAngle + ((kr ? 1 : 0) - (kl ? 1 : 0)) * 240 * dt)); this.centreT = 0; this.keyHeld = true; }
      else if (this.keyHeld) { this.keyHeld = false; this.centreT = 1; }   // keys released: back to the middle
      if (this.centreT) {
        this.wheelAngle *= Math.max(0, 1 - dt * 9);
        if (Math.abs(this.wheelAngle) < 1) { this.wheelAngle = 0; this.centreT = 0; }
      }
      target = this.wheelAngle / WHEEL_TURN;
      // the rudder follows the wheel a little behind, as the steering gear works
      this.steer += (target - this.steer) * Math.min(1, dt * 4);
    } else {
      if (kl || kr) target = (kr ? 1 : 0) - (kl ? 1 : 0);
      else if (this.mode === 'buttons') target = this.btnSteer;
      else target = this.dragSteer || this.btnSteer;
      // keys and buttons ease in, drag follows the finger directly
      if (this.dragId !== null && !kl && !kr) this.steer = target;
      else this.steer += (target - this.steer) * Math.min(1, dt * 5);
    }
    if (!this.enabled) this.steer = 0;
    this.drawWheel();
  }

  drawWheel() {
    if (this.wheelRot) this.wheelRot.setAttribute('transform', `rotate(${this.wheelAngle.toFixed(1)})`);
    if (this.rudderEl) {
      const s = this.steer;
      this.rudderEl.style.left = (s < 0 ? 50 + s * 50 : 50) + '%';
      this.rudderEl.style.width = Math.abs(s * 50) + '%';
    }
  }

  reset() {
    this.steer = 0; this.dragSteer = 0; this.btnSteer = 0; this.dragId = null; this.wheelAngle = 0; this.centreT = 0;
    this.pointers.clear();
    this.orbitDX = this.orbitDY = this.zoom = 0;
    this.knob?.classList.add('hide');
    this.drawWheel();
  }
}
