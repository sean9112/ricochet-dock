import { World } from './world.js';
import { newBrain } from './ai.js';
import { customTank } from './config.js';

export const MODES = {
  tdm: { time: 600, respawn: 3 },
  rounds: { round: 150, target: 6, lead: 2, settle: 2, gap: 3 },
};

export class Match {
  constructor(arena, roster, opt = {}) {
    this.mode = MODES[opt.mode] ? opt.mode : 'tdm';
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
    this.clock = -this.rules.delay;
    this.newWorld();
  }

  newWorld() {
    const roster = this.roster.map((m) => ({ ...m, bot: m.bot || m.away }));
    this.world = new World(this.arena, { roster, rng: this.rng, friendlyFire: this.rules.ff, tank: this.tank });
  }

  get timeLeft() {
    const limit = this.mode === 'rounds' ? this.rules.round : this.rules.time;
    return Math.max(0, limit - Math.max(0, this.clock));
  }

  tankOf(id) { return this.world.tanks.find((t) => t.owner === id); }

  control(id, cmd) {
    const t = this.tankOf(id);
    if (!t || t.ai || this.over) return;
    if (Number.isInteger(cmd.seq) && cmd.seq > t.ack) t.ack = cmd.seq;
    if (!t.alive) return;
    if (Number.isFinite(cmd.x) && Number.isFinite(cmd.y)) { t.input.x = Math.max(-1, Math.min(1, cmd.x)); t.input.y = Math.max(-1, Math.min(1, cmd.y)); }
    if (Number.isFinite(cmd.aim)) t.turret = cmd.aim;
    if (this.clock < 0) return;
    if (cmd.fire) this.world.fire(t, t.turret);
    if (cmd.mine) this.world.dropMine(t);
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
    if (t) { t.ai = false; t.input.x = t.input.y = 0; }
  }

  step(dt) {
    if (this.over) return;
    this.clock += dt;
    if (this.clock < 0) return;
    const w = this.world, from = w.events.length;
    w.step(dt);
    for (const ev of w.events.slice(from)) if (ev.e === 'kill') this.credit(ev.tank, ev.by);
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
