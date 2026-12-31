import { t } from './i18n.js';

const UA = navigator.userAgent;
export const iOS = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1 && 'standalone' in navigator);
const android = /Android/.test(UA);
const line = /\bLine\//i.test(UA);
const inApp = line || /FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|KAKAOTALK|Threads|Twitter|; wv\)/i.test(UA);
const safari = iOS && !inApp && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo/.test(UA);
const safariV = Number((/Version\/(\d+)/.exec(UA) || [])[1] || 0);
const samsung = /SamsungBrowser/.test(UA);
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)');
export const standalone = () => navigator.standalone === true || installed.matches;

const dot = (x, y) => `M${x} ${y - 1.8}a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 1 0 0-3.6Z`;
const GLYPH = {
  share: ['line', 'M8.5 9.5h-2v10h11v-10h-2M12 3.5v10M8.5 7 12 3.5 15.5 7'],
  dots: ['fill', dot(5.5, 12) + dot(12, 12) + dot(18.5, 12)],
  kebab: ['fill', dot(12, 5.5) + dot(12, 12) + dot(12, 18.5)],
  burger: ['line', 'M5 7h14M5 12h14M5 17h14'],
  add: ['line', 'M7 4.5h10A2.5 2.5 0 0 1 19.5 7v10a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 17V7A2.5 2.5 0 0 1 7 4.5M12 8.5v7M8.5 12h7'],
  globe: ['line', 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M4 12h16M12 4c2.6 2.2 2.6 13.8 0 16M12 4c-2.6 2.2-2.6 13.8 0 16'],
};
const glyph = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="${GLYPH[k][0]}" d="${GLYPH[k][1]}"/></svg>`;

function steps() {
  if (inApp) return [[iOS ? 'dots' : 'kebab', 'gMenu'], ['globe', iOS ? 'gSafari' : 'gBrowser']];
  if (iOS) return [...(safari && safariV >= 26 ? [['dots', 'gMore']] : []), ['share', 'gShare'], ['add', 'gAddI']];
  return [[samsung ? 'burger' : 'kebab', 'gMenu'], ['add', 'gAddA']];
}

function outside() {
  const u = new URL(location.href);
  u.searchParams.set('openExternalBrowser', '1');
  return u.href;
}

export function createInstall({ list, open, change }) {
  let deferred = null, done = false;
  const shown = () => !list.closest('.panel').hidden;
  const prompt = async () => {
    const d = deferred;
    deferred = null;
    try { await d.prompt(); if ((await d.userChoice).outcome === 'accepted') done = true; } catch {}
    if (shown()) render();
    change();
  };
  const render = () => {
    if (deferred) list.innerHTML = `<li class="out"><button class="go" type="button">${glyph('add')}<b>${t('install')}</b></button></li>`;
    else if (line) list.innerHTML = `<li class="out"><a class="go" href="${outside()}">${glyph('globe')}<b>${t(iOS ? 'gSafari' : 'gBrowser')}</b></a></li>`;
    else list.innerHTML = steps().map(([g, k]) => `<li><span>${glyph(g)}</span><b>${t(k)}</b></li>`).join('');
    const b = list.querySelector('button');
    if (b) b.addEventListener('click', prompt);
  };
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; if (shown()) render(); change(); });
  addEventListener('appinstalled', () => { deferred = null; done = true; change(); });
  installed.addEventListener('change', change);
  return {
    mobile: iOS || android,
    get available() { return !done && !standalone() && (iOS || android || !!deferred); },
    show() { render(); open(); },
    go() { if (deferred) prompt(); else { render(); open(); } },
  };
}
