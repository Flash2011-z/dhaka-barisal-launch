// A Bangla voice for the launch's loudspeaker, from the device's own text-to-speech (the Web Speech API).
// Android phones have one in Google's speech engine (Bangla, Bangladesh); on a computer, Microsoft Edge has
// natural Bangla voices online. Where there is no Bangla voice at all, nothing is spoken (the chime plays
// and the words are shown), rather than an English voice mangling Bangla words.

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voice = null;
let muted = false;
let current = null;   // a recorded announcement that is playing

function pick() {
  if (!synth) return;
  const vs = synth.getVoices();
  const bn = vs.filter((v) => /^bn([-_]|$)/i.test(v.lang));
  // Bangladesh first, then any Bangla; natural (online) voices sound far better than the old offline ones
  const rank = (v) => (/BD/i.test(v.lang) ? 0 : 2) + (/natural|online|google/i.test(v.name) ? 0 : 1);
  bn.sort((a, b) => rank(a) - rank(b));
  voice = bn[0] || null;
}
if (synth) {
  pick();
  synth.addEventListener?.('voiceschanged', pick);
}

export const Speech = {
  // is there a Bangla voice on this device?
  ready() { if (!voice) pick(); return !!voice; },
  voiceName() { return voice ? voice.name : ''; },
  say(text, { rate = 0.95, pitch = 0.95, volume = 1 } = {}) {
    if (!synth || muted || !this.ready()) return false;
    synth.cancel();
    if (current) { current.pause(); current = null; }
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = rate; u.pitch = pitch; u.volume = volume;
    synth.speak(u);
    return true;
  },
  // a recording, if one is in public/audio/pa/ (for example a real supervisor, or your own voice), else the
  // Bangla voice reading the text
  sayOr(file, text) {
    if (muted) return;
    this.stop();
    const a = new Audio(`${import.meta.env.BASE_URL}audio/pa/${file}.mp3`);
    current = a;
    a.onerror = () => { if (current === a) { current = null; this.say(text); } };
    a.play().catch(() => { if (current === a && !a.error) { current = null; this.say(text); } });
  },
  stop() { synth?.cancel(); if (current) { current.pause(); current = null; } },
  pause(on) {
    if (current) { if (on) current.pause(); else current.play().catch(() => {}); }
    if (!synth) return;
    if (on) synth.pause(); else synth.resume();
  },
  setMuted(m) { muted = !!m; if (muted) synth?.cancel(); }
};
