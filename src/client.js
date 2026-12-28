import { World, FLOOR } from './world.js';
import { arena } from './arenas.js';
import { LEVELS } from './levels.js';
import { customTank, STEP, BLAST_R, MINE_HIT } from './config.js';
import { PROTO } from './server.js';
import { turnTo } from './util.js';
import { botName } from './i18n.js';

const SKIN = ['player', 'foe', 'ally'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Client {
  constructor({ id, name, reach = 0, now, send }) {
    this.id = id;
    this.name = name;
    this.reach = reach;
    this.paused = null;
    this.now = now;
    this.send = send;
    this.room = null;
    this.ping = {};
    this.away = [];
    this.world = null;
    this.wid = 0;
    this.match = null;
    this.notes = [];
    this.samples = [];
    this.rtt = 0.12;
    this.offset = null;
    this.seq = 0;
    this.pid = 0;
    this.acc = 0;
    this.lastPing = -Infinity;
    this.lastSent = -Infinity;
    this.lastSnap = 0;
    this.sent = null;
    this.tmp = { x: 0, y: 0, r: 14 };
    this.clashed = new Set();
    this.blasted = new Set();
    this.move = { x: 0, y: 0 };
  }

  hello() { this.send({ t: 'hello', id: this.id, name: this.name, reach: this.reach, proto: PROTO }); }
  act(a) { this.send({ t: 'act', a }); }
  leave() { this.send({ t: 'leave' }); }

  hostNow() { return this.now() + (this.offset ?? 0); }
  display() { return this.hostNow() + this.rtt / 2; }
  clock() { const m = this.match; return m ? m.c + (this.display() - m.h) : 0; }
  get running() { const m = this.match; return !!(m && !m.over && !this.paused && this.clock() >= 0); }
  get live() { const p = this.world && this.world.player; return !!(p && p.alive && this.running && !this.match.held); }

  receive(msg) {
    if (!msg || typeof msg !== 'object') return;
    this.heard = this.now();
    switch (msg.t) {
      case 'welcome': this.notes.push({ e: 'welcome', code: msg.code, net: msg.net }); this.lastPing = -Infinity; break;
      case 'room': this.room = msg.s; this.ping = msg.ping || {}; this.away = msg.away || []; this.paused = msg.pause || null; this.notes.push({ e: 'room' }); break;
      case 'bye': this.notes.push({ e: 'bye', why: msg.why }); break;
      case 'pong': this.pong(msg); break;
      case 'world': this.build(msg); break;
      case 'ev': if (msg.wid === this.wid) { for (const c of msg.l) this.event(c); this.acked(msg.k); } break;
      case 's': this.snap(msg); break;
    }
  }

  pong(m) {
    const now = this.now(), rtt = now - m.c;
    if (!(rtt >= 0 && rtt < 5)) return;
    this.samples.push({ rtt, off: m.h - (m.c + now) / 2 });
    if (this.samples.length > 12) this.samples.shift();
    let best = this.samples[0];
    for (const s of this.samples) if (s.rtt < best.rtt) best = s;
    this.offset = best.off;
    const sorted = this.samples.map((s) => s.rtt).sort((a, b) => a - b);
    this.rtt = sorted[Math.floor(sorted.length / 2)];
  }

  build(m) {
    if (this.offset === null) this.offset = m.at - this.now();
    const roster = m.roster.map((r) => ({ ...r, name: botName(r), local: r.id === this.id }));
    const coop = m.kind === 'coop', level = coop ? LEVELS[m.level] : arena(m.arena);
    const w = new World(level, { roster, coop, mirror: true, friendlyFire: !!m.rules.ff, tank: m.tank ? customTank(m.tank) : undefined, rng: () => 0.5 });
    const me = w.player;
    for (const t of w.tanks) t.side = t.team;
    for (const t of w.tanks) Object.assign(t, { team: me ? (t === me ? 0 : t.side === me.side ? 2 : 1) : t.side, ox: 0, oy: 0, n: null, bornAt: 0 });
    for (const t of w.tanks) if (t.owner) t.skin = SKIN[t.team];
    this.byId = new Map(w.tanks.map((t) => [t.id, t]));
    for (const [id, x, y, hull, turret, alive, epoch, shield] of m.tanks) {
      const t = this.byId.get(id);
      if (t) Object.assign(t, { x, y, hull, turret, alive: !!alive, epoch, shield });
    }
    const keep = new Set(m.crates);
    for (const i of [...w.crates]) if (!keep.has(i)) { w.crates.delete(i); w.grid[i] = FLOOR; }
    w.rebuild();
    w.time = m.time;
    this.world = w;
    this.wid = m.wid;
    this.match = { kind: m.kind, level: m.level, mode: m.mode, rules: m.rules, tank: m.tank, c: m.clock, h: m.at, score: m.score, round: m.round, overtime: m.overtime, over: null, held: null };
    this.lastSnap = -Infinity;
    this.acc = 0;
    this.sent = null;
    for (const c of m.bullets) this.addBullet(c, true);
    for (const [id, owner, x, y, age, fuse] of m.mines) {
      const o = this.byId.get(owner);
      if (!o) continue;
      w.mines.push({ id, x, y, owner: o, team: o.team, age, fuse, alive: true });
      o.mines++;
    }
    w.events.length = 0;
    this.notes.push({ e: 'world', round: m.round });
  }

  addBullet(c, quiet) {
    const [, id, tid, x, y, dx, dy, speed, r, bounces, look, seq, at, bounced] = c;
    const w = this.world, o = this.byId.get(tid);
    if (!o) return;
    let b = o === w.player && seq ? w.bullets.find((v) => v.alive && v.id < 0 && v.pseq === seq) : null;
    if (b) quiet = true;
    else if (c[0] === 'F') b = w.bullets.find((v) => v.id === id);
    if (b) {
      if (!b.alive) { b.alive = true; o.live++; }
      Object.assign(b, { id, x, y, dx, dy, bounces, bounced: !!bounced, ghost: 0 });
    } else {
      b = { id, x, y, dx, dy, speed, r, bounces, look, owner: o, team: o.team, age: 0, bounced: !!bounced, alive: true };
      w.bullets.push(b);
      o.live++;
    }
    if (!quiet) {
      o.recoil = 1;
      if (o !== w.player) o.turret = Math.atan2(dy, dx);
      w.events.push({ e: 'fire', x, y, dx, dy, look, team: o.team, tank: o, b });
    }
    let left = clamp(this.display() - at, 0, 0.6);
    while (left > 1e-6 && b.alive) { const d = Math.min(STEP, left); w.stepBullet(b, d); left -= d; }
  }

  event(c) {
    const w = this.world;
    if (!w) return;
    const T = (id) => this.byId.get(id);
    switch (c[0]) {
      case 'f': this.addBullet(c, false); break;
      case 'F': this.addBullet(c, true); break;
      case 'K': if (!this.clashed.has(c[1]) && !this.clashed.has(c[2])) w.events.push({ e: 'clash', x: c[3], y: c[4] }); break;
      case 'x': {
        const b = w.bullets.find((v) => v.id === c[1]);
        if (!b || !b.alive) break;
        if (b.ghost) { b.alive = false; b.owner.live--; } else { b.x = c[3]; b.y = c[4]; w.endBullet(b, 'pop'); }
        break;
      }
      case 'b': { const t = T(c[1]); if (t && t !== w.player) w.events.push({ e: 'blocked', x: c[2], y: c[3], team: t.team, tank: t }); break; }
      case 'm': {
        const [, id, tid, x, y, seq, at] = c, o = T(tid);
        if (!o) break;
        if (o === w.player && seq) { const p = w.mines.find((m) => m.alive && m.id < 0 && m.pseq === seq); if (p) { p.id = id; break; } }
        w.mines.push({ id, x, y, owner: o, team: o.team, age: clamp(this.display() - at, 0, 1), fuse: -1, alive: true });
        o.mines++;
        w.events.push({ e: 'mine', id, x, y, tank: o });
        break;
      }
      case 'u': { const m = w.mines.find((v) => v.id === c[1]); if (m) { m.fuse = c[2]; m.blastAt = c[3] + c[2]; w.events.push({ e: 'fuse', id: m.id, x: m.x, y: m.y, t: c[2], chain: !!c[4] }); } break; }
      case 'B': {
        const m = w.mines.find((v) => v.id === c[1]);
        if (m && m.alive) { m.alive = false; m.owner.mines--; w.mines = w.mines.filter((v) => v.alive); }
        if (!this.blasted.has(c[1])) w.events.push({ e: 'blast', x: c[2], y: c[3], r: c[4], id: c[1] });
        break;
      }
      case 'k': {
        const t = T(c[1]);
        if (!t || !t.alive) break;
        t.x = c[3]; t.y = c[4]; t.ox = t.oy = 0;
        w.kill(t, T(c[2]) || null);
        if (t === w.player) this.notes.push({ e: 'dead', by: T(c[2]) || null });
        break;
      }
      case 'c': w.breakCrate(c[1]); break;
      case 's': {
        const [, id, x, y, hull, epoch] = c, t = T(id);
        if (!t) break;
        Object.assign(t, { x, y, hull, turret: hull, vx: 0, vy: 0, alive: true, epoch, shield: 1.5, ox: 0, oy: 0, n: null, recoil: 0, cool: 0.4, bornAt: w.time });
        w.events.push({ e: 'spawn', x, y, team: t.team, tank: t });
        if (t === w.player) { this.sent = null; this.notes.push({ e: 'spawn' }); }
        break;
      }
      case 'R': this.match.score = [c[3], c[4]]; this.notes.push({ e: 'round', round: c[1], win: c[2], score: [c[3], c[4]] }); break;
      case 'V': this.match.overtime = true; this.notes.push({ e: 'overtime' }); break;
      case 'L': case 'X': {
        this.match.held = c[0] === 'L' ? { clear: true, level: c[1], time: c[2] } : { fail: true, level: c[1], next: c[2] };
        if (c[0] === 'L') {
          for (const b of w.bullets) if (b.alive) w.endBullet(b, 'pop');
          for (const m of w.mines) if (m.alive) { m.alive = false; m.owner.mines--; }
          w.mines = [];
        }
        this.notes.push({ e: c[0] === 'L' ? 'clear' : 'fail', ...this.match.held });
        break;
      }
      case 'O': this.match.over = { winner: c[1], score: [c[2], c[3]], stats: c[4] }; this.match.score = [c[2], c[3]]; this.notes.push({ e: 'over', ...this.match.over }); break;
    }
  }

  acked(k) {
    const w = this.world;
    if (!w || !Number.isFinite(k)) return;
    for (const b of w.bullets) if (b.alive && b.id < 0 && b.pseq <= k) w.endBullet(b, 'pop');
    let gone = false;
    for (const m of w.mines) if (m.alive && m.id < 0 && m.pseq <= k) { m.alive = false; m.owner.mines--; gone = true; }
    if (gone) w.mines = w.mines.filter((m) => m.alive);
  }

  target(t, D) {
    const n = t.n, k = clamp(D - n.h, 0, 0.3), tmp = this.tmp;
    tmp.x = n.x + n.vx * k; tmp.y = n.y + n.vy * k; tmp.r = t.r;
    if (k > 0 && (n.vx || n.vy)) this.world.collide(tmp);
    return { x: tmp.x, y: tmp.y };
  }

  snap(m) {
    const w = this.world;
    if (!w || m.wid !== this.wid || m.h <= this.lastSnap) return;
    this.lastSnap = m.h;
    this.match.c = m.c; this.match.h = m.h;
    this.match.score = m.sc; this.match.round = m.r;
    const D = this.display(), p = w.player;
    for (const [id, x, y, hull, turret, vx, vy, epoch, shield] of m.T) {
      const t = this.byId.get(id);
      if (!t || !t.alive) continue;
      t.shield = shield;
      if (t === p) {
        if (epoch !== t.epoch) { Object.assign(t, { x, y, vx: 0, vy: 0, hull, epoch }); this.sent = null; }
        continue;
      }
      const old = t.n && t.epoch === epoch ? this.target(t, D) : null;
      t.n = { x, y, hull, turret, vx, vy, h: m.h };
      t.epoch = epoch;
      if (!old) { const nw = this.target(t, D); t.x = nw.x; t.y = nw.y; t.ox = t.oy = 0; t.hull = hull; t.turret = turret; continue; }
      const nw = this.target(t, D);
      t.ox += old.x - nw.x; t.oy += old.y - nw.y;
      if (Math.hypot(t.ox, t.oy) > 60) t.ox = t.oy = 0;
    }
  }

  steer(x, y) { this.move.x = x; this.move.y = y; }

  aim(ang) {
    const p = this.world && this.world.player;
    if (p && p.alive && Number.isFinite(ang)) p.turret = ang;
  }

  report(extra) {
    const p = this.world.player;
    const msg = { t: 'in', s: ++this.seq, w: this.wid, e: p.epoch, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100, vx: Math.round(p.vx), vy: Math.round(p.vy), h: Math.round(p.hull * 1000) / 1000, r: Math.round(p.turret * 1000) / 1000, ...extra };
    this.send(msg);
    this.lastSent = this.now();
    this.sent = { x: p.x, y: p.y, r: p.turret };
    return msg.s;
  }

  fire(ang) {
    const w = this.world, p = w && w.player;
    if (!this.live) return false;
    p.turret = ang;
    const n = w.bullets.length, ok = w.fire(p, ang);
    const s = this.report({ f: Math.round(ang * 10000) / 10000 });
    if (ok && w.bullets.length > n) { const b = w.bullets.at(-1); b.id = -(++this.pid); b.pseq = s; }
    return ok;
  }

  mine() {
    const w = this.world, p = w && w.player;
    if (!this.live) return false;
    const ok = w.dropMine(p);
    const s = this.report({ m: 1 });
    if (ok) { const m = w.mines.at(-1); m.id = -(++this.pid); m.pseq = s; }
    return ok;
  }

  ghosts() {
    const w = this.world, now = this.now(), hold = Math.max(0.3, this.rtt * 2 + 0.15);
    for (const b of w.bullets) {
      if (!b.alive) continue;
      if (b.ghost) { if (now > b.ghost) b.ghost = 0; continue; }
      for (const t of w.tanks) {
        if (!t.alive || (t === b.owner && !b.bounced) || (!w.friendlyFire && t.side === b.owner.side)) continue;
        if (Math.hypot(t.x - b.x, t.y - b.y) < t.r + b.r - 1) { b.ghost = now + hold; break; }
      }
      if (!b.ghost) for (const m of w.mines) if (m.alive && Math.hypot(m.x - b.x, m.y - b.y) < b.r + MINE_HIT) { b.ghost = now + hold; break; }
    }
    const bs = w.bullets;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (!a.alive || a.ghost) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (!b.alive || b.ghost || Math.hypot(a.x - b.x, a.y - b.y) >= a.r + b.r) continue;
        a.ghost = b.ghost = now + hold;
        this.clashed.add(a.id); this.clashed.add(b.id);
        if (this.clashed.size > 200) this.clashed = new Set([...this.clashed].slice(-100));
        w.events.push({ e: 'clash', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, team: a.team, look: a.look, dx: a.dx, dy: a.dy });
        break;
      }
    }
  }

  boom() {
    const w = this.world, D = this.display();
    let gone = false;
    for (const m of w.mines) {
      if (!m.alive || !(m.blastAt <= D)) continue;
      m.alive = false; m.owner.mines--; gone = true;
      this.blasted.add(m.id);
      if (this.blasted.size > 200) this.blasted = new Set([...this.blasted].slice(-100));
      w.events.push({ e: 'blast', x: m.x, y: m.y, r: BLAST_R, id: m.id });
      w.blastCrates(m.x, m.y, BLAST_R);
      for (const b of w.bullets) if (b.alive && !b.ghost && Math.hypot(b.x - m.x, b.y - m.y) < BLAST_R) b.ghost = this.now() + Math.max(0.3, this.rtt * 2 + 0.15);
    }
    if (gone) w.mines = w.mines.filter((m) => m.alive);
  }

  beat() {
    const now = this.now();
    if (now - this.lastPing > (this.samples.length < 4 ? 0.4 : 1)) { this.lastPing = now; this.send({ t: 'ping', c: now, rtt: this.rtt }, true); }
  }

  frame(real) {
    const now = this.now();
    this.beat();
    const w = this.world;
    if (!w) return;
    const p = w.player;
    if (this.running) {
      this.acc += real;
      let n = 0;
      while (this.acc >= STEP && n++ < 30) {
        if (p) { const live = this.live; p.input.x = live ? this.move.x : 0; p.input.y = live ? this.move.y : 0; }
        w.step(STEP);
        this.ghosts();
        this.boom();
        this.acc -= STEP;
      }
      if (n >= 30) this.acc = 0;
    } else if (p) { p.vx = p.vy = 0; }
    const D = this.display(), decay = Math.exp(-real * 10);
    for (const t of w.tanks) {
      if (t === p || !t.alive || !t.n) continue;
      const g = this.target(t, D);
      t.ox *= decay; t.oy *= decay;
      const nx = g.x + t.ox, ny = g.y + t.oy;
      t.dist += Math.hypot(nx - t.x, ny - t.y);
      t.x = nx; t.y = ny;
      t.hull = turnTo(t.hull, t.n.hull, 14 * real);
      t.turret = turnTo(t.turret, t.n.turret, 20 * real);
      t.vx = t.n.vx; t.vy = t.n.vy;
    }
    if (p && p.alive && this.match && !this.match.over && !this.paused) {
      const s = this.sent, moved = !s || Math.hypot(p.x - s.x, p.y - s.y) > 0.05 || Math.abs(p.turret - s.r) > 0.002;
      if ((moved && now - this.lastSent > 1 / 60 - 0.002) || now - this.lastSent > 0.1) this.report({});
    }
  }
}
