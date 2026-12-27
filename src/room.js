import { Match, MODES } from './match.js';
import { ARENAS, arena } from './arenas.js';
import { TANK_OPTIONS, TANK_DEFAULT } from './config.js';

export const SEATS = 5;
export const BENCH = { cloud: 10, host: 4 };
const CODE_CHARS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const makeCode = (rng = Math.random) => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(rng() * CODE_CHARS.length)]).join('');
export const validCode = (s) => typeof s === 'string' && /^[2-9A-HJKMNP-Z]{4}$/.test(s);

export class Room {
  constructor(code, opt = {}) {
    const net = opt.net === 'host' ? 'host' : 'cloud';
    this.state = {
      code, net, phase: 'lobby', host: null,
      mode: 'tdm', arena: ARENAS[0].id, ff: false, tank: { ...TANK_DEFAULT },
      slots: Array(SEATS * 2).fill(null), bench: Array(BENCH[net]).fill(null),
    };
  }

  teamOf(slot) { return slot < SEATS ? 0 : 1; }

  find(id) {
    const s = this.state;
    let i = s.slots.findIndex((p) => p && p.id === id);
    if (i >= 0) return { list: s.slots, i, p: s.slots[i] };
    i = s.bench.findIndex((p) => p && p.id === id);
    return i >= 0 ? { list: s.bench, i, p: s.bench[i] } : null;
  }

  people() { return [...this.state.slots, ...this.state.bench].filter((p) => p && !p.bot); }

  unready() { for (const p of this.state.slots) if (p && !p.bot) p.ready = false; }

  apply(id, act) {
    const s = this.state, me = this.find(id), lobby = s.phase === 'lobby', host = id === s.host;
    switch (act.type) {
      case 'join': {
        if (me) return false;
        const name = String(act.name || '玩家').trim().slice(0, 12) || '玩家';
        const count = (team) => s.slots.filter((p, i) => p && this.teamOf(i) === team).length;
        const team = count(1) < count(0) ? 1 : 0;
        const seat = lobby ? s.slots.findIndex((p, i) => !p && this.teamOf(i) === team) : -1;
        const any = lobby && seat < 0 ? s.slots.indexOf(null) : seat;
        if (any >= 0) s.slots[any] = { id, name, ready: false };
        else {
          const b = s.bench.indexOf(null);
          if (b < 0) return false;
          s.bench[b] = { id, name };
        }
        if (!s.host) s.host = id;
        return true;
      }
      case 'leave': {
        if (!me) return false;
        me.list[me.i] = null;
        if (host) s.host = (this.people()[0] || { id: null }).id;
        return true;
      }
      case 'seat': {
        if (!me || !lobby || !Number.isInteger(act.slot) || s.slots[act.slot] !== null) return false;
        s.slots[act.slot] = { id, name: me.p.name, ready: false };
        me.list[me.i] = null;
        return true;
      }
      case 'bench': {
        if (!me || !lobby || !Number.isInteger(act.slot) || s.bench[act.slot] !== null) return false;
        s.bench[act.slot] = { id, name: me.p.name };
        me.list[me.i] = null;
        return true;
      }
      case 'ready':
        if (!me || !lobby || me.list !== s.slots) return false;
        me.p.ready = !!act.on;
        return true;
      case 'bot': {
        if (!host || !lobby || !Number.isInteger(act.slot) || act.slot < 0 || act.slot >= s.slots.length) return false;
        const cur = s.slots[act.slot];
        if (act.on) {
          if (cur) return false;
          const used = new Set(s.slots.filter((p) => p && p.bot).map((p) => p.n));
          let n = 1;
          while (used.has(n)) n++;
          s.slots[act.slot] = { id: `bot-${n}`, name: `電腦 ${n}`, bot: true, n };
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
        return true;
      }
      case 'mode':
        if (!host || !lobby || !MODES[act.mode]) return false;
        s.mode = act.mode;
        this.unready();
        return true;
      case 'arena':
        if (!host || !lobby || !arena(act.arena)) return false;
        s.arena = act.arena;
        this.unready();
        return true;
      case 'ff':
        if (!host || !lobby) return false;
        s.ff = !!act.on;
        this.unready();
        return true;
      case 'tank': {
        if (!host || !lobby || !TANK_OPTIONS[act.key] || !TANK_OPTIONS[act.key].includes(act.value)) return false;
        const next = { ...s.tank, [act.key]: act.value };
        if (!next.max && !next.mines) return false;
        s.tank = next;
        this.unready();
        return true;
      }
      case 'start': {
        if (!host || !lobby) return false;
        const teams = [0, 1].map((k) => s.slots.filter((p, i) => p && this.teamOf(i) === k));
        if (teams.some((t) => !t.length)) return false;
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
    this.unready();
  }

  createMatch(localId, opt = {}) {
    const s = this.state, roster = [];
    s.slots.forEach((p, i) => { if (p) roster.push({ id: p.id, name: p.name, team: this.teamOf(i), bot: !!p.bot, local: p.id === localId, net: !p.bot && !!opt.net }); });
    return new Match(arena(s.arena), roster, { mode: s.mode, tank: { ...s.tank }, rules: { ff: s.ff }, rng: opt.rng });
  }
}
