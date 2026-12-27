const PI = Math.PI, TAU = PI * 2;
export const wrap = (a) => a - TAU * Math.floor((a + PI) / TAU);
export const turnTo = (from, to, max) => {
  const d = wrap(to - from);
  return Math.abs(d) <= max ? to : from + Math.sign(d) * max;
};
export function seeded(s) {
  s = (s * 2654435761) | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
