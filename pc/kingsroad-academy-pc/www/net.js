'use strict';
// Kingsroad Academy: LAN play. Two copies of the game on the same wifi (a phone's hotspot counts) find each
// other and play a game, move by move. No internet and no server: one player hosts, the other joins.
//
// How they talk:
//  - Finding each other: every copy that has the multiplayer menu open says "here I am" once a second as a
//    UDP broadcast on port 47820 ({ t: 'here', id, nick, host }). Everything sent over UDP is a broadcast, so two
//    copies on one computer both hear it; a message meant for one player carries its id in `to`.
//  - Playing: the host listens on TCP port 47821 (or the next free one up to 47830); the guest connects, says
//    hello, and the host answers with the game and who plays which side. Lines of JSON, one message per line.
//    After each move a player sends the whole list of moves; the other applies the ones it hasn't got.
//  - Friends: everyone you've played is kept by their lasting player id (made once, on this phone) and the
//    nickname they last used, never by address (home addresses change). Friends who are on the same wifi
//    show up with an INVITE button.
//
// The sockets live outside the page: on Android in the KingsroadLan plugin (android/.../KingsroadLanPlugin.java),
// on a computer (and in the tests) in a `window.kingsroadLan` object with the same shape (tools/test/lan-node.js).
// The web version has neither, so LAN play says it needs the app.
//
// A transport has: start(udpPort) → Promise<{ addrs: [ip] }>, stop(), onPacket(f(obj, addr)), onConn(f(conn)),
// broadcast(obj), listen(tcpPort) → Promise<port> (tries the next ports when busy), unlisten(),
// connect(addr, port) → Promise<conn>. A conn has send(obj), close(), onMessage(f(obj)), onClose(f()), addr.

const LAN = {
  UDP: 47820, TCP: 47821, V: 1,
  BEACON_MS: 1000, ONLINE_MS: 6000, PING_MS: 2000, LOST_MS: 10000, JOIN_MS: 6000,
  tr: null, up: false, starting: null, addrs: [], error: null, timer: 0,
  peers: {},      // id -> { id, nick, addr, host: { vid, port } | null, seen }
  hosting: null,  // { vid, side, port }
  link: null,     // the open game: { conn, peer: { id, nick }, host, hostSide, vid, heard, sent, me: asked again?, them, gone }
  joining: null,  // { addr, port, t }
  invites: [],    // { from, nick, vid, addr, port, t }
  // hooks, set by art-lan.js: start({ vid, me, opp, host }), moves(list), again(), bye(why), invite(inv),
  // declined(nick), joinFailed(why)
  on: {},
};
const LAN_GAMES = ['chess', 'shogi', 'tafl', 'brandubh', 'glinski'];

/** The socket layer for this build, or null (the web version). */
function lanTransport() {
  if (typeof window === 'undefined') return null;
  if (window.kingsroadLan) return window.kingsroadLan;
  // the PC desktop app: desktop/lan.js, handed over by preload.js in the same shape as the Android plugin
  if (window.KingsroadLanDesktop) return capacitorLan(window.KingsroadLanDesktop);
  const C = window.Capacitor;
  if (C && C.isPluginAvailable && C.isPluginAvailable('KingsroadLan') && C.Plugins && C.Plugins.KingsroadLan) return capacitorLan(C.Plugins.KingsroadLan);
  return null;
}
/** The Android plugin, wrapped into the transport shape (it sends strings; this side parses them). */
function capacitorLan(P) {
  const conns = {}, h = { packet: null, conn: null };
  const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
  const wrap = (id, addr) => {
    const c = { addr, msg: null, closed: null,
      send: o => { P.send({ id, data: JSON.stringify(o) }).catch(() => {}); },
      close: () => { P.close({ id }).catch(() => {}); },
      onMessage(f) { c.msg = f; }, onClose(f) { c.closed = f; } };
    conns[id] = c; return c;
  };
  P.addListener('packet', e => { const o = parse(e.data); if (o && h.packet) h.packet(o, e.addr); });
  P.addListener('conn', e => { const c = wrap(e.id, e.addr); if (h.conn) h.conn(c); });
  P.addListener('message', e => { const c = conns[e.id], o = parse(e.data); if (c && o && c.msg) c.msg(o); });
  P.addListener('closed', e => { const c = conns[e.id]; delete conns[e.id]; if (c && c.closed) c.closed(); });
  return {
    start: port => P.start({ port }),
    stop: () => P.stop(),
    onPacket(f) { h.packet = f; }, onConn(f) { h.conn = f; },
    broadcast: o => { P.broadcast({ data: JSON.stringify(o) }).catch(() => {}); },
    listen: port => P.listen({ port }).then(r => r.port),
    unlisten: () => P.unlisten().catch(() => {}),
    connect: (addr, port) => P.connect({ addr, port }).then(r => wrap(r.id, addr)),
  };
}

// ------------------------------------------------------------------ who I am
/** This copy's lasting player id: made once, kept in the save. */
function lanId() {
  if (!/^[0-9a-f]{16}$/.test(SAVE.netId || '')) {
    let s = '';
    const R = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(8)) : null;
    for (let i = 0; i < 8; i++) s += ((R ? R[i] : Math.floor(Math.random() * 256)) + 256).toString(16).slice(1);
    SAVE.netId = s; saveNow();
  }
  return SAVE.netId;
}
/** A nickname as shown: letters, numbers, spaces and . _ - only, at most 12. */
function lanCleanNick(s) {
  return String(s == null ? '' : s).replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 12);
}
const lanNick = () => lanCleanNick(SAVE.netNick);
const lanCleanId = s => (typeof s === 'string' && /^[0-9a-f]{16}$/.test(s) ? s : null);
const lanCleanPort = p => (Number.isInteger(p) && p >= 1024 && p <= 65535 ? p : null);

// ------------------------------------------------------------------ friends
/** Everyone you've played, newest first: { id, nick, last }. */
function lanFriends() { return (Array.isArray(SAVE.friends) ? SAVE.friends : []).filter(f => f && lanCleanId(f.id)); }
function lanAddFriend(id, nick) {
  if (!lanCleanId(id) || id === lanId()) return;
  const list = lanFriends().filter(f => f.id !== id);
  list.unshift({ id, nick: lanCleanNick(nick) || 'PLAYER', last: Date.now() });
  SAVE.friends = list.slice(0, 30); saveNow();
}
function lanForget(id) { SAVE.friends = lanFriends().filter(f => f.id !== id); saveNow(); }
/** A player seen on this wifi in the last few seconds, or null. */
function lanOnline(id) { const p = LAN.peers[id]; return p && Date.now() - p.seen < LAN.ONLINE_MS ? p : null; }
/** Players on this wifi right now (not me), hosts first. */
function lanNearby() {
  const now = Date.now();
  return Object.values(LAN.peers).filter(p => now - p.seen < LAN.ONLINE_MS).sort((a, b) => (b.host ? 1 : 0) - (a.host ? 1 : 0) || a.nick.localeCompare(b.nick));
}

// ------------------------------------------------------------------ switching on and off
/** Opens the sockets and starts saying "here I am". Resolves true when it works. */
function lanStart() {
  if (LAN.up) return Promise.resolve(true);
  if (LAN.starting) return LAN.starting;
  LAN.tr = LAN.tr || lanTransport();
  if (!LAN.tr) { LAN.error = 'web'; return Promise.resolve(false); }
  LAN.error = null;
  LAN.tr.onPacket(lanPacket);
  LAN.tr.onConn(lanIncoming);
  LAN.starting = Promise.resolve().then(() => LAN.tr.start(LAN.UDP)).then(r => {
    LAN.addrs = (r && Array.isArray(r.addrs) ? r.addrs : []).filter(a => typeof a === 'string');
    LAN.up = true; LAN.starting = null;
    lanBeacon();
    LAN.timer = setInterval(lanTick, 500);
    return true;
  }, e => { LAN.error = 'start'; LAN.starting = null; return false; });
  return LAN.starting;
}
/** Closes everything (leaving the multiplayer menu with no game on). */
function lanStop() {
  lanLeave();
  if (LAN.timer) clearInterval(LAN.timer);
  LAN.timer = 0;
  if (LAN.up && LAN.tr) { try { LAN.tr.stop(); } catch (e) { /* already closed */ } }
  LAN.up = false; LAN.peers = {}; LAN.invites = [];
}
function lanBeacon() {
  if (!LAN.up) return;
  const h = LAN.hosting && !LAN.link ? { vid: LAN.hosting.vid, port: LAN.hosting.port } : null;
  LAN.tr.broadcast({ t: 'here', v: LAN.V, id: lanId(), nick: lanNick(), host: h });
  LAN.lastBeacon = Date.now();
}
function lanTick() {
  const now = Date.now();
  if (now - (LAN.lastBeacon || 0) >= LAN.BEACON_MS - 50) lanBeacon();
  LAN.invites = LAN.invites.filter(i => now - i.t < 30000 && lanOnline(i.from));
  const k = LAN.link;
  if (k && !k.gone) {
    if (now - k.sent >= LAN.PING_MS) lanSend({ t: 'ping' });
    if (now - k.heard > LAN.LOST_MS) lanLinkGone('lost');
  }
  if (LAN.joining && now - LAN.joining.t > LAN.JOIN_MS) { const j = LAN.joining; LAN.joining = null; if (j.conn) j.conn.close(); if (LAN.on.joinFailed) LAN.on.joinFailed('timeout'); }
}

// ------------------------------------------------------------------ the broadcast messages
function lanPacket(o, addr) {
  if (!o || typeof o !== 'object' || o.v !== LAN.V) return;
  const me = lanId();
  if (o.t === 'here') {
    const id = lanCleanId(o.id);
    if (!id || id === me) return;
    let host = null;
    if (o.host && LAN_GAMES.includes(o.host.vid) && lanCleanPort(o.host.port)) host = { vid: o.host.vid, port: o.host.port };
    const nick = lanCleanNick(o.nick) || 'PLAYER';
    LAN.peers[id] = { id, nick, addr: String(addr || ''), host, seen: Date.now() };
    // a friend who changed their name: keep the new one
    const f = lanFriends().find(x => x.id === id);
    if (f && f.nick !== nick) { f.nick = nick; saveNow(); }
    return;
  }
  if (o.to !== me) return;
  const from = lanCleanId(o.from);
  if (!from) return;
  if (o.t === 'invite' && LAN_GAMES.includes(o.vid) && lanCleanPort(o.port)) {
    if (LAN.link) { LAN.tr.broadcast({ t: 'decline', v: LAN.V, to: from, from: me, nick: lanNick(), busy: true }); return; }
    const inv = { from, nick: lanCleanNick(o.nick) || 'PLAYER', vid: o.vid, addr: String(addr || ''), port: o.port, t: Date.now() };
    LAN.invites = LAN.invites.filter(i => i.from !== from).concat(inv);
    if (LAN.on.invite) LAN.on.invite(inv);
  } else if (o.t === 'decline') {
    if (LAN.on.declined) LAN.on.declined(lanCleanNick(o.nick) || 'PLAYER', !!o.busy);
  }
}

// ------------------------------------------------------------------ hosting and joining
/** Opens a game for someone to join. side: 0, 1 or 2 (random, picked when they join). */
function lanHost(vid, side) {
  if (!LAN.up || !LAN_GAMES.includes(vid)) return Promise.resolve(false);
  if (LAN.hosting) { LAN.hosting.vid = vid; LAN.hosting.side = side; lanBeacon(); return Promise.resolve(true); }
  return LAN.tr.listen(LAN.TCP).then(port => {
    LAN.hosting = { vid, side, port };
    lanBeacon();
    return true;
  }, () => false);
}
function lanUnhost() {
  if (!LAN.hosting) return;
  LAN.hosting = null;
  try { LAN.tr.unlisten(); } catch (e) { /* already closed */ }
  lanBeacon();
}
/** Asks a friend on this wifi to come and play (you must be hosting). */
function lanInvite(id) {
  if (!LAN.up || !LAN.hosting) return false;
  LAN.tr.broadcast({ t: 'invite', v: LAN.V, to: id, from: lanId(), nick: lanNick(), vid: LAN.hosting.vid, port: LAN.hosting.port });
  return true;
}
function lanDecline(inv) {
  LAN.invites = LAN.invites.filter(i => i !== inv);
  if (LAN.up) LAN.tr.broadcast({ t: 'decline', v: LAN.V, to: inv.from, from: lanId(), nick: lanNick() });
}
/** "192.168.1.20" or "192.168.1.20:47822" → { addr, port }, or null. */
function lanParseAddr(s) {
  const m = String(s || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{2,5}))?$/);
  if (!m || m.slice(1, 5).some(x => +x > 255)) return null;
  const port = m[5] ? lanCleanPort(+m[5]) : LAN.TCP;
  return port ? { addr: m.slice(1, 5).join('.'), port } : null;
}
/** Joins the game hosted at addr:port. */
function lanJoin(addr, port) {
  if (!LAN.up || LAN.link || LAN.joining) return false;
  lanUnhost();
  const j = LAN.joining = { addr, port, t: Date.now(), conn: null };
  LAN.tr.connect(addr, port).then(conn => {
    if (LAN.joining !== j) { conn.close(); return; }
    j.conn = conn;
    conn.onClose(() => { if (LAN.joining === j) { LAN.joining = null; if (LAN.on.joinFailed) LAN.on.joinFailed('closed'); } else if (LAN.link && LAN.link.conn === conn) lanLinkGone('lost'); });
    conn.onMessage(m => {
      if (LAN.joining === j) {
        if (m && m.t === 'start') {
          const id = lanCleanId(m.id), side = m.hostSide;
          if (!id || !LAN_GAMES.includes(m.vid) || (side !== 0 && side !== 1)) { LAN.joining = null; conn.close(); if (LAN.on.joinFailed) LAN.on.joinFailed('bad'); return; }
          LAN.joining = null;
          lanOpenLink(conn, { id, nick: lanCleanNick(m.nick) || 'PLAYER' }, false, m.vid, side);
        } else if (m && m.t === 'busy') { LAN.joining = null; conn.close(); if (LAN.on.joinFailed) LAN.on.joinFailed('busy'); }
        return;
      }
      lanMessage(conn, m);
    });
    conn.send({ t: 'hello', v: LAN.V, id: lanId(), nick: lanNick() });
  }, () => { if (LAN.joining === j) { LAN.joining = null; if (LAN.on.joinFailed) LAN.on.joinFailed('refused'); } });
  return true;
}
/** Host: someone connected. They say hello; the host answers with the game. */
function lanIncoming(conn) {
  let said = false;
  const busy = () => { conn.send({ t: 'busy', v: LAN.V }); conn.close(); };
  if (LAN.link || !LAN.hosting) { busy(); return; }
  conn.onClose(() => { if (LAN.link && LAN.link.conn === conn) lanLinkGone('lost'); });
  conn.onMessage(m => {
    if (!said) {
      if (!m || m.t !== 'hello' || m.v !== LAN.V) { conn.close(); return; }
      said = true;
      const id = lanCleanId(m.id);
      if (!id || id === lanId() || LAN.link || !LAN.hosting) { busy(); return; }
      const h = LAN.hosting, side = h.side === 2 ? (Math.random() < 0.5 ? 0 : 1) : h.side;
      const peer = { id, nick: lanCleanNick(m.nick) || 'PLAYER' };
      conn.send({ t: 'start', v: LAN.V, id: lanId(), nick: lanNick(), vid: h.vid, hostSide: side });
      lanOpenLink(conn, peer, true, h.vid, side);
      return;
    }
    lanMessage(conn, m);
  });
  setTimeout(() => { if (!said) conn.close(); }, LAN.JOIN_MS);
}
function lanOpenLink(conn, peer, host, vid, hostSide) {
  const now = Date.now();
  LAN.link = { conn, peer, host, vid, hostSide, heard: now, sent: now, me: false, them: false, gone: null };
  LAN.invites = LAN.invites.filter(i => i.from !== peer.id);
  lanAddFriend(peer.id, peer.nick);
  lanBeacon();
  if (LAN.on.start) LAN.on.start({ vid, me: host ? hostSide : 1 - hostSide, opp: peer, host });
}

// ------------------------------------------------------------------ the game link
function lanSend(o) {
  const k = LAN.link;
  if (!k || k.gone) return;
  k.sent = Date.now();
  k.conn.send(Object.assign({ v: LAN.V }, o));
}
function lanMessage(conn, m) {
  const k = LAN.link;
  if (!k || k.conn !== conn || !m || typeof m !== 'object') return;
  k.heard = Date.now();
  if (m.t === 'moves' && Array.isArray(m.moves) && m.moves.length <= 2000 && m.moves.every(x => typeof x === 'string' && x.length <= 12)) {
    if (LAN.on.moves) LAN.on.moves(m.moves);
  } else if (m.t === 'again') {
    k.them = true;
    if (k.host && k.me) lanRematch();
    else if (LAN.on.again) LAN.on.again();
  } else if (m.t === 'start' && !k.host && (m.hostSide === 0 || m.hostSide === 1) && LAN_GAMES.includes(m.vid)) {
    // the host started the rematch
    k.hostSide = m.hostSide; k.vid = m.vid; k.me = k.them = false;
    if (LAN.on.start) LAN.on.start({ vid: m.vid, me: 1 - m.hostSide, opp: k.peer, host: false, again: true });
  } else if (m.t === 'bye') lanLinkGone('left');
}
/** Sends my list of moves (after I move). */
function lanSendMoves(list) { lanSend({ t: 'moves', moves: list.slice() }); }
/** Asks for another game. When both have asked, the host starts it with the sides swapped. */
function lanAskAgain() {
  const k = LAN.link;
  if (!k || k.gone || k.me) return;
  k.me = true;
  lanSend({ t: 'again' });
  if (k.host && k.them) lanRematch();
}
function lanRematch() {
  const k = LAN.link;
  k.hostSide = 1 - k.hostSide; k.me = k.them = false;
  lanSend({ t: 'start', id: lanId(), nick: lanNick(), vid: k.vid, hostSide: k.hostSide });
  if (LAN.on.start) LAN.on.start({ vid: k.vid, me: k.hostSide, opp: k.peer, host: true, again: true });
}
function lanLinkGone(why) {
  const k = LAN.link;
  if (!k || k.gone) return;
  k.gone = why;
  try { k.conn.close(); } catch (e) { /* already closed */ }
  if (LAN.on.bye) LAN.on.bye(why, k.peer);
}
/** Leaves the game (and stops hosting). */
function lanLeave() {
  const k = LAN.link;
  if (k) {
    if (!k.gone) { lanSend({ t: 'bye' }); k.gone = 'me'; setTimeout(() => { try { k.conn.close(); } catch (e) { /* closed */ } }, 300); }
    LAN.link = null;
  }
  if (LAN.joining) { const j = LAN.joining; LAN.joining = null; if (j.conn) j.conn.close(); }
  lanUnhost();
}

if (typeof module !== 'undefined' && module.exports) module.exports = { LAN, lanCleanNick, lanParseAddr };
