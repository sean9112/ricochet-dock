import { makeCode } from './room.js';

export const TRANSPORTS = {
  host: { name: '房主當伺服器', ready: true, open: hostRoom, join: joinRoom },
  cloud: { name: '雲端伺服器', ready: false },
};

const PREFIX = 'ricochet-dock-v1-';
const ICE = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];
const peerOpt = () => ({ debug: 0, config: { iceServers: ICE } });

function fastChannel(conn, onText) {
  let ch = null;
  try {
    ch = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 7, ordered: false, maxRetransmits: 0 });
    ch.onmessage = (e) => onText(e.data);
  } catch { ch = null; }
  return (text) => {
    if (ch && ch.readyState === 'open') { try { ch.send(text); return; } catch {} }
    try { conn.send(text); } catch {}
  };
}

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

function openPeer(id) {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, peerOpt()) : new Peer(peerOpt());
    const fail = (err) => { peer.destroy(); reject(err); };
    const timer = setTimeout(() => fail({ type: 'timeout' }), 12000);
    peer.once('open', () => { clearTimeout(timer); peer.off('error', fail); resolve(peer); });
    peer.once('error', (err) => { clearTimeout(timer); fail(err); });
  });
}

async function hostRoom(onLocal, opt = {}) {
  if (typeof Peer === 'undefined') throw { type: 'network' };
  let peer = null, code = '';
  for (let i = 0; i < 6 && !peer; i++) {
    code = makeCode();
    try { peer = await openPeer(PREFIX + code); } catch (err) { if (err.type !== 'unavailable-id') throw err; }
  }
  if (!peer) throw { type: 'unavailable-id' };
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const links = new Map();
  let n = 0, closed = false;
  worker.postMessage({ k: 'init', code, net: 'host', kind: opt.kind });
  worker.onmessage = (e) => {
    const { to, msg, fast } = e.data;
    let text = null;
    for (const cid of to) {
      if (cid === 'L') { onLocal(msg); continue; }
      const L = links.get(cid);
      if (!L) continue;
      L.send(text || (text = JSON.stringify(msg)), fast);
      if (msg.t === 'bye') setTimeout(() => L.conn.close(), 300);
    }
  };
  peer.on('connection', (conn) => {
    const cid = 'c' + ++n;
    const onText = (text) => { const msg = parse(text); if (msg) worker.postMessage({ k: 'msg', cid, msg }); };
    conn.on('open', () => {
      const fastSend = fastChannel(conn, onText);
      links.set(cid, { conn, send: (text, fast) => (fast ? fastSend(text) : conn.send(text)) });
      worker.postMessage({ k: 'open', cid });
    });
    conn.on('data', onText);
    const gone = () => { if (!links.has(cid)) return; links.delete(cid); worker.postMessage({ k: 'close', cid }); };
    conn.on('close', gone);
    conn.on('error', gone);
  });
  let again = 0;
  const relink = () => {
    clearTimeout(again);
    if (closed || peer.destroyed || !peer.disconnected) return;
    try { peer.reconnect(); } catch {}
    again = setTimeout(relink, 4000);
  };
  peer.on('disconnected', relink);
  peer.on('error', () => { if (!closed && peer.disconnected) { clearTimeout(again); again = setTimeout(relink, 2000); } });
  peer.on('open', () => clearTimeout(again));
  worker.postMessage({ k: 'open', cid: 'L', every: 0 });
  return {
    code,
    send: (msg) => worker.postMessage({ k: 'msg', cid: 'L', msg }),
    close() {
      if (closed) return;
      closed = true;
      worker.postMessage({ k: 'shutdown' });
      setTimeout(() => {
        for (const L of links.values()) { try { L.conn.close(); } catch {} }
        worker.terminate();
        peer.destroy();
      }, 400);
    },
  };
}

async function joinRoom(code, { onMessage, onClose }) {
  if (typeof Peer === 'undefined') throw { type: 'network' };
  const peer = await openPeer();
  return new Promise((resolve, reject) => {
    const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' });
    let open = false, done = false, fastSend = null;
    const finish = (why) => { if (done) return; done = true; peer.destroy(); if (open) onClose(why); else reject({ type: why }); };
    const timer = setTimeout(() => finish('timeout'), 12000);
    peer.on('error', (err) => { if (!open) finish(err.type === 'peer-unavailable' ? 'notfound' : err.type || 'network'); });
    const onText = (text) => { const msg = parse(text); if (msg) onMessage(msg); };
    conn.on('open', () => {
      open = true;
      clearTimeout(timer);
      fastSend = fastChannel(conn, onText);
      resolve({
        send: (msg, fast) => { const text = JSON.stringify(msg); if (fast) fastSend(text); else { try { conn.send(text); } catch {} } },
        close() { done = true; try { conn.close(); } catch {} peer.destroy(); },
      });
    });
    conn.on('data', onText);
    conn.on('close', () => finish('closed'));
    conn.on('error', () => finish('closed'));
  });
}
