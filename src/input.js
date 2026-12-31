import { clamp } from './util.js';
const MOVE = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const CODE = { 87: 'KeyW', 65: 'KeyA', 83: 'KeyS', 68: 'KeyD', 38: 'ArrowUp', 40: 'ArrowDown', 37: 'ArrowLeft', 39: 'ArrowRight' };
const codeOf = (e) => (MOVE[e.code] ? e.code : CODE[e.keyCode] || '');
const REACH = 52, TURN = 0.007, FIRE_AT = 0.78, EDGE = 28, GHOST = 700;

export function createInput(canvas, stickEl) {
  const held = new Set();
  const mouse = { x: 0, y: 0, seen: false };
  const zoneL = document.getElementById('zoneL');
  const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0, el: stickEl, zone: zoneL };
  const rs = { id: null, ox: 0, oy: 0, x: 0, y: 0, el: document.getElementById('stickR'), zone: document.getElementById('zoneR') };
  const probe = document.getElementById('probe');
  let reach = REACH, edgeT = EDGE, edgeB = EDGE;
  const fit = () => {
    reach = Math.round(clamp(Math.min(innerWidth, innerHeight) * 0.19, 64, 96));
    rs.el.style.setProperty('--reach', `${reach}px`);
    const cs = getComputedStyle(probe);
    edgeT = (parseFloat(cs.paddingTop) || 0) + EDGE;
    edgeB = Math.max((parseFloat(cs.paddingBottom) || 0) + 14, EDGE);
    document.documentElement.style.setProperty('--edge-b', `${edgeB}px`);
  };
  fit();
  addEventListener('resize', fit);
  const inZone = (el, x, y) => { const r = el.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  const aims = new Map();
  const shots = [];
  let mines = 0, turn = 0, spin = 0, spunAt = 0;
  let touchMode = matchMedia('(pointer: coarse)').matches;
  const setTouch = (on) => { if (touchMode === on) return; touchMode = on; listeners.touch.forEach((f) => f(on)); };
  let touchAt = -1e9, drift = 0;
  let pad = { x: 0, y: 0, ax: 0, ay: 0, fire: false, mine: false, pause: false, active: false };
  const listeners = { pause: [], touch: [] };

  const clear = () => { held.clear(); drop(stick); drop(rs); aims.clear(); turn = spin = 0; };

  const upAt = {}, down = new Set();
  const log = new URLSearchParams(location.search).has('keys') ? keyLog(held, () => touchMode) : null;
  addEventListener('keydown', (e) => {
    if (log) log(e);
    if (e.metaKey) { held.clear(); return; }
    const k = codeOf(e), shift = e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.key === 'Shift';
    if (api.active && (k || shift || e.code === 'Space')) {
      e.preventDefault();
      const f = document.activeElement;
      if (f && f !== document.body && f.blur) f.blur();
    }
    if (k && !e.repeat) down.add(k);
    const late = upAt[k] !== undefined && e.timeStamp < upAt[k] && upAt[k] - e.timeStamp < 1000;
    if (k && down.has(k) && !late) held.add(k);
    if (e.ctrlKey || e.altKey) return;
    if (shift && api.active && !e.repeat) mines++;
    if (e.code === 'Space' && api.active && !e.repeat) shots.push(mouse.seen && !touchMode ? { sx: mouse.x, sy: mouse.y } : { pad: true });
  });
  addEventListener('keyup', (e) => {
    if (log) log(e);
    const k = codeOf(e);
    if (k) { held.delete(k); down.delete(k); upAt[k] = e.timeStamp; }
    else if (!e.code || e.keyCode === 229) { held.clear(); down.clear(); }
    if (e.key === 'Meta') held.clear();
  });
  addEventListener('blur', clear);
  addEventListener('focus', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });

  let buttons = 0;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.timeStamp - touchAt < GHOST) return;
    const down = e.buttons & ~buttons;
    buttons = e.buttons;
    if (down && api.active && canvas.contains(e.target)) {
      if (down & 1) shots.push({ sx: e.clientX, sy: e.clientY });
      if (down & 2) mines++;
    }
    if (mouse.seen) drift += Math.abs(e.clientX - mouse.x) + Math.abs(e.clientY - mouse.y);
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
    if (drift > 4 || down) setTouch(false);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      if (e.timeStamp - touchAt < GHOST) return;
      buttons = e.buttons;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
      if (e.button === 0 && api.active) shots.push({ sx: e.clientX, sy: e.clientY });
      if (e.button === 2 && api.active) mines++;
      return;
    }
    e.preventDefault();
    setTouch(true);
    if (!api.active) return;
    const x = e.clientX, y = e.clientY;
    if (y < edgeT || y > innerHeight - edgeB) return;
    const startL = () => grab(stick, e.pointerId, x, y), startR = () => grab(rs, e.pointerId, x, y);
    const free = (s) => s.id === null || !held_(s.id);
    if (api.ctrl === 'twin') {
      if (x < innerWidth / 2) { if (free(stick)) startL(); }
      else if (free(rs)) startR();
    } else if (api.ctrl === 'tri') {
      if (y < innerHeight / 2) { if (x >= innerWidth / 2) return; shots.push({ pad: true }); }
      else if (x < innerWidth / 2) { if (free(stick)) startL(); }
      else if (free(rs)) { startR(); spin = 0; }
    } else if (free(stick) && inZone(zoneL, x, y)) startL();
    else {
      aims.delete(e.pointerId);
      aims.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });
    }
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }, { passive: false });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') return;
    if (e.pointerId === stick.id) moveL(e.clientX, e.clientY);
    else if (e.pointerId === rs.id) { if (swiping()) twist(e.clientX, e.timeStamp); else drag(rs, e.clientX, e.clientY); }
    else if (aims.has(e.pointerId)) { const a = aims.get(e.pointerId); a.x = e.clientX; a.y = e.clientY; }
  });

  const lift = (e) => {
    if (e.pointerId === stick.id) drop(stick);
    else if (e.pointerId === rs.id) {
      if (swiping() && e.timeStamp - rs.lt < 70) spin = Math.sign(rs.v) * Math.min(Math.max(Math.abs(rs.v) - 3, 0) * 0.5, 6);
      drop(rs);
    }
    else if (aims.has(e.pointerId)) {
      const a = aims.get(e.pointerId);
      if (e.type === 'pointerup' && api.active) shots.push({ sx: a.x, sy: a.y });
      aims.delete(e.pointerId);
    }
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  const swiping = () => api.ctrl === 'tri' && api.triAim === 'swipe';
  const held_ = (id) => { try { return canvas.hasPointerCapture(id); } catch { return false; } };
  const stop = (e) => { if (api.active) e.preventDefault(); };
  document.addEventListener('touchmove', stop, { passive: false });
  document.addEventListener('gesturestart', stop, { passive: false });
  document.addEventListener('gesturechange', stop, { passive: false });
  const felt = (e) => {
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    touchAt = e.timeStamp; drift = 0;
    if (e.type === 'pointerdown') setTouch(true);
  };
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) addEventListener(type, felt, true);
  addEventListener('touchstart', (e) => { touchAt = e.timeStamp; drift = 0; setTouch(true); }, { capture: true, passive: true });
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function grab(s, id, x, y) {
    Object.assign(s, { id, ox: x, oy: y, x: 0, y: 0, lx: x, lt: 0, v: 0 });
    s.el.style.left = `${x}px`; s.el.style.top = `${y}px`;
    s.el.classList.add('on'); s.zone.classList.add('busy');
  }
  function drag(s, x, y) {
    const R = s === rs ? reach : REACH;
    let dx = (x - s.ox) / R, dy = (y - s.oy) / R;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    s.el.firstElementChild.style.transform = `translate(${dx * R}px, ${dy * R}px)`;
    s.x = dx; s.y = dy;
    if (s === rs) s.el.classList.toggle('fire', api.ctrl === 'twin' && m >= FIRE_AT);
    return m;
  }
  function twist(x, at) {
    const d = x - rs.lx, dt = rs.lt ? Math.max(at - rs.lt, 4) : 16;
    const r = d * TURN * Math.min(1 + Math.abs(d) / dt * 0.7, 2.3), k = Math.min(1, dt / 40);
    turn += r;
    rs.v = rs.v * (1 - k) + r / dt * 1000 * k;
    rs.lx = x; rs.lt = at;
  }
  function moveL(x, y) {
    if (drag(stick, x, y) < 0.18) { stick.x = stick.y = 0; return; }
    const h = Math.hypot(stick.x, stick.y);
    if (h < 0.55) { stick.x *= 0.55 / h; stick.y *= 0.55 / h; }
  }
  function drop(s) {
    s.id = null; s.x = s.y = 0;
    s.el.firstElementChild.style.transform = '';
    s.el.classList.remove('on', 'fire'); s.zone.classList.remove('busy');
  }

  function pollPad() {
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() || [] : []; } catch {}
    const gp = [...pads].find((p) => p && p.connected);
    if (!gp) { pad.active = false; return; }
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    const fire = !!(gp.buttons[7]?.pressed || gp.buttons[5]?.pressed || gp.buttons[0]?.pressed);
    const pause = !!gp.buttons[9]?.pressed, mine = !!(gp.buttons[1]?.pressed || gp.buttons[4]?.pressed || gp.buttons[6]?.pressed);
    const x = dz(gp.axes[0] || 0), y = dz(gp.axes[1] || 0), ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
    const dpad = [gp.buttons[14]?.pressed ? -1 : gp.buttons[15]?.pressed ? 1 : 0, gp.buttons[12]?.pressed ? -1 : gp.buttons[13]?.pressed ? 1 : 0];
    if (fire && !pad.fire && api.active) shots.push({ pad: true });
    if (mine && !pad.mine && api.active) mines++;
    if (pause && !pad.pause) listeners.pause.forEach((f) => f());
    const any = x || y || Math.hypot(ax, ay) > 0.3 || fire || dpad[0] || dpad[1];
    pad = { x: x || dpad[0], y: y || dpad[1], ax, ay, fire, mine, pause, active: pad.active || !!any };
  }

  const api = {
    active: false,
    ctrl: 'tap',
    triAim: 'swipe',
    get autoFire() { return api.ctrl === 'twin' && rs.id !== null && Math.hypot(rs.x, rs.y) >= FIRE_AT - 1e-6 ? { x: rs.x, y: rs.y } : null; },
    get aimStick() { return rs.id !== null && Math.hypot(rs.x, rs.y) > 0.3 ? { x: rs.x, y: rs.y } : null; },
    get touch() { return touchMode; },
    get mouse() { return mouse; },
    get aimTouch() { let last = null; for (const a of aims.values()) last = a; return last; },
    get pad() { return pad; },
    on(name, fn) { listeners[name].push(fn); },
    update() { pollPad(); },
    axis() {
      let x = stick.x, y = stick.y;
      for (const code of held) { x += MOVE[code][0]; y += MOVE[code][1]; }
      if (pad.active) { x += pad.x; y += pad.y; }
      const m = Math.hypot(x, y);
      if (m > 1) { x /= m; y /= m; }
      return [x, y];
    },
    takeShots() { return shots.splice(0); },
    takeMines() { const n = mines; mines = 0; return n; },
    takeTurn() {
      const now = performance.now(), dt = Math.min((now - spunAt) / 1000, 0.05);
      spunAt = now;
      if (spin && rs.id === null) { turn += spin * dt; spin *= Math.exp(-8 * dt); if (Math.abs(spin) < 0.05) spin = 0; }
      const n = turn; turn = 0; return n;
    },
    mine() { if (api.active) mines++; },
    clear,
  };
  return api;
}

function keyLog(held, touching) {
  const el = document.createElement('pre'), rows = [];
  el.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:6px 8px;max-width:96vw;font:11px/1.35 ui-monospace,monospace;color:#fff;background:rgba(20,24,50,.82);border-radius:6px;pointer-events:none;white-space:pre';
  document.body.append(el);
  const draw = () => { el.textContent = `touch: ${touching() ? 'y' : 'n'} mtp${navigator.maxTouchPoints}  held: ${[...held].join(' ') || '-'}  focus: ${document.hasFocus() ? 'y' : 'n'} ${document.activeElement ? document.activeElement.tagName + (document.activeElement.id ? '#' + document.activeElement.id : '') : '-'}\n${rows.join('\n')}`; };
  setInterval(draw, 200);
  const add = (row) => { rows.unshift(row); rows.length = Math.min(rows.length, 16); setTimeout(draw, 0); };
  addEventListener('blur', () => add(`blur  ${performance.now().toFixed(0)}`));
  let moved = '', movedAt = 0;
  const point = (e) => {
    if (e.type === 'pointermove') { if (e.pointerType === moved && e.timeStamp - movedAt < 400) return; moved = e.pointerType; movedAt = e.timeStamp; }
    add(`${e.type.replace('pointer', 'p-').padEnd(9)} ${String(e.pointerType || '-').padEnd(6)} b${e.buttons} ${Math.round(e.clientX)},${Math.round(e.clientY)} ${e.timeStamp.toFixed(0)}`);
  };
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(type, point, true);
  for (const type of ['touchstart', 'touchend']) addEventListener(type, (e) => add(`${type.padEnd(10)} n${e.touches.length} ${e.timeStamp.toFixed(0)}`), { capture: true, passive: true });
  return (e) => {
    rows.unshift(`${e.type === 'keydown' ? 'down' : 'up  '} ${(e.code || '-').padEnd(10)} ${String(e.key).padEnd(6)} ${String(e.keyCode).padStart(3)} r${e.repeat ? 1 : 0} c${e.isComposing ? 1 : 0} ${e.timeStamp.toFixed(0)} ${e.target && e.target.tagName}`);
    rows.length = Math.min(rows.length, 16);
    setTimeout(draw, 0);
  };
}
