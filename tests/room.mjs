import assert from 'node:assert/strict';
import { ARENAS } from '../src/arenas.js';
import { MATCH, Match } from '../src/match.js';
import { Room } from '../src/room.js';
import { World } from '../src/world.js';
import { CELL, COLS, ROWS, TYPES } from '../src/config.js';
import { seeded } from '../src/util.js';

assert.equal(new Set(ARENAS.map((a) => a.id)).size, ARENAS.length, '地圖 id 重複');
for (const a of ARENAS) {
  assert.equal(a.map.length, ROWS, `${a.name} 列數`);
  for (const row of a.map) { assert.equal(row.length, COLS, `${a.name} 列長`); assert.match(row, /^[.#x~ab]+$/); }
  const w = new World(a, { rng: seeded(1) }), [A, B] = w.spawns;
  assert.equal(A.length, MATCH.size, `${a.name} A 隊出生點`);
  assert.equal(B.length, MATCH.size, `${a.name} B 隊出生點`);
  const reach = w.bfs(A[0].x, A[0].y).dist;
  for (const p of [...A, ...B]) assert.ok(reach[Math.floor(p.y / CELL) * COLS + Math.floor(p.x / CELL)] >= 0, `${a.name} 有出生點走不出去`);
  for (const p of A) for (const q of B) assert.ok(!w.sees(p.x, p.y, q.x, q.y, 2), `${a.name} 出生點 (${p.x / CELL | 0},${p.y / CELL | 0}) 和 (${q.x / CELL | 0},${q.y / CELL | 0}) 互相看得到`);
}

{
  const r = new Room('r1'), s = r.state;
  for (let i = 0; i < 10; i++) assert.ok(r.apply('u' + i, { type: 'join', name: '玩家' + i }));
  assert.equal(r.apply('u10', { type: 'join' }), false, '滿房不能再進');
  assert.equal(s.slots.filter((p, i) => p && r.teamOf(i) === 0).length, 5, '自動平均分隊');
  assert.equal(r.apply('u1', { type: 'arena', arena: 'container-yard' }), false, '只有房主能換圖');
  assert.ok(r.apply('u0', { type: 'arena', arena: 'container-yard' }));
  assert.equal(r.apply('u0', { type: 'arena', arena: '不存在' }), false);
  assert.equal(r.apply('u0', { type: 'start' }), false, '有人沒準備不能開始');
  assert.ok(r.apply('u9', { type: 'leave' }));
  const free = s.slots.indexOf(null);
  assert.equal(r.apply('u1', { type: 'seat', slot: r.seatOf('u2') }), false, '不能坐別人的位子');
  assert.ok(r.apply('u2', { type: 'seat', slot: free }));
  for (let i = 1; i < 9; i++) assert.ok(r.apply('u' + i, { type: 'ready', on: true }));
  assert.ok(r.apply('u0', { type: 'start' }));
  assert.equal(r.apply('u1', { type: 'seat', slot: 0 }), false, '開打後不能換位子');
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, '狀態要能直接序列化');
  const m = r.createMatch('u3', { rng: seeded(3) });
  assert.equal(m.arena.id, 'container-yard');
  assert.equal(m.world.tanks.length, 10);
  assert.equal(m.world.tanks.filter((t) => t.ai).length, 1, '空位由電腦補上');
  assert.equal(m.world.player.owner, 'u3');
  assert.ok(r.apply('u0', { type: 'leave' }));
  assert.notEqual(s.host, 'u0', '房主離開要換人');
}

const open = { map: Array.from({ length: ROWS }, (_, r) => (r === 0 || r === 2 ? 'a.......b' : '.........').padEnd(COLS, '.')) };
const duo = () => [0, 0, 1, 1].map((team, i) => ({ id: 'p' + i, team, bot: false }));
{
  const m = new Match(open, duo(), { rng: seeded(4), rules: { delay: 0, respawn: 2, goal: 2 } }), w = m.world, [a, a2, b] = w.tanks;
  const run = (sec) => { for (let i = 0; i < sec * 120; i++) { m.step(1 / 120); w.events.length = 0; } };
  a.cool = a2.cool = 0;
  a.x = a2.x = 60; a.y = 60; a2.y = 110;
  m.control('p0', { x: 0, y: 0, aim: Math.PI / 2, fire: true });
  run(1);
  assert.ok(a2.alive && m.score[0] === 0, '不會打到隊友');
  a.x = 60; a.y = b.y;
  a.cool = 0;
  m.control('p0', { aim: 0, fire: true });
  run(1.6);
  assert.ok(!b.alive, '打得到敵人');
  assert.deepEqual(m.score, [1, 0]);
  assert.deepEqual([a.kills, b.deaths], [1, 1]);
  run(2);
  assert.ok(b.alive, '時間到要重生');
  const x = b.x;
  m.control('p2', { x: -5, y: 0 });
  run(0.5);
  assert.ok(x - b.x > 20 && x - b.x <= TYPES.player.speed * 0.5 + 1, '移動量不能超過上限');
  w.damage(b, a, 9, null);
  m.score[0] = 2; m.step(1 / 120);
  assert.ok(m.over && m.winner === 0, '達標結束');
}

const N = Number(process.argv[2] || 2);
console.log('地圖      場數 A勝 B勝 平手 平均比分      平均秒數');
for (const a of ARENAS) {
  const win = [0, 0, 0], sum = [0, 0];
  let sec = 0;
  for (let g = 0; g < N; g++) {
    const m = new Match(a, Array.from({ length: 10 }, (_, i) => ({ id: 'b' + i, team: i < 5 ? 0 : 1, bot: true })), { rng: seeded(g * 77 + 5), rules: { time: 120, goal: 15 } });
    while (!m.over) {
      m.step(1 / 120);
      m.world.events.length = 0;
      for (const t of m.world.tanks) if (t.alive) assert.ok(m.world.open(Math.floor(t.x / CELL), Math.floor(t.y / CELL)), `${a.name} 戰車跑進障礙物`);
    }
    win[m.winner < 0 ? 2 : m.winner]++;
    sum[0] += m.score[0]; sum[1] += m.score[1];
    sec += m.clock;
  }
  assert.ok(sum[0] + sum[1] > N * 5, `${a.name} 打不起來`);
  console.log(`${a.name.padEnd(6, '　')} ${N}    ${win.join('   ')}   ${(sum[0] / N).toFixed(1)} : ${(sum[1] / N).toFixed(1)}   ${(sec / N).toFixed(0)}`);
}
console.log('對戰框架檢查通過');
