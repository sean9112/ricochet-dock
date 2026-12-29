import { TYPES, ORDER } from './config.js';
import { LEVELS, ZONE_RANGE, CHECK } from './levels.js';
import { LANG, levelName, tankName, zoneName } from './i18n.js';

document.documentElement.lang = LANG;
const lang = new URLSearchParams(location.search).get('lang');
const link = (n) => `./?dev=${n + 1}${lang ? `&lang=${encodeURIComponent(lang)}` : ''}`;
if (lang) document.getElementById('back').href = `./?lang=${encodeURIComponent(lang)}`;

const PAINT = { '#': '#8f9cc7', x: '#d9a46c', '~': '#8fd3ea', _: '#e3ddd0' };

function thumb(lv) {
  const c = document.createElement('canvas'), k = 10;
  c.width = 21 * k * 2; c.height = 13 * k * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  lv.map.forEach((row, r) => [...row].forEach((ch, col) => {
    const x = col * k, y = r * k;
    if (PAINT[ch]) { g.fillStyle = PAINT[ch]; g.fillRect(x, y, k, k); return; }
    const tank = ch === 'P' ? '#3d7be0' : ch === 'Q' ? '#5cc48a' : TYPES[ch] ? TYPES[ch].body : null;
    if (!tank) return;
    g.fillStyle = tank; g.strokeStyle = '#2a3062'; g.lineWidth = 1.6;
    g.beginPath(); g.arc(x + k / 2, y + k / 2, k * 0.42, 0, Math.PI * 2); g.fill(); g.stroke();
  }));
  return c;
}

const list = document.getElementById('list');
ZONE_RANGE.forEach(([a, b], z) => {
  const h = document.createElement('h2');
  h.textContent = `${zoneName(z)}　${a + 1}–${b}`;
  const grid = document.createElement('div');
  grid.className = 'grid';
  for (let n = a; n < b; n++) {
    const lv = LEVELS[n], card = document.createElement('a');
    card.href = link(n);
    if (CHECK(n) === n) card.className = 'cp';
    const count = {};
    for (const ch of lv.map.join('')) if (TYPES[ch]) count[ch] = (count[ch] || 0) + 1;
    const name = document.createElement('div');
    name.className = 'name';
    name.innerHTML = `<b>${n + 1}</b>`;
    name.append(levelName(n));
    const foes = document.createElement('div');
    foes.className = 'foes';
    for (const k of ORDER.filter((q) => count[q])) {
      const s = document.createElement('span');
      s.innerHTML = `<i style="background:${TYPES[k].body}"></i>`;
      s.append(`${tankName(k)} ×${count[k]}`);
      foes.append(s);
    }
    card.append(thumb(lv), name, foes);
    grid.append(card);
  }
  list.append(h, grid);
});
