// LAN play with two copies of the game on one machine (a third joins late), each with a real network
// transport (desktop/lan-node.js: UDP broadcasts on port 47820, TCP from 47821). Covers the nickname, finding
// a hosted game on the wifi, moves going both ways, a checkmate seen by both, a rematch with the sides swapped,
// friends saved by player id, inviting a friend, NO THANKS, joining by typed address, a game that's already
// started, leaving, the back button, and the web version (no network: it says LAN needs the app).
// Run from the game folder (needs the browser-free test page):
//   node -r ./tools/test/use-nodom.js tools/test/lan-smoke.js /tmp/lan
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const { makeNodeLan } = require('../../desktop/lan-node.js');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const url = 'file://' + path.resolve(__dirname, '../../www/index.html');
  const open = async (name, net) => {
    const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
    if (!pg._expose) { console.log('lan-smoke needs the browser-free test page: node -r ./tools/test/use-nodom.js ...'); process.exit(0); }
    pg.on('pageerror', e => errs.push(`${name}: ${e.message}`));
    pg.on('console', m => { if (m.type() === 'error') errs.push(`${name}: ${m.text()}`); });
    if (net) pg._expose('kingsroadLan', makeNodeLan({ broadcastTo: ['127.255.255.255'] }));
    await pg.addInitScript(() => { if (!sessionStorage.getItem('kept')) { localStorage.clear(); sessionStorage.setItem('kept', '1'); } });
    await pg.goto(url);
    pg.name = name;
    return pg;
  };
  const A = await open('A', true), B = await open('B', true);
  let pages = [A, B];
  // all copies keep running (their beacons, sockets and animations) while we wait
  const idle = async ms => { const end = Date.now() + ms; while (Date.now() < end) await Promise.all(pages.map(p => p._idle(10))); };
  const until = async (what, fn, ms = 8000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) { if (await fn()) return true; await idle(60); }
    check(false, 'waited for ' + what); return false;
  };
  const K = (pg, fn, arg) => pg.evaluate(fn, arg);
  const tap = (pg, id) => K(pg, id => KINGSROAD.button(id), id);
  const typeIn = (pg, v) => K(pg, v => { const el = document.querySelector('input'); if (!el) return false; el.value = v; return true; }, v);

  // ---- nicknames first
  await K(A, () => KINGSROAD.openLan('chess'));
  check(await K(A, () => KINGSROAD.S.lan.view) === 'nick', 'A: the first visit asks for a nickname');
  check(await typeIn(A, 'arlo!!'), 'A: a text box is on screen for the name');
  check(await tap(A, 'nick_ok'), 'A: DONE');
  check(await K(A, () => SAVE.netNick) === 'ARLO' && await K(A, () => KINGSROAD.S.lan.view) === 'lobby', 'A: saved as ARLO (only letters and numbers kept), on to the lobby');
  check(await K(A, () => document.querySelector('input')) === null, 'A: the text box is gone');
  await K(B, () => KINGSROAD.openLan('chess'));
  await typeIn(B, ''); await tap(B, 'nick_ok');
  check(await K(B, () => KINGSROAD.S.lan.view) === 'nick', 'B: an empty name is not taken');
  await typeIn(B, 'Bea'); await tap(B, 'nick_ok');
  const idA = await K(A, () => lanId()), idB = await K(B, () => lanId());
  check(/^[0-9a-f]{16}$/.test(idA) && idA !== idB, 'each copy has its own lasting player id');
  check(await until('both networks up', async () => await K(A, () => LAN.up) && await K(B, () => LAN.up)), 'both copies opened the network');
  check(await until('A and B see each other', async () => (await K(A, id => !!lanOnline(id), idB)) && (await K(B, id => !!lanOnline(id), idA))), 'A and B find each other on the wifi');
  check(await K(B, id => LAN.peers[id].nick, idA) === 'ARLO', 'B sees the name ARLO');

  // ---- A hosts, B finds the game and joins
  check(await tap(A, 'lan_host'), 'A: HOST A GAME');
  check(await until('A hosting', () => K(A, () => !!LAN.hosting)), 'A is hosting');
  const port = await K(A, () => LAN.hosting.port);
  check(await until('B sees the game', () => K(B, id => !!(lanOnline(id) && lanOnline(id).host), idA)), 'B sees A\'s game on the wifi, no address typed');
  check(await tap(B, 'lan_join_' + idA), 'B: JOIN');
  check(await until('the game starts on both', async () => (await K(A, () => KINGSROAD.S.screen)) === 'game' && (await K(B, () => KINGSROAD.S.screen)) === 'game'), 'the game starts on both copies');
  const meta = pg => K(pg, () => ({ mode: KINGSROAD.S.session.mode, v: KINGSROAD.S.session.variant, me: KINGSROAD.S.session.meta.me, opp: KINGSROAD.S.session.meta.opp.nick, orient: KINGSROAD.S.orient }));
  let mA = await meta(A), mB = await meta(B);
  check(mA.mode === 'lan' && mB.mode === 'lan' && mA.v === 'chess' && mB.v === 'chess', 'both play LAN chess');
  check(mA.me + mB.me === 1, `one plays White, the other Black (A ${mA.me}, B ${mB.me})`);
  check(mA.opp === 'ARLO' ? false : mA.opp === 'BEA' && mB.opp === 'ARLO', 'each sees the other\'s name');
  check(mA.orient === mA.me && mB.orient === mB.me, 'each sits on their own side of the board');
  check(await K(A, () => LAN.link.host) === true && await K(B, () => LAN.link.host) === false, 'A hosts the game, B joined it');
  const friendsOf = pg => K(pg, () => SAVE.friends.map(f => f.id + ':' + f.nick));
  check((await friendsOf(A)).includes(idB + ':BEA') && (await friendsOf(B)).includes(idA + ':ARLO'), 'each saved the other as a friend, by player id and name');

  // ---- moves go both ways; nobody moves out of turn
  const W = mA.me === 0 ? A : B, Bk = W === A ? B : A;
  const moves = pg => K(pg, () => KINGSROAD.S.session.moves.join(' '));
  await K(Bk, () => KINGSROAD.move('e7e5'));
  check(await moves(Bk) === '', 'Black can\'t move first');
  const play = async (pg, id, n) => { await K(pg, id => KINGSROAD.move(id), id); await until(`${id} arrives`, async () => (await moves(A)).split(' ').length === n && (await moves(B)).split(' ').length === n && (await moves(A)) === (await moves(B))); };
  await play(W, 'e2e4', 1);
  check(await moves(Bk) === 'e2e4', 'White\'s e4 shows on Black\'s board');
  await K(W, () => KINGSROAD.move('d2d4'));
  check(await moves(W) === 'e2e4', 'White can\'t move twice');
  await play(Bk, 'e7e5', 2); await play(W, 'f1c4', 3); await play(Bk, 'b8c6', 4); await play(W, 'd1h5', 5); await play(Bk, 'g8f6', 6);
  check(await moves(A) === 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6', 'six moves, the same on both boards');
  check(await K(A, () => KINGSROAD.S.buttons.find(x => x.id === 'undo').disabled) === true, 'no UNDO in a LAN game');
  await play(W, 'h5f7', 7);
  check(await until('both see the end', async () => (await K(A, () => !!KINGSROAD.S.over)) && (await K(B, () => !!KINGSROAD.S.over))), 'checkmate ends the game on both');
  check(await K(W, () => !KINGSROAD.S.over.lost && KINGSROAD.S.over.r.winner === KINGSROAD.S.session.meta.me) && await K(Bk, () => KINGSROAD.S.over.lost), 'the winner wins, the loser lost');
  check(await K(A, () => SAVE.games['chess.lan'] === undefined && !Object.keys(SAVE.games).some(k => k.endsWith('.lan'))), 'LAN games aren\'t saved as a game to continue');

  // ---- rematch: both ask, the sides swap
  await idle(1500);
  check(await tap(A, 'rematch'), 'A: REMATCH');
  await until('B hears it', () => K(B, () => LAN.link.them));
  check(await K(B, () => KINGSROAD.S.buttons.find(x => x.id === 'rematch') && LAN.link.them), 'B is told A wants a rematch');
  await tap(B, 'rematch');
  check(await until('a new game', async () => (await K(A, () => KINGSROAD.S.session.moves.length === 0 && !KINGSROAD.S.over)) && (await K(B, () => KINGSROAD.S.session.moves.length === 0 && !KINGSROAD.S.over))), 'a new game starts on both');
  const mA2 = await meta(A), mB2 = await meta(B);
  check(mA2.me === 1 - mA.me && mB2.me === 1 - mB.me, 'the sides swapped');

  // ---- a third copy can't join a game that's started
  const C = await open('C', true); pages = [A, B, C];
  await K(C, () => { SAVE.netNick = 'CAL'; saveNow(); KINGSROAD.openLan('chess'); });
  await until('C up', () => K(C, () => LAN.up));
  await K(C, p => { lanJoinAt('127.0.0.1', p, 'ARLO'); }, port);
  check(await until('C is turned away', () => K(C, () => !KINGSROAD.S.lan.wait && /ALREADY STARTED/.test((KINGSROAD.S.lan.pop || {}).text || ''))), 'C is told the game has already started');
  check(await K(A, () => KINGSROAD.S.screen) === 'game', 'A\'s game goes on');

  // ---- B leaves: A is told
  check(await tap(B, 'menu'), 'B: ◂ LOBBY');
  check(await K(B, () => KINGSROAD.S.screen) === 'lan', 'B is back in the lobby');
  check(await until('A hears B left', () => K(A, () => KINGSROAD.S.lanGone === 'left')), 'A is told BEA left');
  check(await K(A, () => KINGSROAD.S.toast && KINGSROAD.S.toast.text) === 'BEA LEFT THE GAME', 'A sees BEA LEFT THE GAME');
  await K(A, () => KINGSROAD.back());
  check(await K(A, () => KINGSROAD.S.screen) === 'lan', 'A: back goes to the lobby');

  // ---- invites: A invites B (a friend on this wifi); B says no, then yes
  check(await until('A sees friend B online', () => K(A, id => !!lanOnline(id) && !lanOnline(id).host, idB)), 'A sees BEA online in FRIENDS');
  check(await tap(A, 'lan_invite_' + idB), 'A: INVITE BEA');
  check(await until('A hosts for the invite', () => K(A, () => !!LAN.hosting)), 'inviting opens a game to join');
  check(await until('B gets the invite', () => K(B, () => !!KINGSROAD.S.lan.invite)), 'B gets the invite');
  check(await K(B, () => KINGSROAD.S.lan.invite.nick + ' ' + KINGSROAD.S.lan.invite.vid) === 'ARLO chess', 'the invite says ARLO, chess');
  await tap(B, 'inv_no');
  check(await until('A hears no', () => K(A, () => /NO THANKS/.test((KINGSROAD.S.lan.pop || {}).text || ''))), 'A is told BEA said no thanks');
  await tap(A, 'lan_invite_' + idB);
  check(await until('B gets it again', () => K(B, () => !!KINGSROAD.S.lan.invite)), 'B gets a second invite');
  await tap(B, 'inv_yes');
  check(await until('the invited game starts', async () => (await K(A, () => KINGSROAD.S.screen)) === 'game' && (await K(B, () => KINGSROAD.S.screen)) === 'game'), 'B says yes and the game starts on both');
  await tap(A, 'new'); await tap(A, 'new'); // LEAVE asks twice in a running game
  check(await K(A, () => KINGSROAD.S.screen) === 'lan', 'A: LEAVE (tapped twice) goes to the lobby');
  await until('B hears', () => K(B, () => !!KINGSROAD.S.lanGone));
  await K(B, () => KINGSROAD.lanToLobby());

  // ---- the fallback: B types A's address
  await tap(A, 'lan_host');
  await until('A hosting again', () => K(A, () => !!LAN.hosting));
  const port2 = await K(A, () => LAN.hosting.port);
  check(await tap(B, 'lan_addr'), 'B: JOIN BY ADDRESS');
  await typeIn(B, 'not an address'); await tap(B, 'addr_ok');
  check(await K(B, () => /ISN'T AN ADDRESS/.test(KINGSROAD.S.lan.pop.text) && KINGSROAD.S.lan.view === 'addr'), 'a wrong address is caught');
  await typeIn(B, '127.0.0.1' + (port2 === 47821 ? '' : ':' + port2)); await tap(B, 'addr_ok');
  check(await until('joined by address', async () => (await K(A, () => KINGSROAD.S.screen)) === 'game' && (await K(B, () => KINGSROAD.S.screen)) === 'game'), 'joining by address works');
  check((await friendsOf(A)).filter(f => f.startsWith(idB)).length === 1, 'BEA is one friend, not one per game');

  // ---- names stay with the player id: B changes name, A's friend list follows
  await K(B, () => KINGSROAD.lanToLobby());
  await until('A hears', () => K(A, () => !!KINGSROAD.S.lanGone));
  await K(A, () => KINGSROAD.lanToLobby());
  await tap(B, 'lan_nick'); await typeIn(B, 'Bea2'); await tap(B, 'nick_ok');
  check(await until('A sees the new name', () => K(A, id => SAVE.friends.find(f => f.id === id).nick === 'BEA2', idB)), 'B renamed to BEA2: A\'s friend list follows the id');

  // ---- leaving the lobby closes the network; it comes back next time with the same id and friends
  await K(A, () => KINGSROAD.back());
  check(await K(A, () => KINGSROAD.S.screen === 'title' && !LAN.up), 'A: back from the lobby goes to the title and closes the network');
  await K(A, () => KINGSROAD.openLan('shogi'));
  check(await K(A, () => KINGSROAD.S.lan.view === 'lobby' && lanId()) === idA, 'A: the next visit goes straight to the lobby, same id');
  await until('A up again', () => K(A, () => LAN.up));
  await tap(A, 'lan_host');
  await until('A hosts shogi', () => K(A, () => !!LAN.hosting));
  check(await K(A, () => LAN.hosting.vid) === 'shogi', 'hosting from the shogi menu hosts shogi');
  check(await until('B sees shogi', () => K(B, id => (lanOnline(id) || {}).host && lanOnline(id).host.vid === 'shogi', idA)), 'B sees A\'s shogi game');
  await tap(B, 'lan_fjoin_' + idA);
  check(await until('shogi starts', async () => (await K(B, () => KINGSROAD.S.session && KINGSROAD.S.session.variant)) === 'shogi'), 'B joins the shogi game from FRIENDS');
  await K(A, () => KINGSROAD.lanToLobby()); await K(B, () => KINGSROAD.lanToLobby());

  // ---- Hnefatafl: the host picks the 7 x 7 board and a side
  await K(A, () => { KINGSROAD.lanExit(); KINGSROAD.openLan('tafl'); });
  await until('A up', () => K(A, () => LAN.up));
  await tap(A, 'lan_host'); await until('A hosting tafl', () => K(A, () => !!LAN.hosting));
  await tap(A, 'lan_board_brandubh'); await tap(A, 'lan_side1');
  check(await K(A, () => LAN.hosting.vid + ' ' + LAN.hosting.side) === 'brandubh 1', 'A hosts Brandubh, playing the defenders');
  await until('B sees brandubh', () => K(B, id => (lanOnline(id) || {}).host && lanOnline(id).host.vid === 'brandubh', idA));
  await tap(B, 'lan_fjoin_' + idA);
  await until('tafl starts', async () => (await K(B, () => KINGSROAD.S.session && KINGSROAD.S.session.variant)) === 'brandubh');
  check(await K(A, () => KINGSROAD.S.session.meta.me) === 1 && await K(B, () => KINGSROAD.S.session.meta.me) === 0, 'A defends, B attacks');
  check(await K(A, () => KINGSROAD.S.orient) === 0 && await K(B, () => KINGSROAD.S.orient) === 0, 'the Hnefatafl board looks the same from both sides');

  // ---- the web version has no network
  const Wb = await open('web', false); pages = [A, B, C, Wb];
  await K(Wb, () => { SAVE.netNick = 'WEB'; KINGSROAD.openLan('chess'); });
  await idle(100);
  check(await K(Wb, () => !LAN.up && LAN.error === 'web'), 'the web version says LAN play needs the app');
  check(await K(Wb, () => !KINGSROAD.S.buttons.some(x => x.id === 'lan_host')), 'the web version offers no HOST button');

  for (const pg of pages) await K(pg, () => { try { KINGSROAD.lanExit(); } catch (e) { /* not on it */ } });
  await b.close();
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
