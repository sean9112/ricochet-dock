const MOVE = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const REACH = 52;

export function createInput(canvas, stickEl) {
  const held = new Set();
  const mouse = { x: 0, y: 0, seen: false };
  const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const rs = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const zoneL = document.getElementById('zoneL'), zoneR = document.getElementById('zoneR'), zoneF = document.getElementById('zoneF'), stickR = document.getElementById('stickR');
  const inZone = (el, x, y) => { const r = el.getBoundingClientRect(); return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; };
  const aims = new Map();
  const shots = [];
  let mines = 0;
  const knob = stickEl.firstElementChild;
  let touchMode = matchMedia('(pointer: coarse)').matches;
  let pad = { x: 0, y: 0, ax: 0, ay: 0, fire: false, mine: false, pause: false, active: false };
  const listeners = { pause: [], touch: [] };

  const clear = () => { held.clear(); releaseStick(); releaseR(); aims.clear(); };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) { if (e.metaKey) held.clear(); return; }
    if (MOVE[e.code]) { held.add(e.code); if (api.active) e.preventDefault(); }
    if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && api.active && !e.repeat) { e.preventDefault(); mines++; }
    if (e.code === 'Space' && api.active) { e.preventDefault(); if (!e.repeat) shots.push(mouse.seen && !touchMode ? { sx: mouse.x, sy: mouse.y } : { pad: true }); }
  });
  addEventListener('keyup', (e) => { held.delete(e.code); if (e.key === 'Meta') held.clear(); });
  addEventListener('blur', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
    if (touchMode) { touchMode = false; listeners.touch.forEach((f) => f(false)); }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') {
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
      if (e.button === 0 && api.active) shots.push({ sx: e.clientX, sy: e.clientY });
      if (e.button === 2 && api.active) mines++;
      return;
    }
    e.preventDefault();
    if (!touchMode) { touchMode = true; listeners.touch.forEach((f) => f(true)); }
    if (!api.active) return;
    const x = e.clientX, y = e.clientY;
    const startL = () => {
      Object.assign(stick, { id: e.pointerId, ox: x, oy: y, x: 0, y: 0 });
      stickEl.style.left = `${x}px`; stickEl.style.top = `${y}px`;
      stickEl.classList.add('on'); zoneL.classList.add('busy');
    };
    const startR = () => {
      Object.assign(rs, { id: e.pointerId, ox: x, oy: y, x: 0, y: 0 });
      stickR.style.left = `${x}px`; stickR.style.top = `${y}px`;
      stickR.classList.add('on'); zoneR.classList.add('busy');
    };
    const free = (s) => s.id === null || !held_(s.id);
    if (api.ctrl === 'twin') {
      if (x < innerWidth / 2) { if (free(stick)) startL(); }
      else if (free(rs)) startR();
    } else if (api.ctrl === 'tri') {
      if (x >= innerWidth / 2) { if (free(rs)) startR(); }
      else if (y >= innerHeight / 2) { if (free(stick)) startL(); }
      else {
        shots.push({ pad: true });
        zoneF.classList.remove('hit'); void zoneF.offsetWidth; zoneF.classList.add('hit');
      }
    } else if (free(stick) && inZone(zoneL, x, y)) startL();
    else {
      aims.delete(e.pointerId);
      aims.set(e.pointerId, { id: e.pointerId, x: e.clientX, y: e.clientY });
    }
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }, { passive: false });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') return;
    if (e.pointerId === stick.id) moveStick(e.clientX, e.clientY);
    else if (e.pointerId === rs.id) moveR(e.clientX, e.clientY);
    else if (aims.has(e.pointerId)) { const a = aims.get(e.pointerId); a.x = e.clientX; a.y = e.clientY; }
  });

  const lift = (e) => {
    if (e.pointerId === stick.id) releaseStick();
    else if (e.pointerId === rs.id) {
      if (api.ctrl === 'twin' && e.type === 'pointerup' && api.active) shots.push(Math.hypot(rs.x, rs.y) > 0.3 ? { dir: [rs.x, rs.y] } : { pad: true });
      releaseR();
    }
    else if (aims.has(e.pointerId)) {
      const a = aims.get(e.pointerId);
      if (e.type === 'pointerup' && api.active) shots.push({ sx: a.x, sy: a.y });
      aims.delete(e.pointerId);
    }
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  const held_ = (id) => { try { return canvas.hasPointerCapture(id); } catch { return false; } };
  const stop = (e) => { if (api.active) e.preventDefault(); };
  document.addEventListener('touchmove', stop, { passive: false });
  document.addEventListener('gesturestart', stop, { passive: false });
  document.addEventListener('gesturechange', stop, { passive: false });
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !touchMode) { touchMode = true; listeners.touch.forEach((f) => f(true)); }
  }, true);
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function moveStick(x, y) {
    let dx = (x - stick.ox) / REACH, dy = (y - stick.oy) / REACH;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    knob.style.transform = `translate(${dx * REACH}px, ${dy * REACH}px)`;
    const k = m < 0.18 ? 0 : 1;
    stick.x = dx * k; stick.y = dy * k;
    if (k && Math.hypot(stick.x, stick.y) < 0.55) { const q = 0.55 / Math.hypot(stick.x, stick.y); stick.x *= q; stick.y *= q; }
  }
  function releaseStick() {
    stick.id = null; stick.x = stick.y = 0;
    knob.style.transform = '';
    stickEl.classList.remove('on'); zoneL.classList.remove('busy');
  }
  function moveR(x, y) {
    let dx = (x - rs.ox) / REACH, dy = (y - rs.oy) / REACH;
    const m = Math.hypot(dx, dy);
    if (m > 1) { dx /= m; dy /= m; }
    stickR.firstElementChild.style.transform = `translate(${dx * REACH}px, ${dy * REACH}px)`;
    rs.x = dx; rs.y = dy;
  }
  function releaseR() {
    rs.id = null; rs.x = rs.y = 0;
    stickR.firstElementChild.style.transform = '';
    stickR.classList.remove('on'); zoneR.classList.remove('busy');
  }

  function pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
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
    rotated: false,
    ctrl: 'tri',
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
    mine() { if (api.active) mines++; },
    clear,
  };
  return api;
}
