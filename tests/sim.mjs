import assert from 'node:assert/strict';
import { LEVELS } from '../src/levels.js';
import { World, FLOOR } from '../src/world.js';
import { CELL, STEP } from '../src/config.js';
import { seeded } from '../src/util.js';

const rows = [];
let bad = 0;
const runs = Number(process.argv[2] || 3), coop = process.argv[3] === 'coop';
const ROSTER = [{ id: 'a', name: 'A', team: 0, bot: true }, { id: 'b', name: 'B', team: 0, bot: true }];
LEVELS.forEach((lv, n) => {
  let wins = 0, time = 0, shots = 0, maxB = 0, kills = 0;
  for (let k = 0; k < runs; k++) {
    const w = coop ? new World(lv, { rng: seeded(n * 31 + k), coop, roster: ROSTER }) : new World(lv, { rng: seeded(n * 31 + k), demo: true });
    const up = () => w.tanks.some((x) => x.alive && x.team === 0);
    let t = 0;
    for (; t < 150 && up() && w.enemies.length; t += STEP) {
      w.step(STEP);
      for (const e of w.events) { if (e.e === 'fire') shots++; if (e.e === 'kill' && e.tank.team === 1) kills++; }
      w.events.length = 0;
      maxB = Math.max(maxB, w.bullets.length);
      for (const tk of w.tanks) {
        if (!tk.alive) continue;
        if (!Number.isFinite(tk.x + tk.y + tk.hull + tk.turret)) { console.log(`第 ${n + 1} 關 ${tk.type.name} 數值壞掉`); bad++; return; }
        const c = Math.floor(tk.x / CELL), r = Math.floor(tk.y / CELL);
        if (w.tile(c, r) !== FLOOR) { console.log(`第 ${n + 1} 關 ${tk.type.name} 卡進障礙物 (${c},${r})`); bad++; return; }
        if (tk.live < 0 || tk.live > tk.type.max + 12) { console.log(`第 ${n + 1} 關 ${tk.type.name} 子彈計數異常 ${tk.live}`); bad++; return; }
      }
    }
    for (const tk of w.tanks) {
      const own = w.bullets.filter((b) => b.owner === tk).length;
      if (own !== tk.live) { console.log(`第 ${n + 1} 關 ${tk.type.name} 子彈計數 ${tk.live} 與實際 ${own} 不符`); bad++; }
    }
    if (!w.enemies.length && up()) wins++;
    time += t;
  }
  rows.push(`${String(n + 1).padStart(3)} ${lv.name.padEnd(5, '　')} 勝 ${wins}/${runs}  平均 ${(time / runs).toFixed(0).padStart(3)} 秒  擊毀 ${kills}  發射 ${shots}  同時子彈最多 ${maxB}`);
});
console.log(rows.join('\n'));
assert.equal(bad, 0);
console.log('模擬檢查通過');
