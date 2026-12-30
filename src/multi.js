import { Client } from './client.js';
import { TRANSPORTS } from './net.js';
import { ARENAS, arena } from './arenas.js';
import { SEATS, validCode } from './room.js';
import { LEVELS, ZONE_OF, STARTS } from './levels.js';
import { MODES } from './match.js';
import { TANK_OPTIONS, ZONES } from './config.js';
import { mapThumb } from './bake.js';
import { pan, pips } from './util.js';
import { ic } from './icons.js';
import { t as T, levelName, arenaName, tankName, botName } from './i18n.js';

const NAME_KEY = 'ricochet-dock-name', ID_KEY = 'ricochet-dock-id';
const WHY = {
  version: 'eVersion', full: 'eFull', replaced: 'eReplaced', timeout: 'eTimeout', closed: 'eClosed', notfound: 'eNotFound',
  'peer-unavailable': 'eNotFound', 'unavailable-id': 'eUnavailable', 'browser-incompatible': 'eBrowser', lost: 'eLost',
};
const whyText = (k) => T(WHY[k] || 'eLost');
const SEG = {
  mode: ['tdm', 'rounds'],
  ff: [false, true],
  speed: ['slow', 'fast', 'turbo'],
  weapon: ['shell', 'rocket'],
};
const segText = (v) => T(v === false ? 'off' : v === true ? 'on' : v);
const LABEL = { mode: 'mode', ff: 'ff', speed: 'move', weapon: 'shot', max: 'ammo', bounces: 'bounce', mines: 'mines' };
const tip = (k) => `title="${T(k)}" aria-label="${T(k)}"`;
const thumbs = {};
const thumb = (map, zone) => (thumbs[map.join('')] ||= mapThumb(map, ZONES[zone]).toDataURL());
const TEAM_NAME = ['teamA', 'teamB'];
const teamName = (k) => T(TEAM_NAME[k]);
const NET = TRANSPORTS.host;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const rand = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const session = (() => {
  const make = () => ({ id: rand(), key: rand() + rand() });
  try {
    const live = sessionStorage.getItem(ID_KEY + '-live');
    let s = null;
    try { s = JSON.parse(sessionStorage.getItem(ID_KEY)); } catch {}
    if (live || !s || typeof s.id !== 'string' || typeof s.key !== 'string') { s = make(); sessionStorage.setItem(ID_KEY, JSON.stringify(s)); }
    sessionStorage.setItem(ID_KEY + '-live', '1');
    addEventListener('pagehide', () => { try { sessionStorage.removeItem(ID_KEY + '-live'); } catch {} });
    addEventListener('pageshow', () => { try { sessionStorage.setItem(ID_KEY + '-live', '1'); } catch {} });
    return s;
  } catch { return make(); }
})();

const SEAT_KEY = 'ricochet-dock-seats', SEAT_LIFE = 30 * 60e3, SEAT_IDLE = 4000;
function seats(fn) {
  try {
    let all = JSON.parse(localStorage.getItem(SEAT_KEY));
    if (!all || typeof all !== 'object') all = {};
    const t = Date.now();
    for (const k of Object.keys(all)) if (!(t - all[k].beat < SEAT_LIFE)) delete all[k];
    const out = fn(all, t);
    localStorage.setItem(SEAT_KEY, JSON.stringify(all));
    return out;
  } catch { return undefined; }
}
const claim = (code) => seats((all, t) => {
  const s = all[code];
  return s && typeof s.id === 'string' && typeof s.key === 'string' && (s.free || t - s.beat > SEAT_IDLE) ? { id: s.id, key: s.key } : null;
}) || session;

let peerLoad = null;
const loadPeer = () => peerLoad || (peerLoad = new Promise((resolve, reject) => {
  if (typeof Peer !== 'undefined') return resolve();
  const s = document.createElement('script');
  s.src = 'vendor/peerjs.min.js';
  s.onload = resolve;
  s.onerror = () => { peerLoad = null; reject({ type: 'network' }); };
  document.head.append(s);
}));

const FLAG = '<svg viewBox="0 0 64 64" aria-hidden="true"><defs><clipPath id="finishFlag"><path d="M16 10h36l-6 12 6 12H16z"/></clipPath></defs><path d="M16 10h36l-6 12 6 12H16z" fill="#fff"/><g clip-path="url(#finishFlag)" fill="#2a3062"><rect x="22" y="10" width="6" height="6"/><rect x="34" y="10" width="6" height="6"/><rect x="46" y="10" width="6" height="6"/><rect x="16" y="16" width="6" height="6"/><rect x="28" y="16" width="6" height="6"/><rect x="40" y="16" width="6" height="6"/><rect x="22" y="22" width="6" height="6"/><rect x="34" y="22" width="6" height="6"/><rect x="46" y="22" width="6" height="6"/><rect x="16" y="28" width="6" height="6"/><rect x="28" y="28" width="6" height="6"/><rect x="40" y="28" width="6" height="6"/></g><path d="M16 10h36l-6 12 6 12H16z" fill="none" stroke="#2a3062" stroke-width="3.5" stroke-linejoin="round"/><path d="M14 6v52" stroke="#2a3062" stroke-width="5" stroke-linecap="round"/></svg>';

export function createMulti(ctx) {
  const { $, audio, W } = ctx;
  let client = null, link = null, hosting = null, code = '', stage = 'off', lastWorld = null;
  let queued = [], lobbyKey = '', dead = null, overAt = 0, cardKey = '', retry = 0, leaving = false, lock = null;
  let token = 0, retryTimer = 0, hiddenAt = 0, lostAt = 0, parked = false, shownRules = '', picking = '', shownPick = '', want = 'versus', pauseShown = false, foesKey = '';
  const now = () => performance.now() / 1000;

  const msg = (text) => { $('mpMsg').textContent = text || ''; };
  const errText = (e) => { const k = WHY[e && e.type] || WHY[e]; return T(k || 'eDefault'); };

  function open(preset = '', kind = 'versus') {
    want = kind;
    $('mpTitle').textContent = T(preset ? 'joinRoom' : kind === 'coop' ? 'coop' : 'versus');
    msg('');
    let name = '';
    try { name = localStorage.getItem(NAME_KEY) || ''; } catch {}
    $('mpNameInput').value = name;
    $('mpCode').value = preset;
    nameStep(true);
    $('mpName').hidden = false;
    setTimeout(() => $('mpNameInput').focus(), 50);
  }

  function nameOk(e) {
    e.preventDefault();
    const name = $('mpNameInput').value.trim().slice(0, 12);
    if (!name) { const el = $('mpNameInput'); el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); el.focus(); return; }
    try { localStorage.setItem(NAME_KEY, name); } catch {}
    $('mpWho').textContent = name;
    nameStep(false);
    audio.play('click');
    if (validCode($('mpCode').value)) join(e);
  }

  function nameStep(on) { $('mpNameForm').hidden = !on; $('mpPick').hidden = on; }

  const myName = () => { try { return localStorage.getItem(NAME_KEY) || T('player'); } catch { return T('player'); } };

  function busy(on) { for (const id of ['mpCreate', 'mpJoin', 'mpRename']) $(id).disabled = on; }

  function makeClient(send, who = session) {
    token++;
    parked = false;
    leaving = false;
    clearTimeout(retryTimer);
    retry = 0; lostAt = 0;
    client = new Client({ id: who.id, key: who.key, name: myName(), reach: ctx.reach(), now, send });
    lastWorld = null; lobbyKey = ''; dead = null; overAt = 0;
  }

  async function create() {
    busy(true); msg(T('creating'));
    try {
      await loadPeer();
      let pending = [];
      makeClient((m) => (hosting ? hosting.send(m) : pending.push(m)));
      const my = token, h = await NET.open((m) => client && client.receive(m), { kind: want });
      if (my !== token || !client) { h.close(); busy(false); return; }
      hosting = h;
      for (const m of pending) hosting.send(m);
      code = hosting.code;
      client.hello();
      wake(true);
      enter();
    } catch (e) { client = null; hosting = null; msg(errText(e)); }
    busy(false);
  }

  async function join(e) {
    if (e) e.preventDefault();
    const c = $('mpCode').value.trim().toUpperCase();
    $('mpCode').value = c;
    if (!validCode(c)) { msg(T('codeRule')); $('mpCode').focus(); return; }
    busy(true); msg(T('connecting'));
    try {
      await loadPeer();
      makeClient((m, fast) => link && link.send(m, fast), claim(c));
      code = c;
      await connect();
      enter();
    } catch (err) { if (err && err.type === 'stale') return; client = null; link = null; msg(errText(err)); }
    busy(false);
  }

  function cancel() {
    if (!client || stage !== 'off' || leaving) return;
    token++;
    clearTimeout(retryTimer);
    if (hosting) hosting.close();
    if (link) link.close();
    client = null; link = null; hosting = null;
    busy(false);
    msg('');
  }
  new MutationObserver(() => { if ($('mpName').hidden) cancel(); }).observe($('mpName'), { attributes: true, attributeFilter: ['hidden'] });

  async function connect() {
    const my = token;
    let l = null;
    l = await NET.join(code, {
      onMessage: (m) => { if (l && link === l && client) client.receive(m); },
      onClose: (why) => { if (l && link === l) lost(why); },
    });
    if (my !== token || leaving || !client) { l.close(); throw { type: 'stale' }; }
    if (link) link.close();
    link = l;
    client.heard = now();
    client.reach = ctx.reach();
    client.hello();
  }

  function lost(why) {
    const l = link;
    link = null;
    if (l) l.close();
    if (leaving || !client || hosting) return;
    if (!lostAt) lostAt = now();
    if (now() - lostAt > 45) return quit(whyText('lost'));
    retry++;
    if (cardKey !== 'retry') { ctx.showCard(`<h2>${T('reconnecting')}</h2>`, ''); cardKey = 'retry'; }
    const my = token;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      if (my !== token || leaving || !client) return;
      connect().catch((e) => { if (my === token && e.type !== 'stale') lost(e.type); });
    }, retry === 1 ? 150 : Math.min(4000, 500 * retry));
  }

  setInterval(() => {
    if (!client || hosting) return;
    if (link) client.beat();
    if (link && client.heard && now() - client.heard > 6) lost('timeout');
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      if (coopPlayer() && stage === 'game' && !client.paused && !client.match.held) client.act({ type: 'pause', on: true });
      return;
    }
    if (client && hiddenAt && Date.now() - hiddenAt > 1000) {
      if (client.world) client.world.events.length = 0;
      client.notes.length = 0;
      client.resync();
      if (!hosting && link) { const my = token; setTimeout(() => { if (my === token && client && link && now() - client.heard > 3) lost('timeout'); }, 2500); }
    }
    hiddenAt = 0;
    if (hosting) wake(true);
  });

  const box = () => document.querySelector('#lobby .lobby');
  const cue = () => { const b = box(); b.classList.toggle('more', b.scrollTop + b.clientHeight < b.scrollHeight - 12); };
  const top = () => { box().scrollTop = 0; requestAnimationFrame(cue); };
  box().addEventListener('scroll', cue, { passive: true });
  addEventListener('resize', () => { if (stage === 'lobby') cue(); });

  function enter() {
    $('mpName').hidden = true;
    stage = 'lobby';
    leaving = false;
    ctx.setMode('lobby');
    $('lbCode').textContent = code;
    $('roomTag').querySelector('b').textContent = code;
    $('lbLeave').textContent = T(hosting ? 'closeRoom' : 'leave');
    try { history.replaceState(null, '', '#room=' + code); } catch {}
    renderLobby(true);
    top();
  }

  async function wake(on) {
    try {
      if (on && navigator.wakeLock && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
      if (!on && lock) { await lock.release(); lock = null; }
    } catch {}
  }

  const beat = (free = false) => { if (client && code && stage !== 'off') seats((all, t) => { all[code] = { id: client.id, key: client.key, beat: t, free }; }); };
  setInterval(beat, 1000);

  function quit(text) {
    if (!text && client && code) seats((all) => { if (all[code] && all[code].id === client.id) delete all[code]; });
    leaving = true;
    token++;
    clearTimeout(retryTimer);
    if (client && !hosting && link) client.leave();
    const l = link, h = hosting;
    if (h) h.close();
    if (l) setTimeout(() => l.close(), 120);
    client = null; link = null; hosting = null; stage = 'off';
    wake(false);
    resetGame();
    $('mpName').hidden = true;
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    ctx.goTitle();
    if (text) { open(); nameStep(false); $('mpWho').textContent = myName(); msg(text); }
  }

  function resetGame() {
    for (const id of ['netMenu', 'netResult', 'nmWho', 'watching', 'picker']) $(id).hidden = true;
    $('feed').replaceChildren();
    document.body.classList.remove('coop');
    if (pauseShown) audio.pauseSong(false);
    pauseShown = false;
    lastWorld = null;
  }

  const find = (id) => client && client.room && [...client.room.slots, ...client.room.bench].find((p) => p && p.id === id);
  const me = () => client && find(client.id);
  const amHost = () => client && client.room && client.room.host === client.id;
  const mySeat = () => client && client.room ? client.room.slots.findIndex((p) => p && p.id === client.id) : -1;
  const isCoop = () => !!(client && client.room && client.room.kind === 'coop');
  const coopPlayer = () => isCoop() && client.match && !client.match.over && mySeat() >= 0;
  const nameOf = (id) => { const p = find(id); return p ? botName(p) : T('player'); };

  function renderLobby(force) {
    if (stage === 'lobby') requestAnimationFrame(cue);
    const r = client && client.room;
    if (!r) return;
    const key = JSON.stringify([r, client.ping, client.away]);
    if (key === lobbyKey && !force) return;
    lobbyKey = key;
    const host = amHost(), lobby = r.phase === 'lobby', seatNo = mySeat(), coop = r.kind === 'coop';
    $('lobby').classList.toggle('coop', coop);
    const side = seatNo < 0 ? -1 : seatNo < SEATS ? 0 : 1;
    const look = (p, i) => {
      if (p.id === client.id) return 'player';
      if (coop) return 'ally';
      const team = i < SEATS ? 0 : 1;
      return side < 0 ? (team ? 'foe' : 'player') : team === side ? 'ally' : 'foe';
    };
    const seat = (p, i) => {
      const you = p && p.id === client.id, away = p && client.away.includes(p.id);
      const tags = [p && p.id === r.host ? `<em class="crown" ${tip('tagHost')}>${ic('crown')}</em>` : '', p && p.ready ? `<em class="ok" ${tip('tagReady')}>${ic('check')}</em>` : '', away ? `<em class="off" ${tip('tagAway')}>${ic('away')}</em>` : ''].join('');
      const ping = p && !p.bot && client.ping[p.id] ? `<small>${client.ping[p.id]}ms</small>` : '';
      const no = coop ? `<em class="pn">${i + 1}P</em>` : '';
      const label = p ? `${no}<img class="tk" src="${ctx.tankURL(look(p, i))}" alt=""><b>${esc(botName(p))}</b>${you ? `<i ${tip('tagYou')}>${ic('you')}</i>` : ''}${tags}${ping}` : `${no}<span>${T('empty')}</span>`;
      let extra = '';
      if (host && lobby && !p && !coop) extra = `<button class="mini" data-bot="${i}" type="button" ${tip('addBot')}>${ic('plus')}${ic('cpu')}</button>`;
      if (host && lobby && p && p.bot) extra = `<button class="mini" data-unbot="${i}" type="button" ${tip('remove')}>${ic('x')}</button>`;
      if (host && p && !p.bot && !you) extra = `<button class="mini" data-host="${esc(p.id)}" type="button" ${tip('giveHost')}>${ic('crown')}</button>`;
      return `<li class="seat${you ? ' me' : ''}${p ? '' : ' empty'}${p && p.bot ? ' bot' : ''}"><button class="sit" data-slot="${i}" type="button" ${p || !lobby ? 'disabled' : ''}>${label}</button>${extra}</li>`;
    };
    document.querySelectorAll('#lobby .team h3').forEach((h, k) => {
      h.className = coop ? 'ally' : side < 0 ? (k ? 'b' : 'a') : k === side ? 'ally' : 'foe';
      h.textContent = coop ? T('coop') : teamName(k);
    });
    $('lbA').innerHTML = r.slots.slice(0, coop ? r.slots.length : SEATS).map((p, i) => seat(p, i)).join('');
    $('lbB').innerHTML = coop ? '' : r.slots.slice(SEATS).map((p, i) => seat(p, i + SEATS)).join('');
    $('lbBench').innerHTML = r.bench.map((p, i) => {
      const you = p && p.id === client.id;
      const extra = host && p && !you ? `<button class="mini" data-host="${esc(p.id)}" type="button" ${tip('giveHost')}>${ic('crown')}</button>` : '';
      return `<li class="seat${you ? ' me' : ''}${p ? '' : ' empty'}"><button class="sit" data-bench="${i}" type="button" ${p || !lobby ? 'disabled' : ''}>${p ? `<b>${esc(p.name)}</b>${you ? `<i ${tip('tagYou')}>${ic('you')}</i>` : ''}${p.id === r.host ? `<em class="crown" ${tip('tagHost')}>${ic('crown')}</em>` : ''}` : `<span>${T('empty')}</span>`}</button>${extra}</li>`;
    }).join('');
    const value = (k) => (k === 'arena' ? r.arena : k === 'mode' ? r.mode : k === 'ff' ? r.ff : k === 'level' ? r.start : r.tank[k]);
    const off = !host || !lobby;
    const hostP = find(r.host), reach = (hostP && hostP.reach) || 0;
    const bad = coop ? (k, v) => k === 'level' && v > reach : (k, v) => (k === 'max' && v === 0 && !r.tank.mines) || (k === 'mines' && v === 0 && !r.tank.max);
    const seg = (k) => `<div class="rule"><span>${ic(k)}${T(LABEL[k])}</span><div class="seg">${SEG[k].map((v) => `<button type="button" data-rule="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${value(k) === v}" ${off || bad(k, v) ? 'disabled' : ''}>${segText(v)}</button>`).join('')}</div></div>`;
    const step = (k) => {
      const opts = TANK_OPTIONS[k], v = value(k), at = opts.indexOf(v), top = opts[opts.length - 1];
      const nudge = (j, sign) => off ? '' : `<button type="button" class="nudge" data-rule="${k}" data-v="${opts[j] ?? v}" ${opts[j] === undefined || bad(k, opts[j]) ? 'disabled' : ''}>${sign}</button>`;
      return `<div class="rule"><span>${ic(k)}${T(LABEL[k])}</span><div class="stepper">${nudge(at - 1, '−')}${pips(v, top)}<b>${v}</b>${nudge(at + 1, '+')}</div></div>`;
    };
    const tile = (k, v, img, name, lock) => `<button type="button" class="tile${lock ? ' lock' : ''}" data-rule="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${value(k) === v}" ${off || lock ? 'disabled' : ''}><img src="${img}" alt=""><span>${name}</span></button>`;
    const levelTile = (n) => tile('level', n, thumb(LEVELS[n].map, ZONE_OF(n)), n > reach ? T('levelN', { n: n + 1 }) : `${n + 1}　${levelName(n)}`, n > reach);
    const arenaTile = (a) => tile('arena', a.id, thumb(a.map, a.zone), arenaName(a.id));
    const cur = arena(r.arena) || ARENAS[0];
    const pick = (k, img, name) => `<button type="button" class="pick" data-open="${k}" ${off ? 'disabled' : ''}><img src="${img}" alt=""><b>${name}</b>${off ? '' : ic('swap')}</button>`;
    const groups = coop
      ? [[T('gLevel'), pick('level', thumb(LEVELS[r.start].map, ZONE_OF(r.start)), `${r.start + 1}　${levelName(r.start)}`)], [T('gRules'), seg('ff')]]
      : [[T('gArena'), `${pick('arena', thumb(cur.map, cur.zone), arenaName(cur.id))}${seg('mode')}${seg('ff')}`], [T('gTank'), ['speed', 'weapon'].map(seg).join('') + ['max', 'bounces', 'mines'].map(step).join('')]];
    if (picking && (off || picking !== (coop ? 'level' : 'arena'))) closePicker();
    if (picking) {
      const tiles = picking === 'level' ? STARTS.map(levelTile).join('') : ARENAS.map(arenaTile).join('');
      if (tiles !== shownPick) { shownPick = tiles; $('pkTiles').innerHTML = tiles; }
    }
    const rules = groups.map(([h, body]) => `<div class="rbox"><div class="rgroup"><h4>${h}</h4>${body}</div></div>`).join('');
    if (rules !== shownRules) { shownRules = rules; $('lbRules').innerHTML = rules; }
    const go = $('lbGo'), mine = me();
    const humans = r.slots.filter((p) => p && !p.bot && p.id !== r.host);
    const waiting = humans.filter((p) => !p.ready).length;
    const teams = [0, 1].map((k) => r.slots.slice(k * SEATS, k * SEATS + SEATS).some(Boolean));
    const short = coop ? !r.slots.every(Boolean) : !(teams[0] && teams[1]);
    if (!lobby) { go.textContent = T(coop ? 'coopOn' : 'matchOn'); go.disabled = true; $('lbStatus').textContent = ''; }
    else if (host) {
      go.textContent = T('go');
      go.disabled = short || waiting > 0;
      $('lbStatus').textContent = short ? T(coop ? 'wait2P' : 'needTeams') : waiting ? (coop ? T('wait2PReady') : T('waitN', { n: waiting })) : '';
    } else if (seatNo >= 0) {
      go.textContent = T(mine && mine.ready ? 'unready' : 'ready');
      go.disabled = false;
      $('lbStatus').textContent = mine && mine.ready ? T('waitStart') : '';
    } else { go.textContent = T('watching'); go.disabled = true; $('lbStatus').textContent = ''; }
  }

  $('lobby').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled || !client) return;
    audio.unlock(); audio.play('click');
    const d = b.dataset;
    if (d.slot !== undefined) client.act({ type: 'seat', slot: Number(d.slot) });
    else if (d.bench !== undefined) client.act({ type: 'bench', slot: Number(d.bench) });
    else if (d.bot !== undefined) client.act({ type: 'bot', slot: Number(d.bot), on: true });
    else if (d.unbot !== undefined) client.act({ type: 'bot', slot: Number(d.unbot), on: false });
    else if (d.host !== undefined) client.act({ type: 'host', to: d.host });
    else if (d.open) openPicker(d.open);
    else if (d.rule) {
      const v = JSON.parse(d.v), k = d.rule;
      if (k === 'arena') client.act({ type: 'arena', arena: v });
      else if (k === 'level') client.act({ type: 'level', level: v });
      else if (k === 'mode') client.act({ type: 'mode', mode: v });
      else if (k === 'ff') client.act({ type: 'ff', on: v });
      else client.act({ type: 'tank', key: k, value: v });
    } else if (b.id === 'lbGo') {
      if (amHost()) client.act({ type: 'start' });
      else { const m = me(); client.act({ type: 'ready', on: !(m && m.ready) }); }
    } else if (b.id === 'lbLeave') quit();
    else if (b.id === 'lbShare') share();
  });

  function openPicker(k) {
    picking = k; shownPick = '';
    $('pkTitle').textContent = T(k === 'level' ? 'levels' : 'pickArena');
    $('picker').hidden = false;
    renderLobby(true);
  }
  function closePicker() { picking = ''; $('picker').hidden = true; }
  new MutationObserver(() => { if ($('picker').hidden) picking = ''; }).observe($('picker'), { attributes: true, attributeFilter: ['hidden'] });
  $('pkTiles').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled || !client) return;
    audio.unlock(); audio.play('click');
    const v = JSON.parse(b.dataset.v);
    if (b.dataset.rule === 'arena') client.act({ type: 'arena', arena: v });
    else client.act({ type: 'level', level: v });
    closePicker();
  });

  async function share() {
    const url = location.origin + location.pathname + '#room=' + code;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: 'Ricochet Dock', text: T('shareText', { code }), url }); return; }
      await navigator.clipboard.writeText(url);
      $('lbShare').textContent = T('copied');
      setTimeout(() => { $('lbShare').textContent = T('invite'); }, 1600);
    } catch {}
  }

  const sideOf = () => { const w = client.world, p = w && w.player; return p ? p.side : null; };
  const teamLabel = (k) => { const s = sideOf(); return s === null ? teamName(k) : T(k === s ? 'ours' : 'theirs'); };

  function introCard() {
    const m = client.match, w = client.world, t = -client.clock(), go = t <= 0.6;
    const key = `L${m.level}${go ? 'go' : ''}`;
    if (key === cardKey) return;
    cardKey = key;
    if (go) {
      const c = document.querySelector('#card .count');
      if (c) c.textContent = T('fire');
      setTimeout(() => { if (cardKey === key) { ctx.hideCard(); cardKey = 'done'; } }, 600);
      audio.play('go'); audio.intensity(2);
      return;
    }
    ctx.levelCard(m.level, w.tanks.filter((x) => x.alive && !x.owner), '<p class="count"></p>');
  }

  function countdown() {
    const m = client.match;
    if (m.kind === 'coop') return introCard();
    const t = -client.clock();
    const title = m.mode === 'rounds' ? T('roundN', { n: m.round }) : T('tdm');
    const text = t > 0 ? String(Math.ceil(t)) : T('fire');
    const key = title + text;
    if (key === cardKey) return;
    cardKey = key;
    const sc = m.mode === 'rounds' ? `<div class="chips"><span>${teamLabel(0)} ${m.score[0]}</span><span>${teamLabel(1)} ${m.score[1]}</span></div>` : '';
    ctx.showCard(`<h2>${title}</h2>${sc}<p class="count">${text}</p>`, '');
    if (t <= 0) { setTimeout(() => { if (cardKey === key) { ctx.hideCard(); cardKey = 'done'; } }, 600); audio.play('go'); audio.intensity(2); }
    else audio.play('click');
  }

  function note(n) {
    switch (n.e) {
      case 'welcome':
        retry = 0; lostAt = 0;
        if (cardKey === 'retry') { ctx.hideCard(); cardKey = ''; }
        break;
      case 'room':
        if (stage === 'lobby') renderLobby();
        if (stage === 'game') awayNotes();
        if (client.room.phase === 'lobby' && stage === 'game' && !(client.match && client.match.over)) toLobby();
        if (stage === 'result') $('nrBack').disabled = client.room.phase !== 'lobby';
        break;
      case 'bye': if (n.why === 'timeout' && !hosting) lost('timeout'); else quit(whyText(n.why)); break;
      case 'dead': dead = { at: now(), by: n.by }; break;
      case 'spawn': dead = null; ctx.hideCard(); cardKey = ''; break;
      case 'round': {
        const s = sideOf(), who = n.win < 0 ? T('draw') : s === null ? T('teamRound', { team: teamName(n.win) }) : T(n.win === s ? 'wonRound' : 'lostRound');
        ctx.showCard(`<p class="no">${T('roundN', { n: n.round })}</p><h2>${who}</h2><div class="chips"><span>${teamLabel(0)} ${n.score[0]}</span><span>${teamLabel(1)} ${n.score[1]}</span></div>`, n.win >= 0 && n.win === s ? 'big' : '');
        cardKey = 'round';
        if (n.win >= 0 && n.win === s) audio.jingle('clear'); else audio.play('lose');
        break;
      }
      case 'overtime':
        ctx.showCard(`<h2>${T('overtime')}</h2><p class="count">${T('sudden')}</p>`, '');
        cardKey = 'ot';
        setTimeout(() => { if (cardKey === 'ot') { ctx.hideCard(); cardKey = ''; } }, 2200);
        audio.intensity(3);
        break;
      case 'over': {
        overAt = now() + 1.8;
        audio.stopSong(0.6);
        audio.play('whistle');
        const s = sideOf(), coop = isCoop(), cls = coop || (s !== null && n.winner === s) ? 'win' : s === null ? '' : 'lose';
        ctx.showCard(`<div class="flag">${FLAG}</div><h2>${T('finish')}</h2>`, `finish ${cls}`);
        cardKey = 'over';
        dead = null;
        break;
      }
      case 'clear':
        if (client.world.player) ctx.unlock(n.level + 1);
        ctx.clearCard(n.level, n.time);
        cardKey = 'held';
        break;
      case 'fail':
        ctx.showCard(`<p class="no">${T('levelN', { n: n.level + 1 })}</p><h2>${T('over')}</h2><p class="count">${T('backRoom')}</p>`, '');
        cardKey = 'held';
        audio.stopSong(0.4);
        audio.play('lose');
        break;
    }
  }

  function syncPause() {
    const p = client.paused;
    if (p && !pauseShown) {
      openMenu();
      $('nmWho').textContent = p === client.id ? T('youPaused') : T('paused', { name: nameOf(p) });
      $('nmWho').hidden = false;
      audio.pauseSong(true);
    } else if (!p && pauseShown) {
      $('netMenu').hidden = true;
      $('nmWho').hidden = true;
      audio.pauseSong(false);
    }
    pauseShown = !!p;
  }

  function levelStart(w) {
    const n = client.match.level, foes = w.tanks.filter((t) => !t.owner).map((t) => t.kind);
    if (w.player) { ctx.unlock(n); ctx.meet(foes); }
    audio.song(ctx.SONG[ZONE_OF(n)]);
    audio.intensity(1);
    ctx.setLayers(foes);
    audio.play('start');
  }

  function awayNotes() {
    const w = client.world;
    if (!w) return;
    const away = new Set(client.away);
    for (const t of w.tanks) {
      const now = away.has(t.owner);
      if (now === !!t.away) continue;
      t.away = now;
      post(`${tag(t)}<i ${tip(now ? 'goneAI' : 'back')}>${now ? ic('away') + ic('cpu') : ic('check')}</i>`);
    }
  }

  function startGame() {
    const w = client.world, again = stage === 'game' && ctx.mode === 'net';
    stage = 'game';
    $('netResult').hidden = true;
    dead = null; overAt = 0; cardKey = ''; queued = [];
    if (ctx.mode !== 'net') ctx.setMode('net');
    lastWorld = w;
    const away = new Set(client.away);
    for (const t of w.tanks) t.away = away.has(t.owner);
    const coop = client.match.kind === 'coop';
    document.body.classList.toggle('coop', coop);
    foesKey = '';
    ctx.layout();
    if (coop) levelStart(w);
    if (again) return;
    $('netMenu').hidden = true;
    pauseShown = false;
    if (coop) return;
    audio.song(ctx.SONG[zoneNow()]);
    audio.intensity(1);
    const t = client.match.tank, kinds = ['1'];
    kinds.push(t.speed === 'slow' ? '2' : '7');
    if (t.weapon === 'rocket') kinds.push('3');
    if (t.max >= 4) kinds.push('5');
    if (t.mines >= 3) kinds.push('4');
    if (t.bounces >= 2) kinds.push('6');
    ctx.setLayers(kinds.slice(-3));
    audio.play('start');
  }

  function toLobby() {
    stage = 'lobby';
    resetGame();
    client.world = null;
    ctx.setMode('lobby');
    ctx.goLobby();
    renderLobby(true);
    top();
  }

  function result() {
    const o = client.match.over, s = sideOf(), r = client.room, coop = client.match.kind === 'coop';
    stage = 'result';
    ctx.hideCard();
    const k = s === 1 ? 1 : 0;
    if (coop) {
      $('nrTitle').textContent = T('win');
      $('nrScore').textContent = T('allClear', { n: LEVELS.length });
    } else {
      $('nrTitle').textContent = s === null ? T('teamWins', { team: teamName(o.winner) }) : T(o.winner === s ? 'victory' : 'defeat');
      $('nrScore').innerHTML = `<b class="a">${teamLabel(k)} ${o.score[k]}</b> : <b class="b">${teamLabel(1 - k)} ${o.score[1 - k]}</b>`;
    }
    const names = new Map(client.world.tanks.map((t) => [t.owner, t]));
    const rows = o.stats.map(([id, k, d]) => ({ id, k, d, t: names.get(id) })).filter((x) => x.t).sort((a, b) => a.t.side - b.t.side || b.k - a.k);
    const best = (list) => list.filter((x) => x.k > 0).sort((a, b) => b.k * 2 - b.d - (a.k * 2 - a.d) || b.k - a.k || a.d - b.d)[0];
    const mvp = best(rows.filter((x) => coop || x.t.side === o.winner)), svp = coop ? null : best(rows.filter((x) => x.t.side !== o.winner));
    const medal = (x) => (x === mvp ? '<em class="medal mvp">MVP</em>' : x === svp ? '<em class="medal svp">SVP</em>' : '');
    $('nrTable').innerHTML = `<tr><th></th><th ${tip('kills')}>${ic('weapon')}</th><th ${tip('deaths')}>${ic('burst')}</th></tr>` + rows.map((x) => `<tr class="${[x.id === client.id ? 'me' : '', x === mvp ? 'mvp' : ''].join(' ').trim()}"><td><img class="tk" src="${ctx.tankURL(['player', 'foe', 'ally'][x.t.team])}" alt="">${esc(x.t.name)}${medal(x)}</td><td>${x.k}</td><td>${x.d}</td></tr>`).join('');
    $('nrBack').disabled = r.phase !== 'lobby';
    $('netResult').hidden = false;
    if (coop || (s !== null && o.winner === s)) audio.jingle('victory'); else audio.play('lose');
  }

  const tag = (t) => `<b class="t${t.team}">${esc(t.owner === client.id ? T('you') : t.name)}</b>`;
  function feed(ev, n = 0) {
    const v = ev.tank, by = ev.by, x = n >= 2 ? `<em class="x">×${n}</em>` : '';
    if (isCoop()) {
      if (!v.owner) return;
      if (by && by !== v && by.owner) return post(`${tag(by)}<i class="tk" ${tip('fTeam')}>${ic('ff')}</i>${tag(v)}`);
      if (!by || by === v) return post(`<i ${tip('fSelf')}>${ic('burst')}</i>${tag(v)}`);
      return post(`<img class="tk" src="${ctx.tankURL(by.kind)}" alt="${esc(tankName(by.kind))}"><i ${tip('fKill')}>${ic('weapon')}</i>${tag(v)}${x}`);
    }
    if (!by) return post(`<i ${tip('fBlown')}>${ic('mines')}</i>${tag(v)}`);
    if (by === v) return post(`<i ${tip('fSelf')}>${ic('burst')}</i>${tag(v)}`);
    post(`${tag(by)}<i class="${by.side === v.side ? 'tk' : ''}" ${tip(by.side === v.side ? 'fTeam' : 'fKill')}>${ic(by.side === v.side ? 'ff' : 'weapon')}</i>${tag(v)}${x}`);
  }

  function post(html) {
    const li = document.createElement('li');
    li.innerHTML = html;
    const f = $('feed');
    f.append(li);
    while (f.children.length > 3) f.firstChild.remove();
    setTimeout(() => li.remove(), 5000);
  }

  function events(w) {
    const p = w.player, view = ctx.view;
    for (const ev of w.events) {
      view.handle(ev);
      ctx.haptics.event(ev, p);
      const pp = ev.x === undefined ? 0 : pan(ev.x, W);
      const near = p && ev.x !== undefined ? Math.max(0.45, 1 - Math.hypot(ev.x - p.x, ev.y - p.y) / 900) : 0.8;
      switch (ev.e) {
        case 'fire': audio.play(ev.team === 0 ? (ev.look === 'shell' ? 'shoot' : ev.look) : (ev.look === 'shell' ? 'enemyShoot' : ev.look), pp, ev.team === 0 ? 1 : 0.75 * near); break;
        case 'bounce': audio.play(ev.wood ? 'crate' : 'bounce', pp, near); break;
        case 'pop': audio.play('pop', pp, 0.7 * near); break;
        case 'blocked': audio.play('blocked', pp, ev.team ? 0.4 : 0.9); break;
        case 'clash': audio.play('clash', pp, near); break;
        case 'crateBreak': audio.play('crateBreak', pp, 1); break;
        case 'empty': if (ev.team === 0) audio.play('empty'); break;
        case 'mine': audio.play('mine', pp, near); break;
        case 'fuse': if (!ev.chain) audio.play('fuse', pp, near); break;
        case 'blast': audio.play('explode', pp, 1, true); break;
        case 'kill': audio.play('explode', pp, 1); feed(ev, ctx.streak(ev, p, w)); break;
      }
    }
    w.events.length = 0;
  }

  let statusKey = '';
  function status(icon, label, n) {
    const key = icon + label + (n ?? '');
    if (key === statusKey) return;
    statusKey = key;
    $('watching').innerHTML = `${ic(icon)}${n ?? ''}`;
    $('watching').setAttribute('aria-label', label);
    $('watching').title = label;
  }

  function coopHud(m, w) {
    $('levelNo').textContent = `${m.level + 1}`;
    $('levelName').textContent = levelName(m.level);
    const down = !!(w.player && !w.player.alive && !m.held);
    status(down ? 'wait' : 'eye', T(down ? 'waitMate' : 'watching'));
    $('watching').hidden = !(stage === 'game' && (sideOf() === null || down));
    const foes = w.tanks.filter((t) => t.alive && !t.owner);
    const key = foes.map((t) => t.kind).sort().join() + document.body.className;
    if (key !== foesKey) { foesKey = key; ctx.foesBar(foes); }
    if (m.held || client.clock() < 0) return;
    audio.intensity(foes.length === 1 ? 3 : 2);
    ctx.setLayers(foes.map((t) => t.kind));
  }

  function hud() {
    const m = client.match, w = client.world;
    if (!m || !w) return;
    if (m.kind === 'coop') return coopHud(m, w);
    const left = m.mode === 'rounds' ? MODES.rounds.round - Math.max(0, client.clock()) : MODES.tdm.time - Math.max(0, client.clock());
    $('levelNo').textContent = m.overtime ? T('otShort') : fmt(left);
    $('levelName').innerHTML = m.mode === 'rounds' ? `${ic('flag')}${m.round}` : '';
    $('levelName').setAttribute('aria-label', m.mode === 'rounds' ? T('roundN', { n: m.round }) : T('tdm'));
    const s = sideOf(), a = s === 1 ? 1 : 0;
    status('eye', T('watching'));
    $('watching').hidden = !(s === null && stage === 'game');
    $('score').innerHTML = `<b class="t0">${m.score[a]}</b><span>:</span><b class="t1">${m.score[1 - a]}</b>`;
    if (s !== null) $('score').setAttribute('aria-label', T('scoreAria', { a: m.score[a], b: m.score[1 - a] }));
    if (m.mode === 'tdm' || !w.player) return;
    const mates = w.tanks.filter((t) => t.alive && t.side === s).length;
    audio.intensity(mates <= 1 ? 3 : 2);
  }

  function frame(real) {
    if (!client) return;
    const view = ctx.view, input = ctx.input, w = client.world, p = w && w.player, playing = ctx.mode === 'net' && w;
    let aim = null;
    if (playing) {
      const [x, y] = input.axis();
      client.steer(x, y);
      if (p && p.alive) { aim = ctx.aimPoint(p); if (aim) client.aim(Math.atan2(aim.y - p.y, aim.x - p.x)); } else input.takeTurn();
      const ang = ctx.shots(queued, p, client.live, () => client.mine());
      if (ang !== null) client.fire(ang);
    } else { input.takeShots(); input.takeMines(); }
    client.frame(real);
    for (const n of client.notes.splice(0)) note(n);
    if (!client) return;
    if (client.world && client.world !== lastWorld && stage !== 'off') startGame();
    if (stage === 'game' && isCoop()) syncPause();
    if (ctx.mode !== 'net' || !client.world) return;
    const cw = client.world, cp = cw.player;
    events(cw);
    let draw = null;
    if (aim && cp && cp.alive && stage === 'game') {
      const max = cp.type.max;
      draw = { ...aim, guide: ctx.save.guide && client.live && max > 0, cursor: !aim.pad && !input.touch, left: max - cp.live, max };
    }
    view.draw(real, draw, 1);
    hud();
    if (stage !== 'game') return;
    const m = client.match;
    if (cardKey === 'retry') return;
    if (client.heard && now() - client.heard > 2.5) { if (cardKey !== 'wait') { ctx.showCard(`<h2>${T('waitHost')}</h2>`, ''); cardKey = 'wait'; } return; }
    if (cardKey === 'wait') { ctx.hideCard(); cardKey = ''; }
    if (m.over) { if (overAt && now() > overAt) result(); return; }
    if (m.held) return;
    if (client.clock() < 0.6 && cardKey !== 'done' && cardKey !== 'round') countdown();
    else if (cardKey === 'round' && client.clock() < 0) cardKey = '';
    if (dead && cp && !cp.alive) {
      const left = Math.max(1, Math.ceil(MODES.tdm.respawn - (now() - dead.at))), tdm = m.kind !== 'coop' && m.mode === 'tdm';
      const rest = m.kind === 'coop' ? T('waitMate') : tdm ? T('respawn', { n: left }) : T('waitRound');
      if (tdm) status('respawn', rest, left); else status('wait', rest);
      $('watching').hidden = false;
      if (now() - dead.at > 1.6) {
        if (cardKey !== 'gone' && cardKey !== 'round') { ctx.hideCard(); cardKey = 'gone'; }
      } else {
        const k = dead.by && dead.by !== cp ? dead.by : null;
        const by = k ? `<span class="killer"><img class="tk" src="${ctx.tankURL(k.owner ? ['player', 'foe', 'ally'][k.team] : k.kind)}" alt="">${esc(k.name || tankName(k.kind))}</span>` : `<span class="killer">${ic('burst')}</span>`;
        if (cardKey !== by && cardKey !== 'round') { ctx.showCard(`<h2 aria-label="${esc(k ? T('killedBy', { name: k.name || tankName(k.kind) }) : T('destroyed'))}">${by}</h2>`, ''); cardKey = by; }
      }
    }
  }

  function openMenu() {
    const coop = isCoop();
    $('netMenu').hidden = false;
    $('nmTitle').textContent = T(coop ? 'pause' : 'menu');
    $('nmResume').textContent = T(coop ? 'resume' : 'backBattle');
    $('nmEnd').textContent = T(coop ? 'endAdventure' : 'endMatch');
    $('nmEnd').hidden = !amHost();
    $('nmLeave').textContent = T(hosting ? 'closeRoom' : 'leaveRoom');
    $('nmResume').focus();
  }

  function menu() {
    if (stage !== 'game') return;
    if (coopPlayer() && !client.match.held) return client.act({ type: 'pause', on: !client.paused });
    if ($('netMenu').hidden) openMenu();
    else resume();
  }

  function resume() {
    if (coopPlayer() && client.paused) client.act({ type: 'pause', on: false });
    $('netMenu').hidden = true;
  }

  $('mpNameForm').addEventListener('submit', nameOk);
  $('mpJoinForm').addEventListener('submit', join);
  $('mpCode').addEventListener('input', () => { const v = $('mpCode').value.toUpperCase().replace(/[^0-9A-Z]/g, ''); if (v !== $('mpCode').value) $('mpCode').value = v; });
  const on = ctx.on;
  on('mpCreate', () => create());
  on('mpRename', () => { nameStep(true); $('mpNameInput').focus(); });
  on('nmResume', resume);
  on('nmEnd', () => { $('netMenu').hidden = true; if (client) client.act({ type: 'end' }); });
  on('nmLeave', () => quit(), 'back');
  on('nrBack', () => { if (client && client.room && client.room.phase === 'lobby') toLobby(); });
  on('nrLeave', () => quit(), 'back');
  addEventListener('pagehide', () => {
    if (!client) return;
    if (hosting) return quit();
    clearTimeout(retryTimer);
    beat(true);
    if (link) { client.leave(true); const l = link; link = null; l.close(); }
    parked = true;
  });
  addEventListener('pageshow', (e) => { if (e.persisted && parked && client && !leaving) { parked = false; retry = 0; lost('parked'); } });

  function zoneNow() {
    const m = client && client.match;
    if (m && m.kind === 'coop') return ZONE_OF(m.level);
    const w = client && client.world, a = w && arena(w.level.id);
    return a ? a.zone : 0;
  }

  return {
    open, frame, menu, quit,
    get active() { return !!client; },
    get world() { return client && client.world; },
    get coop() { return isCoop(); },
    get zone() { return zoneNow(); },
    get number() { const m = client && client.match; if (m && m.kind === 'coop') return m.level + 1; const w = client && client.world; return w ? 100 + ARENAS.findIndex((a) => a.id === w.level.id) : 100; },
    get client() { return client; },
    get stage() { return stage; },
  };
}
