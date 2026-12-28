import { World } from './world.js';
import { newBrain } from './ai.js';
import { customTank } from './config.js';
import { LEVELS, CHECK } from './levels.js';

export const MODES = {
  tdm: { time: 300, respawn: 3 },
  rounds: { round: 150, target: 6, lead: 2, settle: 2, gap: 3 },
};
export const COOP = { delay: 2.4, clear: 2.8, fail: 3.5 };

export class Match {
  constructor(arena, roster, opt = {}) {
    this.mode = MODES[opt.mode] || opt.mode === 'coop' ? opt.mode : 'tdm';
    this.rules = { delay: 3, ff: false, ...MODES[this.mode], ...opt.rules };
    this.arena = arena;
    this.tank = opt.tank ? customTank(opt.tank) : undefined;
    this.rng = opt.rng || Math.random;
    this.roster = roster.map((m) => ({ ...m, away: false }));
    this.players = new Map(this.roster.map((m) => [m.id, { id: m.id, name: m.name, team: m.team, bot: !!m.bot, kills: 0, deaths: 0 }]));
    this.score = [0, 0];
    this.over = false;
    this.winner = null;
    this.overtime = false;
    this.round = 1;
    this.decided = null;
    this.events = [];
    this.paused = null;
    this.clock = -this.rules.delay;
    this.newWorld();
  }

  newWorld() {
    const roster = this.roster.map((m) => ({ ...m, bot: m.bot || m.away }));
    this.world = new World(this.arena, { roster, rng: this.rng, friendlyFire: this.rules.ff, tank: this.tank, coop: this.mode === 'coop' });
    for (const t of this.world.tanks) if (t.net) t.budget = this.cap(t);
  }

  get timeLeft() {
    const limit = this.mode === 'rounds' ? this.rules.round : this.rules.time;
    return Math.max(0, limit - Math.max(0, this.clock));
  }

  tankOf(id) { return this.world.tanks.find((t) => t.owner === id); }

  get held() { return false; }

  control(id, cmd) {
    const t = this.tankOf(id);
    if (!t || t.ai || this.over || this.paused) return;
    if (Number.isInteger(cmd.seq) && cmd.seq > t.ack) t.ack = cmd.seq;
    if (!t.alive || this.held) return;
    if (Number.isFinite(cmd.x) && Number.isFinite(cmd.y)) { t.input.x = Math.max(-1, Math.min(1, cmd.x)); t.input.y = Math.max(-1, Math.min(1, cmd.y)); }
    if (Number.isFinite(cmd.aim)) t.turret = cmd.aim;
    if (this.clock < 0) return;
    const out = {};
    if (cmd.fire) out.fired = this.world.fire(t, t.turret) ? this.world.bullets.at(-1) : null;
    if (cmd.mine) out.mined = this.world.dropMine(t);
    return out;
  }

  report(id, r) {
    const t = this.tankOf(id), w = this.world;
    if (!t || this.over || t.ai || this.paused) return;
    if (Number.isInteger(r.s) && r.s > t.ack) t.ack = r.s;
    if (!t.alive || r.e !== t.epoch || this.held) return;
    if (Number.isFinite(r.r)) t.turret = r.r;
    if (this.clock < 0) return;
    if (Number.isFinite(r.x) && Number.isFinite(r.y)) this.move(t, r);
    if (Number.isFinite(r.f)) this.shoot(t, r.f, r.s);
    if (r.m && w.dropMine(t)) w.mines.at(-1).seq = r.s;
  }

  cap(t) { return t.type.speed * 0.8 + 10; }

  move(t, r) {
    const w = this.world, ox = t.x, oy = t.y;
    let dx = r.x - t.x, dy = r.y - t.y, d = Math.hypot(dx, dy);
    if (d > t.budget) { const k = t.budget / d; dx *= k; dy *= k; d = t.budget; }
    t.budget -= d;
    const n = Math.max(1, Math.ceil(d / 8));
    for (let i = 0; i < n; i++) { t.x += dx / n; t.y += dy / n; w.collide(t); }
    if (Math.hypot(t.x - r.x, t.y - r.y) > 4) t.epoch++;
    const vx = Number.isFinite(r.vx) ? r.vx : 0, vy = Number.isFinite(r.vy) ? r.vy : 0, v = Math.hypot(vx, vy), k = v > t.type.speed ? t.type.speed / v : 1;
    t.vx = vx * k; t.vy = vy * k;
    if (Number.isFinite(r.h)) t.hull = r.h;
    t.dist += Math.hypot(t.x - ox, t.y - oy);
  }

  shoot(t, ang, seq) {
    t.turret = ang;
    if (t.cool > 0) { t.queued = { ang, seq, left: 0.25 }; return; }
    t.queued = null;
    if (this.world.fire(t, ang)) this.world.bullets.at(-1).seq = seq;
  }

  drop(id) {
    const m = this.roster.find((v) => v.id === id), t = this.tankOf(id);
    if (!m || m.bot) return;
    m.away = true;
    if (t) { t.ai = true; t.brain = newBrain(t, this.rng); t.input.x = t.input.y = 0; }
  }

  back(id) {
    const m = this.roster.find((v) => v.id === id), t = this.tankOf(id);
    if (!m || m.bot) return;
    m.away = false;
    if (t) { t.ai = false; t.input.x = t.input.y = 0; t.epoch++; }
  }

  step(dt) {
    if (this.over) return;
    this.clock += dt;
    if (this.clock < 0) return;
    const w = this.world, from = w.events.length;
    for (const t of w.tanks) {
      if (!t.net || t.ai) continue;
      t.budget = Math.min(this.cap(t), t.budget + t.type.speed * 1.3 * dt);
      const q = t.queued;
      if (!q) continue;
      q.left -= dt;
      if (t.cool <= 0) this.shoot(t, q.ang, q.seq);
      else if (q.left <= 0) t.queued = null;
    }
    w.step(dt);
    for (const ev of w.events.slice(from)) if (ev.e === 'kill') this.credit(ev.tank, ev.by);
    this.stepMode();
  }

  stepMode() {
    if (this.mode === 'rounds') this.stepRounds();
    else this.stepTdm();
  }

  credit(victim, by) {
    const v = this.players.get(victim.owner), foe = by && by.team !== victim.team;
    if (v) v.deaths++;
    if (foe && this.players.has(by.owner)) this.players.get(by.owner).kills++;
    if (this.mode !== 'tdm') return;
    victim.backAt = this.clock + this.rules.respawn;
    if (foe) this.score[by.team]++;
  }

  stepTdm() {
    const w = this.world;
    for (const t of w.tanks) if (!t.alive && this.clock >= t.backAt) w.respawn(t);
    if (this.clock < this.rules.time) return;
    const [a, b] = this.score;
    if (a !== b) return this.finish(a > b ? 0 : 1);
    if (!this.overtime) { this.overtime = true; this.events.push({ e: 'overtime' }); }
  }

  stepRounds() {
    if (!this.decided) {
      const alive = [0, 1].map((k) => this.world.tanks.filter((t) => t.alive && t.team === k).length);
      if (alive[0] && alive[1] && this.clock < this.rules.round) return;
      const win = alive[0] === alive[1] ? -1 : alive[0] > alive[1] ? 0 : 1;
      this.decided = { win, at: this.clock + this.rules.settle };
      if (win >= 0) this.score[win]++;
      this.events.push({ e: 'round', round: this.round, win, score: [...this.score] });
      return;
    }
    if (this.clock < this.decided.at) return;
    const [a, b] = this.score;
    if (Math.max(a, b) >= this.rules.target && Math.abs(a - b) >= this.rules.lead) return this.finish(a > b ? 0 : 1);
    this.decided = null;
    this.round++;
    this.clock = -this.rules.gap;
    this.newWorld();
    this.events.push({ e: 'newRound', round: this.round });
  }

  finish(winner) {
    this.over = true;
    this.winner = winner;
    this.events.push({ e: 'over', winner, score: [...this.score] });
  }
}

export class Campaign extends Match {
  constructor(roster, opt = {}) {
    const start = LEVELS[opt.start] ? opt.start : 0;
    super(LEVELS[start], roster, { ...opt, mode: 'coop', tank: undefined, rules: { ...COOP, ...opt.rules } });
    this.level = start;
  }

  get held() { return !!this.decided; }

  stepMode() {
    const w = this.world;
    if (!this.decided) {
      if (!w.tanks.some((t) => t.alive && t.team === 0)) {
        const next = CHECK(this.level);
        this.decided = { at: this.clock + this.rules.fail, next, home: true };
        this.events.push({ e: 'fail', level: this.level, next });
      } else if (!w.enemies.length) {
        this.decided = { at: this.clock + this.rules.clear, next: this.level + 1 };
        for (const b of w.bullets) if (b.alive) w.endBullet(b, 'pop');
        for (const m of w.mines) if (m.alive) { m.alive = false; m.owner.mines--; }
        w.mines = [];
        for (const t of w.tanks) t.input.x = t.input.y = 0;
        this.events.push({ e: 'clear', level: this.level, time: this.clock });
      }
      return;
    }
    if (this.clock < this.decided.at || this.home != null) return;
    const next = this.decided.next;
    if (this.decided.home) { this.home = next; return; }
    if (next >= LEVELS.length) return this.finish(0);
    this.decided = null;
    this.level = next;
    this.arena = LEVELS[next];
    this.clock = -this.rules.delay;
    this.newWorld();
    this.events.push({ e: 'newLevel', level: next });
  }
}
