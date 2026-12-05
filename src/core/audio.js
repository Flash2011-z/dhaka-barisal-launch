// Sound. Everything is synthesised so the game works with no files.
// To use real recordings, put any of these in public/audio/ (as .mp3, .m4a or .wav) and they replace the
// synthetic version (the ones shipped and their licences are listed in public/audio/CREDITS.md):
//   horn.mp3  engine.mp3 (loop)  crowd.mp3 (loop)  water.mp3 (loop)  crash.mp3  rain.mp3 (loop)  thunder.mp3
// and azan.mp3: the call to prayer heard from the bank at sunset (there is no synthetic version of this one)
const FILES = ['horn', 'engine', 'crowd', 'water', 'crash', 'rain', 'thunder', 'azan'];

let ctx = null;
let master = null;
let muted = false;
let ready = false;
const buf = {};
const loops = {};
let engOsc = [];
let engFilter = null;
let alarmT = 0;

function noiseBuffer(sec = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function loopNoise(type, freq, q = 1) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuffer();
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = 0;
  s.connect(f); f.connect(g); g.connect(master); s.start();
  return { g, f, s };
}

function loopFile(name) {
  const s = ctx.createBufferSource();
  s.buffer = buf[name]; s.loop = true;
  const g = ctx.createGain(); g.gain.value = 0;
  s.connect(g); g.connect(master); s.start();
  return { g, s, file: true };
}

async function loadFiles() {
  await Promise.all(FILES.map(async (n) => {
    for (const ext of ['mp3', 'm4a', 'wav']) {
      try {
        const r = await fetch(`${import.meta.env.BASE_URL}audio/${n}.${ext}`);
        if (!r.ok || !(r.headers.get('content-type') || '').includes('audio')) continue;
        buf[n] = await ctx.decodeAudioData(await r.arrayBuffer());
        return;
      } catch (e) { /* not this one: try the next, else keep the synthetic sound */ }
    }
  }));
  // swap in recorded loops if they loaded
  for (const n of ['engine', 'crowd', 'water', 'rain']) {
    if (buf[n]) { const old = loops[n]; loops[n] = loopFile(n); if (old) old.g.disconnect(); }
  }
}

export const Sound = {
  init() {
    if (ready) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { return; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.6;
    master.connect(ctx.destination);

    // diesel engine: low saw + square through a low-pass, with a chug
    const g = ctx.createGain(); g.gain.value = 0;
    engFilter = ctx.createBiquadFilter(); engFilter.type = 'lowpass'; engFilter.frequency.value = 160;
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 42;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 21;
    const chug = ctx.createOscillator(); chug.frequency.value = 5.5;
    const chugG = ctx.createGain(); chugG.gain.value = 0.35;
    const am = ctx.createGain(); am.gain.value = 0.65;
    chug.connect(chugG); chugG.connect(am.gain);
    o1.connect(engFilter); o2.connect(engFilter); engFilter.connect(am); am.connect(g); g.connect(master);
    o1.start(); o2.start(); chug.start();
    engOsc = [o1, o2, chug];
    loops.engine = { g };

    loops.water = loopNoise('lowpass', 420);
    loops.crowd = loopNoise('bandpass', 900, 0.7);
    loops.wind = loopNoise('bandpass', 500, 0.4);
    loops.rain = loopNoise('highpass', 1400, 0.5);
    // the rush of water along the hull and the hiss of the bow wave, rising with speed
    loops.wash = loopNoise('bandpass', 1800, 0.6);
    // other vessels close by (see near()): the hammering single-cylinder "shallow engine" of a trawler or
    // a nouka, and the deep throb of a bulkhead's or a coaster's diesel
    {
      const n = loopNoise('bandpass', 320, 1.4);
      n.s.disconnect();
      const gate = ctx.createGain(); gate.gain.value = 0;
      const lfo = ctx.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 8.5;
      const lfoG = ctx.createGain(); lfoG.gain.value = 0.5;
      const off = ctx.createConstantSource ? ctx.createConstantSource() : null;
      lfo.connect(lfoG); lfoG.connect(gate.gain);
      if (off) { off.offset.value = 0.5; off.connect(gate.gain); off.start(); }
      n.s.connect(gate); gate.connect(n.f);
      const thud = ctx.createOscillator(); thud.type = 'triangle'; thud.frequency.value = 55;
      const thudG = ctx.createGain(); thudG.gain.value = 0;
      lfoG.connect(thudG.gain);
      thud.connect(thudG); thudG.connect(n.g);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { n.g.disconnect(); n.g.connect(pan); pan.connect(master); }
      lfo.start(); thud.start();
      loops.thump = { g: n.g, lfo, pan };
    }
    {
      const g = ctx.createGain(); g.gain.value = 0;
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 31;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 110;
      const am = ctx.createGain(); am.gain.value = 0.7;
      const beat = ctx.createOscillator(); beat.frequency.value = 3.1;
      const bg = ctx.createGain(); bg.gain.value = 0.3;
      beat.connect(bg); bg.connect(am.gain);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      o.connect(lp); lp.connect(am); am.connect(g);
      if (pan) { g.connect(pan); pan.connect(master); } else g.connect(master);
      o.start(); beat.start();
      loops.rumble = { g, pan };
    }
    ready = true;
    if (ctx.state === 'suspended') ctx.resume();
    loadFiles();
  },

  // levels 0..1; rpm 0..1 changes engine pitch
  set({ engine = 0, rpm = 0.3, water = 0, crowd = 0, wind = 0, rain = 0 } = {}) {
    if (!ready) return;
    const t = ctx.currentTime;
    loops.engine.g.gain.setTargetAtTime(engine * 0.35, t, 0.3);
    loops.water.g.gain.setTargetAtTime(water * (loops.water.file ? 0.6 : 0.16), t, 0.4);
    loops.crowd.g.gain.setTargetAtTime(crowd * (loops.crowd.file ? 0.6 : 0.05), t, 0.4);
    loops.wind.g.gain.setTargetAtTime(wind * 0.12, t, 0.5);
    loops.rain.g.gain.setTargetAtTime(rain * (loops.rain.file ? 0.7 : 0.14), t, 0.6);
    if (!loops.engine.file && engOsc.length) {
      engOsc[0].frequency.setTargetAtTime(38 + rpm * 30, t, 0.5);
      engOsc[1].frequency.setTargetAtTime(19 + rpm * 15, t, 0.5);
      engOsc[2].frequency.setTargetAtTime(4 + rpm * 6, t, 0.5);
      engFilter.frequency.setTargetAtTime(140 + rpm * 160, t, 0.5);
    } else if (loops.engine.s) {
      loops.engine.s.playbackRate.setTargetAtTime(0.8 + rpm * 0.5, t, 0.5);
    }
  },

  // the other vessels nearest the launch. thump: level of the nearest trawler (0..1), its pan (-1 left .. 1
  // right) and its beat (Hz); rumble: the nearest big vessel; wash: the water rushing past at speed (0..1)
  near({ thump = 0, thumpPan = 0, beat = 8.5, rumble = 0, rumblePan = 0, wash = 0 } = {}) {
    if (!ready) return;
    const t = ctx.currentTime;
    loops.thump.g.gain.setTargetAtTime(thump * 0.22, t, 0.3);
    loops.thump.lfo.frequency.setTargetAtTime(beat, t, 0.5);
    if (loops.thump.pan) loops.thump.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, thumpPan)), t, 0.3);
    loops.rumble.g.gain.setTargetAtTime(rumble * 0.3, t, 0.4);
    if (loops.rumble.pan) loops.rumble.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, rumblePan)), t, 0.4);
    loops.wash.g.gain.setTargetAtTime(wash * 0.07, t, 0.4);
  },

  // a horn from another vessel: far (0 near .. 1 far away) muffles and quietens it, pan places it,
  // big gives the deep note of a launch or a coaster, otherwise the higher bray of a bulkhead or trawler
  otherHorn(far = 0.5, pan = 0, big = false, long = false) {
    if (!ready || muted) return;
    const t = ctx.currentTime + 0.02;
    const len = long ? 1.8 : 0.8;
    const out = ctx.createGain(); out.gain.value = 0.9 * (1 - far * 0.8);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900 - far * 650;
    const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    out.connect(lp);
    if (pn) { pn.pan.value = Math.max(-1, Math.min(1, pan)); lp.connect(pn); pn.connect(master); } else lp.connect(master);
    const base = big ? 92 : 150 + Math.random() * 60;
    [[base, 0.16], [base * 1.26, 0.12], [base * 2, 0.04]].forEach(([f, v]) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.1);
      g.gain.setValueAtTime(v, t + len - 0.3);
      g.gain.linearRampToValueAtTime(0, t + len + far * 0.6);   // a far horn's echo off the banks lingers
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + len + 0.7);
    });
  },

  horn(long = false) {
    if (!ready || muted) return;
    const t = ctx.currentTime;
    const len = long ? 2.2 : 1.1;
    if (buf.horn) {
      // a recorded blast: short or long, always dying away rather than cut off
      const s = ctx.createBufferSource(); s.buffer = buf.horn;
      const g = ctx.createGain();
      const L = Math.min(long ? 3.6 : 1.6, buf.horn.duration);
      g.gain.setValueAtTime(0.75, t);
      g.gain.setValueAtTime(0.75, t + L - 0.45);
      g.gain.linearRampToValueAtTime(0.0001, t + L);
      s.connect(g); g.connect(master); s.start(t); s.stop(t + L + 0.05);
      return;
    }
    // ship horn: two detuned low tones with a slight swell
    [[98, 0.22], [123.5, 0.18], [196, 0.06]].forEach(([f, v]) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700; lp.Q.value = 2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.12);
      g.gain.setValueAtTime(v, t + len - 0.35);
      g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(lp); lp.connect(g); g.connect(master);
      o.start(t); o.stop(t + len + 0.05);
    });
  },

  crash(strength = 1) {
    if (!ready || muted) return;
    const t = ctx.currentTime;
    if (buf.crash) {
      const s = ctx.createBufferSource(); s.buffer = buf.crash;
      const g = ctx.createGain(); g.gain.value = Math.min(1, 0.4 + strength * 0.4);
      s.connect(g); g.connect(master); s.start(t); return;
    }
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(1);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.min(0.9, 0.3 + strength * 0.4), t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.2);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 1.3);
    // metal clang
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.6);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.25 * strength, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    o.connect(og); og.connect(master); o.start(t); o.stop(t + 0.75);
  },

  // repeating warning beep while the launch rolls too far; call every frame with level 0..1
  alarm(level, dt) {
    if (!ready || muted || level <= 0) { alarmT = 0; return; }
    alarmT -= dt;
    if (alarmT > 0) return;
    alarmT = level > 0.8 ? 0.28 : 0.6;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = level > 0.8 ? 880 : 660;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.17);
  },

  ding() {
    if (!ready || muted) return;
    const t = ctx.currentTime;
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.18, t + i * 0.12 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.12 + 0.6);
      o.connect(g); g.connect(master); o.start(t + i * 0.12); o.stop(t + i * 0.12 + 0.65);
    });
  },

  // the launch's loudspeaker: a three-note chime from the horn speaker, then a man's voice through it,
  // tinny and crackling (the words are shown on screen; the voice is only its sound)
  pa(sec = 3.2) {
    if (!ready || muted) return;
    const t0 = ctx.currentTime + 0.02;
    const out = ctx.createGain(); out.gain.value = 0.55;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9;
    const sh = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * 3.5); }
    sh.curve = curve;
    out.connect(sh); sh.connect(bp); bp.connect(master);
    [[784, 0], [659, 0.32], [523, 0.64]].forEach(([f, d]) => {
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.25, t0 + d + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + d + 0.55);
      o.connect(g); g.connect(out); o.start(t0 + d); o.stop(t0 + d + 0.6);
    });
    // the voice: a buzzy source with a wandering pitch, chopped into syllables, through two formants
    const t1 = t0 + 1.1, end = t1 + sec;
    const v = ctx.createOscillator(); v.type = 'sawtooth';
    const env = ctx.createGain(); env.gain.value = 0;
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.Q.value = 4;
    const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.Q.value = 6;
    v.connect(f1); v.connect(f2); f1.connect(env); f2.connect(env); env.connect(out);
    let t = t1;
    v.frequency.setValueAtTime(135, t);
    while (t < end) {
      const syl = 0.11 + Math.random() * 0.14;
      const pause = Math.random() < 0.12 ? 0.25 + Math.random() * 0.2 : 0.03;
      v.frequency.linearRampToValueAtTime(115 + Math.random() * 55, t + syl);
      f1.frequency.setValueAtTime(400 + Math.random() * 500, t);
      f2.frequency.setValueAtTime(1100 + Math.random() * 1300, t);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.9 + Math.random() * 0.5, t + syl * 0.3);
      env.gain.linearRampToValueAtTime(0.0001, t + syl);
      t += syl + pause;
    }
    v.start(t1); v.stop(t + 0.1);
    // the crackle of the old amplifier
    const n = ctx.createBufferSource(); n.buffer = noiseBuffer(1);
    n.loop = true;
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0.0001, t0); ng.gain.linearRampToValueAtTime(0.05, t0 + 0.1);
    ng.gain.setValueAtTime(0.05, t); ng.gain.linearRampToValueAtTime(0.0001, t + 0.3);
    n.connect(ng); ng.connect(bp); n.start(t0); n.stop(t + 0.4);
  },

  // the engine-room bell: the master rings down an order (n strokes) and the engine room answers
  // with one softer stroke; a brass bell is a few inharmonic partials with a long ring
  bell(n = 1) {
    if (!ready || muted) return;
    const t0 = ctx.currentTime;
    const stroke = (t, vol, pitch) => {
      [[1, 1], [2.76, 0.45], [5.4, 0.2], [8.9, 0.08]].forEach(([m, a]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = pitch * m;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol * a, t + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6 / Math.sqrt(m));
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 1.7);
      });
    };
    for (let i = 0; i < n; i++) stroke(t0 + i * 0.32, 0.16, 1180);
    stroke(t0 + n * 0.32 + 0.45, 0.07, 980);    // the answer from below
  },

  // thunder: near (0) is a sharp crack then a roll; far (1) is only a low rumble
  thunder(far = 0.5) {
    if (!ready || muted) return;
    const t = ctx.currentTime;
    if (buf.thunder) {
      const s = ctx.createBufferSource(); s.buffer = buf.thunder; s.playbackRate.value = 0.85 + Math.random() * 0.3;
      const g = ctx.createGain(); g.gain.value = 0.9 - far * 0.5;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 4000 - far * 3400;
      s.connect(f); f.connect(g); g.connect(master); s.start(t); return;
    }
    const len = 3.5 + far * 1.5;
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(len + 0.5);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260 - far * 120;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.75 - far * 0.35, t + 0.08 + far * 0.4);
    // a few swells as the roll echoes off the clouds
    for (let k = 1; k < 4; k++) g.gain.exponentialRampToValueAtTime((0.5 - far * 0.2) / k + 0.05, t + 0.4 + k * len / 5 + Math.random() * 0.3);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + len + 0.1);
    if (far < 0.4) {
      const c = ctx.createBufferSource(); c.buffer = noiseBuffer(0.5);
      const cf = ctx.createBiquadFilter(); cf.type = 'bandpass'; cf.frequency.value = 1800; cf.Q.value = 0.6;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.5, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      c.connect(cf); cf.connect(cg); cg.connect(master); c.start(t); c.stop(t + 0.4);
    }
  },

  // One mosque's call to prayer, from a loudspeaker on its minaret somewhere on the bank. rate varies the
  // muezzin's voice a little; set(level, pan, far) is called each frame as the launch moves (far 0 near ..
  // 1 far: the far ones lose their brightness over the water and ring with a little echo off the banks).
  // Returns null without a recording.
  azanVoice({ rate = 1, gain = 1 } = {}) {
    if (!ready || !buf.azan) return null;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = buf.azan; s.playbackRate.value = rate;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180 + Math.random() * 120;   // a small horn speaker
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    // the echo: shared by all the voices, so a chorus of mosques rings over the river
    if (!loops.echo) {
      const d = ctx.createDelay(1.5); d.delayTime.value = 0.38;
      const fb = ctx.createGain(); fb.gain.value = 0.32;
      const elp = ctx.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 1300;
      const out = ctx.createGain(); out.gain.value = 0.55;
      d.connect(elp); elp.connect(fb); fb.connect(d); elp.connect(out); out.connect(master);
      loops.echo = { input: d };
    }
    const send = ctx.createGain(); send.gain.value = 0.2;
    s.connect(hp); hp.connect(lp); lp.connect(g);
    if (pan) { g.connect(pan); pan.connect(master); } else g.connect(master);
    g.connect(send); send.connect(loops.echo.input);
    s.start(t);
    const v = {
      done: false,
      set(level, p, far) {
        if (v.done) return;
        const n = ctx.currentTime;
        g.gain.setTargetAtTime(muted ? 0.0001 : Math.max(0.0001, level * gain * 0.42), n, 0.6);
        lp.frequency.setTargetAtTime(700 + 2600 * (1 - far), n, 0.6);
        send.gain.setTargetAtTime(0.12 + far * 0.4, n, 0.6);
        if (pan) pan.pan.setTargetAtTime(Math.max(-0.9, Math.min(0.9, p)), n, 0.4);
      },
      stop(sec = 2) { if (v.done) return; v.done = true; const n = ctx.currentTime; g.gain.setTargetAtTime(0.0001, n, sec / 3); s.stop(n + sec + 0.2); }
    };
    s.onended = () => { v.done = true; };
    return v;
  },

  // the call to prayer drifting over the water from a mosque on the bank (only with a recording)
  azan() {
    if (!ready || muted || !buf.azan) return false;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = buf.azan;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600;   // heard from across the river
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.32, t + 2);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
    return true;
  },

  // ease all ambient sound down (used when the launch sinks)
  fadeAll(sec = 3) {
    if (!ready) return;
    for (const k in loops) loops[k].g?.gain.setTargetAtTime(0, ctx.currentTime, sec / 3);   // (the PA echo has no level of its own)
  },

  // which recordings were found and decoded (for testing)
  loaded() { return Object.keys(buf); },

  setMuted(m) {
    muted = !!m;
    if (ready) master.gain.setTargetAtTime(muted ? 0 : 0.6, ctx.currentTime, 0.05);
  }
};
