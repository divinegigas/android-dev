// Plays against the computer in headless Chromium and saves screenshots.
// Run from the game folder: node tools/test/ai-smoke.js <folder for screenshots>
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
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
  await pg.waitForTimeout(700);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const K = (fn, arg) => pg.evaluate(fn, arg);
  const check = (cond, msg) => { if (!cond) { errs.push('CHECK FAILED: ' + msg); console.log('FAIL', msg); } else console.log('ok  ', msg); };
  // wait (in real time, like a player) until the computer has replied
  const waitAI = async (n, ms = 9000) => {
    try { await pg.waitForFunction(n => KINGSROAD.S.session.moves.length >= n && !KINGSROAD.S.ai, n, { timeout: ms }); return true; } catch (e) { return false; }
  };

  // setup panel: pick Black and Club
  check(await K(() => KINGSROAD.button('ai')), 'VS COMPUTER opens the setup');
  await pg.waitForTimeout(350); await shot('a01_setup');
  await K(() => { KINGSROAD.button('side1'); KINGSROAD.button('level2'); });
  await pg.waitForTimeout(100); await shot('a02_setup_picked');
  await K(() => KINGSROAD.button('start_ai'));
  const st = await K(() => ({ mode: KINGSROAD.S.session.mode, meta: KINGSROAD.S.session.meta, orient: KINGSROAD.S.orient, thinking: !!KINGSROAD.S.ai }));
  check(st.mode === 'ai' && st.meta.human === 1 && st.meta.level === 2, 'game starts as Black vs Club');
  check(st.orient === 1, 'board faces Black');
  check(st.thinking, 'computer starts thinking (it plays White)');
  await pg.waitForTimeout(250); await shot('a03_thinking');
  // the board never freezes: measure frame gaps while it thinks
  const gaps = await K(() => new Promise(res => {
    const gs = []; let last = performance.now();
    const f = t => { gs.push(t - last); last = t; if (gs.length < 40 && KINGSROAD.S.ai) requestAnimationFrame(f); else res(gs); };
    requestAnimationFrame(f);
  }));
  check(Math.max(...gaps.slice(1)) < 60, `frames keep flowing while it thinks (worst gap ${Math.round(Math.max(...gaps.slice(1)))} ms)`);
  check(await waitAI(1), 'computer played its first move');
  // taps on its pieces do nothing while it's not your turn: play a few moves as Black
  for (let i = 0; i < 4; i++) {
    const n = await K(() => KINGSROAD.S.session.moves.length);
    const id = await K(() => { const s = KINGSROAD.S.session, ms = s.legal(); const m = ms.find(x => x.cap) || ms[Math.floor(ms.length / 3)]; return s.pos.moveId(m); });
    await K(id => KINGSROAD.move(id), id);
    check(await K(n => KINGSROAD.S.session.moves.length === n + 1, n), `your move ${id} played`);
    check(await waitAI(n + 2), 'computer replied');
  }
  await pg.waitForTimeout(400); await shot('a04_midgame');
  // undo takes back your move and its reply
  const before = await K(() => KINGSROAD.S.session.moves.length);
  await K(() => KINGSROAD.button('undo'));
  const after = await K(() => ({ n: KINGSROAD.S.session.moves.length, turn: KINGSROAD.S.session.turn, ai: !!KINGSROAD.S.ai }));
  check(after.n === before - 2 && after.turn === 1 && !after.ai, 'undo goes back to your turn');
  // save & continue keeps the computer game
  await K(() => { KINGSROAD.toTitle(); });
  await pg.waitForTimeout(200); await shot('a05_title_continue');
  check(await K(() => KINGSROAD.button('continue')), 'CONTINUE');
  check(await K(() => KINGSROAD.S.session.mode === 'ai' && KINGSROAD.S.session.meta.level === 2), 'continued the computer game');

  // you win: mate in one, played by you
  await K(() => KINGSROAD.startGame(new Session('chess', '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'ai', { level: 3, human: 0, pick: 0 })));
  await K(() => KINGSROAD.move('a1a8'));
  await pg.waitForTimeout(3300); await shot('a06_you_win');
  check(await K(() => KINGSROAD.S.over && !KINGSROAD.S.over.lost), 'mating the computer is a win');

  // the computer wins: you play a quiet knight move, it finds the back-rank mate
  await K(() => KINGSROAD.startGame(new Session('chess', '6k1/r7/8/8/7N/8/5PPP/6K1 w - - 0 1', 'ai', { level: 3, human: 0, pick: 0 })));
  await K(() => KINGSROAD.move('h4f5'));
  check(await waitAI(2), 'computer replied');
  check(await K(() => KINGSROAD.S.session.sans[1]) === 'Ra1#', 'Expert finds Ra1#');
  await pg.waitForTimeout(3300); await shot('a07_computer_wins');
  check(await K(() => KINGSROAD.S.over && KINGSROAD.S.over.lost), 'shown as a loss');
  // rematch keeps the level and side
  check(await K(() => KINGSROAD.button('rematch')), 'REMATCH');
  check(await K(() => KINGSROAD.S.session.meta.level === 3 && KINGSROAD.S.session.meta.human === 0 && KINGSROAD.S.session.moves.length === 0), 'rematch: same level and side');

  // Expert thinking time on this machine (the phone will be slower; tuning is the next step)
  await K(() => KINGSROAD.startAIGame(3, 1));
  const t0 = Date.now();
  await waitAI(1, 9000);
  console.log('Expert opening move took', Date.now() - t0, 'ms');

  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
