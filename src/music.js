const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (n) => { const m = /^([A-G])(#|b)?(\d)$/.exec(n); return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const chord = (s) => s.split(' ').map(midi);
const BAR = 16, LOOP = BAR * 8;

const SONGS = {
  title: {
    bpm: 92, swing: 0.06,
    chords: ['F3 A3 C4', 'D3 F3 A3', 'Bb2 D3 F3', 'C3 E3 G3', 'F3 A3 C4', 'A2 C3 E3', 'G2 Bb2 D3', 'C3 E3 G3'],
    melody: 'C5:4 F5:4 A5:6 G5:2 | F5:4 D5:4 A4:8 | Bb4:2 D5:2 F5:4 Bb5:6 A5:2 | G5:8 E5:4 C5:4 | A5:4 C6:4 F6:6 E6:2 | E6:4 C6:4 A5:8 | Bb5:4 A5:2 G5:2 D5:4 E5:4 | E5:4 G5:4 C6:8',
    counter: 'r:16 | r:8 F5:4 A5:4 | r:16 | C6:8 G5:8 | r:16 | r:8 E6:4 C6:4 | r:16 | G5:8 C6:8',
    snare: ['....x.......x...', '....x.......x.x.'],
    kick: 'x.......x.......',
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
  boss: {
    bpm: 138, swing: 0,
    chords: ['C3 Eb3 G3', 'Ab2 C3 Eb3', 'Bb2 D3 F3', 'G2 B2 D3', 'C3 Eb3 G3', 'F2 Ab2 C3', 'G2 B2 D3', 'G2 B2 D3'],
    melody: 'C5:2 C5:1 C5:1 G5:4 Eb5:2 D5:2 C5:4 | Ab4:2 C5:2 Eb5:4 Ab5:6 G5:2 | F5:2 F5:1 F5:1 Bb5:4 Ab5:2 G5:2 F5:4 | D5:4 G5:4 B4:8 | C5:2 C5:1 C5:1 Eb6:4 D6:2 C6:2 G5:4 | Ab5:4 F5:4 C6:4 Ab5:4 | G5:2 Ab5:2 G5:2 F5:2 Eb5:2 D5:2 B4:4 | D5:4 F5:4 G5:8',
    counter: 'r:8 G5:4 C6:4 | C6:8 Eb6:8 | r:8 F5:4 D6:4 | B5:8 D6:8 | r:8 G6:4 Eb6:4 | F6:8 C6:8 | B5:8 D6:8 | G6:8 F6:4 D6:4',
    snare: ['o.xxo.xxo.xxo.xx', 'o.xxo.xxo.xxr.r.', 'o.xxo.xxo.xxo.xx', 'r...r...r.r.r.r.'],
    kick: 'x..xx...x..xx...',
  },
};

function parse(line) {
  const out = new Map();
  let at = 0;
  for (const w of line.replace(/\|/g, ' ').trim().split(/\s+/)) {
    const [n, d] = w.split(':');
    if (n !== 'r') out.set(at, [midi(n), Number(d)]);
    at += Number(d);
  }
  if (at !== LOOP) throw new Error(`樂句長度 ${at}`);
  return out;
}
for (const s of Object.values(SONGS)) {
  s.chords = s.chords.map(chord);
  s.mel = parse(s.melody);
  s.cnt = parse(s.counter);
}

export function createMusic(ctx, bus) {
  const level = ctx.createGain();
  level.gain.value = 0;
  level.connect(bus);
  const verb = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 2.4), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
  verb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.34; verb.connect(wet); wet.connect(level);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const out = (send, pan = 0) => {
    const g = ctx.createGain();
    let n = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; }
    n.connect(level);
    if (send) { const s = ctx.createGain(); s.gain.value = send; n.connect(s); s.connect(verb); }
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
    bell(t, m, v, pan = 0.35) {
      const f = hz(m), g = out(0.5, pan);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      for (const [k, a] of [[1, 1], [2.76, 0.35], [5.4, 0.14]]) {
        const o = osc('sine', f * k, t, t + 1.2), kg = ctx.createGain();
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
    timpani(t, m, v) {
      const f = hz(m), g = out(0.4, -0.1), o = osc('sine', f * 1.02, t, t + 0.9);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.1);
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
      o.connect(g);
      hit(t, v * 0.4, 300, 1, 0.12, -0.1, 0.2, 'lowpass');
    },
  };

  let song = null, step = 0, next = 0, timer = 0, heat = 1, paused = false, parts = new Map(), queued = null, lead = [], crowd = 0;
  const RANK = ['1', '2', '3', '4', '5', '6', '7', '9', '8'], VOICES = 3;
  const pick = () => {
    lead = [...parts].filter(([kd]) => RANK.includes(kd)).sort((x, y) => RANK.indexOf(y[0]) - RANK.indexOf(x[0])).slice(0, VOICES);
    crowd = [...parts.values()].reduce((a, n) => a + n, 0);
  };

  function play16(s, t, i) {
    const bar = Math.floor(i / BAR) % 8, k = i % BAR, c = s.chords[bar], beat = 60 / s.bpm / 4, title = song === 'title';
    const root = c[0], low = root < 48 ? root : root - 12;
    const sn = s.snare[bar % s.snare.length][k];
    const drum = title ? 0.07 : heat >= 2 ? 0.2 : 0.14;
    if (sn === 'o') inst.snare(t, drum * 1.3);
    else if (sn === 'x') inst.snare(t, drum * 0.75);
    else if (sn === 'r') inst.roll(t, beat, drum);
    if (s.kick[k] === 'x') inst.kick(t, title ? 0.22 : 0.38);
    if (!title && k === 0 && (bar === 0 || bar === 4) && heat >= 2) inst.cymbal(t, 0.07);
    if (heat < 2 && !title) return;

    const mel = s.mel.get(i % LOOP), cnt = s.cnt.get(i % LOOP);
    if (title) {
      if (mel) inst.bell(t, mel[0], 0.07, 0.1);
      if (k % 4 === 0) inst.bell(t, c[(k / 4) % c.length] + 12, 0.025, -0.3);
      if (cnt) inst.flute(t, cnt[0], cnt[1] * beat, 0.03, -0.2);
      if (k === 0) inst.horn(t, c.slice(1).map((m) => m + 12)[0], beat * 15, 0.022, 0);
      return;
    }
    if (k % 4 === 0 && queued) { parts = queued; queued = null; pick(); }
    if (mel) inst.flute(t, mel[0], mel[1] * beat, 0.05);
    const tone = (j) => c[((j % 3) + 3) % 3];
    const under = (m) => { for (let d = 3; d < 10; d++) if (c.some((x) => (((x - (m - d)) % 12) + 12) % 12 === 0)) return m - d; return m - 5; };
    for (const [kind, n] of lead) {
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
    if (parts.has('B')) {
      if (cnt) inst.trumpet(t, cnt[0] - 12, cnt[1] * beat, 0.045, -0.2);
      if (k % 4 === 0) inst.tuba(t, k % 8 === 0 ? low : low + 7, beat * 3, 0.14);
      if (k === 0) inst.cymbal(t, 0.06);
    }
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
      step = (step + 1) % LOOP;
    }
  }

  return {
    play(name) {
      if (song === name && timer) { level.gain.setTargetAtTime(1, ctx.currentTime, 0.2); paused = false; return; }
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
    pause(on) {
      paused = on;
      level.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.1);
      if (!on) next = ctx.currentTime + 0.05;
    },
    stop(sec = 0.6) {
      level.gain.cancelScheduledValues(ctx.currentTime);
      level.gain.setTargetAtTime(0, ctx.currentTime, sec / 3);
      song = null;
      clearInterval(timer); timer = 0;
    },
  };
}
