'use strict';
// Kingsroad Academy: the LAN PLAY screens (nickname, lobby, invites) and the glue between net.js and a game.
// Loaded after art.js; it uses art.js's screen state (S, L) and drawing helpers, and art.js calls back into it
// only for games whose session mode is 'lan'.

const LANG = { applying: false };
const LAN_FAM = { chess: 'chess', shogi: 'shogi', tafl: 'tafl', brandubh: 'tafl', glinski: 'hex' };
const lanGameName = vid => (vid === 'brandubh' ? 'BRANDUBH' : THEMES[LAN_FAM[vid] || 'chess'].name);
const lanHostVid = (fam, board) => ({ chess: 'chess', shogi: 'shogi', hex: 'glinski' }[fam] || (board === 'brandubh' ? 'brandubh' : 'tafl'));
const lanSideNames = fam => (fam === 'tafl' ? ['ATTACK', 'DEFEND', 'RANDOM'] : fam === 'shogi' ? ['SENTE', 'GOTE', 'RANDOM'] : ['WHITE', 'BLACK', 'RANDOM']);
const lanPop = (text, good) => { if (S.lan) S.lan.pop = { text, t0: S.now, good }; };
const lanOpp = () => (S.session && S.session.meta && S.session.meta.opp ? (S.session.meta.opp.nick || 'PLAYER').toUpperCase() : 'PLAYER');

/** Opens LAN PLAY for a game family ('chess', 'shogi', 'tafl', 'hex'). Asks for a nickname the first time. */
function openLan(fam = 'chess') {
  if (isTafl()) useVariant('chess');
  S.screen = 'lan'; S.over = null; S.promo = null; S.ai = null; S.lesson = null; S.session = null; S.lanGone = null;
  if (THEME_ORDER.includes(fam)) S.car.i = THEME_ORDER.indexOf(fam);
  S.lan = { fam, view: lanNick() ? 'lobby' : 'nick', t0: S.now, pop: null, invite: null, wait: null, field: null,
    side: SAVE.lanSide === undefined ? 2 : SAVE.lanSide, board: SAVE.lanBoard || 'brandubh' };
  if (S.lan.view === 'nick') lanAsk('nick');
  sfx('click');
  lanStart().then(() => { /* the lobby draws whatever came of it */ });
}
/** Back to the title screen: closes the sockets. */
function lanExit() {
  lanAskClose(); lanStop();
  S.lan = null;
  toTitle();
}
/** From a LAN game back to the lobby (leaves the game). */
function lanToLobby() {
  const fam = S.session ? LAN_FAM[S.session.variant] : 'chess';
  lanLeave();
  S.session = null; S.lanGone = null;
  if (isTafl()) useVariant('chess');
  const keep = S.lan;
  openLan(fam);
  if (keep) S.lan.side = keep.side, S.lan.board = keep.board;
}

// ------------------------------------------------------------------ typing (a real text box over the canvas)
/** kind: 'nick' or 'addr'. The box sits over a card the screen draws (S.lan.fieldRect). */
function lanAsk(kind) {
  lanAskClose();
  const el = document.createElement('input');
  el.type = 'text'; el.value = kind === 'nick' ? lanNick() : ''; el.maxLength = kind === 'nick' ? 12 : 21;
  if (el.setAttribute) {
    el.setAttribute('autocomplete', 'off'); el.setAttribute('spellcheck', 'false');
    el.setAttribute('autocapitalize', kind === 'nick' ? 'characters' : 'off');
    el.setAttribute('inputmode', kind === 'nick' ? 'text' : 'decimal');
    el.setAttribute('placeholder', kind === 'nick' ? 'NICKNAME' : '192.168.1.20');
  }
  Object.assign(el.style, { position: 'fixed', left: '-999px', top: '0px', border: '0', outline: 'none', background: 'transparent', color: UI_INK, padding: '0 14px', margin: '0', boxSizing: 'border-box', textTransform: kind === 'nick' ? 'uppercase' : 'none', zIndex: '5' });
  if (el.addEventListener) el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault && e.preventDefault(); lanAskDone(); } });
  document.body.appendChild(el);
  S.lan.field = { kind, el, placed: false };
}
function lanAskClose() {
  const f = S.lan && S.lan.field;
  if (!f) return;
  try { if (f.el.blur) f.el.blur(); if (f.el.remove) f.el.remove(); else if (f.el.parentNode) f.el.parentNode.removeChild(f.el); } catch (e) { /* gone */ }
  S.lan.field = null;
}
/** Puts the text box over its card (canvas pixels → CSS pixels). */
function lanPlaceField(r, size) {
  const f = S.lan.field;
  if (!f) return;
  const d = L.dpr || 1, st = f.el.style;
  st.left = (r[0] + (L.offX || 0)) / d + 'px'; st.top = r[1] / d + 'px'; st.width = r[2] / d + 'px'; st.height = r[3] / d + 'px';
  st.font = `700 ${size / d}px ${F_HEAD}`; st.letterSpacing = '1px';
  if (!f.placed) { f.placed = true; try { if (f.el.focus) f.el.focus(); } catch (e) { /* no focus here */ } }
}
function lanAskDone() {
  const f = S.lan && S.lan.field;
  if (!f) return;
  const v = String(f.el.value || '');
  if (f.kind === 'nick') {
    const nick = lanCleanNick(v).toUpperCase();
    if (!nick) { lanPop('TYPE A NAME FIRST'); sfx('nope'); return; }
    SAVE.netNick = nick; saveNow();
    lanAskClose(); S.lan.view = 'lobby'; S.lan.t0 = S.now;
    lanBeacon(); sfx('click');
    return;
  }
  const a = lanParseAddr(v);
  if (!a) { lanPop("THAT ISN'T AN ADDRESS LIKE 192.168.1.20"); sfx('nope'); return; }
  lanAskClose();
  lanJoinAt(a.addr, a.port, a.addr);
}
function lanJoinAt(addr, port, label) {
  if (!LAN.up) { lanPop('THE NETWORK ISN\'T ON'); sfx('nope'); return; }
  if (lanJoin(addr, port)) { S.lan.wait = { label, t0: S.now }; sfx('click'); }
}

// ------------------------------------------------------------------ net.js events
LAN.on.start = ({ vid, me, opp, host, again }) => {
  if (S.lan) { lanAskClose(); S.lan.wait = null; S.lan.invite = null; }
  S.lanGone = null;
  startGame(new Session(vid, null, 'lan', { me, opp: { id: opp.id, nick: opp.nick }, host }));
  sfx('castle', 0.8); buzz([20, 30, 20]);
  showToast(again ? 'NEW GAME · SIDES SWAPPED' : `VS ${lanOpp()}`, uiTheme().main);
};
LAN.on.moves = list => {
  const s = S.session;
  if (!s || s.mode !== 'lan' || S.screen !== 'game') return;
  const have = s.moves;
  if (list.length <= have.length || have.some((id, i) => list[i] !== id)) return; // nothing new (or not this game)
  for (const id of list.slice(have.length)) {
    const m = s.legal().find(x => s.pos.moveId(x) === id);
    if (!m) break;
    if (S.review) closeReview();
    LANG.applying = true;
    try { commitMove(m); } finally { LANG.applying = false; }
  }
};
LAN.on.again = () => { if (S.session && S.session.mode === 'lan') { showToast(`${lanOpp()} WANTS A REMATCH`, uiTheme().main); sfx('tick'); } };
LAN.on.bye = (why, peer) => {
  const s = S.session;
  if (!s || s.mode !== 'lan') return;
  S.lanGone = why;
  const nick = (peer.nick || 'PLAYER').toUpperCase();
  showToast(why === 'left' ? `${nick} LEFT THE GAME` : `LOST TOUCH WITH ${nick}`, '#ff8a6a');
  sfx('nope'); buzz(60);
};
LAN.on.invite = inv => { if (S.screen === 'lan' && S.lan && !S.lan.invite && !S.lan.wait) { S.lan.invite = inv; sfx('star2'); buzz([20, 40, 20]); } };
LAN.on.declined = (nick, busy) => { lanPop(busy ? `${nick.toUpperCase()} IS IN A GAME` : `${nick.toUpperCase()} SAID NO THANKS`); sfx('nope'); };
LAN.on.joinFailed = why => {
  if (!S.lan) return;
  S.lan.wait = null;
  lanPop(why === 'busy' ? 'THAT GAME HAS ALREADY STARTED' : "COULDN'T REACH THAT GAME");
  sfx('nope');
};

// ------------------------------------------------------------------ the game screen's LAN parts (called from art.js)
/** After a move of mine, send the list; a move that came from the other player isn't sent back. */
function lanMoved(s) { if (!LANG.applying) lanSendMoves(s.moves); }
/** The REMATCH button on the result screen. */
function lanRematchButton(c, r) {
  const k = LAN.link, gone = !k || k.gone;
  const label = gone ? 'GONE' : k.me ? 'ASKED…' : k.them ? 'REMATCH ✓' : 'REMATCH';
  button(c, 'rematch', r, label, 19 * L.u, { hot: true, disabled: gone || k.me }, () => { lanAskAgain(); sfx('click'); });
}

// ------------------------------------------------------------------ drawing
function drawLan(c) {
  const u = L.u, W = L.W, H = L.H, St = S.lan, T = uiTheme();
  const top = L.safeTop + Math.max(0, (H - L.safeTop - L.safeBottom - 740 * u) / 2);
  drawThemeBackground(c, T.id);
  uiHeader(c, 'LAN PLAY', `${T.name} · SAME NETWORK OR HOTSPOT`, top + 50 * u, (S.now - St.t0) / 0.3);
  const appear = i => ease((S.now - St.t0 - i * 0.05) / 0.28);
  if (St.view === 'nick') { drawLanNick(c, top, appear); uiPop(c, St.pop); return; }
  uiBack(c, 'lan_menu', 'MENU', 12 * u, top + 10 * u, () => { sfx('click'); lanExit(); });
  const x0 = 18 * u, fw = W - 36 * u;
  let y = top + 116 * u;
  // who you are
  uiTag(c, 'YOU', x0, y, 11 * u, { ang: -0.04, bg: T.main, color: T.on });
  headText(c, lanNick(), x0 + 46 * u, y + 1 * u, 22 * u, { ang: -0.03, color: UI_WHITE, spacing: 1 * u });
  uiChip(c, 'lan_nick', 'CHANGE', W - 100 * u, y - 15 * u, 82 * u, () => { St.view = 'nick'; St.t0 = S.now; lanAsk('nick'); sfx('click'); }, { dark: true });
  y += 30 * u;
  if (!LAN.up) {
    const msg = LAN.error === 'web' ? ['NEEDS THE APP', 'LAN play works in the Android app and the PC version. This web version can\'t open network connections.']
      : LAN.error ? ['NO NETWORK', 'Couldn\'t open the network. Check that the network (cable, wifi or hotspot) is on, then try again.'] : ['STARTING', 'Opening the network…'];
    uiCard(c, x0, y, fw, 120 * u, 'off', 8 * u);
    headText(c, msg[0], x0 + 18 * u, y + 26 * u, 22 * u, { color: UI_WHITE, spacing: 1 * u });
    wrapText(c, msg[1], x0 + 18 * u, y + 54 * u, fw - 36 * u, 16 * u, 12.5 * u, 'rgba(255,255,255,0.75)');
    if (LAN.error && LAN.error !== 'web') uiButton(c, 'lan_retry', [x0 + 20 * u, y + 140 * u, 180 * u, 48 * u], 'TRY AGAIN', 20 * u, { hot: true }, () => { LAN.error = null; lanStart(); sfx('click'); });
    uiPop(c, St.pop);
    return;
  }
  // hosting
  const sides = lanSideNames(St.fam), tf = St.fam === 'tafl';
  if (!LAN.hosting) {
    uiButton(c, 'lan_host', [x0, y, fw, 58 * u], 'HOST A GAME', 23 * u, { hot: true, sub: 'PLAYERS ON THIS NETWORK WILL SEE IT', enter: appear(0) }, () => {
      lanHost(lanHostVid(St.fam, St.board), St.side).then(ok => { if (!ok) { lanPop("COULDN'T OPEN A GAME HERE"); sfx('nope'); } });
      sfx('click');
    });
    y += 72 * u;
  } else {
    const hh = (tf ? 132 : 100) * u;
    uiCard(c, x0, y, fw, hh, 'on', 8 * u);
    headText(c, 'WAITING FOR A PLAYER' + '.'.repeat(1 + Math.floor(S.now * 2) % 3), x0 + 16 * u, y + 20 * u, 17 * u, { color: UI_INK, spacing: 1 * u });
    const ad = LAN.addrs[0], port = LAN.hosting.port;
    text(c, ad ? `THIS DEVICE: ${ad}${port !== LAN.TCP ? ':' + port : ''}` : 'NO ADDRESS: IS THE NETWORK ON?', x0 + 16 * u, y + 40 * u, 10 * u, { align: 'left', font: F_UI, weight: 700, color: T.deep, spacing: 1 * u });
    const pick = (id, label, on, x, yy, w, fn) => uiChip(c, id, label, x, yy, w, fn, { dark: !on, size: 12 * u });
    sides.forEach((nm, i) => pick('lan_side' + i, nm, St.side === i, x0 + 16 * u + i * 80 * u, y + 56 * u, 72 * u, () => {
      St.side = i; SAVE.lanSide = i; saveNow(); lanHost(lanHostVid(St.fam, St.board), i); sfx('tick');
    }));
    if (tf) [['tafl', '11 × 11'], ['brandubh', '7 × 7']].forEach(([b, label], i) => pick('lan_board_' + b, label, St.board === b, x0 + 16 * u + i * 80 * u, y + 92 * u, 72 * u, () => {
      St.board = b; SAVE.lanBoard = b; saveNow(); lanHost(lanHostVid(St.fam, b), St.side); sfx('tick');
    }));
    pick('lan_unhost', 'STOP', false, x0 + fw - 88 * u, y + (tf ? 92 : 56) * u, 70 * u, () => { lanUnhost(); sfx('tick'); });
    y += hh + 16 * u;
  }
  // games open on this network
  const row = (id, i, title, sub, subOn, btn, fn) => {
    const a = appear(i + 1);
    c.save(); c.globalAlpha = a; c.translate((1 - a) * 40 * u, 0);
    uiCard(c, x0, y, fw, 46 * u, 'off', 6 * u);
    headText(c, title, x0 + 16 * u, y + 17 * u, 16 * u, { color: UI_WHITE, spacing: 1 * u });
    text(c, sub, x0 + 16 * u, y + 34 * u, 9.5 * u, { align: 'left', font: F_UI, weight: 700, color: subOn ? T.main : 'rgba(255,255,255,0.5)', spacing: 1 * u });
    c.restore();
    if (btn) uiChip(c, id, btn, x0 + fw - 96 * u, y + 8 * u, 80 * u, fn, { h: 30 * u });
    y += 54 * u;
  };
  uiTag(c, 'GAMES ON THIS NETWORK', x0, y, 11 * u, { ang: -0.04, bg: UI_WHITE, color: UI_INK });
  y += 16 * u;
  const near = lanNearby(), hosts = near.filter(p => p.host).slice(0, 3);
  if (!hosts.length) {
    text(c, LAN.hosting ? 'Yours is open. Others on this network can see it now.' : 'Nobody is hosting here yet.', x0 + 4 * u, y + 12 * u, 12 * u, { align: 'left', font: F_UI, weight: 500, color: 'rgba(255,255,255,0.7)' });
    y += 32 * u;
  } else hosts.forEach((p, i) => row('lan_join_' + p.id, i, p.nick, lanGameName(p.host.vid), true, 'JOIN', () => lanJoinAt(p.addr, p.host.port, p.nick)));
  // friends: everyone you've played, the ones on this network first
  y += 6 * u;
  uiTag(c, 'FRIENDS', x0, y, 11 * u, { ang: -0.04, bg: UI_WHITE, color: UI_INK });
  y += 16 * u;
  const friends = lanFriends().map(f => ({ f, on: lanOnline(f.id) })).sort((a, b) => (b.on ? 1 : 0) - (a.on ? 1 : 0)).slice(0, 4);
  if (!friends.length) {
    text(c, 'Everyone you play here becomes a friend.', x0 + 4 * u, y + 12 * u, 12 * u, { align: 'left', font: F_UI, weight: 500, color: 'rgba(255,255,255,0.7)' });
    y += 32 * u;
  }
  friends.forEach(({ f, on }, i) => {
    const nick = (on ? on.nick : f.nick).toUpperCase();
    if (on && on.host) row('lan_fjoin_' + f.id, i + 3, nick, 'HOSTING ' + lanGameName(on.host.vid), true, 'JOIN', () => lanJoinAt(on.addr, on.host.port, nick));
    else if (on) row('lan_invite_' + f.id, i + 3, nick, 'ON THIS NETWORK', true, 'INVITE', () => {
      const send = () => { lanInvite(f.id); lanPop(`INVITED ${nick}`, true); sfx('click'); };
      if (LAN.hosting) send(); else lanHost(lanHostVid(St.fam, St.board), St.side).then(ok => (ok ? send() : lanPop("COULDN'T OPEN A GAME HERE")));
    });
    else row('lan_f_' + f.id, i + 3, nick, 'NOT ON THIS NETWORK', false, null, null);
  });
  // last resort: type the host's address
  uiChip(c, 'lan_addr', 'JOIN BY ADDRESS', x0, Math.max(y + 6 * u, top + 668 * u), 170 * u, () => { St.view = 'addr'; lanAsk('addr'); sfx('click'); }, { dark: true });
  if (St.view === 'addr') drawLanAddr(c, top);
  if (St.wait) drawLanWait(c, top);
  else if (St.invite) drawLanInvite(c, top);
  uiPop(c, St.pop);
}
function drawLanNick(c, top, appear) {
  const u = L.u, W = L.W, St = S.lan, T = uiTheme(), x0 = 18 * u, fw = W - 36 * u;
  const had = !!lanNick();
  uiBack(c, 'lan_menu', had ? 'BACK' : 'MENU', 12 * u, top + 10 * u, () => { sfx('click'); if (had) { lanAskClose(); St.view = 'lobby'; St.t0 = S.now; } else lanExit(); });
  uiTag(c, 'PICK A NICKNAME', x0, top + 128 * u, 12 * u, { ang: -0.04, bg: T.main, color: T.on });
  wrapText(c, 'Players on your network see this name, and friends you play are saved under it. Letters and numbers, up to 12.', x0, top + 158 * u, fw, 17 * u, 13 * u, 'rgba(255,255,255,0.8)');
  const fy = top + 214 * u, r = [x0, fy, fw, 60 * u];
  uiCard(c, r[0], r[1], r[2], r[3], 'on', 8 * u);
  if (St.field) lanPlaceField(r, 26 * u);
  uiButton(c, 'nick_ok', [x0 + 30 * u, fy + 84 * u, fw - 60 * u, 56 * u], 'DONE  ▶', 26 * u, { accent: true, align: 'center', enter: appear(1) }, lanAskDone);
}
function drawLanAddr(c, top) {
  const u = L.u, W = L.W, H = L.H, St = S.lan, T = uiTheme(), x0 = 18 * u, fw = W - 36 * u;
  const close = () => { lanAskClose(); St.view = 'lobby'; sfx('tick'); };
  c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(0, 0, W, H);
  S.buttons.push({ id: 'addr_bg', r: [0, 0, W, H], fn: close });
  const y = top + 200 * u;
  uiCard(c, x0 - 6 * u, y, fw + 12 * u, 250 * u, 'off', 8 * u);
  S.buttons.push({ id: 'addr_panel', r: [x0, y, fw, 250 * u], fn: null });
  headText(c, 'JOIN BY ADDRESS', x0 + 14 * u, y + 30 * u, 22 * u, { color: UI_WHITE, spacing: 1 * u });
  wrapText(c, 'The host\'s address shows on their screen while they wait, like 192.168.1.20.', x0 + 14 * u, y + 58 * u, fw - 28 * u, 16 * u, 12.5 * u, 'rgba(255,255,255,0.75)');
  const r = [x0 + 14 * u, y + 100 * u, fw - 28 * u, 54 * u];
  uiCard(c, r[0], r[1], r[2], r[3], 'on', 7 * u);
  if (St.field) lanPlaceField(r, 22 * u);
  uiButton(c, 'addr_ok', [x0 + 14 * u, y + 176 * u, 150 * u, 48 * u], 'JOIN ▶', 20 * u, { accent: true }, lanAskDone);
  uiChip(c, 'addr_x', 'CANCEL', x0 + fw - 104 * u, y + 186 * u, 90 * u, close, { dark: true });
}
function drawLanWait(c, top) {
  const u = L.u, W = L.W, H = L.H, St = S.lan, T = uiTheme();
  c.fillStyle = 'rgba(0,0,0,0.78)'; c.fillRect(0, 0, W, H);
  S.buttons.push({ id: 'wait_bg', r: [0, 0, W, H], fn: null });
  const y = top + 300 * u;
  headText(c, 'JOINING' + '.'.repeat(1 + Math.floor(S.now * 2) % 3), W / 2, y, 34 * u, { align: 'center', ang: -0.05, color: T.main, shadow: UI_WHITE, sx: 0.04, sy: 0.05 });
  uiTag(c, String(St.wait.label).toUpperCase(), W / 2, y + 44 * u, 13 * u, { align: 'center', ang: -0.04, bg: UI_WHITE, color: UI_INK });
  uiChip(c, 'wait_x', 'CANCEL', W / 2 - 45 * u, y + 84 * u, 90 * u, () => { lanLeave(); St.wait = null; sfx('tick'); }, { dark: true });
}
function drawLanInvite(c, top) {
  const u = L.u, W = L.W, H = L.H, St = S.lan, inv = St.invite, T = uiTheme(), x0 = 18 * u, fw = W - 36 * u;
  c.fillStyle = 'rgba(0,0,0,0.75)'; c.fillRect(0, 0, W, H);
  S.buttons.push({ id: 'inv_bg', r: [0, 0, W, H], fn: null });
  const y = top + 230 * u, e = ease((S.now - inv.t0 / 1e9) || 1);
  uiCard(c, x0, y, fw, 190 * u, 'on', 8 * u);
  headText(c, inv.nick.toUpperCase(), x0 + 18 * u, y + 32 * u, 28 * u, { color: UI_INK, spacing: 1 * u });
  text(c, 'INVITES YOU TO A GAME OF', x0 + 18 * u, y + 62 * u, 11 * u, { align: 'left', font: F_UI, weight: 700, color: 'rgba(11,11,13,0.65)', spacing: 1 * u });
  headText(c, lanGameName(inv.vid), x0 + 18 * u, y + 90 * u, 24 * u, { color: T.deep, spacing: 1 * u });
  uiButton(c, 'inv_yes', [x0 + 16 * u, y + 120 * u, 150 * u, 50 * u], 'PLAY ▶', 21 * u, { accent: true, enter: e }, () => { St.invite = null; lanJoinAt(inv.addr, inv.port, inv.nick); });
  uiChip(c, 'inv_no', 'NO THANKS', x0 + fw - 122 * u, y + 130 * u, 104 * u, () => { St.invite = null; lanDecline(inv); sfx('tick'); }, { dark: true });
}

/** Back button on the LAN screen: closes the top layer first. */
function lanBack() {
  const St = S.lan;
  if (!St) { toTitle(); return true; }
  if (St.invite) { lanDecline(St.invite); St.invite = null; sfx('tick'); return true; }
  if (St.wait) { lanLeave(); St.wait = null; sfx('tick'); return true; }
  if (St.view === 'addr') { lanAskClose(); St.view = 'lobby'; sfx('tick'); return true; }
  if (St.view === 'nick' && lanNick()) { lanAskClose(); St.view = 'lobby'; sfx('tick'); return true; }
  sfx('click'); lanExit(); return true;
}

Object.assign(window.KINGSROAD, { openLan, lanExit, lanToLobby, lanAskDone, LAN });
