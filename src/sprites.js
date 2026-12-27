import { TYPES } from './config.js';

export const TAU = Math.PI * 2;
export const INK = '#2a3062';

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
  9: {
    hull(g, t, phase) {
      treads(g, 15, 11, 6.5, phase, '#3a3364');
      body(g, () => { g.beginPath(); g.moveTo(-15, -7); g.quadraticCurveTo(-15, -10, -11, -10); g.lineTo(8, -10); g.quadraticCurveTo(17, -7, 17, 0); g.quadraticCurveTo(17, 7, 8, 10); g.lineTo(-11, 10); g.quadraticCurveTo(-15, 10, -15, 7); g.closePath(); }, t.body, t.dark);
      g.fillStyle = 'rgba(255,255,255,.55)'; for (const y of [-6.5, 6.5]) { g.beginPath(); g.moveTo(-12, y); g.lineTo(10, y * 0.7); g.lineTo(-12, y * 0.55); g.closePath(); g.fill(); }
      g.fillStyle = t.accent; disc(g, 12.5, -4.5, 1.2); disc(g, 12.5, 4.5, 1.2);
    },
    turret(g, t) {
      barrel(g, 4, 24, 4.4, '#4a3f86');
      body(g, () => { g.beginPath(); g.ellipse(-1.5, 0, 9, 8, 0, 0, TAU); }, t.body, t.dark);
      const f = g.createRadialGradient(-3, -2.5, 0.5, -1.5, 0, 6);
      f.addColorStop(0, '#ffffff'); f.addColorStop(0.5, '#e3dcff'); f.addColorStop(1, '#9d8be0');
      g.fillStyle = f; disc(g, -1.5, 0, 5);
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

const SERIF = '"Noto Serif TC", "Songti TC", "PMingLiU", serif';

export function drawContainer(g, w, h, z, no, skin) {
  const c = skin.boxes[no % skin.boxes.length], horiz = w >= h;
  const top = shade(c, 0.18), side = mix(c, '#5f6bb0', 0.32), edge = mix(c, '#4a5398', 0.5);
  g.fillStyle = alpha(INK, 0.85); rr(g, -1, -z - 1, w + 2, h + z + 2, 5); g.fill();
  g.fillStyle = side; rr(g, 0, h - z - 4, w, z + 4, [0, 0, 4, 4]); g.fill();
  g.save(); g.beginPath(); g.rect(0, h - z, w, z); g.clip();
  if (horiz) for (let x = 5; x < w - 3; x += 5) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x, h - z + 2, 1.6, z - 4); g.fillStyle = alpha(INK, 0.14); g.fillRect(x + 1.8, h - z + 2, 1.1, z - 4); }
  else for (const x of [w * 0.3, w * 0.7]) { g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x - 0.9, h - z + 2, 1.8, z - 4); }
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, h - z, w, 1.2);
  g.restore();
  const f = g.createLinearGradient(0, -z, w * 0.5, h - z);
  f.addColorStop(0, shade(c, 0.45)); f.addColorStop(1, top);
  g.fillStyle = f; rr(g, 0, -z, w, h, 4); g.fill();
  g.save(); rr(g, 2.5, -z + 2.5, w - 5, h - 5, 3); g.clip();
  if (horiz) for (let x = 6; x < w - 3; x += 5) { g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x, -z, 1.3, h); g.fillStyle = alpha(INK, 0.07); g.fillRect(x + 1.5, -z, 1, h); }
  else for (let y = 6; y < h - 3; y += 5) { g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, -z + y, w, 1.3); g.fillStyle = alpha(INK, 0.07); g.fillRect(0, -z + y + 1.5, w, 1); }
  g.restore();
  g.strokeStyle = edge; g.globalAlpha = 0.55; g.lineWidth = 1.2; g.beginPath(); g.roundRect(1.4, -z + 1.4, w - 2.8, h - 2.8, 3.5); g.stroke(); g.globalAlpha = 1;
  g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1; g.beginPath(); g.moveTo(3, h - z - 6); g.lineTo(3, -z + 5); g.quadraticCurveTo(3, -z + 3, 5, -z + 3); g.lineTo(w - 5, -z + 3); g.stroke();
  g.fillStyle = alpha(edge, 0.8);
  for (const [x, y] of [[1.5, -z + 1.5], [w - 5.5, -z + 1.5], [1.5, h - z - 5.5], [w - 5.5, h - z - 5.5]]) { rr(g, x, y, 4, 4, 1); g.fill(); }
  for (const x of [1.5, w - 5.5]) { rr(g, x, h - 5, 4, 4, 1); g.fill(); }
  if (Math.max(w, h) < 80) {
    g.strokeStyle = alpha(edge, 0.7); g.lineWidth = 1.4;
    for (const k of [0.38, 0.62]) { g.beginPath(); g.moveTo(w * k, h - z + 2); g.lineTo(w * k, h - 2); g.stroke(); }
    g.fillStyle = alpha(edge, 0.7); for (const k of [0.38, 0.62]) { rr(g, w * k - 1.6, h - z * 0.55, 3.2, 3, 1); g.fill(); }
  }
  if (Math.max(w, h) >= 80) {
    const cx = w / 2, cy = -z + h / 2, r = Math.min(w, h) * 0.3;
    g.fillStyle = 'rgba(255,255,255,.9)'; disc(g, cx, cy, r + 1.5);
    g.strokeStyle = edge; g.lineWidth = 1.4; g.beginPath(); g.arc(cx, cy, r - 1, 0, TAU); g.stroke();
    g.fillStyle = edge; g.font = `900 ${r * 1.15}px ${SERIF}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(skin.marks[no % skin.marks.length], cx, cy + r * 0.06);
  }
}

export function drawBlock(g, s, z, skin, no) {
  if (no % 3 !== 2) return drawContainer(g, s, s, z, no, skin);
  const c = skin.boxes[(no + 3) % skin.boxes.length], side = mix(c, '#5f6bb0', 0.34), rim = shade(c, 0.5), [lite, mid, deep] = skin.wood;
  g.fillStyle = alpha(INK, 0.85); rr(g, 0.5, -z + 2, s - 1, s + z - 2.5, 5); g.fill();
  g.fillStyle = mix(deep, '#5f6bb0', 0.2); rr(g, 1.6, s - 8, s - 3.2, 6.6, [0, 0, 4, 4]); g.fill();
  g.fillStyle = mid; rr(g, 1.6, -z + 3, s - 3.2, s - 3, 4); g.fill();
  for (let x = 6; x < s - 3; x += 7) { g.fillStyle = alpha(deep, 0.5); g.fillRect(x, -z + 4, 1, s - 5); }
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(3, -z + 4, s - 6, 1);
  const r = s * 0.205, h = z - 4;
  for (const [u, v] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.72], [0.7, 0.72]]) {
    const x = s * u, y = s * v - z + 3;
    g.fillStyle = alpha(INK, 0.85); rr(g, x - r - 1.2, y - 1.2, r * 2 + 2.4, h + r + 2.4, r + 1); g.fill();
    g.fillStyle = side; rr(g, x - r, y, r * 2, h + r * 0.9, [0, 0, r, r]); g.fill();
    g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x - r, y + h * 0.35, r * 2, 1.2); g.fillRect(x - r, y + h * 0.75, r * 2, 1.2);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x - r * 0.65, y + 2, 1.4, h);
    g.fillStyle = rim; disc(g, x, y, r);
    g.fillStyle = shade(c, 0.2); disc(g, x, y, r * 0.78);
    g.fillStyle = alpha('#ffffff', 0.85); disc(g, x + r * 0.35, y - r * 0.3, r * 0.17);
    g.strokeStyle = alpha(INK, 0.25); g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, r * 0.78, 0, TAU); g.stroke();
  }
  g.strokeStyle = skin.rope; g.lineWidth = 1.8; g.globalAlpha = 0.95;
  g.beginPath(); g.roundRect(s * 0.3 - r - 1, s * 0.3 - z + 3 + h * 0.55 - r, s * 0.4 + r * 2 + 2, s * 0.42 + r * 2, r); g.stroke();
  g.globalAlpha = 1;
}

export function drawCrate(g, s, z, hurt, skin) {
  const m = 3, w = s - m * 2, [lite, mid, deep] = skin.wood;
  g.save(); g.translate(m, m);
  g.fillStyle = alpha(INK, 0.85); rr(g, -1, -z - 1, w + 2, w + z + 2, 3.5); g.fill();
  g.fillStyle = mix(deep, '#5f6bb0', 0.25); rr(g, 0, w - z - 3, w, z + 3, [0, 0, 3, 3]); g.fill();
  for (let y = w - z + 4; y < w; y += 5) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, y, w, 1); }
  const f = g.createLinearGradient(0, -z, w, w - z);
  f.addColorStop(0, lite); f.addColorStop(1, mid);
  g.fillStyle = f; rr(g, 0, -z, w, w, 3); g.fill();
  for (let x = w / 4; x < w - 1; x += w / 4) { g.fillStyle = alpha(deep, 0.45); g.fillRect(x, -z + 1, 1, w - 2); }
  g.strokeStyle = deep; g.lineWidth = 3; g.beginPath(); g.roundRect(2, -z + 2, w - 4, w - 4, 2); g.stroke();
  g.lineCap = 'round'; g.beginPath(); g.moveTo(4.5, -z + 4.5); g.lineTo(w - 4.5, w - z - 4.5); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1; g.beginPath(); g.moveTo(1.5, w - z - 4); g.lineTo(1.5, -z + 3); g.quadraticCurveTo(1.5, -z + 1.5, 3, -z + 1.5); g.lineTo(w - 3, -z + 1.5); g.stroke();
  if (hurt) {
    g.strokeStyle = INK; g.lineWidth = 1.2; g.lineJoin = 'round'; g.globalAlpha = 0.7;
    for (const l of [[[w * 0.3, 0], [w * 0.42, w * 0.3], [w * 0.34, w * 0.5], [w * 0.5, w * 0.75]], [[w, w * 0.35], [w * 0.7, w * 0.45], [w * 0.62, w * 0.7]], [[0, w * 0.7], [w * 0.2, w * 0.62]]]) {
      g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y - z) : g.moveTo(x, y - z))); g.stroke();
    }
    g.globalAlpha = 1;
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
