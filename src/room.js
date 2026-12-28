import { Match, MODES, Campaign } from './match.js';
import { ARENAS, arena } from './arenas.js';
import { LEVELS, STARTS } from './levels.js';
import { TANK_OPTIONS, TANK_DEFAULT } from './config.js';

export const SEATS = 5;
const PAIR = 2;
export const BENCH = { cloud: 10, host: 4 };
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const makeCode = (rng = Math.random) => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(rng() * CODE_CHARS.length)]).join('');
export const validCode = (s) => typeof s === 'string' && /^[2-9A-HJKMNP-Z]{4}$/.test(s);

export class Room {
  constructor(code, opt = {}) {
    const net = opt.net === 'host' ? 'host' : 'cloud', coop = opt.kind === 'coop';
    this.state = coop
      ? { code, net, kind: 'coop', phase: 'lobby', host: null, start: 0, ff: true, slots: Array(PAIR).fill(null), bench: Array(BENCH[net]).fill(null) }
      : {
        code, net, kind: 'versus', phase: 'lobby', host: null,
        mode: 'tdm', arena: ARENAS[0].id, ff: false, tank: { ...TANK_DEFAULT },
        slots: Array(SEATS * 2).fill(null), bench: Array(BENCH[net]).fill(null),
      };
  }

  get coop() { return this.state.kind === 'coop'; }

  teamOf(slot) { return this.coop || slot < SEATS ? 0 : 1; }

  reached(n) { for (const p of this.state.slots) if (p && !p.bot) p.reach = Math.max(p.reach || 0, Math.min(n, LEVELS.length - 1)); }
  reachOf(id) { const f = this.find(id); return f && Number.isInteger(f.p.reach) ? f.p.reach : 0; }

  fitStart() {
    const s = this.state;
    if (this.coop && s.start > this.reachOf(s.host)) s.start = STARTS.filter((n) => n <= this.reachOf(s.host)).pop();
  }

  find(id) {
    const s = this.state;
    let i = s.slots.findIndex((p) => p && p.id === id);
    if (i >= 0) return { list: s.slots, i, p: s.slots[i] };
    i = s.bench.findIndex((p) => p && p.id === id);
    return i >= 0 ? { list: s.bench, i, p: s.bench[i] } : null;
  }

  people() { return [...this.state.slots, ...this.state.bench].filter((p) => p && !p.bot); }

  apply(id, act) {
    const s = this.state, me = this.find(id), lobby = s.phase === 'lobby', host = id === s.host;
    switch (act.type) {
      case 'join': {
        if (me) return false;
        const name = String(act.name || 'Player').trim().slice(0, 12) || 'Player';
        const reach = Number.isInteger(act.reach) ? Math.max(0, Math.min(LEVELS.length - 1, act.reach)) : 0;
        const count = (team) => s.slots.filter((p, i) => p && this.teamOf(i) === team).length;
        const team = count(1) < count(0) ? 1 : 0;
        const seat = lobby ? s.slots.findIndex((p, i) => !p && this.teamOf(i) === team) : -1;
        const any = lobby && seat < 0 ? s.slots.indexOf(null) : seat;
        if (any >= 0) s.slots[any] = { id, name, ready: false, reach };
        else {
          const b = s.bench.indexOf(null);
          if (b < 0) return false;
          s.bench[b] = { id, name, reach };
        }
        if (!s.host) s.host = id;
        this.fitStart();
        return true;
      }
      case 'leave': {
        if (!me) return false;
        me.list[me.i] = null;
        if (host) { s.host = (this.people()[0] || { id: null }).id; this.fitStart(); }
        return true;
      }
      case 'seat': {
        if (!me || !lobby || !Number.isInteger(act.slot) || s.slots[act.slot] !== null) return false;
        s.slots[act.slot] = { id, name: me.p.name, ready: false, reach: me.p.reach };
        me.list[me.i] = null;
        return true;
      }
      case 'bench': {
        if (!me || !lobby || !Number.isInteger(act.slot) || s.bench[act.slot] !== null) return false;
        s.bench[act.slot] = { id, name: me.p.name, reach: me.p.reach };
        me.list[me.i] = null;
        return true;
      }
      case 'ready':
        if (!me || !lobby || me.list !== s.slots) return false;
        me.p.ready = !!act.on;
        return true;
      case 'bot': {
        if (this.coop || !host || !lobby || !Number.isInteger(act.slot) || act.slot < 0 || act.slot >= s.slots.length) return false;
        const cur = s.slots[act.slot];
        if (act.on) {
          if (cur) return false;
          const used = new Set(s.slots.filter((p) => p && p.bot).map((p) => p.n));
          let n = 1;
          while (used.has(n)) n++;
          s.slots[act.slot] = { id: `bot-${n}`, name: `Bot ${n}`, bot: true, n };
          return true;
        }
        if (!cur || !cur.bot) return false;
        s.slots[act.slot] = null;
        return true;
      }
      case 'host': {
        const to = this.find(act.to);
        if (!host || !to || to.p.bot || act.to === id) return false;
        s.host = act.to;
        this.fitStart();
        return true;
      }
      case 'level':
        if (!this.coop || !host || !lobby || !STARTS.includes(act.level) || act.level > this.reachOf(id)) return false;
        s.start = act.level;
        return true;
      case 'mode':
        if (this.coop || !host || !lobby || !MODES[act.mode]) return false;
        s.mode = act.mode;
        return true;
      case 'arena':
        if (this.coop || !host || !lobby || !arena(act.arena)) return false;
        s.arena = act.arena;
        return true;
      case 'ff':
        if (!host || !lobby) return false;
        s.ff = !!act.on;
        return true;
      case 'tank': {
        if (this.coop || !host || !lobby || !TANK_OPTIONS[act.key] || !TANK_OPTIONS[act.key].includes(act.value)) return false;
        const next = { ...s.tank, [act.key]: act.value };
        if (!next.max && !next.mines) return false;
        s.tank = next;
        return true;
      }
      case 'start': {
        if (!host || !lobby) return false;
        if (this.coop ? s.slots.some((p) => !p || p.bot) : [0, 1].some((k) => !s.slots.some((p, i) => p && this.teamOf(i) === k))) return false;
        if (s.slots.some((p) => p && !p.bot && p.id !== id && !p.ready)) return false;
        s.phase = 'playing';
        return true;
      }
      case 'end':
        if (!host || lobby) return false;
        this.finish();
        return true;
      default: return false;
    }
  }

  finish() {
    this.state.phase = 'lobby';
    for (const p of this.state.slots) if (p && !p.bot) p.ready = false;
  }

  createMatch(localId, opt = {}) {
    const s = this.state, roster = [];
    s.slots.forEach((p, i) => { if (p) roster.push({ id: p.id, name: p.name, team: this.teamOf(i), bot: !!p.bot, local: p.id === localId, net: !p.bot && !!opt.net }); });
    if (this.coop) return new Campaign(roster, { start: s.start, rules: { ff: s.ff }, rng: opt.rng });
    return new Match(arena(s.arena), roster, { mode: s.mode, tank: { ...s.tank }, rules: { ff: s.ff }, rng: opt.rng });
  }
}
