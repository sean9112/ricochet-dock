export const CELL = 40;
export const COLS = 21;
export const ROWS = 13;
export const W = COLS * CELL;
export const H = ROWS * CELL;
export const TANK_R = 14;
export const STEP = 1 / 120;
export const START_LIVES = 3;
export const BONUS_EVERY = 5;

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
    ...AI, turret: 6, err: 0.03, lead: 0.8, bank: 24, dodge: 0.8, keep: 6, los: 1,
  },
  1: {
    name: '樁砲', desc: '固定砲台，轉得慢，一次只射一發。', speed: 0, weapon: 'shell', max: 1, cool: 2.1, r: TANK_R, hp: 1,
    body: '#8d99ae', dark: '#4a5568', accent: '#e9ecef',
    ...AI, turret: 1.5, err: 0.06,
  },
  2: {
    name: '拖船', desc: '慢吞吞地巡邏，看到你才開火。', speed: 52, weapon: 'shell', max: 1, cool: 1.8, r: TANK_R, hp: 1,
    body: '#b5a46a', dark: '#6e6232', accent: '#efe3b0',
    ...AI, turret: 2, err: 0.07, dodge: 0.2, keep: 7, los: 1, wander: 4,
  },
  3: {
    name: '魚叉', desc: '發射高速火箭，火箭不會反彈。', speed: 56, weapon: 'rocket', max: 1, cool: 2.6, r: TANK_R, hp: 1,
    body: '#d64545', dark: '#7d1f1f', accent: '#ffd6d6',
    ...AI, turret: 1.8, err: 0.035, lead: 0.4, dodge: 0.3, keep: 8, los: 2,
  },
  4: {
    name: '布雷', desc: '沿路放下地雷。地雷被你靠近或被子彈打中就會爆炸，炸到誰都算。', speed: 82, weapon: 'shell', max: 1, cool: 2.4, r: TANK_R, hp: 1,
    body: '#f2c230', dark: '#8a6a00', accent: '#2b2b2b',
    ...AI, turret: 2, err: 0.09, dodge: 0.45, keep: 5, los: 0, mines: 2, mineCool: 4.5,
  },
  5: {
    name: '連珠', desc: '一次連射三發，子彈會反彈。', speed: 70, weapon: 'rapid', max: 4, cool: 1.7, r: TANK_R, hp: 1,
    body: '#f28c28', dark: '#8f4a0c', accent: '#ffe0b8',
    ...AI, turret: 2.4, err: 0.11, lead: 0.2, bank: 6, dodge: 0.35, keep: 6, los: 1.5, burst: 3, burstGap: 0.13,
  },
  6: {
    name: '燈塔', desc: '固定不動的狙擊砲，重砲彈會反彈兩次，而且會算好角度從牆後打你。', speed: 0, weapon: 'heavy', max: 1, cool: 3, r: TANK_R, hp: 1,
    body: '#f4f1ea', dark: '#9a8f80', accent: '#e63946',
    ...AI, turret: 1.4, err: 0.015, lead: 0.8, bank: 36, think: 0.16,
  },
  7: {
    name: '獵犬', desc: '跑得快、會閃子彈，會預判你的走位、打反彈，還會沿路放地雷。', speed: 102, weapon: 'shell', max: 4, cool: 0.95, r: TANK_R, hp: 1,
    body: '#8e5bd9', dark: '#4b2a85', accent: '#e0ccff',
    ...AI, turret: 3.2, err: 0.03, lead: 0.85, bank: 30, dodge: 0.8, keep: 6, los: -1, wander: 3, mines: 2, mineCool: 7,
  },
  8: {
    name: '雙戟', desc: '最強的一般戰車。跑得最快，一次兩發會反彈的火箭，還會放地雷。', speed: 124, weapon: 'rocket2', max: 2, cool: 1.5, r: TANK_R, hp: 1,
    body: '#2f3542', dark: '#121620', accent: '#3de0d8',
    ...AI, turret: 2.8, err: 0.055, lead: 0.8, bank: 10, dodge: 0.85, keep: 7, los: 1, mines: 2, mineCool: 6,
  },
  9: {
    name: '霧影', desc: '平常看不見，開火或放地雷時才會短暫現身，但履帶仍會在地上留下痕跡。', speed: 80, weapon: 'shell', max: 3, cool: 1.3, r: TANK_R, hp: 1, stealth: true,
    body: '#b9a6f2', dark: '#5d4ba6', accent: '#f4f0ff',
    ...AI, turret: 2.6, err: 0.05, lead: 0.5, bank: 14, dodge: 0.55, keep: 6, los: 1, wander: 3, mines: 2, mineCool: 6,
  },
  B: {
    name: '旗艦', desc: '港口的旗艦，要打好幾發才會沉。', speed: 46, weapon: 'shell', max: 12, cool: 1.6, r: 19, hp: 6, hitR: 23, muzzle: 32,
    body: '#5c6773', dark: '#2a3038', accent: '#ff5a36',
    ...AI, turret: 1.6, err: 0.03, lead: 0.6, keep: 6, los: 2, wander: 2, grace: 1.8,
  },
};

export const ORDER = ['1', '2', '3', '4', '5', '6', '7', '9', '8'];

export const ZONES = [
  {
    name: '白晝', sea: ['#c9f6f1', '#8edcf0', '#7cc8ee'], ambient: null, shadow: [9, 8], shadowA: 0.24, shadowC: '#5463a8',
    floor: ['#ffffff', '#f1f8f6', '#e7f7f3', '#fcf0f5', '#f3f6fc', '#fdf6f9'], grout: ['#c2e3e5', '#d8cde5'], moss: '#b6f2e9',
    curb: ['#d3e6f1', '#aebfe6'], water: ['#b4f2eb', '#79d3ec', '#6cb7ea'], lamp: ['#ffffff', '#ffe3ef', '#f5a9cc'],
    boxes: ['#f5b4d1', '#8fd8f0', '#a6ecdc', '#f9ceb6', '#cdbff2', '#fff0c4'], marks: '桃空若霞雪晴',
    wood: ['#fdf0e2', '#efd3bf', '#d3a99c'], paint: '#f6c85f', rope: '#e8cfa8', rubber: '#4d5383', bloom: ['#f7a6c8', '#ffffff', '#ffd3e5'], drift: 'mote',
  },
  {
    name: '黃昏', sea: ['#ffe0c4', '#f5b6c4', '#b89ad8'], ambient: '#ffd9c4', glow: 0.45, shadow: [16, 9], shadowA: 0.26, shadowC: '#7a4f8f',
    floor: ['#fff8ee', '#feeadf', '#f9e6ea', '#fdeedf', '#f5e8f1'], grout: ['#ebc6b9', '#cdb3d8'], moss: '#ffdcc8',
    curb: ['#f4d6cf', '#c7a9d6'], water: ['#ffd6cc', '#e9a9c6', '#a891d6'], lamp: ['#fffbe8', '#ffe2b8', '#ffab7a'],
    boxes: ['#f7a8a4', '#f8c891', '#c9a8e2', '#f3b9d6', '#a3c8ec', '#fbe2aa'], marks: '夕霞楓暮橙紫',
    wood: ['#fdeedd', '#efcfb3', '#cf9f90'], paint: '#f7b267', rope: '#f1d2b4', rubber: '#5d4370', bloom: ['#ffb38a', '#fff0d0', '#ff8f8f'], drift: 'mote',
  },
  {
    name: '夜晚', sea: ['#38479a', '#222a6a', '#151a44'], ambient: '#6f76c4', glow: 1, shadow: [6, 6], shadowA: 0.24, shadowC: '#232766',
    floor: ['#f1eefb', '#e2e1f5', '#e8ecf8', '#efe6f5'], grout: ['#b1b3dc', '#a29cce'], moss: '#d4d8ff',
    curb: ['#cdd2ef', '#9aa0d6'], water: ['#7fa8e6', '#4d6cc4', '#30439a'], lamp: ['#fffdf0', '#fff0b8', '#ffc86a'],
    boxes: ['#a3b6f2', '#c5a9ee', '#92d8e8', '#f3b4d2', '#a9e4ca', '#f7e3a8'], marks: '星月夜螢河雲',
    wood: ['#f4ecf6', '#dccde6', '#b4a0c8'], paint: '#f3e08a', rope: '#d8d0ee', rubber: '#30346c', bloom: ['#fff3a8', '#ffffff', '#c9d6ff'], drift: 'firefly',
  },
];
