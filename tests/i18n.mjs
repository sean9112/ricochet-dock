import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STR } from '../src/lang.js';
import { pick } from '../src/i18n.js';
import { LEVELS } from '../src/levels.js';
import { ARENAS } from '../src/arenas.js';
import { TYPES } from '../src/config.js';

const langs = Object.keys(STR);
assert.deepEqual(langs.sort(), ['en', 'ja', 'ko', 'zh-Hans', 'zh-Hant']);
const keys = new Set(langs.flatMap((l) => Object.keys(STR[l])));
for (const l of langs) for (const k of keys) assert.ok(k in STR[l], `${l} 缺少 ${k}`);
for (const l of langs) {
  const d = STR[l];
  assert.equal(d.levelNames.length, LEVELS.length, `${l} 關卡名稱數量`);
  assert.equal(d.zones.length, 3, `${l} 區域名稱`);
  for (const a of ARENAS) assert.ok(d.arenas[a.id], `${l} 缺少場地 ${a.id}`);
  for (const k of Object.keys(TYPES)) assert.ok(d.tanks[k], `${l} 缺少戰車 ${k}`);
  for (const k of keys) {
    const v = d[k];
    if (typeof v === 'string') {
      const want = STR['zh-Hant'][k];
      if (typeof want !== 'string') continue;
      const need = [...want.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
      const got = [...v.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
      assert.equal(got, need, `${l} ${k} 的參數`);
    } else if (typeof v === 'function') assert.equal(typeof v({ n: 2, s: 1, name: 'x', team: 'A', code: 'ABCD', a: 1, b: 2, mode: 'x' }), 'string');
  }
}

const used = new Set();
const src = ['main.js', 'multi.js', 'bake.js', 'stage.js'].map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
for (const m of src.matchAll(/\b(?:t|T|tr)\('([A-Za-z0-9]+)'/g)) used.add(m[1]);
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
for (const m of html.matchAll(/data-t(?:-label|-hint)?="([A-Za-z0-9]+)"/g)) used.add(m[1]);
for (const k of used) assert.ok(k in STR.en, `程式用到不存在的字串 ${k}`);
assert.ok(!/[\u4e00-\u9fff]/.test(html.replace(/<!--[\s\S]*?-->/g, '')), 'index.html 不能有寫死的中文');

const cases = [[['zh-TW'], 'zh-Hant'], [['zh-HK'], 'zh-Hant'], [['zh-Hant-TW'], 'zh-Hant'], [['zh-CN'], 'zh-Hans'], [['zh'], 'zh-Hans'], [['zh-SG'], 'zh-Hans'],
  [['ja-JP'], 'ja'], [['ko-KR'], 'ko'], [['en-US'], 'en'], [['fr-FR'], 'en'], [['de', 'ja'], 'ja'], [[], 'en']];
for (const [list, want] of cases) assert.equal(pick(list), want, `${list} → ${want}`);
console.log(`多語言檢查通過（${langs.length} 種語言，${keys.size} 個字串）`);
