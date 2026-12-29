import { STR } from './lang.js';


export function pick(list) {
  for (const raw of list) {
    const l = String(raw || '').toLowerCase();
    if (l.startsWith('zh')) return /hant|-tw|-hk|-mo/.test(l) ? 'zh-Hant' : 'zh-Hans';
    if (l.startsWith('ja')) return 'ja';
    if (l.startsWith('ko')) return 'ko';
    if (l.startsWith('en')) return 'en';
  }
  return 'en';
}

const browser = typeof navigator !== 'undefined' && typeof location !== 'undefined';
const asked = browser ? new URLSearchParams(location.search).get('lang') : null;
export const LANG_NAMES = { en: 'English', 'zh-Hant': '繁體中文', 'zh-Hans': '简体中文', ja: '日本語', ko: '한국어' };
const PREF = 'ricochet-dock-lang';
const stored = browser ? (() => { try { return localStorage.getItem(PREF); } catch { return null; } })() : null;
export const AUTO_LANG = browser ? pick(navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language]) : 'zh-Hant';
export const LANG_PICK = asked && STR[asked] ? asked : stored && STR[stored] ? stored : 'auto';
export const LANG = LANG_PICK === 'auto' ? AUTO_LANG : LANG_PICK;
export function setLang(v) {
  try { if (v === 'auto') localStorage.removeItem(PREF); else localStorage.setItem(PREF, v); } catch {}
  const u = new URL(location.href);
  u.searchParams.delete('lang');
  if (u.href === location.href) location.reload(); else location.replace(u.href);
}
const D = STR[LANG];
export const FONT_FAMILY = D.font;
export const FONT = `"${D.font}", ${D.fallback}, sans-serif`;
export const FONT_URL = `https://fonts.googleapis.com/css2?family=${D.font.replace(/ /g, '+')}:wght@500;700;900&display=swap`;

export function t(key, vars) {
  const v = D[key] ?? STR.en[key] ?? key;
  if (typeof v === 'function') return v(vars || {});
  return vars ? String(v).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : v;
}

export const tankName = (kind) => D.tanks[kind] ?? kind;
export const levelName = (n) => D.levelNames[n] ?? String(n + 1);
export const arenaName = (id) => D.arenas[id] ?? id;
export const zoneName = (k) => D.zones[k] ?? '';
export const botName = (p) => {
  const m = p && /^bot-(\d+)$/.exec(p.id || '');
  return m ? t('bot', { n: m[1] }) : p ? p.name : '';
};

export function localize(root = document) {
  document.documentElement.lang = LANG;
  document.documentElement.style.setProperty('--font', FONT);
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll('[data-t-label]')) { el.setAttribute('aria-label', t(el.dataset.tLabel)); if (el.hasAttribute('title')) el.title = t(el.dataset.tLabel); }
  for (const el of root.querySelectorAll('[data-t-hint]')) el.placeholder = t(el.dataset.tHint);
}
