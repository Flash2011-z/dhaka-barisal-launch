// Dev tool: prepare sound recordings for public/audio/ using Chrome's audio decoder (no ffmpeg needed).
//   node tools/audioprep.mjs analyze <file>...        loudness every 0.25 s, to find the part to keep
//   node tools/audioprep.mjs cut <jobs.json>          jobs: [{ in, out, start, end, rate, fade, loop, gain }]
// Output is mono 16-bit WAV, peak-normalised, with short fades (or a crossfaded seam for loops).
import puppeteer from 'puppeteer-core';
import fs from 'fs';

const [, , mode, ...rest] = process.argv;
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
const page = await browser.newPage();
await page.goto('about:blank');
await page.evaluate(() => {
  window.decode = async (b64) => {
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const ctx = new OfflineAudioContext(1, 1, 44100);
    return ctx.decodeAudioData(bin.buffer);
  };
  window.mono = (buf) => {
    const out = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / buf.numberOfChannels; }
    return out;
  };
});

if (mode === 'analyze') {
  for (const f of rest) {
    const res = await page.evaluate(async (b64) => {
      const buf = await decode(b64);
      const d = mono(buf), sr = buf.sampleRate, w = Math.floor(sr * 0.25), env = [];
      for (let i = 0; i + w <= d.length; i += w) { let s = 0; for (let k = i; k < i + w; k++) s += d[k] * d[k]; env.push(Math.round(Math.sqrt(s / w) * 1000)); }
      return { dur: +(d.length / sr).toFixed(2), sr, ch: buf.numberOfChannels, env };
    }, fs.readFileSync(f).toString('base64'));
    console.log(f, 'dur', res.dur, 'sr', res.sr, 'ch', res.ch);
    console.log('  rms x1000 per 0.25 s:', res.env.join(' '));
  }
} else if (mode === 'cut') {
  const jobs = JSON.parse(fs.readFileSync(rest[0], 'utf8'));
  for (const j of jobs) {
    const b64 = await page.evaluate(async (b64, j) => {
      const buf = await decode(b64);
      const sr0 = buf.sampleRate, d0 = mono(buf);
      const a = Math.floor((j.start || 0) * sr0), b = Math.min(d0.length, Math.floor((j.end || d0.length / sr0) * sr0));
      // resample by rendering through an offline context
      const rate = j.rate || 22050;
      const src = new AudioBuffer({ length: b - a, numberOfChannels: 1, sampleRate: sr0 });
      src.copyToChannel(d0.slice(a, b), 0);
      const len = Math.ceil((b - a) * rate / sr0);
      const oc = new OfflineAudioContext(1, len, rate);
      const s = oc.createBufferSource(); s.buffer = src; s.connect(oc.destination); s.start();
      const r = await oc.startRendering();
      let d = r.getChannelData(0).slice();
      if (j.loop) {
        // crossfade the tail into the head so the loop has no seam
        const x = Math.floor(rate * j.loop), n = d.length - x;
        const o = new Float32Array(n);
        for (let i = 0; i < n; i++) o[i] = d[i];
        for (let i = 0; i < x; i++) { const t = i / x; o[i] = d[i] * t + d[n + i] * (1 - t); }
        d = o;
      } else {
        const fi = Math.floor(rate * (j.fadeIn ?? 0.02)), fo = Math.floor(rate * (j.fade ?? 0.3));
        for (let i = 0; i < fi; i++) d[i] *= i / fi;
        for (let i = 0; i < fo; i++) d[d.length - 1 - i] *= i / fo;
      }
      let peak = 0;
      for (const v of d) peak = Math.max(peak, Math.abs(v));
      const g = (j.gain ?? 0.9) / (peak || 1);
      const wav = new DataView(new ArrayBuffer(44 + d.length * 2));
      const str = (o, t) => { for (let i = 0; i < t.length; i++) wav.setUint8(o + i, t.charCodeAt(i)); };
      str(0, 'RIFF'); wav.setUint32(4, 36 + d.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
      wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, rate, true);
      wav.setUint32(28, rate * 2, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); str(36, 'data'); wav.setUint32(40, d.length * 2, true);
      for (let i = 0; i < d.length; i++) wav.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * g)) * 32767, true);
      const u8 = new Uint8Array(wav.buffer);
      let s2 = '';
      for (let i = 0; i < u8.length; i += 0x8000) s2 += String.fromCharCode(...u8.subarray(i, i + 0x8000));
      return btoa(s2);
    }, fs.readFileSync(j.in).toString('base64'), j);
    fs.writeFileSync(j.out, Buffer.from(b64, 'base64'));
    console.log('wrote', j.out, fs.statSync(j.out).size, 'bytes');
  }
}
await browser.close();
