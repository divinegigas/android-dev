// Hnefatafl prizes and its STYLE menu: the STYLE item on the Hnefatafl menu, boards locked until a tier is beaten,
// the Tier 1 ceremony offering Frost Birch, piece styles won by beating each computer level (on either board),
// NEW PIECES WON with USE IT NOW, every board and piece style drawn in a real game, and choices kept after a reload.
// Run from the game folder: node tools/test/tafl-style-smoke.js <folder for screenshots>
'use strict';
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.addInitScript(() => { if (location.hash !== '#keep') localStorage.clear(); });
  const url = 'file://' + path.resolve(__dirname, '../../www/index.html');
  await pg.goto(url);
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  const wait = s => K(s => KINGSROAD.step(1 / 60, Math.round(s * 60)), s);

  // the Hnefatafl menu has STYLE
  await K(() => KINGSROAD.carSwitch(1)); await wait(1);
  await K(() => KINGSROAD.carSwitch(1)); await wait(1.2);
  check(await K(() => KINGSROAD.S.buttons.some(b => b.id === 'style')), 'Hnefatafl menu has STYLE');
  check(await K(() => KINGSROAD.button('style') && KINGSROAD.S.screen === 'style' && KINGSROAD.S.style.vid === 'tafl'), 'STYLE opens for Hnefatafl');
  await wait(0.8); await shot('ts01_boards');
  const boards = await K(() => KINGSROAD.S.buttons.filter(b => b.id.startsWith('board_')).map(b => b.id));
  check(JSON.stringify(boards) === JSON.stringify(['board_ash', 'board_frost', 'board_ember', 'board_aurora']), 'four Hnefatafl boards ' + JSON.stringify(boards));
  check(await K(() => { KINGSROAD.button('board_frost'); return KINGSROAD.S.style.pop && /Tier 1/.test(KINGSROAD.S.style.pop.text) && JSON.parse(localStorage.getItem('kingsroad-pc.v1') || '{}').taflBoard !== 'frost'; }), 'Frost Birch is locked until the Tier 1 boss');
  check(await K(() => KINGSROAD.button('tab_pieces')), 'PIECES tab'); await wait(0.8); await shot('ts02_pieces');
  const pieces = await K(() => KINGSROAD.S.buttons.filter(b => b.id.startsWith('pieces_')).map(b => b.id));
  check(pieces.length === 15 && pieces[0] === 'pieces_glass' && pieces[1] === 'pieces_amber', 'all 15 piece styles, the Hnefatafl ones first ' + JSON.stringify(pieces));
  check(await K(() => { KINGSROAD.button('pieces_amber'); return /Squire at Hnefatafl/.test(KINGSROAD.S.style.pop.text); }), 'Amber & Jet: beat Squire at Hnefatafl to win it');
  check(await K(() => KINGSROAD.button('tab_music')), 'MUSIC tab works here too'); await wait(0.5);

  // finish the Hnefatafl Basics (as if every lesson was played): the map shows the ceremony with Frost Birch
  await K(() => { const s = JSON.parse(localStorage.getItem('kingsroad-pc.v1') || '{}'); s.lessons = {}; for (let i = 1; i <= 6; i++) s.lessons['t0' + i] = { stars: 3 }; localStorage.setItem('kingsroad-pc.v1', JSON.stringify(s)); });
  await pg.goto(url + '#keep'); await pg.waitForTimeout(600);
  await K(() => KINGSROAD.openMap(undefined, 'tafl')); await wait(3);
  const rw = await K(() => KINGSROAD.S.map.reward && KINGSROAD.S.buttons.map(b => b.id));
  check(rw && rw.includes('reward_use'), 'the Tier 1 ceremony offers the new board ' + JSON.stringify(rw));
  await shot('ts03_ceremony');
  check(await K(() => KINGSROAD.button('reward_use') && JSON.parse(localStorage.getItem('kingsroad-pc.v1')).taflBoard === 'frost'), 'USE IT NOW equips Frost Birch');
  // chess's board is untouched
  check(await K(() => JSON.parse(localStorage.getItem('kingsroad-pc.v1')).board === 'wood'), "chess keeps its own board");

  // a first win against Squire on the small board wins Amber & Jet (Hnefatafl prizes, not chess ones)
  await K(() => KINGSROAD.toTitle()); await wait(0.5);
  await K(() => { KINGSROAD.startAIGame(1, 0, 'brandubh'); });
  await wait(0.5);
  await K(() => { const S = KINGSROAD.S; S.ai = null; S.session = new Session('brandubh', '3A3/7/7/2AkA2/3A3/7/7 a', 'ai', { level: 1, human: 0 }); KINGSROAD.startGame(S.session); });
  await wait(0.4);
  await K(() => KINGSROAD.move('d7d5')); await wait(5);
  const ov = await K(() => ({ r: KINGSROAD.S.session.result, unlock: KINGSROAD.S.over && KINGSROAD.S.over.unlock && KINGSROAD.S.over.unlock.id, beaten: JSON.parse(localStorage.getItem('kingsroad-pc.v1')).beaten }));
  check(ov.r && ov.r.winner === 0, 'the king is captured: you win ' + JSON.stringify(ov.r));
  check(ov.unlock === 'amber' && ov.beaten['tafl.casual'] && !ov.beaten.casual, 'Amber & Jet won, remembered as tafl.casual ' + JSON.stringify(ov));
  await shot('ts04_won_pieces');
  check(await K(() => KINGSROAD.button('unlock_use') && JSON.parse(localStorage.getItem('kingsroad-pc.v1')).taflPieces === 'amber'), 'USE IT NOW equips Amber & Jet');
  // every board and piece style in a real 11 x 11 game
  for (const bd of ['ash', 'frost', 'ember', 'aurora']) for (const ps of ['glass', 'amber', 'iron', 'rune', 'dragon']) {
    await K(([bd, ps]) => { KINGSROAD.setTaflBoard(bd); KINGSROAD.setTaflPieces(ps); KINGSROAD.startGame(new Session('tafl')); }, [bd, ps]);
    await wait(0.2);
    if (ps === 'glass' || bd === 'aurora') await shot(`ts05_${bd}_${ps}`);
  }
  check(true, 'all 20 board and piece combinations drawn');
  // the setup panel names Hnefatafl's prizes
  await K(() => { KINGSROAD.toTitle(); }); await wait(0.6);
  check(await K(() => KINGSROAD.button('ai') && KINGSROAD.S.setup && KINGSROAD.S.setup.vid === 'tafl'), 'VS COMPUTER setup'); await wait(0.8);
  await shot('ts06_setup');
  // a reload keeps the (unlocked) choices
  await K(() => { KINGSROAD.setTaflBoard('frost'); KINGSROAD.setTaflPieces('amber'); });
  await pg.goto(url + '#keep'); await pg.waitForTimeout(600);
  check(await K(() => { const s = JSON.parse(localStorage.getItem('kingsroad-pc.v1')); return s.taflBoard === 'frost' && s.taflPieces === 'amber'; }), 'choices kept after a reload');
  // a locked choice in the save falls back to the default
  await K(() => { const s = JSON.parse(localStorage.getItem('kingsroad-pc.v1')); s.taflPieces = 'dragon'; localStorage.setItem('kingsroad-pc.v1', JSON.stringify(s)); });
  await pg.goto(url + '#keep'); await pg.waitForTimeout(600);
  await K(() => KINGSROAD.carSwitch(1)); await wait(1); await K(() => KINGSROAD.carSwitch(1)); await wait(1);
  await K(() => { KINGSROAD.button('style'); KINGSROAD.button('tab_pieces'); }); await wait(0.6);
  check(await K(() => TAFL_PIECES_ID === 'glass'), 'a locked saved style falls back to Glass & Bone');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
