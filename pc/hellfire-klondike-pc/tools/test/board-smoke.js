// Scoreboard (Hall of Infamy) in headless Chromium.
// Run: node tools/test/board-smoke.js <folder for screenshots>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: +(process.env.VW || 1920), height: +(process.env.VH || 1080) }, deviceScaleFactor: +(process.env.DSF || 1) });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html') + '#nosplash');
  await pg.waitForTimeout(600);
  const shot = async name => { await pg.screenshot({ path: path.join(out, name + '.png') }); console.log('shot', name); };
  const tapId = id => pg.evaluate(id => { const b = HELLFIRE.S.buttons.find(b => b.id === id); if (!b) throw new Error('no button ' + id); HELLFIRE.tap(b.r[0] + b.r[2] / 2, b.r[1] + b.r[3] / 2); }, id);

  await shot('b0_title');
  await tapId('board'); await pg.waitForTimeout(700); await shot('b1_board_empty');
  await tapId('boardBack');
  // a realistic mix of runs
  const hi = await pg.evaluate(() => {
    const day = 864e5, now = Date.now();
    const runs = [
      [184320, 'SSS', 'inferno', 212], [96400, 'SS', 'legend', 305], [41210, 'S', 'hunter', 188], [12060, 'A', 'rookie', 404],
      [-1055, 'F', 'rookie', 211], [5400, 'B', 'rookie', 520], [-3820, 'F', 'inferno', 764], [880, 'C', 'chaos', 610],
    ];
    let last;
    runs.forEach(([score, grade, diff, secs], i) => { last = recordScore({ score, grade, diff, secs }); SAVE.board.find(e => e.id === last.id).date = now - (runs.length - i) * day; });
    return last.id;
  });
  await pg.evaluate(id => HELLFIRE.openBoard(id), hi);
  await pg.waitForTimeout(900); await shot('b2_board_full');
  // a dead end goes on the board with an F, and comes off again on UNDO
  await pg.evaluate(() => { HELLFIRE.S.screen = 'title'; HELLFIRE.startDealing(); });
  await pg.waitForFunction(() => HELLFIRE.S.screen === 'playing' && HELLFIRE.S.now > HELLFIRE.S.dealEnd, null, { timeout: 20000 });
  const fail = await pg.evaluate(() => {
    const { S } = HELLFIRE, g = S.game, C = (s, r) => s * 13 + r - 1;
    HELLFIRE.tapStock();
    g.stock = []; g.waste = []; g.found = [[], [], [], []]; g.tab = [[C(0, 2)], [], [], [], [], [], []]; g.down = [0, 0, 0, 0, 0, 0, 0];
    g.score = 2400; S.elapsed = 95;
    HELLFIRE.checkFail();
    const r = { place: S.fail.board.place, onBoard: SAVE.board.some(e => e.id === S.fail.board.id && e.grade === 'F'), size: SAVE.board.length };
    return r;
  });
  console.log('dead end', JSON.stringify(fail));
  await pg.waitForTimeout(3400); await shot('b3_dead_end_on_board');
  const undone = await pg.evaluate(() => { const id = HELLFIRE.S.fail.board.id; HELLFIRE.failUndo(); return { stillOn: SAVE.board.some(e => e.id === id), size: SAVE.board.length }; });
  console.log('after undo', JSON.stringify(undone));

  // a win that makes the board: ENTER YOUR NAME -> initials -> the drop into the Hall of Infamy
  await pg.evaluate(() => {
    const { S } = HELLFIRE, g = S.game;
    g.stock = []; g.waste = []; g.tab = [[], [], [], [], [], [], []];
    for (let s = 0; s < 4; s++) { g.found[s] = []; for (let r = 1; r <= 13; r++) g.found[s].push(s * 13 + r - 1); }
    g.score = 61000; S.elapsed = 150;
    HELLFIRE.startWin();
    S.win.unlock = null; S.win.revealDone = true; // skip the unlock reveal here
  });
  await pg.waitForFunction(() => HELLFIRE.S.buttons.some(b => b.id === 'claim'), null, { timeout: 15000 });
  await pg.waitForTimeout(200); await shot('b4_results_claim');
  await tapId('claim'); await pg.waitForTimeout(500); await shot('b5_name_entry');
  await pg.evaluate(() => { HELLFIRE.nameStep(0, 2); HELLFIRE.nameStep(1, 2); HELLFIRE.nameStep(1, 2); HELLFIRE.nameStep(2, 4); });
  await pg.waitForTimeout(300); await shot('b6_name_chosen');
  const named = await pg.evaluate(() => { const n = HELLFIRE.S.nameEntry; const name = n.chars.map(i => NAME_CHARS[i]).join(''); const id = n.id; HELLFIRE.confirmName(); return { name, saved: SAVE.board.find(e => e.id === id).name, place: SAVE.board.findIndex(e => e.id === id) }; });
  console.log('named', JSON.stringify(named));
  await pg.waitForTimeout(700); await shot('b7_drop_gap');
  await pg.waitForTimeout(380); await shot('b8_drop_falling');
  await pg.waitForTimeout(500); await shot('b9_drop_landed');
  await pg.waitForTimeout(900); await shot('b10_board_after');
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
