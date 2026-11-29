// The DEAD END fail state in headless Chromium: screenshots + RETRY / UNDO checks.
// Run: node tools/test/fail-smoke.js <folder for screenshots>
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

  // a full board of big scores, so these dead ends don't make the top 10 (board-smoke covers the ones that do)
  await pg.evaluate(() => { for (let i = 0; i < 10; i++) recordScore({ score: 100000 + i, grade: 'S', diff: 'rookie', secs: 60, name: 'TOP' }); });
  await pg.evaluate(() => { HELLFIRE.tap(10, 10); HELLFIRE.startDealing(); });
  await pg.waitForFunction(() => HELLFIRE.S.screen === 'playing', null, { timeout: 20000 });
  await pg.waitForTimeout(1800);
  // play one real move so UNDO has something, then turn the table into a dead end
  const setup = await pg.evaluate(() => {
    const { S } = HELLFIRE, g = S.game;
    const first = JSON.stringify(S.lastDeal.order);
    HELLFIRE.tapStock();
    const C = (s, r) => s * 13 + r - 1;
    // three columns of stuck face-up cards, a couple of face-down ones, an empty stock
    g.stock = []; g.waste = [C(2, 9)]; g.found = [[C(0, 1)], [], [], []];
    g.tab = [[C(3, 12), C(0, 5)], [C(1, 7)], [C(2, 11), C(3, 3)], [], [], [], []];
    g.down = [1, 0, 1, 0, 0, 0, 0];
    S.elapsed = 211; S.timer = true;
    HELLFIRE.checkFail();
    return { first, fail: !!S.fail, progress: g.hasProgressMove() };
  });
  console.log('setup', JSON.stringify({ fail: setup.fail, progress: setup.progress }));
  await pg.waitForTimeout(800); await shot('f1_slam');
  await pg.waitForFunction(() => HELLFIRE.S.buttons.some(b => b.id === 'failUndo'), null, { timeout: 10000 });
  await pg.waitForTimeout(900); await shot('f2_panel');
  // UNDO leaves the dead end and steps back
  await tapId('failUndo');
  console.log('undo', await pg.evaluate(() => JSON.stringify({ fail: !!HELLFIRE.S.fail, moves: HELLFIRE.S.game.moves })));
  // dead end again, then RETRY DEAL: same cards, fresh game, streak broken
  await pg.evaluate(() => {
    const { S } = HELLFIRE, g = S.game, C = (s, r) => s * 13 + r - 1;
    g.stock = []; g.waste = []; g.found = [[], [], [], []];
    g.tab = [[C(0, 2)], [], [], [], [], [], []]; g.down = [0, 0, 0, 0, 0, 0, 0];
    HELLFIRE.checkFail();
  });
  await pg.waitForFunction(() => HELLFIRE.S.buttons.some(b => b.id === 'failRetry'), null, { timeout: 10000 });
  await tapId('failRetry');
  await pg.waitForTimeout(300);
  console.log('retry', await pg.evaluate(first => {
    const { S } = HELLFIRE;
    return JSON.stringify({ fail: !!S.fail, sameDeal: JSON.stringify(S.lastDeal.order) === first, moves: S.game.moves, tab0: S.game.tab[0].length, stats: SAVE.stats });
  }, setup.first));
  await pg.waitForTimeout(1500); await shot('f3_after_retry');
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
