import { Room } from './room.js';
import { STEP, CELL, COLS } from './config.js';
import { clamp } from './util.js';

export const PROTO = 1;
const SNAP = 1 / 20, ROOM_EVERY = 2, AFTER = 6, SILENT = 10, GRACE = 30;
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;

const bulletCode = (b, at) => ['f', b.id, b.owner.id, b.x, b.y, b.dx, b.dy, b.speed, b.r, b.bounces, b.look, b.seq || 0, r3(at), b.bounced ? 1 : 0];

function crosses(w, b, i) {
  const pad = b.r + 2, x0 = (i % COLS) * CELL - pad, y0 = Math.floor(i / COLS) * CELL - pad, x1 = x0 + CELL + pad * 2, y1 = y0 + CELL + pad * 2;
  for (const s of w.trace(b.x, b.y, Math.atan2(b.dy, b.dx), b.bounces, b.speed * 0.7, b.r)) {
    let t0 = 0, t1 = s.d;
    for (const [p, d, lo, hi] of [[s.x, s.dx, x0, x1], [s.y, s.dy, y0, y1]]) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) t1 = -1; continue; }
      let a = (lo - p) / d, c = (hi - p) / d;
      if (a > c) [a, c] = [c, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    }
    if (t0 <= t1) return true;
  }
  return false;
}

export class Server {
  constructor({ code, net = 'host', kind = 'versus', now, send, rng = Math.random }) {
    this.room = new Room(code, { net, kind });
    this.now = now;
    this.send = send;
    this.rng = rng;
    this.links = new Map();
    this.match = null;
    this.wid = 0;
    this.simT = 0;
    this.pending = [];
    this.away = new Set();
    this.left = new Map();
    this.keys = new Map();
    this.dirty = true;
    this.roomAt = -Infinity;
    this.endAt = 0;
  }

  get code() { return this.room.state.code; }

  connect(cid, opt = {}) {
    this.links.set(cid, { cid, id: null, rtt: 0, every: opt.every ?? SNAP, nextSnap: 0, ack: -1, seen: this.now() });
  }

  disconnect(cid, quit = false) {
    const L = this.links.get(cid);
    if (!L) return;
    this.links.delete(cid);
    if (L.id) this.gone(L.id, quit);
  }

  gone(id, quit) {
    const s = this.room.state, seat = this.room.find(id);
    if (!seat) return;
    if (this.match && !this.match.over && seat.list === s.slots) {
      this.match.setAway(id, true);
      this.away.add(id);
      if (s.host === id) {
        const next = this.room.people().find((p) => p.id !== id && this.linkOf(p.id));
        if (next) { s.host = next.id; this.room.fitStart(); }
      }
    } else if (quit) this.room.apply(id, { type: 'leave' });
    else this.left.set(id, this.now() + GRACE);
    this.dirty = true;
  }

  linkOf(id) {
    for (const L of this.links.values()) if (L.id === id) return L;
    return null;
  }

  out(cids, msg, fast = false) { if (cids.length) this.send(cids, msg, fast); }

  broadcast(msg, fast = false) { this.out([...this.links.values()].filter((L) => L.id).map((L) => L.cid), msg, fast); }

  receive(cid, msg) {
    const L = this.links.get(cid);
    if (!L || !msg || typeof msg !== 'object') return;
    L.seen = this.now();
    if (msg.t === 'hello') return this.hello(L, msg);
    if (!L.id) return;
    switch (msg.t) {
      case 'ping':
        if (Number.isFinite(msg.rtt)) L.rtt = clamp(msg.rtt, 0, 5);
        this.out([cid], { t: 'pong', c: msg.c, h: this.now() }, true);
        break;
      case 'act': this.act(L.id, msg.a); break;
      case 'in':
        if (this.match && msg.w === this.wid) { this.match.report(L.id, msg); this.drainWorld(this.match.world, this.simT); }
        break;
      case 'sync':
        if (this.match) { this.flush(); L.ack = -1; this.out([cid], this.worldMsg()); }
        break;
      case 'leave': this.disconnect(cid, !msg.soft); break;
    }
  }

  hello(L, msg) {
    const id = typeof msg.id === 'string' ? msg.id.slice(0, 40) : '', key = typeof msg.key === 'string' ? msg.key.slice(0, 40) : '';
    if (msg.proto !== PROTO) return this.out([L.cid], { t: 'bye', why: 'version' });
    const me = this.links.get('L');
    if (!id || id.startsWith('bot-') || (L.cid !== 'L' && me && me.id === id) || (this.keys.has(id) && this.keys.get(id) !== key)) return this.out([L.cid], { t: 'bye', why: 'id' });
    this.keys.set(id, key);
    const old = this.linkOf(id);
    if (old && old !== L) { this.out([old.cid], { t: 'bye', why: 'replaced' }); this.links.delete(old.cid); }
    if (this.match) this.flush();
    this.left.delete(id);
    if (this.room.find(id)) {
      if (this.match && this.away.has(id)) { this.match.setAway(id, false); this.away.delete(id); }
    } else if (!this.room.apply(id, { type: 'join', name: msg.name, reach: msg.reach })) return this.out([L.cid], { t: 'bye', why: 'full' });
    L.id = id;
    L.ack = -1;
    this.out([L.cid], { t: 'welcome' });
    this.dirty = true;
    if (this.match) this.out([L.cid], this.worldMsg());
  }

  act(id, a) {
    if (!a || typeof a !== 'object' || a.type === 'join' || a.type === 'leave') return;
    if (a.type === 'pause') return this.pause(id, !!a.on);
    if (!this.room.apply(id, a)) return;
    this.dirty = true;
    if (a.type === 'start') this.begin();
    if (a.type === 'end') this.stop();
  }

  pause(id, on) {
    const m = this.match, seat = this.room.find(id);
    if (!m || m.mode !== 'coop' || m.over || !seat || seat.list !== this.room.state.slots) return;
    if (on === !!m.paused) return;
    m.paused = on ? id : null;
    this.dirty = true;
  }

  begin() {
    this.cfg = this.room.coop ? null : { ...this.room.state.tank };
    this.match = this.room.createMatch(null, { rng: this.rng, net: true });
    this.away = new Set();
    for (const id of this.left.keys()) if (this.room.find(id)?.list === this.room.state.slots) { this.match.setAway(id, true); this.away.add(id); }
    this.left.clear();
    this.simT = this.now();
    this.endAt = 0;
    this.pending = [];
    this.newWorld();
  }

  newWorld() {
    this.wid++;
    for (const L of this.links.values()) { L.nextSnap = 0; L.ack = -1; }
    this.broadcast(this.worldMsg());
  }

  stop() {
    if (!this.match) return;
    this.match = null;
    this.endAt = 0;
    for (const id of this.away) if (!this.linkOf(id)) this.room.apply(id, { type: 'leave' });
    this.away = new Set();
    if (this.room.state.phase !== 'lobby') this.room.finish();
    this.dirty = true;
  }

  worldMsg() {
    const m = this.match, w = m.world, at = this.simT;
    return {
      t: 'world', wid: this.wid, kind: this.room.state.kind, arena: m.arena.id, level: m.level, mode: m.mode, rules: m.rules, tank: this.cfg,
      roster: m.roster.map(({ id, name, team, bot }) => ({ id, name, team, bot: !!bot })),
      held: m.held && m.decided ? (m.decided.home ? { fail: true, level: m.level, next: m.decided.next } : { clear: true, level: m.level, time: r1(m.decided.time) }) : null,
      over: m.over ? { winner: m.winner, score: [...m.score], stats: [...m.players.values()].map((p) => [p.id, p.kills, p.deaths]) } : null,
      time: w.time, at, clock: m.clock, score: [...m.score], round: m.round, overtime: m.overtime,
      crates: [...w.crates],
      tanks: w.tanks.map((t) => [t.id, t.x, t.y, t.hull, t.turret, t.alive ? 1 : 0, t.epoch, t.shield]),
      bullets: w.bullets.filter((b) => b.alive).map((b) => bulletCode(b, at)),
      mines: w.mines.filter((x) => x.alive).map((x) => [x.id, x.owner.id, x.x, x.y, x.age, x.fuse]),
    };
  }

  encode(ev, at) {
    const w = this.match.world;
    switch (ev.e) {
      case 'fire': return bulletCode(ev.b, at);
      case 'end': case 'pop': return ['x', ev.id, ev.e, r1(ev.x), r1(ev.y)];
      case 'clash': return ['K', ev.a, ev.b, r1(ev.x), r1(ev.y)];
      case 'blocked': return ['b', ev.tank.id, r1(ev.x), r1(ev.y)];
      case 'mine': { const m = w.mines.find((x) => x.id === ev.id); return ['m', ev.id, ev.tank.id, ev.x, ev.y, (m && m.seq) || 0, r3(at)]; }
      case 'fuse': return ['u', ev.id, ev.t, r3(at), ev.chain ? 1 : 0];
      case 'blast': return ['B', ev.id, r1(ev.x), r1(ev.y), ev.r];
      case 'kill': return ['k', ev.tank.id, ev.by ? ev.by.id : 0, r1(ev.x), r1(ev.y)];
      case 'crateBreak': return ['c', ev.i];
      case 'spawn': return ['s', ev.tank.id, ev.x, ev.y, r3(ev.tank.hull), ev.tank.epoch];
      default: return null;
    }
  }

  drainWorld(w, at) {
    const broke = [];
    for (const ev of w.events) {
      if (ev.e === 'crateBreak') broke.push(ev.i);
      const c = this.encode(ev, at);
      if (c) this.pending.push(c);
    }
    w.events.length = 0;
    for (const i of broke) for (const b of w.bullets) if (b.alive && crosses(w, b, i)) this.pending.push(['F', ...bulletCode(b, at).slice(1)]);
  }

  drainMatch() {
    const m = this.match;
    for (const ev of m.events) {
      if (ev.e === 'round') this.pending.push(['R', ev.round, ev.win, ...ev.score]);
      else if (ev.e === 'overtime') this.pending.push(['V']);
      else if (ev.e === 'clear') { this.pending.push(['L', ev.level, r1(ev.time)]); this.room.reached(ev.level + 1); this.dirty = true; }
      else if (ev.e === 'fail') this.pending.push(['X', ev.level, ev.next]);
      else if (ev.e === 'over') this.pending.push(['O', ev.winner, ...ev.score, [...m.players.values()].map((p) => [p.id, p.kills, p.deaths])]);
    }
    m.events.length = 0;
  }

  ackOf(id) {
    const t = this.match && this.match.tankOf(id);
    if (!t) return -1;
    return t.queued ? Math.min(t.ack, t.queued.seq - 1) : t.ack;
  }

  flush() {
    const list = this.pending;
    this.pending = [];
    for (const L of this.links.values()) {
      if (!L.id) continue;
      const k = this.ackOf(L.id);
      if (!list.length && k === L.ack) continue;
      L.ack = k;
      this.out([L.cid], { t: 'ev', wid: this.wid, l: list, k });
    }
  }

  snap() {
    const m = this.match, w = m.world;
    return {
      t: 's', wid: this.wid, h: r3(this.simT), c: r3(m.clock), sc: m.score, r: m.round,
      T: w.tanks.filter((t) => t.alive).map((t) => [t.id, r1(t.x), r1(t.y), r2(t.hull), r2(t.turret), Math.round(t.vx), Math.round(t.vy), t.epoch, t.shield > 0 ? 1 : 0]),
    };
  }

  tick() {
    const now = this.now(), m = this.match;
    for (const L of [...this.links.values()]) if (L.cid !== 'L' && now - L.seen > SILENT) { this.out([L.cid], { t: 'bye', why: 'timeout' }); this.disconnect(L.cid); }
    for (const [id, at] of this.left) if (now >= at) { this.left.delete(id); if (!this.linkOf(id)) { this.room.apply(id, { type: 'leave' }); this.dirty = true; } }
    if (m) {
      let n = 0;
      if (m.paused) this.simT = now;
      while (!m.over && !m.paused && this.simT + STEP <= now && n < 240) {
        const w = m.world;
        m.step(STEP);
        this.simT += STEP;
        n++;
        this.drainWorld(w, this.simT);
        this.drainMatch();
        if (m.world !== w) { this.flush(); this.newWorld(); }
      }
      if (n >= 240 || m.over) this.simT = Math.max(this.simT, now - STEP);
      this.flush();
      if (m.home != null) {
        this.room.state.start = m.home;
        this.room.fitStart();
        this.stop();
      } else {
        if (m.over && !this.endAt) this.endAt = now + AFTER;
        if (!m.over) {
          let s = null;
          for (const L of this.links.values()) {
            if (!L.id || now < L.nextSnap) continue;
            L.nextSnap = now + L.every;
            this.out([L.cid], s || (s = this.snap()), true);
          }
        }
        if (this.endAt && now >= this.endAt) this.stop();
      }
    }
    if (this.dirty || now - this.roomAt > ROOM_EVERY) {
      this.dirty = false;
      this.roomAt = now;
      const ping = {};
      for (const L of this.links.values()) if (L.id) ping[L.id] = Math.round(L.rtt * 1000);
      this.broadcast({ t: 'room', s: this.room.state, ping, away: [...this.away, ...this.left.keys()], pause: (m && m.paused) || null });
    }
  }
}
