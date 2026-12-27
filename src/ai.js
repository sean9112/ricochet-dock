import { CELL, COLS, WEAPONS, BLAST_R } from './config.js';
import { wrap, turnTo } from './util.js';

const TAU = Math.PI * 2, N = 360;

export function newBrain(t, rng) {
  return {
    think: rng() * 0.2, plan: null, scan: Math.floor(rng() * N), sweep: rng() * TAU,
    path: [], repath: 0, dodge: null, stuck: 0, mineCool: 1.5 + rng(),
  };
}

export function updateAI(w, t, dt) {
  const ty = t.type, b = t.brain, tgt = w.targetOf(t);
  b.think -= dt;
  if (b.think <= 0) {
    b.think = ty.think + w.rng() * 0.06;
    const calm = w.time < ty.grace;
    b.plan = tgt && !calm ? planShot(w, t, tgt, b.plan) : null;
    if (ty.speed) watch(w, t);
  }
  aim(w, t, tgt, dt);
  if (ty.mines && tgt && t !== w.player) lay(w, t, tgt, dt);
  if (ty.speed) roam(w, t, tgt, dt);
}

function aim(w, t, tgt, dt) {
  const ty = t.type, b = t.brain;
  if (b.plan) {
    t.turret = turnTo(t.turret, b.plan.ang, ty.turret * dt);
    if (ty.snipe && Math.abs(wrap(t.turret - b.plan.ang)) < 0.05) t.turret = b.plan.ang;
    if (t.cool <= 0 && t.live < ty.max && Math.abs(wrap(t.turret - b.plan.ang)) < 0.05) {
      const g = (w.rng() + w.rng() - w.rng() - w.rng()) * 0.7;
      if (w.fire(t, t.turret + g * ty.err)) {
        b.plan = null; t.cool += w.rng() * 0.08;
      }
    }
  } else if (tgt) {
    b.sweep += dt;
    const a = Math.atan2(tgt.y - t.y, tgt.x - t.x) + Math.sin(b.sweep * 0.8 + t.id) * 0.35;
    t.turret = turnTo(t.turret, a, ty.turret * 0.8 * dt);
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

function missOf(w, t, ang, tgt, wp, lead) {
  const segs = w.trace(t.x, t.y, ang, wp.bounces, 4000, wp.r);
  let best = Infinity;
  for (const s of segs) {
    let px = tgt.x, py = tgt.y, along = 0;
    for (let i = 0; i < 2; i++) {
      along = Math.max(0, Math.min(s.d, (px - s.x) * s.dx + (py - s.y) * s.dy));
      const T = (s.len + along) / wp.speed * lead;
      px = tgt.x + tgt.vx * T; py = tgt.y + tgt.vy * T;
    }
    best = Math.min(best, Math.hypot(s.x + s.dx * along - px, s.y + s.dy * along - py));
    if (best < tgt.hitR) break;
  }
  return best;
}

function snipe(w, t, tgt) {
  const ty = t.type, wp = WEAPONS[ty.weapon], M = 720, ms = new Float32Array(M), step = TAU / M;
  for (let i = 0; i < M; i++) ms[i] = missOf(w, t, i * step, tgt, wp, ty.lead);
  const cands = [];
  for (let i = 0; i < M; i++) if (ms[i] < 80 && ms[i] <= ms[(i + M - 1) % M] && ms[i] <= ms[(i + 1) % M]) cands.push(i);
  cands.sort((a, b) => ms[a] - ms[b]);
  let best = null, bl = Infinity;
  for (const i of cands.slice(0, 6)) {
    let lo = (i - 1) * step, hi = (i + 1) * step;
    for (let k = 0; k < 14; k++) {
      const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
      if (missOf(w, t, m1, tgt, wp, ty.lead) < missOf(w, t, m2, tgt, wp, ty.lead)) hi = m2; else lo = m1;
    }
    const a = (lo + hi) / 2, l = judge(w, t, a, tgt, wp, ty.lead);
    if (l > 0 && l < bl) { bl = l; best = a; }
  }
  return best === null ? null : { ang: best, bank: true };
}

function planShot(w, t, tgt, old) {
  const ty = t.type, wp = WEAPONS[ty.weapon], b = t.brain;
  if (ty.snipe) return snipe(w, t, tgt);
  const [px, py] = leadPoint(t, tgt, wp.speed, ty.lead);
  const ang = Math.atan2(py - t.y, px - t.x);
  if (judge(w, t, ang, tgt, wp, ty.lead) > 0) return { ang };
  const near = judge(w, t, ang, tgt, wp, ty.lead, 18) > 0;
  if (!ty.bank || !wp.bounces) return near && w.rng() < 0.6 ? { ang } : null;
  if (old && old.bank && judge(w, t, old.ang, tgt, wp, ty.lead) > 0) return old;
  let best = null, bl = Infinity;
  for (let i = 0; i < ty.bank; i++) {
    const a = (((b.scan++) * 137) % N) / N * TAU;
    const l = judge(w, t, a, tgt, wp, ty.lead);
    if (l > 0 && l < bl) { bl = l; best = a; }
  }
  if (best === null) return near && w.rng() < 0.6 ? { ang } : null;
  let lo = best, hi = best;
  for (let k = 1; k <= 6; k++) {
    if (judge(w, t, best - k * 0.004, tgt, wp, ty.lead) > 0) lo = best - k * 0.004; else break;
  }
  for (let k = 1; k <= 6; k++) {
    if (judge(w, t, best + k * 0.004, tgt, wp, ty.lead) > 0) hi = best + k * 0.004; else break;
  }
  return { ang: (lo + hi) / 2, bank: true };
}

export function judge(w, t, ang, tgt, wp, lead, slack = 0) {
  const muzzle = t.type.muzzle || 22;
  const segs = w.trace(t.x, t.y, ang, wp.bounces, 4000, wp.r);
  if (segs[0].d < muzzle + 2) return 0;
  let first = 0;
  for (let k = 0; k < segs.length; k++) {
    const s = segs[k];
    let px = tgt.x, py = tgt.y, along = 0;
    for (let i = 0; i < 2; i++) {
      along = Math.max(0, Math.min(s.d, (px - s.x) * s.dx + (py - s.y) * s.dy));
      const T = (s.len + along) / wp.speed * lead;
      px = tgt.x + tgt.vx * T; py = tgt.y + tgt.vy * T;
    }
    const hit = Math.hypot(s.x + s.dx * along - px, s.y + s.dy * along - py) < tgt.hitR + wp.r + 1 + slack;
    if (hit && !first) first = s.len + along;
  }
  if (!first) return 0;
  for (let k = 0; k < segs.length; k++) {
    const s = segs[k];
    for (const o of w.tanks) {
      if (!o.alive || o === tgt || o.team !== t.team || (o === t && k === 0)) continue;
      for (const T of [0, 0.4, 0.8]) {
        const ox = o.x + o.vx * T, oy = o.y + o.vy * T;
        const q = Math.max(0, Math.min(s.d, (ox - s.x) * s.dx + (oy - s.y) * s.dy));
        if (Math.hypot(s.x + s.dx * q - ox, s.y + s.dy * q - oy) < o.hitR + wp.r + 12) return 0;
      }
    }
    for (const m of w.mines) {
      const q = Math.max(0, Math.min(s.d, (m.x - s.x) * s.dx + (m.y - s.y) * s.dy));
      if (Math.hypot(s.x + s.dx * q - m.x, s.y + s.dy * q - m.y) > wp.r + 12) continue;
      if (w.tanks.some((o) => o.alive && o.team === t.team && Math.hypot(o.x - m.x, o.y - m.y) < BLAST_R + 16)) return 0;
    }
  }
  return first;
}

function watch(w, t) {
  const b = t.brain;
  if (b.dodge && b.dodge.mine) return;
  for (const m of w.mines) {
    const d = Math.hypot(t.x - m.x, t.y - m.y);
    const lit = m.fuse >= 0;
    if (d < BLAST_R + (lit ? 40 : 18) && (lit || m.team === t.team || d < 80)) {
      const a = d > 1 ? 0 : w.rng() * TAU;
      b.dodge = { x: d > 1 ? (t.x - m.x) / d : Math.cos(a), y: d > 1 ? (t.y - m.y) / d : Math.sin(a), left: lit ? 0.7 : 0.35, mine: true };
      b.repath = 0;
      return;
    }
  }
  if (b.dodge) return;
  for (const s of w.bullets) {
    if (s.owner === t && !s.bounced) continue;
    const rx = t.x - s.x, ry = t.y - s.y, along = rx * s.dx + ry * s.dy;
    if (along < 0 || along > s.speed * 0.7) continue;
    const side = rx * -s.dy + ry * s.dx;
    if (Math.abs(side) > t.r + s.r + 10) continue;
    const wall = w.cast(s.x, s.y, s.dx, s.dy, along, s.r);
    if (wall && wall.t < along - t.r) continue;
    if (s.owner !== t && w.rng() > t.type.dodge) { b.dodge = { x: 0, y: 0, left: 0.3, idle: true }; return; }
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
  b.mineCool = 0.3;
  const f = w.fieldTo(tgt), d = f.dist[w.cellOf(t.x, t.y)];
  const ty = t.type;
  if (d < 2 || d > (ty.layer ? 16 : 11)) return;
  if (w.mines.some((m) => Math.hypot(m.x - t.x, m.y - t.y) < BLAST_R)) return;
  if (w.tanks.some((o) => o.alive && o !== t && o.team === t.team && Math.hypot(o.x - t.x, o.y - t.y) < BLAST_R + 40)) return;
  const cx = Math.floor(t.x / CELL), cy = Math.floor(t.y / CELL);
  const walls = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => !w.open(cx + x, cy + y)).length;
  const crate = [...w.crates.keys()].some((i) => Math.hypot(((i % COLS) + 0.5) * CELL - t.x, (Math.floor(i / COLS) + 0.5) * CELL - t.y) < BLAST_R);
  let want = ty.layer ? 0.4 : 0.04;
  if (walls >= 2) want += 0.35;
  if (crate) want += ty.layer ? 0.5 : 0.2;
  if (d <= 5) want += 0.3;
  if (b.dodge) want += 0.25;
  if (d >= 4 && d <= 8 && !w.sees(t.x, t.y, tgt.x, tgt.y)) want += 0.15;
  if (w.rng() < want && w.dropMine(t)) { b.mineCool = ty.layer ? 0.8 : 1.2; b.repath = 0; }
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
    for (const m of w.mines) if (Math.hypot(m.x - x, m.y - y) < BLAST_R + 30) s -= 9;
    if (s > bs) { bs = s; best = i; }
  }
  for (let i = best; i >= 0 && f.from[i] >= 0; i = f.from[i]) {
    b.path.unshift({ x: ((i % COLS) + 0.5) * CELL, y: (Math.floor(i / COLS) + 0.5) * CELL });
  }
}
