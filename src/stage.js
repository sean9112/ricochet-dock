import { CELL, COLS, W, H, ZONES, BLAST_R, MUZZLE } from './config.js';
import { SHIELD } from './world.js';
import { TankSprite, LIFT, TURRET_LIFT, HULL_Z, TURRET_Z, layer, INK, TAU } from './sprites.js';
import { t as tr, FONT } from './i18n.js';
import { bandOf, hintImage, EDGE, BH, WALL_Z, CRATE_Z, BZ, MX, MT, MB, lampSpots, bollardSpots, packWalls, crateImage, crateShadow, bakeGround, caustics, seaGradient, boatImage, buoyImage, shipImage, koiImage, sparkleImage, mineImage, bulletImage, fxTextures } from './bake.js';
import { Effects, teamColor, hexNum } from './effects.js';

const P = window.Phaser;
const DECAL_K = 2, LIGHT_K = 0.5;
const LAST = { tread: [7, 4], scorch: [12, 6], dot: [12, 6] };
const TINT = [0x47e0ff, 0xff3b3b, 0x4dff8f], LIGHT = [0x9fe8ff, 0xff8a6a, 0xa8ffc4], LABEL = ['#bfefff', '#ffc2c2', '#c6ffd8'];
const MID_Y = (H + MB - MT) / 2;

const fit = (region) => Math.min(region.w / (W + MX * 2), region.h / (H + MT + MB));

class Pool {
  constructor(scene, key, blend, depth) { Object.assign(this, { scene, key, blend, depth, items: [], n: 0 }); }
  get(key = this.key) {
    let o = this.items[this.n++];
    if (!o) { o = this.scene.add.image(0, 0, key).setBlendMode(this.blend).setDepth(this.depth); this.items.push(o); }
    if (o.texture.key !== key) o.setTexture(key);
    return o.setVisible(true);
  }
  end() { for (let i = this.n; i < this.items.length; i++) this.items[i].setVisible(false); this.n = 0; }
}

export class Stage extends P.Scene {
  constructor(ready) { super('stage'); this.ready = ready; }

  create() {
    for (const [k, c] of Object.entries(fxTextures())) this.textures.addImage(k, c);
    this.textures.addImage('caustics', caustics());
    this.ropes = this.add.graphics().setDepth(1001);
    this.boats = [];
    this.textures.addImage('sparkle', sparkleImage());
    const [dot, d] = layer(8, 8, 1); d.fillStyle = '#fff'; d.fillRect(0, 0, 8, 8);
    this.textures.addImage('dot', dot);
    this.fx = new Effects(this);
    this.still = this.fx.still;
    this.gen = 0;
    this.time0 = 0;
    this.world = null;
    this.px = 0;
    this.made = new Map();
    this.objs = [];
    this.sea = this.add.image(0, 0, 'dot').setDepth(-3000);
    this.waves = this.add.tileSprite(0, 0, 64, 64, 'caustics').setDepth(-2999).setAlpha(0.26).setTileScale(1.3);
    this.waves2 = this.add.tileSprite(0, 0, 64, 64, 'caustics').setDepth(-2998).setAlpha(0.14).setTileScale(2.1);
    this.dropZone = new P.Geom.Rectangle(0, 0, 10, 10);
    this.glintZone = { getRandomPoint: (pt) => this.seaPoint(pt) };
    this.drift = null;
    this.glints = this.add.particles(0, 0, 'sparkle', { emitting: false }).setDepth(-2990);
    this.decals = this.add.renderTexture(0, 0, W * DECAL_K, H * DECAL_K).setOrigin(0).setScale(1 / DECAL_K).setDepth(-900);
    Object.assign(this, { marks: [], age: 0, wt: 0, soon: Infinity, built: -1 });
    this.shadowG = this.add.graphics().setDepth(-800);
    this.mineG = this.add.graphics().setDepth(-690);
    this.trailG = this.add.graphics().setDepth(2600);
    this.aimG = this.add.graphics().setDepth(3000);
    this.glows = new Pool(this, 'glow', P.BlendModes.ADD, 2950);
    this.bubbles = new Pool(this, 'bubble', P.BlendModes.NORMAL, 0);
    this.bulletPool = new Pool(this, 'dot', P.BlendModes.NORMAL, 0);
    this.minePool = new Pool(this, 'dot', P.BlendModes.NORMAL, -700);
    this.flames = new Pool(this, 'flash', P.BlendModes.ADD, 0);
    this.light = null;
    this.you = null;
    this.ready(this);
  }

  seaPoint(pt) {
    const v = this.view;
    for (let i = 0; i < 12; i++) {
      const x = v.x + Math.random() * v.w, y = v.y + Math.random() * v.h;
      if (x < -EDGE - 20 || x > W + EDGE + 20 || y < -EDGE - BH - 20 || y > H + EDGE + 20) { pt.x = x; pt.y = y; return pt; }
    }
    pt.x = -200; pt.y = -200;
    return pt;
  }

  makeKoi(cells, add) {
    this.koi = [];
    if (!this.made.has('koi')) {
      for (let k = 0; k < 3; k++) for (let f = 0; f < 6; f++) this.tex(`koi-${k}-${f}`, koiImage(2, k, (f / 6) * TAU));
      this.made.set('koi', 1);
    }
    const wet = new Set(cells.map(([c, r]) => r * COLS + c)), seen = new Set();
    for (const [c0, r0] of cells) {
      const i0 = r0 * COLS + c0;
      if (seen.has(i0)) continue;
      const comp = [], q = [i0];
      seen.add(i0);
      while (q.length) {
        const i = q.pop(); comp.push(i);
        for (const j of [i - 1, i + 1, i - COLS, i + COLS]) if (wet.has(j) && !seen.has(j) && Math.abs((j % COLS) - (i % COLS)) <= 1) { seen.add(j); q.push(j); }
      }
      const n = comp.length >= 6 ? 3 : comp.length >= 2 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const cell = comp[Math.floor(Math.random() * comp.length)];
        const f = { cell, x: (cell % COLS + 0.5) * CELL, y: (Math.floor(cell / COLS) + 0.5) * CELL, ang: Math.random() * TAU, speed: 12 + Math.random() * 10, phase: Math.random() * 6, kind: k % 3, wet };
        f.img = add(this.add.image(f.x, f.y, `koi-${f.kind}-0`).setScale(0.5).setDepth(-960).setAlpha(0.92));
        this.pickKoi(f);
        this.koi.push(f);
      }
    }
  }

  pickKoi(f) {
    const opts = [f.cell, f.cell - 1, f.cell + 1, f.cell - COLS, f.cell + COLS].filter((j) => f.wet.has(j) && Math.abs((j % COLS) - (f.cell % COLS)) <= 1);
    f.cell = opts[Math.floor(Math.random() * opts.length)];
    f.tx = (f.cell % COLS) * CELL + 10 + Math.random() * (CELL - 20);
    f.ty = Math.floor(f.cell / COLS) * CELL + 10 + Math.random() * (CELL - 20);
  }

  makeSea(z, px, add) {
    this.boats = [];
    const g = `g${this.gen}-`;
    for (let i = 0; i < 3; i++) this.tex(`${g}boat${i}`, boatImage(z, px, i + this.number));
    this.tex(g + 'buoy', buoyImage(z, px));
    this.tex(g + 'ship', shipImage(z, Math.min(px, 2), this.number));
    const [, , , , bS, , bL1, bL2, bR1, bR2] = bollardSpots();
    const boat = (x, y, a, key, scale, depth, more = {}) => this.boats.push({ x, y, a, seed: Math.random() * 6, ...more, img: add(this.add.image(x, y, g + key).setScale(scale).setRotation(a).setDepth(depth)) });
    const moored = [[-EDGE - 26, H / 4 + 34, Math.PI / 2, 0, bL1], [W + EDGE + 26, H * 3 / 4 - 34, -Math.PI / 2, 1, bR2], [W / 2 + 62, H + EDGE + 24, 0, 2, bS], [-EDGE - 28, H * 3 / 4 - 30, -Math.PI / 2, 1, bL2], [W + EDGE + 28, H / 4 + 30, Math.PI / 2, 2, bR1]];
    for (const [x, y, a, k, tie] of moored) boat(x, y, a, `boat${k}`, 1 / px, -2980, { tie: [tie[0], tie[1] + 1] });
    const drift = [[-150, 70, 0.4, 0], [W + 140, H - 70, -2.7, 1], [W * 0.2, H + 110, 3.05, 2], [W * 0.8, -EDGE - BH - 80, 0.12, 0]];
    for (const [x, y, a, k] of drift) boat(x, y, a, `boat${k}`, 1 / px, -2980);
    const sk = 1 / Math.min(px, 2);
    boat(-EDGE - 200, H * 0.52, Math.PI / 2, 'ship', sk, -2982, { ship: true, seed: 1 });
    boat(W + EDGE + 205, H * 0.45, -Math.PI / 2, 'ship', sk, -2982, { ship: true, seed: 4 });
    const buoys = [[-55, 40], [-60, H - 60], [W + 55, 70], [W + 58, H * 0.55], [W * 0.5, -EDGE - BH - 40], [W * 0.4, H + 55], [W * 0.62, H + 60], [-70, H * 0.45]];
    for (const [x, y] of buoys) boat(x, y, 0, 'buoy', 1 / px, -2981, { buoy: true });
  }

  makeDrift(z) {
    if (this.drift) this.drift.destroy();
    const R = Math.random, night = z.drift === 'firefly';
    this.drift = this.add.particles(0, 0, 'orb', {
      emitZone: { type: 'random', source: this.dropZone },
      frequency: night ? 220 : 420,
      quantity: 1,
      blendMode: night ? 'ADD' : 'NORMAL',
      lifespan: night ? { min: 4000, max: 7000 } : { min: 6000, max: 10000 },
      speedX: night ? { min: -12, max: 12 } : { min: 4, max: 16 },
      speedY: night ? { min: -10, max: 8 } : { min: -9, max: 2 },
      scale: night ? { min: 0.07, max: 0.13 } : { min: 0.05, max: 0.12 },
      tint: night ? hexNum(z.bloom[0]) : [0xffffff, hexNum(z.bloom[2]), hexNum(z.lamp[1])],
      rotate: { onEmit: (p) => { p.__seed = R() * 6; return 0; }, onUpdate: (p, k, t, v) => v },
      alpha: { onEmit: () => 0, onUpdate: (p, k, t) => Math.sin(t * Math.PI) * (night ? 0.55 + 0.45 * Math.sin(t * 30 + p.__seed) : 0.75) },
    }).setDepth(2960);
    this.drift.fastForward(night ? 5000 : 8000);
    this.glints.setConfig({ emitZone: { type: 'random', source: this.glintZone }, frequency: night ? 260 : 180, lifespan: 900, blendMode: 'ADD', scale: { onEmit: () => 0, onUpdate: (p, k, t) => Math.sin(t * Math.PI) * 0.45 }, alpha: night ? 0.6 : 0.95, rotate: 0, tint: night ? 0xfff3c0 : 0xffffff });
    this.glints.start();
  }

  animateScenery(dt, now) {
    const rg = this.ropes;
    rg.clear();
    for (const b of this.boats) {
      const bob = Math.sin(now * 1.4 + b.seed), k = b.ship ? 0.3 : b.buoy ? 1.6 : 1.1;
      const x = b.x + (b.tie ? Math.cos(b.a + Math.PI / 2) * bob * 1.4 : 0), y = b.y + bob * k, a = b.a + (b.buoy ? bob * 0.12 : bob * (b.ship ? 0.004 : 0.03));
      b.img.setPosition(x, y).setRotation(a);
      if (b.tie) {
        const [tx, ty] = b.tie, ends = [-1, 1].map((s) => [x + Math.cos(a) * 24 * s, y + Math.sin(a) * 24 * s]);
        ends.sort((p, q) => Math.hypot(p[0] - tx, p[1] - ty) - Math.hypot(q[0] - tx, q[1] - ty));
        const [ex, ey] = ends[0], mx = (ex + tx) / 2, my = (ey + ty) / 2 + 6 + bob;
        for (const [w, col, a] of [[2.6, INK, 0.5], [1.4, this.zone.rope, 1]]) {
          rg.lineStyle(w, hexNum(col), a); rg.beginPath(); rg.moveTo(tx, ty);
          for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; rg.lineTo(u * u * tx + 2 * u * t * mx + t * t * ex, u * u * ty + 2 * u * t * my + t * t * ey); }
          rg.strokePath();
        }
      }
    }
    if (!dt) return;
    for (const f of this.koi) {
      const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy);
      if (d < 6) this.pickKoi(f);
      const want = Math.atan2(dy, dx);
      let da = ((want - f.ang + Math.PI * 3) % TAU) - Math.PI;
      f.ang += Math.max(-2.4 * dt, Math.min(2.4 * dt, da));
      const sp = f.speed * (0.6 + 0.4 * Math.max(0, Math.cos(da)));
      f.x += Math.cos(f.ang) * sp * dt; f.y += Math.sin(f.ang) * sp * dt;
      f.phase += dt * (3 + sp * 0.15);
      f.img.setPosition(f.x, f.y).setRotation(f.ang).setTexture(`koi-${f.kind}-${Math.floor(f.phase) % 6}`);
    }
  }

  update(time, delta) { if (this.onFrame) this.onFrame(Math.min(0.05, delta / 1000)); }

  tex(key, canvas) {
    if (this.textures.exists(key)) {
      const old = this.textures.get(key).getSourceImage();
      this.textures.remove(key);
      if (old && old !== canvas && 'width' in old) { old.width = 0; old.height = 0; }
    }
    this.textures.addImage(key, canvas);
    return key;
  }

  sprite(kind) {
    const tag = `t-${kind}-${this.px.toFixed(2)}`;
    if (!this.made.has(tag)) {
      const s = new TankSprite(kind, this.px * 1.15);
      const parts = { hull0: s.hull[0], hull1: s.hull[1], turret: s.turret, hullMask: s.hullMask, turretMask: s.turretMask };
      for (const [k, c] of Object.entries(parts)) this.tex(`${tag}-${k}`, c);
      this.made.set(tag, s.size);
    }
    return { tag, size: this.made.get(tag) };
  }

  clearWorld() {
    for (const o of this.objs) o.destroy();
    this.objs = [];
    this.crateImgs = new Map();
    this.tankViews = new Map();
    if (this.light) { this.light.destroy(); this.light = null; }
    if (this.you) { this.you.destroy(); this.you = null; }
    this.hintImg = null; this.hintKey = '';
    for (const pool of [this.bulletPool, this.minePool]) for (const o of pool.items) o.setTexture('dot').setVisible(false);
    const old = this.gen;
    for (const k of this.textures.getTextureKeys()) if (k.startsWith(`g${old}-`)) this.textures.remove(k);
  }

  setWorld(world, { zone = 0, number = 1, region, keepDecals = false, cw, ch, dpr, hints = null, labels = false }) {
    const s = fit(region), px = Math.min(3, s * dpr);
    const fresh = world !== this.world || zone !== this.zoneIndex || number !== this.number;
    const rebake = fresh || this.stale || Math.abs(px - this.px) / (this.px || 1) > 0.15;
    this.stale = false;
    Object.assign(this, { s, dpr, cw, ch, region, labels });
    if (rebake) {
      this.clearWorld();
      this.gen++;
      this.world = world;
      this.zone = ZONES[zone];
      this.zoneIndex = zone;
      this.number = number;
      this.px = px;
      this.build(world);
      const keep = this.px.toFixed(2);
      for (const tag of [...this.made.keys()]) {
        if (!tag.startsWith('t-') || tag.endsWith(keep)) continue;
        for (const k of this.textures.getTextureKeys()) if (k.startsWith(tag + '-')) this.textures.remove(k);
        this.made.delete(tag);
      }
      if (!(keepDecals && !fresh)) { this.decals.clear(); this.decals.render(); this.fx.clear(); this.marks = []; }
    }
    this.place();
    this.showHints(hints);
  }

  showHints(kind) {
    const band = this.world && this.world.tutorial && kind ? bandOf(this.world) : null;
    const key = band ? `g${this.gen}-hint-${kind}` : '';
    if (key === this.hintKey) return;
    if (this.hintImg) { this.objs = this.objs.filter((o) => o !== this.hintImg); this.hintImg.destroy(); this.hintImg = null; }
    if (this.hintKey && this.textures.exists(this.hintKey)) this.textures.remove(this.hintKey);
    this.hintKey = key;
    if (!band) return;
    this.tex(key, hintImage(kind, band, Math.min(this.px, 2.5)));
    this.hintImg = this.add.image(band.x + band.w / 2, band.y + band.h / 2, key).setDisplaySize(band.w, band.h).setDepth(-890);
    this.objs.push(this.hintImg);
  }

  build(world) {
    const g = `g${this.gen}-`, px = this.px, z = this.zone;
    const fine = Math.min(px, 2.5);
    const pieces = packWalls(world, this.number, fine, z);
    const base = bakeGround(world, z, this.number, pieces, Math.min(px, 2));
    const add = (o) => { this.objs.push(o); return o; };
    this.tex(g + 'sea', seaGradient(z));
    z.sea.forEach((c, i) => document.documentElement.style.setProperty(`--sea${i}`, c));
    this.sea.setTexture(g + 'sea');
    add(this.add.image(-MX, -MT, this.tex(g + 'ground', base.ground)).setOrigin(0).setDisplaySize(W + MX * 2, H + MT + MB).setDepth(-1000));
    const ck = [1, 0.8, 0.45][this.zoneIndex];
    this.fx.addK = [0.45, 0.65, 1][this.zoneIndex];
    this.waves.setAlpha(0.26 * ck); this.waves2.setAlpha(0.14 * ck);
    this.waterTiles = base.water.map(([c, r]) => add(this.add.tileSprite(c * CELL, r * CELL, CELL, CELL, 'caustics').setOrigin(0).setAlpha(0.42 * ck).setTileScale(0.7).setDepth(-950)));
    this.makeKoi(base.water, add);
    this.makeSea(z, px, add);
    this.makeDrift(z);
    add(this.add.image(-EDGE - 2, H - BH + 2, this.tex(g + 'front', base.front)).setOrigin(0).setDisplaySize(W + EDGE * 2 + 4, EDGE + BH + 6).setDepth(1000));
    pieces.forEach((k, i) => add(this.add.image(k.x, k.y - WALL_Z, this.tex(`${g}wall${i}`, k.img)).setOrigin(0).setDisplaySize(k.w, k.h + WALL_Z).setDepth(k.y + k.h)));
    this.tex(g + 'crate', crateImage(fine, z));
    this.tex(g + 'crateShadow', crateShadow(z, px));
    for (const i of world.crates) {
      const x = (i % COLS) * CELL, y = Math.floor(i / COLS) * CELL;
      const sh = add(this.add.image(x, y, g + 'crateShadow').setOrigin(0).setDisplaySize(CELL + 30, CELL + 30).setDepth(-850));
      const im = add(this.add.image(x, y - CRATE_Z, g + 'crate').setOrigin(0).setDisplaySize(CELL, CELL + CRATE_Z).setDepth(y + CELL));
      this.crateImgs.set(i, [im, sh]);
    }
    this.tex(g + 'mine', mineImage(px));
    for (const look of ['shell', 'rocket']) for (const team of [0, 1, 2]) this.tex(`${g}b-${look}-${team}`, bulletImage(look, team, px));
    this.tex(g + 'you', this.youImage(px));
    for (const t of world.tanks) this.tankView(t);
    this.lamps = lampSpots().map(([x, y]) => (y < H ? [x, y - BH + 4 - 13.5] : [x, H - 8.5]));
    if (z.ambient) this.light = this.add.renderTexture(0, 0, 8, 8).setOrigin(0).setBlendMode(P.BlendModes.MULTIPLY).setDepth(2800);
  }

  youImage(px) {
    const [c, g] = layer(34, 40, px);
    g.lineJoin = 'round';
    g.beginPath(); g.moveTo(6, 21); g.lineTo(28, 21); g.lineTo(17, 36); g.closePath();
    g.strokeStyle = INK; g.lineWidth = 6; g.stroke();
    g.fillStyle = '#ffd23f'; g.fill();
    return c;
  }

  tankView(t) {
    const { tag, size } = this.sprite(t.skin || t.kind);
    const img = (k) => this.add.image(0, 0, `${tag}-${k}`).setDisplaySize(size, size);
    const masks = HULL_Z.map((z) => img('hullMask').setY(-z));
    const hull = img('hull0').setY(-LIFT);
    const tMasks = TURRET_Z.map((z) => img('turretMask').setY(-z));
    const turret = img('turret').setY(-TURRET_LIFT);
    const top = this.add.container(0, -LIFT, [...tMasks, turret]);
    const box = this.add.container(t.x, t.y, [...masks, hull, top]);
    const shadow = this.add.image(0, 0, 'tankShadow').setDisplaySize(36, 30).setTint(hexNum(this.zone.shadowC)).setDepth(-800);
    this.objs.push(box, shadow);
    let label = null;
    if (this.labels && t.name && t !== this.world.player) {
      label = this.add.text(0, 0, t.name, { fontFamily: FONT, fontStyle: '900', fontSize: '11px', color: LABEL[t.team] || '#ffffff', stroke: INK, strokeThickness: 3.5 }).setOrigin(0.5, 1).setResolution(Math.min(4, this.px * 1.2)).setDepth(3050);
      this.objs.push(label);
    }
    this.tankViews.set(t, { box, masks, hull, top, tMasks, turret, shadow, tag, label });
  }

  place() {
    const cam = this.cameras.main, { s, dpr, cw, ch, region } = this;
    cam.setZoom(s * dpr);
    const ox = region.x + region.w / 2 - cw / 2, oy = region.y + region.h / 2 - ch / 2;
    const cx = W / 2 - ox / s, cy = MID_Y - oy / s;
    cam.centerOn(cx, cy);
    this.camAt = [cx, cy];
    const vw = cw / s + 160, vh = ch / s + 160;
    this.view = { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
    this.sea.setPosition(cx, cy).setDisplaySize(vw, vh);
    this.waves.setPosition(cx, cy).setSize(vw, vh);
    this.waves2.setPosition(cx, cy).setSize(vw, vh);
    this.dropZone.setTo(this.view.x, this.view.y, vw, vh);
    if (this.light) {
      const lw = Math.ceil(vw * LIGHT_K), lh = Math.ceil(vh * LIGHT_K);
      this.light.resize(lw, lh);
      this.light.setPosition(this.view.x, this.view.y).setScale(1 / LIGHT_K);
    }
  }

  toWorld(sx, sy) {
    const r = this.game.canvas.getBoundingClientRect();
    const p = this.cameras.main.getWorldPoint((sx - r.left) * this.dpr, (sy - r.top) * this.dpr);
    return { x: p.x, y: p.y + BZ };
  }

  handle(ev) {
    this.fx.event(ev);
    const k = DECAL_K;
    if (ev.e === 'kill' || ev.e === 'blast') {
      const m = ev.e === 'blast' ? 1.2 : 1;
      for (let i = 0; i < 6; i++) {
        const x = ev.x + (Math.random() - 0.5) * 26 * m, y = ev.y + (Math.random() - 0.5) * 20 * m, r = (14 + Math.random() * 16) * m;
        this.mark('scorch', x * k, y * k, { scale: (r * 2 * k) / 64, alpha: 0.75, tint: 0x3b3570 });
      }
    }
    if (ev.e === 'crateBreak') {
      for (let i = 0; i < 8; i++) this.mark('dot', (ev.x + (Math.random() - 0.5) * 36) * k, (ev.y + (Math.random() - 0.5) * 36) * k, { scaleX: k, scaleY: k * 0.25, rotation: Math.random() * TAU, tint: hexNum(this.zone.wood[2]), alpha: 0.45 + Math.random() * 0.3 });
    }
  }

  mark(key, x, y, o) {
    const [hold, fade] = LAST[key], at = this.age;
    this.marks.push({ key, x, y, o, a: o.alpha, hold: at + hold, gone: at + hold + fade, fade });
    this.decals.stamp(key, undefined, x, y, o);
    this.soon = Math.min(this.soon, at + hold);
    this.dirty = true;
  }

  ageMarks(w) {
    const step = w.time - this.wt;
    if (step > 0 && step < 1) this.age += step;
    this.wt = w.time;
    const now = this.age;
    if (now < this.soon || now - this.built < 0.1) return;
    this.built = now;
    this.decals.clear();
    let soon = Infinity;
    this.marks = this.marks.filter((m) => {
      if (now >= m.gone) return false;
      m.o.alpha = now < m.hold ? m.a : m.a * (m.gone - now) / m.fade;
      this.decals.stamp(m.key, undefined, m.x, m.y, m.o);
      soon = Math.min(soon, now < m.hold ? m.hold : now);
      return true;
    });
    this.soon = soon;
    this.dirty = true;
  }

  visibility(t, dt) {
    if (!t.type.stealth) return 1;
    const w = this.world;
    if (dt) t.seen = Math.max(0, (t.seen || 0) - dt * 1.4);
    const intro = w.time < 1 ? 1 : Math.max(0, 1 - (w.time - 1) / 1.2);
    const p = w.player, near = p && p.alive ? Math.max(0, 1 - Math.hypot(p.x - t.x, p.y - t.y) / 85) * 0.22 : 0;
    return Math.min(1, Math.max(intro, t.seen || 0, near, w.demo ? 0.35 : 0));
  }

  treads(t) {
    if (!t.type.speed) return;
    if (t.mark === undefined) t.mark = t.dist;
    if (t.dist - t.mark < 5) return;
    t.mark = t.dist;
    this.mark('tread', t.x * DECAL_K, t.y * DECAL_K, { scale: DECAL_K / 2, rotation: t.hull, alpha: t.type.stealth ? 0.17 : 0.1, tint: hexNum(this.zone.shadowC) });
  }

  draw(dt, aim, rate = 1) {
    const w = this.world;
    if (!w) return;
    if (dt) this.time0 += dt;
    const now = this.still ? 0 : this.time0, z = this.zone, g = `g${this.gen}-`;
    this.fx.update(dt);
    this.fx.setTimeScale(rate);
    if (this.camAt) { const [jx, jy] = this.fx.jolt(dt); this.cameras.main.centerOn(this.camAt[0] + jx, this.camAt[1] + jy); }
    this.waves.setTilePosition((now * 7) % 250, (now * 4) % 250);
    this.waves2.setTilePosition(-(now * 5) % 400, (now * 2.5) % 400);
    this.animateScenery(dt, now);
    for (const t of this.waterTiles) t.setTilePosition(t.x - (now * 9) % 256, t.y - (now * 4) % 256);

    for (const [i, v] of this.crateImgs) {
      if (w.crates.has(i)) continue;
      for (const o of v) { o.destroy(); this.objs = this.objs.filter((x) => x !== o); }
      this.crateImgs.delete(i);
    }

    const [sx, sy] = z.shadow;
    for (const [t, v] of this.tankViews) {
      if (!t.alive) { v.box.setVisible(false); v.shadow.setVisible(false); if (v.label) v.label.setVisible(false); continue; }
      if (dt) this.treads(t);
      const kx = Math.cos(t.turret) * t.recoil * 3, ky = Math.sin(t.turret) * t.recoil * 3;
      const vis = this.visibility(t, dt);
      v.box.setPosition(t.x, t.y).setDepth(t.y + 2).setVisible(vis > 0.01).setAlpha(vis);
      for (const m of v.masks) m.setRotation(t.hull);
      v.hull.setRotation(t.hull).setTexture(`${v.tag}-hull${Math.floor(t.dist / 3) % 2}`);
      v.top.setPosition(-kx, -LIFT - ky);
      for (const m of v.tMasks) m.setRotation(t.turret);
      v.turret.setRotation(t.turret);
      v.shadow.setPosition(t.x + sx * 0.45, t.y + sy * 0.45).setRotation(t.hull).setAlpha(z.shadowA * 0.9 * vis).setVisible(vis > 0.01);
      if (v.label) { if (v.away !== !!t.away) { v.away = !!t.away; v.label.setText(t.away ? tr('botTag', { name: t.name }) : t.name); } v.label.setPosition(t.x, t.y - 24); v.label.setVisible(vis > 0.01); }
    }
    for (const t of w.tanks) if (!this.tankViews.has(t)) this.tankView(t);

    const sg = this.shadowG.clear(), tg = this.trailG.clear();
    sg.fillStyle(hexNum(z.shadowC), 0.28);
    for (const b of w.bullets) {
      if (b.ghost) continue;
      const y = b.y - BZ, tc = teamColor(b.team), tail = b.look === 'shell' ? 9 : 16, big = b.look !== 'shell';
      sg.fillEllipse(b.x + 4, b.y + 4, (b.r + 1) * 2, b.r * 1.4);
      if (dt) {
        (b.trail || (b.trail = [])).push([b.x, y]);
        if (b.trail.length > tail) b.trail.shift();
        if (rate > 0) this.fx.trail(b);
      }
      const tr = b.trail || [];
      for (let i = 1; i < tr.length; i++) {
        const k = i / tr.length, [x0, y0] = tr[i - 1], [x1, y1] = tr[i];
        if (Math.hypot(x1 - x0, y1 - y0) > 40) continue;
        tg.lineStyle((big ? 7 : 5) * k, tc.trail, k * 0.7);
        tg.lineBetween(x0, y0, x1, y1);
      }
      const ang = Math.atan2(b.dy, b.dx);
      this.bulletPool.get(`${g}b-${b.look}-${TINT[b.team] === undefined ? 1 : b.team}`).setPosition(b.x, y).setRotation(ang).setScale(1 / this.px).setDepth(b.y + 6);
      if (b.look === 'rocket') {
        this.flames.get().setOrigin(0.125, 0.5).setPosition(b.x - b.dx * 6, y - b.dy * 6).setRotation(ang + Math.PI).setScale(0.2 + Math.random() * 0.12, 0.24).setTint(0xffc94a).setDepth(b.y + 5.9);
      }
      const gs = big ? 56 : 34;
      this.glows.get().setPosition(b.x, y).setScale(gs / 128).setTint(tc.glow).setAlpha(0.9);
    }

    const mg = this.mineG.clear(), p = w.player;
    for (const m of w.mines) {
      const blink = m.fuse >= 0 ? Math.sin(now * 40) > 0 : Math.sin(now * 5 + m.id) > 0.6;
      const near = p && p.alive && Math.hypot(p.x - m.x, p.y - m.y) < BLAST_R + 50;
      if (m.fuse >= 0 || near) {
        const r = BLAST_R, n = Math.round((TAU * r) / 12), off = (now * 30) / r;
        mg.lineStyle(2, m.fuse >= 0 ? 0xff3c28 : 0xff503c, m.fuse >= 0 ? 0.85 : 0.45);
        for (let i = 0; i < n; i++) { const a = off + (i / n) * TAU; mg.beginPath(); mg.arc(m.x, m.y, r, a, a + (TAU / n) * 0.5); mg.strokePath(); }
      }
      this.minePool.get(g + 'mine').setPosition(m.x, m.y).setScale(1 / this.px);
      const armed = m.age >= 0.8;
      mg.fillStyle(!armed ? 0x777777 : blink ? 0xff3b30 : 0x7a1d18, 1);
      mg.fillCircle(m.x, m.y, 2.8);
      if (blink && armed) this.glows.get().setPosition(m.x, m.y).setScale(28 / 128).setTint(0xff3b30).setAlpha(0.8);
    }

    if (z.glow) {
      for (const t of w.tanks) {
        if (!t.alive) continue;
        const s = 22 * z.glow;
        this.glows.get().setPosition(t.x, t.y - 12).setScale(s / 128).setTint(TINT[t.team] ?? TINT[1]).setAlpha(0.55 + 0.3 * Math.sin(now * 4 + t.id));
      }
      for (const [x, y] of this.lamps) this.glows.get().setPosition(x, y).setScale((46 * z.glow) / 128).setTint(hexNum(z.lamp[2])).setAlpha(0.9);
    }
    if (this.light) this.lightMap(w, z);

    for (const t of w.tanks) {
      if (!t.alive || !(t.shield > 0)) continue;
      const left = t.bornAt !== undefined ? SHIELD - (w.time - t.bornAt) : t.shield;
      if (left < 0.9 && Math.sin(now * 38) < 0) continue;
      const c = TINT[t.team] ?? TINT[1], s = (t.r + 17) * 2 / 128 * (1 + Math.sin(now * 7 + t.id) * 0.04);
      this.bubbles.get('bubble').setPosition(t.x, t.y - 6).setScale(s).setTint(c).setAlpha(0.8).setRotation(0).setDepth(t.y + 3);
      this.bubbles.get('arcs').setPosition(t.x, t.y - 6).setScale(s).setTint(0xffffff).setAlpha(0.75).setRotation(now * 2.4 + t.id).setDepth(t.y + 3.1);
      this.glows.get().setPosition(t.x, t.y - 6).setScale(((t.r + 24) * 2) / 128).setTint(c).setAlpha(0.35);
    }
    this.drawAim(aim, now);
    const showYou = p && p.alive && !w.demo && (w.time < 2.2 || (p.bornAt !== undefined && w.time - p.bornAt < 2.2));
    if (showYou) {
      if (!this.you) this.you = this.add.image(0, 0, g + 'you').setOrigin(0.5, 37 / 40).setDepth(3100).setScale(1 / this.px);
      const lift = 34 - Math.sin(now * 6) * 3;
      this.you.setPosition(p.x, p.y - lift).setVisible(true);
    } else if (this.you) this.you.setVisible(false);

    this.ageMarks(w);
    if (this.dirty) { this.decals.render(); this.dirty = false; }
    this.glows.end(); this.bubbles.end(); this.bulletPool.end(); this.minePool.end(); this.flames.end();
  }

  lightMap(w, z) {
    const L = this.light, v = this.view, k = LIGHT_K, p = z.glow;
    L.clear();
    L.fill(hexNum(z.ambient), 1);
    const put = (x, y, color, size, a) => {
      if (a <= 0.01) return;
      L.stamp('glow', undefined, (x - v.x) * k, (y - v.y) * k, { scale: (size * k) / 128, tint: color, alpha: Math.min(1, a), blendMode: P.BlendModes.ADD });
    };
    for (const [x, y] of this.lamps) put(x, y, hexNum(z.lamp[1]), 300 * p, 0.9 * p);
    for (const t of w.tanks) if (t.alive) put(t.x, t.y, LIGHT[t.team] ?? LIGHT[1], t.team === 1 ? 90 : 210, (t.team === 1 ? 0.35 : 0.75) * p * (t.type.stealth ? t.seen || 0 : 1));
    for (const b of w.bullets) if (!b.ghost) put(b.x, b.y - BZ, teamColor(b.team).glow, b.look === 'shell' ? 90 : 140, 0.9 * p);
    for (const m of w.mines) put(m.x, m.y, 0xff3030, m.fuse >= 0 ? 120 : 40, (m.fuse >= 0 ? 0.9 : 0.4) * p);
    for (const l of this.fx.lights) put(l.x, l.y, l.color, l.size, (1 - l.age / l.life) * l.power * Math.max(0.5, p));
    L.render();
  }

  drawAim(aim, now) {
    const g = this.aimG.clear(), w = this.world, p = w.player;
    if (!aim) return;
    const { x, y, guide, left, max, cursor } = aim;
    const wp = p.type.gun, ang = Math.atan2(y - p.y, x - p.x);
    const block = p && p.alive && w.cast(p.x, p.y, Math.cos(ang), Math.sin(ang), MUZZLE, wp.r);
    if (block) {
      const bx = p.x + Math.cos(ang) * block.t, by = p.y + Math.sin(ang) * block.t - BZ;
      g.lineStyle(5, 0x16161f, 0.7); g.lineBetween(bx - 5, by - 5, bx + 5, by + 5); g.lineBetween(bx + 5, by - 5, bx - 5, by + 5);
      g.lineStyle(2.5, 0xff5a4a, 1); g.lineBetween(bx - 5, by - 5, bx + 5, by + 5); g.lineBetween(bx + 5, by - 5, bx - 5, by + 5);
    } else if (guide && p && p.alive) {
      const segs = w.trace(p.x, p.y, ang, wp.bounces, 1400, wp.r);
      segs.forEach((s, k) => {
        const limit = k === 0 ? s.d : Math.min(s.d, 200);
        for (let d = k === 0 ? 26 : 8; d < limit; d += 11) {
          const fade = k === 0 ? 1 : 1 - d / 210, X = s.x + s.dx * d, Y = s.y + s.dy * d - BZ;
          g.fillStyle(0xffffff, 0.9 * fade); g.fillCircle(X, Y, 3.4);
          g.fillStyle(k ? 0x3d8bfd : 0x2a3062, 0.95 * fade); g.fillCircle(X, Y, 2.2);
        }
        if (k < segs.length - 1 && s.end) {
          const bx = s.x + s.dx * s.d, by = s.y + s.dy * s.d - BZ, br = 5 + Math.sin(now * 8) * 0.8;
          g.lineStyle(4, 0xffffff, 0.9); g.strokeCircle(bx, by, br);
          g.lineStyle(2, 0x2a3062, 0.95); g.strokeCircle(bx, by, br);
        }
      });
    }
    if (!cursor) return;
    const cy = y - BZ, seg = TAU / max;
    const arc = (i, r) => { const a0 = -Math.PI / 2 + i * seg; g.beginPath(); g.arc(x, cy, r, a0 + 0.22, a0 + seg - 0.22); g.strokePath(); };
    g.lineStyle(6, 0x14141e, 0.6); for (let i = 0; i < max; i++) arc(i, 13);
    for (let i = 0; i < max; i++) { g.lineStyle(3, i < left ? 0x7fe7ff : 0xffffff, i < left ? 1 : 0.25); arc(i, 13); }
    g.fillStyle(0x16161f, 1); g.fillCircle(x, cy, 3.4);
    g.fillStyle(0xffffff, 1); g.fillCircle(x, cy, 2);
  }
}
