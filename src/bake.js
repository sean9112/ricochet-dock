import { CELL, COLS, ROWS, W, H } from './config.js';
import { WALL, WATER, FLOOR, VOID } from './world.js';
import { layer, random, rr, disc, poly, soft, alpha, mix, drawContainer, drawCrate, TAU, INK } from './sprites.js';
import { t as tr, FONT } from './i18n.js';

export const EDGE = 18, BH = 10, WALL_Z = 18, CRATE_Z = 14, BZ = 9;
export const MX = EDGE + 6, MT = EDGE + BH + 26, MB = EDGE + 8;

export const lampSpots = () => [[-EDGE / 2, -EDGE / 2], [W + EDGE / 2, -EDGE / 2], [-EDGE / 2, H + EDGE / 2], [W + EDGE / 2, H + EDGE / 2], [W / 3, -EDGE / 2], [W * 2 / 3, -EDGE / 2], [W / 3, H + EDGE / 2], [W * 2 / 3, H + EDGE / 2], [-EDGE / 2, H / 2], [W + EDGE / 2, H / 2]];

export function packWalls(world, number, px, skin) {
  const used = new Set(), out = [], rnd = random(number * 13 + 7);
  const free = (c, r) => c < COLS && r < ROWS && world.tile(c, r) === WALL && !used.has(r * COLS + c);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!free(c, r)) continue;
    let a = 1, b = 1;
    while (free(c + a, r)) a++;
    while (free(c, r + b)) b++;
    const horiz = a >= b, run = Math.max(a, b), n = run === 1 ? 1 : run === 4 ? 2 : Math.min(3, run);
    const w = horiz ? n : 1, h = horiz ? 1 : n;
    for (let i = 0; i < n; i++) used.add((r + (horiz ? 0 : i)) * COLS + c + (horiz ? i : 0));
    const [img, g] = layer(w * CELL, h * CELL + WALL_Z, px);
    g.translate(0, WALL_Z);
    const no = Math.floor(rnd() * 1000);
    drawContainer(g, w * CELL, h * CELL, WALL_Z, no, skin);
    out.push({ x: c * CELL, y: r * CELL, w: w * CELL, h: h * CELL, img });
  }
  return out;
}

export function crateImage(px, skin) {
  const [c, g] = layer(CELL, CELL + CRATE_Z, px);
  g.translate(0, CRATE_Z);
  drawCrate(g, CELL, CRATE_Z, skin);
  return c;
}

export function crateShadow(zone, px) {
  const [c, g] = layer(CELL + 30, CELL + 30, px), [dx, dy] = zone.shadow;
  soft(g, alpha(zone.shadowC, zone.shadowA), 5, () => poly(g, [[3, 3], [37, 3], [37 + dx * 0.8, 3 + dy * 0.8], [37 + dx * 0.8, 37 + dy * 0.8], [3 + dx * 0.8, 37 + dy * 0.8], [3, 37]]));
  return c;
}

const cache = {};
function radial(size, stops) {
  const [c, g] = layer(size, size, 1), f = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [k, col] of stops) f.addColorStop(k, col);
  g.fillStyle = f; g.fillRect(0, 0, size, size);
  return c;
}
const puffOf = (col) => cache['p' + col] || (cache['p' + col] = radial(96, [[0, alpha(col, 1)], [0.5, alpha(col, 0.8)], [0.78, alpha(col, 0.3)], [1, alpha(col, 0)]]));
const glowOf = (col) => cache['g' + col] || (cache['g' + col] = radial(128, [[0, alpha(col, 1)], [0.22, alpha(col, 0.55)], [0.55, alpha(col, 0.14)], [1, alpha(col, 0)]]));
const put = (g, img, x, y, size) => g.drawImage(img, x - size / 2, y - size / 2, size, size);

function paper() {
  if (cache.paper) return cache.paper;
  const S = 256, [c, g] = layer(S, S, 1), img = g.createImageData(S, S), rnd = random(5);
  const grids = [8, 16, 64].map((n) => [n, Float32Array.from({ length: n * n }, rnd)]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0;
    grids.forEach(([n, d], k) => {
      const u = (x / S) * n, w = (y / S) * n, x0 = Math.floor(u), y0 = Math.floor(w);
      const sm = (t) => t * t * (3 - 2 * t), fx = sm(u - x0), fy = sm(w - y0);
      const q = (i, j) => d[(j % n) * n + (i % n)];
      v += [0.5, 0.32, 0.18][k] * ((q(x0, y0) * (1 - fx) + q(x0 + 1, y0) * fx) * (1 - fy) + (q(x0, y0 + 1) * (1 - fx) + q(x0 + 1, y0 + 1) * fx) * fy);
    });
    const i = (y * S + x) * 4, light = v > 0.5, col = light ? [255, 255, 255] : [120, 140, 205];
    img.data[i] = col[0]; img.data[i + 1] = col[1]; img.data[i + 2] = col[2];
    img.data[i + 3] = Math.min(255, Math.abs(v - 0.5) * 420);
  }
  g.putImageData(img, 0, 0);
  return (cache.paper = c);
}
function wash(g, x, y, w, h, a, scale = 1.6) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.globalAlpha = a;
  const s = 256 * scale;
  for (let i = x; i < x + w; i += s) for (let j = y; j < y + h; j += s) g.drawImage(paper(), i, j, s, s);
  g.restore();
}

export function caustics(size = 192, seeds = 17) {
  if (cache['c' + size]) return cache['c' + size];
  const [c, g] = layer(size, size, 1), img = g.createImageData(size, size), rnd = random(77);
  const pts = Array.from({ length: seeds }, () => [rnd() * size, rnd() * size]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let a = 1e9, b = 1e9;
    const wx = x + Math.sin((y / size) * TAU * 2) * 5, wy = y + Math.sin((x / size) * TAU * 2) * 5;
    for (const [px, py] of pts) {
      let dx = Math.abs(wx - px) % size, dy = Math.abs(wy - py) % size;
      dx = Math.min(dx, size - dx); dy = Math.min(dy, size - dy);
      const d = Math.hypot(dx, dy);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    const v = Math.max(0, 1 - (b - a) / 9), i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = v * v * 235;
  }
  g.putImageData(img, 0, 0);
  return (cache['c' + size] = c);
}

function quay(g, rnd, skin) {
  const base = g.createLinearGradient(0, 0, W, H);
  base.addColorStop(0, skin.grout[0]); base.addColorStop(1, skin.grout[1]);
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  const S = CELL * 2;
  for (let y = 0; y < H; y += S) for (let x = 0; x < W; x += S) {
    const c = skin.floor[Math.floor(rnd() * skin.floor.length)], w = Math.min(S, W - x), h = Math.min(S, H - y), k = (x / W + y / H) / 2;
    const f = g.createLinearGradient(x, y, x + w, y + h);
    f.addColorStop(0, mix(c, '#ffffff', 0.45)); f.addColorStop(1, mix(c, skin.grout[1], 0.12 + k * 0.25));
    g.fillStyle = f; rr(g, x + 1, y + 1, w - 2, h - 2, 3); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x + 2, y + h - 4); g.lineTo(x + 2, y + 2); g.lineTo(x + w - 4, y + 2); g.stroke();
  }
  for (let i = 0; i < (W * H) / 9000; i++) { g.globalAlpha = 0.22; put(g, puffOf(skin.moss), rnd() * W, rnd() * H, 30 + rnd() * 50); }
  g.globalAlpha = 1;
  wash(g, 0, 0, W, H, 0.14);
}

function rails(g, skin) {
  for (const y of [16, H - 16]) {
    g.fillStyle = alpha(skin.grout[1], 0.55); g.fillRect(0, y - 3, W, 6);
    g.fillStyle = mix(skin.curb[1], '#ffffff', 0.35); g.fillRect(0, y - 1.6, W, 3.2);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(0, y - 1.6, W, 1);
    for (let x = 14; x < W; x += 28) { g.fillStyle = alpha(skin.curb[1], 0.8); g.fillRect(x, y - 4, 3, 8); }
  }
}

function markings(g, rnd, world, pieces, skin) {
  const paint = skin.paint;
  g.save();
  g.strokeStyle = alpha(paint, 0.75); g.lineWidth = 2.5; g.lineCap = 'round';
  for (const k of pieces) {
    if (Math.max(k.w, k.h) < CELL * 2) continue;
    const x0 = k.x - 4, y0 = k.y - 4, x1 = k.x + k.w + 4, y1 = k.y + k.h + 4, L = 9;
    g.beginPath();
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { g.moveTo(x + sx * L, y); g.lineTo(x, y); g.lineTo(x, y + sy * L); }
    g.stroke();
  }
  g.restore();
  g.save();
  g.globalAlpha = 0.55;
  g.strokeStyle = '#ffffff'; g.lineWidth = 4;
  const band = bandOf(world), my = band ? (band.y - CELL) / 2 : H / 2;
  g.beginPath(); g.arc(W / 2, my, 92, 0, TAU); g.stroke();
  g.lineWidth = 1.5; g.setLineDash([6, 6]); g.beginPath(); g.arc(W / 2, my, 80, 0, TAU); g.stroke(); g.setLineDash([]);
  g.globalAlpha = 1;
  g.restore();
  for (let r = 1; r < ROWS; r += 2) for (let c = 1; c < COLS; c += 2) {
    if (rnd() > 0.22) continue;
    const x = c * CELL, y = r * CELL;
    g.fillStyle = alpha(INK, 0.18); disc(g, x, y + 0.6, 3);
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 2.6, Math.PI, TAU); g.stroke();
  }
  const free = [];
  for (let r = 1; r < ROWS - 1; r++) for (let c = 1; c < COLS - 1; c++) if (world.tile(c, r) === FLOOR && Math.hypot((c + 0.5) * CELL - W / 2, (r + 0.5) * CELL - H / 2) > 110) free.push([c, r]);
  for (let i = 0; i < 2 && free.length; i++) {
    const [c, r] = free.splice(Math.floor(rnd() * free.length), 1)[0], x = (c + 0.5) * CELL, y = (r + 0.5) * CELL;
    g.fillStyle = alpha(INK, 0.22); disc(g, x, y + 1, 10);
    g.fillStyle = mix(skin.curb[1], '#ffffff', 0.25); disc(g, x, y, 9.5);
    g.strokeStyle = alpha(INK, 0.3); g.lineWidth = 1;
    for (let k = -6; k <= 6; k += 3) { const hw = Math.sqrt(81 - k * k) - 1.5; g.beginPath(); g.moveTo(x - hw, y + k); g.lineTo(x + hw, y + k); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.arc(x, y, 9.5, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
  }
}

function drawBollard(g, x, y, s, skin) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = alpha(INK, 0.25); g.beginPath(); g.ellipse(2.5, 2.5, 7, 4.5, 0, 0, TAU); g.fill();
  g.fillStyle = alpha(INK, 0.85); rr(g, -5.6, -9.6, 11.2, 11.6, 4); g.fill();
  g.fillStyle = mix(skin.rubber, '#ffffff', 0.25); rr(g, -4.4, -6, 8.8, 7, [0, 0, 3, 3]); g.fill();
  g.fillStyle = mix(skin.rubber, '#ffffff', 0.55); g.beginPath(); g.ellipse(0, -7, 5.4, 3.4, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(-1.2, -8, 2.4, 1.2, 0, 0, TAU); g.fill();
  g.restore();
}

export const bollardSpots = () => [[W / 6, -EDGE / 2], [W / 2, -EDGE / 2], [W * 5 / 6, -EDGE / 2], [W / 6, H + EDGE / 2], [W / 2, H + EDGE / 2], [W * 5 / 6, H + EDGE / 2], [-EDGE / 2, H / 4], [-EDGE / 2, H * 3 / 4], [W + EDGE / 2, H / 4], [W + EDGE / 2, H * 3 / 4]];

function planks(g, x, y, w, h, skin, along) {
  const [lite, mid, deep] = skin.wood;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const f = g.createLinearGradient(0, y, 0, y + h);
  f.addColorStop(0, mix(lite, '#ffffff', 0.3)); f.addColorStop(1, mid);
  g.fillStyle = f; g.fillRect(x, y, w, h);
  if (along) {
    for (let k = y + h / 3; k < y + h - 1; k += h / 3) { g.fillStyle = alpha(deep, 0.45); g.fillRect(x, k, w, 1); }
    for (let k = x + 23; k < x + w; k += 47) { g.fillStyle = alpha(deep, 0.4); g.fillRect(k, y, 1, h); g.fillStyle = alpha(deep, 0.5); disc(g, k + 3, y + h / 6, 0.8); disc(g, k + 3, y + h * 5 / 6, 0.8); }
  } else {
    for (let k = x + w / 3; k < x + w - 1; k += w / 3) { g.fillStyle = alpha(deep, 0.45); g.fillRect(k, y, 1, h); }
    for (let k = y + 23; k < y + h; k += 47) { g.fillStyle = alpha(deep, 0.4); g.fillRect(x, k, w, 1); }
  }
  g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x, y, w, 1);
  g.restore();
}

function stoneFace(g, x, y, w, h, skin) {
  const f = g.createLinearGradient(0, y, 0, y + h);
  f.addColorStop(0, mix(skin.curb[0], '#ffffff', 0.2)); f.addColorStop(1, skin.curb[1]);
  g.fillStyle = f; g.fillRect(x, y, w, h);
  for (let k = x + 8; k < x + w; k += 22) { g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(k, y + 1, 1, h - 2); }
}

function slips(g, rnd, cells, world, skin) {
  const wet = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && world.tile(c, r) === WATER;
  for (const [c, r] of cells) {
    const x = c * CELL, y = r * CELL;
    if (!wet(c, r - 1) && r > 0) {
      if ((c + r) % 2 === 0) {
        const k = 17;
        g.fillStyle = alpha(INK, 0.6); rr(g, x + k - 0.8, y - 1.5, 7.6, 10, 3.5); g.fill();
        g.fillStyle = mix(skin.rubber, '#ffffff', 0.25); rr(g, x + k, y - 0.8, 6, 8.5, 3); g.fill();
        g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + k + 1.2, y, 1.2, 6.5);
      }
      if (rnd() < 0.2) {
        const lx = x + CELL / 2 - 5;
        g.strokeStyle = mix(skin.curb[1], '#ffffff', 0.3); g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(lx, y + 2); g.lineTo(lx, y + 20); g.moveTo(lx + 10, y + 2); g.lineTo(lx + 10, y + 20); g.stroke();
        g.lineWidth = 1.2; for (let k = y + 6; k < y + 20; k += 4.5) { g.beginPath(); g.moveTo(lx, k); g.lineTo(lx + 10, k); g.stroke(); }
      }
    }
    for (let i = 0; i < 2; i++) {
      if (rnd() > 0.5) continue;
      const fx = x + 8 + rnd() * (CELL - 16), fy = y + 12 + rnd() * (CELL - 18);
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.2; g.lineCap = 'round';
      g.beginPath(); g.arc(fx, fy, 4 + rnd() * 3, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    }
  }
}

function water(g, rnd, world, skin) {
  const wet = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && world.tile(c, r) === WATER;
  const cells = [];
  const path = new Path2D();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (wet(c, r)) { cells.push([c, r]); path.rect(c * CELL, r * CELL, CELL, CELL); }
  if (!cells.length) return cells;
  for (const [c, r] of cells) { g.fillStyle = mix(skin.curb[0], '#ffffff', 0.5); rr(g, c * CELL - 3, r * CELL - 3, CELL + 6, CELL + 6, 3); g.fill(); }
  for (const [c, r] of cells) { g.fillStyle = alpha(INK, 0.5); g.fillRect(c * CELL - 1, r * CELL - 1, CELL + 2, CELL + 2); }
  const f = g.createLinearGradient(0, 0, W * 0.6, H);
  f.addColorStop(0, skin.water[0]); f.addColorStop(0.5, skin.water[1]); f.addColorStop(1, skin.water[2]);
  g.fillStyle = f; g.fill(path);
  g.save(); g.clip(path);
  for (const [c, r] of cells) {
    const x = c * CELL, y = r * CELL;
    if (!wet(c, r - 1)) {
      stoneFace(g, x, y, CELL, 8, skin);
      g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x, y + 8, CELL, 1);
      const e = g.createLinearGradient(0, y + 8, 0, y + 24); e.addColorStop(0, alpha(INK, 0.25)); e.addColorStop(1, alpha(INK, 0));
      g.fillStyle = e; g.fillRect(x, y + 8, CELL, 16);
    }
    if (!wet(c - 1, r)) { const e = g.createLinearGradient(x, 0, x + 12, 0); e.addColorStop(0, alpha(INK, 0.18)); e.addColorStop(1, alpha(INK, 0)); g.fillStyle = e; g.fillRect(x, y, 12, CELL); }
  }
  g.globalAlpha = 0.25;
  g.fillStyle = g.createPattern(caustics(), 'repeat'); g.fill(path);
  g.globalAlpha = 1;
  g.restore();
  slips(g, rnd, cells, world, skin);
  return cells;
}

export function bandOf(world) {
  let r0 = -1, r1 = -1;
  for (let r = 0; r < ROWS; r++) if (world.tile(0, r) === VOID) { if (r0 < 0) r0 = r; r1 = r; }
  return r0 < 0 ? null : { x: 0, y: r0 * CELL, w: W, h: (r1 - r0 + 1) * CELL };
}

function paintBand(g, world, skin) {
  const b = bandOf(world);
  if (!b) return;
  g.save();
  g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
  g.fillStyle = mix(skin.grout[0], '#ffffff', 0.25); g.fillRect(b.x, b.y, b.w, b.h);
  for (const y of [b.y + 4, b.y + b.h - 14]) {
    g.save(); g.beginPath(); g.rect(b.x, y, b.w, 10); g.clip();
    g.fillStyle = alpha(INK, 0.55); g.fillRect(b.x, y, b.w, 10);
    g.fillStyle = '#ffd66b';
    for (let x = b.x - 20; x < b.x + b.w + 20; x += 20) { g.beginPath(); g.moveTo(x, y + 10); g.lineTo(x + 10, y); g.lineTo(x + 20, y); g.lineTo(x + 10, y + 10); g.closePath(); g.fill(); }
    g.restore();
  }
  g.fillStyle = alpha(INK, 0.16); g.fillRect(b.x, b.y, b.w, 5);
  g.restore();
}

const HINTS = {
  mouse: [[['W', 'A', 'S', 'D'], 'hMove'], [['kMouse'], 'hAim'], [['kLClick', 'kSpace'], 'hFire'], [['kRClick', 'Shift'], 'hMine'], [['P'], 'hPause'], [['F'], 'hFull']],
  touch: [[['kDragBL'], 'hMove'], [['kTap'], 'hFire'], [['kHold'], 'hAim'], [['kMineBtn'], 'hMine']],
  tri: [[['kDragBL'], 'hMove'], [['kSlideBR'], 'hTurn'], [['kTapTL'], 'hFire'], [['kMineBtn'], 'hMine']],
  triStick: [[['kDragBL'], 'hMove'], [['kDragBR'], 'hAim'], [['kTapTL'], 'hFire'], [['kMineBtn'], 'hMine']],
  twin: [[['kDragL'], 'hMove'], [['kDragR'], 'hAim'], [['kDragFar'], 'hAuto'], [['kMineBtn'], 'hMine']],
};
const word = (k) => (/^[a-z][A-Z]/.test(k) ? tr(k) : k);
export const hints = (kind) => (HINTS[kind] || HINTS.mouse).map(([caps, label]) => [caps.map(word), tr(label)]);
export const hintText = () => [...new Set(Object.keys(HINTS).flatMap(hints).flat(2).join(''))].join('') + '／';

export function hintImage(kind, band, px) {
  const { w, h } = band, m = 10;
  const [img, g] = layer(w, h, px);
  const F = FONT;
  g.fillStyle = INK; rr(g, m, m + 4, w - m * 2, h - m * 2 - 4, 16); g.fill();
  g.fillStyle = '#eff7f6'; g.strokeStyle = INK; g.lineWidth = 3; rr(g, m, m, w - m * 2, h - m * 2 - 4, 16); g.fill(); g.stroke();
  const items = hints(kind);
  const cols = items.length > 4 ? 3 : Math.min(2, items.length), rows = Math.ceil(items.length / cols);
  const cellW = (w - m * 2 - 16) / cols, cellH = (h - m * 2 - 12) / rows;
  const capW = (t, fs) => { g.font = `900 ${fs}px ${F}`; return Math.max(fs * 1.55, g.measureText(t).width + fs * 0.9); };
  const capsW = (caps, fs) => caps.reduce((s, t) => s + capW(t, fs), 0) + (caps.length - 1) * fs * (caps.length > 2 ? 0.25 : 1.1);
  const labW = (t, fs) => { g.font = `900 ${fs * 1.1}px ${F}`; return g.measureText(t).width; };
  const need = (it, fs) => capsW(it[0], fs) + fs * 0.7 + labW(it[1], fs);
  let fs = 30;
  while (fs > 10 && (items.some((it) => need(it, fs) > cellW - 14) || fs * 1.8 > cellH)) fs -= 1;
  const cap = (x, y, t) => {
    const cw = capW(t, fs), ch = fs * 1.5;
    g.fillStyle = '#9aa3c4'; rr(g, x, y - ch / 2 + 3, cw, ch, 7); g.fill();
    g.fillStyle = INK; rr(g, x, y - ch / 2, cw, ch, 7); g.fill();
    g.font = `900 ${fs}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffffff'; g.fillText(t, x + cw / 2, y + 1);
    return cw;
  };
  const row = (caps, x, y) => caps.forEach((t, i) => {
    x += cap(x, y, t);
    if (i < caps.length - 1) {
      const gap = fs * (caps.length > 2 ? 0.25 : 1.1);
      if (caps.length <= 2) { g.fillStyle = '#6b76a8'; g.font = `900 ${fs}px ${F}`; g.textAlign = 'center'; g.fillText('／', x + gap / 2, y + 1); }
      x += gap;
    }
  });
  items.forEach((it, i) => {
    const cx = m + 8 + (i % cols + 0.5) * cellW, cy = m + 6 + (Math.floor(i / cols) + 0.5) * cellH;
    g.textBaseline = 'middle';
    const x0 = cx - need(it, fs) / 2;
    row(it[0], x0, cy);
    g.fillStyle = INK; g.font = `900 ${fs * 1.1}px ${F}`; g.textAlign = 'left'; g.fillText(it[1], x0 + capsW(it[0], fs) + fs * 0.7, cy + 1);
  });
  return img;
}

export function bakeGround(world, zone, number, pieces, px) {
  const rnd = random(number * 101 + 5), skin = zone;
  const [img, g] = layer(W + MX * 2, H + MT + MB, px);
  g.translate(MX, MT);
  soft(g, 'rgba(255,255,255,.75)', 7, () => rr(g, -EDGE - 3, -EDGE - BH - 3, W + EDGE * 2 + 6, H + EDGE * 2 + BH + 8, 10));
  soft(g, alpha(zone.shadowC, 0.3), 14, () => rr(g, -EDGE + 6, -EDGE, W + EDGE * 2, H + EDGE * 2 + 10, 10));
  g.fillStyle = alpha(INK, 0.75); rr(g, -EDGE - 1.5, -EDGE - BH - 1.5, W + EDGE * 2 + 3, H + EDGE * 2 + 3, 7); g.fill();
  g.save(); rr(g, -EDGE, -EDGE - BH, W + EDGE * 2, H + EDGE * 2, 6); g.clip();
  planks(g, -EDGE, -EDGE - BH, W + EDGE * 2, EDGE, skin, true);
  planks(g, -EDGE, -BH, EDGE, H + BH + EDGE, skin, false);
  planks(g, W, -BH, EDGE, H + BH + EDGE, skin, false);
  g.restore();
  stoneFace(g, 0, -BH, W, BH, skin);
  g.fillStyle = alpha(INK, 0.3); g.fillRect(0, -1.5, W, 1.5);

  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  quay(g, rnd, skin);
  rails(g, skin);
  markings(g, rnd, world, pieces, skin);
  const cells = water(g, rnd, world, skin);
  paintBand(g, world, skin);
  soft(g, alpha(zone.shadowC, zone.shadowA), 6, () => {
    const [dx, dy] = zone.shadow;
    g.beginPath();
    for (const k of pieces) {
      const x0 = k.x + 1, y0 = k.y + 1, x1 = k.x + k.w - 1, y1 = k.y + k.h - 1;
      g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1 + dx, y0 + dy); g.lineTo(x1 + dx, y1 + dy); g.lineTo(x0 + dx, y1 + dy); g.lineTo(x0, y1); g.closePath();
    }
  });
  soft(g, alpha(zone.shadowC, 0.28), 12, () => rr(g, -30, -30, W + 60, 34, 0));
  g.restore();
  for (const [x, y] of bollardSpots()) if (y < H) drawBollard(g, x, y + (y < 0 ? -BH + 3 : 2), 0.9, skin);
  for (const [x, y] of lampSpots()) if (y < H) drawLantern(g, x, y - BH + 4, 0.9, skin.lamp);

  const [front, q] = layer(W + EDGE * 2 + 4, EDGE + BH + 6, px);
  q.translate(EDGE + 2, 2);
  q.fillStyle = alpha(INK, 0.75); rr(q, -EDGE - 1.5, -1.5, W + EDGE * 2 + 3, EDGE + BH + 3, [0, 0, 7, 7]); q.fill();
  q.save(); rr(q, -EDGE, 0, W + EDGE * 2, EDGE + BH, [0, 0, 6, 6]); q.clip();
  stoneFace(q, -EDGE, EDGE - 1, W + EDGE * 2, BH + 1, skin);
  planks(q, -EDGE, 0, W + EDGE * 2, EDGE, skin, true);
  for (let x = -EDGE + 44; x < W + EDGE - 20; x += 84) {
    q.fillStyle = alpha(INK, 0.6); rr(q, x - 1, EDGE - 1, 12, BH + 1, [0, 0, 5, 5]); q.fill();
    q.fillStyle = mix(skin.rubber, '#ffffff', 0.25); rr(q, x, EDGE, 10, BH - 1.5, [0, 0, 4, 4]); q.fill();
    q.fillStyle = 'rgba(255,255,255,.35)'; q.fillRect(x + 2, EDGE + 1, 6, 1);
  }
  q.restore();
  q.fillStyle = 'rgba(255,255,255,.85)'; q.fillRect(-EDGE, 0.5, W + EDGE * 2, 1);
  for (const [x, y] of bollardSpots()) if (y > H) drawBollard(q, x, EDGE / 2 + 3, 0.9, skin);
  for (const [x, y] of lampSpots()) if (y > H) drawLantern(q, x, EDGE / 2 + 2, 0.9, skin.lamp);
  return { ground: img, front, water: cells };
}

function drawLantern(g, x, y, s, lamp) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.fillStyle = alpha(INK, 0.22); g.beginPath(); g.ellipse(3, 1.5, 6, 2.6, 0, 0, TAU); g.fill();
  g.fillStyle = '#6a78ab'; g.fillRect(-1.3, -8, 2.6, 9);
  const f = g.createRadialGradient(-1.5, -16, 1, 0, -15, 9);
  f.addColorStop(0, lamp[0]); f.addColorStop(0.5, lamp[1]); f.addColorStop(1, lamp[2]);
  g.fillStyle = f; g.beginPath(); g.ellipse(0, -15, 6.6, 7.4, 0, 0, TAU); g.fill();
  g.strokeStyle = alpha('#6272b8', 0.3); g.lineWidth = 0.6;
  for (const k of [-4, -1.4, 1.4, 4]) { const hw = 6.6 * Math.sqrt(1 - (k / 7.4) ** 2); g.beginPath(); g.ellipse(0, -15 + k, hw, 1, 0, 0, Math.PI); g.stroke(); }
  g.fillStyle = '#5b6aa0'; rr(g, -3.4, -23.4, 6.8, 2.2, 1); g.fill(); rr(g, -3, -8.8, 6, 1.8, 0.9); g.fill();
  g.restore();
}

export function seaGradient(zone) {
  const [c, g] = layer(64, 128, 1);
  const f = g.createLinearGradient(0, 0, 0, 128);
  f.addColorStop(0, zone.sea[0]); f.addColorStop(0.55, zone.sea[1]); f.addColorStop(1, zone.sea[2]);
  g.fillStyle = f; g.fillRect(0, 0, 64, 128);
  return c;
}

export function boatImage(zone, px, no) {
  const [c, g] = layer(64, 30, px), hull = zone.boxes[no % zone.boxes.length];
  g.translate(32, 15);
  g.fillStyle = alpha(zone.shadowC, 0.25); g.beginPath(); g.ellipse(3, 5, 27, 8, 0, 0, TAU); g.fill();
  g.fillStyle = alpha(INK, 0.8); g.beginPath(); g.moveTo(-26, -8); g.quadraticCurveTo(10, -11, 27, 0); g.quadraticCurveTo(10, 11, -26, 8); g.closePath(); g.fill();
  g.fillStyle = hull; g.beginPath(); g.moveTo(-24.5, -6.6); g.quadraticCurveTo(9, -9.5, 25, 0); g.quadraticCurveTo(9, 9.5, -24.5, 6.6); g.closePath(); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(-21, -4.4); g.quadraticCurveTo(7, -6.8, 20, 0); g.quadraticCurveTo(7, 6.8, -21, 4.4); g.closePath(); g.fill();
  g.fillStyle = mix(hull, '#ffffff', 0.5); rr(g, -14, -3, 6, 6, 1.5); g.fill(); rr(g, 0, -3, 6, 6, 1.5); g.fill();
  g.fillStyle = zone.lamp[2]; disc(g, 16, 0, 1.6);
  return c;
}

export function buoyImage(zone, px) {
  const [c, g] = layer(24, 24, px);
  g.translate(12, 12);
  g.fillStyle = alpha(zone.shadowC, 0.25); g.beginPath(); g.ellipse(2, 3, 8, 4, 0, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(0, 2, 10, 4.5, 0, 0, TAU); g.fill();
  const f = g.createRadialGradient(-2, -3, 1, 0, 0, 7);
  f.addColorStop(0, '#ffffff'); f.addColorStop(0.45, zone.bloom[0]); f.addColorStop(1, mix(zone.bloom[0], '#5463a8', 0.3));
  g.fillStyle = f; disc(g, 0, 0, 6.5);
  g.strokeStyle = '#ffffff'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, 0.5, 6.4, 2.4, 0, 0, Math.PI); g.stroke();
  return c;
}

export function koiImage(px, kind, phase) {
  const len = 22, [c, g] = layer(30, 16, px);
  g.translate(16, 8);
  const [base, patch] = [['#eef4ff', '#9fb8e6'], ['#f4f0ff', '#b9a8e8'], ['#effcff', '#8fcfe0']][kind];
  const body = [0.55, 0.85, 1, 1, 0.9, 0.74, 0.56, 0.38, 0.22], n = body.length, r = len * 0.15;
  const at = (i) => [len * 0.42 - (i * len) / (n + 1.5), Math.sin(phase - i * 0.55) * i * len * 0.014];
  const [tx, ty] = at(n);
  g.fillStyle = alpha(base, 0.85);
  const sway = Math.sin(phase - n * 0.55) * len * 0.12;
  poly(g, [[tx + len * 0.06, ty], [tx - len * 0.17, ty - len * 0.11 + sway], [tx - len * 0.1, ty + sway * 0.6], [tx - len * 0.17, ty + len * 0.11 + sway]]); g.fill();
  for (const s of [-1, 1]) { const [x, y] = at(2); g.beginPath(); g.ellipse(x - len * 0.05, y + s * r * 1.1, len * 0.09, len * 0.045, s * 0.7, 0, TAU); g.fill(); }
  g.fillStyle = base; for (let i = 0; i < n; i += 0.5) { const [x, y] = at(i); disc(g, x, y, r * (body[Math.floor(i)] + body[Math.min(n - 1, Math.ceil(i))]) / 2); }
  g.fillStyle = patch; for (const [i, k] of [[1, 0.62], [3.4, 0.8], [6, 0.5]]) { const [x, y] = at(i); g.beginPath(); g.ellipse(x, y, r * k * 1.3, r * k, 0.3, 0, TAU); g.fill(); }
  return c;
}

export function shipImage(zone, px, no) {
  const L = 250, B = 64, [c, g] = layer(L + 20, B + 20, px), rnd = random(no * 17 + 3);
  g.translate(10, 10);
  g.fillStyle = alpha(zone.shadowC, 0.25); g.beginPath(); g.ellipse(L / 2 + 6, B / 2 + 7, L / 2, B / 2, 0, 0, TAU); g.fill();
  const hull = (inset) => { g.beginPath(); g.moveTo(inset, inset + 6); g.lineTo(L * 0.8, inset); g.quadraticCurveTo(L - inset, B / 2 - 6, L - inset, B / 2); g.quadraticCurveTo(L - inset, B / 2 + 6, L * 0.8, B - inset); g.lineTo(inset, B - inset - 6); g.quadraticCurveTo(inset - 2, B / 2, inset, inset + 6); g.closePath(); };
  g.fillStyle = alpha(INK, 0.85); hull(-1.5); g.fill();
  g.fillStyle = mix(zone.rubber, '#ffffff', 0.35); hull(0); g.fill();
  g.fillStyle = '#ffffff'; hull(4); g.fill();
  g.fillStyle = mix(zone.curb[0], '#ffffff', 0.3); hull(7); g.fill();
  for (let x = 46; x < L * 0.78; x += 26) for (let row = 0; row < 3; row++) {
    if (rnd() < 0.12) continue;
    const col = zone.boxes[Math.floor(rnd() * zone.boxes.length)], y = 12 + row * 14;
    g.fillStyle = alpha(INK, 0.6); rr(g, x - 0.8, y - 0.8, 25.6, 13.6, 2); g.fill();
    g.fillStyle = col; rr(g, x, y, 24, 12, 1.5); g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)'; for (let k = x + 3; k < x + 22; k += 3.5) g.fillRect(k, y + 1, 0.9, 10);
  }
  g.fillStyle = alpha(INK, 0.8); rr(g, 13, 13, 28, 38, 4); g.fill();
  g.fillStyle = '#ffffff'; rr(g, 14.5, 14.5, 25, 35, 3); g.fill();
  g.fillStyle = mix(zone.sea[1], '#5463a8', 0.3); rr(g, 33, 17, 4, 30, 1.5); g.fill();
  g.fillStyle = zone.bloom[0]; disc(g, 24, 32, 4.5);
  g.fillStyle = zone.lamp[2]; disc(g, L - 12, B / 2, 1.8);
  return c;
}

export function sparkleImage() {
  const [c, g] = layer(32, 32, 1);
  g.translate(16, 16); g.fillStyle = '#ffffff';
  for (const a of [0, Math.PI / 2]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-15, 0); g.quadraticCurveTo(0, -1.6, 15, 0); g.quadraticCurveTo(0, 1.6, -15, 0); g.fill(); g.restore(); }
  put(g, glowOf('#ffffff'), 0, 0, 14);
  return c;
}

export function mineImage(px) {
  const [c, g] = layer(24, 24, px);
  g.translate(12, 12);
  g.fillStyle = 'rgba(0,0,0,.3)'; disc(g, 2, 2.5, 9);
  g.fillStyle = INK; disc(g, 0, 0, 9.5);
  g.fillStyle = '#3b3e47'; disc(g, 0, 0, 8);
  g.fillStyle = '#f2c230';
  for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, 8, i * TAU / 4 + 0.3, i * TAU / 4 + 1.1); g.arc(0, 0, 5.2, i * TAU / 4 + 1.1, i * TAU / 4 + 0.3, true); g.fill(); }
  g.fillStyle = '#7a1d18'; disc(g, 0, 0, 2.8);
  return c;
}

export function bulletImage(look, team, px) {
  const [c, g] = layer(28, 16, px);
  g.translate(14, 8);
  const glow = ['#45d4ff', '#ff4b3e', '#3ee07a'][team], core = ['#eafcff', '#fff1c9', '#f0fff2'][team];
  if (look === 'rocket') {
    g.fillStyle = INK; rr(g, -8, -4, 18, 8, 3.5); g.fill();
    g.fillStyle = '#f4f4f4'; rr(g, -6.8, -2.8, 15.6, 5.6, 2.6); g.fill();
    const tip = ['#2f80ed', '#e23b3b', '#25a55a'][team];
    g.fillStyle = tip; g.beginPath(); g.moveTo(4, -2.8); g.quadraticCurveTo(9, -2.4, 9, 0); g.quadraticCurveTo(9, 2.4, 4, 2.8); g.fill();
    poly(g, [[-7, -2.8], [-3, -2.8], [-6, -6.5], [-9.5, -6.5]]); g.fill(); poly(g, [[-7, 2.8], [-3, 2.8], [-6, 6.5], [-9.5, 6.5]]); g.fill();
  } else {
    const k = team === 1 ? 1.22 : 1;
    g.fillStyle = INK; rr(g, -6 * k, -4.6 * k, 12 * k, 9.2 * k, 4.6 * k); g.fill();
    g.fillStyle = glow; rr(g, -4.6 * k, -3.2 * k, 9.2 * k, 6.4 * k, 3.2 * k); g.fill();
    g.fillStyle = core; rr(g, -2.2 * k, -1.8 * k, 5.4 * k, 3.6 * k, 1.8 * k); g.fill();
  }
  return c;
}

export function fxTextures() {
  const out = {};
  out.glow = radial(128, [[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.55)'], [0.55, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]);
  out.orb = radial(64, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.85)'], [0.7, 'rgba(255,255,255,.25)'], [1, 'rgba(255,255,255,0)']]);
  const [puff, p] = layer(128, 128, 1), rnd = random(5);
  for (let i = 0; i < 9; i++) {
    const a = rnd() * TAU, d = rnd() * 22, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 26 + rnd() * 16;
    const f = p.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, 'rgba(255,255,255,.55)'); f.addColorStop(0.6, 'rgba(255,255,255,.25)'); f.addColorStop(1, 'rgba(255,255,255,0)');
    p.fillStyle = f; p.fillRect(0, 0, 128, 128);
  }
  out.puff = puff;
  const [spark, s] = layer(32, 8, 1);
  const sf = s.createLinearGradient(0, 0, 32, 0);
  sf.addColorStop(0, 'rgba(255,255,255,0)'); sf.addColorStop(0.7, 'rgba(255,255,255,.9)'); sf.addColorStop(1, 'rgba(255,255,255,1)');
  s.fillStyle = sf; rr(s, 0, 1, 32, 6, 3); s.fill();
  out.spark = spark;
  const [bubble, u] = layer(128, 128, 1);
  const uf = u.createRadialGradient(64, 64, 20, 64, 64, 60);
  uf.addColorStop(0, 'rgba(255,255,255,0)'); uf.addColorStop(0.62, 'rgba(255,255,255,.1)'); uf.addColorStop(0.9, 'rgba(255,255,255,.42)'); uf.addColorStop(1, 'rgba(255,255,255,.7)');
  u.fillStyle = uf; u.beginPath(); u.arc(64, 64, 60, 0, TAU); u.fill();
  u.strokeStyle = 'rgba(255,255,255,.95)'; u.lineWidth = 3.5; u.beginPath(); u.arc(64, 64, 59, 0, TAU); u.stroke();
  u.lineCap = 'round'; u.strokeStyle = 'rgba(255,255,255,.9)'; u.lineWidth = 7;
  u.beginPath(); u.arc(64, 64, 47, Math.PI * 1.08, Math.PI * 1.38); u.stroke();
  u.lineWidth = 5; u.beginPath(); u.arc(64, 64, 47, Math.PI * 1.46, Math.PI * 1.52); u.stroke();
  out.bubble = bubble;
  const [arcs, v] = layer(128, 128, 1);
  v.strokeStyle = '#ffffff'; v.lineWidth = 4; v.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; v.beginPath(); v.arc(64, 64, 61, a, a + 0.75); v.stroke(); }
  out.arcs = arcs;
  const [ring, q] = layer(128, 128, 1);
  q.strokeStyle = '#ffffff'; q.lineWidth = 6; q.beginPath(); q.arc(64, 64, 58, 0, TAU); q.stroke();
  out.ring = ring;
  const [chip, k] = layer(10, 6, 1);
  k.fillStyle = INK; k.fillRect(0, 0, 10, 6); k.fillStyle = '#ffffff'; k.fillRect(1.2, 1.2, 7.6, 3.6);
  out.chip = chip;
  const [flash, f] = layer(64, 32, 1);
  f.translate(8, 16); f.fillStyle = '#ffffff';
  f.beginPath(); f.moveTo(0, -5); f.lineTo(54, 0); f.lineTo(0, 5); f.lineTo(-4, 0); f.fill();
  f.beginPath(); f.moveTo(4, 0); f.lineTo(16, -14); f.lineTo(14, 0); f.lineTo(16, 14); f.fill();
  out.flash = flash;
  const [tread, tr] = layer(6, 34, 2);
  tr.fillStyle = 'rgba(25,20,15,1)'; tr.fillRect(1.5, 2, 3, 7); tr.fillRect(1.5, 25, 3, 7);
  out.tread = tread;
  out.scorch = radial(64, [[0, 'rgba(20,15,15,.55)'], [0.6, 'rgba(20,15,15,.25)'], [1, 'rgba(20,15,15,0)']]);
  const [shadow, sh] = layer(64, 52, 2);
  sh.fillStyle = '#000'; rr(sh, 2, 2, 60, 48, 12); sh.fill();
  out.tankShadow = shadow;
  return out;
}

export function mapThumb(map, zone, k = 5) {
  const rows = map.filter((r) => !/^_+$/.test(r)), w = rows[0].length, h = rows.length, pad = 3;
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = (w * k + pad * 2) * 2; c.height = (h * k + pad * 2) * 2;
  g.scale(2, 2);
  g.fillStyle = zone.curb[1]; rr(g, 0, 0, w * k + pad * 2, h * k + pad * 2, 4); g.fill();
  g.fillStyle = zone.floor[1]; g.fillRect(pad, pad, w * k, h * k);
  g.translate(pad, pad);
  let box = 0;
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      if (ch === '~') { g.fillStyle = zone.water[1]; g.fillRect(x * k, y * k, k, k); }
      else if (ch === 'x') { g.fillStyle = zone.wood[2]; rr(g, x * k + 0.5, y * k + 0.5, k - 1, k - 1, 1); g.fill(); }
      else if (ch === '#') {
        let e = x; while (row[e + 1] === '#') e++;
        g.fillStyle = INK; rr(g, x * k, y * k, (e - x + 1) * k, k, 1.2); g.fill();
        g.fillStyle = zone.boxes[box++ % zone.boxes.length]; rr(g, x * k + 0.8, y * k + 0.8, (e - x + 1) * k - 1.6, k - 1.6, 0.8); g.fill();
        x = e;
      }
    }
  });
  rows.forEach((row, y) => {
    for (let x = 0; x < w; x++) {
      const ch = row[x], col = ch === 'a' || ch === 'P' ? '#3d8bfd' : ch === 'Q' ? '#3dbb6a' : ch === 'b' || /[1-9]/.test(ch) ? '#ff5f6d' : null;
      if (!col) continue;
      g.fillStyle = INK; disc(g, (x + 0.5) * k, (y + 0.5) * k, k * 0.62);
      g.fillStyle = col; disc(g, (x + 0.5) * k, (y + 0.5) * k, k * 0.42);
    }
  });
  return c;
}
