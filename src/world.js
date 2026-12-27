import { CELL, COLS, ROWS, W, H, TANK_R, WEAPONS, TYPES } from './config.js';
import { updateAI, newBrain } from './ai.js';
import { wrap, turnTo } from './util.js';

export const FLOOR = 0, WALL = 1, CRATE = 2, WATER = 3;
const PI = Math.PI;

const MINE_ARM = 0.8, MINE_TRIGGER = 46, MINE_FUSE = 0.55, MINE_LIFE = 14, BLAST_R = 64;

export class World {
  constructor(level, opt = {}) {
    this.rng = opt.rng || Math.random;
    this.time = 0;
    this.level = level;
    this.grid = new Uint8Array(COLS * ROWS);
    this.crates = new Map();
    this.tanks = [];
    this.bullets = [];
    this.mines = [];
    this.events = [];
    this.player = null;
    this.nextId = 1;
    this.fields = new Map();
    this.gridVersion = 0;
    this.boss = level.boss || null;
    this.demo = !!opt.demo;
    this.friendlyFire = opt.friendlyFire !== false;
    this.spawns = [[], []];
    let no = 0;
    level.map.forEach((row, r) => {
      for (let c = 0; c < COLS; c++) {
        const ch = row[c], i = r * COLS + c;
        if (ch === '#') this.grid[i] = WALL;
        else if (ch === '~') this.grid[i] = WATER;
        else if (ch === 'x') { this.grid[i] = CRATE; this.crates.set(i, 2); }
        else if (ch === 'P') this.player = this.addTank('player', c, r, 0, !!opt.demo);
        else if (ch === 'a' || ch === 'b') this.spawns[ch === 'a' ? 0 : 1].push({ x: (c + 0.5) * CELL, y: (r + 0.5) * CELL });
        else if ((ch >= '1' && ch <= '9') || ch === 'B') {
          const id = no++;
          if (opt.dead && opt.dead.has(id)) continue;
          const t = this.addTank(ch, c, r, 1, true);
          t.no = id;
          if (ch === 'B' && this.boss) { t.hp = t.maxHp = this.boss.hp; t.name = this.boss.name; }
        }
      }
    });
    const seated = [0, 0];
    for (const m of opt.roster || []) {
      const list = this.spawns[m.team], at = list[seated[m.team]++ % list.length];
      const t = this.addTank('player', Math.floor(at.x / CELL), Math.floor(at.y / CELL), m.team, !!m.bot);
      Object.assign(t, { owner: m.id, name: m.name, kills: 0, deaths: 0, backAt: 0 });
      if (m.local) this.player = t;
    }
    for (const t of this.tanks) {
      const o = this.targetOf(t);
      if (o) t.hull = t.turret = Math.atan2(o.y - t.y, o.x - t.x);
      if (t.team === 0 && !opt.roster) t.hull = t.turret = 0;
    }
    this.rebuild();
  }

  get enemies() { return this.tanks.filter((t) => t.alive && t.team === 1); }

  addTank(kind, c, r, team, ai) {
    const type = TYPES[kind];
    const t = {
      id: this.nextId++, kind, type, team, ai, r: type.r, hitR: type.hitR || type.r,
      x: (c + 0.5) * CELL, y: (r + 0.5) * CELL, vx: 0, vy: 0, hull: 0, turret: 0,
      alive: true, hp: type.hp, maxHp: type.hp, live: 0, mines: 0, shots: 0,
      cool: 0.3 + this.rng() * 0.6, recoil: 0, dist: 0, flash: 0, input: { x: 0, y: 0 },
    };
    t.brain = newBrain(t, this.rng);
    this.tanks.push(t);
    return t;
  }

  respawn(t) {
    let best = null, bs = -Infinity;
    for (const p of this.spawns[t.team]) {
      let s = this.rng();
      for (const o of this.tanks) {
        if (!o.alive || o === t) continue;
        const d = Math.hypot(o.x - p.x, o.y - p.y);
        if (d < t.r * 2 + 2) s -= 100;
        else if (o.team !== t.team) s += Math.min(d / CELL, 12) / 12 - (this.sees(o.x, o.y, p.x, p.y) ? 3 : 0);
      }
      if (s > bs) { bs = s; best = p; }
    }
    Object.assign(t, { x: best.x, y: best.y, vx: 0, vy: 0, alive: true, hp: t.maxHp, cool: 0.4, recoil: 0, flash: 0, input: { x: 0, y: 0 } });
    t.brain = newBrain(t, this.rng);
    const o = this.targetOf(t);
    if (o) t.hull = t.turret = Math.atan2(o.y - t.y, o.x - t.x);
    this.events.push({ e: 'spawn', x: t.x, y: t.y, team: t.team, tank: t });
  }

  tile(c, r) { return c < 0 || r < 0 || c >= COLS || r >= ROWS ? WALL : this.grid[r * COLS + c]; }
  open(c, r) { return this.tile(c, r) === FLOOR; }
  cellOf(x, y) { return Math.floor(y / CELL) * COLS + Math.floor(x / CELL); }

  rebuild() {
    const used = new Uint8Array(this.grid.length), g = this.grid;
    this.solids = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      if (g[i] === CRATE) { this.solids.push({ x0: c * CELL, y0: r * CELL, x1: (c + 1) * CELL, y1: (r + 1) * CELL, crate: i }); continue; }
      if (g[i] !== WALL || used[i]) continue;
      let w = 1, h = 1;
      while (c + w < COLS && g[i + w] === WALL && !used[i + w]) w++;
      grow: while (r + h < ROWS) {
        for (let k = 0; k < w; k++) { const j = i + h * COLS + k; if (g[j] !== WALL || used[j]) break grow; }
        h++;
      }
      for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) used[i + a * COLS + b] = 1;
      this.solids.push({ x0: c * CELL, y0: r * CELL, x1: (c + w) * CELL, y1: (r + h) * CELL, crate: -1 });
    }
    this.fields.clear();
    this.gridVersion++;
  }

  cast(x, y, dx, dy, max, R) {
    if (Math.abs(dx) < 1e-9) dx = dx < 0 ? -1e-9 : 1e-9;
    if (Math.abs(dy) < 1e-9) dy = dy < 0 ? -1e-9 : 1e-9;
    let t = max, nx = 0, ny = 0, crate = -1, hit = false;
    const bx = ((dx > 0 ? W - R : R) - x) / dx;
    if (bx < t) { t = Math.max(0, bx); nx = -Math.sign(dx); ny = 0; hit = true; }
    const by = ((dy > 0 ? H - R : R) - y) / dy;
    if (by < t) { t = Math.max(0, by); nx = 0; ny = -Math.sign(dy); hit = true; }
    for (const s of this.solids) {
      const ax = (s.x0 - R - x) / dx, cx = (s.x1 + R - x) / dx;
      const ay = (s.y0 - R - y) / dy, cy = (s.y1 + R - y) / dy;
      const ex = Math.min(ax, cx), ey = Math.min(ay, cy);
      const enter = Math.max(ex, ey), exit = Math.min(Math.max(ax, cx), Math.max(ay, cy));
      if (enter < exit && enter > -1e-6 && enter < t) {
        t = Math.max(0, enter); hit = true; crate = s.crate;
        if (ex > ey) { nx = -Math.sign(dx); ny = 0; } else { nx = 0; ny = -Math.sign(dy); }
      }
    }
    return hit ? { t, nx, ny, crate } : null;
  }

  trace(x, y, ang, bounces, maxLen, R) {
    let dx = Math.cos(ang), dy = Math.sin(ang), left = maxLen, len = 0;
    const segs = [];
    for (let guard = 0; left > 0 && guard < 8; guard++) {
      const hit = this.cast(x, y, dx, dy, left, R), d = hit ? hit.t : left;
      segs.push({ x, y, dx, dy, d, len, crate: hit ? hit.crate : -1, end: !!hit });
      x += dx * d; y += dy * d; len += d; left -= d;
      if (!hit || hit.crate >= 0 || bounces-- <= 0) break;
      if (hit.nx) dx = -dx; else dy = -dy;
      x += hit.nx * 0.02; y += hit.ny * 0.02;
    }
    return segs;
  }

  sees(x0, y0, x1, y1, R = 1) {
    const d = Math.hypot(x1 - x0, y1 - y0) || 1;
    const h = this.cast(x0, y0, (x1 - x0) / d, (y1 - y0) / d, d, R);
    return !h || h.t >= d - 1;
  }

  targetOf(t) {
    let best = null, bd = Infinity;
    for (const o of this.tanks) {
      if (!o.alive || o.team === t.team) continue;
      const d = Math.hypot(o.x - t.x, o.y - t.y);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  step(dt) {
    this.time += dt;
    for (const t of this.tanks) {
      if (!t.alive) continue;
      t.cool -= dt;
      t.recoil = Math.max(0, t.recoil - dt * 5);
      t.flash = Math.max(0, t.flash - dt * 4);
      if (t.ai) updateAI(this, t, dt);
      else this.drive(t, t.input.x, t.input.y, dt);
    }
    this.separate();
    this.moveBullets(dt);
    this.updateMines(dt);
  }

  drive(t, mx, my, dt) {
    const sp = t.type.speed;
    if (!sp) { t.vx = t.vy = 0; return; }
    let m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; m = 1; }
    const tx = m > 0.08 ? mx * sp : 0, ty = m > 0.08 ? my * sp : 0;
    const k = Math.min(1, (m > 0.08 ? 16 : 22) * dt);
    t.vx += (tx - t.vx) * k;
    t.vy += (ty - t.vy) * k;
    const ox = t.x, oy = t.y;
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    this.collide(t);
    const moved = Math.hypot(t.x - ox, t.y - oy);
    t.dist += moved;
    if (moved > 0.02 && m > 0.08) {
      let head = Math.atan2(t.y - oy, t.x - ox);
      if (Math.abs(wrap(head - t.hull)) > PI / 2 + 0.2) head = wrap(head + PI);
      t.hull = turnTo(t.hull, head, 11 * dt);
    }
    if (moved < 0.005 * dt * 120) { t.vx *= 0.5; t.vy *= 0.5; }
  }

  collide(t) {
    const R = t.r;
    for (let pass = 0; pass < 3; pass++) {
      const c0 = Math.floor(t.x / CELL), r0 = Math.floor(t.y / CELL);
      let any = false;
      for (let r = r0 - 1; r <= r0 + 1; r++) for (let c = c0 - 1; c <= c0 + 1; c++) {
        if (this.open(c, r)) continue;
        const x0 = c * CELL, y0 = r * CELL;
        const px = Math.max(x0, Math.min(t.x, x0 + CELL)), py = Math.max(y0, Math.min(t.y, y0 + CELL));
        let dx = t.x - px, dy = t.y - py, d = Math.hypot(dx, dy);
        if (d >= R) continue;
        if (d < 1e-6) {
          const cx = x0 + CELL / 2, cy = y0 + CELL / 2;
          dx = t.x - cx; dy = t.y - cy;
          if (Math.abs(dx) > Math.abs(dy)) { t.x = dx > 0 ? x0 + CELL + R : x0 - R; } else { t.y = dy > 0 ? y0 + CELL + R : y0 - R; }
          any = true;
          continue;
        }
        t.x += (dx / d) * (R - d);
        t.y += (dy / d) * (R - d);
        any = true;
      }
      t.x = Math.max(R, Math.min(W - R, t.x));
      t.y = Math.max(R, Math.min(H - R, t.y));
      if (!any) break;
    }
  }

  separate() {
    const ts = this.tanks;
    for (let i = 0; i < ts.length; i++) {
      const a = ts[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < ts.length; j++) {
        const b = ts[j];
        if (!b.alive) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, over = a.r + b.r - d;
        if (over <= 0) continue;
        const ma = a.type.speed ? 1 : 0, mb = b.type.speed ? 1 : 0, sum = ma + mb;
        if (!sum) continue;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * over * (ma / sum); a.y -= uy * over * (ma / sum);
        b.x += ux * over * (mb / sum); b.y += uy * over * (mb / sum);
        if (ma) this.collide(a);
        if (mb) this.collide(b);
      }
    }
  }

  fire(t, ang, weapon = t.type.weapon, free = false) {
    if (!t.alive) return false;
    if (!free) {
      if (t.cool > 0) return false;
      if (t.live >= t.type.max) { if (!t.ai) { this.events.push({ e: 'empty', team: t.team, x: t.x + Math.cos(ang) * 22, y: t.y + Math.sin(ang) * 22 }); t.cool = 0.12; } return false; }
    }
    const w = WEAPONS[weapon], dx = Math.cos(ang), dy = Math.sin(ang), muzzle = t.type.muzzle || 22;
    const block = this.cast(t.x, t.y, dx, dy, muzzle, w.r);
    if (block) {
      if (!free) t.cool = 0.15;
      this.events.push({ e: 'blocked', x: t.x + dx * block.t, y: t.y + dy * block.t, team: t.team, tank: t });
      return false;
    }
    const b = {
      id: this.nextId++, x: t.x + dx * muzzle, y: t.y + dy * muzzle, dx, dy,
      speed: w.speed, r: w.r, bounces: w.bounces, weapon, look: w.look, crate: w.crate,
      owner: t, team: t.team, age: 0, bounced: false, alive: true,
    };
    this.bullets.push(b);
    t.live++;
    if (!free) {
      t.shots++;
      t.cool = t.type.burst && t.shots % t.type.burst ? t.type.burstGap : t.type.cool;
    }
    t.recoil = 1;
    this.events.push({ e: 'fire', x: b.x, y: b.y, dx, dy, look: w.look, team: t.team, tank: t });
    return true;
  }

  moveBullets(dt) {
    const bs = this.bullets;
    for (const b of bs) {
      if (!b.alive) continue;
      b.age += dt;
      let left = b.speed * dt;
      for (let guard = 0; left > 0 && b.alive && guard < 6; guard++) {
        const hit = this.cast(b.x, b.y, b.dx, b.dy, left, b.r);
        const d = hit ? hit.t : left;
        const x0 = b.x, y0 = b.y;
        b.x += b.dx * d; b.y += b.dy * d; left -= d;
        if (this.hitTanks(b, x0, y0)) break;
        if (!hit) break;
        if (hit.crate >= 0) {
          this.hurtCrate(hit.crate, b.crate);
          this.endBullet(b, 'pop');
        } else if (b.bounces > 0) {
          b.bounces--;
          b.bounced = true;
          if (hit.nx) b.dx = -b.dx; else b.dy = -b.dy;
          b.x += hit.nx * 0.02; b.y += hit.ny * 0.02;
          this.events.push({ e: 'bounce', x: b.x, y: b.y, nx: hit.nx, ny: hit.ny, look: b.look, team: b.team });
        } else this.endBullet(b, 'pop');
      }
    }
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (!b.alive) continue;
        const rr = a.r + b.r + 2;
        if (Math.abs(a.x - b.x) < rr && Math.abs(a.y - b.y) < rr && Math.hypot(a.x - b.x, a.y - b.y) < rr) {
          this.endBullet(a);
          this.endBullet(b);
          this.events.push({ e: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          break;
        }
      }
    }
    for (const b of bs) {
      if (!b.alive) continue;
      for (const m of this.mines) {
        if (m.alive && Math.hypot(m.x - b.x, m.y - b.y) < b.r + 9) { this.endBullet(b); this.detonate(m); break; }
      }
    }
    if (bs.some((b) => !b.alive)) this.bullets = bs.filter((b) => b.alive);
  }

  hitTanks(b, x0, y0) {
    const sx = b.x - x0, sy = b.y - y0, L2 = sx * sx + sy * sy;
    for (const t of this.tanks) {
      if (!t.alive || (t === b.owner && !b.bounced) || (!this.friendlyFire && t.team === b.team)) continue;
      let k = L2 > 0 ? ((t.x - x0) * sx + (t.y - y0) * sy) / L2 : 0;
      k = Math.max(0, Math.min(1, k));
      const px = x0 + sx * k, py = y0 + sy * k;
      if (Math.hypot(t.x - px, t.y - py) < t.hitR + b.r - 1) {
        b.x = px; b.y = py;
        this.endBullet(b);
        this.damage(t, b.owner, 1, b);
        return true;
      }
    }
    return false;
  }

  endBullet(b, e) {
    if (!b.alive) return;
    b.alive = false;
    b.owner.live--;
    if (e) this.events.push({ e, x: b.x, y: b.y, dx: b.dx, dy: b.dy, look: b.look, team: b.team });
  }

  hurtCrate(i, dmg) {
    if (!this.crates.has(i)) return;
    const hp = this.crates.get(i) - dmg;
    const x = ((i % COLS) + 0.5) * CELL, y = (Math.floor(i / COLS) + 0.5) * CELL;
    if (hp > 0) { this.crates.set(i, hp); this.events.push({ e: 'crate', x, y, i }); }
    else {
      this.crates.delete(i);
      this.grid[i] = FLOOR;
      this.rebuild();
      this.events.push({ e: 'crateBreak', x, y, i });
    }
  }

  damage(t, by, n, b) {
    if (!t.alive) return;
    t.hp -= n;
    t.flash = 1;
    if (t.hp > 0) { this.events.push({ e: 'hit', x: t.x, y: t.y, tank: t, by }); return; }
    t.alive = false;
    t.vx = t.vy = 0;
    this.events.push({ e: 'kill', x: t.x, y: t.y, tank: t, by, big: t.kind === 'B', dx: b ? b.dx : 0, dy: b ? b.dy : 0 });
  }

  dropMine(t) {
    if (t.mines >= t.type.mines && t.kind !== 'B') return false;
    const m = { id: this.nextId++, x: t.x, y: t.y, owner: t, team: t.team, age: 0, fuse: -1, alive: true };
    this.mines.push(m);
    t.mines++;
    this.events.push({ e: 'mine', x: m.x, y: m.y, tank: t });
    return true;
  }

  detonate(m) {
    if (!m.alive) return;
    m.alive = false;
    m.owner.mines--;
    this.explode(m.x, m.y, BLAST_R, m.owner);
  }

  explode(x, y, R, owner) {
    this.events.push({ e: 'blast', x, y, r: R });
    for (const t of this.tanks) {
      if (!this.friendlyFire && owner && t.team === owner.team) continue;
      if (t.alive && Math.hypot(t.x - x, t.y - y) < R + t.r * 0.4) this.damage(t, owner, t.kind === 'B' ? 2 : 1, null);
    }
    for (const b of this.bullets) if (b.alive && Math.hypot(b.x - x, b.y - y) < R) this.endBullet(b, 'pop');
    for (const i of [...this.crates.keys()]) {
      const cx = ((i % COLS) + 0.5) * CELL, cy = (Math.floor(i / COLS) + 0.5) * CELL;
      if (Math.hypot(cx - x, cy - y) < R + 14) this.hurtCrate(i, 9);
    }
    for (const m of this.mines) if (m.alive && Math.hypot(m.x - x, m.y - y) < R) { m.fuse = Math.min(m.fuse < 0 ? 0.12 : m.fuse, 0.12); }
  }

  updateMines(dt) {
    for (const m of this.mines) {
      if (!m.alive) continue;
      m.age += dt;
      if (m.fuse >= 0) {
        m.fuse -= dt;
        if (m.fuse <= 0) this.detonate(m);
        continue;
      }
      if (m.age < MINE_ARM) continue;
      if (m.age > MINE_LIFE) { m.fuse = 1; this.events.push({ e: 'fuse', x: m.x, y: m.y }); continue; }
      for (const t of this.tanks) {
        if (t.alive && t.team !== m.team && Math.hypot(t.x - m.x, t.y - m.y) < MINE_TRIGGER) {
          m.fuse = MINE_FUSE;
          this.events.push({ e: 'fuse', x: m.x, y: m.y });
          break;
        }
      }
    }
    if (this.mines.some((m) => !m.alive)) this.mines = this.mines.filter((m) => m.alive);
  }

  bfs(x, y, avoidMines = false) {
    const g = this.grid, dist = new Int16Array(g.length).fill(-1), from = new Int16Array(g.length).fill(-1);
    const block = new Uint8Array(g.length);
    if (avoidMines) for (const m of this.mines) block[this.cellOf(m.x, m.y)] = 1;
    const ok = (i) => g[i] === FLOOR && !block[i];
    const start = this.cellOf(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)));
    const q = [start];
    dist[start] = 0;
    for (let h = 0; h < q.length; h++) {
      const i = q[h], c = i % COLS, r = (i - c) / COLS;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const nc = c + a, nr = r + b;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const j = nr * COLS + nc;
        if (dist[j] >= 0 || !ok(j)) continue;
        if (a && b && (!ok(r * COLS + nc) || !ok(nr * COLS + c))) continue;
        dist[j] = dist[i] + 1; from[j] = i; q.push(j);
      }
    }
    return { dist, from, cells: q };
  }

  fieldTo(t) {
    let f = this.fields.get(t.id);
    if (!f || this.time - f.at > 0.4) {
      f = this.bfs(t.x, t.y);
      f.at = this.time;
      this.fields.set(t.id, f);
    }
    return f;
  }
}
