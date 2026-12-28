import { Server } from './server.js';

let server = null;
const now = () => performance.now() / 1000;

onmessage = (e) => {
  const m = e.data;
  if (m.k === 'init') {
    server = new Server({ code: m.code, net: m.net, kind: m.kind, now, send: (to, msg, fast) => postMessage({ k: 'out', to, msg, fast }) });
    setInterval(() => server.tick(), 1000 / 60);
    return;
  }
  if (!server) return;
  if (m.k === 'open') server.connect(m.cid, m.every === undefined ? {} : { every: m.every });
  else if (m.k === 'msg') server.receive(m.cid, m.msg);
  else if (m.k === 'close') server.disconnect(m.cid);
  else if (m.k === 'shutdown') { server.broadcast({ t: 'bye', why: 'closed' }); server.tick = () => {}; }
};
