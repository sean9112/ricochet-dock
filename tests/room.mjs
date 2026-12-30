import assert from 'node:assert/strict';
import { ARENAS } from '../src/arenas.js';
import { Match, Campaign, COOP } from '../src/match.js';
import { LEVELS } from '../src/levels.js';
import { Room, SEATS, BENCH, makeCode, validCode } from '../src/room.js';
import { World } from '../src/world.js';
import { CELL, COLS, ROWS, TYPES, BLAST_R, customTank } from '../src/config.js';
import { seeded } from '../src/util.js';
import { updateAI } from '../src/ai.js';

assert.equal(new Set(ARENAS.map((a) => a.id)).size, ARENAS.length, '地圖 id 重複');
for (const a of ARENAS) {
  assert.equal(a.map.length, ROWS, `${a.name} 列數`);
  for (const row of a.map) { assert.equal(row.length, COLS, `${a.name} 列長`); assert.match(row, /^[.#x~ab]+$/); }
  const w = new World(a, { rng: seeded(1) }), [A, B] = w.spawns;
  assert.equal(A.length, SEATS, `${a.name} A 隊出生點`);
  assert.equal(B.length, SEATS, `${a.name} B 隊出生點`);
  for (const team of a.open ? [A, B] : [[...A, ...B]]) {
    const reach = w.bfs(team[0].x, team[0].y).dist;
    for (const p of team) assert.ok(reach[Math.floor(p.y / CELL) * COLS + Math.floor(p.x / CELL)] >= 0, `${a.name} 有出生點走不出去`);
  }
  if (!a.open) for (const p of A) for (const q of B) assert.ok(!w.sees(p.x, p.y, q.x, q.y, 2), `${a.name} 出生點 (${p.x / CELL | 0},${p.y / CELL | 0}) 和 (${q.x / CELL | 0},${q.y / CELL | 0}) 互相看得到`);
}

{
  const rng = seeded(9), codes = new Set();
  for (let i = 0; i < 2000; i++) { const c = makeCode(rng); assert.ok(validCode(c), `房號格式 ${c}`); assert.doesNotMatch(c, /[01ILO]/); codes.add(c); }
  assert.ok(codes.size > 1900, '房號要夠分散');
  for (const bad of ['abcd', 'AB1C', 'ABCDE', 'OOOO', 12, null]) assert.equal(validCode(bad), false);
}

{
  const r = new Room('K7QX'), s = r.state;
  assert.equal(s.bench.length, BENCH.cloud);
  assert.equal(new Room('K7QX', { net: 'host' }).state.bench.length, BENCH.host);
  for (let i = 0; i < 10; i++) assert.ok(r.apply('u' + i, { type: 'join', name: '玩家' + i }));
  assert.equal(s.slots.filter((p, i) => p && r.teamOf(i) === 0).length, 5, '自動平均分隊');
  assert.ok(r.apply('u10', { type: 'join', name: '觀眾' }), '座位滿了進觀眾席');
  assert.equal(s.bench[0].id, 'u10');
  assert.equal(r.apply('u10', { type: 'join' }), false, '不能重複加入');
  assert.equal(r.apply('u10', { type: 'ready', on: true }), false, '觀眾不用準備');
  assert.equal(s.host, 'u0', '第一個進來的是房主');

  assert.equal(r.apply('u1', { type: 'arena', arena: 'container-yard' }), false, '只有房主能換圖');
  assert.ok(r.apply('u0', { type: 'arena', arena: 'container-yard' }));
  assert.equal(r.apply('u0', { type: 'arena', arena: '不存在' }), false);
  assert.ok(r.apply('u0', { type: 'mode', mode: 'rounds' }));
  assert.equal(r.apply('u0', { type: 'mode', mode: 'ctf' }), false);
  assert.ok(r.apply('u0', { type: 'ff', on: true }));
  for (const [key, value] of [['speed', 'turbo'], ['max', 8], ['bounces', 3], ['speed', 'fast'], ['weapon', 'rocket'], ['max', 5], ['bounces', 2], ['mines', 5]]) assert.ok(r.apply('u0', { type: 'tank', key, value }), `${key}=${value}`);
  for (const [key, value] of [['speed', 'fixed'], ['speed', 'warp'], ['weapon', 'lance'], ['max', -1], ['max', 9], ['bounces', 4], ['mines', 6], ['mines', '2'], ['hp', 3]]) assert.equal(r.apply('u0', { type: 'tank', key, value }), false, `不能設 ${key}=${value}`);
  assert.equal(r.apply('u1', { type: 'tank', key: 'max', value: 1 }), false, '只有房主能改性能');
  assert.deepEqual(s.tank, { speed: 'fast', weapon: 'rocket', max: 5, bounces: 2, mines: 5 });
  assert.ok(r.apply('u0', { type: 'tank', key: 'max', value: 0 }), '子彈可以設為 0');
  assert.ok(r.apply('u0', { type: 'tank', key: 'mines', value: 1 }));
  assert.equal(r.apply('u0', { type: 'tank', key: 'mines', value: 0 }), false, '子彈和地雷不能同時為 0');
  assert.ok(r.apply('u0', { type: 'tank', key: 'max', value: 5 }));
  assert.ok(r.apply('u0', { type: 'tank', key: 'mines', value: 5 }));

  assert.ok(r.apply('u9', { type: 'leave' }));
  const free = s.slots.indexOf(null);
  assert.equal(r.apply('u1', { type: 'seat', slot: r.find('u2').i }), false, '不能坐別人的位子');
  assert.ok(r.apply('u10', { type: 'seat', slot: free }), '觀眾可以點空位上場');
  assert.equal(s.bench[0], null);
  assert.ok(r.apply('u2', { type: 'bench', slot: 3 }), '球員可以去觀眾席');
  const empty = s.slots.indexOf(null);
  assert.equal(r.apply('u3', { type: 'bot', slot: empty, on: true }), false, '只有房主能加電腦');
  assert.ok(r.apply('u0', { type: 'bot', slot: empty, on: true }));
  assert.equal(s.slots[empty].id, 'bot-1');
  assert.equal(r.apply('u0', { type: 'bot', slot: empty, on: true }), false, '有人的位子不能加電腦');
  assert.equal(r.apply('u0', { type: 'bot', slot: 0, on: false }), false, '不能把真人移除');

  assert.equal(r.apply('u0', { type: 'start' }), false, '還有人沒準備不能開');
  for (let i = 1; i < 11; i++) r.apply('u' + i, { type: 'ready', on: true });
  assert.ok(r.apply('u0', { type: 'arena', arena: 'harbor-canal' }));
  assert.ok(r.apply('u0', { type: 'tank', key: 'max', value: 5 }));
  assert.ok(r.apply('u0', { type: 'start' }), '房主改設定後不用重新準備');
  assert.equal(r.apply('u1', { type: 'seat', slot: 0 }), false, '開打後不能換位子');
  assert.equal(r.apply('u0', { type: 'tank', key: 'max', value: 1 }), false, '開打後不能改設定');
  assert.ok(r.apply('late', { type: 'join', name: '晚到' }), '比賽中可以進來觀戰');
  assert.ok(r.find('late').list === s.bench, '比賽中進來只能坐觀眾席');
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, '狀態要能直接序列化');

  const m = r.createMatch('u3', { rng: seeded(3) });
  assert.equal(m.mode, 'rounds');
  assert.equal(m.arena.id, 'harbor-canal');
  assert.equal(m.world.tanks.length, 10, '9 位玩家加 1 台電腦');
  assert.equal(m.world.tanks.filter((t) => t.ai).length, 1);
  assert.ok(!m.world.tanks.some((t) => t.owner === 'u2' || t.owner === 'late'), '觀眾不上場');
  assert.equal(m.world.player.owner, 'u3');
  const t = m.world.player;
  assert.equal(t.type.speed, 150);
  assert.deepEqual([t.type.gun.speed, t.type.gun.bounces, t.type.gun.look, t.type.max, t.type.mines], [450, 2, 'rocket', 5, 5]);

  assert.ok(r.apply('u0', { type: 'host', to: 'u2' }), '房主可以交給觀眾');
  assert.equal(r.apply('u0', { type: 'start' }), false, '交出去後就不是房主');
  assert.ok(r.apply('u2', { type: 'end' }));
  assert.equal(s.phase, 'lobby');
  assert.ok(r.apply('u2', { type: 'leave' }));
  assert.ok(s.host && s.host !== 'u2' && !s.host.startsWith('bot'), '房主離開要換真人');
}

{
  const r = new Room('AAAA');
  r.apply('solo', { type: 'join', name: '我' });
  assert.equal(r.apply('solo', { type: 'start' }), false, '兩隊都要有人');
  r.apply('solo', { type: 'bot', slot: SEATS, on: true });
  assert.ok(r.apply('solo', { type: 'start' }), '一個人加電腦就能開');
}

const open = { map: Array.from({ length: ROWS }, (_, r) => (r === 0 || r === 2 ? 'a.......b' : '.........').padEnd(COLS, '.')) };
const duo = () => [0, 0, 1, 1].map((team, i) => ({ id: 'p' + i, name: 'p' + i, team, bot: false }));
const runner = (m) => (sec) => { for (let i = 0; i < sec * 120; i++) { m.step(1 / 120); m.world.events.length = 0; } };

{
  const m = new Match(open, duo(), { rng: seeded(4), rules: { delay: 0 } }), w = m.world, [a, a2, b] = w.tanks, run = runner(m);
  assert.equal(m.rules.time, 300, '團隊死鬥 5 分鐘');
  a.cool = a2.cool = 0;
  a.x = a2.x = 60; a.y = 60; a2.y = 110;
  m.control('p0', { x: 0, y: 0, aim: Math.PI / 2, fire: true, seq: 5 });
  assert.equal(a.ack, 5, '記住處理到第幾筆輸入');
  m.control('p0', { seq: 3 });
  assert.equal(a.ack, 5, '序號不能倒退');
  run(1);
  assert.ok(a2.alive && m.score[0] === 0, '友傷關閉時子彈打不到隊友');
  a.x = 60; a.y = b.y; a.cool = 0;
  m.control('p0', { aim: 0, fire: true });
  run(1.6);
  assert.ok(!b.alive, '打得到敵人');
  assert.deepEqual(m.score, [1, 0]);
  assert.deepEqual([m.players.get('p0').kills, m.players.get('p2').deaths], [1, 1]);
  run(3);
  assert.ok(b.alive && b.shield > 0, '重生後有保護');
  const shots = w.bullets.length;
  w.bullets.push({ id: 999, x: b.x - 30, y: b.y, dx: 1, dy: 0, speed: 245, r: 4, bounces: 0, look: 'shell', owner: a, team: 0, age: 0, bounced: false, alive: true });
  a.live++;
  run(0.3);
  assert.ok(b.alive && w.bullets.length === shots, '保護期間子彈會被擋掉');
  const x = b.x;
  m.control('p2', { x: -5, y: 0 });
  run(0.5);
  assert.ok(x - b.x > 20 && x - b.x <= TYPES.player.speed * 0.5 + 1, '移動量不能超過上限');
  m.clock = m.rules.time; m.score = [3, 3];
  m.step(1 / 120);
  assert.ok(!m.over && m.overtime, '時間到平手進延長賽');
  m.score[1]++;
  m.step(1 / 120);
  assert.ok(m.over && m.winner === 1, '延長賽先得分的贏');
}

{
  const m = new Match(open, duo(), { rng: seeded(5), rules: { delay: 0, ff: true } }), w = m.world, [a, a2] = w.tanks, run = runner(m);
  a.cool = 0; a.x = a2.x = 60; a.y = 60; a2.y = 110;
  m.control('p0', { aim: Math.PI / 2, fire: true });
  run(1);
  assert.ok(!a2.alive, '友傷開啟時打得到隊友');
  assert.deepEqual(m.score, [0, 0], '打死隊友不得分');
}

{
  const m = new Match(open, duo(), { rng: seeded(6), rules: { delay: 0 } }), w = m.world, [a, a2, b] = w.tanks;
  a.x = 300; a.y = 300; a2.x = 300 + BLAST_R - 20; a2.y = 300; b.x = 700; b.y = 300;
  w.dropMine(a);
  w.detonate(w.mines[0]);
  assert.ok(!a.alive && !a2.alive, '地雷不管友傷設定，自己和隊友都會被炸');
}

{
  const m = new Match(open, duo(), { rng: seeded(7), mode: 'rounds', rules: { delay: 0 } }), w = m.world, run = runner(m);
  assert.deepEqual([m.rules.round, m.rules.target], [150, 6], '回合淘汰：每回合 2 分半，先拿 6 分');
  for (const t of w.tanks) t.cool = 99;
  w.kill(w.tanks[2], w.tanks[0]); w.kill(w.tanks[3], w.tanks[0]);
  m.step(1 / 120);
  assert.deepEqual(m.score, [1, 0], '對方全滅得一分');
  assert.equal(m.events.at(-1).e, 'round');
  run(m.rules.settle + 0.1);
  assert.ok(m.clock < 0 && m.round === 2, '休息後進下一回合');
  assert.ok(m.world !== w && m.world.tanks.every((t) => t.alive), '新回合全員復活');
  run(m.rules.gap + 0.1);
  for (const t of m.world.tanks) t.cool = 99;
  m.world.kill(m.world.tanks[0], null);
  m.clock = m.rules.round;
  m.step(1 / 120);
  assert.deepEqual(m.score, [1, 1], '時間到存活多的一方得分');
  run(m.rules.settle + m.rules.gap + 0.2);
  for (const t of m.world.tanks) t.cool = 99;
  m.clock = m.rules.round;
  m.step(1 / 120);
  assert.deepEqual(m.score, [1, 1], '時間到存活一樣多就平手不給分');

  const finish = (score, win) => {
    const g = new Match(open, duo(), { rng: seeded(8), mode: 'rounds', rules: { delay: 0, settle: 0 } });
    g.score = [...score];
    const loser = 1 - win;
    for (const t of g.world.tanks) if (t.team === loser) g.world.kill(t, null);
    g.step(1 / 120); g.step(1 / 120);
    return g.over;
  };
  assert.ok(finish([5, 3], 0), '6:3 結束');
  assert.ok(!finish([5, 5], 0), '5:5 後 6:5 不算結束');
  assert.ok(finish([6, 5], 0), '7:5 結束');
  assert.ok(!finish([6, 6], 1), '6:7 不算結束');
  assert.ok(finish([7, 6], 0), '8:6 結束');
}

{
  const m = new Match(open, duo(), { rng: seeded(10), mode: 'rounds', rules: { delay: 0, settle: 0 } }), run = runner(m);
  m.setAway('p0', true);
  assert.ok(m.tankOf('p0').ai, '斷線由電腦接手');
  m.control('p0', { x: 1, y: 0 });
  assert.equal(m.tankOf('p0').input.x, 0, '斷線期間不收輸入');
  for (const t of m.world.tanks) if (t.team === 1) m.world.kill(t, null);
  run(m.rules.gap + 0.2);
  assert.ok(m.round === 2 && m.tankOf('p0').ai, '下一回合仍由電腦接手');
  m.setAway('p0', false);
  assert.ok(!m.tankOf('p0').ai, '重新連線拿回控制');
}

{
  const top = customTank({ speed: 'turbo', weapon: 'shell', max: 8, bounces: 3, mines: 0 });
  assert.deepEqual([top.speed, top.max, top.gun.bounces, top.dodge], [200, 8, 3, 1], '超快、8 發、反彈 3 次');
  const strong = customTank({ speed: 'slow', weapon: 'shell', max: 1, bounces: 0, mines: 0 });
  const m = new Match(open, duo(), { rng: seeded(11), rules: { delay: 0 }, tank: { speed: 'slow', weapon: 'shell', max: 1, bounces: 0, mines: 0 } }), [a] = m.world.tanks;
  assert.deepEqual([a.type.speed, a.type.gun.bounces, a.type.max, a.type.mines], [strong.speed, 0, 1, 0]);
  a.cool = 0;
  assert.ok(m.world.fire(a, 0));
  a.cool = 0;
  assert.equal(m.world.fire(a, 0), false, '彈數 1 只能有一發在場上');
  assert.equal(m.world.dropMine(a), false, '地雷 0 不能放');
  assert.equal(TYPES.player.gun.bounces, 1, '自訂性能不能改到單人模式');
  const g = new Match(open, duo(), { rng: seeded(12), rules: { delay: 0 }, tank: { speed: 'fast', weapon: 'shell', max: 0, bounces: 1, mines: 3 } }), [c] = g.world.tanks;
  c.cool = 0;
  assert.equal(g.world.fire(c, 0), false, '子彈 0 不能開火');
  assert.ok(g.world.dropMine(c), '只有地雷也能玩');
  const bots = new Match(open, [0, 1].map((team) => ({ id: 'b' + team, name: 'b', team, bot: true })), { rng: seeded(13), rules: { delay: 0 }, tank: { speed: 'fast', weapon: 'shell', max: 0, bounces: 1, mines: 3 } });
  let laid = 0;
  for (let i = 0; i < 120 * 20; i++) { bots.step(1 / 120); laid += bots.world.events.filter((e) => e.e === 'mine').length; bots.world.events.length = 0; }
  assert.ok(laid >= 3, `只有地雷時電腦也會放雷（${laid} 顆）`);
  const big = new Match(open, duo(), { rng: seeded(14), rules: { delay: 0 }, tank: { speed: 'turbo', weapon: 'shell', max: 8, bounces: 3, mines: 0 } }), [d] = big.world.tanks;
  d.x = 400; d.y = 260;
  let shot = 0;
  for (let i = 0; i < 9; i++) { d.cool = 0; if (big.world.fire(d, (i / 9) * Math.PI * 2)) shot++; }
  assert.equal(shot, 8, '彈數 8 時場上最多 8 發');
  assert.equal(big.world.bullets.at(-1).bounces, 3, '子彈可以反彈 3 次');
  big.world.bullets.length = 0;
  d.x = 100;
  big.control('p0', { x: 1, y: 0 });
  for (let i = 0; i < 30; i++) big.step(1 / 120);
  const x0 = d.x;
  for (let i = 0; i < 60; i++) big.step(1 / 120);
  assert.ok(Math.abs(d.x - x0 - 100) < 3, `超快每秒 200（半秒走了 ${(d.x - x0).toFixed(1)}）`);
}

for (const ff of [false, true]) {
  const roster = [{ id: 'x', name: 'x', team: 0, bot: true }, { id: 'y', name: 'y', team: 0, bot: true }, { id: 'z', name: 'z', team: 1, bot: true }];
  const m = new Match(open, roster, { rng: seeded(21), rules: { delay: 0, ff }, tank: { speed: 'turbo', weapon: 'shell', max: 1, bounces: 1, mines: 0 } });
  const w = m.world, [x, y, z] = w.tanks;
  Object.assign(x, { x: 400, y: 260 }); Object.assign(y, { x: 100, y: 260 }); Object.assign(z, { x: 800, y: 40 });
  const shot = (owner, bounced) => ({ id: 900, x: 300, y: 260, dx: 1, dy: 0, speed: 245, r: 4, bounces: 0, look: 'shell', owner, team: owner.team, age: 0, bounced, alive: true });
  for (const [b, what] of [[shot(y, false), '隊友的子彈'], [shot(x, true), '自己反彈回來的子彈']]) {
    w.bullets = [b];
    x.brain.think = 0; x.brain.dodge = null;
    updateAI(w, x, 1 / 120);
    if (ff) assert.ok(x.brain.dodge && !x.brain.dodge.idle, `友傷開啟時要躲${what}`);
    else assert.equal(x.brain.dodge, null, `友傷關閉時不用躲${what}`);
  }
}
{
  const shots = {};
  for (const ff of [false, true]) {
    let n = 0;
    for (const a of ARENAS) {
      const roster = Array.from({ length: 10 }, (_, i) => ({ id: 'b' + i, name: 'b', team: i < 5 ? 0 : 1, bot: true }));
      const m = new Match(a, roster, { rng: seeded(31), rules: { delay: 0, ff } });
      for (let i = 0; i < 120 * 30; i++) { m.step(1 / 120); n += m.world.events.filter((e) => e.e === 'fire').length; m.world.events.length = 0; }
    }
    shots[ff] = n;
  }
  assert.ok(shots[false] > shots[true], `友傷關閉時隊友擋在中間也能開火（關 ${shots[false]} 發、開 ${shots[true]} 發）`);
  console.log(`5v5 電腦 30 秒開火數：友傷關 ${shots[false]}、友傷開 ${shots[true]}`);
}

const N = Number(process.argv[2] || 2);
console.log('模式  地圖      場數 A勝 B勝 平手 平均比分      平均秒數');
for (const mode of ['tdm', 'rounds']) for (const a of ARENAS) {
  const win = [0, 0, 0], sum = [0, 0];
  let sec = 0;
  for (let g = 0; g < N; g++) {
    const roster = Array.from({ length: 10 }, (_, i) => ({ id: 'b' + i, name: 'b' + i, team: i < 5 ? 0 : 1, bot: true }));
    const m = new Match(a, roster, { mode, rng: seeded(g * 77 + 5), rules: mode === 'tdm' ? { time: 120 } : { target: 3 } });
    let t = 0;
    while (!m.over && t < 900) {
      m.step(1 / 120); t += 1 / 120;
      m.world.events.length = 0;
      for (const tk of m.world.tanks) if (tk.alive) assert.ok(m.world.open(Math.floor(tk.x / CELL), Math.floor(tk.y / CELL)), `${a.name} 戰車跑進障礙物`);
    }
    assert.ok(m.over, `${a.name} ${mode} 打不完`);
    win[m.winner < 0 ? 2 : m.winner]++;
    sum[0] += m.score[0]; sum[1] += m.score[1];
    sec += t;
  }
  assert.ok(sum[0] + sum[1] >= N * 3, `${a.name} 打不起來`);
  console.log(`${mode === 'tdm' ? '死鬥' : '回合'}  ${a.name.padEnd(6, '　')} ${N}    ${win.join('   ')}   ${(sum[0] / N).toFixed(1)} : ${(sum[1] / N).toFixed(1)}   ${(sec / N).toFixed(0)}`);
}
{
  const r = new Room('COOP', { net: 'host', kind: 'coop' }), s = r.state;
  assert.equal(s.slots.length, 2, '雙人房兩個位子');
  assert.equal(s.ff, true, '雙人冒險預設開友傷');
  assert.ok(r.apply('h', { type: 'join', name: '房主', reach: 12 }));
  assert.ok(r.apply('g', { type: 'join', name: '同學', reach: 25 }));
  assert.ok(r.apply('x', { type: 'join', name: '路人' }));
  assert.deepEqual(s.slots.map((p) => p.id), ['h', 'g']);
  assert.equal(s.bench[0].id, 'x', '第三人進觀眾席');
  assert.equal(r.teamOf(1), 0, '兩人同一隊');
  assert.equal(r.apply('h', { type: 'bot', slot: 1, on: false }), false, '雙人房沒有電腦');
  assert.equal(r.apply('h', { type: 'mode', mode: 'rounds' }), false);
  assert.equal(r.apply('h', { type: 'arena', arena: ARENAS[1].id }), false);
  assert.equal(r.apply('h', { type: 'tank', key: 'max', value: 3 }), false);
  assert.equal(r.apply('h', { type: 'level', level: 19 }), false, '房主沒到過第 20 關');
  assert.equal(r.apply('h', { type: 'level', level: 5 }), false, '只能從存檔點開始');
  assert.equal(r.apply('g', { type: 'level', level: 9 }), false, '只有房主能選');
  assert.ok(r.apply('h', { type: 'level', level: 9 }));
  assert.equal(r.apply('h', { type: 'start' }), false, '2P 要準備');
  assert.ok(r.apply('g', { type: 'ready', on: true }));
  assert.ok(r.apply('h', { type: 'ff', on: false }));
  assert.ok(s.slots[1].ready, '改設定不用重新準備');
  assert.ok(r.apply('h', { type: 'host', to: 'x' }));
  assert.equal(s.start, 0, '換房主後存檔點不能超過新房主的進度');
  assert.ok(r.apply('x', { type: 'host', to: 'g' }));
  assert.ok(r.apply('g', { type: 'level', level: 19 }));
  assert.ok(r.apply('g', { type: 'leave' }));
  assert.equal(s.host, 'h');
  assert.equal(s.start, 9, '房主離開後改成新房主到過的存檔點');
  assert.equal(r.apply('h', { type: 'start' }), false, '少一人不能開');
  assert.ok(r.apply('x', { type: 'seat', slot: 1 }));
  assert.ok(r.apply('x', { type: 'ready', on: true }));
  assert.ok(r.apply('h', { type: 'start' }));
  const m = r.createMatch(null, { rng: seeded(5) });
  assert.ok(m instanceof Campaign);
  assert.equal(m.level, 9);
  assert.equal(m.rules.ff, false);
  assert.deepEqual(m.world.tanks.filter((t) => t.owner).map((t) => t.team), [0, 0]);
  assert.deepEqual(m.world.tanks.filter((t) => t.owner).map((t) => t.kind), ['player', 'player'], '用玩家戰車');
}

{
  const roster = [{ id: 'a', name: 'A', team: 0 }, { id: 'b', name: 'B', team: 0 }];
  const run = (m, sec) => { const ev = []; for (let t = 0; t < sec; t += 1 / 120) { m.step(1 / 120); ev.push(...m.events.splice(0)); m.world.events.length = 0; } return ev; };
  const m = new Campaign(roster, { start: 14, rng: seeded(9) });
  run(m, COOP.delay + 0.1);
  m.world.kill(m.tankOf('a'), null);
  assert.deepEqual(run(m, 1).map((e) => e.e), [], '一人被擊毀時繼續');
  const a = m.tankOf('b');
  assert.ok(a.alive);
  for (const t of m.world.enemies) m.world.kill(t, a);
  let ev = run(m, 0.1);
  assert.deepEqual(ev.map((e) => e.e), ['clear']);
  assert.equal(m.control('b', { fire: true }), undefined, '過關後不能開火');
  ev = run(m, COOP.clear);
  assert.deepEqual(ev.map((e) => e.e), ['newLevel']);
  assert.equal(m.level, 15);
  assert.ok(m.tankOf('a').alive, '被擊毀的人下一關復活');
  run(m, COOP.delay + 0.1);
  for (const t of m.world.tanks) if (t.owner) m.world.kill(t, null);
  ev = run(m, 0.1);
  assert.deepEqual(ev.map((e) => [e.e, e.next]), [['fail', 9]], '兩人都被擊毀回到第 10 關');
  run(m, COOP.fail);
  assert.equal(m.home, 9, '全滅後回到房間，從第 10 關開始');
  assert.ok(m.held && !m.over, '全滅後不再換關也不算結束');
  const last = new Campaign(roster, { start: LEVELS.length - 1, rng: seeded(3) });
  run(last, COOP.delay + 0.1);
  for (const t of last.world.enemies) last.world.kill(t, last.tankOf('a'));
  run(last, COOP.clear + 0.2);
  assert.ok(last.over && last.winner === 0, '打完最後一關就結束');
  const p = new Campaign(roster, { start: 0, rng: seeded(4) });
  p.paused = 'a';
  assert.equal(p.control('a', { fire: true, x: 1, y: 0 }), undefined, '暫停時不能操作');
}

console.log('對戰框架檢查通過');
