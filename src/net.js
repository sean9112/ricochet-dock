import { makeCode } from './room.js';

export const TRANSPORTS = {
  host: { ready: true, open: hostRoom, join: joinRoom },
  cloud: { ready: false },
};

const PREFIX = 'ricochet-dock-v1-';
const ICE = [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
];
const peerOpt = () => ({ debug: 0, config: { iceServers: ICE } });

function sender(conn, onText) {
  let ch = null;
  try {
    ch = conn.peerConnection.createDataChannel('fast', { negotiated: true, id: 7, ordered: false, maxRetransmits: 0 });
    ch.onmessage = (e) => onText(e.data);
  } catch { ch = null; }
  return (text, fast) => {
    if (fast && ch && ch.readyState === 'open') { try { ch.send(text); return; } catch {} }
    try { conn.send(text); } catch {}
  };
}

const parse = (text) => { try { return JSON.parse(text); } catch { return null; } };

function openPeer(id) {
  if (typeof Peer === 'undefined') return Promise.reject({ type: 'network' });
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, peerOpt()) : new Peer(peerOpt());
    const fail = (err) => { clearTimeout(timer); peer.off('error', fail); peer.destroy(); reject(err); };
    const timer = setTimeout(() => fail({ type: 'timeout' }), 12000);
    peer.once('open', () => { clearTimeout(timer); peer.off('error', fail); resolve(peer); });
    peer.once('error', fail);
  });
}

async function hostRoom(onLocal, opt = {}) {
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
      links.set(cid, { conn, send: sender(conn, onText) });
      worker.postMessage({ k: 'open', cid });
    });
    conn.on('data', onText);
    const gone = () => { if (!links.has(cid)) return; links.delete(cid); worker.postMessage({ k: 'close', cid }); };
    conn.on('close', gone);
    conn.on('error', gone);
  });
  let again = 0, tries = 0;
  const relink = () => {
    clearTimeout(again);
    if (closed || peer.destroyed || !peer.disconnected) return;
    try { peer.reconnect(); } catch {}
    again = setTimeout(relink, Math.min(4000, 1000 * 2 ** tries++));
  };
  peer.on('disconnected', relink);
  peer.on('error', () => { if (!closed && peer.disconnected) { clearTimeout(again); again = setTimeout(relink, 1000); } });
  peer.on('open', () => { clearTimeout(again); tries = 0; });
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
  const peer = await openPeer();
  return new Promise((resolve, reject) => {
    const conn = peer.connect(PREFIX + code, { reliable: true, serialization: 'raw' });
    let open = false, done = false;
    const finish = (why) => { if (done) return; done = true; peer.destroy(); if (open) onClose(why); else reject({ type: why }); };
    const timer = setTimeout(() => finish('timeout'), 12000);
    peer.on('error', (err) => { if (!open) finish(err.type === 'peer-unavailable' ? 'notfound' : err.type || 'network'); });
    const onText = (text) => { const msg = parse(text); if (msg) onMessage(msg); };
    conn.on('open', () => {
      open = true;
      clearTimeout(timer);
      const send = sender(conn, onText);
      resolve({
        send: (msg, fast) => send(JSON.stringify(msg), fast),
        close() { done = true; try { conn.close(); } catch {} peer.destroy(); },
      });
    });
    conn.on('data', onText);
    conn.on('close', () => finish('closed'));
    conn.on('error', () => finish('closed'));
  });
}
