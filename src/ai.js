import { CELL, COLS, WEAPONS } from './config.js';
import { wrap, turnTo } from './util.js';

const TAU = Math.PI * 2, N = 360;

export function newBrain(t, rng) {
  return {
    think: rng() * 0.2, plan: null, scan: Math.floor(rng() * N), sweep: rng() * TAU,
    path: [], repath: 0, dodge: null, stuck: 0, mineCool: 2 + rng() * 2, attack: 1.5 + rng(), queue: [],
  };
}

export function updateAI(w, t, dt) {
  const ty = t.type, b = t.brain, tgt = w.targetOf(t);
  b.think -= dt;
  if (b.think <= 0) {
    b.think = ty.think + w.rng() * 0.06;
    const calm = w.time < ty.grace;
    if (t.kind !== 'B') b.plan = tgt && !calm ? planShot(w, t, tgt, b.plan) : null;
    if (ty.speed) watch(w, t);
  }
  if (t.kind === 'B') boss(w, t, tgt, dt);
  else aim(w, t, tgt, dt);
  if (ty.mines && tgt) lay(w, t, tgt, dt);
  if (ty.speed) roam(w, t, tgt, dt);
}

function aim(w, t, tgt, dt) {
  const ty = t.type, b = t.brain;
  if (b.plan) {
    t.turret = turnTo(t.turret, b.plan.ang, ty.turret * dt);
    if (t.cool <= 0 && t.live < ty.max && Math.abs(wrap(t.turret - b.plan.ang)) < 0.035) {
      const g = (w.rng() + w.rng() - w.rng() - w.rng()) * 0.7;
      if (w.fire(t, t.turret + g * ty.err)) {
        if (!(ty.burst && t.shots % ty.burst)) { b.plan = null; t.cool *= 0.8 + w.rng() * 0.5; }
      }
    }
  } else if (tgt) {
    b.sweep += dt;
    const a = Math.atan2(tgt.y - t.y, tgt.x - t.x) + Math.sin(b.sweep * 0.8 + t.id) * 0.8;
    t.turret = turnTo(t.turret, a, ty.turret * 0.45 * dt);
  }
}

function leadPoint(t, tgt, speed, lead) {
  let px = tgt.x, py = tgt.y;
  for (let i = 0; lead && i < 3; i++) {
    const T = Math.hypot(px - t.x, py - t.y) / speed;
    px = tgt.x + tgt.vx * T * lead;
    py = tgt.y + tgt.vy * T * lead;
  }
  return [px, py];
}

function planShot(w, t, tgt, old) {
  const ty = t.type, wp = WEAPONS[ty.weapon], b = t.brain;
  const [px, py] = leadPoint(t, tgt, wp.speed, ty.lead);
  const ang = Math.atan2(py - t.y, px - t.x);
  const res = judge(w, t, ang, tgt, wp, ty.lead);
  if (res > 0) return { ang };
  if (res === -1 && w.rng() < 0.15) return { ang };
  if (!ty.bank || !wp.bounces) return null;
  if (old && old.bank && judge(w, t, old.ang, tgt, wp, ty.lead) > 0) return old;
  let best = null, bl = Infinity;
  for (let i = 0; i < ty.bank; i++) {
    const a = (((b.scan++) * 137) % N) / N * TAU;
    const l = judge(w, t, a, tgt, wp, ty.lead);
    if (l > 0 && l < bl) { bl = l; best = a; }
  }
  if (best === null) return null;
  let lo = best, hi = best;
  for (let k = 1; k <= 6; k++) {
    if (judge(w, t, best - k * 0.004, tgt, wp, ty.lead) > 0) lo = best - k * 0.004; else break;
  }
  for (let k = 1; k <= 6; k++) {
    if (judge(w, t, best + k * 0.004, tgt, wp, ty.lead) > 0) hi = best + k * 0.004; else break;
  }
  return { ang: (lo + hi) / 2, bank: true };
}

export function judge(w, t, ang, tgt, wp, lead) {
  const muzzle = t.type.muzzle || 22;
  const segs = w.trace(t.x, t.y, ang, wp.bounces, 1200, wp.r);
  if (segs[0].d < muzzle + 2) return 0;
  for (let k = 0; k < segs.length; k++) {
    const s = segs[k];
    let px = tgt.x, py = tgt.y, along = 0;
    for (let i = 0; i < 2; i++) {
      along = Math.max(0, Math.min(s.d, (px - s.x) * s.dx + (py - s.y) * s.dy));
      const T = (s.len + along) / wp.speed * lead;
      px = tgt.x + tgt.vx * T; py = tgt.y + tgt.vy * T;
    }
    const hit = Math.hypot(s.x + s.dx * along - px, s.y + s.dy * along - py) < tgt.hitR + wp.r - 3;
    const reach = hit ? along : s.d;
    for (const o of w.tanks) {
      if (!o.alive || o === tgt || o.team !== t.team || (o === t && k === 0)) continue;
      const q = Math.max(0, Math.min(reach, (o.x - s.x) * s.dx + (o.y - s.y) * s.dy));
      if (Math.hypot(s.x + s.dx * q - o.x, s.y + s.dy * q - o.y) < o.hitR + wp.r + 8) return 0;
    }
    if (hit) return s.len + along;
    if (s.crate >= 0) return k === 0 ? -1 : 0;
  }
  return 0;
}

function watch(w, t) {
  const b = t.brain;
  if (b.dodge) return;
  for (const m of w.mines) {
    const d = Math.hypot(t.x - m.x, t.y - m.y);
    if (d < 100 && (m.fuse >= 0 || (m.team !== t.team && d < 70))) {
      b.dodge = { x: (t.x - m.x) / (d || 1), y: (t.y - m.y) / (d || 1), left: 0.5 };
      b.repath = 0;
      return;
    }
  }
  for (const s of w.bullets) {
    if (s.owner === t && !s.bounced) continue;
    const rx = t.x - s.x, ry = t.y - s.y, along = rx * s.dx + ry * s.dy;
    if (along < 0 || along > s.speed * 0.7) continue;
    const side = rx * -s.dy + ry * s.dx;
    if (Math.abs(side) > t.r + s.r + 10) continue;
    const wall = w.cast(s.x, s.y, s.dx, s.dy, along, s.r);
    if (wall && wall.t < along - t.r) continue;
    if (w.rng() > t.type.dodge) { b.dodge = { x: 0, y: 0, left: 0.3, idle: true }; return; }
    let k = side >= 0 ? 1 : -1;
    const free = (q) => w.open(Math.floor((t.x - s.dy * q * 30) / CELL), Math.floor((t.y + s.dx * q * 30) / CELL));
    if (!free(k) && free(-k)) k = -k;
    b.dodge = { x: -s.dy * k, y: s.dx * k, left: 0.3 };
    b.repath = 0;
    return;
  }
}

function lay(w, t, tgt, dt) {
  const b = t.brain;
  b.mineCool -= dt;
  if (b.mineCool > 0 || t.mines >= t.type.mines || w.time < 2) return;
  const f = w.fieldTo(tgt), d = f.dist[w.cellOf(t.x, t.y)];
  if (d < 0 || d > 9 || d < 3) return;
  if (w.mines.some((m) => Math.hypot(m.x - t.x, m.y - t.y) < 90)) return;
  if (w.tanks.some((o) => o.alive && o !== t && o.team === t.team && Math.hypot(o.x - t.x, o.y - t.y) < 70)) return;
  if (w.dropMine(t)) { b.mineCool = t.type.mineCool + w.rng() * 2; b.repath = 0; }
}

function roam(w, t, tgt, dt) {
  const b = t.brain;
  if (b.dodge) {
    b.dodge.left -= dt;
    const idle = b.dodge.idle;
    if (!idle) w.drive(t, b.dodge.x, b.dodge.y, dt);
    if (b.dodge.left <= 0) b.dodge = null;
    if (!idle) return;
  }
  b.repath -= dt;
  if (b.repath <= 0 || !b.path.length) route(w, t, tgt);
  const p = b.path[0];
  if (!p) { w.drive(t, 0, 0, dt); return; }
  const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy);
  if (d < 6) { b.path.shift(); if (!b.path.length) b.repath = Math.min(b.repath, 0.4 + w.rng() * 0.8); return; }
  const slow = b.path.length === 1 ? Math.min(1, d / 30) : 1;
  w.drive(t, (dx / d) * slow, (dy / d) * slow, dt);
  b.stuck = Math.hypot(t.vx, t.vy) < t.type.speed * 0.2 ? b.stuck + dt : 0;
  if (b.stuck > 0.5) { b.stuck = 0; b.repath = 0; b.path = []; }
}

function route(w, t, tgt) {
  const ty = t.type, b = t.brain;
  b.repath = 1.4 + w.rng() * 1.8;
  b.path = [];
  if (!tgt) return;
  const f = w.bfs(t.x, t.y, true);
  if (f.cells.length < 2) return;
  const pf = w.fieldTo(tgt).dist, near = f.cells.filter((i) => f.dist[i] > 0 && f.dist[i] <= 6);
  if (!near.length) return;
  let best = -1, bs = -Infinity;
  for (let k = 0; k < 16; k++) {
    const i = near[Math.floor(w.rng() * near.length)];
    const x = ((i % COLS) + 0.5) * CELL, y = (Math.floor(i / COLS) + 0.5) * CELL;
    const e = Math.hypot(tgt.x - x, tgt.y - y), d = pf[i] >= 0 ? pf[i] : e / CELL;
    let s = -Math.abs(d - ty.keep) + w.rng() * ty.wander;
    if (w.sees(x, y, tgt.x, tgt.y, 4)) s += ty.los;
    if (e < CELL * 3) s -= 5;
    for (const o of w.tanks) if (o !== t && o.alive && o.team === t.team && Math.hypot(o.x - x, o.y - y) < CELL * 2.5) s -= 2;
    for (const m of w.mines) if (Math.hypot(m.x - x, m.y - y) < 80) s -= 4;
    if (s > bs) { bs = s; best = i; }
  }
  for (let i = best; i >= 0 && f.from[i] >= 0; i = f.from[i]) {
    b.path.unshift({ x: ((i % COLS) + 0.5) * CELL, y: (Math.floor(i / COLS) + 0.5) * CELL });
  }
}

function boss(w, t, tgt, dt) {
  const b = t.brain, spec = w.boss || { moves: ['spread'] };
  if (!tgt) return;
  const [px, py] = leadPoint(t, tgt, 260, 0.6);
  const want = Math.atan2(py - t.y, px - t.x);
  t.turret = turnTo(t.turret, want, t.type.turret * (t.hp <= t.maxHp / 2 ? 1.5 : 1) * dt);
  if (b.queue.length) {
    const q = b.queue[0];
    q.at -= dt;
    if (q.at <= 0) {
      b.queue.shift();
      if (q.mine) w.dropMine(t);
      else w.fire(t, q.rel ? t.turret + q.ang : q.ang, q.weapon, true);
    }
    return;
  }
  if (w.time < t.type.grace) return;
  b.attack -= dt;
  if (b.attack > 0) return;
  const angry = t.hp <= t.maxHp / 2;
  const moves = angry && spec.rage ? [...spec.moves, ...spec.rage] : spec.moves;
  const move = moves[Math.floor(w.rng() * moves.length)];
  b.attack = (angry ? 1.15 : 1.7) + w.rng() * 0.6;
  const seesIt = w.sees(t.x, t.y, tgt.x, tgt.y, 5);
  if (move === 'spread') {
    if (!seesIt) { b.attack = 0.3; return; }
    for (const [i, a] of [-0.24, 0, 0.24].entries()) b.queue.push({ at: i ? 0.02 : 0.05, ang: a, rel: true, weapon: 'shell' });
  } else if (move === 'rockets') {
    if (!seesIt) { b.attack = 0.3; return; }
    for (let i = 0; i < 3; i++) b.queue.push({ at: i ? 0.22 : 0.1, ang: (i - 1) * 0.06, rel: true, weapon: 'rocket' });
  } else if (move === 'ring') {
    const base = w.rng() * TAU;
    for (let i = 0; i < 10; i++) b.queue.push({ at: i ? 0.035 : 0.2, ang: base + i * TAU / 10, rel: false, weapon: 'rapid' });
  } else if (move === 'bank') {
    const wp = WEAPONS.heavy;
    let best = null, bl = Infinity;
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * TAU, l = judge(w, t, a, tgt, wp, 0.6);
      if (l > 0 && l < bl) { bl = l; best = a; }
    }
    if (best === null) { b.attack = 0.4; return; }
    b.queue.push({ at: 0.15, ang: best, rel: false, weapon: 'heavy' });
  } else if (move === 'mines') {
    if (t.mines >= 3) { b.attack = 0.2; return; }
    b.queue.push({ at: 0.05, mine: true });
  }
}
