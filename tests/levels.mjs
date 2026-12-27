import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels.js';
import { World } from '../src/world.js';
import { COLS, ROWS, CELL } from '../src/config.js';
import { seeded } from '../src/util.js';

const problems = [];
LEVELS.forEach((lv, n) => {
  const tag = `第 ${n + 1} 關 ${lv.name}`, before = problems.length;
  if (lv.map.length !== ROWS) { problems.push(`${tag}: ${lv.map.length} 列`); return; }
  lv.map.forEach((r, i) => { if (r.length !== COLS) problems.push(`${tag}: 第 ${i} 列 ${r.length} 字`); if (!/^[.#x~P1-9B]+$/.test(r)) problems.push(`${tag}: 第 ${i} 列有怪字元`); });
  if (lv.map.join('').split('P').length !== 2) problems.push(`${tag}: 玩家數不是 1`);
  if (problems.length > before) return;
  const w = new World(lv, { rng: seeded(n + 1) }), p = w.player, reach = w.bfs(p.x, p.y).dist;
  if (reach.filter((d) => d >= 0).length < 40) problems.push(`${tag}: 玩家活動範圍太小`);
  if (!!lv.boss !== w.enemies.some((t) => t.kind === 'B')) problems.push(`${tag}: 旗艦設定不一致`);
  for (const t of w.enemies) {
    const c = Math.floor(t.x / CELL), r = Math.floor(t.y / CELL), who = `${tag} ${t.type.name}(${c},${r})`;
    if (w.sees(t.x, t.y, p.x, p.y, 4)) problems.push(`${who} 開場看得到玩家`);
    if (Math.hypot(t.x - p.x, t.y - p.y) < CELL * 5.5) problems.push(`${who} 離玩家太近`);
    if (t.type.speed && !(reach[r * COLS + c] > 0)) problems.push(`${who} 走不到玩家`);
  }
  const es = w.enemies;
  for (let i = 0; i < es.length; i++) for (let j = i + 1; j < es.length; j++) if (Math.hypot(es[i].x - es[j].x, es[i].y - es[j].y) < CELL * 1.9) problems.push(`${tag}: 敵人擠在一起 ${es[i].type.name}/${es[j].type.name}`);
});
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log(`關卡檢查通過（${LEVELS.length} 關）`);
