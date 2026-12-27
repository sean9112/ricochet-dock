import { MATCH, Match } from './match.js';
import { ARENAS, arena } from './arenas.js';

export class Room {
  constructor(id) {
    this.state = { id, phase: 'lobby', host: null, arena: ARENAS[0].id, slots: Array(MATCH.size * 2).fill(null) };
  }

  teamOf(slot) { return slot < this.state.slots.length / 2 ? 0 : 1; }
  seatOf(id) { return this.state.slots.findIndex((p) => p && p.id === id); }

  apply(id, act) {
    const s = this.state, seat = this.seatOf(id), me = s.slots[seat], lobby = s.phase === 'lobby';
    switch (act.type) {
      case 'join': {
        if (me || !lobby) return false;
        const half = s.slots.length / 2, count = (t) => s.slots.filter((p, i) => p && this.teamOf(i) === t).length;
        const team = count(1) < count(0) ? 1 : 0, free = s.slots.findIndex((p, i) => !p && i >= team * half);
        if (free < 0) return false;
        s.slots[free] = { id, name: String(act.name || '玩家').slice(0, 12), ready: false };
        if (!s.host) s.host = id;
        return true;
      }
      case 'leave': {
        if (!me) return false;
        s.slots[seat] = null;
        if (s.host === id) s.host = (s.slots.find(Boolean) || { id: null }).id;
        return true;
      }
      case 'seat':
        if (!me || !lobby || !Number.isInteger(act.slot) || s.slots[act.slot] !== null) return false;
        s.slots[act.slot] = { ...me, ready: false };
        s.slots[seat] = null;
        return true;
      case 'ready':
        if (!me || !lobby) return false;
        me.ready = !!act.on;
        return true;
      case 'arena':
        if (id !== s.host || !lobby || !arena(act.arena)) return false;
        s.arena = act.arena;
        for (const p of s.slots) if (p) p.ready = false;
        return true;
      case 'start':
        if (id !== s.host || !lobby || s.slots.some((p) => p && p.id !== id && !p.ready)) return false;
        s.phase = 'playing';
        return true;
      case 'end':
        if (id !== s.host || lobby) return false;
        s.phase = 'lobby';
        for (const p of s.slots) if (p) p.ready = false;
        return true;
      default: return false;
    }
  }

  createMatch(localId, opt) {
    let bot = 0;
    const roster = this.state.slots.map((p, i) => (p
      ? { id: p.id, name: p.name, team: this.teamOf(i), bot: false, local: p.id === localId }
      : { id: `bot-${++bot}`, name: `電腦 ${bot}`, team: this.teamOf(i), bot: true, local: false }));
    return new Match(arena(this.state.arena), roster, opt);
  }
}
