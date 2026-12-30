import { createMusic } from './music.js';
import { impulse, noiseBuffer, reverb, clamp } from './util.js';

let ctx = null, master, sfx, musicBus, verb, noise, crush, music = null;
let sfxOn = true, musicOn = true, muted = false, pendingSong = null, pendingLayers = [], live = false;
const R = Math.random;

function build() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2;
  master.connect(comp); comp.connect(ctx.destination);
  sfx = ctx.createGain(); sfx.gain.value = sfxOn ? 0.85 : 0; sfx.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.42 : 0; musicBus.connect(master);
  verb = reverb(ctx, impulse(ctx, 1.6, 2.6, R), 0.28, sfx);
  noise = noiseBuffer(ctx, R);
  crush = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.2); }
  crush.curve = curve;
  crush.connect(sfx);
  music = createMusic(ctx, musicBus);
  music.layers(pendingLayers);
  return true;
}

function out(pan = 0, send = 0, drive = false) {
  const g = ctx.createGain();
  let node = g;
  if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
  node.connect(drive ? crush : sfx);
  if (send) { const s = ctx.createGain(); s.gain.value = send; node.connect(s); s.connect(verb); }
  return g;
}

function env(g, t, peak, attack, decay) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone({ type = 'sine', f0, f1 = f0, t = 0, dur = 0.1, vol = 0.3, attack = 0.002, pan = 0, send = 0, drive = false, curve = 'exp' }) {
  const at = ctx.currentTime + t, o = ctx.createOscillator(), g = out(pan, send, drive);
  o.type = type;
  o.frequency.setValueAtTime(f0, at);
  if (f1 !== f0) curve === 'exp' ? o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), at + dur) : o.frequency.linearRampToValueAtTime(f1, at + dur);
  env(g, at, vol, attack, dur);
  o.connect(g); o.start(at); o.stop(at + attack + dur + 0.05);
}

function hiss({ type = 'bandpass', f0, f1 = f0, q = 1, t = 0, dur = 0.1, vol = 0.3, attack = 0.002, pan = 0, send = 0, drive = false }) {
  const at = ctx.currentTime + t, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = out(pan, send, drive);
  s.buffer = noise;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, at);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + dur);
  env(g, at, vol, attack, dur);
  s.connect(f); f.connect(g);
  s.start(at, R() * 1.5); s.stop(at + attack + dur + 0.05);
}

const v = (x, k = 0.06) => x * (1 + (R() - 0.5) * 2 * k);

const SOUNDS = {
  shoot(p, q) {
    tone({ f0: v(240), f1: 55, dur: 0.11, vol: 0.55 * q, pan: p, drive: true });
    hiss({ f0: v(2400), f1: 700, q: 0.9, dur: 0.07, vol: 0.45 * q, pan: p });
    tone({ type: 'square', f0: v(1300), f1: 380, dur: 0.025, vol: 0.08 * q, pan: p });
    hiss({ type: 'lowpass', f0: 900, f1: 200, dur: 0.16, vol: 0.22 * q, pan: p, send: 0.15 });
  },
  enemyShoot(p, q) {
    tone({ f0: v(170), f1: 48, dur: 0.12, vol: 0.4 * q, pan: p, drive: true });
    hiss({ f0: v(1500), f1: 400, q: 1.1, dur: 0.08, vol: 0.32 * q, pan: p });
    hiss({ type: 'lowpass', f0: 700, f1: 150, dur: 0.18, vol: 0.18 * q, pan: p, send: 0.2 });
  },
  rocket(p, q) {
    tone({ f0: v(150), f1: 45, dur: 0.16, vol: 0.45 * q, pan: p, drive: true });
    hiss({ f0: 500, f1: 3200, q: 1.4, dur: 0.32, vol: 0.38 * q, pan: p, attack: 0.02, send: 0.25 });
    hiss({ type: 'highpass', f0: 3000, dur: 0.12, vol: 0.12 * q, pan: p });
  },
  bounce(p, q, h = 0.5) {
    const f = 1100 + h * 1300;
    tone({ f0: v(f, 0.03), dur: 0.14, vol: 0.18 * q, pan: p, send: 0.35 });
    tone({ f0: v(f * 2.76, 0.03), dur: 0.07, vol: 0.06 * q, pan: p });
    hiss({ type: 'highpass', f0: 4000, dur: 0.025, vol: 0.18 * q, pan: p });
  },
  pop(p, q) {
    hiss({ type: 'lowpass', f0: 1400, f1: 300, dur: 0.08, vol: 0.28 * q, pan: p });
    tone({ f0: v(260), f1: 110, dur: 0.06, vol: 0.18 * q, pan: p });
  },
  clash(p, q) {
    tone({ f0: v(2600, 0.04), dur: 0.3, vol: 0.18 * q, pan: p, send: 0.5 });
    tone({ f0: v(3900, 0.04), dur: 0.18, vol: 0.09 * q, pan: p, send: 0.4 });
    hiss({ type: 'highpass', f0: 3500, f1: 6000, dur: 0.1, vol: 0.3 * q, pan: p });
    tone({ f0: 300, f1: 90, dur: 0.08, vol: 0.25 * q, pan: p, drive: true });
  },
  crate(p, q) {
    hiss({ f0: v(700, 0.1), q: 3, dur: 0.07, vol: 0.55 * q, pan: p });
    tone({ type: 'triangle', f0: v(210), f1: 120, dur: 0.08, vol: 0.35 * q, pan: p });
  },
  crateBreak(p, q) {
    for (let i = 0; i < 4; i++) { hiss({ f0: v(600 + i * 250, 0.15), q: 3, t: i * 0.028, dur: 0.07, vol: 0.45 * q, pan: p }); tone({ type: 'triangle', f0: v(180 + i * 30), f1: 90, t: i * 0.028, dur: 0.08, vol: 0.22 * q, pan: p }); }
    hiss({ f0: 1400, f1: 300, q: 0.8, dur: 0.3, vol: 0.35 * q, pan: p, send: 0.2 });
  },
  explode(p, q, big) {
    const k = big ? 1.4 : 1;
    tone({ f0: 110 * (big ? 0.8 : 1), f1: 26, dur: 0.75 * k, vol: 0.85 * q, pan: p * 0.5, drive: true });
    hiss({ type: 'lowpass', f0: 3200, f1: 120, dur: 0.9 * k, vol: 0.7 * q, pan: p * 0.5, send: 0.4, attack: 0.004 });
    hiss({ type: 'highpass', f0: 1800, dur: 0.06, vol: 0.45 * q, pan: p });
    for (let i = 0; i < 7; i++) hiss({ f0: v(1800, 0.4), q: 2, t: 0.08 + R() * 0.6 * k, dur: 0.03, vol: (0.12 + R() * 0.1) * q, pan: p + (R() - 0.5) * 0.6 });
  },
  mine(p, q) {
    tone({ type: 'triangle', f0: 170, f1: 90, dur: 0.1, vol: 0.35 * q, pan: p });
    hiss({ f0: 500, q: 2, dur: 0.05, vol: 0.25 * q, pan: p });
    tone({ f0: 1800, t: 0.12, dur: 0.05, vol: 0.08 * q, pan: p });
  },
  fuse(p, q) { for (let i = 0; i < 5; i++) tone({ type: 'square', f0: 2200, t: i * 0.1, dur: 0.03, vol: 0.07 * q, pan: p }); },
  empty() { tone({ type: 'square', f0: 150, f1: 100, dur: 0.05, vol: 0.2 }); hiss({ f0: 3000, q: 2, dur: 0.025, vol: 0.14 }); },
  blocked(p, q) { hiss({ type: 'lowpass', f0: 600, f1: 200, dur: 0.07, vol: 0.3 * q, pan: p }); tone({ f0: 120, f1: 70, dur: 0.06, vol: 0.25 * q, pan: p }); },
  click() { tone({ type: 'triangle', f0: 880, f1: 1320, dur: 0.05, vol: 0.12 }); },
  back() { tone({ type: 'triangle', f0: 990, f1: 660, dur: 0.06, vol: 0.1 }); },
  go() { for (const [i, f] of [523, 659, 784].entries()) tone({ type: 'square', f0: f, t: i * 0.01, dur: 0.3, vol: 0.06, send: 0.3 }); tone({ f0: 1046, dur: 0.4, vol: 0.06, send: 0.4 }); },
  start() { brass([[0, 392], [0.12, 523], [0.24, 659], [0.36, 784, 0.6]], 0.075); },
  clear() {
    brass([[0, 523], [0.09, 659], [0.18, 784], [0.27, 1046, 0.7]], 0.08);
    for (const f of [523, 659, 784, 1046]) tone({ type: 'triangle', f0: f, t: 0.27, dur: 1, vol: 0.04, send: 0.5 });
    for (let i = 0; i < 6; i++) tone({ f0: 2093 * (1 + i * 0.25), t: 0.35 + i * 0.05, dur: 0.3, vol: 0.03, send: 0.6 });
  },
  lose() {
    brass([[0, 392], [0.18, 370], [0.36, 349], [0.54, 294, 0.8]], 0.07);
    tone({ f0: 90, f1: 40, t: 0.54, dur: 0.6, vol: 0.4, drive: true });
  },
  bonus() { for (const [i, f] of [1046, 1318, 1568, 2093].entries()) tone({ f0: f, t: 0.5 + i * 0.07, dur: 0.4, vol: 0.06, send: 0.5 }); },
  streak(p, q, n = 2) {
    const m = Math.min(n, 6), root = 392 * 2 ** (((m - 2) * 2) / 12), steps = [0, 4, 7, 12, 16, 19].slice(0, m), end = (steps.length - 1) * 0.07;
    brass(steps.map((s, i) => [i * 0.07, root * 2 ** (s / 12), i === steps.length - 1 ? 0.42 : 0.1]), 0.075);
    tone({ f0: 95, f1: 42, dur: 0.28, vol: 0.4, drive: true });
    hiss({ type: 'highpass', f0: 5200, t: end, dur: 0.55, vol: 0.1 + m * 0.02, send: 0.5 });
    for (let i = 0; i < m + 2; i++) tone({ f0: root * 4 * (1 + i * 0.18), t: end + 0.05 + i * 0.04, dur: 0.25, vol: 0.028, send: 0.6 });
  },
  whistle() {
    for (const [t, d] of [[0, 0.14], [0.2, 0.55]]) {
      tone({ f0: 2300, f1: 2240, t, dur: d, vol: 0.11, send: 0.25 });
      tone({ f0: 2330, f1: 2270, t, dur: d, vol: 0.05 });
      hiss({ f0: 2300, q: 6, t, dur: d, vol: 0.08 });
    }
    tone({ f0: 130, f1: 60, t: 0.2, dur: 0.4, vol: 0.3, drive: true });
  },
  victory() {
    brass([[0, 523], [0.15, 523], [0.3, 523], [0.45, 659, 0.3], [0.8, 587], [0.95, 659], [1.1, 784, 1.1]], 0.08);
    for (const f of [262, 330, 392]) tone({ type: 'triangle', f0: f, t: 1.1, dur: 1.4, vol: 0.06, send: 0.5 });
  },
};

function brass(notes, vol) {
  for (const [t, f, d = 0.16] of notes) {
    const at = ctx.currentTime + t;
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = out(0, 0.35);
      o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
      lp.type = 'lowpass'; lp.Q.value = 2;
      lp.frequency.setValueAtTime(400, at); lp.frequency.linearRampToValueAtTime(3200, at + 0.04); lp.frequency.exponentialRampToValueAtTime(900, at + d);
      g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + 0.02);
      g.gain.setValueAtTime(vol, at + d * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, at + d + 0.18);
      o.connect(lp); lp.connect(g); o.start(at); o.stop(at + d + 0.25);
    }
  }
}

const last = new Map();

const burns = new Map();
function burnVoice() {
  const now = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain(), flutter = ctx.createGain();
  src.buffer = noise; src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700 + R() * 250; bp.Q.value = 0.8;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3800;
  const lowG = ctx.createGain(), hiG = ctx.createGain();
  lowG.gain.value = 1.4; hiG.gain.value = 0.18;
  src.connect(bp); bp.connect(g);
  src.connect(lp); lp.connect(lowG); lowG.connect(g);
  src.connect(hp); hp.connect(hiG); hiG.connect(g);
  const lfo = ctx.createOscillator(), depth = ctx.createGain();
  lfo.type = 'triangle'; lfo.frequency.value = 17 + R() * 8; depth.gain.value = 0.22;
  lfo.connect(depth); depth.connect(flutter.gain); flutter.gain.value = 0.78;
  g.gain.setValueAtTime(0, now);
  g.connect(flutter);
  let node = flutter, panner = null;
  if (ctx.createStereoPanner) { panner = ctx.createStereoPanner(); flutter.connect(panner); node = panner; }
  node.connect(sfx);
  src.start(now, R() * 1.5); lfo.start(now);
  return { src, lfo, g, panner, bp, base: bp.frequency.value };
}
function burnStop(v) {
  const now = ctx.currentTime;
  v.g.gain.cancelScheduledValues(now);
  v.g.gain.setTargetAtTime(0, now, 0.04);
  v.src.stop(now + 0.3); v.lfo.stop(now + 0.3);
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) { for (const v of burns.values()) burnStop(v); burns.clear(); ctx.suspend(); }
  else if (live) ctx.resume();
});

export const audio = {
  burn(list) {
    if (!ctx) return;
    const on = ctx.state === 'running' && sfxOn && !muted, now = ctx.currentTime, seen = new Set();
    if (on) for (const [key, pan, vol, pitch] of list) {
      seen.add(key);
      let v = burns.get(key);
      if (!v) { v = burnVoice(); burns.set(key, v); v.g.gain.setTargetAtTime(0.09 * vol, now, 0.02); }
      else v.g.gain.setTargetAtTime(0.09 * vol, now, 0.05);
      if (v.panner) v.panner.pan.setTargetAtTime(clamp(pan, -1, 1), now, 0.05);
      v.bp.frequency.setTargetAtTime(v.base * pitch, now, 0.08);
    }
    for (const [key, v] of burns) if (!seen.has(key)) { burnStop(v); burns.delete(key); }
  },
  prepare() { if (!ctx) try { build(); } catch { ctx = null; } },
  unlock() {
    if (!ctx && !build()) return;
    if (ctx.state !== 'running' && !document.hidden) {
      ctx.resume();
      const s = ctx.createBufferSource();
      s.buffer = ctx.createBuffer(1, 1, 22050);
      s.connect(ctx.destination);
      s.start(0);
    }
    live = true;
    if (pendingSong !== null && music) { music.play(pendingSong); pendingSong = null; }
  },
  play(name, pan = 0, vol = 1, extra) {
    if (!ctx || muted || !sfxOn || ctx.state !== 'running') return;
    const now = ctx.currentTime, prev = last.get(name) || 0;
    if (now - prev < 0.025 && name !== 'explode') vol *= 0.4;
    last.set(name, now);
    SOUNDS[name](pan, vol, extra);
  },
  jingle(name) {
    if (!ctx || muted || ctx.state !== 'running') return;
    if (musicOn && music) music.fanfare(name);
    else if (sfxOn) SOUNDS[name](0, 1);
  },
  song(name) { if (!music || !live) { pendingSong = name; return; } music.play(name); },
  intensity(k) { if (music) music.intensity(k); },
  layers(kinds) { pendingLayers = kinds; if (music) music.layers(kinds); },
  stopSong(sec = 0.6) { pendingSong = null; if (music) music.stop(sec); },
  pauseSong(on) { if (music) music.pause(on); },
  get sfx() { return sfxOn; },
  set sfx(x) { sfxOn = x; if (sfx) sfx.gain.setTargetAtTime(x ? 0.85 : 0, ctx.currentTime, 0.05); },
  get music() { return musicOn; },
  set music(x) { musicOn = x; if (musicBus) musicBus.gain.setTargetAtTime(x ? 0.42 : 0, ctx.currentTime, 0.08); },
  get muted() { return muted; },
  set muted(x) { muted = x; if (master) master.gain.setTargetAtTime(x ? 0 : 0.9, ctx.currentTime, 0.03); },
};
