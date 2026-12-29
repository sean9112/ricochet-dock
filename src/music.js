import { impulse, noiseBuffer, reverb } from './util.js';
import { ORDER } from './config.js';
const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n) => { const m = /^([A-G])(#|b)?(\d)$/.exec(n); return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const chord = (s) => s.split(' ').map(midi);
const MAJOR = [0, 2, 4, 5, 7, 9, 11];

const SONGS = {
  title: {
    bpm: 84, swing: 0, bar: 12,
    chords: ['F3 A3 C4', 'D3 F3 A3', 'Bb2 D3 F3', 'C3 E3 G3', 'F3 A3 C4', 'A2 C3 E3', 'G2 Bb2 D3', 'C3 E3 Bb3',
      'Bb2 D3 F3', 'F3 A3 C4', 'G2 Bb2 D3', 'D3 F3 A3', 'Bb2 D3 F3', 'C3 E3 G3', 'F3 A3 C4', 'C3 E3 G3'],
    melody: 'C5:2 F5:4 A5:2 G5:2 F5:2 | A5:6 F5:2 E5:2 D5:2 | D5:2 F5:4 Bb5:2 A5:2 G5:2 | G5:6 r:2 G5:2 Bb5:2 | A5:4 C6:2 C6:2 A5:2 F5:2 | E5:6 A5:2 G5:2 E5:2 | D5:2 G5:4 Bb5:2 A5:2 G5:2 | E5:6 G5:4 r:2'
      + ' | F5:2 Bb5:4 D6:2 C6:2 Bb5:2 | A5:6 F5:2 G5:2 A5:2 | Bb5:4 G5:2 D6:4 Bb5:2 | A5:6 F5:2 E5:2 D5:2 | D5:2 F5:2 Bb5:2 D6:4 C6:2 | C6:4 Bb5:2 A5:2 G5:2 E5:2 | F5:12 | r:6 G4:2 A4:2 Bb4:2',
    counter: 'r:96 | D6:12 | C6:12 | D6:6 Bb5:6 | A5:12 | F6:6 D6:6 | E6:6 G6:6 | A6:6 F6:6 | E6:12',
  },
  day: {
    bpm: 120, swing: 0,
    chords: ['G2 B2 D3', 'D3 F#3 A3', 'E2 G2 B2', 'C3 E3 G3', 'G2 B2 D3', 'C3 E3 G3', 'D3 F#3 A3', 'G2 B2 D3'],
    melody: 'D5:4 G5:2 G5:2 B5:4 G5:4 | A5:4 F#5:2 E5:2 D5:6 r:2 | E5:2 F#5:2 G5:2 A5:2 B5:4 E5:4 | C6:4 B5:2 A5:2 G5:6 E5:2 | D5:4 G5:2 G5:2 B5:4 D6:4 | E6:4 D6:2 C6:2 B5:4 A5:4 | G5:2 F#5:2 E5:2 F#5:2 A5:4 F#5:4 | G5:6 D5:2 G5:4 r:4',
    counter: 'r:8 B5:2 C6:2 D6:4 | F#6:4 E6:2 D6:2 A5:8 | r:8 G6:2 F#6:2 E6:4 | E6:4 G6:4 E6:4 C6:4 | r:8 D6:2 E6:2 G6:4 | G6:4 E6:4 C6:8 | A6:2 G6:2 F#6:2 E6:2 D6:8 | B5:4 D6:4 G6:8',
    snare: ['o..xo.x.o.xxo...', 'o..xo.x.o.xxr...', 'o..xo.x.o.xxo...', 'o.xxo.xxr...r.o.'],
    kick: 'x.......x.......',
  },
  dusk: {
    bpm: 104, swing: 0.05,
    chords: ['D3 F3 A3', 'Bb2 D3 F3', 'F3 A3 C4', 'C3 E3 G3', 'D3 F3 A3', 'G2 Bb2 D3', 'A2 C#3 E3', 'D3 F3 A3'],
    melody: 'A4:6 D5:2 F5:4 E5:4 | D5:4 Bb4:4 F4:8 | A4:4 C5:2 F5:2 A5:6 G5:2 | G5:4 E5:4 C5:8 | F5:4 E5:2 D5:2 A5:6 F5:2 | G5:4 Bb5:4 D5:4 G5:4 | E5:4 C#5:2 E5:2 A5:4 G5:4 | F5:4 E5:4 D5:8',
    counter: 'D6:8 E6:4 F6:4 | F6:8 D6:8 | C6:8 A5:4 C6:4 | E6:8 G6:8 | A6:8 F6:8 | D6:8 Bb5:8 | C#6:8 E6:8 | D6:16',
    snare: ['o...x.x.o...x...', 'o...x.x.o..xr...', 'o...x.x.o...x...', 'o..xx.x.r...r...'],
    kick: 'x.......x.....x.',
  },
  night: {
    bpm: 100, swing: 0,
    chords: ['E2 G2 B2', 'C3 E3 G3', 'A2 C3 E3', 'B2 D#3 F#3', 'E2 G2 B2', 'C3 E3 G3', 'D3 F#3 A3', 'B2 D#3 F#3'],
    melody: 'E5:2 r:2 G5:2 r:2 B5:3 A5:1 G5:2 r:2 | E5:2 r:2 G5:2 r:2 C6:4 B5:4 | A5:2 r:2 C6:2 r:2 E6:3 D6:1 C6:2 r:2 | B5:4 D#6:4 F#6:6 r:2 | G6:3 F#6:1 E6:2 r:2 B5:3 A5:1 G5:2 r:2 | C6:3 B5:1 A5:2 r:2 G5:4 E5:4 | F#5:2 G5:2 A5:2 B5:2 D6:4 C6:4 | B5:4 F#5:4 D#5:4 B4:4',
    counter: 'B6:2 r:6 E6:2 r:6 | C7:2 r:6 G6:2 r:6 | E7:2 r:6 A6:2 r:6 | F#6:2 r:2 B6:2 r:2 D#7:8 | E7:2 r:6 G6:2 r:6 | E7:2 r:6 C7:2 r:6 | D7:2 r:2 A6:2 r:2 F#6:8 | D#7:4 B6:4 F#6:8',
    snare: ['x.x.o.x.x.x.o.x.', 'x.x.o.x.x.x.o.xx', 'x.x.o.x.x.x.o.x.', 'x.x.o.x.r...r...'],
    kick: 'x.......x.......',
  },
};

function parse(line, loop) {
  const out = new Map();
  let at = 0;
  for (const w of line.replace(/\|/g, ' ').trim().split(/\s+/)) {
    const [n, d] = w.split(':');
    if (n !== 'r') out.set(at, [midi(n), Number(d)]);
    at += Number(d);
  }
  if (at !== loop) throw new Error(`樂句長度 ${at}`);
  return out;
}
for (const s of Object.values(SONGS)) {
  s.bar = s.bar || 16;
  s.chords = s.chords.map(chord);
  s.loop = s.bar * s.chords.length;
  s.mel = parse(s.melody, s.loop);
  s.cnt = parse(s.counter, s.loop);
}

export function createMusic(ctx, bus) {
  const level = ctx.createGain();
  level.gain.value = 0;
  level.connect(bus);
  const verb = reverb(ctx, impulse(ctx, 2.4, 3.2), 0.34, level);
  const noise = noiseBuffer(ctx);

  let home = null, amp = 1, target = null, jingle = null;
  const fresh = () => {
    if (home) {
      const old = home, now = ctx.currentTime;
      for (const n of [old.dry, old.verb]) { n.gain.cancelScheduledValues(now); n.gain.setTargetAtTime(0, now, 0.06); }
      setTimeout(() => { old.dry.disconnect(); old.verb.disconnect(); }, 4000);
    }
    home = { dry: ctx.createGain(), verb: ctx.createGain() };
    home.dry.connect(level); home.verb.connect(verb);
    target = home;
  };
  fresh();
  const out = (send, pan = 0) => {
    const g = ctx.createGain();
    g.gain.value = 0;
    let n = g;
    if (amp !== 1) { const a = ctx.createGain(); a.gain.value = amp; g.connect(a); n = a; }
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; n.connect(p); n = p; }
    n.connect(target.dry);
    if (send) { const s = ctx.createGain(); s.gain.value = send; n.connect(s); s.connect(target.verb); }
    return g;
  };
  const osc = (type, f, t, end, det = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.start(t); o.stop(end); return o; };
  const shape = (g, t, v, a, d, r) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    g.gain.setValueAtTime(v * 0.85, t + Math.max(a, d));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a, d) + r);
    return t + Math.max(a, d) + r + 0.05;
  };
  const vibrato = (t, f, depth, targets, end) => {
    const l = osc('sine', 5.2, t, end), k = ctx.createGain();
    k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(f * depth, t + 0.3);
    l.connect(k); for (const o of targets) k.connect(o.frequency);
  };
  const hit = (t, v, f, q, dec, pan, send, type = 'bandpass') => {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = out(send, pan);
    s.buffer = noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
    s.connect(fl); fl.connect(g); s.start(t, Math.random() * 0.6); s.stop(t + dec + 0.02);
  };

  const inst = {
    snare(t, v) {
      hit(t, v, 2400, 0.7, 0.16, 0.08, 0.22);
      hit(t, v * 0.5, 6000, 0.5, 0.09, 0.08, 0.1, 'highpass');
      const g = out(0.1, 0.08), o = osc('triangle', 210, t, t + 0.1);
      o.frequency.exponentialRampToValueAtTime(150, t + 0.06);
      g.gain.setValueAtTime(v * 0.7, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(g);
    },
    roll(t, beat, v) { for (let i = 0; i < 6; i++) inst.snare(t + (i * beat) / 3, v * (0.45 + i * 0.08)); },
    kick(t, v) {
      const g = out(0.05), o = osc('sine', 110, t, t + 0.4);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.18);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      o.connect(g);
    },
    cymbal(t, v) { hit(t, v, 7000, 0.4, 1.6, -0.2, 0.3, 'highpass'); hit(t, v * 0.6, 4200, 1.5, 0.9, -0.2, 0.3); },
    flute(t, m, d, v, pan = 0) {
      const f = hz(m), g = out(0.42, pan), end = shape(g, t, v, 0.05, d * 0.9, 0.12);
      const a = osc('sine', f, t, end), b = osc('triangle', f * 2, t, end), bk = ctx.createGain();
      bk.gain.value = 0.12; b.connect(bk); bk.connect(g); a.connect(g);
      vibrato(t, f, 0.008, [a, b], end);
      hit(t, v * 0.12, f * 2, 2, 0.08, pan, 0.2);
    },
    trumpet(t, m, d, v, pan = 0.1) {
      const f = hz(m), g = out(0.35, pan), lp = ctx.createBiquadFilter(), end = shape(g, t, v, 0.03, d * 0.88, 0.09);
      lp.type = 'lowpass'; lp.Q.value = 1.5;
      lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(f * 7, t + 0.05); lp.frequency.exponentialRampToValueAtTime(f * 3.5, t + 0.25);
      const a = osc('sawtooth', f, t, end, -5), b = osc('sawtooth', f, t, end, 6);
      a.connect(lp); b.connect(lp); lp.connect(g);
      vibrato(t + 0.15, f, 0.006, [a, b], end);
    },
    horn(t, m, d, v, pan = -0.25) {
      const f = hz(m), g = out(0.5, pan), lp = ctx.createBiquadFilter(), end = shape(g, t, v, 0.14, d * 0.92, 0.22);
      lp.type = 'lowpass'; lp.frequency.value = Math.min(1600, f * 4);
      const a = osc('sawtooth', f, t, end, -4), b = osc('triangle', f, t, end, 4);
      a.connect(lp); b.connect(lp); lp.connect(g);
    },
    tuba(t, m, d, v) {
      const f = hz(m), g = out(0.12, 0), lp = ctx.createBiquadFilter(), end = shape(g, t, v, 0.025, d * 0.75, 0.08);
      lp.type = 'lowpass'; lp.Q.value = 2; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 2.5, t + 0.12);
      const a = osc('sawtooth', f, t, end), b = osc('square', f / 2, t, end), bk = ctx.createGain();
      bk.gain.value = 0.35; b.connect(bk); bk.connect(lp); a.connect(lp); lp.connect(g);
    },
    clarinet(t, m, d, v, pan = 0.3) {
      const f = hz(m), g = out(0.3, pan), lp = ctx.createBiquadFilter(), end = shape(g, t, v, 0.02, d * 0.7, 0.06);
      lp.type = 'lowpass'; lp.frequency.value = Math.min(2600, f * 5);
      const a = osc('square', f, t, end); a.connect(lp); lp.connect(g);
    },
    bell(t, m, v, pan = 0.35, dec = 1.1) {
      const f = hz(m), g = out(0.5, pan);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      for (const [k, a] of [[1, 1], [2.76, 0.35], [5.4, 0.14]]) {
        const o = osc('sine', f * k, t, t + dec + 0.1), kg = ctx.createGain();
        kg.gain.value = a; o.connect(kg); kg.connect(g);
      }
    },
    marimba(t, m, v, pan = -0.35) {
      const f = hz(m), g = out(0.3, pan);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      const a = osc('sine', f, t, t + 0.35), b = osc('sine', f * 4, t, t + 0.1), bk = ctx.createGain();
      bk.gain.value = 0.25; b.connect(bk); bk.connect(g); a.connect(g);
    },
    strings(t, notes, d, v) {
      const g = out(0.55, 0), lp = ctx.createBiquadFilter(), trem = ctx.createGain(), end = t + d + 0.3;
      lp.type = 'lowpass'; lp.frequency.value = 2400;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.12); g.gain.setValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(0.0001, end);
      const l = osc('square', 9, t, end), lk = ctx.createGain(); lk.gain.value = 0.35; trem.gain.value = 0.65;
      l.connect(lk); lk.connect(trem.gain);
      for (const m of notes) for (const det of [-9, 0, 8]) osc('sawtooth', hz(m), t, end, det).connect(lp);
      lp.connect(trem); trem.connect(g);
    },
    accordion(t, m, d, v, pan = 0) {
      const f = hz(m), g = out(0.3, pan), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), end = shape(g, t, v, 0.04, d * 0.92, 0.1);
      lp.type = 'lowpass'; lp.frequency.value = Math.min(4200, f * 6); lp.Q.value = 0.8;
      hp.type = 'highpass'; hp.frequency.value = 240;
      for (const [type, det, a] of [['sawtooth', -11, 0.5], ['sawtooth', 12, 0.5], ['square', 0, 0.3]]) {
        const o = osc(type, f, t, end, det), k = ctx.createGain();
        k.gain.value = a; o.connect(k); k.connect(lp);
      }
      lp.connect(hp); hp.connect(g);
    },
    pluck(t, m, v, pan = 0, dec = 1.2) {
      const f = hz(m), g = out(0.35, pan), lp = ctx.createBiquadFilter(), bk = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 8), t); lp.frequency.exponentialRampToValueAtTime(f * 2, t + 0.4);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      const a = osc('triangle', f, t, t + dec + 0.05), b = osc('sawtooth', f, t, t + dec + 0.05, 3);
      bk.gain.value = 0.25; b.connect(bk); bk.connect(lp); a.connect(lp); lp.connect(g);
    },
    bass(t, m, d, v) {
      const f = hz(m), g = out(0.06, 0), lp = ctx.createBiquadFilter(), bk = ctx.createGain(), end = t + Math.max(0.4, d) + 0.05;
      lp.type = 'lowpass'; lp.frequency.value = 520;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.012);
      g.gain.exponentialRampToValueAtTime(v * 0.45, t + 0.22); g.gain.exponentialRampToValueAtTime(0.0001, end);
      const a = osc('triangle', f, t, end), b = osc('sine', f * 2, t, end);
      bk.gain.value = 0.45; b.connect(bk); bk.connect(lp); a.connect(lp); lp.connect(g);
    },
    wave(t, d, v, pan) {
      const peak = t + d * 0.42;
      const s = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), g = out(0.25, pan);
      s.buffer = noise; s.loop = true;
      lp.type = 'lowpass'; lp.Q.value = 0.3;
      lp.frequency.setValueAtTime(240, t); lp.frequency.exponentialRampToValueAtTime(1250, peak); lp.frequency.exponentialRampToValueAtTime(300, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, peak); g.gain.linearRampToValueAtTime(v * 0.18, t + d * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      s.connect(lp); lp.connect(g); s.start(t, Math.random() * 1.5); s.stop(t + d + 0.05);
      const f = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), fg = out(0.3, -pan);
      f.buffer = noise; f.loop = true;
      hp.type = 'highpass'; hp.frequency.value = 2600;
      fg.gain.setValueAtTime(0.0001, peak - 0.1); fg.gain.linearRampToValueAtTime(v * 0.22, peak + 0.15); fg.gain.exponentialRampToValueAtTime(0.0001, peak + 1.1);
      f.connect(hp); hp.connect(fg); f.start(peak - 0.1, Math.random() * 1.5); f.stop(peak + 1.15);
    },
    gull(t, v, pan) {
      const n = 2 + Math.floor(Math.random() * 2), base = 1150 * (0.92 + Math.random() * 0.16);
      for (let j = 0, at = t; j < n; j++) {
        const f = base * (1 - j * 0.05), d = j === n - 1 ? 0.4 : 0.24, g = out(0.7, pan), bp = ctx.createBiquadFilter(), o = osc('sawtooth', f * 0.7, at, at + d + 0.05);
        o.frequency.setValueAtTime(f * 0.7, at); o.frequency.linearRampToValueAtTime(f * 1.25, at + 0.05); o.frequency.exponentialRampToValueAtTime(f * 0.78, at + d);
        bp.type = 'bandpass'; bp.frequency.value = f * 1.8; bp.Q.value = 2.2;
        g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(v, at + 0.03); g.gain.setValueAtTime(v * 0.8, at + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, at + d);
        o.connect(bp); bp.connect(g);
        at += d + 0.07 + Math.random() * 0.06;
      }
    },
    foghorn(t, notes, d, v, pan = -0.4) {
      const g = out(0.8, pan), lp = ctx.createBiquadFilter(), end = t + d + 1.4;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(180, t); lp.frequency.linearRampToValueAtTime(520, t + 0.5); lp.frequency.linearRampToValueAtTime(380, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.45); g.gain.setValueAtTime(v, t + d); g.gain.exponentialRampToValueAtTime(0.0001, end);
      for (const m of notes) for (const det of [-6, 5]) {
        const f = hz(m), o = osc('sawtooth', f, t, end, det);
        o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.3);
        o.connect(lp);
      }
      lp.connect(g);
    },
    creak(t, v, pan) {
      const d = 0.5 + Math.random() * 0.3, g = out(0.3, pan), bp = ctx.createBiquadFilter(), o = osc('sawtooth', 38, t, t + d + 0.05);
      o.frequency.linearRampToValueAtTime(62, t + d);
      bp.type = 'bandpass'; bp.frequency.value = 950; bp.Q.value = 7;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.3); g.gain.linearRampToValueAtTime(v * 0.7, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(bp); bp.connect(g);
    },
    shaker(t, v) { hit(t, v, 7500, 0.8, 0.1, 0.25, 0.12, 'highpass'); },
    swell(t, d, v) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = out(0.4, 0);
      s.buffer = noise; s.loop = true;
      f.type = 'highpass'; f.frequency.setValueAtTime(2500, t); f.frequency.exponentialRampToValueAtTime(7000, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.03);
      s.connect(f); f.connect(g); s.start(t, Math.random()); s.stop(t + d + 0.05);
    },
    timpani(t, m, v) {
      const f = hz(m), g = out(0.4, -0.1), o = osc('sine', f * 1.02, t, t + 0.9);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.1);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      o.connect(g);
      hit(t, v * 0.4, 300, 1, 0.12, -0.1, 0.2, 'lowpass');
    },
  };

  let song = null, step = 0, next = 0, timer = 0, heat = 1, paused = false, parts = new Map(), queued = null, lead = [], crowd = 0;
  const RANK = ORDER, VOICES = 3;
  const TIER = Object.fromEntries(RANK.map((k, i) => [k, 0.5 + i * 0.16]));
  const pick = () => {
    lead = [...parts].filter(([kd]) => RANK.includes(kd)).sort((x, y) => RANK.indexOf(y[0]) - RANK.indexOf(x[0])).slice(0, VOICES);
    crowd = [...parts.values()].reduce((a, n) => a + n, 0);
  };

  let cue = inst, queue = [], drainer = 0, jingleTarget = home;
  const rec = new Proxy({}, { get: (_, k) => (...args) => { queue.push([args[0], k, args]); } });
  const line = (notes, fn) => { for (const [x, n, d] of notes) fn(x, midi(n), d); };
  const gliss = (t, base, n, span, v) => { for (let j = 0; j < n; j++) cue.pluck(t + (j / n) * span, base + 12 * Math.floor(j / 7) + MAJOR[j % 7], v, (j / n) * 0.8 - 0.4, 0.9); };
  const sparkle = (t, notes, gap, v) => notes.forEach((m, j) => cue.bell(t + j * gap, m, v, j % 2 ? 0.4 : -0.4));
  const roll = (t, n, gap, m, v0, v1) => { for (let j = 0; j < n; j++) cue.timpani(t + j * gap, m, v0 + ((v1 - v0) * j) / Math.max(1, n - 1)); };
  const stab = (t, notes, d, v) => { for (const m of notes) cue.trumpet(t, m, d, v); };

  const FANFARES = {
    clear(t0) {
      const b = 0.4, at = (x) => t0 + x * b, C2 = midi('C2');
      gliss(at(0), 60, 15, b * 0.9, 0.026);
      for (let j = 0; j < 6; j++) cue.snare(at(j / 6), 0.04 + j * 0.018);
      line([[0, 'G4', 1 / 3], [1 / 3, 'G4', 1 / 3], [2 / 3, 'G4', 1 / 3], [1, 'C5', 1], [2, 'E5', 0.5], [2.5, 'G5', 0.5], [3, 'A5', 1], [4, 'B5', 0.5], [4.5, 'D6', 0.5], [5, 'C6', 2.5]],
        (x, m, d) => cue.trumpet(at(x), m, d * b, 0.058, 0.12));
      line([[0, 'E4', 1 / 3], [1 / 3, 'E4', 1 / 3], [2 / 3, 'E4', 1 / 3], [1, 'G4', 1], [2, 'C5', 0.5], [2.5, 'E5', 0.5], [3, 'F5', 1], [4, 'G5', 0.5], [4.5, 'B5', 0.5], [5, 'G5', 2.5]],
        (x, m, d) => cue.trumpet(at(x), m, d * b, 0.04, -0.12));
      for (const [x, ch, d] of [[1, 'C4 E4 G4', 2], [3, 'F3 A3 C4', 1], [4, 'G3 B3 D4', 1], [5, 'C4 E4 G4', 2.5]]) for (const m of chord(ch)) cue.horn(at(x), m, d * b, 0.026);
      line([[1, 'C2', 0.9], [2, 'G2', 0.9], [3, 'F2', 0.9], [4, 'G2', 0.9], [5, 'C2', 2.4]], (x, m, d) => cue.tuba(at(x), m, d * b, 0.13));
      cue.timpani(at(1), C2, 0.16); cue.timpani(at(3), midi('F2'), 0.12);
      roll(at(4), 4, b / 4, midi('G2'), 0.07, 0.13);
      cue.timpani(at(5), C2, 0.18);
      roll(at(6), 6, b / 4, C2, 0.04, 0.1);
      for (const x of [1, 5]) { cue.cymbal(at(x), x === 1 ? 0.08 : 0.12); cue.kick(at(x), 0.32); }
      cue.strings(at(5), chord('C4 E4 G4 C5'), 2.4 * b, 0.028);
      sparkle(at(5), [84, 88, 91, 96, 100, 103, 108], 0.055, 0.03);
      stab(at(7.5), chord('C5 E5 G5 C6'), 0.5 * b, 0.045);
      cue.tuba(at(7.5), C2, 0.5 * b, 0.14); cue.timpani(at(7.5), C2, 0.2); cue.cymbal(at(7.5), 0.1); cue.kick(at(7.5), 0.36);
    },
    victory(t0) {
      const b = 0.5, at = (x) => t0 + x * b, C2 = midi('C2'), G2 = midi('G2');
      cue.swell(at(0), b, 0.07);
      gliss(at(0), 60, 15, b * 0.95, 0.028);
      for (let j = 0; j < 8; j++) cue.snare(at(j / 8), 0.03 + j * 0.014);
      const t3 = 1 / 3;
      line([[1, 'C5', 1.5], [2.5, 'D5', 0.5], [3, 'E5', 1], [4, 'G5', 1], [5, 'A5', 1.5], [6.5, 'G5', 0.5], [7, 'F5', 0.5], [7.5, 'E5', 0.5], [8, 'D5', 1], [9, 'G5', t3], [9 + t3, 'A5', t3], [9 + 2 * t3, 'B5', t3], [10, 'C6', 2.5]],
        (x, m, d) => { cue.trumpet(at(x), m, d * b, 0.058, 0.12); if (x < 10) cue.bell(at(x), m + 12, 0.016, 0.4); });
      line([[1, 'G4', 1.5], [2.5, 'B4', 0.5], [3, 'C5', 1], [4, 'E5', 1], [5, 'F5', 1.5], [6.5, 'E5', 0.5], [7, 'D5', 0.5], [7.5, 'C5', 0.5], [8, 'B4', 1], [9, 'D5', t3], [9 + t3, 'F5', t3], [9 + 2 * t3, 'G5', t3], [10, 'E5', 2.5]],
        (x, m, d) => cue.trumpet(at(x), m, d * b, 0.04, -0.12));
      for (const [x, ch, d] of [[1, 'C3 E3 G3', 2], [3, 'A2 C3 E3', 2], [5, 'F2 A2 C3', 2], [7, 'D3 F3 A3 C4', 1], [8, 'G2 B2 D3', 1], [9, 'G2 B2 D3 F3', 1], [10, 'C3 E3 G3 C4', 2.5]]) {
        const c = chord(ch);
        for (const m of c.slice(0, 3)) cue.horn(at(x), m + 12, d * b, 0.022);
        cue.strings(at(x), c.map((m) => m + 12), d * b - 0.05, x === 10 ? 0.028 : 0.016);
      }
      line([[1, 'C2'], [2, 'G2'], [3, 'A2'], [4, 'E2'], [5, 'F2'], [6, 'C2'], [7, 'D2'], [8, 'G2'], [9, 'G2']], (x, m) => cue.tuba(at(x), m, 0.9 * b, 0.12));
      cue.tuba(at(10), C2, 2.4 * b, 0.13);
      cue.timpani(at(1), C2, 0.16); cue.timpani(at(5), midi('F2'), 0.13); cue.timpani(at(8), G2, 0.12);
      roll(at(9), 3, b / 3, G2, 0.1, 0.14);
      cue.timpani(at(10), C2, 0.18);
      roll(at(11), 6, b / 4, C2, 0.04, 0.11);
      for (const x of [2, 4, 6, 8]) cue.snare(at(x), 0.07);
      for (let j = 0; j < 4; j++) cue.snare(at(4.5 + j / 8), 0.03 + j * 0.012);
      for (const x of [1, 3, 5, 7, 8, 10]) cue.kick(at(x), 0.3);
      for (const [x, v] of [[1, 0.09], [5, 0.07], [10, 0.13]]) cue.cymbal(at(x), v);
      gliss(at(10), 72, 15, b * 0.8, 0.024);
      sparkle(at(10.25), [84, 88, 91, 96, 100, 103, 108], 0.06, 0.028);
      stab(at(12.5), chord('C5 E5 G5 C6'), 0.6 * b, 0.045);
      for (const m of chord('C4 E4 G4')) cue.horn(at(12.5), m, 0.6 * b, 0.026);
      cue.tuba(at(12.5), C2, 0.6 * b, 0.14); cue.timpani(at(12.5), C2, 0.2); cue.cymbal(at(12.5), 0.11); cue.kick(at(12.5), 0.36);
    },
  };

  function drain() {
    if (!jingle) queue = [];
    const until = ctx.currentTime + 0.16;
    target = jingleTarget;
    try { while (queue.length && queue[0][0] < until) { const [, k, args] = queue.shift(); inst[k](...args); } } finally { target = home; }
    if (!queue.length) { clearInterval(drainer); drainer = 0; }
  }

  function hush(sec = 0.12) {
    queue = [];
    if (!jingle) return;
    const g = jingle;
    jingle = null;
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setTargetAtTime(0, ctx.currentTime, sec);
    setTimeout(() => g.disconnect(), sec * 8000 + 300);
  }

  function harbor(s, t, i) {
    const beat = 60 / s.bpm / 4, b = Math.floor(i / s.bar), k = i % s.bar, c = s.chords[b];
    const low = c[0] < 45 ? c[0] : c[0] - 12, late = b >= 8;
    if (k === 0) inst.wave(t, beat * 22, 0.1, b % 2 ? 0.35 : -0.35);
    if (i === 0) inst.foghorn(t + beat, [41, 48], beat * 12, 0.028);
    if (k === 0) inst.bass(t, low, beat * 5, 0.13);
    if (k === 6) inst.bass(t, low + 7, beat * 5, 0.11);
    const arp = { 2: c[1], 4: c[2], 8: c[0] + 12, 10: c[2] }[k];
    if (arp) inst.pluck(t, arp, 0.032, -0.25);
    const mel = s.mel.get(i), cnt = s.cnt.get(i);
    if (mel) inst.accordion(t, mel[0], mel[1] * beat, 0.028, 0.08);
    if (cnt) inst.flute(t, cnt[0], cnt[1] * beat, 0.02, -0.3);
    if (late && k === 0) for (const m of c) inst.accordion(t, m + 12, beat * 11, 0.006, -0.1);
    if (late && k === 6) inst.shaker(t, 0.05);
    if (late && (k === 3 || k === 9)) inst.shaker(t, 0.025);
    if (k === 0 && b % 4 === 2) { inst.bell(t, c[2] + 24, 0.018, 0.5, 2.6); inst.bell(t + beat * 5, c[2] + 24, 0.012, 0.5, 2.6); }
    if (k === 4 && (b === 3 || b === 6 || b === 11 || b === 13) && Math.random() < 0.7) inst.gull(t, 0.03, Math.random() * 1.2 - 0.6);
    if (k === 2 && (b === 5 || b === 12) && Math.random() < 0.6) inst.creak(t, 0.025, Math.random() < 0.5 ? -0.5 : 0.5);
  }

  function play16(s, t, i) {
    if (song === 'title') return harbor(s, t, i);
    const bar = Math.floor(i / s.bar), k = i % s.bar, c = s.chords[bar], beat = 60 / s.bpm / 4;
    const low = c[0] < 48 ? c[0] : c[0] - 12;
    const sn = s.snare[bar % s.snare.length][k];
    const drum = heat >= 2 ? 0.2 : 0.14;
    if (sn === 'o') inst.snare(t, drum * 1.3);
    else if (sn === 'x') inst.snare(t, drum * 0.75);
    else if (sn === 'r') inst.roll(t, beat, drum);
    if (s.kick[k] === 'x') inst.kick(t, 0.38);
    if (k === 0 && (bar === 0 || bar === 4) && heat >= 2) inst.cymbal(t, 0.07);
    if (heat < 2) return;

    const mel = s.mel.get(i), cnt = s.cnt.get(i);
    if (k % 4 === 0 && queued) { parts = queued; queued = null; pick(); }
    if (mel) inst.flute(t, mel[0], mel[1] * beat, 0.05);
    const tone = (j) => c[((j % 3) + 3) % 3];
    const under = (m) => { for (let d = 3; d < 10; d++) if (c.some((x) => (((x - (m - d)) % 12) + 12) % 12 === 0)) return m - d; return m - 5; };
    for (const [kind, n] of lead) {
      amp = TIER[kind] || 1;
      switch (kind) {
        case '1':
          if (n === 1) { if (k === 0) inst.tuba(t, low, beat * 6, 0.13); else if (k === 8) inst.tuba(t, low + 7, beat * 6, 0.12); }
          else if (n === 2) { if (k % 4 === 0) inst.tuba(t, k % 8 === 0 ? low : low + 7, beat * 3, 0.13); }
          else if (k % 2 === 0) inst.tuba(t, [low, tone(1) - 12, tone(2) - 12, tone(1) - 12][(k / 2) % 4], beat * 1.6, 0.11);
          break;
        case '2':
          if ((n === 1 && (k === 4 || k === 12)) || (n > 1 && k % 4 === 2)) for (const m of c) inst.clarinet(t, m + 12, beat * 1.5, 0.02);
          if (n > 2 && k % 4 === 3) inst.clarinet(t, tone(k >> 2) + 24, beat * 0.8, 0.018);
          break;
        case '3':
          if (mel && (n > 1 || k % 4 === 0)) inst.trumpet(t, mel[0], (n > 1 ? mel[1] : Math.min(4, mel[1])) * beat, 0.05);
          if (mel && n > 2) inst.trumpet(t, under(mel[0]), mel[1] * beat, 0.035, -0.15);
          break;
        case '4':
          if (n === 1 && k % 4 === 0) inst.marimba(t, tone(k / 4) + 24, 0.06);
          else if (n === 2 && k % 2 === 0) inst.marimba(t, tone(k / 2) + 24, 0.055);
          else if (n > 2) inst.marimba(t, tone(k) + 24 + (k % 6 >= 3 ? 12 : 0), 0.05);
          break;
        case '5':
          if (!cnt) break;
          if (n > 2 && cnt[1] >= 4) for (let j = 0; j < cnt[1]; j++) inst.flute(t + j * beat, cnt[0] + (j % 2 ? 2 : 0), beat * 0.9, 0.03, -0.3);
          else inst.flute(t, cnt[0], cnt[1] * beat, 0.035, -0.3);
          if (n > 1) inst.flute(t, cnt[0] - 12, cnt[1] * beat, 0.028, 0.3);
          break;
        case '6':
          if (k === 0) { inst.horn(t, tone(0) + 12, beat * 15, 0.035); if (n > 1) { inst.horn(t, tone(1) + 12, beat * 15, 0.03, 0.05); inst.horn(t, tone(2) + 12, beat * 15, 0.03, 0.2); } }
          if (n > 2 && k === 8) inst.horn(t, tone(2) + 12, beat * 2, 0.045, 0);
          if (n > 2 && k === 10) inst.horn(t, tone(0) + 24, beat * 6, 0.045, 0);
          break;
        case '7':
          if (k === 0) inst.timpani(t, low, 0.14);
          if (n > 1 && k === 8) inst.timpani(t, low + 7, 0.13);
          if (n > 2 && k === 14) { inst.timpani(t, low + 7, 0.08); inst.timpani(t + beat / 2, low + 7, 0.1); }
          break;
        case '9':
          if (n === 1 && (k === 6 || k === 14)) inst.bell(t, tone(2) + 24, 0.022, -0.45);
          else if (n === 2 && k % 4 === 3) inst.bell(t, tone(k >> 2) + 24, 0.022, -0.45);
          else if (n > 2 && k % 2 === 1) inst.bell(t, tone(k >> 1) + 24 + ((k >> 1) % 2 ? 12 : 0), 0.02, (k >> 1) % 2 ? 0.45 : -0.45);
          break;
        case '8':
          if (k === 0) inst.strings(t, n > 1 ? [...c.map((m) => m + 12), tone(0) + 24] : c.map((m) => m + 12), beat * 15, n > 1 ? 0.032 : 0.03);
          if (n > 2 && (k === 6 || k === 10)) for (const m of c) inst.trumpet(t, m + 12, beat, 0.03);
          break;
      }
    }
    amp = 1;
    const top = lead.length ? RANK.indexOf(lead[0][0]) : -1;
    if (top >= 5 && heat >= 2 && (k === 6 || k === 10)) inst.kick(t, 0.26);
    if (top >= 7 && heat >= 2 && k === 12 && bar % 2 === 1) inst.roll(t, beat, drum * 0.7);
    if (crowd >= 5 && k % 4 === 3 && heat >= 2) inst.snare(t, drum * 0.35);
    if (heat >= 3 && k === 12 && bar % 2 === 1) inst.roll(t, beat, drum * 0.8);
  }

  function pump() {
    if (!song || paused) return;
    const s = SONGS[song];
    if (next < ctx.currentTime) next = ctx.currentTime + 0.03;
    while (next < ctx.currentTime + 0.16) {
      const beat = 60 / s.bpm / 4, sw = step % 2 ? beat * s.swing : 0;
      play16(s, next + sw, step);
      next += beat;
      step = (step + 1) % s.loop;
    }
  }

  return {
    play(name) {
      hush();
      if (song === name && timer) { level.gain.setTargetAtTime(1, ctx.currentTime, 0.2); paused = false; return; }
      fresh();
      song = name; step = 0; paused = false;
      next = ctx.currentTime + 0.08;
      level.gain.cancelScheduledValues(ctx.currentTime);
      level.gain.setTargetAtTime(1, ctx.currentTime, 0.15);
      if (!timer) timer = setInterval(pump, 30);
      pump();
    },
    intensity(k) { heat = k; },
    layers(kinds) {
      const m = new Map();
      for (const kd of kinds) m.set(kd, (m.get(kd) || 0) + 1);
      if (!song || song === 'title') { parts = m; queued = null; pick(); } else queued = m;
    },
    fanfare(name) {
      hush(0.05);
      const g = ctx.createGain(), v = reverb(ctx, verb.buffer, 0.38, g);
      g.connect(bus);
      jingle = g; jingleTarget = { dry: g, verb: v };
      cue = rec;
      try { FANFARES[name](ctx.currentTime + 0.06); } finally { cue = inst; }
      queue.sort((x, y) => x[0] - y[0]);
      drain();
      if (queue.length && !drainer) drainer = setInterval(drain, 30);
    },
    pause(on) {
      if (on) hush();
      paused = on;
      level.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.1);
      if (!on) next = ctx.currentTime + 0.05;
    },
    stop(sec = 0.6) {
      level.gain.cancelScheduledValues(ctx.currentTime);
      level.gain.setTargetAtTime(0, ctx.currentTime, sec / 3);
      const old = home;
      if (old) setTimeout(() => { if (home === old && !song) fresh(); }, sec * 1000 + 50);
      song = null;
      clearInterval(timer); timer = 0;
    },
  };
}
