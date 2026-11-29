// HINT button in headless Chromium: rank drop, highlighted move, following the hint works.
// Run: node tools/test/hint-smoke.js <folder for screenshots>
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
  await pg.evaluate(() => { HELLFIRE.tap(10, 10); HELLFIRE.startDealing(); });
  await pg.waitForFunction(() => HELLFIRE.S.screen === 'playing' && HELLFIRE.S.now > HELLFIRE.S.dealEnd, null, { timeout: 20000 });
  // pump the style meter up to B, then press HINT like a player would
  const before = await pg.evaluate(() => {
    const { S } = HELLFIRE;
    for (let i = 0; i < 6; i++) S.style.add(34);
    const r = S.style.rank;
    const btn = S.buttons.find(b => b.id === 'hint');
    HELLFIRE.tap(btn.r[0] + btn.r[2] / 2, btn.r[1] + btn.r[3] / 2);
    return { rank: r, after: S.style.rank, combo: S.style.combo, hint: S.hint && S.hint.h, hints: S.hints };
  });
  console.log('hint', JSON.stringify(before));
  await pg.waitForTimeout(350); await shot('h1_hint');
  await pg.waitForTimeout(500); await shot('h2_hint_arrow');
  // follow the hint
  const followed = await pg.evaluate(() => {
    const { S } = HELLFIRE, g = S.game, h = S.hint.h;
    const movesBefore = g.moves;
    if (h.stock) HELLFIRE.tapStock();
    else { const p = HELLFIRE.targetFor(h.from, h.index); HELLFIRE.tap(p.x + HELLFIRE.L.cw / 2, p.y + 6); }
    return { moved: g.moves > movesBefore, cleared: !S.hint };
  });
  console.log('followed', JSON.stringify(followed));
  await pg.waitForTimeout(600); await shot('h3_after');
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
