export const CELL = 40;
export const COLS = 21;
export const ROWS = 13;
export const W = COLS * CELL;
export const H = ROWS * CELL;
const TANK_R = 14;
export const HALF = 12;
export const STEP = 1 / 120;
export const START_LIVES = 3;
export const BONUS_EVERY = 5;
export const BLAST_R = 110, MINE_HIT = 18;
export const MUZZLE = 22;

const WEAPONS = {
  shell: { speed: 245, bounces: 1, r: 4, look: 'shell' },
  rocket: { speed: 450, bounces: 0, r: 4.5, look: 'rocket' },
  lance: { speed: 450, bounces: 2, r: 4.5, look: 'rocket' },
};

export const SPEED = { fixed: 0, slow: 50, fast: 150, turbo: 200 };
const dodgeOf = (speed) => ({ 0: 0, 50: 0.3, 150: 0.9, 200: 1 })[speed];
const AI = { think: 0.1, grace: 0.9, cool: 0.14, err: 0.02, keep: 6, los: 0, wander: 3, turret: 4, mines: 0, wits: 1 };
const tank = (o) => ({ r: TANK_R, ...AI, dodge: dodgeOf(o.speed), gun: WEAPONS[o.weapon], ...o });

export const TYPES = {
  player: tank({
    name: '藍鯨號', speed: SPEED.fast, weapon: 'shell', max: 5, mines: 2,
    body: '#3d8bfd', dark: '#1d4fa3', accent: '#ffd23f',
    turret: 6, err: 0.03, los: 1,
  }),
  1: tank({
    name: '樁砲', speed: SPEED.fixed, weapon: 'shell', max: 1,
    body: '#8d99ae', dark: '#4a5568', accent: '#e9ecef', wits: 0.4,
    turret: 2.6,
  }),
  2: tank({
    name: '拖船', speed: SPEED.slow, weapon: 'shell', max: 1,
    body: '#7d9a4e', dark: '#45602a', accent: '#d9ecb4', wits: 0.45,
    keep: 7, wander: 9,
  }),
  3: tank({
    name: '魚叉', speed: SPEED.slow, weapon: 'rocket', max: 1,
    body: '#d64545', dark: '#7d1f1f', accent: '#ffd6d6', wits: 0.5,
    keep: 8, los: 2.5, wander: 2,
  }),
  4: tank({
    name: '布雷', speed: SPEED.fast, weapon: 'shell', max: 1, mines: 5, layer: true,
    body: '#f2c230', dark: '#8a6a00', accent: '#2b2b2b', wits: 0.55,
    keep: 4, los: -1, wander: 6,
  }),
  5: tank({
    name: '連珠', speed: SPEED.slow, weapon: 'shell', max: 5,
    body: '#f28c28', dark: '#8f4a0c', accent: '#ffe0b8', wits: 0.45,
    keep: 7, los: 1.5,
  }),
  6: tank({
    name: '燈塔', speed: SPEED.fixed, weapon: 'lance', max: 1,
    body: '#f4f1ea', dark: '#9a8f80', accent: '#e63946',
    turret: 4.5, err: 0,
  }),
  7: tank({
    name: '獵犬', speed: SPEED.fast, weapon: 'shell', max: 5, mines: 2,
    body: '#8e5bd9', dark: '#4b2a85', accent: '#e0ccff',
    turret: 4, keep: 5, los: -1, wander: 2,
  }),
  8: tank({
    name: '雙戟', speed: SPEED.fast, weapon: 'rocket', max: 2, mines: 2,
    body: '#2f3542', dark: '#121620', accent: '#3de0d8',
    keep: 6, los: 1.5,
  }),
  9: tank({
    name: '霧影', speed: SPEED.fast, weapon: 'shell', max: 5, mines: 2, stealth: true,
    body: '#b9a6f2', dark: '#5d4ba6', accent: '#f4f0ff',
    turret: 4, keep: 6, los: 1, wander: 3,
  }),
};

export const TANK_OPTIONS = { speed: ['slow', 'fast', 'turbo'], weapon: ['shell', 'rocket'], max: [0, 1, 2, 3, 4, 5, 6, 7, 8], bounces: [0, 1, 2, 3], mines: [0, 1, 2, 3, 4, 5] };
export const TANK_DEFAULT = { speed: 'fast', weapon: 'shell', max: 5, bounces: 1, mines: 2 };
export function customTank(cfg) {
  const speed = SPEED[cfg.speed];
  return { ...TYPES.player, speed, dodge: dodgeOf(speed), weapon: cfg.weapon, max: cfg.max, mines: cfg.mines, layer: cfg.max === 0, gun: { ...WEAPONS[cfg.weapon], bounces: cfg.bounces } };
}

export const ORDER = ['1', '2', '3', '4', '5', '6', '7', '9', '8'];

export const ZONES = [
  {
    name: '白晝', sea: ['#c9f6f1', '#8edcf0', '#7cc8ee'], ambient: null, shadow: [9, 8], shadowA: 0.24, shadowC: '#5463a8',
    floor: ['#ffffff', '#f1f8f6', '#e7f7f3', '#fcf0f5', '#f3f6fc', '#fdf6f9'], grout: ['#c2e3e5', '#d8cde5'], moss: '#b6f2e9',
    curb: ['#d3e6f1', '#aebfe6'], water: ['#b4f2eb', '#79d3ec', '#6cb7ea'], lamp: ['#ffffff', '#ffe3ef', '#f5a9cc'],
    boxes: ['#f5b4d1', '#8fd8f0', '#a6ecdc', '#f9ceb6', '#cdbff2', '#fff0c4'],
    wood: ['#fdf0e2', '#efd3bf', '#d3a99c'], paint: '#f6c85f', rope: '#e8cfa8', rubber: '#4d5383', bloom: ['#f7a6c8', '#ffffff', '#ffd3e5'], drift: 'mote',
  },
  {
    name: '黃昏', sea: ['#ffe0c4', '#f5b6c4', '#b89ad8'], ambient: '#ffd9c4', glow: 0.45, shadow: [16, 9], shadowA: 0.26, shadowC: '#7a4f8f',
    floor: ['#fff8ee', '#feeadf', '#f9e6ea', '#fdeedf', '#f5e8f1'], grout: ['#ebc6b9', '#cdb3d8'], moss: '#ffdcc8',
    curb: ['#f4d6cf', '#c7a9d6'], water: ['#ffd6cc', '#e9a9c6', '#a891d6'], lamp: ['#fffbe8', '#ffe2b8', '#ffab7a'],
    boxes: ['#f7a8a4', '#f8c891', '#c9a8e2', '#f3b9d6', '#a3c8ec', '#fbe2aa'],
    wood: ['#fdeedd', '#efcfb3', '#cf9f90'], paint: '#f7b267', rope: '#f1d2b4', rubber: '#5d4370', bloom: ['#ffb38a', '#fff0d0', '#ff8f8f'], drift: 'mote',
  },
  {
    name: '夜晚', sea: ['#38479a', '#222a6a', '#151a44'], ambient: '#6f76c4', glow: 1, shadow: [6, 6], shadowA: 0.24, shadowC: '#232766',
    floor: ['#f1eefb', '#e2e1f5', '#e8ecf8', '#efe6f5'], grout: ['#b1b3dc', '#a29cce'], moss: '#d4d8ff',
    curb: ['#cdd2ef', '#9aa0d6'], water: ['#7fa8e6', '#4d6cc4', '#30439a'], lamp: ['#fffdf0', '#fff0b8', '#ffc86a'],
    boxes: ['#6f8ae8', '#9a7ae0', '#4fb0d4', '#e486b8', '#62c49c', '#e8c25e'],
    wood: ['#f4ecf6', '#dccde6', '#b4a0c8'], paint: '#f3e08a', rope: '#d8d0ee', rubber: '#30346c', bloom: ['#fff3a8', '#ffffff', '#c9d6ff'], drift: 'firefly',
  },
];
