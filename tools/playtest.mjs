import fs from 'node:fs';
import { LEVELS } from '../src/levels.js';
import { ARENAS } from '../src/arenas.js';
import { World } from '../src/world.js';
import { Match } from '../src/match.js';
import { STEP, W, H, CELL } from '../src/config.js';
import { seeded } from '../src/util.js';

const [what, runsArg, file] = process.argv.slice(2);
if (!what) {
  console.log('用法：node tools/playtest.mjs <關卡編號|對戰地圖 id> [局數] [地圖.json]');
  process.exit(1);
}
const runs = Number(runsArg) || 64;
const custom = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
const PILOT = { wits: 0.45, err: 0.07, dodge: 0.45 };
const edge = (b) => (b.x < 12 || b.y < 12 || b.x > W - 12 || b.y > H - 12 ? '先撞外牆' : '先撞結構');

function watcher(w) {
  const first = new Map();
  let before = new Map();
  return {
    pre() { before = new Map(w.bullets.map((b) => [b, b.bounces])); },
    post(onKill) {
      for (const b of w.bullets) {
        const n = before.get(b);
        if (n !== undefined && b.bounces < n && !first.has(b)) first.set(b, edge(b));
      }
      const blasts = w.events.filter((e) => e.e === 'blast');
      for (const e of w.events) {
        if (e.e !== 'kill') continue;
        let how = '其他';
        if (blasts.some((b) => Math.hypot(b.x - e.x, b.y - e.y) < b.r + 20)) how = '地雷';
        else {
          const gone = [...before.keys()].filter((b) => !w.bullets.includes(b))
            .sort((a, b) => Math.hypot(a.x - e.x, a.y - e.y) - Math.hypot(b.x - e.x, b.y - e.y))[0];
          if (gone && Math.hypot(gone.x - e.x, gone.y - e.y) <= 40) how = first.get(gone) || '直射';
        }
        onKill(e, how);
      }
    },
  };
}

const list = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join('、');
const pct = (o, n) => Object.entries(o).map(([k, v]) => `${k} ${Math.round((v / Math.max(1, n)) * 100)}%`).join('、');

function level(n) {
  const base = LEVELS[n - 1];
  if (!base) throw new Error(`沒有第 ${n} 關`);
  const lv = custom ? { ...base, map: custom } : base;
  const by = {};
  let wins = 0, frac = 0, time = 0, mines = 0, crates = 0;
  for (let k = 0; k < runs; k++) {
    const w = new World(lv, { rng: seeded((n - 1) * 31 + k + 1000), demo: true });
    w.player.type = { ...w.player.type, ...PILOT };
    const total = w.enemies.length, up = () => w.tanks.some((t) => t.alive && t.team === 0), watch = watcher(w);
    let t = 0;
    for (; t < 150 && up() && w.enemies.length; t += STEP) {
      watch.pre();
      w.step(STEP);
      for (const e of w.events) {
        if (e.e === 'mine' && e.tank.team !== 0) mines++;
        if (e.e === 'crateBreak') crates++;
      }
      watch.post((e, how) => {
        if (e.tank.team !== 0) return;
        const who = e.by && e.by.type ? e.by.type.name : '其他';
        (by[who] ||= {})[how] = (by[who][how] || 0) + 1;
      });
      w.events.length = 0;
    }
    if (!w.enemies.length && up()) wins++;
    frac += (total - w.enemies.length) / total;
    time += t;
  }
  console.log(`第 ${n} 關 ${lv.name}${custom ? `（${file}）` : ''}，${runs} 局`);
  console.log(`勝率 ${Math.round((wins / runs) * 100)}%｜擊毀比例 ${Math.round((frac / runs) * 100)}%｜平均存活 ${Math.round(time / runs)} 秒｜敵方放雷 ${(mines / runs).toFixed(1)}/局｜炸開木箱 ${(crates / runs).toFixed(1)}/局`);
  const sum = (o) => Object.values(o).reduce((x, y) => x + y, 0);
  for (const [who, how] of Object.entries(by).sort((a, b) => sum(b[1]) - sum(a[1]))) console.log(`  ${who}：${list(how)}`);
}

const PRESETS = {
  標準: undefined,
  火箭: { speed: 'fast', weapon: 'rocket', max: 2, bounces: 0, mines: 2 },
  反彈: { speed: 'slow', weapon: 'shell', max: 5, bounces: 2, mines: 0 },
  地雷: { speed: 'fast', weapon: 'shell', max: 1, bounces: 1, mines: 5 },
};

function arena(id) {
  const base = ARENAS.find((a) => a.id === id);
  if (!base) throw new Error(`沒有對戰地圖 ${id}，可用：${ARENAS.map((a) => a.id).join('、')}`);
  const ar = custom ? { ...base, map: custom } : base;
  console.log(`對戰地圖 ${ar.name}${custom ? `（${file}）` : ''}，5 對 5 電腦團隊死鬥，每種設定 ${runs} 場 × 120 秒`);
  for (const [name, tank] of Object.entries(PRESETS)) {
    const how = { 直射: 0, 先撞結構: 0, 先撞外牆: 0, 地雷: 0, 其他: 0 }, row = { 上: 0, 中: 0, 下: 0 }, col = { A側: 0, 中央: 0, B側: 0 };
    let kills = 0, sec = 0, crates = 0, far = 0, direct = 0;
    for (let g = 0; g < runs; g++) {
      const roster = Array.from({ length: 10 }, (_, i) => ({ id: 'b' + i, name: 'b' + i, team: i < 5 ? 0 : 1, bot: true }));
      const m = new Match(ar, roster, { mode: 'tdm', rng: seeded(g * 97 + 13), rules: { time: 120, delay: 0 }, tank });
      let t = 0, w = null, watch = null;
      while (!m.over && t < 200) {
        if (m.world !== w) { w = m.world; watch = watcher(w); }
        watch.pre();
        m.step(STEP); t += STEP;
        for (const e of w.events) if (e.e === 'crateBreak') crates++;
        watch.post((e, k) => {
          kills++; how[k]++;
          if (k === '直射' && e.by) { far += Math.hypot(e.by.x - e.x, e.by.y - e.y) / CELL; direct++; }
          const r = e.y / CELL, c = e.x / CELL;
          row[r < 4 ? '上' : r < 9 ? '中' : '下']++;
          col[c < 7 ? 'A側' : c < 14 ? '中央' : 'B側']++;
        });
        w.events.length = 0;
      }
      sec += t;
    }
    console.log(`  ${name}｜每分鐘擊殺 ${(kills / (sec / 60)).toFixed(1)}｜${pct(how, kills)}｜位置 ${pct(row, kills)}｜${pct(col, kills)}｜直射平均距離 ${(far / Math.max(1, direct)).toFixed(1)} 格｜炸開木箱 ${(crates / runs).toFixed(1)}/場`);
  }
}

if (/^\d+$/.test(what)) level(Number(what));
else arena(what);
