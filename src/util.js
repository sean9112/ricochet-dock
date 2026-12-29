const PI = Math.PI, TAU = PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => a - TAU * Math.floor((a + PI) / TAU);
export const turnTo = (from, to, max) => {
  const d = wrap(to - from);
  return Math.abs(d) <= max ? to : from + Math.sign(d) * max;
};
export function impulse(ctx, sec, decay, rnd = Math.random) {
  const len = Math.floor(ctx.sampleRate * sec), ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * (1 - i / len) ** decay; }
  return ir;
}
export function noiseBuffer(ctx, rnd = Math.random) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
  return b;
}
export function reverb(ctx, buffer, wet, dest) {
  const v = ctx.createConvolver(), w = ctx.createGain();
  v.buffer = buffer; w.gain.value = wet; v.connect(w); w.connect(dest);
  return v;
}
export const pan = (x, w) => clamp((x / w - 0.5) * 1.6, -0.8, 0.8) || 0;
export const pips = (n, of) => `<span class="pips">${Array.from({ length: of }, (_, i) => `<i${i < n ? ' class="on"' : ''}></i>`).join('')}</span>`;
export function seeded(s) {
  s = (s * 2654435761) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
