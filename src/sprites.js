import { TYPES } from './config.js';

export const TAU = Math.PI * 2;
export const INK = '#16161f';

export function layer(w, h, px) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w * px));
  c.height = Math.max(1, Math.ceil(h * px));
  const g = c.getContext('2d');
  g.scale(px, px);
  return [c, g];
}

export function random(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const css = ([r, g, b], a = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${a})`;
export const mix = (a, b, k) => { const x = hex(a), y = hex(b); return css(x.map((v, i) => v + (y[i] - v) * k)); };
export const shade = (c, k) => (k >= 0 ? mix(c, '#ffffff', k) : mix(c, '#000000', -k));
export const alpha = (c, a) => css(hex(c), a);

export function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
export function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
export function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); }

export function soft(g, color, blur, paint) {
  g.save();
  const m = g.getTransform(), k = Math.hypot(m.a, m.b);
  g.shadowColor = color;
  g.shadowBlur = blur * k;
  g.shadowOffsetX = 10000 * k;
  g.translate(-10000, 0);
  g.fillStyle = '#000';
  paint();
  g.fill();
  g.restore();
}

const S = 56, HALF = S / 2;

function treads(g, len, off, wid, phase, dark = '#2a2c36') {
  for (const s of [-1, 1]) {
    const y = s * off - wid / 2;
    g.fillStyle = INK; rr(g, -len - 1.4, y - 1.4, len * 2 + 2.8, wid + 2.8, 3.6); g.fill();
    g.fillStyle = dark; rr(g, -len, y, len * 2, wid, 2.6); g.fill();
    g.save(); rr(g, -len, y, len * 2, wid, 2.6); g.clip();
    g.fillStyle = 'rgba(255,255,255,.13)';
    for (let x = -len - 4 + (phase ? 2 : 0); x < len + 4; x += 4) g.fillRect(x, y, 1.6, wid);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-len, y + wid - 1.6, len * 2, 1.6);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(-len, y + 0.6, len * 2, 1);
    g.restore();
  }
}

function body(g, path, color, dark) {
  g.save();
  g.lineJoin = 'round';
  path(); g.strokeStyle = INK; g.lineWidth = 3.2; g.stroke();
  path(); g.fillStyle = dark; g.fill();
  g.save(); path(); g.clip();
  g.translate(-0.6, -0.9);
  path(); g.fillStyle = color; g.fill();
  const f = g.createRadialGradient(-3, -3, 1, 0, 0, 22);
  f.addColorStop(0, 'rgba(255,255,255,.32)'); f.addColorStop(0.6, 'rgba(255,255,255,0)'); f.addColorStop(1, 'rgba(0,0,0,.18)');
  g.fillStyle = f; g.fillRect(-30, -30, 60, 60);
  g.restore();
  g.restore();
}

function barrel(g, x0, x1, w, color, y = 0) {
  g.fillStyle = INK; rr(g, x0 - 1.2, y - w / 2 - 1.2, x1 - x0 + 2.4, w + 2.4, 2); g.fill();
  g.fillStyle = color; rr(g, x0, y - w / 2, x1 - x0, w, 1.4); g.fill();
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(x0 + 1, y - w / 2 + 0.8, x1 - x0 - 3, Math.max(0.8, w * 0.22));
  g.fillStyle = INK; rr(g, x1 - 3.6, y - w / 2 - 1.6, 4.6, w + 3.2, 1.2); g.fill();
  g.fillStyle = shade(color, -0.25); rr(g, x1 - 2.6, y - w / 2 - 0.6, 2.6, w + 1.2, 0.8); g.fill();
}

const MODELS = {
  standard: {
    hull(g, t, phase) {
      treads(g, 16, 11.5, 7.5, phase);
      body(g, () => rr(g, -14.5, -9.5, 29, 19, 4), t.body, t.dark);
      g.fillStyle = 'rgba(0,0,0,.22)'; for (let y = -5; y <= 5; y += 2.5) g.fillRect(-12, y - 0.5, 5, 1);
      g.fillStyle = t.accent; rr(g, 7.5, -8, 3, 16, 1); g.fill();
      g.fillStyle = '#fff6c9'; disc(g, 13.2, -6.2, 1.3); disc(g, 13.2, 6.2, 1.3);
    },
    turret(g, t) {
      barrel(g, 4, 23, 5.2, shade(t.dark, 0.15));
      body(g, () => { g.beginPath(); g.ellipse(-1, 0, 9.5, 8.5, 0, 0, TAU); }, t.body, t.dark);
      g.fillStyle = 'rgba(0,0,0,.25)'; disc(g, -3, -1, 3.2);
      g.fillStyle = t.accent; disc(g, -3.4, -1.4, 2.2);
    },
  },
};

const MAKERS = {
  player: {
    hull(g, t, phase) {
      treads(g, 16.5, 11.5, 7.5, phase);
      body(g, () => { g.beginPath(); g.moveTo(-15, -9.5); g.lineTo(10, -9.5); g.lineTo(16, -5); g.lineTo(16, 5); g.lineTo(10, 9.5); g.lineTo(-15, 9.5); g.closePath(); }, t.body, t.dark);
      g.fillStyle = '#ffffff'; poly(g, [[3, -9.5], [7, -9.5], [7, 9.5], [3, 9.5]]); g.fill();
      g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = -5; y <= 5; y += 2.5) g.fillRect(-13, y - 0.5, 5, 1);
      g.fillStyle = t.accent; disc(g, 14, -5.6, 1.5); disc(g, 14, 5.6, 1.5);
    },
    turret(g, t) {
      barrel(g, 4, 24, 5.6, '#dfe7f5');
      body(g, () => rr(g, -10, -8.5, 17, 17, 6), t.body, t.dark);
      g.fillStyle = t.accent;
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * TAU / 10, r = i % 2 ? 1.8 : 4.2; g.lineTo(-2 + Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill();
      g.strokeStyle = INK; g.lineWidth = 0.8; g.stroke();
    },
  },
  1: {
    hull(g, t) {
      const oct = () => poly(g, Array.from({ length: 8 }, (_, i) => [Math.cos((i + 0.5) * TAU / 8) * 17, Math.sin((i + 0.5) * TAU / 8) * 17]));
      body(g, oct, '#c9cdd3', '#7d838c');
      g.fillStyle = '#5f646c';
      for (let i = 0; i < 8; i++) disc(g, Math.cos((i + 0.5) * TAU / 8) * 13.4, Math.sin((i + 0.5) * TAU / 8) * 13.4, 1.2);
      g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.stroke();
    },
    turret(g, t) {
      barrel(g, 4, 22, 6, '#596273');
      body(g, () => { g.beginPath(); g.arc(0, 0, 10, 0, TAU); }, t.body, t.dark);
      g.fillStyle = t.dark; disc(g, 0, 0, 5);
      g.fillStyle = t.accent; disc(g, -0.6, -0.6, 3.2);
    },
  },
  2: MODELS.standard,
  3: {
    hull(g, t, phase) {
      treads(g, 15, 10.5, 6.5, phase);
      body(g, () => { g.beginPath(); g.moveTo(-14, -8.5); g.lineTo(6, -8.5); g.quadraticCurveTo(16, -6, 18, 0); g.quadraticCurveTo(16, 6, 6, 8.5); g.lineTo(-14, 8.5); g.closePath(); }, t.body, t.dark);
      g.fillStyle = t.accent; poly(g, [[6, -4], [13, 0], [6, 4], [8.5, 0]]); g.fill();
    },
    turret(g, t) {
      g.fillStyle = INK; rr(g, -11.2, -6.6, 27.4, 13.2, 3); g.fill();
      g.fillStyle = shade(t.dark, 0.1); rr(g, -10, -5.4, 25, 10.8, 2.4); g.fill();
      g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-9, -4.4, 22, 2);
      g.fillStyle = '#f4f4f4'; g.beginPath(); g.moveTo(15, -3.2); g.quadraticCurveTo(21, -2.8, 22.5, 0); g.quadraticCurveTo(21, 2.8, 15, 3.2); g.fill();
      g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
      body(g, () => rr(g, -8, -7, 12, 14, 4), t.body, t.dark);
    },
  },
  4: {
    hull(g, t, phase) {
      treads(g, 16, 12.5, 7, phase);
      body(g, () => rr(g, -15.5, -11, 30, 22, 3.5), t.body, t.dark);
      g.save(); rr(g, -15, -10.5, 8, 21, 2); g.clip();
      g.fillStyle = INK; g.fillRect(-16, -11, 9, 22);
      g.fillStyle = t.body; for (let k = -16; k < 12; k += 5) { poly(g, [[-16, k], [-12, k - 4], [-12, k - 1.5], [-16, k + 2.5]]); g.fill(); }
      g.restore();
      g.fillStyle = '#3a3a3a'; disc(g, 9, -6, 2.6); disc(g, 9, 6, 2.6);
      g.fillStyle = '#ff4d4d'; disc(g, 9, -6, 1.1); disc(g, 9, 6, 1.1);
    },
    turret(g, t) {
      barrel(g, 3, 19, 4.4, '#4a4a4a');
      body(g, () => { g.beginPath(); g.arc(-1, 0, 7.5, 0, TAU); }, t.body, t.dark);
      g.fillStyle = INK; disc(g, -1, 0, 2.6);
    },
  },
  5: {
    hull(g, t, phase) {
      treads(g, 15.5, 11, 7, phase);
      body(g, () => rr(g, -14.5, -9.5, 29, 19, 7), t.body, t.dark);
      g.fillStyle = 'rgba(0,0,0,.3)'; for (let i = 0; i < 3; i++) { poly(g, [[3 + i * 3.4, -5], [4.6 + i * 3.4, -5], [6.8 + i * 3.4, 0], [4.6 + i * 3.4, 5], [3 + i * 3.4, 5], [5 + i * 3.4, 0]]); g.fill(); }
    },
    turret(g, t) {
      for (const y of [-3.6, 0, 3.6]) barrel(g, 4, y ? 20 : 22.5, 3, '#5a5f6e', y);
      body(g, () => { g.beginPath(); g.arc(-1, 0, 9, 0, TAU); }, t.body, t.dark);
      g.fillStyle = t.dark; for (let i = 0; i < 6; i++) disc(g, -1 + Math.cos(i * TAU / 6) * 4.6, Math.sin(i * TAU / 6) * 4.6, 1.2);
      g.fillStyle = t.accent; disc(g, -1, 0, 2);
    },
  },
  6: {
    hull(g, t) {
      body(g, () => { g.beginPath(); g.arc(0, 0, 17, 0, TAU); }, '#cfd4da', '#808891');
      g.fillStyle = 'rgba(0,0,0,.15)'; disc(g, 0, 0, 13);
      g.fillStyle = '#e8ecef'; disc(g, -0.5, -0.5, 12.4);
      g.fillStyle = '#6b737c';
      for (let i = 0; i < 6; i++) disc(g, Math.cos(i * TAU / 6) * 14.8, Math.sin(i * TAU / 6) * 14.8, 1.1);
    },
    turret(g, t) {
      barrel(g, 4, 27, 6, '#3d4452');
      body(g, () => { g.beginPath(); g.arc(0, 0, 10.5, 0, TAU); }, t.body, t.dark);
      g.save(); g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.clip();
      g.fillStyle = t.accent; g.fillRect(-4, -12, 3.5, 24); g.fillRect(3, -12, 3.5, 24);
      g.restore();
      g.fillStyle = '#ffd95a'; disc(g, 0, 0, 3.4);
      g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 3.4, 0, TAU); g.stroke();
    },
  },
  7: {
    hull(g, t, phase) {
      treads(g, 14, 10.5, 6, phase);
      body(g, () => { g.beginPath(); g.moveTo(-16, 0); g.quadraticCurveTo(-15, -9.5, -4, -9.5); g.quadraticCurveTo(12, -9.5, 18, 0); g.quadraticCurveTo(12, 9.5, -4, 9.5); g.quadraticCurveTo(-15, 9.5, -16, 0); g.closePath(); }, t.body, t.dark);
      g.fillStyle = t.accent; rr(g, -12, -1, 26, 2, 1); g.fill();
    },
    turret(g, t) {
      barrel(g, 4, 23, 4.8, '#3c2f57');
      body(g, () => { g.beginPath(); g.ellipse(-1.5, 0, 9.5, 7.5, 0, 0, TAU); }, t.body, t.dark);
      g.fillStyle = INK; rr(g, -6, -9.5, 7, 3.2, 1.2); g.fill();
      g.fillStyle = '#9ff7ff'; disc(g, 0.5, -7.9, 1.2);
    },
  },
  8: {
    hull(g, t, phase) {
      treads(g, 16, 11.5, 7, phase, '#1b1d24');
      body(g, () => { g.beginPath(); g.moveTo(-15.5, -9.5); g.lineTo(9, -9.5); g.lineTo(17, -3); g.lineTo(17, 3); g.lineTo(9, 9.5); g.lineTo(-15.5, 9.5); g.closePath(); }, t.body, t.dark);
      g.fillStyle = t.accent; g.fillRect(-13, -8, 2.2, 16); g.fillRect(-9, -8, 1, 16);
      g.fillRect(9, -6.8, 5, 1.2); g.fillRect(9, 5.6, 5, 1.2);
    },
    turret(g, t) {
      for (const y of [-6.4, 6.4]) {
        g.fillStyle = INK; rr(g, -7.2, y - 3.8, 23, 7.6, 2.4); g.fill();
        g.fillStyle = '#454b5a'; rr(g, -6, y - 2.6, 20.6, 5.2, 1.8); g.fill();
        g.fillStyle = '#f0f0f0'; g.beginPath(); g.moveTo(14.6, y - 2.4); g.quadraticCurveTo(19, y - 2, 20.6, y); g.quadraticCurveTo(19, y + 2, 14.6, y + 2.4); g.fill();
      }
      body(g, () => rr(g, -9, -6, 16, 12, 4), t.body, t.dark);
      g.fillStyle = t.accent; disc(g, -1, 0, 2.4);
    },
  },
  B: {
    hull(g, t, phase) {
      g.save(); g.scale(1.45, 1.45);
      treads(g, 17, 12, 7.5, phase, '#22252d');
      body(g, () => { g.beginPath(); g.moveTo(-16, -10); g.lineTo(11, -10); g.lineTo(17.5, -4); g.lineTo(17.5, 4); g.lineTo(11, 10); g.lineTo(-16, 10); g.closePath(); }, t.body, t.dark);
      g.fillStyle = INK; g.fillRect(-14, -7.5, 9, 15);
      g.fillStyle = t.accent; for (let y = -6; y <= 4.5; y += 3) g.fillRect(-13, y, 7, 1.4);
      g.fillStyle = '#ffcf4a'; poly(g, [[6, -10], [10, -10], [6, 10], [2, 10]]); g.fill();
      g.restore();
    },
    turret(g, t) {
      g.save(); g.scale(1.45, 1.45);
      barrel(g, 5, 23, 7, '#3a3f49');
      for (const y of [-8, 8]) barrel(g, 2, 13, 3.2, '#3a3f49', y);
      body(g, () => rr(g, -11, -9.5, 20, 19, 6), t.body, t.dark);
      g.fillStyle = t.accent; disc(g, -2, 0, 4);
      g.fillStyle = INK; disc(g, -2, 0, 1.6);
      g.restore();
    },
  },
};

export class TankSprite {
  constructor(kind, px) {
    this.kind = kind;
    this.type = TYPES[kind];
    this.px = Math.min(px, 4);
    this.size = kind === 'B' ? S * 1.5 : S;
    const m = MAKERS[kind] || MODELS.standard;
    this.hull = [0, 1].map((ph) => this.paint((g) => m.hull(g, this.type, ph)));
    this.turret = this.paint((g) => m.turret(g, this.type));
    this.hullMask = this.mask(this.hull[0]);
    this.turretMask = this.mask(this.turret);
    this.white = [this.whiten(this.hull[0]), this.whiten(this.turret)];
  }

  paint(fn) {
    const [c, g] = layer(this.size, this.size, this.px);
    g.translate(this.size / 2, this.size / 2);
    fn(g);
    return c;
  }

  mask(img) {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  whiten(img) {
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }
}

export const LIFT = 5, TURRET_LIFT = 3;

export function drawTank(g, spr, t) {
  const s = spr.size, h = s / 2, tf = Math.floor(t.dist / 3) % 2;
  const kx = Math.cos(t.turret) * t.recoil * 3, ky = Math.sin(t.turret) * t.recoil * 3;
  g.save();
  g.translate(t.x, t.y);
  for (let z = 0; z < LIFT; z += 1.25) { g.save(); g.translate(0, -z); g.rotate(t.hull); g.drawImage(spr.hullMask, -h, -h, s, s); g.restore(); }
  g.save(); g.translate(0, -LIFT); g.rotate(t.hull);
  g.drawImage(spr.hull[tf], -h, -h, s, s);
  if (t.flash > 0) { g.globalAlpha = t.flash; g.drawImage(spr.white[0], -h, -h, s, s); g.globalAlpha = 1; }
  g.restore();
  g.translate(-kx, -LIFT - ky);
  for (let z = 0; z < TURRET_LIFT; z += 1.5) { g.save(); g.translate(0, -z); g.rotate(t.turret); g.drawImage(spr.turretMask, -h, -h, s, s); g.restore(); }
  g.translate(0, -TURRET_LIFT); g.rotate(t.turret);
  g.drawImage(spr.turret, -h, -h, s, s);
  if (t.flash > 0) { g.globalAlpha = t.flash; g.drawImage(spr.white[1], -h, -h, s, s); g.globalAlpha = 1; }
  g.restore();
}

export const CONTAINER = ['#b5483a', '#3f7f7a', '#36577a', '#c48a2c', '#6c727a', '#6f7d4a', '#8a4f7d'];
const LOGOS = ['碼', '港', '海', '泊', '航', '洋', '舟'];

export function drawContainer(g, w, h, z, no) {
  const c = CONTAINER[no % CONTAINER.length], horiz = w >= h, rnd = random(no * 7 + 3);
  const top = shade(c, 0.08), side = shade(c, -0.32);
  g.fillStyle = INK; rr(g, -1, -z - 1, w + 2, h + 2, 3); g.fill(); rr(g, -1, h - z - 4, w + 2, z + 5, 3); g.fill();
  g.fillStyle = side; g.fillRect(0, h - z, w, z);
  if (horiz) {
    for (let x = 4; x < w - 3; x += 5) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x, h - z + 2, 1.6, z - 4); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(x + 1.8, h - z + 2, 1.2, z - 4); }
  } else {
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(w / 2 - 0.6, h - z + 1, 1.2, z - 2);
    for (const x of [w * 0.28, w * 0.72]) { g.fillStyle = '#d8d8d8'; g.fillRect(x - 0.9, h - z + 2, 1.8, z - 4); g.fillStyle = INK; g.fillRect(x - 1.8, h - z * 0.55, 3.6, 2.4); }
  }
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, h - 2, w, 2);
  g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, h - z, w, 1.2);
  g.fillStyle = top; g.fillRect(0, -z, w, h);
  const f = g.createLinearGradient(0, -z, w * 0.6, h - z);
  f.addColorStop(0, 'rgba(255,255,255,.22)'); f.addColorStop(1, 'rgba(0,0,0,.08)');
  g.fillStyle = f; g.fillRect(0, -z, w, h);
  g.save(); g.beginPath(); g.rect(2.5, -z + 2.5, w - 5, h - 5); g.clip();
  if (horiz) for (let x = 5; x < w - 3; x += 4.5) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x, -z, 1.4, h); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x + 1.6, -z, 1.1, h); }
  else for (let y = 5; y < h - 3; y += 4.5) { g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, -z + y, w, 1.4); g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(0, -z + y + 1.6, w, 1.1); }
  for (let i = 0; i < 3; i++) {
    const x = rnd() * w, y = -z + rnd() * h, r = 3 + rnd() * 7;
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, 'rgba(110,60,30,.32)'); q.addColorStop(1, 'rgba(110,60,30,0)');
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.restore();
  g.strokeStyle = shade(c, -0.45); g.lineWidth = 1.6; g.strokeRect(1.3, -z + 1.3, w - 2.6, h - 2.6);
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.8; g.strokeRect(2.6, -z + 2.6, w - 5.2, h - 5.2);
  g.fillStyle = INK; for (const [x, y] of [[0.5, -z + 0.5], [w - 4.5, -z + 0.5], [0.5, h - z - 4.5], [w - 4.5, h - z - 4.5]]) g.fillRect(x, y, 4, 4);
  if (Math.max(w, h) >= 80) {
    const cx = w / 2, cy = -z + h / 2;
    g.fillStyle = 'rgba(255,255,255,.85)';
    g.font = `900 ${Math.min(w, h) * 0.5}px "Noto Sans TC", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(cx, cy); if (!horiz) g.rotate(Math.PI / 2);
    g.globalAlpha = 0.5; g.fillText(LOGOS[no % LOGOS.length], 0, 1);
    g.restore();
  }
}

export function drawBlock(g, s, z) {
  g.fillStyle = INK; rr(g, 1, -z + 1, s - 2, s - 2, 4); g.fill(); rr(g, 1, s - z - 4, s - 2, z + 4, 4); g.fill();
  g.fillStyle = '#8f8a80'; g.fillRect(2.5, s - z, s - 5, z - 1.5);
  g.save(); g.beginPath(); g.rect(2.5, s - z, s - 5, z - 1.5); g.clip();
  g.fillStyle = '#f2c230';
  for (let x = -z; x < s; x += 9) { poly(g, [[x, s], [x + 4.5, s], [x + 4.5 + z, s - z], [x + z, s - z]]); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, s - 3, s, 3);
  g.restore();
  g.fillStyle = '#c9c4b8'; rr(g, 2.5, -z + 2.5, s - 5, s - 5, 3); g.fill();
  const f = g.createLinearGradient(0, -z, s, s - z);
  f.addColorStop(0, 'rgba(255,255,255,.35)'); f.addColorStop(1, 'rgba(0,0,0,.1)');
  g.fillStyle = f; rr(g, 2.5, -z + 2.5, s - 5, s - 5, 3); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1; g.strokeRect(7, -z + 7, s - 14, s - 14);
  g.fillStyle = 'rgba(0,0,0,.25)'; for (const [x, y] of [[9, 9], [s - 9, 9], [9, s - 9], [s - 9, s - 9]]) disc(g, x, -z + y, 1.3);
}

export function drawCrate(g, s, z, hurt) {
  const m = 3, w = s - m * 2;
  g.save(); g.translate(m, m);
  g.fillStyle = INK; rr(g, -1, -z - 1, w + 2, w + 2, 2.5); g.fill(); rr(g, -1, w - z - 3, w + 2, z + 4, 2.5); g.fill();
  g.fillStyle = '#8a5a2e'; g.fillRect(0, w - z, w, z);
  for (let y = w - z + 4; y < w; y += 5) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, y, w, 1); }
  g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, w - 2, w, 2);
  g.fillStyle = '#d29a5c'; g.fillRect(0, -z, w, w);
  for (let x = 0; x < w; x += w / 4) { g.fillStyle = 'rgba(90,50,20,.35)'; g.fillRect(x, -z, 1, w); g.fillStyle = 'rgba(255,230,190,.25)'; g.fillRect(x + 1, -z, 1, w); }
  g.strokeStyle = '#a8703c'; g.lineWidth = 4; g.strokeRect(2, -z + 2, w - 4, w - 4);
  g.strokeStyle = '#e8b878'; g.lineWidth = 1; g.strokeRect(1, -z + 1, w - 2, w - 2);
  g.lineCap = 'square'; g.strokeStyle = '#a8703c'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(4, -z + 4); g.lineTo(w - 4, w - z - 4); g.stroke();
  g.strokeStyle = 'rgba(255,230,190,.35)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(4, -z + 2.5); g.lineTo(w - 2.5, w - z - 4); g.stroke();
  g.fillStyle = '#5a5a5a'; for (const [x, y] of [[3, 3], [w - 3, 3], [3, w - 3], [w - 3, w - 3]]) disc(g, x, -z + y, 1.1);
  if (hurt) {
    g.strokeStyle = INK; g.lineWidth = 1.4; g.lineJoin = 'round';
    for (const l of [[[w * 0.3, 0], [w * 0.42, w * 0.3], [w * 0.34, w * 0.5], [w * 0.5, w * 0.75]], [[w, w * 0.35], [w * 0.7, w * 0.45], [w * 0.62, w * 0.7]], [[0, w * 0.7], [w * 0.2, w * 0.62]]]) {
      g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y - z) : g.moveTo(x, y - z))); g.stroke();
    }
    g.fillStyle = 'rgba(40,20,10,.35)'; poly(g, [[w * 0.36, w * 0.28 - z], [w * 0.5, w * 0.42 - z], [w * 0.4, w * 0.5 - z]]); g.fill();
  }
  g.restore();
}

export function portrait(kind, size) {
  const c = document.createElement('canvas'), dpr = Math.min(3, window.devicePixelRatio || 1) * 1.5;
  c.width = c.height = Math.round(size * dpr);
  c.style.width = c.style.height = size + 'px';
  const g = c.getContext('2d'), k = (size / (kind === 'B' ? 70 : 46)) * dpr;
  g.scale(k, k);
  const spr = new TankSprite(kind, k);
  const sz = kind === 'B' ? 70 : 46;
  const t = { x: sz / 2, y: sz / 2 + 4, hull: -0.6, turret: -0.6, dist: 0, recoil: 0, flash: 0 };
  g.globalAlpha = 0.25; g.fillStyle = '#000'; g.beginPath(); g.ellipse(t.x + 2, t.y + 3, sz * 0.36, sz * 0.26, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
  drawTank(g, spr, t);
  return c;
}
