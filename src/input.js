const MOVE = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const REACH = 52;

export function createInput(canvas, stickEl) {
  const held = new Set();
  const mouse = { x: 0, y: 0, seen: false };
  const stick = { id: null, ox: 0, oy: 0, x: 0, y: 0 };
  const aimTouch = { id: null, x: 0, y: 0 };
  const shots = [];
  const knob = stickEl.firstElementChild;
  let touchMode = matchMedia('(pointer: coarse)').matches;
  let pad = { x: 0, y: 0, ax: 0, ay: 0, fire: false, pause: false, active: false };
  const listeners = { pause: [], touch: [] };

  const clear = () => { held.clear(); releaseStick(); aimTouch.id = null; };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) { if (e.metaKey) held.clear(); return; }
    if (MOVE[e.code]) { held.add(e.code); if (api.active) e.preventDefault(); }
    if (e.code === 'Space' && api.active) { e.preventDefault(); if (!e.repeat && mouse.seen) shots.push({ sx: mouse.x, sy: mouse.y }); }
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
      return;
    }
    e.preventDefault();
    if (!touchMode) { touchMode = true; listeners.touch.forEach((f) => f(true)); }
    if (!api.active) return;
    const left = api.rotated ? e.clientY > innerHeight * 0.55 && e.clientX < innerWidth * 0.5 : e.clientX < innerWidth * 0.42;
    if (left && stick.id === null) {
      stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY;
      stickEl.style.left = `${e.clientX}px`; stickEl.style.top = `${e.clientY}px`;
      stickEl.classList.add('on');
      moveStick(e.clientX, e.clientY);
    } else if (aimTouch.id === null) {
      aimTouch.id = e.pointerId; aimTouch.x = e.clientX; aimTouch.y = e.clientY;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch {}
  }, { passive: false });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') return;
    if (e.pointerId === stick.id) moveStick(e.clientX, e.clientY);
    else if (e.pointerId === aimTouch.id) { aimTouch.x = e.clientX; aimTouch.y = e.clientY; }
  });

  const lift = (e) => {
    if (e.pointerId === stick.id) releaseStick();
    else if (e.pointerId === aimTouch.id) {
      if (e.type === 'pointerup' && api.active) shots.push({ sx: aimTouch.x, sy: aimTouch.y });
      aimTouch.id = null;
    }
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function moveStick(x, y) {
    let dx = (x - stick.ox) / REACH, dy = (y - stick.oy) / REACH;
    const m = Math.hypot(dx, dy);
    if (m > 1) { stick.ox += (dx / m) * (m - 1) * REACH; stick.oy += (dy / m) * (m - 1) * REACH; dx /= m; dy /= m; stickEl.style.left = `${stick.ox}px`; stickEl.style.top = `${stick.oy}px`; }
    knob.style.transform = `translate(${dx * REACH}px, ${dy * REACH}px)`;
    const k = m < 0.18 ? 0 : 1;
    stick.x = dx * k; stick.y = dy * k;
    if (k && Math.hypot(stick.x, stick.y) < 0.55) { const q = 0.55 / Math.hypot(stick.x, stick.y); stick.x *= q; stick.y *= q; }
  }
  function releaseStick() {
    stick.id = null; stick.x = stick.y = 0;
    knob.style.transform = '';
    stickEl.classList.remove('on');
  }

  function pollPad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = [...pads].find((p) => p && p.connected);
    if (!gp) { pad.active = false; return; }
    const dz = (v) => (Math.abs(v) < 0.18 ? 0 : v);
    const fire = !!(gp.buttons[7]?.pressed || gp.buttons[5]?.pressed || gp.buttons[0]?.pressed);
    const pause = !!gp.buttons[9]?.pressed;
    const x = dz(gp.axes[0] || 0), y = dz(gp.axes[1] || 0), ax = gp.axes[2] || 0, ay = gp.axes[3] || 0;
    const dpad = [gp.buttons[14]?.pressed ? -1 : gp.buttons[15]?.pressed ? 1 : 0, gp.buttons[12]?.pressed ? -1 : gp.buttons[13]?.pressed ? 1 : 0];
    if (fire && !pad.fire && api.active) shots.push({ pad: true });
    if (pause && !pad.pause) listeners.pause.forEach((f) => f());
    const any = x || y || Math.hypot(ax, ay) > 0.3 || fire || dpad[0] || dpad[1];
    pad = { x: x || dpad[0], y: y || dpad[1], ax, ay, fire, pause, active: pad.active || !!any };
  }

  const api = {
    active: false,
    rotated: false,
    get touch() { return touchMode; },
    get mouse() { return mouse; },
    get aimTouch() { return aimTouch.id === null ? null : aimTouch; },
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
    clear,
  };
  return api;
}
