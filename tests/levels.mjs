import { LEVELS } from '../src/levels.js';
import { World } from '../src/world.js';
import { COLS, ROWS, CELL } from '../src/config.js';
import { seeded } from '../src/util.js';

const problems = [];
LEVELS.forEach((lv, n) => {
  const tag = `第 ${n + 1} 關 ${lv.name}`, before = problems.length;
  if (lv.map.length !== ROWS) { problems.push(`${tag}: ${lv.map.length} 列`); return; }
  lv.map.forEach((r, i) => { if (r.length !== COLS) problems.push(`${tag}: 第 ${i} 列 ${r.length} 字`); if (!/^[.#x~_PQ1-9]+$/.test(r)) problems.push(`${tag}: 第 ${i} 列有怪字元`); });
  if (lv.map.join('').split('P').length !== 2) problems.push(`${tag}: 玩家數不是 1`);
  if (lv.map.join('').split('Q').length !== 2) problems.push(`${tag}: 2P 出生點不是 1 個`);
  if (problems.length > before) return;
  const w = new World(lv, { rng: seeded(n + 1) }), p = w.player, reach = w.bfs(p.x, p.y).dist;
  if (reach.filter((d) => d >= 0).length < 40) problems.push(`${tag}: 玩家活動範圍太小`);
  for (const t of w.enemies) {
    const c = Math.floor(t.x / CELL), r = Math.floor(t.y / CELL), who = `${tag} ${t.type.name}(${c},${r})`;
    if (!lv.melee && !lv.open && w.sees(t.x, t.y, p.x, p.y, 4)) problems.push(`${who} 開場看得到玩家`);
    if (Math.hypot(t.x - p.x, t.y - p.y) < CELL * 5.5) problems.push(`${who} 離玩家太近`);
    if (t.type.speed && !(reach[r * COLS + c] > 0)) problems.push(`${who} 走不到玩家`);
  }
  const two = new World(lv, { rng: seeded(n + 1), coop: true, roster: [{ id: 'a', team: 0 }, { id: 'b', team: 0 }] });
  const q = two.tanks.find((t) => t.owner === 'b');
  if (!q || Math.hypot(q.x - p.x, q.y - p.y) < CELL * 0.9 || Math.hypot(q.x - p.x, q.y - p.y) > CELL * 4.5) problems.push(`${tag}: 2P 出生點要在 1P 旁邊`);
  else {
    const c = Math.floor(q.x / CELL), r = Math.floor(q.y / CELL);
    if (!(reach[r * COLS + c] > 0)) problems.push(`${tag}: 2P 走不到 1P`);
    for (const t of w.enemies) {
      if (!lv.melee && !lv.open && w.sees(t.x, t.y, q.x, q.y, 4)) problems.push(`${tag} ${t.type.name} 開場看得到 2P`);
      if (Math.hypot(t.x - q.x, t.y - q.y) < CELL * 5.5) problems.push(`${tag} ${t.type.name} 離 2P 太近`);
    }
  }
  const es = w.enemies;
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) if (Math.hypot(es[i].x - es[j].x, es[i].y - es[j].y) < CELL * 1.9) problems.push(`${tag}: 敵人擠在一起 ${es[i].type.name}/${es[j].type.name}`);
});
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log(`關卡檢查通過（${LEVELS.length} 關）`);
