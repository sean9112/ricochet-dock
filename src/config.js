export const CELL = 40;
export const COLS = 21;
export const ROWS = 13;
export const W = COLS * CELL;
export const H = ROWS * CELL;
export const TANK_R = 14;
export const STEP = 1 / 120;
export const START_LIVES = 3;
export const BONUS_EVERY = 5;
export const BLAST_R = 92;

export const WEAPONS = {
  shell: { speed: 245, bounces: 1, r: 4, crate: 1, look: 'shell' },
  rapid: { speed: 285, bounces: 1, r: 3.5, crate: 1, look: 'shell' },
  rocket: { speed: 450, bounces: 0, r: 4.5, crate: 2, look: 'rocket' },
  rocket2: { speed: 380, bounces: 1, r: 4.5, crate: 2, look: 'rocket' },
  heavy: { speed: 360, bounces: 2, r: 5.5, crate: 2, look: 'heavy' },
};

const AI = { think: 0.14, grace: 1.8, err: 0.05, lead: 0, bank: 0, dodge: 0, keep: 6, los: 0, wander: 3, turret: 2, burst: 0, burstGap: 0, mines: 0, mineCool: 6 };

export const TYPES = {
  player: {
    name: '藍鯨號', speed: 150, weapon: 'shell', max: 5, cool: 0.14, r: TANK_R, hp: 1,
    body: '#3d8bfd', dark: '#1d4fa3', accent: '#ffd23f',
    ...AI, turret: 6, err: 0.03, lead: 0.8, bank: 24, dodge: 0.8, keep: 6, los: 1, mines: 2,
  },
  1: {
    name: '樁砲', speed: 0, weapon: 'shell', max: 1, cool: 2.6, r: TANK_R, hp: 1,
    body: '#8d99ae', dark: '#4a5568', accent: '#e9ecef',
    ...AI, turret: 1.2, err: 0.09, think: 0.3,
  },
  2: {
    name: '拖船', speed: 40, weapon: 'shell', max: 1, cool: 2, r: TANK_R, hp: 1,
    body: '#7d9a4e', dark: '#45602a', accent: '#d9ecb4',
    ...AI, turret: 1.8, err: 0.08, dodge: 0.15, keep: 7, los: 1, wander: 5,
  },
  3: {
    name: '魚叉', speed: 40, weapon: 'rocket', max: 1, cool: 2.4, r: TANK_R, hp: 1,
    body: '#d64545', dark: '#7d1f1f', accent: '#ffd6d6',
    ...AI, turret: 2, err: 0.03, lead: 0.5, dodge: 0.25, keep: 9, los: 2.5, wander: 2,
  },
  4: {
    name: '布雷', speed: 122, weapon: 'shell', max: 1, cool: 3.2, r: TANK_R, hp: 1,
    body: '#f2c230', dark: '#8a6a00', accent: '#2b2b2b',
    ...AI, turret: 2, err: 0.15, dodge: 0.5, keep: 4, los: -1, wander: 6, mines: 4, mineCool: 1.6,
  },
  5: {
    name: '連珠', speed: 38, weapon: 'rapid', max: 5, cool: 2.8, r: TANK_R, hp: 1,
    body: '#f28c28', dark: '#8f4a0c', accent: '#ffe0b8',
    ...AI, turret: 2.2, err: 0.1, lead: 0.3, bank: 8, dodge: 0.3, keep: 7, los: 1.5, burst: 5, burstGap: 0.11,
  },
  6: {
    name: '燈塔', speed: 0, weapon: 'heavy', max: 1, cool: 2.6, r: TANK_R, hp: 1,
    body: '#f4f1ea', dark: '#9a8f80', accent: '#e63946',
    ...AI, turret: 1.6, err: 0.01, lead: 0.85, bank: 48, think: 0.12,
  },
  7: {
    name: '獵犬', speed: 112, weapon: 'shell', max: 4, cool: 0.55, r: TANK_R, hp: 1,
    body: '#8e5bd9', dark: '#4b2a85', accent: '#e0ccff',
    ...AI, turret: 3.6, err: 0.035, lead: 0.85, bank: 26, dodge: 0.85, keep: 4, los: -1, wander: 2, mines: 2, mineCool: 6,
  },
  8: {
    name: '雙戟', speed: 132, weapon: 'rocket2', max: 2, cool: 1.1, r: TANK_R, hp: 1,
    body: '#2f3542', dark: '#121620', accent: '#3de0d8',
    ...AI, turret: 3, err: 0.04, lead: 0.85, bank: 16, dodge: 0.9, keep: 6, los: 1, mines: 2, mineCool: 5,
  },
  9: {
    name: '霧影', speed: 72, weapon: 'shell', max: 3, cool: 1.2, r: TANK_R, hp: 1, stealth: true,
    body: '#b9a6f2', dark: '#5d4ba6', accent: '#f4f0ff',
    ...AI, turret: 2.6, err: 0.045, lead: 0.6, bank: 16, dodge: 0.55, keep: 7, los: 1, wander: 3, mines: 2, mineCool: 7,
  },
};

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
    boxes: ['#a3b6f2', '#c5a9ee', '#92d8e8', '#f3b4d2', '#a9e4ca', '#f7e3a8'],
    wood: ['#f4ecf6', '#dccde6', '#b4a0c8'], paint: '#f3e08a', rope: '#d8d0ee', rubber: '#30346c', bloom: ['#fff3a8', '#ffffff', '#c9d6ff'], drift: 'firefly',
  },
];
