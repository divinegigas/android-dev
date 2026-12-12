'use strict';
// LAN play for the desktop app: wraps desktop/lan-node.js (UDP broadcasts + TCP) in the same shape as the
// Android KingsroadLan plugin, so www/net.js uses it exactly like the phone does (capacitorLan()).
//   start({ port }) -> Promise<{ addrs }>, stop(), broadcast({ data }), listen({ port }) -> Promise<{ port }>,
//   unlisten(), connect({ addr, port }) -> Promise<{ id }>, send({ id, data }), close({ id }),
//   addListener(event, fn) for 'packet' { data, addr }, 'conn' { id, addr }, 'message' { id, data }, 'closed' { id }.
// Messages cross as JSON strings, like the phone plugin. preload.js hands this to the page through Electron's
// contextBridge (only plain data and functions cross it).
const { makeNodeLan } = require('./lan-node');

function makeLanPlugin(opts = {}) {
  const tr = makeNodeLan(opts), conns = new Map(), on = { packet: [], conn: [], message: [], closed: [] };
  let next = 1;
  const emit = (ev, data) => { for (const f of on[ev]) { try { f(data); } catch (e) { /* the page's problem */ } } };
  const parse = s => { try { return JSON.parse(String(s)); } catch (e) { return null; } };
  const keep = (conn, addr) => {
    const id = next++;
    conns.set(id, conn);
    conn.onMessage(o => emit('message', { id, data: JSON.stringify(o) }));
    conn.onClose(() => { conns.delete(id); emit('closed', { id }); });
    return id;
  };
  tr.onPacket((o, addr) => emit('packet', { data: JSON.stringify(o), addr }));
  tr.onConn(conn => { const id = keep(conn); emit('conn', { id, addr: conn.addr }); });
  return {
    start: ({ port } = {}) => tr.start(port | 0),
    stop: () => { for (const c of conns.values()) { try { c.close(); } catch (e) { /* gone */ } } conns.clear(); tr.stop(); return Promise.resolve(); },
    broadcast: ({ data } = {}) => { const o = parse(data); if (o) tr.broadcast(o); return Promise.resolve(); },
    listen: ({ port } = {}) => tr.listen(port | 0).then(p => ({ port: p })),
    unlisten: () => { tr.unlisten(); return Promise.resolve(); },
    connect: ({ addr, port } = {}) => tr.connect(String(addr), port | 0).then(conn => ({ id: keep(conn) })),
    send: ({ id, data } = {}) => { const c = conns.get(id), o = parse(data); if (c && o) c.send(o); return Promise.resolve(); },
    close: ({ id } = {}) => { const c = conns.get(id); if (c) c.close(); return Promise.resolve(); },
    addListener: (ev, fn) => { if (on[ev] && typeof fn === 'function') on[ev].push(fn); return Promise.resolve({ remove() {} }); },
  };
}

module.exports = { makeLanPlugin };
