'use strict';
// The LAN transport for Node: the same shape as the Android KingsroadLan plugin (see www/net.js), built on
// dgram (UDP broadcasts to find players) and net (TCP, one line of JSON per message). The tests give one to
// each copy (two copies on one machine), and the desktop app uses it through desktop/lan.js.
const dgram = require('dgram');
const net = require('net');
const os = require('os');

const MAX_LINE = 64 * 1024;

/** Every IPv4 address of this machine that isn't loopback, with its broadcast address. */
function localNets() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal) continue;
      const ip = a.address.split('.').map(Number), mask = (a.netmask || '255.255.255.0').split('.').map(Number);
      out.push({ addr: a.address, bcast: ip.map((x, i) => (x & mask[i]) | (~mask[i] & 255)).join('.') });
    }
  }
  return out;
}

/** Wraps a TCP socket as a conn: send(obj), close(), onMessage(f), onClose(f), addr. */
function wrapSocket(sock) {
  let buf = '', msg = null, closed = null, done = false;
  sock.setEncoding('utf8');
  sock.setNoDelay(true);
  sock.on('data', d => {
    buf += d;
    if (buf.length > MAX_LINE) { sock.destroy(); return; }
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let o = null;
      try { o = JSON.parse(line); } catch (e) { continue; }
      if (msg) msg(o);
    }
  });
  const end = () => { if (done) return; done = true; if (closed) closed(); };
  sock.on('close', end);
  sock.on('error', () => {});
  return {
    addr: (sock.remoteAddress || '').replace(/^::ffff:/, ''),
    send(o) { if (!done) sock.write(JSON.stringify(o) + '\n'); },
    close() { sock.end(); setTimeout(() => sock.destroy(), 200); },
    onMessage(f) { msg = f; },
    onClose(f) { closed = f; },
  };
}

/** A transport. opts.broadcastTo: extra broadcast addresses (the tests add 127.255.255.255). */
function makeNodeLan(opts = {}) {
  let udp = null, server = null, udpPort = 0, onPacket = null, onConn = null;
  const targets = () => {
    const t = new Set(['255.255.255.255', ...(opts.broadcastTo || [])]);
    for (const n of localNets()) t.add(n.bcast);
    return [...t];
  };
  return {
    start(port) {
      return new Promise((resolve, reject) => {
        udpPort = port;
        udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        udp.on('message', (b, rinfo) => {
          if (b.length > 4096 || !onPacket) return;
          let o = null;
          try { o = JSON.parse(b.toString('utf8')); } catch (e) { return; }
          onPacket(o, rinfo.address);
        });
        udp.once('error', reject);
        udp.bind(port, () => { udp.setBroadcast(true); udp.removeListener('error', reject); udp.on('error', () => {}); resolve({ addrs: localNets().map(n => n.addr) }); });
      });
    },
    stop() {
      if (udp) { try { udp.close(); } catch (e) { /* closed */ } udp = null; }
      this.unlisten();
    },
    onPacket(f) { onPacket = f; },
    onConn(f) { onConn = f; },
    broadcast(o) {
      if (!udp) return;
      const b = Buffer.from(JSON.stringify(o));
      for (const t of targets()) udp.send(b, udpPort, t, () => {});
    },
    listen(port) {
      const tryPort = p => new Promise((resolve, reject) => {
        const s = net.createServer(sock => { if (onConn) onConn(wrapSocket(sock)); else sock.destroy(); });
        s.once('error', e => (p < port + 9 ? resolve(tryPort(p + 1)) : reject(e)));
        s.listen(p, '0.0.0.0', () => { server = s; resolve(p); });
      });
      this.unlisten();
      return tryPort(port);
    },
    unlisten() { if (server) { try { server.close(); } catch (e) { /* closed */ } server = null; } },
    connect(addr, port) {
      return new Promise((resolve, reject) => {
        const sock = net.connect({ host: addr, port, timeout: 5000 });
        sock.once('connect', () => { sock.setTimeout(0); resolve(wrapSocket(sock)); });
        sock.once('timeout', () => { sock.destroy(); reject(new Error('timeout')); });
        sock.once('error', reject);
      });
    },
  };
}

module.exports = { makeNodeLan, localNets };
