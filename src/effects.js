const R = Math.random;
const TEAM = [{ core: 0xeafcff, glow: 0x45d4ff, trail: 0x7fe7ff }, { core: 0xfff1c9, glow: 0xff4b3e, trail: 0xff8a70 }];
export const teamColor = (team) => TEAM[team] || TEAM[1];
export const hexNum = (s) => parseInt(s.slice(1), 16);

const SIZE = { glow: 128, orb: 64, puff: 128, spark: 32, ring: 128, chip: 10, flash: 64 };

const DEPTH_NORMAL = 2700, DEPTH_ADD = 2900;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.cur = {};
    this.lights = [];
    this.addK = 1;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.em = {
      glow: this.make('glow', 'ADD', DEPTH_ADD),
      orb: this.make('orb', 'ADD', DEPTH_ADD),
      spark: this.make('spark', 'ADD', DEPTH_ADD),
      ring: this.make('ring', 'ADD', DEPTH_ADD),
      flash: this.make('flash', 'ADD', DEPTH_ADD + 1),
      smoke: this.make('puff', 'NORMAL', DEPTH_NORMAL),
      chip: this.make('chip', 'NORMAL', DEPTH_NORMAL - 1, { gravityY: 560 }),
      fire: this.make('orb', 'NORMAL', DEPTH_NORMAL + 1),
    };
  }

  v(k, d) {
    const x = this.cur[k] === undefined ? d : this.cur[k];
    if (Array.isArray(x)) return typeof x[0] === 'number' && x.length === 2 && this.cur.pick !== k ? x[0] + R() * (x[1] - x[0]) : x[Math.floor(R() * x.length)];
    return typeof x === 'function' ? x() : x;
  }

  make(tex, blend, depth, extra = {}) {
    const self = this, size = SIZE[tex];
    const e = this.scene.add.particles(0, 0, tex, {
      emitting: false,
      blendMode: blend,
      lifespan: { onEmit: () => self.v('life', 300) },
      speed: { onEmit: () => self.v('speed', 0) },
      rotate: {
        onEmit: (p) => {
          p.__dir = self.v('angle', R() * 360);
          p.__spin = self.v('spin', 0);
          p.__drag = self.v('drag', 0);
          p.__fade = self.cur.fade || 'out';
          return self.cur.face === false ? R() * 360 : p.__dir;
        },
        onUpdate: (p, k, t, value) => {
          if (p.__drag) { const f = 1 - p.__drag / 60; p.velocityX *= f; p.velocityY *= f; }
          return p.__spin ? value + p.__spin : value;
        },
      },
      angle: { onEmit: (p) => p.__dir },
      scale: {
        onEmit: (p) => { p.__s0 = self.v('size', 8) / size; p.__s1 = p.__s0 * self.v('grow', 1); return p.__s0; },
        onUpdate: (p, k, t) => p.__s0 + (p.__s1 - p.__s0) * (p.__fade === 'ring' ? Math.sqrt(t) : t),
      },
      alpha: {
        onEmit: (p) => { p.__a0 = self.v('alpha', 1) * (blend === 'ADD' ? self.addK : 1); return p.__a0; },
        onUpdate: (p, k, t) => (p.__fade === 'smoke' ? Math.min(1, t * 6) * (1 - t) ** 1.2 : p.__fade === 'chip' ? Math.min(1, (1 - t) * 3) : (1 - t) ** 1.4) * p.__a0,
      },
      tint: { onEmit: () => self.v('color', 0xffffff) },
      ...extra,
    });
    e.setDepth(depth);
    return e;
  }

  emit(kind, x, y, n, params) {
    this.cur = params;
    this.em[kind].emitParticleAt(x, y, n);
  }

  setTimeScale(k) { for (const e of Object.values(this.em)) e.timeScale = k; }

  light(x, y, color, size, life, power = 1) { this.lights.push({ x, y, color, size, life, age: 0, power }); }

  update(dt) {
    for (const l of this.lights) l.age += dt;
    if (this.lights.some((l) => l.age >= l.life)) this.lights = this.lights.filter((l) => l.age < l.life);
  }

  clear() {
    for (const e of Object.values(this.em)) e.killAll();
    this.lights.length = 0;
  }

  shake(k) {
    if (this.still) return;
    this.quake = Math.min(7, Math.max(this.quake || 0, 0.9 + k * 0.55));
  }

  jolt(dt) {
    const q = this.quake || 0;
    if (q < 0.05 || !dt) return [0, 0];
    this.quake = q * Math.exp(-dt * 13);
    const a = Math.random() * Math.PI * 2;
    return [Math.cos(a) * q, Math.sin(a) * q];
  }

  trail(b, team, dt) {
    const tc = teamColor(team), heavy = b.look === 'heavy', big = b.look !== 'shell';
    this.emit('orb', b.x, b.y - 9, 1, { life: big ? 230 : 160, size: big ? 10 : 7, grow: 0.1, alpha: 0.75, color: heavy ? 0xff7ae0 : tc.trail });
    if (b.look === 'rocket' && R() < 0.6) this.emit('smoke', b.x - b.dx * 10, b.y - b.dy * 10, 1, { life: 520, size: 8, grow: 2.4, alpha: 0.5, color: 0xf0ecf8, speed: [0, 10], fade: 'smoke', face: false });
  }

  event(ev) {
    const { x, y } = ev, tc = teamColor(ev.team), deg = (a) => a * 180 / Math.PI;
    switch (ev.e) {
      case 'fire': {
        const big = ev.look !== 'shell', a = deg(Math.atan2(ev.dy, ev.dx));
        this.emit('glow', x, y - 9, 1, { life: 90, size: big ? 70 : 48, grow: 1.3, color: tc.glow });
        this.emit('glow', x, y - 9, 1, { life: 60, size: big ? 32 : 22, color: 0xffffff });
        this.emit('flash', x, y - 9, 1, { life: 70, size: big ? 34 : 26, angle: a, color: tc.core, grow: 1.2 });
        this.emit('spark', x, y - 9, big ? 7 : 4, { life: [100, 220], speed: [120, 280], size: [10, 16], grow: 0.3, color: tc.trail, angle: [a - 40, a + 40], drag: 6 });
        this.emit('smoke', x, y - 6, big ? 6 : 3, { life: [450, 800], speed: [10, 50], size: [10, 16], grow: 2.3, alpha: 0.5, color: 0xece8f6, angle: [a - 80, a + 80], fade: 'smoke', drag: 4, face: false });
        this.light(x, y, tc.glow, big ? 120 : 80, 0.1, 0.9);
        if (ev.tank && !ev.tank.ai) this.shake(big ? 3 : 1);
        else if (big) this.shake(1.2);
        break;
      }
      case 'bounce': {
        const a = deg(Math.atan2(ev.ny, ev.nx));
        this.emit('ring', x, y - 9, 1, { life: 280, size: 6, grow: 5, color: tc.trail, fade: 'ring' });
        this.emit('glow', x, y - 9, 1, { life: 120, size: 36, color: tc.glow });
        this.emit('spark', x, y - 9, 6, { life: [140, 300], speed: [90, 220], size: [8, 14], grow: 0.3, color: 0xfff1c4, angle: [a - 65, a + 65], drag: 5 });
        this.light(x, y, tc.glow, 60, 0.12, 0.6);
        break;
      }
      case 'pop': case 'blocked': {
        this.emit('spark', x, y - 9, 5, { life: [100, 220], speed: [60, 160], size: [6, 10], grow: 0.3, color: 0xffe2a8 });
        this.emit('smoke', x, y - 6, 4, { life: [400, 700], speed: [8, 30], size: [8, 13], grow: 2, alpha: 0.5, color: 0xe8e4f4, fade: 'smoke', face: false });
        this.emit('glow', x, y - 9, 1, { life: 100, size: 26, color: tc.glow });
        break;
      }
      case 'clash': {
        this.emit('glow', x, y - 9, 1, { life: 160, size: 90, color: 0xffffff });
        this.emit('ring', x, y - 9, 1, { life: 350, size: 8, grow: 7, color: 0xffffff, fade: 'ring' });
        this.emit('spark', x, y - 9, 12, { life: [180, 380], speed: [120, 300], size: [8, 16], grow: 0.3, color: 0xffffff, drag: 4 });
        this.light(x, y, 0xffffff, 110, 0.16, 1);
        this.shake(1.5);
        break;
      }
      case 'crate': {
        this.emit('chip', x, y - 10, 6, { life: [600, 900], speed: [60, 160], angle: [-160, -20], size: [5, 8], color: [0xd29a5c, 0xa8703c, 0xe8b878], pick: 'color', spin: [-12, 12], fade: 'chip' });
        this.emit('smoke', x, y, 3, { life: 500, speed: [8, 30], size: 12, grow: 2, alpha: 0.5, color: 0xf6e6da, fade: 'smoke', face: false });
        break;
      }
      case 'crateBreak': {
        this.emit('chip', x, y - 10, 14, { life: [800, 1300], speed: [80, 220], angle: [-170, -10], size: [6, 11], color: [0xd29a5c, 0xa8703c, 0x8a5a2e, 0xe8b878], pick: 'color', spin: [-14, 14], fade: 'chip' });
        this.emit('smoke', x, y, 8, { life: [700, 1100], speed: [15, 50], size: [16, 24], grow: 2, alpha: 0.6, color: 0xf8eadf, fade: 'smoke', face: false });
        this.shake(2.5);
        break;
      }
      case 'hit': {
        this.emit('glow', x, y - 12, 1, { life: 150, size: 110, color: 0xffffff });
        this.emit('ring', x, y - 12, 1, { life: 350, size: 10, grow: 8, color: 0xffd28a, fade: 'ring' });
        this.emit('spark', x, y - 12, 14, { life: [200, 450], speed: [120, 320], size: [10, 18], grow: 0.3, color: 0xffd28a, drag: 4 });
        this.light(x, y, 0xffb060, 160, 0.2, 1);
        this.shake(4);
        break;
      }
      case 'empty': if (x !== undefined) this.emit('smoke', x, y - 6, 3, { life: 380, speed: [10, 26], size: 6, grow: 1.6, alpha: 0.55, color: 0xdcd6ee, fade: 'smoke', face: false }); break;
      case 'kill': this.explode(x, y, ev.tank, ev.big ? 1.8 : 1); break;
      case 'blast': this.explode(x, y, null, 1.4); break;
      case 'mine': this.emit('smoke', x, y, 4, { life: 500, speed: [5, 20], size: 9, grow: 2, alpha: 0.5, color: 0xdcd6ee, fade: 'smoke', face: false }); break;
    }
  }

  explode(x, y, tank, k) {
    const body = tank ? hexNum(tank.type.body) : 0xff9a3c, yy = y - 10;
    this.emit('glow', x, yy, 1, { life: 220, size: 230 * k, grow: 1.2, color: 0xfff6d6 });
    this.emit('glow', x, yy, 1, { life: 500, size: 170 * k, grow: 1.3, color: 0xff7a1a });
    this.emit('ring', x, y, 1, { life: 450, size: 16 * k, grow: 9, color: 0xfff0c0, fade: 'ring' });
    this.emit('ring', x, y, 1, { life: 700, size: 20 * k, grow: 11, color: 0xffb060, alpha: 0.5, fade: 'ring' });
    this.emit('fire', x, yy, Math.round(9 * k), { life: [300, 600], speed: [20, 100 * k], size: [22 * k, 40 * k], grow: 1.5, alpha: 0.9, color: [0xffc48a, 0xff9fb6, 0xffe39a], pick: 'color', drag: 4 });
    this.emit('orb', x, yy, Math.round(10 * k), { life: [350, 700], speed: [20, 110 * k], size: [28 * k, 52 * k], grow: 1.6, color: [0xffd27a, 0xffb347, 0xff6a2b], pick: 'color', drag: 4 });
    this.emit('smoke', x, yy, Math.round(12 * k), { life: [1100, 2200], speed: [10, 70 * k], size: [30 * k, 52 * k], grow: 2.2, alpha: 0.6, color: [0xa79fca, 0xc4bfe0, 0xe2d4ec], pick: 'color', fade: 'smoke', drag: 2.5, face: false });
    this.emit('spark', x, yy, Math.round(18 * k), { life: [250, 600], speed: [160, 420 * k], size: [12, 22], grow: 0.3, color: [0xffe9a8, 0xff9a3c], pick: 'color', drag: 3 });
    this.emit('chip', x, yy, Math.round(10 * k), { life: [900, 1500], speed: [100, 260 * k], angle: [-175, -5], size: [6, 11], color: [body, body, 0x2a2c36], pick: 'color', spin: [-16, 16], fade: 'chip' });
    this.light(x, y, 0xff9a3c, 300 * k, 0.45, 1.4);
    this.shake(tank && !tank.ai ? 12 : 7 * k);
  }
}
