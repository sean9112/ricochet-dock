import { TYPES, ORDER, STEP, START_LIVES, BONUS_EVERY, SPEED, W, H } from './config.js';
import { LEVELS, ZONE_OF, ZONE_RANGE, CHECK } from './levels.js';
import { World } from './world.js';
import { Stage } from './stage.js';
import { hintText, hints } from './bake.js';
import { createInput } from './input.js';
import { audio } from './audio.js';
import { portrait } from './sprites.js';
import { seeded, pan, pips } from './util.js';
import { ic } from './icons.js';
import { createMulti } from './multi.js';
import { createHaptics } from './haptics.js';
import { createInstall, iOS, standalone } from './install.js';
import { t, localize, FONT_URL, FONT_FAMILY, tankName, levelName, zoneName, LANG, LANG_PICK, LANG_NAMES, AUTO_LANG, setLang } from './i18n.js';

const $ = (id) => document.getElementById(id);
localize();
$('fontCss').href = FONT_URL;
const body = document.body, root = document.documentElement, host = $('stage');
let view = null, input = null, game = null, dpr = 1;
const TOTAL = LEVELS.length;
const SONG = ['day', 'dusk', 'night'];

const KEY = 'ricochet-dock-2';
const haptics = createHaptics();
const save = {};
function load(raw = localStorage.getItem(KEY)) {
  let got = {};
  try { got = JSON.parse(raw) || {}; } catch {}
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, { unlocked: 0, best: {}, run: null, seen: '', sfx: true, music: true, guide: true, ctrl: 'tap', triAim: 'stick', muted: false }, got);
  if (save.ctrlV !== 2 || !['tri', 'tap', 'twin'].includes(save.ctrl)) { save.ctrl = 'tap'; save.ctrlV = 2; }
  delete save.twin;
  if (!['swipe', 'stick'].includes(save.triAim)) save.triAim = 'stick';
  if (save.run && !(save.run.level < LEVELS.length)) save.run = null;
  if (save.run) save.run.level = CHECK(save.run.level);
}
load();
const DEV = ((n) => (n >= 1 && n <= TOTAL ? n - 1 : -1))(Number(new URLSearchParams(location.search).get('dev')));
const store = () => { if (DEV >= 0) return; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {} };
const unlocked = () => (location.hash === '#all' ? TOTAL - 1 : Math.min(save.unlocked, TOTAL - 1));
if (!save.seenV) { save.seen = [...new Set(save.seen + LEVELS.slice(0, unlocked()).map((l) => l.map.join('').replace(/[^1-9]/g, '')).join(''))].join(''); save.seenV = 1; store(); }
const unlock = (n) => { if (n >= TOTAL && !save.done) { save.done = true; store(); } if (n > save.unlocked) { save.unlocked = Math.min(TOTAL - 1, n); store(); } };
const cleared = (c) => (c >= TOTAL - 1 ? !!save.done || save.best[TOTAL - 1] != null : save.unlocked > c);
const free = (i) => location.hash === '#all' || CHECK(i) === i || cleared(Math.min(TOTAL - 1, Math.ceil((i + 1) / 10) * 10 - 1));
const forward = (n) => !save.run || n >= save.run.level;
const meet = (kinds) => { const met = [...new Set(kinds)].filter((k) => !save.seen.includes(k)); if (met.length) { save.seen += met.join(''); store(); } };
const hintMode = () => (input.touch ? (save.ctrl === 'tap' ? 'touch' : save.ctrl === 'tri' && save.triAim === 'stick' ? 'triStick' : save.ctrl) : 'mouse');

let mode = 'title', phase = '', timer = 0, world = null, run = null, demo = null, demoWait = 0;
let slow = 1, slowFor = 0, freeze = 0, lastAim = null, queued = [], autoAt = 0;

const size = () => ({ cw: Math.max(1, host.clientWidth), ch: Math.max(1, host.clientHeight) });
const insets = () => {
  const cs = getComputedStyle($('probe')), n = (k) => parseFloat(cs[k]) || 0;
  return { t: n('paddingTop'), r: n('paddingRight'), b: n('paddingBottom'), l: n('paddingLeft') };
};
const sideHud = (cw, ch) => ch < 560 && cw > ch * 1.45;
function region(cw, ch) {
  const i = insets();
  if (sideHud(cw, ch)) {
    const col = 92;
    return { x: col + i.l, y: 6 + i.t, w: cw - col * 2 - i.l - i.r, h: ch - 12 - i.t - i.b };
  }
  const bars = [...document.querySelectorAll('#hud .pill, #hud button')].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 0);
  const top = Math.max(i.t + 40, ...bars.map((r) => r.bottom)) + 6, side = 8;
  return { x: side + i.l, y: top, w: cw - side * 2 - i.l - i.r, h: ch - top - 10 - i.b };
}
const fitDpr = (cw, ch) => Math.min(2, window.devicePixelRatio || 1, Math.sqrt(9e6 / (cw * ch)));
function resize() {
  if (!game) return;
  const { cw, ch } = size();
  dpr = fitDpr(cw, ch);
  const w = Math.round(cw * dpr), h = Math.round(ch * dpr);
  if (game.scale.width !== w || game.scale.height !== h) game.scale.resize(w, h);
  game.scale.setZoom(1 / dpr);
  layout(true);
}
function layout(keep) {
  if (!view) return;
  const { cw, ch } = size();
  body.classList.toggle('side', sideHud(cw, ch));
  const opt = { cw, ch, dpr, keepDecals: keep };
  if (mode === 'net' && multi.world) {
    view.setWorld(multi.world, { ...opt, zone: multi.zone, number: multi.number, region: region(cw, ch), labels: true, hints: multi.coop ? hintMode() : null });
    return;
  }
  if (mode === 'title' || mode === 'lobby' || !world) {
    if (demo) view.setWorld(demo.world, { ...opt, zone: demo.zone, number: demo.n + 1, region: { x: 0, y: 0, w: cw, h: ch } });
    return;
  }
  view.setWorld(world, { ...opt, zone: ZONE_OF(run.level), number: run.level + 1, region: region(cw, ch), hints: hintMode() });
}

function setMode(m) {
  mode = m;
  body.dataset.mode = m;
  for (const id of ['levels', 'adventure', 'codex', 'settings']) $(id).hidden = true;
  $('pause').hidden = m !== 'pause';
  $('result').hidden = m !== 'result';
  input.active = m === 'play' || m === 'net';
  if (input.active && document.activeElement && document.activeElement !== body) document.activeElement.blur();
  if (m === 'pause') { $('btnResume').focus(); audio.pauseSong(true); }
  if (m === 'play' || m === 'net') audio.pauseSong(false);
  if (m === 'result') { resultAt = performance.now(); $('btnAgain').focus(); }
}

function newDemo() {
  const pool = LEVELS.map((l, i) => i).filter((i) => !LEVELS[i].tutorial && !LEVELS[i].melee && !LEVELS[i].open);
  const n = pool[Math.floor(Math.random() * pool.length)];
  demo = { n, zone: ZONE_OF(n), world: new World(LEVELS[n], { demo: true, rng: seeded(Date.now() & 0xffff) }) };
  demoWait = 0;
}

function goTitle() {
  if (DEV >= 0) load();
  setMode('title');
  $('btnStart').textContent = save.run ? t('continueAt', { n: save.run.level + 1 }) : t('start');
  goLobby();
}

function goLobby() {
  world = null; run = null;
  hideCard();
  newDemo();
  layout();
  audio.song('title');
  audio.intensity(1);
  setLayers([]);
}

function startRun(level, lives = START_LIVES, kills = 0) {
  run = { level, lives, dead: new Set(), kills, mark: kills, entry: lives, shots: 0, hits: 0, time: 0, deaths: 0 };
  beginLevel();
}

function remember(keep) {
  save.unlocked = Math.max(save.unlocked, run.level);
  if (!keep && CHECK(run.level) === run.level && forward(run.level)) save.run = { level: run.level, lives: run.lives, kills: run.kills };
  store();
}

function beginLevel(retry = false, again = false) {
  const n = run.level, lv = LEVELS[n];
  remember(retry || again);
  if (!retry && !again && CHECK(n) === n) run.mark = run.kills;
  run.entry = run.lives;
  world = new World(lv, { dead: run.dead });
  if (!retry) { run.time = 0; run.shots = 0; run.hits = 0; }
  phase = 'intro';
  timer = retry ? 1.1 : 1.9;
  slow = 1; slowFor = 0; freeze = 0;
  setMode('play');
  layout();
  hud(true);
  meet(levelCard(n, world.enemies, retry ? `<p class="count">${t('livesLeft', { n: run.lives })}</p>` : ''));
  audio.play('start');
  audio.song(SONG[ZONE_OF(n)]);
  audio.intensity(1);
  setLayers(world.enemies.map((t) => t.kind));
}

const STREAK = 4, streaks = { w: null, runs: new Map() };
let streakTimer = 0;
function streak(ev, p, w) {
  const by = ev.by, v = ev.tank;
  if (!by || by === v || (by.side ?? by.team) === (v.side ?? v.team)) return 0;
  if (streaks.w !== w) { streaks.w = w; streaks.runs.clear(); }
  const r = streaks.runs.get(by) || { n: 0, at: -99 };
  if (w.time - r.at > STREAK) r.n = 0;
  r.n++; r.at = w.time;
  streaks.runs.set(by, r);
  if (by === p && r.n >= 2) showStreak(r.n);
  return r.n;
}
function showStreak(n) {
  const el = $('streak'), k = Math.min(n, 6);
  el.className = `k${k}`;
  el.innerHTML = `<b>×${n}</b><span>${t(`kill${k}`)}</span>`;
  el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  clearTimeout(streakTimer);
  streakTimer = setTimeout(() => { el.hidden = true; }, 1800);
  audio.play('streak', 0, 1, n);
  haptics.buzz('streak');
}

function hideCard() {
  const el = $('card');
  if (el.hidden) return;
  el.classList.add('out');
  setTimeout(() => { if (el.classList.contains('out')) el.hidden = true; }, 300);
}
function showCard(html, cls = '') {
  const el = $('card');
  el.className = cls;
  el.innerHTML = html;
  el.hidden = false;
}
function levelCard(n, tanks, tail = '') {
  const counts = tally(tanks), kinds = Object.keys(counts).sort(byOrder);
  showCard(`<p class="no">${t('levelN', { n: n + 1 })}</p><h2>${levelName(n)}</h2><div class="chips"></div>${tail}`);
  $('card').querySelector('.chips').append(...kinds.map((k) => chip(k, counts[k], 36)));
  return kinds;
}
function clearCard(n, time, more = '', tail = '') {
  showCard(`<p class="no">${t('levelN', { n: n + 1 })}</p><h2>${t('clear')}</h2><div class="chips"><span>⏱ ${t('secs', { s: time.toFixed(1) })}</span>${more}</div>${tail}`, 'big');
  audio.stopSong(0.5);
  audio.jingle('clear');
}

function goCount() {
  const c = document.querySelector('#card .count');
  if (c && !c.dataset.go) { c.dataset.go = '1'; c.textContent = t('fire'); }
}
host.addEventListener('pointerdown', () => {
  if (mode === 'play' && phase === 'intro' && timer > 0.6) { timer = 0.6; goCount(); }
}, true);
let layerKey = null;
function setLayers(kinds) {
  const key = [...kinds].sort().join('');
  if (key === layerKey) return;
  layerKey = key;
  audio.layers([...key]);
}
function fight() {
  phase = 'fight';
  hideCard();
  audio.play('go');
  audio.intensity(2);
}

function levelClear() {
  phase = 'clear';
  timer = 2.9;
  slow = 0.25; slowFor = 0.9;
  world.clearShots();
  const n = run.level, bonus = (n + 1) % BONUS_EVERY === 0 && n < TOTAL - 1;
  if (bonus) run.lives++;
  const time = run.time, best = save.best[n];
  if (!best || time < best) save.best[n] = Math.round(time * 10) / 10;
  if (n + 1 < TOTAL && CHECK(n + 1) === n + 1 && forward(n + 1) && DEV < 0) save.run = { level: n + 1, lives: run.lives, kills: run.kills };
  store();
  unlock(n + 1);
  const acc = run.shots ? Math.round((run.hits / run.shots) * 100) : 0;
  clearCard(n, time, `<span>${t('accuracy', { n: acc })}</span>`, bonus ? `<p class="new">${t('spare')}</p>` : '');
  if (bonus) audio.play('bonus');
}

function advance() {
  if (phase === 'clear') {
    if (run.level + 1 >= TOTAL) {
      if (forward(TOTAL - 1)) save.run = null;
      store();
      audio.jingle('victory');
      return finish(t('win'), t('winText', { n: run.kills }), [], t('again1'), () => startRun(0));
    }
    run.level++;
    run.dead = new Set();
    return beginLevel();
  }
  if (run.lives > 0) return beginLevel(true);
  const lv = run.level, cp = DEV >= 0 ? lv : CHECK(lv), mark = DEV >= 0 ? 0 : run.mark;
  if (forward(cp)) save.run = { level: cp, lives: START_LIVES, kills: mark };
  store();
  finish(t('over'), t('overText', { n: lv + 1, name: levelName(lv) }), [[t('kills'), run.kills], [t('reached'), lv + 1], [t('deaths'), run.deaths]], t('retryFrom', { n: cp + 1 }), () => startRun(cp, START_LIVES, mark));
}

let again = null, resultAt = 0;
function finish(title, text, stats, label, action) {
  hideCard();
  $('resTitle').textContent = title;
  $('resText').textContent = text;
  $('resStats').innerHTML = stats.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('btnAgain').textContent = label;
  again = action;
  setMode('result');
}

const iconCache = {}, tankURLs = {};
function icon(kind, size) {
  const key = kind + size;
  if (!iconCache[key]) iconCache[key] = portrait(kind, size);
  const src = iconCache[key], c = document.createElement('canvas');
  c.width = src.width; c.height = src.height; c.style.cssText = src.style.cssText;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}
function chip(kind, n, size) {
  const s = document.createElement('span');
  s.append(icon(kind, size), `×${n}`);
  return s;
}

const PANELS = ['levels', 'codex', 'settings', 'mpName', 'adventure', 'install', 'picker', 'fullHint'];
const tally = (tanks) => { const n = {}; for (const t of tanks) n[t.kind] = (n[t.kind] || 0) + 1; return n; };
const byOrder = (a, b) => ORDER.indexOf(a) - ORDER.indexOf(b);
let hudKey = '';
function hud(force) {
  if (!run || !world) return;
  const left = tally(world.enemies);
  const key = [run.level, run.lives, JSON.stringify(left), innerWidth, body.className].join();
  if (key === hudKey && !force) return;
  hudKey = key;
  $('levelNo').textContent = `${run.level + 1}`;
  $('levelName').textContent = levelName(run.level);
  const lives = $('lives');
  lives.replaceChildren(chip('player', run.lives, body.classList.contains('side') ? 26 : 30));
  lives.setAttribute('aria-label', t('livesAria', { n: run.lives }));
  foesBar(world.enemies, left);
}
function foesBar(tanks, left = tally(tanks)) {
  const total = chip('foe', tanks.length, body.classList.contains('side') ? 26 : 30);
  total.className = 'sum';
  total.setAttribute('aria-label', t('foesSum', { n: tanks.length }));
  $('foes').replaceChildren(...Object.keys(left).sort(byOrder).map((k) => chip(k, left[k], 30)), total);
  $('foes').hidden = !tanks.length;
}

function burners(w) {
  if (!w) return [];
  const p = w.player, out = [];
  for (const b of w.bullets) {
    if (!b.alive || b.ghost || b.look !== 'rocket') continue;
    const d = p ? Math.hypot(b.x - p.x, b.y - p.y) : 400;
    const toward = p ? -((p.x - b.x) * b.dx + (p.y - b.y) * b.dy) / (d || 1) : 0;
    out.push([b, pan(b.x, W), Math.max(0.35, 1 - d / 800), 1 - toward * 0.06]);
  }
  return out;
}
function events(w, quiet) {
  const p = w.player;
  for (const ev of w.events) {
    view.handle(ev);
    if (quiet) continue;
    haptics.event(ev, p);
    const pp = ev.x === undefined ? 0 : pan(ev.x, W);
    const near = p && ev.x !== undefined ? Math.max(0.45, 1 - Math.hypot(ev.x - p.x, ev.y - p.y) / 900) : 1;
    switch (ev.e) {
      case 'fire':
        if (ev.team === 0) { audio.play(ev.look === 'shell' ? 'shoot' : ev.look, pp, 1); run.shots++; }
        else audio.play(ev.look === 'shell' ? 'enemyShoot' : ev.look, pp, 0.75 * near);
        break;
      case 'bounce': audio.play(ev.wood ? 'crate' : 'bounce', pp, near, 1 - ev.y / H); break;
      case 'pop': audio.play('pop', pp, 0.7 * near); break;
      case 'blocked': audio.play('blocked', pp, ev.team ? 0.4 : 0.9); break;
      case 'clash': audio.play('clash', pp, 1); break;
      case 'crateBreak': audio.play('crateBreak', pp, 1); break;
      case 'empty': if (ev.team === 0) audio.play('empty'); break;
      case 'mine': audio.play('mine', pp, near); break;
      case 'fuse': if (!ev.chain) audio.play('fuse', pp, 1); break;
      case 'blast': audio.play('explode', pp, 1, true); break;
      case 'kill':
        audio.play('explode', pp, 1);
        if (phase === 'fight') streak(ev, p, w);
        if (ev.tank.team === 1 && phase === 'fight' && p.alive) {
          run.kills++;
          run.dead.add(ev.tank.no);
          if (ev.by === p) { run.hits++; freeze = Math.max(freeze, 0.06); }
        }
        break;
    }
  }
  w.events.length = 0;
}

const ahead = (p, a) => ({ x: p.x + Math.cos(a) * 160, y: p.y + Math.sin(a) * 160, pad: true });
function aimPoint(p) {
  const pad = input.pad, st = input.aimStick;
  if (pad.active && Math.hypot(pad.ax, pad.ay) > 0.3) return ahead(p, Math.atan2(pad.ay, pad.ax));
  if (st) return ahead(p, Math.atan2(st.y, st.x));
  if (input.touch && input.ctrl !== 'tap') return ahead(p, p.turret + input.takeTurn());
  if (input.touch) return input.aimTouch ? view.toWorld(input.aimTouch.x, input.aimTouch.y) : null;
  return input.mouse.seen ? view.toWorld(input.mouse.x, input.mouse.y) : null;
}

function shots(q, p, live, drop) {
  for (let k = input.takeMines(); k > 0; k--) if (live && !drop()) audio.play('empty');
  const now = performance.now() / 1000;
  for (const s of input.takeShots()) q.push({ s, until: now + 0.35 });
  if (q.length > 3) q.splice(0, q.length - 3);
  while (q.length && (!live || now > q[0].until)) q.shift();
  const auto = input.autoFire;
  if (auto && live && p && p.cool <= 0 && now >= autoAt && p.live < p.type.max) { autoAt = now + 0.2; q.length = 0; return Math.atan2(auto.y, auto.x); }
  if (!q.length || !p || p.cool > 0) return null;
  const { s } = q.shift();
  if (s.dir) return Math.atan2(s.dir[1], s.dir[0]);
  if (s.pad) return p.turret;
  const a = view.toWorld(s.sx, s.sy);
  return Math.atan2(a.y - p.y, a.x - p.x);
}

function tick(dt) {
  const p = world.player;
  const [x, y] = input.axis();
  const live = phase === 'fight' && p.alive;
  p.input.x = live ? x : 0;
  p.input.y = live ? y : 0;
  const aim = aimPoint(p);
  if (aim && p.alive && phase !== 'intro') p.turret = Math.atan2(aim.y - p.y, aim.x - p.x);
  lastAim = aim;
  const ang = shots(queued, p, live, () => world.dropMine(p));
  if (ang !== null) { p.turret = ang; world.fire(p, ang); }
  if (phase === 'intro') {
    timer -= dt;
    if (timer <= 0) fight();
    return;
  }
  world.step(dt);
  if (phase === 'fight') run.time += dt;
  events(world);
  if (phase === 'fight') {
    if (!p.alive) {
      phase = 'dead'; timer = 2.2; slow = 0.3; slowFor = 0.7;
      run.lives--; run.deaths++;
      audio.stopSong(0.4);
      audio.play('lose');
      if (run.lives > 0) showCard(`<h2>${t('destroyed')}</h2><p class="count">${t('livesLeft', { n: run.lives })}</p>`);
    } else if (!world.enemies.length) levelClear();
    else {
      audio.intensity(world.enemies.length === 1 ? 3 : 2);
      setLayers(world.enemies.map((t) => t.kind));
    }
  } else if ((timer -= dt) <= 0) advance();
}

function demoTick(dt) {
  const w = demo.world;
  w.step(dt);
  events(w, true);
  if (!w.player.alive || !w.enemies.length) {
    demoWait += dt;
    if (demoWait > 2.5) { newDemo(); layout(); }
  }
}

let acc = 0;
function steps(dt, fn, go) {
  acc += dt;
  let n = 0;
  while (acc >= STEP && go() && n++ < 12) { fn(STEP); acc -= STEP; }
  if (n >= 12) acc = 0;
}
function frame(real) {
  input.update();
  if (multi.active) multi.frame(real);
  if (mode === 'net') { audio.burn(burners(multi.world)); return; }
  let dt = real;
  if (mode === 'play') {
    if (slowFor > 0) { slowFor -= real; dt *= slow; }
    if (freeze > 0) { freeze -= real; dt = 0; }
    steps(dt, tick, () => mode === 'play');
    hud();
  } else if ((mode === 'title' || mode === 'lobby') && demo) steps(real, demoTick, () => true);
  if (view.world) {
    let aim = null;
    if (mode === 'play' && world && world.player.alive && phase !== 'clear') {
      const a = lastAim;
      if (a) aim = { ...a, guide: save.guide && phase === 'fight', cursor: !a.pad && !input.touch, left: TYPES.player.max - world.player.live, max: TYPES.player.max };
    }
    const still = mode === 'pause' || mode === 'result';
    view.draw(still ? 0 : (mode === 'play' ? dt : real), aim, still ? 0 : mode === 'play' ? dt / (real || 1) : 1);
  }
  audio.burn(mode === 'play' ? burners(world) : []);
  if (mode === 'play' && phase === 'intro' && timer < 1.2) goCount();
}

function pause() { if (mode === 'play') setMode('pause'); else if (mode === 'pause') setMode('play'); }
const tall = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 599px)');
const onTurn = () => { if (tall.matches && mode === 'play') setMode('pause'); };
tall.addEventListener('change', onTurn);
addEventListener('keydown', (e) => {
  audio.unlock();
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (e.code === 'KeyP' && e.target && e.target.tagName === 'INPUT') return;
    const open = PANELS.find((id) => !$(id).hidden);
    if (open) { $(open).hidden = true; audio.play('back'); document.activeElement?.blur(); }
    else if (mode === 'net') multi.menu();
    else pause();
  } else if (!(e.target && e.target.tagName === 'INPUT')) {
    if (e.code === 'KeyM') toggleMute();
    else if (e.code === 'KeyF' && canFull) toggleFull();
    else if (e.code === 'KeyR' && mode === 'pause') restart();
  }
});
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click']) addEventListener(type, () => audio.unlock(), true);
addEventListener('blur', () => { if (mode === 'play' && !fullBusy) setMode('pause'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') setMode('pause'); });

const fullEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const canFull = !iOS && !!(root.requestFullscreen || root.webkitRequestFullscreen);
let fullBusy = false;
function syncFull() {
  const b = $('btnFull');
  b.hidden = !canFull || standalone();
  b.setAttribute('aria-pressed', String(!!fullEl()));
  b.setAttribute('aria-label', t(fullEl() ? 'fullExit' : 'full'));
  b.title = t(fullEl() ? 'fullExit' : 'full');
}
async function toggleFull() {
  if (fullBusy) return;
  fullBusy = true;
  try {
    if (fullEl()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      await (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
      if (matchMedia('(pointer: coarse)').matches && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    }
  } catch {}
  finally { fullBusy = false; syncFull(); }
}
const release = () => { if (input) input.clear(); };
function onFull() { syncFull(); settle(); release(); for (const ms of [250, 600, 1100]) setTimeout(release, ms); }
document.addEventListener('fullscreenchange', onFull);
document.addEventListener('webkitfullscreenchange', onFull);
const installer = createInstall({ list: $('installSteps'), open: () => { $('install').hidden = false; }, change: () => { syncFull(); syncInstall(); if (!installer.available) $('install').hidden = true; } });
function syncInstall() { $('btnInstall').hidden = !installer.available; }

let settleTimers = [];
function unscroll() {
  if (document.activeElement instanceof HTMLInputElement) return;
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  for (const el of [document.scrollingElement, document.body]) if (el && (el.scrollTop || el.scrollLeft)) { el.scrollTop = 0; el.scrollLeft = 0; }
}
function settle() {
  settleTimers.forEach(clearTimeout);
  unscroll();
  resize();
  settleTimers = [100, 300, 600, 1000].map((ms) => setTimeout(() => { unscroll(); resize(); }, ms));
}
addEventListener('resize', settle);
addEventListener('orientationchange', settle);
if (screen.orientation) screen.orientation.addEventListener('change', settle);
if (window.visualViewport) visualViewport.addEventListener('resize', settle);
addEventListener('scroll', unscroll, { passive: true });
document.addEventListener('focusout', () => setTimeout(settle, 50));
new ResizeObserver(() => resize()).observe(host);

function toggleMute() {
  save.muted = !save.muted;
  store();
  syncToggles();
}
const CTRL = { tap: 'ctrlTap', tri: 'ctrlTri', twin: 'ctrlTwin' };
function syncToggles() {
  for (const b of document.querySelectorAll('[data-set]')) {
    const k = b.dataset.set;
    b.setAttribute('aria-pressed', String(save[k]));
    b.textContent = t(k);
  }
  for (const b of document.querySelectorAll('[data-pick]')) b.setAttribute('aria-pressed', String(b.dataset.pick === save.ctrl));
  for (const b of document.querySelectorAll('[data-aim]')) b.setAttribute('aria-pressed', String(b.dataset.aim === save.triAim));
  if (input) { input.ctrl = save.ctrl; input.triAim = save.triAim; }
  document.body.dataset.ctrl = save.ctrl;
  document.body.dataset.aim = save.triAim;
  $('ctrlTip').innerHTML = t('ctrlTip', { mode: `<b>${t(CTRL[save.ctrl])}</b>` });
  syncKeys();
  audio.sfx = save.sfx;
  audio.music = save.music;
  audio.muted = save.muted;
  $('btnSound').classList.toggle('muted', save.muted);
}
function syncKeys() {
  const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  $('ctrlKeys').innerHTML = hints(input ? hintMode() : 'mouse').map(([caps, label]) =>
    `<li><span class="${caps.length > 2 ? 'caps tight' : 'caps'}">${caps.map((c) => `<kbd>${esc(c)}</kbd>`).join(caps.length > 2 ? '' : '<i>／</i>')}</span><b>${esc(label)}</b></li>`).join('');
}
function restart() {
  if (!run) return;
  if (phase === 'dead' && run.lives <= 0) { setMode('play'); timer = 0; return; }
  run.lives = Math.min(run.lives, run.entry);
  run.dead = new Set();
  beginLevel(false, true);
}

const on = (id, fn, sound = 'click') => $(id).addEventListener('click', (e) => { audio.unlock(); audio.play(sound); fn(e); });
on('btnSound', () => { toggleMute(); $('btnSound').blur(); });
on('btnFull', () => { toggleFull(); $('btnFull').blur(); });
on('fhGo', () => { $('fullHint').hidden = true; toggleFull(); });
on('btnInstall', () => { audio.play('click'); installer.go(); $('btnInstall').blur(); });
on('btnPause', () => (mode === 'net' ? multi.menu() : pause()));
$('btnMine').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); audio.unlock(); input.mine(); });
on('btnResume', () => setMode('play'));
on('btnRestart', restart);
on('btnQuit', goTitle, 'back');
on('btnHome', goTitle, 'back');
on('btnAgain', () => { if (performance.now() - resultAt > 800 && again) again(); });
for (const b of document.querySelectorAll('[data-set]')) b.addEventListener('click', () => {
  const k = b.dataset.set;
  audio.unlock(); audio.play('click');
  save[k] = !save[k]; store(); syncToggles();
});
for (const [attr, k] of [['pick', 'ctrl'], ['aim', 'triAim']]) for (const b of document.querySelectorAll(`[data-${attr}]`)) b.addEventListener('click', () => {
  audio.unlock(); audio.play('click');
  if (save[k] === b.dataset[attr]) return;
  save[k] = b.dataset[attr];
  store(); syncToggles(); input.clear();
  if (mode !== 'title') layout(true);
});
for (const el of document.querySelectorAll('[data-ic]')) el.insertAdjacentHTML('afterbegin', ic(el.dataset.ic));
$('langPick').innerHTML = [['auto', t('langAuto', { name: LANG_NAMES[AUTO_LANG] })], ...Object.entries(LANG_NAMES)]
  .map(([v, n]) => `<option value="${v}" lang="${v === 'auto' ? LANG : v}">${n}</option>`).join('');
$('langPick').value = LANG_PICK;
$('langPick').addEventListener('change', (e) => { if (!$('settings').hidden && e.target.value !== LANG_PICK) setLang(e.target.value); });
on('btnSettings', () => { $('settings').hidden = false; });
on('btnAdventure', () => { $('adventure').hidden = false; $('btnStart').focus(); });
on('btnVersus', () => multi.open('', 'versus'));
on('btnCoop', () => { $('adventure').hidden = true; multi.open('', 'coop'); });
on('ctrlTip', () => { $('settings').hidden = false; });
const resume = (n) => { const r = save.run; if (r && r.level === n) startRun(n, r.lives, r.kills || 0); else startRun(n); };
on('btnStart', () => resume(save.run ? save.run.level : 0));
on('btnLevels', () => {
  const max = unlocked(), cur = save.run ? save.run.level : -1;
  $('levelGrid').innerHTML = ZONE_RANGE.map(([a, b], k) => { return `<h3>${zoneName(k)}　${a + 1}–${b}</h3><div class="grid">${LEVELS.slice(a, b).map((l, j) => {
    const i = a + j, seen = i <= max, open = seen && free(i), best = save.best[i];
    return `<button type="button" data-n="${i}" class="${[i === cur ? 'now' : '', CHECK(i) === i ? 'cp' : '', seen && !open ? 'past' : ''].join(' ').trim()}" ${open ? '' : 'disabled'}><b>${i + 1}</b>${seen ? levelName(i) : t('locked')}<small>${best ? t('best', { s: best }) : seen ? t('notCleared') : '　'}</small></button>`;
  }).join('')}</div>`; }).join('');
  $('adventure').hidden = true;
  $('levels').hidden = false;
  const now = $('levelGrid').querySelector('.now') || $('levelGrid').querySelector('button:not(:disabled)');
  if (now) { now.scrollIntoView({ block: 'center' }); now.focus(); }
});
$('levelGrid').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b && !b.disabled) { audio.unlock(); audio.play('click'); resume(Number(b.dataset.n)); }
});
const MOVE = { [SPEED.fixed]: 'fixed', [SPEED.slow]: 'slow', [SPEED.fast]: 'fast' };
on('btnCodex', () => {
  const list = $('codexList'), all = location.hash === '#all';
  const known = (k) => k === 'player' || all || save.seen.includes(k);
  list.replaceChildren();
  for (const k of ['player', ...ORDER]) {
    const ty = TYPES[k], wp = ty.gun, li = document.createElement('li'), d = document.createElement('div');
    if (known(k)) {
      d.innerHTML = `<b>${tankName(k)}${ty.stealth ? `<em>${t('stealth')}</em>` : ''}</b><dl>`
        + `<dt title="${t('move')}">${ic('speed')}</dt><dd>${pips(Object.values(SPEED).indexOf(ty.speed), 2)}<small>${t(MOVE[ty.speed])}</small></dd>`
        + `<dt title="${t('shot')}">${ic('weapon')}</dt><dd>${pips(wp.speed >= 400 ? 2 : 1, 2)}<small>${t(wp.look === 'rocket' ? 'rocket' : 'shell')}</small></dd>`
        + `<dt title="${t('ammo')}">${ic('max')}</dt><dd>${pips(ty.max, 5)}</dd>`
        + `<dt title="${t('bounce')}">${ic('bounces')}</dt><dd>${pips(wp.bounces, 2)}</dd>`
        + `<dt title="${t('mines')}">${ic('mines')}</dt><dd>${pips(ty.mines, 5)}</dd></dl>`;
    } else { li.className = 'locked'; d.innerHTML = `<b>${t('unknown')}</b>`; }
    li.append(icon(k, 72), d);
    list.append(li);
  }
  $('codex').hidden = false;
});
for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => { audio.play('back'); b.closest('.panel').hidden = true; document.activeElement?.blur(); });
for (const p of PANELS.map($)) p.addEventListener('click', (e) => { if (e.target === p) p.hidden = true; });

const multi = createMulti({
  $, audio, haptics, save, W, SONG,
  get view() { return view; }, get input() { return input; }, get mode() { return mode; },
  setMode, layout, showCard, hideCard, streak, goTitle, goLobby, aimPoint, on, shots, levelCard, clearCard, foesBar, setLayers, unlock, meet,
  reach: () => unlocked(),
  tankURL: (k) => (tankURLs[k] ||= portrait(k, 30).toDataURL()),
});

syncToggles();
syncFull();
syncInstall();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});

let blank = false, healTimer = 0, heals = [];
const glLost = () => { const gl = game && game.renderer && game.renderer.gl; return !!(gl && gl.isContextLost()); };
function onLost() {
  if (mode === 'play') setMode('pause');
  blank = true;
  queueHeal(300);
}
function queueHeal(ms) {
  clearTimeout(healTimer);
  healTimer = setTimeout(heal, ms);
}
function heal() {
  if (!blank || document.visibilityState !== 'visible') return;
  const now = Date.now();
  heals = heals.filter((t) => now - t < 60000);
  if (heals.length >= 5) return queueHeal(15000);
  heals.push(now);
  blank = false;
  const old = game;
  game = null;
  if (view) view.onFrame = null;
  view = null;
  if (old) {
    try { old.canvas.remove(); } catch {}
    try { old.destroy(true); } catch {}
  }
  try { makeGame(revive); } catch { blank = true; queueHeal(3000); }
}
function watch(scene) {
  const g = scene.game;
  g.canvas.addEventListener('webglcontextlost', () => { if (g === game) onLost(); });
}
function revive(scene) {
  view = scene;
  view.onFrame = frame;
  watch(scene);
  resize();
}
const check = () => { if (document.visibilityState !== 'visible') return; if (glLost()) onLost(); else if (blank) queueHeal(100); };
document.addEventListener('visibilitychange', check);
addEventListener('pageshow', check);
addEventListener('storage', (e) => {
  if (e.key !== KEY || DEV >= 0) return;
  load(e.newValue);
  syncToggles();
  if (mode === 'title') $('btnStart').textContent = save.run ? t('continueAt', { n: save.run.level + 1 }) : t('start');
});
setInterval(check, 1500);

function boot(scene) {
  view = scene;
  watch(scene);
  input = createInput(host, $('stick'));
  input.ctrl = save.ctrl;
  input.triAim = save.triAim;
  input.on('pause', pause);
  input.on('touch', (on) => { body.classList.toggle('touch', on); haptics.touch = on; syncKeys(); layout(true); });
  body.classList.toggle('touch', input.touch);
  haptics.touch = input.touch;
  syncKeys();
  view.onFrame = frame;
  resize();
  goTitle();
  const invite = () => { const m = /^#room=([0-9A-Za-z]{4})$/.exec(location.hash); if (m && !multi.active && mode === 'title') multi.open(m[1].toUpperCase()); };
  invite();
  addEventListener('hashchange', invite);
  const invited = /^#room=/.test(location.hash);
  if (DEV >= 0) { body.classList.add('dev'); startRun(DEV); onTurn(); }
  else if (installer.mobile) { if (installer.available && !invited) installer.show(); }
  else if (canFull && !save.fullHint && !fullEl() && !standalone() && !input.touch && !invited) { $('fullHint').hidden = false; save.fullHint = true; store(); }
  body.classList.add('ready');
  if (!fontsReady) fontWait.then(() => { if (view) view.stale = true; layout(true); });
}

audio.prepare();

let fontsReady = false;
const fontWait = document.fonts
  ? document.fonts.load(`900 40px "${FONT_FAMILY}"`, hintText()).then(() => { fontsReady = true; }, () => {})
  : Promise.resolve();
function makeGame(ready) {
  const { cw, ch } = size();
  dpr = fitDpr(cw, ch);
  game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: host,
    width: Math.round(cw * dpr),
    height: Math.round(ch * dpr),
    backgroundColor: '#bfeff0',
    banner: false,
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    render: { antialias: true, powerPreference: 'high-performance', skipUnreadyShaders: true },
    scene: [new Stage(ready)],
  });
}
Promise.race([fontWait, new Promise((r) => setTimeout(r, 600))]).then(() => makeGame(boot));

window.__game = { multi, get input() { return input; }, get world() { return world; }, get mode() { return mode; }, get phase() { return phase; }, get run() { return run; }, startRun, get view() { return view; }, get game() { return game; } };
