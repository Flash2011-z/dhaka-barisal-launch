/* Procedural sound: engine hum, water, rain, horn, thunder. No audio files needed.
   Swap in real recordings later (launch horn, engine, ghat crowd) for a much richer feel. */
window.Sound = (function () {
  var ctx = null, master = null, muted = false, g = {}, ready = false;

  function noiseBuf() {
    var b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function loopNoise(type, freq, q) {
    var s = ctx.createBufferSource(); s.buffer = noiseBuf(); s.loop = true;
    var f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    var gn = ctx.createGain(); gn.gain.value = 0;
    s.connect(f); f.connect(gn); gn.connect(master); s.start();
    return gn;
  }

  function init() {
    if (ready) { if (ctx && ctx.state === "suspended") ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { return; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
    // engine: two low oscillators through a low-pass filter, with a slow wobble
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = "sawtooth"; o1.frequency.value = 46; o2.type = "square"; o2.frequency.value = 23;
    var lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 170;
    g.eng = ctx.createGain(); g.eng.gain.value = 0;
    var lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 6; lg.gain.value = 3;
    lfo.connect(lg); lg.connect(o1.frequency);
    o1.connect(lp); o2.connect(lp); lp.connect(g.eng); g.eng.connect(master);
    o1.start(); o2.start(); lfo.start();
    g.water = loopNoise("lowpass", 480);
    g.rain = loopNoise("highpass", 1800);
    ready = true;
    if (ctx.state === "suspended") ctx.resume();
  }

  function ramp(node, v) {
    if (!ready) return;
    node.gain.setTargetAtTime(v, ctx.currentTime, 0.4);
  }
  function setLevels(l) {
    if (!ready) return;
    ramp(g.eng, (l.eng || 0) * 0.35);
    ramp(g.water, (l.water || 0) * 0.18);
    ramp(g.rain, (l.rain || 0) * 0.22);
  }
  function horn(long) {
    if (!ready || muted) return;
    var t = ctx.currentTime, len = long ? 1.6 : 0.9;
    [110, 138].forEach(function (f) {
      var o = ctx.createOscillator(), gn = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = "sawtooth"; o.frequency.value = f; lp.type = "lowpass"; lp.frequency.value = 600;
      gn.gain.setValueAtTime(0, t); gn.gain.linearRampToValueAtTime(0.25, t + 0.08);
      gn.gain.setValueAtTime(0.25, t + len - 0.25); gn.gain.linearRampToValueAtTime(0, t + len);
      o.connect(lp); lp.connect(gn); gn.connect(master); o.start(t); o.stop(t + len + 0.05);
    });
  }
  function thunder() {
    if (!ready || muted) return;
    var t = ctx.currentTime, s = ctx.createBufferSource(); s.buffer = noiseBuf();
    var f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 140;
    var gn = ctx.createGain(); gn.gain.setValueAtTime(0.0001, t);
    gn.gain.exponentialRampToValueAtTime(0.7, t + 0.05); gn.gain.exponentialRampToValueAtTime(0.001, t + 1.8);
    s.connect(f); f.connect(gn); gn.connect(master); s.start(t); s.stop(t + 1.9);
  }
  function ding() {
    if (!ready || muted) return;
    var t = ctx.currentTime, o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = "sine"; o.frequency.value = 880;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(0.2, t + 0.01);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(gn); gn.connect(master); o.start(t); o.stop(t + 0.55);
  }
  function setMuted(m) {
    muted = !!m;
    if (ready) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
  }
  return { init: init, setLevels: setLevels, horn: horn, thunder: thunder, ding: ding, setMuted: setMuted };
})();
