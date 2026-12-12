// The PC-only parts, in a 1920 x 1080 window: the column in the middle with the sides painted, real mouse clicks
// landing in the column, the hand pointer, buttons lifting under the mouse, the SETTINGS screen (fullscreen,
// window size, sound, Add to Steam, quit) with and without the desktop app, the Steam artwork, the mouse wheel,
// a game played in the column, a phone-sized window (no column), and LAN play through the desktop app's bridge
// (desktop/lan.js, the same code the AppImage uses) between two copies on this machine.
// Run from the game folder:
//   node -r ./tools/test/use-nodom.js tools/test/pc-smoke.js /tmp/pc
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const { makeLanPlugin } = require('../../desktop/lan.js');
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const url = 'file://' + path.resolve(__dirname, '../../www/index.html');
  const open = async (name, opts = {}) => {
    const pg = await b.newPage({ viewport: { width: opts.w || 1920, height: opts.h || 1080 }, deviceScaleFactor: 1 });
    if (!pg._expose) { console.log('pc-smoke needs the browser-free test page: node -r ./tools/test/use-nodom.js ...'); process.exit(0); }
    pg.on('pageerror', e => errs.push(`${name}: ${e.message}`));
    pg.on('console', m => { if (m.type() === 'error') errs.push(`${name}: ${m.text()}`); });
    if (opts.desktop) pg._expose('kingsroadDesktop', opts.desktop);
    if (opts.lan) pg._expose('KingsroadLanDesktop', opts.lan);
    await pg.addInitScript(() => { if (!sessionStorage.getItem('kept')) { localStorage.clear(); sessionStorage.setItem('kept', '1'); } });
    await pg.goto(url);
    return pg;
  };
  const K = (pg, fn, arg) => pg.evaluate(fn, arg);
  const tap = (pg, id) => K(pg, id => KINGSROAD.button(id), id);
  // a real mouse event on the canvas, at a point given in column coordinates (+ the column's offset)
  const mouse = (pg, kind, id, dx = 0) => K(pg, ([kind, id, dx]) => {
    KINGSROAD.step(0.016);
    const b = KINGSROAD.S.buttons.find(x => x.id === id), L = KINGSROAD.L, cv = document.getElementById('game');
    const cx = (b ? b.r[0] + b.r[2] / 2 : 0) + L.offX + dx, cy = b ? b.r[1] + b.r[3] / 2 : 10;
    for (const k of kind.split(' ')) for (const f of cv.listeners[k] || []) f({ clientX: cx / L.dpr, clientY: cy / L.dpr, pointerId: 1, pointerType: 'mouse', preventDefault() {} });
    KINGSROAD.step(0.016);
    return !!b;
  }, [kind, id, dx]);

  // ---- a wide window: the column
  const P = await open('web');
  await K(P, () => KINGSROAD.step(0.05, 30));
  const L0 = await K(P, () => ({ fullW: KINGSROAD.L.fullW, W: KINGSROAD.L.W, offX: KINGSROAD.L.offX, u: KINGSROAD.L.u, H: KINGSROAD.L.H }));
  check(L0.fullW === 1920 && L0.W === Math.round(1080 * 400 / 740) && L0.offX === Math.round((1920 - L0.W) / 2), `1920 x 1080: a ${L0.W} px column in the middle, ${L0.offX} px either side`);
  check(Math.abs(L0.u - 1080 / 740) < 1e-9, 'the layout is sized by the window height');
  check(await K(P, () => { const c = KINGSROAD.pcSideLayer('chess'); return c.width === KINGSROAD.L.fullW && c.height === KINGSROAD.L.H; }), 'the sides are painted across the whole window');
  check(await K(P, () => KINGSROAD.pcSideLayer('chess') === KINGSROAD.pcSideLayer('chess') && KINGSROAD.pcSideLayer('shogi') !== KINGSROAD.pcSideLayer('chess')), 'one side picture per game, kept between frames');
  check(await K(P, () => typeof KINGSROAD.DESKTOP === 'object' && KINGSROAD.DESKTOP === null), 'in a browser there is no desktop app');

  // ---- clicks land in the column
  const car0 = await K(P, () => KINGSROAD.S.car.i);
  check(await mouse(P, 'pointerdown pointerup', 'car_next'), 'a real click on the ▸ arrow');
  check(await K(P, () => KINGSROAD.S.car.i) === (car0 + 1) % 4, 'the click (offset by the side) switches the game');
  await K(P, () => KINGSROAD.step(0.05, 20));
  await mouse(P, 'pointerdown pointerup', 'car_next', -L0.offX);
  check(await K(P, () => KINGSROAD.S.car.i) === (car0 + 1) % 4, 'the same spot in the side area does nothing');
  await K(P, () => { KINGSROAD.carSwitch(-1); KINGSROAD.step(0.05, 20); });
  check(await K(P, () => KINGSROAD.S.pcSide.id) === 'chess', 'the sides follow the game picked on the title screen');

  // ---- the mouse: pointer and lift
  await mouse(P, 'pointermove', 'ai');
  check(await K(P, () => document.getElementById('game').style.cursor) === 'pointer', 'a hand over VS COMPUTER');
  check(await K(P, () => { const b = KINGSROAD.S.buttons.find(x => x.id === 'ai'); return pcHover(b.r); }), 'VS COMPUTER lifts under the mouse');
  await mouse(P, 'pointermove', 'ai', -L0.offX - 100);
  check(await K(P, () => document.getElementById('game').style.cursor) === 'default', 'the normal arrow over the sides');

  // ---- settings, in a browser
  check(await K(P, () => !KINGSROAD.S.buttons.some(x => x.id === 'quit')), 'no QUIT in a browser');
  check(await mouse(P, 'pointerdown pointerup', 'set_pc'), 'the SETTINGS chip');
  check(await K(P, () => KINGSROAD.S.screen) === 'settings', 'opens SETTINGS');
  await K(P, () => KINGSROAD.step(0.05, 20));
  const ids = await K(P, () => KINGSROAD.S.buttons.map(x => x.id));
  check(['set_windowed', 'set_full', 'set_res_down', 'set_res_up', 'set_pc_sound', 'set_pc_music', 'set_steam', 'set_back'].every(i => ids.includes(i)), 'display, window size, sound, music, Add to Steam and back');
  check(!ids.includes('set_quit'), 'no QUIT GAME in a browser');
  check(await K(P, () => KINGSROAD.S.buttons.find(x => x.id === 'set_res_up').disabled), 'window size can only change in the desktop app');
  await tap(P, 'set_steam');
  check(await K(P, () => /DESKTOP APP/.test(KINGSROAD.S.pcMsg)), 'ADD TO STEAM says it needs the desktop app');
  const snd = await K(P, () => SAVE.sound);
  await tap(P, 'set_pc_sound');
  check(await K(P, () => SAVE.sound) === !snd, 'SOUND toggles');
  await tap(P, 'set_pc_sound');
  await P.keyboard.press('Escape');
  check(await K(P, () => KINGSROAD.S.screen) === 'title', 'Esc goes back to the title screen');
  await tap(P, 'set_pc'); await K(P, () => KINGSROAD.back());
  check(await K(P, () => KINGSROAD.S.screen) === 'title', 'the back key does too');

  // ---- the mouse wheel scrolls the campaign map
  await K(P, () => { KINGSROAD.openMap(0, 'chess'); KINGSROAD.step(0.05, 10); });
  const s0 = await K(P, () => KINGSROAD.S.map.scroll);
  await K(P, () => { for (const f of document.getElementById('game').listeners.wheel || []) f({ deltaY: 400, preventDefault() {} }); KINGSROAD.step(0.016); });
  const s1 = await K(P, () => KINGSROAD.S.map.scroll);
  check(s1 > s0, `the wheel scrolls the map (${Math.round(s0)} → ${Math.round(s1)})`);
  await K(P, () => KINGSROAD.pcWheel(1e7));
  check(await K(P, () => KINGSROAD.S.map.scroll === KINGSROAD.mapLayout().maxScroll), 'and stops at the end');
  await K(P, () => KINGSROAD.toTitle());

  // ---- a game in the column
  await K(P, () => { KINGSROAD.startPass('chess'); KINGSROAD.step(0.05, 20); });
  const cell = await K(P, () => { const [x, y] = KINGSROAD.cellCenter('e2'); return [x, y, KINGSROAD.L.bx, KINGSROAD.L.bw, KINGSROAD.L.W]; });
  check(cell[2] >= 0 && cell[2] + cell[3] <= cell[4], 'the board sits inside the column');
  await K(P, () => KINGSROAD.move('e2e4'));
  check(await K(P, () => KINGSROAD.S.session.moves.join(' ')) === 'e2e4', 'a move plays');
  // a real click on a square, with the offset
  await K(P, () => {
    KINGSROAD.step(0.3, 3);
    const L = KINGSROAD.L, cv = document.getElementById('game'), [x, y] = KINGSROAD.cellCenter('e7'), [x2, y2] = KINGSROAD.cellCenter('e5');
    const ev = (k, a, b2) => { for (const f of cv.listeners[k] || []) f({ clientX: (a + L.offX) / L.dpr, clientY: b2 / L.dpr, pointerId: 1, pointerType: 'mouse', preventDefault() {} }); };
    ev('pointermove', x, y); KINGSROAD.step(0.016);
    ev('pointerdown', x, y); ev('pointerup', x, y); KINGSROAD.step(0.05);
    ev('pointerdown', x2, y2); ev('pointerup', x2, y2); KINGSROAD.step(0.3, 3);
  });
  check(await K(P, () => KINGSROAD.S.session.moves.join(' ')) === 'e2e4 e7e5', 'real clicks on e7 then e5 play the move');
  await K(P, () => { const [x, y] = KINGSROAD.cellCenter('d2'); KINGSROAD.S.mouse = { x, y, on: true }; KINGSROAD.step(0.016); });
  check(await K(P, () => document.getElementById('game').style.cursor) === 'pointer', 'a hand over the board on your move');
  await K(P, () => KINGSROAD.toTitle());

  // ---- the desktop app (a stand-in for preload.js)
  const calls = [];
  const desktop = {
    full: false,
    isFullscreen() { return this.full; },
    setFullscreen(on) { this.full = on; calls.push('full:' + on); },
    setWindowSize(w, h) { calls.push(`size:${w}x${h}`); },
    quit() { calls.push('quit'); },
    addToSteam(art) { calls.push('steam:' + Object.keys(art).sort().join(',') + ':' + Object.values(art).every(v => /^data:/.test(v))); return Promise.resolve({ ok: true, message: 'ADDED TO STEAM!  OPEN STEAM TO SEE IT IN YOUR LIBRARY' }); },
  };
  const D = await open('desktop', { desktop });
  await K(D, () => KINGSROAD.step(0.05, 30));
  check(await K(D, () => KINGSROAD.S.buttons.some(x => x.id === 'quit')), 'the desktop app shows QUIT on the title screen');
  await tap(D, 'set_pc'); await K(D, () => KINGSROAD.step(0.05, 20));
  await tap(D, 'set_full');
  check(calls.includes('full:true'), 'FULLSCREEN asks the app for fullscreen');
  check(await K(D, () => SAVE.fullscreen) === true, 'and remembers it');
  await tap(D, 'set_windowed');
  check(calls.includes('full:false'), 'WINDOWED goes back to a window');
  check(await K(D, () => !KINGSROAD.S.buttons.find(x => x.id === 'set_res_up').disabled), 'window size can change in the app');
  await tap(D, 'set_res_up');
  check(calls.includes('size:1920x1080') && await K(D, () => SAVE.res.join('x')) === '1920x1080', 'the next window size: 1920 x 1080');
  await tap(D, 'set_res_down'); await tap(D, 'set_res_down');
  check(calls.includes('size:1366x768'), 'and back down to 1366 x 768');
  await tap(D, 'set_steam');
  await D._idle(20); await K(D, () => KINGSROAD.step(0.05));
  check(calls.includes('steam:header,hero,icon,logo,portrait:true'), 'ADD TO STEAM sends all five pictures, drawn by the game');
  check(await K(D, () => /ADDED TO STEAM/.test(KINGSROAD.S.pcMsg)), 'and shows what the app answered');
  await tap(D, 'set_quit');
  check(calls.includes('quit'), 'QUIT GAME closes the app');

  // ---- a phone-sized window: no column
  const N = await open('narrow', { w: 393, h: 852 });
  await K(N, () => KINGSROAD.step(0.05, 10));
  check(await K(N, () => KINGSROAD.L.offX === 0 && KINGSROAD.L.W === KINGSROAD.L.fullW), 'a narrow window uses its whole width, like the phone');

  // ---- LAN play through the desktop app's bridge
  const A = await open('lanA', { lan: makeLanPlugin({ broadcastTo: ['127.255.255.255'] }) });
  const B = await open('lanB', { lan: makeLanPlugin({ broadcastTo: ['127.255.255.255'] }) });
  const pages = [A, B];
  const idle = async ms => { const end = Date.now() + ms; while (Date.now() < end) await Promise.all(pages.map(p => p._idle(10))); };
  const until = async (what, fn, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await idle(60); } check(false, 'waited for ' + what); return false; };
  const nick = async (pg, n) => { await K(pg, () => KINGSROAD.openLan('chess')); await K(pg, v => { document.querySelector('input').value = v; }, n); await tap(pg, 'nick_ok'); };
  await nick(A, 'Arlo'); await nick(B, 'Bea');
  check(await K(A, () => KINGSROAD.LAN.tr && typeof KINGSROAD.LAN.tr.connect === 'function'), 'the LAN code picked the desktop bridge');
  check(await until('both up', async () => await K(A, () => LAN.up) && await K(B, () => LAN.up)), 'both copies opened the network through desktop/lan.js');
  const idA = await K(A, () => lanId());
  await tap(A, 'lan_host');
  check(await until('B sees A host', () => K(B, id => !!(lanOnline(id) && lanOnline(id).host), idA)), 'B sees A\'s game');
  await tap(B, 'lan_join_' + idA);
  check(await until('game on both', async () => (await K(A, () => KINGSROAD.S.screen)) === 'game' && (await K(B, () => KINGSROAD.S.screen)) === 'game'), 'the game starts on both');
  const whiteIsA = await K(A, () => KINGSROAD.S.session.meta.me === 0);
  const W = whiteIsA ? A : B, Bk = whiteIsA ? B : A;
  const moves = pg => K(pg, () => KINGSROAD.S.session.moves.join(' '));
  await K(W, () => KINGSROAD.move('e2e4'));
  check(await until('e4 arrives', async () => (await moves(Bk)) === 'e2e4'), 'White\'s move reaches Black');
  await K(Bk, () => KINGSROAD.move('c7c5'));
  check(await until('c5 arrives', async () => (await moves(W)) === 'e2e4 c7c5'), 'and Black\'s reaches White');
  await K(A, () => KINGSROAD.lanToLobby && KINGSROAD.lanToLobby());
  await K(A, () => { KINGSROAD.lanExit && KINGSROAD.lanExit(); }); await K(B, () => { KINGSROAD.toTitle(); });
  await idle(200);

  await b.close();
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
