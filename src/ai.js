import { CELL, COLS, ROWS, BLAST_R, MINE_HIT, MUZZLE, HALF } from './config.js';
import { wrap, turnTo } from './util.js';

const TAU = Math.PI * 2, REACT = 0.22, FIRE = 0.3, M = 360, FINE = 10, AHEAD = 3;
const O = { raw: 0, res: 0, near: 0, T: 0 };
let gapT = 0;

export function newBrain(t, rng) {
  return {
    think: rng() * 0.2, plan: null, F: null, sweep: rng() * TAU,
    path: [], repath: 0, dodge: null, stuck: 0, mineCool: 1.5 + rng(), idle: 0, flee: 0, fleeTry: 0, fleeLit: false,
  };
}

export function updateAI(w, t, dt) {
  const ty = t.type, b = t.brain, tgt = w.targetOf(t);
  b.think -= dt;
  if (w.aiTick !== w.time) { w.aiTick = w.time; w.aiPlans = 0; }
  if (b.think <= 0 && w.aiPlans < 2) {
    w.aiPlans++;
    b.think = (ty.think + w.rng() * 0.06) * (t.live >= ty.max ? 2 : 1) / ty.wits;
    const calm = w.time < ty.grace;
    b.plan = tgt && !calm && ty.max ? planShot(w, t, tgt) : null;
    if (ty.speed) watch(w, t);
  }
  b.idle = (b.plan && b.plan.ok) || !tgt ? 0 : b.idle + dt;
  if (!(b.plan && b.plan.ok) && boom(w, t, dt)) b.idle = 0;
  else aim(w, t, tgt, dt);
  if (ty.mines && tgt && t !== w.player) lay(w, t, tgt, dt);
  if (ty.speed) { mines(w, t); roam(w, t, tgt, dt); }
}

function aim(w, t, tgt, dt) {
  const ty = t.type, b = t.brain, p = b.plan;
  if (!p) {
    if (!tgt) return;
    b.sweep += dt;
    const a = Math.atan2(tgt.y - t.y, tgt.x - t.x) + Math.sin(b.sweep * 0.8 + t.id) * 0.35;
    t.turret = turnTo(t.turret, a, ty.turret * 0.8 * dt);
    return;
  }
  t.turret = turnTo(t.turret, p.ang, ty.turret * dt);
  if (t.cool > 0 || t.live >= ty.max || !b.F || !tgt) return;
  const g = (w.rng() + w.rng() - w.rng() - w.rng()) * 0.7, a = t.turret + g * ty.err;
  const segs = w.trace(t.x, t.y, a, ty.gun.bounces, 4000, ty.gun.r);
  if (segs[0].d < MUZZLE + 2) return;
  b.F.shift = w.time - b.F.time;
  rate(segs, b.F, ty.gun, tgt, null);
  if (O.raw >= FIRE + (1 - ty.wits) * 0.35 && clear(w, t, segs, ty.gun, tgt) && w.fire(t, a)) {
    t.cool += w.rng() * 0.05;
    b.think = 0;
  }
}

function posAt(pcs, u) {
  let pc = pcs[0];
  for (const q of pcs) if (q.t0 <= u) pc = q;
  return { x: pc.x + pc.vx * (u - pc.t0), y: pc.y + pc.vy * (u - pc.t0) };
}

function futures(w, tgt) {
  const sp = tgt.type.speed, v = Math.hypot(tgt.vx, tgt.vy), F = { time: w.time, shift: 0, reach: Math.max(sp, v), list: [] };
  const run = (pcs, x, y, ux, uy, s, t0) => {
    if (s < 1) { pcs.push({ t0, x, y, vx: 0, vy: 0 }); return; }
    const h = w.cast(x, y, ux, uy, s * 4, tgt.r), D = h ? Math.max(0, h.t - 1) : s * 4;
    pcs.push({ t0, x, y, vx: ux * s, vy: uy * s }, { t0: t0 + D / s, x: x + ux * D, y: y + uy * D, vx: 0, vy: 0 });
  };
  if (!sp) { F.list.push({ wt: 1, p: [{ t0: 0, x: tgt.x, y: tgt.y, vx: 0, vy: 0 }] }); return F; }
  const moving = v > 8, ux = moving ? tgt.vx / v : Math.cos(tgt.hull), uy = moving ? tgt.vy / v : Math.sin(tgt.hull);
  const head = [];
  run(head, tgt.x, tgt.y, ux, uy, moving ? v : 0, 0);
  const at = posAt(head, REACT), cut = head.filter((q) => q.t0 < REACT);
  const branch = (wt, dx, dy, s) => { const pcs = cut.slice(); run(pcs, at.x, at.y, dx, dy, s, REACT); F.list.push({ wt, p: pcs }); };
  if (moving) F.list.push({ wt: 0.32, p: head });
  branch(moving ? 0.2 : 0.4, 0, 0, 0);
  if (!moving) branch(0.15, ux, uy, sp);
  branch(moving ? 0.16 : 0.15, -ux, -uy, sp);
  branch(moving ? 0.16 : 0.15, -uy, ux, sp);
  branch(moving ? 0.16 : 0.15, uy, -ux, sp);
  return F;
}

function gap(s, spd, pcs, shift) {
  const a0 = s.len / spd + shift, a1 = (s.len + s.d) / spd + shift;
  let best = Infinity;
  for (let i = 0; i < pcs.length; i++) {
    const pc = pcs[i], u0 = Math.max(a0, pc.t0), u1 = Math.min(a1, i + 1 < pcs.length ? pcs[i + 1].t0 : Infinity);
    if (u0 > u1) continue;
    const bd = spd * (u0 - shift) - s.len, e = u0 - pc.t0;
    const rx = s.x + s.dx * bd - pc.x - pc.vx * e, ry = s.y + s.dy * bd - pc.y - pc.vy * e;
    const vx = s.dx * spd - pc.vx, vy = s.dy * spd - pc.vy, vv = vx * vx + vy * vy;
    const k = vv > 0 ? Math.max(0, Math.min(u1 - u0, -(rx * vx + ry * vy) / vv)) : 0;
    const d = Math.hypot(rx + vx * k, ry + vy * k);
    if (d < best) { best = d; gapT = u0 + k; }
  }
  return best;
}

function rate(segs, F, wp, tgt, cover) {
  const R = tgt.r + wp.r - 3, n = segs.length;
  O.raw = O.res = O.near = 0; O.T = 9;
  let live = 0, lo = Infinity;
  for (let k = 0; k < n; k++) {
    const s = segs[k], q = Math.max(0, Math.min(s.d, (tgt.x - s.x) * s.dx + (tgt.y - s.y) * s.dy));
    const d = Math.hypot(s.x + s.dx * q - tgt.x, s.y + s.dy * q - tgt.y) - F.reach * ((s.len + s.d) / wp.speed + F.shift);
    s.lb = d;
    if (d < lo) lo = d;
    if (d < R) live++;
  }
  if (!live) { O.near = Math.max(0, 1 - Math.max(0, lo - R) / 160); return; }
  let ts = 0;
  for (let h = 0; h < F.list.length; h++) {
    const H = F.list[h];
    let dmin = Infinity, th = -1;
    for (let k = 0; k < n; k++) {
      const s = segs[k];
      if (s.lb >= R) { if (s.lb < dmin) dmin = s.lb; continue; }
      const d = gap(s, wp.speed, H.p, F.shift);
      if (d < dmin) dmin = d;
      if (d < R) { th = gapT; break; }
    }
    if (th >= 0) { O.raw += H.wt; O.res += H.wt * (cover && cover[h] ? 0.25 : 1); ts += H.wt * th; }
    O.near += H.wt * Math.max(0, 1 - Math.max(0, dmin - R) / 160);
  }
  if (O.raw) O.T = ts / O.raw;
}

function covered(w, t, F, tgt) {
  const c = F.list.map(() => false);
  for (const b of w.bullets) {
    if (!b.alive || b.team !== t.team) continue;
    const segs = w.trace(b.x, b.y, Math.atan2(b.dy, b.dx), b.bounces, b.speed * AHEAD, b.r), R = tgt.r + b.r - 3;
    for (let h = 0; h < c.length; h++) {
      if (!c[h]) for (const s of segs) if (gap(s, b.speed, F.list[h].p, F.shift) < R) { c[h] = true; break; }
    }
  }
  return c;
}

function score(w, t, ang, F, wp, tgt, cover) {
  const segs = w.trace(t.x, t.y, ang, wp.bounces, wp.speed * AHEAD, wp.r);
  if (segs[0].d < MUZZLE + 2) { O.raw = O.near = 0; return -Infinity; }
  rate(segs, F, wp, tgt, cover);
  if (O.raw < FIRE + (1 - t.type.wits) * 0.35) return -Infinity;
  const last = segs[segs.length - 1], life = (last.len + last.d) / wp.speed;
  return O.res + O.raw * 0.25 - O.T * 0.03 - (t.type.max === 1 ? life * 0.05 : 0);
}

function planShot(w, t, tgt) {
  const ty = t.type, wp = ty.gun, F = t.brain.F = futures(w, tgt), cover = covered(w, t, F, tgt), step = TAU / M;
  const val = new Float64Array(M);
  let pre = Math.atan2(tgt.y - t.y, tgt.x - t.x), preV = 0;
  for (let i = 0; i < M; i++) {
    val[i] = score(w, t, i * step, F, wp, tgt, cover);
    if (O.near > preV) { preV = O.near; pre = i * step; }
  }
  const peaks = [];
  for (let i = 0; i < M; i++) {
    const v = val[i];
    if (v > -Infinity && v >= val[(i + M - 1) % M] && v >= val[(i + 1) % M]) peaks.push(i);
  }
  peaks.sort((a, b) => val[b] - val[a]);
  let best = null, bv = -Infinity;
  for (const i of peaks.slice(0, 4)) {
    const fs = [];
    for (let k = -FINE; k <= FINE; k++) fs.push(score(w, t, (i + k / FINE) * step, F, wp, tgt, cover));
    let top = -Infinity, at = FINE;
    fs.forEach((v, k) => { if (v > top) { top = v; at = k; } });
    let lo = at, hi = at;
    while (lo > 0 && fs[lo - 1] >= top - 0.02) lo--;
    while (hi < fs.length - 1 && fs[hi + 1] >= top - 0.02) hi++;
    const ang = (i + ((lo + hi) / 2 - FINE) / FINE) * step;
    if (top <= bv) continue;
    if (!clear(w, t, w.trace(t.x, t.y, ang, wp.bounces, 4000, wp.r), wp, tgt)) continue;
    bv = top; best = ang;
  }
  return best === null ? { ang: pre, ok: false } : { ang: best, ok: true };
}

function clear(w, t, segs, wp, tgt) {
  for (let k = 0; k < segs.length; k++) {
    const s = segs[k];
    for (const o of w.tanks) {
      if (!w.friendlyFire || !o.alive || o === tgt || o.team !== t.team || (o === t && k === 0)) continue;
      const near = (T) => {
        const ox = o.x + o.vx * T, oy = o.y + o.vy * T;
        const q = Math.max(0, Math.min(s.d, (ox - s.x) * s.dx + (oy - s.y) * s.dy));
        return [Math.hypot(s.x + s.dx * q - ox, s.y + s.dy * q - oy), (s.len + q) / wp.speed];
      };
      if (near(0)[0] < o.r + wp.r + 12) return false;
      let T = s.len / wp.speed, d = 0;
      for (let i = 0; i < 3; i++) [d, T] = near(T);
      if (d < o.r + wp.r + 12 + Math.min(T, 2.5) * o.type.speed * 0.35) return false;
      for (const p of (o.brain && o.brain.path || []).slice(0, 2)) {
        const q = Math.max(0, Math.min(s.d, (p.x - s.x) * s.dx + (p.y - s.y) * s.dy));
        if (Math.hypot(s.x + s.dx * q - p.x, s.y + s.dy * q - p.y) < o.r + wp.r + 10) return false;
      }
    }
    for (const m of w.mines) {
      const q = Math.max(0, Math.min(s.d, (m.x - s.x) * s.dx + (m.y - s.y) * s.dy));
      if (Math.hypot(s.x + s.dx * q - m.x, s.y + s.dy * q - m.y) > wp.r + MINE_HIT + 3) continue;
      if (w.tanks.some((o) => o.alive && o.team === t.team && Math.hypot(o.x - m.x, o.y - m.y) < BLAST_R + 16)) return false;
    }
  }
  return true;
}

function watch(w, t) {
  const b = t.brain;
  if (b.flee > w.time && w.mines.some((m) => Math.hypot(m.x - t.x, m.y - t.y) < reach(t, m))) return;
  const segs = [], hit = t.r + 14;
  for (const s of w.bullets) {
    if (!s.alive || (!w.friendlyFire && s.team === t.team)) continue;
    const look = s.speed * 0.9;
    if (Math.hypot(t.x - s.x, t.y - s.y) > look + hit + 60) continue;
    w.trace(s.x, s.y, Math.atan2(s.dy, s.dx), s.bounces, look, s.r).forEach((g, k) => {
      if (k || s.owner !== t || s.bounced) segs.push({ g, s });
    });
  }
  if (!segs.length) { b.dodge = null; return; }
  const prof = (h, g) => { const a = h - Math.atan2(g.dy, g.dx); return HALF * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))); };
  const sp = t.type.speed, room = (pcs, h) => {
    let m = Infinity;
    for (const { g, s } of segs) m = Math.min(m, gap(g, s.speed, pcs, 0) - s.r - prof(h, g));
    const e = pcs[pcs.length - 1];
    for (const mn of w.mines) {
      const R = mn.fuse >= 0 ? BLAST_R + t.r * 0.4 + 4 : reach(t, mn);
      if (mn.fuse < 0 && Math.hypot(t.x - mn.x, t.y - mn.y) < R) continue;
      m = Math.min(m, Math.hypot(e.x - mn.x, e.y - mn.y) - R);
    }
    return m;
  };
  const path = (ux, uy) => {
    if (!ux && !uy) return [{ t0: 0, x: t.x, y: t.y, vx: 0, vy: 0 }];
    const h = w.cast(t.x, t.y, ux, uy, sp, t.r), D = h ? Math.max(0, h.t - 1) : sp;
    return [{ t0: 0, x: t.x, y: t.y, vx: ux * sp, vy: uy * sp }, { t0: D / sp, x: t.x + ux * D, y: t.y + uy * D, vx: 0, vy: 0 }];
  };
  const goal = b.path[0], gx = goal ? goal.x - t.x : 0, gy = goal ? goal.y - t.y : 0, gl = Math.hypot(gx, gy) || 1;
  const now = room(goal && gl > 6 ? path(gx / gl, gy / gl) : path(0, 0), goal && gl > 6 ? Math.atan2(gy, gx) : t.hull);
  if (now > 12) { b.dodge = null; return; }
  if (!segs.some(({ s }) => s.owner === t) && w.rng() > t.type.dodge) { b.dodge = { x: 0, y: 0, left: 0.3, idle: true }; return; }
  let bx = 0, by = 0, bs = room(path(0, 0), t.hull) - 6;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU, ux = Math.cos(a), uy = Math.sin(a);
    const sc = Math.min(room(path(ux, uy), a), 40) + ((ux * gx + uy * gy) / gl) * 3;
    if (sc > bs) { bs = sc; bx = ux; by = uy; }
  }
  b.dodge = { x: bx, y: by, left: 0.25 };
  if (b.flee <= w.time) b.repath = 0;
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
  const crate = nearCrate(w, t.x, t.y);
  let want = ty.layer ? 0.4 : 0.04;
  if (walls >= 2) want += 0.35;
  if (crate) want += ty.layer ? 0.5 : 0.2;
  if (d <= 5) want += 0.3;
  if (b.dodge && !b.dodge.idle) want += 0.25;
  if (d >= 4 && d <= 8 && !w.sees(t.x, t.y, tgt.x, tgt.y)) want += 0.15;
  if (w.rng() >= want || incoming(w, t.x, t.y)) return;
  const out = escape(w, t, { x: t.x, y: t.y }, true);
  if (!out || out.len > ty.speed * (ty.layer ? 3 : 2)) return;
  if (w.dropMine(t)) { b.mineCool = ty.layer ? 0.8 : 1.2; flee(w, t, out, 0.5, false, b.dodge && !b.dodge.idle); }
}

function nearCrate(w, x, y) {
  for (const i of w.crates) { const c = w.center(i); if (Math.hypot(c.x - x, c.y - y) < BLAST_R) return true; }
  return false;
}

function incoming(w, x, y) {
  for (const s of w.bullets) {
    if (!s.alive || Math.hypot(s.x - x, s.y - y) > s.speed * 1.5 + 60) continue;
    const segs = w.trace(s.x, s.y, Math.atan2(s.dy, s.dx), s.bounces, s.speed * 1.5, s.r);
    for (let k = 0; k < segs.length; k++) {
      const g = segs[k];
      if (!k && (x - g.x) * g.dx + (y - g.y) * g.dy <= 0) continue;
      if (segDist(g.x, g.y, g.dx, g.dy, g.d, x, y) < MINE_HIT + s.r + 6) return true;
    }
  }
  return false;
}

function segDist(x0, y0, ux, uy, len, px, py) {
  const q = Math.max(0, Math.min(len, (px - x0) * ux + (py - y0) * uy));
  return Math.hypot(x0 + ux * q - px, y0 + uy * q - py);
}

function reach(t, m) {
  return m.fuse >= 0 || m.team === t.team ? BLAST_R + 20 : CELL * 2;
}

function hazard(t, list) {
  const block = new Uint8Array(COLS * ROWS);
  for (const m of list) {
    const R = reach(t, m), c0 = Math.max(0, Math.floor((m.x - R) / CELL)), c1 = Math.min(COLS - 1, Math.floor((m.x + R) / CELL));
    const r0 = Math.max(0, Math.floor((m.y - R) / CELL)), r1 = Math.min(ROWS - 1, Math.floor((m.y + R) / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (Math.hypot((c + 0.5) * CELL - m.x, (r + 0.5) * CELL - m.y) < R) block[r * COLS + c] = 1;
    }
  }
  return block;
}

function mines(w, t) {
  const b = t.brain;
  if (b.fleeTry > w.time) return;
  const lit = w.mines.some((m) => m.fuse >= 0 && Math.hypot(m.x - t.x, m.y - t.y) < BLAST_R + 20);
  if (b.flee > w.time && b.path.length && (b.fleeLit || !lit) && !blocked(w, t)) return;
  if (!lit && !w.mines.some((m) => Math.hypot(m.x - t.x, m.y - t.y) < reach(t, m))) return;
  const out = escape(w, t, null, true) || escape(w, t);
  if (!out) { b.fleeTry = w.time + 0.3; return; }
  flee(w, t, out, 0.1, lit);
}

function blocked(w, t) {
  const p = t.brain.path, e = p[p.length - 1];
  if (hazard(t, w.mines)[w.cellOf(e.x, e.y)]) return true;
  const other = hazard(t, w.mines.filter((m) => Math.hypot(m.x - t.x, m.y - t.y) >= reach(t, m)));
  return p.some((q) => other[w.cellOf(q.x, q.y)]);
}

function chainOf(w, m) {
  const out = [m];
  for (let k = 0; k < out.length; k++) for (const o of w.mines) if (!out.includes(o) && Math.hypot(o.x - out[k].x, o.y - out[k].y) < BLAST_R) out.push(o);
  return out;
}

function boom(w, t, dt) {
  const ty = t.type, r = ty.gun.r;
  if (!ty.max || !w.crates.size) return false;
  let best = null, bd = CELL * 9;
  for (const m of w.mines) {
    if (m.team !== t.team || m.fuse >= 0) continue;
    const d = Math.hypot(m.x - t.x, m.y - t.y);
    if (d < BLAST_R + 30 || d > bd || !w.sees(t.x, t.y, m.x, m.y, r) || !nearCrate(w, m.x, m.y)) continue;
    const ux = (m.x - t.x) / d, uy = (m.y - t.y) / d;
    if (w.mines.some((o) => o !== m && segDist(t.x, t.y, ux, uy, d, o.x, o.y) < MINE_HIT + r + 6)) continue;
    if (w.friendlyFire && w.tanks.some((o) => o.alive && o !== t && o.team === t.team && segDist(t.x, t.y, ux, uy, d, o.x, o.y) < o.r + r + 8)) continue;
    const chain = chainOf(w, m);
    if (w.tanks.some((o) => o.alive && o.team === t.team && chain.some((c) => Math.hypot(o.x - c.x, o.y - c.y) < BLAST_R + 24))) continue;
    best = m; bd = d;
  }
  if (!best) return false;
  const a = Math.atan2(best.y - t.y, best.x - t.x);
  t.turret = turnTo(t.turret, a, ty.turret * dt);
  const sent = w.bullets.some((s) => s.alive && s.owner === t && segDist(s.x, s.y, s.dx, s.dy, bd, best.x, best.y) < MINE_HIT + s.r);
  if (!sent && t.cool <= 0 && t.live < ty.max && Math.abs(wrap(a - t.turret)) < 0.03) w.fire(t, t.turret);
  return true;
}

function escape(w, t, extra, strict = false) {
  const N = COLS * ROWS, list = extra ? [...w.mines, { ...extra, team: t.team, fuse: -1 }] : w.mines;
  const block = hazard(t, list), other = hazard(t, list.filter((m) => Math.hypot(m.x - t.x, m.y - t.y) >= reach(t, m)));
  const cost = new Float32Array(N).fill(Infinity), from = new Int16Array(N).fill(-1), done = new Uint8Array(N);
  for (const m of w.mines) done[w.cellOf(m.x, m.y)] = 1;
  const start = w.cellOf(Math.max(0, Math.min(COLS * CELL - 1, t.x)), Math.max(0, Math.min(ROWS * CELL - 1, t.y)));
  cost[start] = 0; done[start] = 0;
  let at = -1;
  for (;;) {
    let i = -1;
    for (let j = 0; j < N; j++) if (!done[j] && cost[j] < Infinity && (i < 0 || cost[j] < cost[i])) i = j;
    if (i < 0) break;
    if (!block[i]) { at = i; break; }
    done[i] = 1;
    const c = i % COLS, r = (i - c) / COLS;
    for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) {
      if ((!a && !d) || !w.open(c + a, r + d) || (a && d && (!w.open(c + a, r) || !w.open(c, r + d)))) continue;
      const j = (r + d) * COLS + c + a, v = cost[i] + (a && d ? 1.4 : 1) + (other[j] ? (strict ? Infinity : 8) : 0);
      if (!done[j] && v < cost[j]) { cost[j] = v; from[j] = i; }
    }
  }
  if (at < 0) return null;
  const path = [];
  for (let i = at; i >= 0 && from[i] >= 0; i = from[i]) path.unshift(w.center(i));
  if (!path.length && list.some((m) => Math.hypot(m.x - t.x, m.y - t.y) < reach(t, m))) path.push(w.center(start));
  let len = 0, x = t.x, y = t.y;
  for (const p of path) { len += Math.hypot(p.x - x, p.y - y); x = p.x; y = p.y; }
  return { path, len };
}

function flee(w, t, out, extra, lit, keep = false) {
  const b = t.brain;
  b.fleeLit = lit;
  b.path = out.path;
  b.repath = out.len / t.type.speed + extra;
  b.flee = w.time + b.repath;
  if (!keep) b.dodge = null;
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
  if (d < 6) { b.path.shift(); return; }
  const slow = b.path.length === 1 ? Math.min(1, d / 30) : 1;
  w.drive(t, (dx / d) * slow, (dy / d) * slow, dt);
  b.stuck = Math.hypot(t.vx, t.vy) < t.type.speed * 0.2 ? b.stuck + dt : 0;
  if (b.stuck > 0.5) { b.stuck = 0; b.repath = 0; b.path = []; }
}

function route(w, t, tgt) {
  const ty = t.type, b = t.brain, hunt = t === w.player ? 0 : Math.min(1, Math.max(0, b.idle - 1.5 / ty.wits) / 4);
  b.repath = (1.4 + w.rng() * 1.8) * (1 - hunt * 0.5);
  b.path = [];
  if (!tgt) return;
  const f = w.bfs(t.x, t.y, hazard(t, w.mines));
  if (f.cells.length < 2) return;
  const pf = w.fieldTo(tgt).dist, near = f.cells.filter((i) => f.dist[i] > 0 && f.dist[i] <= 6);
  if (!near.length) return;
  const keep = ty.keep - (ty.keep - 2.5) * hunt, pals = w.tanks.filter((o) => o !== t && o.alive && o.team === t.team);
  let best = -1, bs = -Infinity;
  for (let k = 0; k < 16; k++) {
    const i = near[Math.floor(w.rng() * near.length)];
    const { x, y } = w.center(i);
    const e = Math.hypot(tgt.x - x, tgt.y - y), d = pf[i] >= 0 ? pf[i] : e / CELL;
    let s = -Math.abs(d - keep) + w.rng() * ty.wander * (1 - hunt * 0.6);
    if (w.sees(x, y, tgt.x, tgt.y, 4)) s += ty.los + hunt * 5;
    if (e < CELL * 3) s -= 5;
    for (const o of w.tanks) if (o !== t && o.alive && o.team === t.team && Math.hypot(o.x - x, o.y - y) < CELL * 2.5) s -= 2;
    const a = Math.atan2(y - tgt.y, x - tgt.x);
    for (const o of pals) {
      if (Math.abs(wrap(Math.atan2(o.y - tgt.y, o.x - tgt.x) - a)) < 0.5) s -= 0.6 + 1.2 * hunt;
      const lx = tgt.x - o.x, ly = tgt.y - o.y, ll = Math.hypot(lx, ly) || 1, q = ((x - o.x) * lx + (y - o.y) * ly) / ll;
      if (q > 0 && q < ll && Math.abs((x - o.x) * ly - (y - o.y) * lx) / ll < 30) s -= 3;
    }
    for (const m of w.mines) if (Math.hypot(m.x - x, m.y - y) < BLAST_R + 30) s -= 9;
    if (s > bs) { bs = s; best = i; }
  }
  for (let i = best; i >= 0 && f.from[i] >= 0; i = f.from[i]) {
    b.path.unshift(w.center(i));
  }
}
