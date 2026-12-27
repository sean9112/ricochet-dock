const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (n) => { const m = /^([A-G])(#|b)?(\d)$/.exec(n); return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const chord = (s) => s.split(' ').map(midi);

const SONGS = {
  title: {
    bpm: 88, swing: 0.08,
    chords: [chord('F3 A3 C4 E4'), chord('E3 G3 B3 D4'), chord('D3 F3 A3 C4'), chord('C3 E3 G3 B3')],
    kick: 'x.........x.....', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x.....x...x.....',
    arp: [0, 2, 1, 3, 2, 1, 3, 2],
  },
  day: {
    bpm: 108, swing: 0.04,
    chords: [chord('A3 C4 E4'), chord('F3 A3 C4'), chord('C4 E4 G4'), chord('G3 B3 D4')],
    kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', bass: 'x..x..x.x..x..x.',
    arp: [0, 1, 2, 1, 0, 1, 2, 3],
    lead: 'E5:4 A4:2 C5:2 E5:4 D5:2 C5:2 D5:4 C5:2 A4:2 C5:6 r:2 G4:2 C5:2 E5:4 G5:4 E5:2 D5:2 D5:6 B4:2 G4:4 r:4',
  },
  dusk: {
    bpm: 96, swing: 0.1,
    chords: [chord('D3 F3 A3'), chord('Bb2 D3 F3'), chord('F3 A3 C4'), chord('C3 E3 G3')],
    kick: 'x.......x..x....', snare: '....x.......x...', hat: '..x...x...x...x.', bass: 'x.....x...x...x.',
    arp: [0, 2, 1, 2, 0, 2, 1, 3],
    lead: 'A4:4 D5:4 F5:6 E5:2 D5:4 Bb4:4 F4:8 F4:2 A4:2 C5:4 F5:4 E5:4 E5:6 G5:2 E5:4 C5:4',
  },
  night: {
    bpm: 114, swing: 0,
    chords: [chord('E3 G3 B3'), chord('C3 E3 G3'), chord('D3 F#3 A3'), chord('B2 D3 F#3')],
    kick: 'x...x...x...x...', snare: '....x.......x..x', hat: '.xxx.xxx.xxx.xxx', bass: 'x.xx.xx.x.xx.xx.',
    arp: [0, 1, 2, 3, 2, 1, 0, 1],
    lead: 'B4:3 E5:3 G5:2 F#5:4 E5:4 E5:3 C5:3 E5:2 G5:4 r:4 F#5:3 D5:3 A4:2 D5:4 F#5:4 F#5:6 D#5:2 B4:8',
  },
  boss: {
    bpm: 134, swing: 0,
    chords: [chord('C3 Eb3 G3'), chord('Ab2 C3 Eb3'), chord('Bb2 D3 F3'), chord('G2 B2 D3')],
    kick: 'x..x..x.x..x..x.', snare: '....x.......x.x.', hat: 'xxxxxxxxxxxxxxxx', bass: 'xxxxxxxxxxxxxxxx',
    arp: [0, 1, 2, 1, 3, 2, 1, 2],
    lead: 'C5:2 C5:2 Eb5:2 G5:4 F5:2 Eb5:2 D5:2 C5:2 Ab4:2 C5:2 Eb5:6 r:4 D5:2 D5:2 F5:2 Bb5:4 Ab5:2 G5:2 F5:2 G5:6 F5:2 D5:4 B4:4',
  },
};

for (const s of Object.values(SONGS)) {
  s.melody = new Map();
  if (!s.lead) continue;
  let at = 0;
  for (const w of s.lead.split(/\s+/)) { const [n, d] = w.split(':'); if (n !== 'r') s.melody.set(at, [midi(n), Number(d)]); at += Number(d); }
}

export function createMusic(ctx, bus) {
  const level = ctx.createGain();
  level.gain.value = 0;
  level.connect(bus);
  const duck = ctx.createGain();
  duck.connect(level);
  const verb = ctx.createConvolver(), len = Math.floor(ctx.sampleRate * 2.2), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
  verb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.3; verb.connect(wet); wet.connect(level);
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const bus2 = (send, pan = 0, toDuck = true) => {
    const g = ctx.createGain();
    let n = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; }
    n.connect(toDuck ? duck : level);
    if (send) { const s = ctx.createGain(); s.gain.value = send; n.connect(s); s.connect(verb); }
    return g;
  };
  const env = (g, t, v, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };

  const inst = {
    kick(t, v) {
      const o = ctx.createOscillator(), g = bus2(0, 0, false);
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      env(g, t, v, 0.002, 0.28); o.connect(g); o.start(t); o.stop(t + 0.35);
      duck.gain.cancelScheduledValues(t); duck.gain.setValueAtTime(0.55, t); duck.gain.linearRampToValueAtTime(1, t + 0.18);
    },
    snare(t, v) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = bus2(0.25, 0.1, false);
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.7;
      env(g, t, v, 0.002, 0.14); s.connect(f); f.connect(g); s.start(t, Math.random() * 0.5); s.stop(t + 0.2);
      const o = ctx.createOscillator(), h = bus2(0, 0.1, false);
      o.type = 'triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.06);
      env(h, t, v * 0.6, 0.002, 0.07); o.connect(h); o.start(t); o.stop(t + 0.1);
    },
    hat(t, v, open) {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = bus2(0, -0.25, false);
      s.buffer = noise; f.type = 'highpass'; f.frequency.value = 7500;
      env(g, t, v, 0.001, open ? 0.12 : 0.03); s.connect(f); f.connect(g); s.start(t, Math.random() * 0.5); s.stop(t + 0.2);
    },
    bass(t, m, d, v) {
      const o = ctx.createOscillator(), sub = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = bus2(0);
      o.type = 'sawtooth'; o.frequency.value = hz(m); sub.frequency.value = hz(m);
      f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + d);
      env(g, t, v, 0.005, d);
      o.connect(f); sub.connect(f); f.connect(g);
      o.start(t); sub.start(t); o.stop(t + d + 0.05); sub.stop(t + d + 0.05);
    },
    pad(t, notes, d, v) {
      const f = ctx.createBiquadFilter(), g = bus2(0.5);
      f.type = 'lowpass'; f.frequency.value = 1100; f.Q.value = 0.5;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + d * 0.25); g.gain.setValueAtTime(v, t + d * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + d);
      f.connect(g);
      for (const m of notes) for (const det of [-8, 7]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
        o.connect(f); o.start(t); o.stop(t + d + 0.05);
      }
    },
    pluck(t, m, v, pan) {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = bus2(0.35, pan);
      o.type = 'square'; o.frequency.value = hz(m);
      f.type = 'lowpass'; f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(400, t + 0.15);
      env(g, t, v, 0.003, 0.18); o.connect(f); f.connect(g); o.start(t); o.stop(t + 0.25);
    },
    lead(t, m, d, v) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = bus2(0.4, 0.05);
      o.type = 'triangle'; o2.type = 'square'; o.frequency.value = hz(m); o2.frequency.value = hz(m) * 1.003;
      const lfo = ctx.createOscillator(), dep = ctx.createGain();
      lfo.frequency.value = 5.5; dep.gain.setValueAtTime(0, t); dep.gain.linearRampToValueAtTime(hz(m) * 0.012, t + 0.25);
      lfo.connect(dep); dep.connect(o.frequency); dep.connect(o2.frequency);
      const mix2 = ctx.createGain(); mix2.gain.value = 0.25; o2.connect(mix2);
      f.type = 'lowpass'; f.frequency.value = 2600;
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.setValueAtTime(v * 0.8, t + d * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.12);
      o.connect(f); mix2.connect(f); f.connect(g);
      for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + d + 0.2); }
    },
  };

  let song = null, step = 0, next = 0, timer = 0, heat = 1, paused = false;

  function play16(s, t, i) {
    const bar = Math.floor(i / 16) % 4, k = i % 16, c = s.chords[bar], beat = 60 / s.bpm / 4;
    if (k === 0) inst.pad(t, c, beat * 16, heat >= 1 ? 0.028 : 0.04);
    if (heat >= 1 && s.kick[k] === 'x') inst.kick(t, 0.5);
    if (heat >= 1 && s.bass[k] === 'x') inst.bass(t, c[0] - 12, beat * 1.6, 0.16);
    if (s.hat[k] === 'x') inst.hat(t, heat >= 2 ? 0.07 : 0.045, k === 14 && heat >= 2);
    if (heat >= 2 && s.snare[k] === 'x') inst.snare(t, 0.3);
    if (heat >= 2 && k % 2 === 0) {
      const idx = s.arp[(k / 2) % s.arp.length], m = c[idx % c.length] + 12 * (1 + Math.floor(idx / c.length));
      inst.pluck(t, m, 0.035, k % 4 ? 0.3 : -0.3);
    }
    if (heat >= 3) { const n = s.melody.get(i % 64); if (n) inst.lead(t, n[0], n[1] * beat * 0.9, 0.06); }
  }

  function pump() {
    if (!song || paused) return;
    const s = SONGS[song];
    if (next < ctx.currentTime) next = ctx.currentTime + 0.03;
    while (next < ctx.currentTime + 0.15) {
      const beat = 60 / s.bpm / 4, sw = step % 2 ? beat * s.swing : 0;
      play16(s, next + sw, step);
      next += beat;
      step = (step + 1) % 64;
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
