// HINT button in headless Chromium: rank drop, highlighted move, following the hint works.
// Run: node tools/test/hint-smoke.js <folder for screenshots>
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
  await pg.evaluate(() => { JINGLE.tap(10, 10); JINGLE.startDealing(); });
  await pg.waitForFunction(() => JINGLE.S.screen === 'playing' && JINGLE.S.now > JINGLE.S.dealEnd, null, { timeout: 20000 });
  // pump the style meter up to B, then press HINT like a player would
  const before = await pg.evaluate(() => {
    const { S } = JINGLE;
    for (let i = 0; i < 6; i++) S.style.add(34);
    const r = S.style.rank;
    const btn = S.buttons.find(b => b.id === 'hint');
    JINGLE.tap(btn.r[0] + btn.r[2] / 2, btn.r[1] + btn.r[3] / 2);
    return { rank: r, after: S.style.rank, combo: S.style.combo, hint: S.hint && S.hint.h, hints: S.hints };
  });
  console.log('hint', JSON.stringify(before));
  await pg.waitForTimeout(350); await shot('h1_hint');
  await pg.waitForTimeout(500); await shot('h2_hint_arrow');
  // follow the hint
  const followed = await pg.evaluate(() => {
    const { S } = JINGLE, g = S.game, h = S.hint.h;
    const movesBefore = g.moves;
    if (h.stock) JINGLE.tapStock();
    else { const p = JINGLE.targetFor(h.from, h.index); JINGLE.tap(p.x + JINGLE.L.cw / 2, p.y + 6); }
    return { moved: g.moves > movesBefore, cleared: !S.hint };
  });
  console.log('followed', JSON.stringify(followed));
  await pg.waitForTimeout(600); await shot('h3_after');
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
