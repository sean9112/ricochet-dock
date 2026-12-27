import { CELL, COLS, ROWS, W, H } from './config.js';
import { WALL, WATER, FLOOR } from './world.js';
import { layer, random, rr, disc, poly, soft, alpha, shade, drawContainer, drawBlock, drawCrate, TAU, INK } from './sprites.js';

export const EDGE = 18, BH = 10, WALL_Z = 18, CRATE_Z = 14, BZ = 9;
export const MX = EDGE + 6, MT = EDGE + BH + 26, MB = EDGE + 8;
const STONE = '#b9b4aa';

export const lampSpots = () => [[-EDGE / 2, -EDGE / 2], [W + EDGE / 2, -EDGE / 2], [-EDGE / 2, H + EDGE / 2], [W + EDGE / 2, H + EDGE / 2], [W / 2, -EDGE / 2], [W / 2, H + EDGE / 2]];

export function packWalls(world, number, px) {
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
    if (n === 1) drawBlock(g, CELL, WALL_Z);
    else drawContainer(g, w * CELL, h * CELL, WALL_Z, Math.floor(rnd() * 1000));
    out.push({ x: c * CELL, y: r * CELL, w: w * CELL, h: h * CELL, img });
  }
  return out;
}

export function crateImages(px) {
  return [false, true].map((hurt) => { const [c, g] = layer(CELL, CELL + CRATE_Z, px); g.translate(0, CRATE_Z); drawCrate(g, CELL, CRATE_Z, hurt); return c; });
}

export function crateShadow(zone, px) {
  const [c, g] = layer(CELL + 30, CELL + 30, px), [dx, dy] = zone.shadow;
  soft(g, alpha('#000000', zone.shadowA), 4, () => poly(g, [[3, 3], [37, 3], [37 + dx * 0.8, 3 + dy * 0.8], [37 + dx * 0.8, 37 + dy * 0.8], [3 + dx * 0.8, 37 + dy * 0.8], [3, 37]]));
  return c;
}

function hazard(g, x, y, w, h) {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#f2c230'; g.fillRect(x, y, w, h);
  g.fillStyle = '#26262c';
  for (let i = x - h; i < x + w; i += 12) { poly(g, [[i, y + h], [i + 6, y + h], [i + 6 + h, y], [i + h, y]]); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y, w, 1);
  g.restore();
}

function bollard(g, x, y) {
  g.fillStyle = 'rgba(0,0,0,.3)'; disc(g, x + 2, y + 2.5, 5.5);
  g.fillStyle = INK; disc(g, x, y, 5.8);
  g.fillStyle = '#3a3d46'; disc(g, x, y, 4.6);
  g.fillStyle = '#f2c230'; disc(g, x - 0.5, y - 0.8, 3);
}

function lamp(g, x, y) {
  g.fillStyle = 'rgba(0,0,0,.3)'; disc(g, x + 2, y + 3, 6.5);
  g.fillStyle = INK; disc(g, x, y, 6.8);
  g.fillStyle = '#50545e'; disc(g, x, y, 5.6);
  g.fillStyle = '#fff1c2'; disc(g, x, y - 0.6, 3.6);
}

function paveFloor(g, rnd, base) {
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += CELL * 2) for (let x = 0; x < W; x += CELL * 2) {
    const k = (rnd() - 0.5) * 0.08;
    g.fillStyle = k > 0 ? `rgba(255,255,255,${k})` : `rgba(0,0,0,${-k})`;
    g.fillRect(x, y, CELL * 2, CELL * 2);
  }
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.1)';
    g.fillRect(rnd() * W, rnd() * H, 0.6 + rnd() * 1.4, 0.6 + rnd());
  }
  for (let i = 0; i < 7; i++) {
    const x = rnd() * W, y = rnd() * H, r = 14 + rnd() * 34;
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, 'rgba(30,25,20,.13)'); f.addColorStop(1, 'rgba(30,25,20,0)');
    g.fillStyle = f; g.beginPath(); g.ellipse(x, y, r, r * (0.5 + rnd() * 0.5), rnd() * TAU, 0, TAU); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,.2)';
  for (let x = CELL * 2; x < W; x += CELL * 2) g.fillRect(x - 0.5, 0, 1, H);
  for (let y = CELL * 2; y < H; y += CELL * 2) g.fillRect(0, y - 0.5, W, 1);
  g.fillStyle = 'rgba(255,255,255,.16)';
  for (let x = CELL * 2; x < W; x += CELL * 2) g.fillRect(x + 0.5, 0, 1, H);
  for (let y = CELL * 2; y < H; y += CELL * 2) g.fillRect(0, y + 0.5, W, 1);
  g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = 0.8;
  for (let i = 0; i < 6; i++) {
    let x = rnd() * W, y = rnd() * H;
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 5; k++) { x += (rnd() - 0.5) * 30; y += (rnd() - 0.5) * 30; g.lineTo(x, y); }
    g.stroke();
  }
}

function paint(g, rnd, world, number, px) {
  g.strokeStyle = 'rgba(242,194,48,.75)'; g.lineWidth = 3;
  g.setLineDash([22, 10]); g.strokeRect(8, 8, W - 16, H - 16); g.setLineDash([]);
  const [stamp, t] = layer(W, H, Math.min(2, px));
  t.font = '900 150px "Noto Sans TC", "PingFang TC", sans-serif';
  t.textAlign = 'center'; t.textBaseline = 'middle';
  t.fillStyle = 'rgba(255,255,255,.24)';
  t.fillText(String(number).padStart(2, '0'), W / 2, H / 2 + 6);
  t.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) { t.fillStyle = `rgba(0,0,0,${0.2 + rnd() * 0.6})`; t.fillRect(W / 2 - 160 + rnd() * 320, H / 2 - 80 + rnd() * 170, 1 + rnd() * 3, 1 + rnd() * 2); }
  g.drawImage(stamp, 0, 0, W, H);
  const p = world.player;
  if (p && !world.demo) {
    const x = p.x, y = p.y;
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 2.4;
    g.strokeRect(x - 24, y - 24, 48, 48);
    g.save(); g.beginPath(); g.rect(x - 24, y - 24, 48, 48); g.clip();
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 5;
    for (let k = -48; k < 48; k += 12) { g.beginPath(); g.moveTo(x - 24 + k, y + 24); g.lineTo(x + 24 + k, y - 24); g.stroke(); }
    g.restore();
  }
  for (let i = 0; i < 3; i++) {
    const c = 1 + Math.floor(rnd() * (COLS - 2)), r = 1 + Math.floor(rnd() * (ROWS - 2));
    if (world.tile(c, r) !== FLOOR) continue;
    const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL, a = Math.floor(rnd() * 4) * Math.PI / 2;
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(255,255,255,.22)';
    poly(g, [[-12, -3], [4, -3], [4, -9], [14, 0], [4, 9], [4, 3], [-12, 3]]); g.fill();
    g.restore();
  }
}

function water(g, rnd, world, night) {
  const wet = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS && world.tile(c, r) === WATER;
  const cells = [];
  const path = new Path2D();
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (wet(c, r)) { cells.push([c, r]); path.rect(c * CELL, r * CELL, CELL, CELL); }
  if (!cells.length) return cells;
  g.fillStyle = INK;
  for (const [c, r] of cells) g.fillRect(c * CELL - 2, r * CELL - 2, CELL + 4, CELL + 4);
  const f = g.createLinearGradient(0, 0, W, H);
  f.addColorStop(0, night ? '#1b5a6e' : '#3aa0b8'); f.addColorStop(1, night ? '#0e3a52' : '#1d6f8f');
  g.fillStyle = f; g.fill(path);
  g.save(); g.clip(path);
  for (const [c, r] of cells) {
    const x = c * CELL, y = r * CELL;
    if (!wet(c, r - 1)) {
      g.fillStyle = shade(STONE, -0.35); g.fillRect(x, y, CELL, 7);
      const e = g.createLinearGradient(0, y + 7, 0, y + 22); e.addColorStop(0, 'rgba(0,20,40,.45)'); e.addColorStop(1, 'rgba(0,20,40,0)');
      g.fillStyle = e; g.fillRect(x, y + 7, CELL, 15);
    }
    if (!wet(c - 1, r)) { const e = g.createLinearGradient(x, 0, x + 12, 0); e.addColorStop(0, 'rgba(0,20,40,.35)'); e.addColorStop(1, 'rgba(0,20,40,0)'); g.fillStyle = e; g.fillRect(x, y, 12, CELL); }
    if (!wet(c + 1, r)) { g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(x + CELL - 2, y, 2, CELL); }
    if (!wet(c, r + 1)) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y + CELL - 2, CELL, 2); }
  }
  g.restore();
  for (const [c, r] of cells) {
    for (const [dc, dr] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
      if (wet(c + dc, r + dr) || rnd() > 0.22) continue;
      const x = (c + 0.5 + dc * 0.42) * CELL, y = (r + 0.5 + dr * 0.42) * CELL;
      g.fillStyle = INK; g.beginPath(); g.ellipse(x, y, dr ? 7 : 4, dr ? 4 : 7, 0, 0, TAU); g.fill();
      g.fillStyle = '#34363e'; g.beginPath(); g.ellipse(x, y, dr ? 5.6 : 2.8, dr ? 2.8 : 5.6, 0, 0, TAU); g.fill();
    }
  }
  return cells;
}

export function bakeGround(world, zone, zoneIndex, number, pieces, px) {
  const rnd = random(number * 101 + 5);
  const [img, g] = layer(W + MX * 2, H + MT + MB, px);
  g.translate(MX, MT);
  soft(g, 'rgba(0,10,30,.55)', 16, () => rr(g, -EDGE + 4, -EDGE, W + EDGE * 2, H + EDGE * 2 + 10, 8));
  g.fillStyle = INK; rr(g, -EDGE - 1.5, -EDGE - BH - 1.5, W + EDGE * 2 + 3, H + EDGE * 2 + 3, 7); g.fill();
  g.fillStyle = STONE; rr(g, -EDGE, -EDGE - BH, W + EDGE * 2, EDGE, [6, 6, 0, 0]); g.fill();
  g.fillRect(-EDGE, -EDGE - BH, EDGE, H + EDGE * 2);
  g.fillRect(W, -EDGE - BH, EDGE, H + EDGE * 2);
  g.fillStyle = shade(STONE, -0.38); g.fillRect(0, -BH, W, BH);
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-EDGE + 2, -EDGE - BH + 1, W + EDGE * 2 - 4, 1.2);
  hazard(g, -EDGE, -EDGE - BH, W + EDGE * 2, 6);
  g.fillStyle = 'rgba(0,0,0,.18)';
  for (let x = 60; x < W; x += 120) g.fillRect(x, -EDGE - BH + 6, 1, EDGE - 6);
  for (let y = 60; y < H; y += 120) { g.fillRect(-EDGE, y - BH, EDGE, 1); g.fillRect(W, y - BH, EDGE, 1); }

  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  paveFloor(g, rnd, zone.floor);
  paint(g, rnd, world, number, px);
  const cells = water(g, rnd, world, zoneIndex === 2);
  soft(g, alpha('#000000', zone.shadowA), 5, () => {
    const [dx, dy] = zone.shadow;
    g.beginPath();
    for (const k of pieces) {
      const x0 = k.x + 1, y0 = k.y + 1, x1 = k.x + k.w - 1, y1 = k.y + k.h - 1;
      g.moveTo(x0, y0); g.lineTo(x1, y0); g.lineTo(x1 + dx, y0 + dy); g.lineTo(x1 + dx, y1 + dy); g.lineTo(x0 + dx, y1 + dy); g.lineTo(x0, y1); g.closePath();
    }
  });
  soft(g, 'rgba(0,0,0,.45)', 10, () => rr(g, -30, -30, W + 60, 34, 0));
  g.restore();
  for (const [x, y] of [[-EDGE / 2, 30], [-EDGE / 2, H - 30], [W + EDGE / 2, 30], [W + EDGE / 2, H - 30], [W * 0.25, -EDGE / 2], [W * 0.75, -EDGE / 2]]) bollard(g, x, y - BH);
  for (const [x, y] of lampSpots()) if (y < H) lamp(g, x, y - BH);

  const [front, q] = layer(W + EDGE * 2 + 4, EDGE + BH + 6, px);
  q.translate(EDGE + 2, 2);
  q.fillStyle = INK; rr(q, -EDGE - 1.5, -1.5, W + EDGE * 2 + 3, EDGE + BH + 3, [0, 0, 7, 7]); q.fill();
  q.fillStyle = shade(STONE, -0.3); rr(q, -EDGE, EDGE - 2, W + EDGE * 2, BH + 2, [0, 0, 6, 6]); q.fill();
  q.fillStyle = 'rgba(0,0,0,.25)'; for (let x = -EDGE + 10; x < W + EDGE; x += 22) q.fillRect(x, EDGE, 1, BH - 1);
  q.fillStyle = STONE; q.fillRect(-EDGE, 0, W + EDGE * 2, EDGE);
  q.fillStyle = 'rgba(255,255,255,.3)'; q.fillRect(0, 0.6, W, 1);
  hazard(q, -EDGE, EDGE - 6, W + EDGE * 2, 6);
  for (const x of [W * 0.25, W * 0.75]) bollard(q, x, EDGE / 2 - 2);
  for (const [x, y] of lampSpots()) if (y > H) lamp(q, x, EDGE / 2 - 2);
  return { ground: img, front, water: cells };
}

export function waveTile() {
  const [tile, t] = layer(256, 256, 1), r2 = random(3);
  t.strokeStyle = 'rgba(255,255,255,.55)'; t.lineWidth = 1.6;
  for (let i = 0; i < 26; i++) {
    const x = r2() * 256, y = r2() * 256, l = 10 + r2() * 26;
    for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) { t.beginPath(); t.moveTo(x + ox, y + oy); t.quadraticCurveTo(x + ox + l / 2, y + oy - 4, x + ox + l, y + oy); t.stroke(); }
  }
  return tile;
}

export function seaGradient(zone) {
  const [c, g] = layer(64, 64, 1);
  const f = g.createLinearGradient(0, 0, 24, 64);
  f.addColorStop(0, zone.sea[0]); f.addColorStop(1, zone.sea[1]);
  g.fillStyle = f; g.fillRect(0, 0, 64, 64);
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
  const glow = team ? '#ff7a2f' : '#45d4ff', core = team ? '#fff3e0' : '#eafcff';
  if (look === 'rocket') {
    g.fillStyle = INK; rr(g, -8, -4, 18, 8, 3.5); g.fill();
    g.fillStyle = '#f4f4f4'; rr(g, -6.8, -2.8, 15.6, 5.6, 2.6); g.fill();
    const tip = team ? '#e23b3b' : '#2f80ed';
    g.fillStyle = tip; g.beginPath(); g.moveTo(4, -2.8); g.quadraticCurveTo(9, -2.4, 9, 0); g.quadraticCurveTo(9, 2.4, 4, 2.8); g.fill();
    poly(g, [[-7, -2.8], [-3, -2.8], [-6, -6.5], [-9.5, -6.5]]); g.fill(); poly(g, [[-7, 2.8], [-3, 2.8], [-6, 6.5], [-9.5, 6.5]]); g.fill();
  } else if (look === 'heavy') {
    g.fillStyle = INK; disc(g, 0, 0, 7);
    g.fillStyle = '#ff4fd8'; disc(g, 0, 0, 5.8);
    g.fillStyle = '#ffffff'; disc(g, 1, -1, 2.6);
  } else {
    g.fillStyle = INK; rr(g, -6, -4.6, 12, 9.2, 4.6); g.fill();
    g.fillStyle = glow; rr(g, -4.8, -3.4, 9.6, 6.8, 3.4); g.fill();
    g.fillStyle = core; rr(g, -2.4, -2, 6, 4, 2); g.fill();
  }
  return c;
}

export function fxTextures() {
  const out = {};
  const radial = (stops, size = 128) => {
    const [c, g] = layer(size, size, 1), f = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [k, col] of stops) f.addColorStop(k, col);
    g.fillStyle = f; g.fillRect(0, 0, size, size);
    return c;
  };
  out.glow = radial([[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.55)'], [0.55, 'rgba(255,255,255,.16)'], [1, 'rgba(255,255,255,0)']]);
  out.orb = radial([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.85)'], [0.7, 'rgba(255,255,255,.25)'], [1, 'rgba(255,255,255,0)']], 64);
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
  out.scorch = radial([[0, 'rgba(20,15,15,.55)'], [0.6, 'rgba(20,15,15,.25)'], [1, 'rgba(20,15,15,0)']], 64);
  const [shadow, sh] = layer(64, 52, 2);
  sh.fillStyle = '#000'; rr(sh, 2, 2, 60, 48, 12); sh.fill();
  out.tankShadow = shadow;
  return out;
}
