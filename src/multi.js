import { Client } from './client.js';
import { hostRoom, joinRoom } from './net.js';
import { ARENAS, arena } from './arenas.js';
import { SEATS, validCode } from './room.js';
import { MODES } from './match.js';
import { TANK_OPTIONS } from './config.js';

const NAME_KEY = 'ricochet-dock-name', ID_KEY = 'ricochet-dock-id';
const WHY = {
  version: '房主的遊戲版本不同，請重新整理頁面',
  full: '房間已滿',
  replaced: '你在其他分頁進入了這個房間',
  timeout: '連線逾時',
  closed: '開房的人關閉了房間',
  notfound: '找不到這個房號',
  'peer-unavailable': '找不到這個房號',
  'unavailable-id': '無法建立房間，請再試一次',
  'browser-incompatible': '這個瀏覽器不支援多人連線',
  lost: '和房主的連線中斷了',
};
const RULES = [
  ['arena', '地圖', ARENAS.map((a) => [a.id, a.name])],
  ['mode', '模式', [['tdm', '團隊死鬥'], ['rounds', '回合淘汰']]],
  ['ff', '友傷', [[false, '關'], [true, '開']]],
  ['speed', '移動', [['slow', '緩慢'], ['fast', '快速'], ['turbo', '超快']]],
  ['weapon', '彈速', [['shell', '砲彈'], ['rocket', '火箭']]],
  ['max', '彈數', TANK_OPTIONS.max.map((v) => [v, String(v)]), true],
  ['bounces', '反彈', TANK_OPTIONS.bounces.map((v) => [v, String(v)]), true],
  ['mines', '地雷', TANK_OPTIONS.mines.map((v) => [v, String(v)]), true],
];
const TEAM_NAME = ['A 隊', 'B 隊'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const pan = (x, W) => Math.max(-0.8, Math.min(0.8, (x / W - 0.5) * 1.6)) || 0;

function sessionId() {
  try {
    let id = sessionStorage.getItem(ID_KEY);
    if (!id) { id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); sessionStorage.setItem(ID_KEY, id); }
    return id;
  } catch { return Math.random().toString(36).slice(2, 12); }
}

let peerLoad = null;
const loadPeer = () => peerLoad || (peerLoad = new Promise((resolve, reject) => {
  if (typeof Peer !== 'undefined') return resolve();
  const s = document.createElement('script');
  s.src = 'vendor/peerjs.min.js';
  s.onload = resolve;
  s.onerror = () => { peerLoad = null; reject({ type: 'network' }); };
  document.head.append(s);
}));

export function createMulti(ctx) {
  const { $, audio, W } = ctx;
  let client = null, link = null, hosting = null, code = '', stage = 'off', lastWorld = null;
  let queued = [], lobbyKey = '', dead = null, overAt = 0, cardKey = '', retry = 0, leaving = false, lock = null;
  let token = 0, retryTimer = 0, hiddenAt = 0, parked = false, shownRules = '';
  const now = () => performance.now() / 1000;

  const msg = (text) => { $('mpMsg').textContent = text || ''; };
  const errText = (e) => WHY[e && e.type] || WHY[e] || '連不上配對伺服器，請稍後再試';

  function open(preset = '') {
    msg('');
    let name = '';
    try { name = localStorage.getItem(NAME_KEY) || ''; } catch {}
    $('mpNameInput').value = name;
    $('mpCode').value = preset;
    $('mpNameForm').hidden = false;
    $('mpPick').hidden = true;
    $('mpName').hidden = false;
    setTimeout(() => $('mpNameInput').focus(), 50);
  }

  function nameOk(e) {
    e.preventDefault();
    const name = $('mpNameInput').value.trim().slice(0, 12);
    if (!name) { $('mpNameInput').focus(); return; }
    try { localStorage.setItem(NAME_KEY, name); } catch {}
    $('mpWho').textContent = name;
    $('mpNameForm').hidden = true;
    $('mpPick').hidden = false;
    audio.play('click');
    if (validCode($('mpCode').value)) join(e);
  }

  const myName = () => { try { return localStorage.getItem(NAME_KEY) || '玩家'; } catch { return '玩家'; } };

  function busy(on) { for (const id of ['mpCreate', 'mpJoin', 'mpRename']) $(id).disabled = on; }

  function makeClient(send) {
    token++;
    parked = false;
    leaving = false;
    clearTimeout(retryTimer);
    retry = 0;
    client = new Client({ id: sessionId(), name: myName(), now, send });
    lastWorld = null; lobbyKey = ''; dead = null; overAt = 0;
  }

  async function create() {
    busy(true); msg('建立房間中…');
    try {
      await loadPeer();
      let pending = [];
      makeClient((m) => (hosting ? hosting.send(m) : pending.push(m)));
      hosting = await hostRoom((m) => client && client.receive(m));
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
    if (!validCode(c)) { msg('房號是 4 個英數字'); $('mpCode').focus(); return; }
    busy(true); msg('連線中…');
    try {
      await loadPeer();
      makeClient((m, fast) => link && link.send(m, fast));
      code = c;
      await connect();
      enter();
    } catch (err) { client = null; link = null; msg(errText(err)); }
    busy(false);
  }

  async function connect() {
    const my = token;
    let l = null;
    l = await joinRoom(code, {
      onMessage: (m) => { if (l && link === l && client) client.receive(m); },
      onClose: (why) => { if (l && link === l) lost(why); },
    });
    if (my !== token || leaving || !client) { l.close(); throw { type: 'stale' }; }
    if (link) link.close();
    link = l;
    client.heard = now();
    client.hello();
  }

  function lost(why) {
    const l = link;
    link = null;
    if (l) l.close();
    if (leaving || !client || hosting) return;
    if (why === 'notfound' && retry >= 3) return quit(WHY.lost);
    if (++retry > 8) return quit(WHY.lost);
    if (cardKey !== 'retry') { ctx.showCard('<h2>重新連線中</h2>', ''); cardKey = 'retry'; }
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
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (client && !hosting && link && hiddenAt && Date.now() - hiddenAt > 8000) lost('timeout');
    hiddenAt = 0;
  });

  function enter() {
    $('mpName').hidden = true;
    stage = 'lobby';
    leaving = false;
    ctx.setMode('lobby');
    $('lbCode').textContent = code;
    $('lbLeave').textContent = hosting ? '關閉房間' : '離開';
    try { history.replaceState(null, '', '#room=' + code); } catch {}
    renderLobby(true);
  }

  async function wake(on) {
    try {
      if (on && navigator.wakeLock && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); }
      if (!on && lock) { await lock.release(); lock = null; }
    } catch {}
  }
  document.addEventListener('visibilitychange', () => { if (hosting && document.visibilityState === 'visible') wake(true); });

  function quit(text) {
    leaving = true;
    token++;
    clearTimeout(retryTimer);
    if (client && !hosting && link) client.leave();
    const l = link, h = hosting;
    if (h) h.close();
    if (l) setTimeout(() => l.close(), 120);
    client = null; link = null; hosting = null; stage = 'off'; lastWorld = null;
    wake(false);
    for (const id of ['netMenu', 'netResult', 'mpName']) $(id).hidden = true;
    $('feed').replaceChildren();
    $('watching').hidden = true;
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    ctx.goTitle();
    if (text) { open(); $('mpPick').hidden = false; $('mpNameForm').hidden = true; $('mpWho').textContent = myName(); msg(text); }
  }

  const me = () => client && client.room && [...client.room.slots, ...client.room.bench].find((p) => p && p.id === client.id);
  const amHost = () => client && client.room && client.room.host === client.id;
  const mySeat = () => client && client.room ? client.room.slots.findIndex((p) => p && p.id === client.id) : -1;

  function renderLobby(force) {
    const r = client && client.room;
    if (!r) return;
    const key = JSON.stringify([r, client.ping, client.away]);
    if (key === lobbyKey && !force) return;
    lobbyKey = key;
    const host = amHost(), lobby = r.phase === 'lobby', seatNo = mySeat();
    const seat = (p, i) => {
      const you = p && p.id === client.id, away = p && client.away.includes(p.id);
      const tags = [p && p.id === r.host ? '<em class="crown">房主</em>' : '', p && p.ready ? '<em class="ok">準備</em>' : '', away ? '<em class="off">斷線</em>' : ''].join('');
      const ping = p && !p.bot && client.ping[p.id] ? `<small>${client.ping[p.id]}ms</small>` : '';
      const label = p ? `<b>${esc(p.name)}</b>${you ? '<i>你</i>' : ''}${tags}${ping}` : '<span>空位</span>';
      let extra = '';
      if (host && lobby && !p) extra = `<button class="mini" data-bot="${i}" type="button">＋電腦</button>`;
      if (host && lobby && p && p.bot) extra = `<button class="mini" data-unbot="${i}" type="button">移除</button>`;
      if (host && p && !p.bot && !you) extra = `<button class="mini" data-host="${esc(p.id)}" type="button">交給他</button>`;
      return `<li class="seat${you ? ' me' : ''}${p ? '' : ' empty'}${p && p.bot ? ' bot' : ''}"><button class="sit" data-slot="${i}" type="button" ${p || !lobby ? 'disabled' : ''}>${label}</button>${extra}</li>`;
    };
    const side = seatNo < 0 ? -1 : seatNo < SEATS ? 0 : 1;
    document.querySelectorAll('#lobby .team .dot').forEach((d, k) => { d.className = 'dot ' + (side < 0 ? (k ? 'b' : 'a') : k === side ? 'ally' : 'foe'); });
    $('lbA').innerHTML = r.slots.slice(0, SEATS).map((p, i) => seat(p, i)).join('');
    $('lbB').innerHTML = r.slots.slice(SEATS).map((p, i) => seat(p, i + SEATS)).join('');
    $('lbBench').innerHTML = r.bench.map((p, i) => {
      const you = p && p.id === client.id;
      const extra = host && p && !you ? `<button class="mini" data-host="${esc(p.id)}" type="button">交給他</button>` : '';
      return `<li class="seat${you ? ' me' : ''}${p ? '' : ' empty'}"><button class="sit" data-bench="${i}" type="button" ${p || !lobby ? 'disabled' : ''}>${p ? `<b>${esc(p.name)}</b>${you ? '<i>你</i>' : ''}${p.id === r.host ? '<em class="crown">房主</em>' : ''}` : '<span>空位</span>'}</button>${extra}</li>`;
    }).join('');
    const value = (k) => (k === 'arena' ? r.arena : k === 'mode' ? r.mode : k === 'ff' ? r.ff : r.tank[k]);
    const off = !host || !lobby;
    const bad = (k, v) => (k === 'max' && v === 0 && !r.tank.mines) || (k === 'mines' && v === 0 && !r.tank.max);
    const rules = RULES.map(([k, label, opts, pick]) => pick
      ? `<label class="rule"><span>${label}</span><select class="pick" data-rule="${k}" ${off ? 'disabled' : ''}>${opts.map(([v, text]) => `<option value="${v}" ${value(k) === v ? 'selected' : ''} ${bad(k, v) ? 'disabled' : ''}>${text}</option>`).join('')}</select></label>`
      : `<div class="rule"><span>${label}</span><div class="seg">${opts.map(([v, text]) => `<button type="button" data-rule="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${value(k) === v}" ${off || bad(k, v) ? 'disabled' : ''}>${text}</button>`).join('')}</div></div>`).join('');
    if (rules !== shownRules) { shownRules = rules; $('lbRules').innerHTML = rules; }
    const go = $('lbGo'), mine = me();
    const humans = r.slots.filter((p) => p && !p.bot && p.id !== r.host);
    const waiting = humans.filter((p) => !p.ready).length;
    const teams = [0, 1].map((k) => r.slots.slice(k * SEATS, k * SEATS + SEATS).some(Boolean));
    if (!lobby) { go.textContent = '比賽進行中'; go.disabled = true; $('lbStatus').textContent = ''; }
    else if (host) {
      go.textContent = '開始';
      go.disabled = !(teams[0] && teams[1]) || waiting > 0;
      $('lbStatus').textContent = !(teams[0] && teams[1]) ? '兩隊都要有人或電腦' : waiting ? `等待 ${waiting} 人準備` : '';
    } else if (seatNo >= 0) {
      go.textContent = mine && mine.ready ? '取消準備' : '準備';
      go.disabled = false;
      $('lbStatus').textContent = mine && mine.ready ? '等待房主開始' : '';
    } else { go.textContent = '觀戰中'; go.disabled = true; $('lbStatus').textContent = ''; }
  }

  $('lobby').addEventListener('change', (e) => {
    const s = e.target.closest('select[data-rule]');
    if (!s || s.disabled || !client) return;
    audio.unlock(); audio.play('click');
    shownRules = '';
    client.act({ type: 'tank', key: s.dataset.rule, value: Number(s.value) });
  });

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
    else if (d.rule) {
      const v = JSON.parse(d.v), k = d.rule;
      if (k === 'arena') client.act({ type: 'arena', arena: v });
      else if (k === 'mode') client.act({ type: 'mode', mode: v });
      else if (k === 'ff') client.act({ type: 'ff', on: v });
      else client.act({ type: 'tank', key: k, value: v });
    } else if (b.id === 'lbGo') {
      if (amHost()) client.act({ type: 'start' });
      else { const m = me(); client.act({ type: 'ready', on: !(m && m.ready) }); }
    } else if (b.id === 'lbLeave') quit();
    else if (b.id === 'lbShare') share();
  });

  async function share() {
    const url = location.origin + location.pathname + '#room=' + code;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: '跳彈碼頭', text: `房號 ${code}`, url }); return; }
      await navigator.clipboard.writeText(url);
      $('lbShare').textContent = '已複製連結';
      setTimeout(() => { $('lbShare').textContent = '邀請'; }, 1600);
    } catch {}
  }

  const sideOf = () => { const w = client.world, p = w && w.player; return p ? p.side : null; };
  const teamLabel = (k) => { const s = sideOf(); return s === null ? TEAM_NAME[k] : k === s ? '我方' : '對方'; };

  function countdown() {
    const m = client.match;
    const t = -client.clock();
    const title = m.mode === 'rounds' ? `第 ${m.round} 回合` : '團隊死鬥';
    const text = t > 0 ? String(Math.ceil(t)) : '開火！';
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
        retry = 0;
        if (cardKey === 'retry') { ctx.hideCard(); cardKey = ''; }
        break;
      case 'room':
        if (stage === 'lobby') renderLobby();
        if (stage === 'game') awayNotes();
        if (client.room.phase === 'lobby' && stage === 'game' && !(client.match && client.match.over)) toLobby();
        if (stage === 'result') $('nrBack').disabled = client.room.phase !== 'lobby';
        break;
      case 'bye': if (n.why === 'timeout' && !hosting) lost('timeout'); else quit(WHY[n.why] || WHY.lost); break;
      case 'dead': dead = { at: now(), by: n.by }; break;
      case 'spawn': dead = null; ctx.hideCard(); cardKey = ''; break;
      case 'round': {
        const s = sideOf(), who = n.win < 0 ? '平手' : s === null ? `${TEAM_NAME[n.win]}拿下這回合` : n.win === s ? '拿下這回合' : '輸掉這回合';
        ctx.showCard(`<p class="no">第 ${n.round} 回合</p><h2>${who}</h2><div class="chips"><span>${teamLabel(0)} ${n.score[0]}</span><span>${teamLabel(1)} ${n.score[1]}</span></div>`, n.win >= 0 && n.win === s ? 'big' : '');
        cardKey = 'round';
        audio.play(n.win >= 0 && n.win === s ? 'clear' : 'lose');
        break;
      }
      case 'overtime':
        ctx.showCard('<h2>延長賽</h2><p class="count">下一個擊毀定勝負</p>', '');
        cardKey = 'ot';
        setTimeout(() => { if (cardKey === 'ot') { ctx.hideCard(); cardKey = ''; } }, 2200);
        audio.intensity(3);
        break;
      case 'over': overAt = now() + 1.6; audio.stopSong(0.8); break;
    }
  }

  function awayNotes() {
    const w = client.world;
    if (!w) return;
    const away = new Set(client.away);
    for (const t of w.tanks) {
      const now = away.has(t.owner);
      if (now === !!t.away) continue;
      t.away = now;
      post(now ? `${tag(t)}<span>離線，由電腦接手</span>` : `${tag(t)}<span>回來了</span>`);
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
    ctx.layout();
    if (again) return;
    $('netMenu').hidden = true;
    const zone = arena(w.level.id) ? arena(w.level.id).zone : 0;
    audio.song(ctx.SONG[zone]);
    audio.intensity(1);
    const t = client.match.tank, kinds = ['1'];
    if (t.speed === 'fast') kinds.push('7'); else kinds.push('2');
    if (t.weapon === 'rocket') kinds.push('3');
    if (t.max >= 4) kinds.push('5');
    if (t.mines >= 3) kinds.push('4');
    if (t.bounces >= 2) kinds.push('6');
    audio.layers(kinds.slice(-3));
    audio.play('start');
  }

  function toLobby() {
    stage = 'lobby';
    $('netResult').hidden = true;
    $('netMenu').hidden = true;
    $('feed').replaceChildren();
    $('watching').hidden = true;
    ctx.hideCard();
    lastWorld = null;
    client.world = null;
    ctx.setMode('lobby');
    ctx.goLobby();
    renderLobby(true);
  }

  function result() {
    const o = client.match.over, s = sideOf(), r = client.room;
    stage = 'result';
    ctx.hideCard();
    $('nrTitle').textContent = s === null ? `${TEAM_NAME[o.winner]}獲勝` : o.winner === s ? '勝利' : '落敗';
    const k = s === 1 ? 1 : 0;
    $('nrScore').innerHTML = `<b class="a">${teamLabel(k)} ${o.score[k]}</b> : <b class="b">${teamLabel(1 - k)} ${o.score[1 - k]}</b>`;
    const names = new Map(client.world.tanks.map((t) => [t.owner, t]));
    const rows = o.stats.map(([id, k, d]) => ({ id, k, d, t: names.get(id) })).filter((x) => x.t).sort((a, b) => a.t.side - b.t.side || b.k - a.k);
    $('nrTable').innerHTML = `<tr><th></th><th>擊毀</th><th>陣亡</th></tr>` + rows.map((x) => `<tr class="${x.id === client.id ? 'me' : ''}"><td><i class="dot ${['self', 'foe', 'ally'][x.t.team]}"></i>${esc(x.t.name)}</td><td>${x.k}</td><td>${x.d}</td></tr>`).join('');
    $('nrBack').disabled = r.phase !== 'lobby';
    $('netResult').hidden = false;
    audio.play(s !== null && o.winner === s ? 'victory' : 'lose');
  }

  const tag = (t) => `<b class="t${t.team}">${esc(t.owner === client.id ? '你' : t.name)}</b>`;
  function feed(ev) {
    const v = ev.tank, by = ev.by;
    if (!by) return post(`${tag(v)}<span>被炸毀</span>`);
    if (by === v) return post(`${tag(v)}<span>自爆</span>`);
    post(by.side === v.side ? `${tag(by)}<span>誤擊</span>${tag(v)}` : `${tag(by)}<span>擊毀</span>${tag(v)}`);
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
        case 'kill': audio.play('explode', pp, 1); feed(ev); break;
      }
    }
    w.events.length = 0;
  }

  function hud() {
    const m = client.match, w = client.world;
    if (!m || !w) return;
    const left = m.mode === 'rounds' ? MODES.rounds.round - Math.max(0, client.clock()) : MODES.tdm.time - Math.max(0, client.clock());
    $('levelNo').textContent = m.overtime ? '延長' : fmt(left);
    $('levelName').textContent = m.mode === 'rounds' ? `第 ${m.round} 回合` : '團隊死鬥';
    const s = sideOf(), a = s === 1 ? 1 : 0;
    $('watching').hidden = !(s === null && stage === 'game');
    $('score').innerHTML = `<b class="t0">${m.score[a]}</b><span>:</span><b class="t1">${m.score[1 - a]}</b>`;
    if (s !== null) $('score').setAttribute('aria-label', `我方 ${m.score[a]} 比 對方 ${m.score[1 - a]}`);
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
      if (p && p.alive) { aim = ctx.aimPoint(p); if (aim) client.aim(Math.atan2(aim.y - p.y, aim.x - p.x)); }
      const t = now();
      for (let k = input.takeMines(); k > 0; k--) if (client.live && !client.mine()) audio.play('empty');
      for (const s of input.takeShots()) queued.push({ s, until: t + 0.35 });
      if (queued.length > 3) queued.splice(0, queued.length - 3);
      while (queued.length && (!client.live || t > queued[0].until)) queued.shift();
      if (queued.length && p && p.cool <= 0) {
        const { s } = queued.shift();
        let ang = p.turret;
        if (s.dir) { const [ax, ay] = s.dir; ang = Math.atan2(ay, ax); }
        else if (!s.pad) { const a = view.toWorld(s.sx, s.sy); ang = Math.atan2(a.y - p.y, a.x - p.x); }
        client.fire(ang);
      }
    } else { input.takeShots(); input.takeMines(); }
    client.frame(real);
    for (const n of client.notes.splice(0)) note(n);
    if (!client) return;
    if (client.world && client.world !== lastWorld && stage !== 'off') startGame();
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
    if (client.heard && now() - client.heard > 2.5) { if (cardKey !== 'wait') { ctx.showCard('<h2>等待房主</h2>', ''); cardKey = 'wait'; } return; }
    if (cardKey === 'wait') { ctx.hideCard(); cardKey = ''; }
    if (m.over) { if (overAt && now() > overAt) result(); return; }
    if (client.clock() < 0.6 && cardKey !== 'done' && cardKey !== 'round') countdown();
    else if (cardKey === 'round' && client.clock() < 0) cardKey = '';
    if (dead && cp && !cp.alive) {
      const by = dead.by && dead.by !== cp ? `被 ${esc(dead.by.name || '電腦')} 擊毀` : '被擊毀了';
      const rest = m.mode === 'tdm' ? `${Math.max(1, Math.ceil(MODES.tdm.respawn - (now() - dead.at)))} 秒後重生` : '等待這回合結束';
      const key = by + rest;
      if (cardKey !== key && cardKey !== 'round') { ctx.showCard(`<h2>${by}</h2><p class="count">${rest}</p>`, ''); cardKey = key; }
    }
  }

  function menu() {
    if (stage !== 'game') return;
    const open = $('netMenu').hidden;
    $('netMenu').hidden = !open;
    $('nmEnd').hidden = !amHost();
    $('nmLeave').textContent = hosting ? '關閉房間' : '離開房間';
    if (open) $('nmResume').focus();
  }

  $('mpNameForm').addEventListener('submit', nameOk);
  $('mpJoinForm').addEventListener('submit', join);
  $('mpCode').addEventListener('input', () => { const v = $('mpCode').value.toUpperCase().replace(/[^0-9A-Z]/g, ''); if (v !== $('mpCode').value) $('mpCode').value = v; });
  $('mpCreate').addEventListener('click', () => { audio.unlock(); audio.play('click'); create(); });
  $('mpRename').addEventListener('click', () => { audio.play('click'); $('mpNameForm').hidden = false; $('mpPick').hidden = true; $('mpNameInput').focus(); });
  $('nmResume').addEventListener('click', () => { audio.play('click'); $('netMenu').hidden = true; });
  $('nmEnd').addEventListener('click', () => { audio.play('click'); $('netMenu').hidden = true; if (client) client.act({ type: 'end' }); });
  $('nmLeave').addEventListener('click', () => { audio.play('back'); quit(); });
  $('nrBack').addEventListener('click', () => { audio.play('click'); if (client && client.room && client.room.phase === 'lobby') toLobby(); });
  $('nrLeave').addEventListener('click', () => { audio.play('back'); quit(); });
  addEventListener('pagehide', () => {
    if (!client) return;
    if (hosting) return quit();
    clearTimeout(retryTimer);
    if (link) { client.leave(); const l = link; link = null; l.close(); }
    parked = true;
  });
  addEventListener('pageshow', (e) => { if (e.persisted && parked && client && !leaving) { parked = false; retry = 0; lost('parked'); } });

  return {
    open, frame, menu, quit,
    get active() { return !!client; },
    get world() { return client && client.world; },
    get zone() { const w = client && client.world, a = w && arena(w.level.id); return a ? a.zone : 0; },
    get number() { const w = client && client.world; return w ? 100 + ARENAS.findIndex((a) => a.id === w.level.id) : 100; },
    get client() { return client; },
    get stage() { return stage; },
  };
}
