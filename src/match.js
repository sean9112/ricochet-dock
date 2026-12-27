import { World } from './world.js';

export const MATCH = { size: 5, goal: 30, time: 300, respawn: 3, friendlyFire: false, delay: 3 };

export class Match {
  constructor(arena, roster, opt = {}) {
    this.rules = { ...MATCH, ...opt.rules };
    this.arena = arena;
    this.score = [0, 0];
    this.over = false;
    this.winner = null;
    this.clock = -this.rules.delay;
    this.world = new World(arena, { roster, rng: opt.rng, friendlyFire: this.rules.friendlyFire });
  }

  get timeLeft() { return Math.max(0, this.rules.time - Math.max(0, this.clock)); }

  control(id, cmd) {
    const t = this.world.tanks.find((v) => v.owner === id);
    if (!t || t.ai || !t.alive || this.over) return;
    if (Number.isFinite(cmd.x) && Number.isFinite(cmd.y)) { t.input.x = Math.max(-1, Math.min(1, cmd.x)); t.input.y = Math.max(-1, Math.min(1, cmd.y)); }
    if (Number.isFinite(cmd.aim)) t.turret = cmd.aim;
    if (cmd.fire && this.clock >= 0) this.world.fire(t, t.turret);
  }

  step(dt) {
    if (this.over) return;
    this.clock += dt;
    if (this.clock < 0) return;
    const w = this.world, from = w.events.length;
    w.step(dt);
    for (const ev of w.events.slice(from)) {
      if (ev.e !== 'kill') continue;
      const t = ev.tank, k = ev.by;
      t.deaths++;
      t.backAt = this.clock + this.rules.respawn;
      if (k && k.team !== t.team) { k.kills++; this.score[k.team]++; }
    }
    for (const t of w.tanks) if (!t.alive && this.clock >= t.backAt) w.respawn(t);
    const [a, b] = this.score;
    if (Math.max(a, b) >= this.rules.goal || this.timeLeft <= 0) {
      this.over = true;
      this.winner = a === b ? -1 : a > b ? 0 : 1;
    }
  }
}
