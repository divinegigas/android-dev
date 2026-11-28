// Scoreboard (Hall of Infamy) in headless Chromium.
// Run: node tools/test/board-smoke.js <folder for screenshots>
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.addInitScript(() => localStorage.clear());
  await pg.goto('file://' + path.resolve(__dirname, '../../www/index.html'));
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
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
