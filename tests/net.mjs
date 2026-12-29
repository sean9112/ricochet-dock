import assert from 'node:assert/strict';
import { Server, PROTO } from '../src/server.js';
import { Client } from '../src/client.js';
import { SEATS } from '../src/room.js';
import { CELL, COLS } from '../src/config.js';
import { seeded } from '../src/util.js';
import { COOP } from '../src/match.js';

const FRAME = 1 / 60;

function harness({ lat = 0.05, jitter = 0.02, loss = 0, seed = 1, kind } = {}) {
  const rnd = seeded(seed);
  let T = 0;
  const queue = [];
  const later = (at, fn) => queue.push({ at, fn });
  const H = {
    get T() { return T; },
    clients: new Map(),
    lat, jitter, loss,
  };
  const order = new Map();
  const delay = () => H.lat + rnd() * H.jitter;
  const wire = (key, fast, fn) => {
    if (fast) {
      if (rnd() < H.loss) return;
      later(T + delay(), fn);
      return;
    }
    const at = Math.max(order.get(key) || 0, T + delay());
    order.set(key, at);
    later(at, fn);
  };
  const server = new Server({
    code: 'TEST', kind, now: () => T + 500, rng: seeded(seed + 7),
    send: (cids, msg, fast) => {
      const text = JSON.stringify(msg);
      for (const cid of cids) {
        const c = H.clients.get(cid);
        if (c && c.up) wire('s>' + cid, fast, () => { if (c.up) c.client.receive(JSON.parse(text)); });
      }
    },
  });
  H.server = server;
  H.join = (cid, name, off = rnd() * 100, reach = 0) => {
    const entry = { up: true, cid };
    entry.client = new Client({
      id: 'id-' + cid, name, reach, now: () => T + off,
      send: (msg, fast) => {
        if (!entry.up) return;
        const text = JSON.stringify(msg);
        wire('c>' + cid, fast, () => { if (entry.up && H.clients.get(cid) === entry) server.receive(cid, JSON.parse(text)); });
      },
    });
    H.clients.set(cid, entry);
    server.connect(cid);
    entry.client.hello();
    return entry.client;
  };
  H.drop = (cid) => { const e = H.clients.get(cid); e.up = false; H.clients.delete(cid); server.disconnect(cid); };
  H.run = (sec, each) => {
    const end = T + sec;
    while (T < end - 1e-9) {
      T += FRAME;
      queue.sort((a, b) => a.at - b.at);
      while (queue.length && queue[0].at <= T) queue.shift().fn();
      server.tick();
      for (const e of H.clients.values()) {
        if (each) each(e.client, e.cid);
        e.client.frame(FRAME);
        if (e.client.world) e.client.world.events.length = 0;
        e.client.notes.length = 0;
      }
    }
  };
  return H;
}

const nearest = (w, t) => {
  let best = null, bd = Infinity;
  for (const o of w.tanks) {
    if (!o.alive || o.side === t.side) continue;
    const d = Math.hypot(o.x - t.x, o.y - t.y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
};

function pilot(seed) {
  const rnd = seeded(seed);
  const brain = new Map();
  return (c, cid) => {
    const w = c.world, p = w && w.player;
    if (!p || !p.alive) return;
    let b = brain.get(cid);
    if (!b || c.now() > b.until) { const a = rnd() * Math.PI * 2; b = { x: Math.cos(a), y: Math.sin(a), until: c.now() + 0.4 + rnd() * 1.2, fireAt: b ? b.fireAt : 0 }; brain.set(cid, b); }
    c.steer(b.x, b.y);
    const o = nearest(w, p);
    if (o) c.aim(Math.atan2(o.y - p.y, o.x - p.x) + (rnd() - 0.5) * 0.3);
    if (c.now() > b.fireAt && p.cool <= 0) { c.fire(p.turret); b.fireAt = c.now() + 0.25 + rnd() * 0.5; }
    if (rnd() < 0.004) c.mine();
  };
}

{
  const H = harness({ lat: 0.03, jitter: 0.01 });
  const host = H.join('h', '房主');
  H.run(0.2);
  const a = H.join('a', '甲');
  H.run(0.5);
  assert.equal(host.room.host, 'id-h', '先進來的是房主');
  assert.equal(a.room.slots.filter(Boolean).length, 2);
  assert.ok(Math.abs(host.offset - (500 - 0)) < 101, '時鐘差要估得出來');
  host.act({ type: 'tank', key: 'weapon', value: 'rocket' });
  host.act({ type: 'bot', slot: 1, on: true });
  a.act({ type: 'seat', slot: SEATS + 2 });
  H.run(0.3);
  assert.equal(a.room.tank.weapon, 'rocket');
  assert.equal(a.room.slots[SEATS + 2].id, 'id-a', '換位子');
  host.act({ type: 'start' });
  H.run(0.3);
  assert.equal(host.world, null, '還有人沒準備不能開');
  a.act({ type: 'ready', on: true });
  H.run(0.2);
  host.act({ type: 'start' });
  H.run(0.4);
  assert.ok(host.world && a.world, '開打後兩邊都有世界');
  assert.deepEqual(host.world.tanks.map((t) => t.id), a.world.tanks.map((t) => t.id));
  assert.equal(a.world.player.type.gun.look, 'rocket');
  assert.equal(a.world.player.team, 0, '自己是藍色');
  assert.equal(a.world.tanks.find((t) => t.owner === 'id-h').team, 1, '敵人是紅色');
  assert.equal(host.world.tanks.find((t) => t.owner === 'bot-1').team, 2, '隊友是綠色');
  const late = H.join('z', '晚到');
  H.run(0.4);
  assert.ok(late.world && !late.world.player, '比賽中進來可以觀戰');
  assert.ok(late.room.bench.some((p) => p && p.id === 'id-z'));
  H.drop('a');
  H.run(0.4);
  assert.ok(H.server.match.tankOf('id-a').ai, '斷線由電腦接手');
  const back = H.join('a2', '甲');
  back.id = 'id-a';
  H.server.receive('a2', { t: 'hello', id: 'id-a', name: '甲', proto: PROTO });
  H.run(0.5);
  assert.ok(!H.server.match.tankOf('id-a').ai, '重新連線拿回控制');
  assert.ok(back.world && back.world.player, '重新連線看得到自己的戰車');
}

{
  const H = harness({ lat: 0.15, jitter: 0, seed: 21 });
  const host = H.join('h', 'h');
  H.run(0.4);
  const a = H.join('a', 'a');
  H.run(0.5);
  host.act({ type: 'arena', arena: 'container-yard' });
  H.run(0.4);
  a.act({ type: 'ready', on: true });
  H.run(0.4);
  host.act({ type: 'start' });
  H.run(3.6);
  const m = H.server.match, w = m.world;
  const i = [...w.crates].find((k) => { const c = k % COLS, r = Math.floor(k / COLS); return r >= 3 && [1, 2, 3, 4, 5].every((d) => w.open(c - d, r)); });
  assert.ok(i !== undefined, '要有左邊空出來的木箱');
  const c = i % COLS, r = Math.floor(i / COLS), cx = (c + 0.5) * CELL, cy = (r + 0.5) * CELL;
  const t = m.tankOf('id-a'), sx = t.x, sy = t.y;
  Object.assign(t, { x: cx - 4.5 * CELL, y: cy, cool: 0, live: 0 });
  assert.ok(w.fire(t, 0));
  const b = w.bullets.at(-1);
  t.x = sx; t.y = sy;
  const hitIn = (cx - CELL / 2 - b.r - b.x) / b.speed;
  w.mines.push({ id: w.nextId++, x: cx + 20, y: cy - 85, owner: t, team: t.team, age: 1, fuse: hitIn - 0.12, alive: true });
  t.mines++;
  let fixes = 0;
  const send = H.server.send;
  H.server.send = (cids, msg, fast) => { if (msg.t === 'ev') fixes += msg.l.filter((e) => e[0] === 'F').length; send(cids, msg, fast); };
  H.run(hitIn + 0.3);
  H.server.send = send;
  assert.ok(!w.crates.has(i), '木箱要被炸掉');
  assert.ok(b.alive && b.dx > 0, '房主那邊子彈穿過木箱原本的位置');
  assert.ok(fixes > 0, '木箱被炸時要重送附近的子彈');
  for (const cl of [host, a]) {
    const cb = cl.world.bullets.find((v) => v.alive && v.id === b.id);
    assert.ok(cb, '玩家那邊子彈還在');
    const segs = w.trace(b.x, b.y, Math.atan2(b.dy, b.dx), b.bounces, (cl.display() - H.server.simT) * b.speed, b.r), last = segs.at(-1);
    const ex = last.x + last.dx * last.d, ey = last.y + last.dy * last.d;
    assert.ok(Math.hypot(cb.x - ex, cb.y - ey) < 12, `玩家那邊子彈要在房主的路線上 ${cb.x.toFixed(0)},${cb.y.toFixed(0)} / ${ex.toFixed(0)},${ey.toFixed(0)}`);
  }
}

function soak({ lat, jitter, loss, seed, mode = 'tdm', arena = 'container-yard', tank = {}, sec = 40 }) {
  const H = harness({ lat, jitter, loss, seed });
  const people = ['h', 'a', 'b', 'c', 'd', 'e'].map((cid) => H.join(cid, cid));
  H.run(0.6);
  const host = people.find((c) => c.room.host === c.id);
  host.act({ type: 'mode', mode });
  host.act({ type: 'arena', arena });
  for (const [key, value] of Object.entries(tank)) host.act({ type: 'tank', key, value });
  host.act({ type: 'bot', slot: 4, on: true });
  host.act({ type: 'bot', slot: SEATS + 4, on: true });
  H.run(0.4);
  for (const c of people) if (c !== host) c.act({ type: 'ready', on: true });
  H.run(0.4);
  host.act({ type: 'start' });
  H.run(0.2);
  assert.ok(H.server.match, '要能開打');
  const hist = new Map(), frames = [];
  let meErr = [];
  const fly = pilot(seed + 3);
  const each = (c, cid) => {
    fly(c, cid);
    const sm = H.server.match, w = c.world;
    if (!sm || !w || sm.over || c.wid !== H.server.wid || c.clock() < 0.3) return;
    const ids = new Map();
    for (const b of w.bullets) if (b.alive && b.id > 0) ids.set(b.id, [b.x, b.y, !!b.ghost]);
    frames.push({ cid, D: c.display(), rtt: c.rtt, wid: c.wid, ids });
    const p = w.player, st = sm.tankOf(c.id);
    if (p && p.alive && st && st.alive && st.epoch === p.epoch && !st.ai) meErr.push(Math.hypot(st.x - p.x, st.y - p.y) - Math.hypot(st.vx, st.vy) * (c.rtt / 2 + 0.02));
  };
  let kills = 0;
  const T0 = H.T;
  while (H.T - T0 < sec && H.server.match && !H.server.match.over) {
    H.run(FRAME, each);
    const m = H.server.match;
    if (!m) break;
    for (const b of m.world.bullets) {
      if (!b.alive) continue;
      const key = H.server.wid + ':' + b.id;
      if (!hist.has(key)) hist.set(key, []);
      hist.get(key).push([H.server.simT, b.x, b.y]);
    }
    kills = [...m.players.values()].reduce((s, p) => s + p.deaths, 0);
  }
  const end = H.server.simT;
  const errs = [], gaps = new Map();
  let missing = 0, checks = 0, stray = 0;
  for (const f of frames) {
    const margin = f.rtt + 0.2;
    for (const [key, h] of hist) {
      const [wid, id] = key.split(':').map(Number);
      if (wid !== f.wid) continue;
      const t0 = h[0][0], t1 = h.at(-1)[0], open = t1 > end - 0.05;
      const got = f.ids.get(id);
      if (got && !got[2] && !open && f.D > t1 + margin) stray++;
      if (f.D < t0 + margin || (!open && f.D > t1 - margin) || (open && f.D > end)) continue;
      checks++;
      if (!got) { missing++; const g = f.cid + key; gaps.set(g, (gaps.get(g) || 0) + 1); continue; }
      const k = h.findIndex((s) => s[0] >= f.D);
      if (k <= 0) continue;
      const s0 = h[k - 1], s1 = h[k];
      if (s1[0] - s0[0] > 0.05 || Math.hypot(s1[1] - s0[1], s1[2] - s0[2]) > 12) continue;
      const q = (f.D - s0[0]) / (s1[0] - s0[0] || 1);
      errs.push(Math.hypot(got[0] - (s0[1] + (s1[1] - s0[1]) * q), got[1] - (s0[2] + (s1[2] - s0[2]) * q)));
    }
  }
  const maxErr = errs.reduce((a, b) => Math.max(a, b), 0), seen = gaps;
  const was = new Map();
  let flip = -Infinity, settle = 0;
  const watch = () => {
    const sm = H.server.match;
    if (!sm) return;
    for (const t of sm.world.tanks) { if (was.has(t.id) && was.get(t.id) !== t.alive) flip = H.server.simT; was.set(t.id, t.alive); }
  };
  while (settle < 15 && (settle < 1.5 || H.server.simT - flip < 0.6)) { H.run(0.1, watch); settle += 0.1; }
  const m = H.server.match;
  if (m) {
    for (const c of people) {
      if (c.wid !== H.server.wid) continue;
      for (const t of m.world.tanks) {
        const ct = c.byId.get(t.id);
        assert.equal(ct.alive, t.alive, `${c.id} 看到 ${t.id} 的生死要和房主一致`);
      }
      assert.deepEqual(c.match.score, m.score, '比分一致');
    }
  }
  errs.sort((a, b) => a - b);
  meErr.sort((a, b) => a - b);
  const q = (arr, f) => arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * f))] : 0;
  const lasting = [...seen.values()].filter((n) => n > 12).length;
  return { kills, p50: q(errs, 0.5), p99: q(errs, 0.99), maxErr, missing, checks, stray, lasting, me99: q(meErr, 0.99), samples: errs.length };
}

{
  const H = harness({ lat: 0.06, jitter: 0.02, seed: 31, kind: 'coop' });
  const host = H.join('h', '房主', 20, 19);
  H.run(0.3);
  const a = H.join('a', '同學', 50, 0);
  H.run(0.5);
  const z = H.join('z', '路人');
  H.run(0.4);
  assert.equal(a.room.kind, 'coop');
  assert.deepEqual(a.room.slots.map((p) => p && p.id), ['id-h', 'id-a'], '雙人房只有兩個位子');
  assert.ok(z.room.bench.some((p) => p && p.id === 'id-z'), '第三個人坐觀眾席');
  host.act({ type: 'bot', slot: 1, on: false });
  host.act({ type: 'level', level: 29 });
  H.run(0.3);
  assert.equal(a.room.start, 0, '不能選房主沒到過的存檔點');
  host.act({ type: 'level', level: 19 });
  a.act({ type: 'level', level: 9 });
  H.run(0.3);
  assert.equal(a.room.start, 19, '只有房主能選存檔點');
  host.act({ type: 'start' });
  H.run(0.3);
  assert.equal(host.world, null, '2P 還沒準備不能開');
  a.act({ type: 'ready', on: true });
  H.run(0.2);
  host.act({ type: 'start' });
  H.run(0.5);
  const m = H.server.match;
  assert.equal(m.level, 19);
  assert.equal(a.match.level, 19, '2P 拿到同一關');
  assert.deepEqual(a.world.tanks.map((t) => t.id), m.world.tanks.map((t) => t.id));
  assert.equal(a.world.player.team, 0, '自己是藍色');
  assert.equal(a.world.tanks.find((t) => t.owner === 'id-h').team, 2, '隊友是綠色');
  const foes = a.world.tanks.filter((t) => !t.owner);
  assert.ok(foes.length && foes.every((t) => t.team === 1 && !t.skin && /^[1-9]$/.test(t.kind)), '敵人維持原本的戰車種類');
  assert.ok(z.world && !z.world.player, '觀眾看得到關卡');
  const pa = a.world.player, ph = a.world.tanks.find((t) => t.owner === 'id-h');
  assert.ok(Math.hypot(pa.x - ph.x, pa.y - ph.y) > 30, '兩人出生在不同位置');
  H.run(2.4);
  const c0 = m.clock;
  a.act({ type: 'pause', on: true });
  H.run(1);
  assert.equal(m.paused, 'id-a', '2P 可以暫停');
  assert.equal(host.paused, 'id-a', '房主看到暫停');
  assert.ok(m.clock - c0 < 0.2, '暫停時時間不走');
  assert.ok(!host.live && !a.live, '暫停時不能操作');
  z.act({ type: 'pause', on: false });
  H.run(0.3);
  assert.equal(m.paused, 'id-a', '觀眾不能解除暫停');
  host.act({ type: 'pause', on: false });
  H.run(0.5);
  assert.equal(m.paused, null);
  assert.ok(m.clock - c0 > 0.3, '解除暫停後繼續');
  const w19 = a.world;
  for (const t of m.world.enemies) m.world.kill(t, m.tankOf('id-h'));
  H.run(0.4);
  assert.ok(a.match.held && a.match.held.clear, '清空敵人就過關');
  assert.equal(H.server.room.reachOf('id-a'), 20, '過關後更新進度');
  assert.ok(!a.live, '過關後不能再開火');
  H.run(COOP.clear);
  assert.equal(m.level, 20);
  assert.ok(a.world !== w19 && a.match.level === 20, '兩人一起進下一關');
  assert.ok(a.world.player.alive && a.world.tanks.find((t) => t.owner === 'id-h').alive);
  H.run(2.6);
  m.world.kill(m.tankOf('id-a'), null);
  H.run(1);
  assert.ok(!a.match.held, '只剩一人時繼續打');
  assert.ok(!a.world.player.alive && a.world.tanks.find((t) => t.owner === 'id-h').alive);
  H.drop('a');
  H.run(0.4);
  assert.ok(m.tankOf('id-a').ai, '2P 斷線由電腦接手');
  m.world.kill(m.tankOf('id-h'), null);
  H.run(0.4);
  assert.ok(host.match.held && host.match.held.fail && host.match.held.next === 19, '兩人都被擊毀');
  H.run(COOP.fail + 0.5);
  assert.equal(H.server.match, null, '全滅後結束這次冒險');
  assert.equal(host.room.phase, 'lobby', '回到房間');
  assert.equal(host.room.start, 19, '房間改成從存檔點開始');
}

{
  const H = harness({ lat: 0.04, jitter: 0.01, seed: 32, kind: 'coop' });
  const host = H.join('h', '房主', 20, 29);
  H.run(0.3);
  const a = H.join('a', '同學', 50, 3);
  H.run(0.4);
  host.act({ type: 'level', level: 29 });
  a.act({ type: 'ready', on: true });
  H.run(0.3);
  host.act({ type: 'start' });
  H.run(3);
  const m = H.server.match;
  for (const t of m.world.enemies) m.world.kill(t, m.tankOf('id-a'));
  H.run(COOP.clear + 0.6);
  assert.ok(a.match.over && a.match.over.winner === 0, '打完第 30 關就結束');
  assert.deepEqual(a.match.over.stats.map((s) => s[0]).sort(), ['id-a', 'id-h'], '結算列出兩位玩家');
  H.run(7);
  assert.equal(a.room.phase, 'lobby', '結束後回到房間');
}

{
  const H = harness({ lat: 0.03, jitter: 0.01, seed: 21 });
  const host = H.join('h', '房主');
  H.run(0.2);
  const a = H.join('a', '甲');
  H.run(0.4);
  const sent = [], send = H.server.send;
  H.server.send = (cids, msg, fast) => { if (cids.includes('x')) sent.push(msg); send(cids, msg, fast); };
  const knock = (id, key) => { sent.length = 0; H.server.connect('x'); H.server.receive('x', { t: 'hello', id, key, name: '冒牌', proto: PROTO }); H.server.disconnect('x'); return sent.find((m) => m.t === 'bye'); };
  assert.equal(knock('id-a', 'wrong')?.why, 'id', '別人的 id 配上錯的金鑰要被拒絕');
  assert.equal(knock('bot-1', '')?.why, 'id', '不能冒用電腦的 id');
  H.run(0.3);
  assert.ok(H.server.room.find('id-a') && H.server.linkOf('id-a'), '被冒用的玩家要留在房間裡');
  host.act({ type: 'mode', mode: 'toString' });
  host.act({ type: 'tank', key: 'constructor', value: 1 });
  H.run(0.3);
  assert.equal(host.room.mode, 'tdm', '不接受原型鏈上的模式名稱');
  assert.ok(!Object.hasOwn(host.room.tank, 'constructor'), '不接受原型鏈上的性能名稱');
  a.act({ type: 'ready', on: true });
  H.run(0.3);
  H.drop('a');
  H.run(5);
  assert.ok(host.room.slots.some((p) => p && p.id === 'id-a' && p.ready), '大廳短暫斷線要保留座位與準備');
  assert.ok(host.away.includes('id-a'), '斷線中的玩家要標示離開');
  const a2 = H.join('a', '甲');
  H.run(0.5);
  assert.ok(host.room.slots.some((p) => p && p.id === 'id-a' && p.ready), '回來後座位與準備都還在');
  assert.ok(!host.away.includes('id-a'));
  H.drop('a');
  H.run(31);
  assert.ok(!H.server.room.find('id-a'), '斷線超過寬限時間才離開房間');
  const b = H.join('b', '乙');
  H.run(0.4);
  b.leave();
  H.run(0.4);
  assert.ok(!H.server.room.find('id-b'), '主動離開要立刻離開房間');
  const d = H.join('d', '丁');
  H.run(0.4);
  d.act({ type: 'ready', on: true });
  H.run(0.3);
  d.leave(true);
  H.drop('d');
  H.run(1);
  assert.ok(H.server.room.find('id-d'), '關掉分頁不算主動離開，要保留座位');
  const c = H.join('c', '丙');
  H.run(0.4);
  c.act({ type: 'seat', slot: SEATS + 1 });
  H.run(0.3);
  c.act({ type: 'ready', on: true });
  host.act({ type: 'host', to: 'id-c' });
  H.run(0.3);
  host.act({ type: 'ready', on: true });
  H.run(0.3);
  c.act({ type: 'start' });
  H.run(4);
  assert.ok(H.server.match, '新房主可以開始');
  assert.ok(H.server.away.has('id-d') && H.server.match.tankOf('id-d').ai, '保位中的玩家開賽時交給電腦');
  const d2 = H.join('d', '丁');
  H.run(0.5);
  assert.ok(!H.server.away.has('id-d') && d2.match, '比賽中重開分頁要接回自己的戰車');
  H.drop('c');
  H.run(0.5);
  assert.equal(host.room.host, 'id-h', '房主在比賽中斷線要把房主交給還在線上的人');
  host.resync();
  H.run(0.3);
  const live = H.server.match.world.bullets.filter((x) => x.alive).length;
  assert.ok(Math.abs(host.world.bullets.filter((x) => x.alive).length - live) <= 2, '重新同步後子彈數要對得上');
}

{
  const H = harness({ lat: 0.03, jitter: 0.01, seed: 22, kind: 'coop' });
  const host = H.join('h', '房主');
  H.run(0.2);
  const a = H.join('a', '甲');
  H.run(0.4);
  host.act({ type: 'ff', on: false });
  a.act({ type: 'ready', on: true });
  H.run(0.3);
  host.act({ type: 'start' });
  H.run(COOP.delay + 0.5);
  const w = H.server.match.world;
  assert.ok(!w.ffOf(0) && w.ffOf(1), '雙人冒險關閉友傷時，敵人之間仍然打得到');
  for (const t of w.enemies) w.kill(t, H.server.match.tankOf('id-a'));
  H.run(0.5);
  assert.ok(H.server.worldMsg().held?.clear, '過關等待中重新連線也要知道已過關');
  H.drop('a');
  H.run(0.3);
  const a2 = H.join('a', '甲');
  H.run(0.5);
  assert.ok(a2.match && a2.match.held && a2.match.held.clear, '過關等待中重新連線要還原過關狀態');
}

console.log('延遲     抖動  掉包  模式  擊毀  子彈誤差 p50/p99/max   漏看子彈  多看子彈  自己位置誤差 p99');
const cases = [
  { lat: 0.02, jitter: 0.01, loss: 0, seed: 11 },
  { lat: 0.06, jitter: 0.03, loss: 0.05, seed: 12 },
  { lat: 0.12, jitter: 0.05, loss: 0.1, seed: 13, tank: { weapon: 'rocket', bounces: 2, mines: 5 } },
  { lat: 0.06, jitter: 0.03, loss: 0.05, seed: 14, mode: 'rounds', arena: 'harbor-lanes', tank: { mines: 5 } },
  { lat: 0.15, jitter: 0.08, loss: 0.15, seed: 15, arena: 'harbor-canal', tank: { speed: 'slow', max: 0, mines: 5 } },
  { lat: 0.08, jitter: 0.04, loss: 0.05, seed: 16, arena: 'harbor-lanes', tank: { speed: 'turbo', max: 8, bounces: 3, mines: 5 } },
];
for (const c of cases) {
  const r = soak(c);
  console.log(`${String(c.lat * 1000).padStart(4)}ms ${String(c.jitter * 1000).padStart(4)}ms ${String(c.loss * 100).padStart(3)}%  ${(c.mode || 'tdm').padEnd(6)} ${String(r.kills).padStart(3)}   ${r.p50.toFixed(1)} / ${r.p99.toFixed(1)} / ${r.maxErr.toFixed(1)}px   ${r.lasting}/${r.missing}/${r.checks}   ${r.stray}   ${r.me99.toFixed(1)}px`);
  assert.ok(r.kills >= 3, '要打得起來');
  assert.ok(r.p99 < 12, `子彈位置誤差太大 ${r.p99}`);
  assert.equal(r.lasting, 0, '不能有長時間看不到的子彈');
  assert.ok(r.stray <= 3, `多看到的子彈太多 ${r.stray}`);
}
console.log('連線檢查通過');
