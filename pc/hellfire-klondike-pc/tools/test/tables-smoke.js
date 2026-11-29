// Table backgrounds in headless Chromium: every table in a real game, the TABLE picker, and the table unlock reveal.
// Run: node tools/test/tables-smoke.js <folder for screenshots>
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

  // fresh save: TABLE tab shows only the altar
  await tapId('tabtable'); await pg.waitForTimeout(300); await shot('t0_title_table_tab');
  // the table reveal: make the next unlock a table, then win
  await pg.evaluate(() => { SAVE.lastUnlockType = 'back'; HELLFIRE.startDealing(); });
  await pg.waitForFunction(() => HELLFIRE.S.screen === 'playing', null, { timeout: 20000 });
  await pg.waitForTimeout(1500);
  const unlocked = await pg.evaluate(() => {
    const g = HELLFIRE.S.game;
    g.stock = []; g.waste = []; g.tab = [[], [], [], [], [], [], []];
    for (let s = 0; s < 4; s++) { g.found[s] = []; for (let r = 1; r <= 13; r++) g.found[s].push(s * 13 + r - 1); }
    HELLFIRE.startWin();
    return HELLFIRE.S.win.unlock;
  });
  console.log('unlocked', unlocked);
  await pg.waitForTimeout(8400); await shot('t1_table_reveal');
  await tapId('equip'); await pg.waitForTimeout(400);
  console.log('equipped', await pg.evaluate(() => SAVE.table));
  await shot('t2_after_equip');
  // every table in a real game
  await pg.evaluate(() => { for (const id of TABLE_IDS) if (!SAVE.unlocks.includes('table:' + id)) SAVE.unlocks.push('table:' + id); HELLFIRE.toTitle(); HELLFIRE.startDealing(); });
  await pg.waitForFunction(() => HELLFIRE.S.screen === 'playing' && HELLFIRE.S.now > HELLFIRE.S.dealEnd, null, { timeout: 20000 });
  for (const id of ['altar', 'marble', 'embers', 'stained', 'neon']) {
    await pg.evaluate(id => setTable(id), id); await pg.waitForTimeout(250); await shot('t3_game_' + id);
  }
  await pg.evaluate(() => HELLFIRE.toTitle()); await pg.waitForTimeout(300); await shot('t4_title_all_tables');
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
