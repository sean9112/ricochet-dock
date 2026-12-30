const KIND = {
  fire: { ms: 10, gap: 70 },
  hit: { ms: 30, gap: 60 },
  boom: { ms: 40, gap: 90 },
  die: { ms: [70, 50, 110], gap: 0, ticks: 2 },
  streak: { ms: [25, 45, 25, 45, 60], gap: 0, ticks: 3 },
};

export function createHaptics() {
  const vibe = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  let label = null, last = 0, busy = 0;
  const tick = () => {
    if (!label) {
      label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
      const sw = document.createElement('input');
      sw.type = 'checkbox'; sw.tabIndex = -1; sw.setAttribute('switch', '');
      label.append(sw);
      document.body.append(label);
    }
    label.click();
  };
  const api = {
    touch: false,
    buzz(kind) {
      const k = KIND[kind], now = performance.now();
      if (!k || !api.touch || now - last < k.gap || now < busy) return;
      last = now;
      busy = now + (Array.isArray(k.ms) ? k.ms.reduce((a, b) => a + b, 0) : 0);
      try {
        if (vibe) navigator.vibrate(k.ms);
        else for (let i = 0; i < (k.ticks || 1); i++) setTimeout(tick, i * 90);
      } catch {}
    },
    event(ev, p) {
      if (!p) return;
      const near = ev.x !== undefined && Math.hypot(ev.x - p.x, ev.y - p.y) < 260;
      if (ev.e === 'fire' && ev.tank === p) api.buzz('fire');
      else if (ev.e === 'kill') api.buzz(ev.tank === p ? 'die' : ev.by === p ? 'hit' : near ? 'boom' : null);
      else if (ev.e === 'blast' && near) api.buzz('boom');
    },
  };
  return api;
}
