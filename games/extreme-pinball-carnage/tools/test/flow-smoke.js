// Plays Extreme Pinball Carnage in headless Chromium and saves screenshots to <folder>.
//   node tools/test/flow-smoke.js /tmp/pinball-shots
// Covers: how-to-play card, plunger pull by touch drag, launch, both flippers held with two
// fingers at once (multi-touch), play in the Crypt, drains (skipping the upgrade shop), game over,
// pause menu, and a 16:9 phone. (Not run in this cloud computer, which has no Chromium; see render-smoke.js.)
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const out = process.argv[2] || '/tmp/pinball-shots';
fs.mkdirSync(out, { recursive: true });
const url = 'file://' + path.join(__dirname, '..', '..', 'www', 'index.html');
let fails = 0;
const check = (name, ok, info = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name + (info ? '  (' + info + ')' : '')); if (!ok) fails++; };

(async () => {
  const browser = await chromium.launch();
  for (const [label, vp] of [['tall', { width: 393, height: 852 }], ['wide', { width: 360, height: 640 }]]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(url);
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(out, label + '-1-start.png') });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, i) => ({ x: p[0], y: p[1], id: i })) });

    // pull the plunger down with a finger on the right half, then let go
    const W = vp.width, H = vp.height;
    await touch('touchStart', [[W * 0.8, H * 0.5]]);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', [[W * 0.8, H * 0.5 + i * H * 0.035]]); await page.waitForTimeout(16); }
    const pull = await page.evaluate(() => PINBALL.game.world.plunger.pull);
    check(label + ': dragging down pulls the plunger', pull > 0.9, 'pull ' + pull.toFixed(2));
    await page.screenshot({ path: path.join(out, label + '-2-pulling.png') });
    await touch('touchEnd', []);
    await page.waitForTimeout(500);
    const st = await page.evaluate(() => ({ state: PINBALL.game.state, y: PINBALL.game.ball.y }));
    check(label + ': letting go launches the ball', st.state === 'play' && st.y < 2600, 'ball y ' + st.y.toFixed(0));
    await page.screenshot({ path: path.join(out, label + '-3-in-play.png') });

    // two fingers: both flippers up at once
    await page.evaluate(() => PINBALL.pause(true)); await page.evaluate(() => PINBALL.pause(false));
    await touch('touchStart', [[W * 0.2, H * 0.85], [W * 0.8, H * 0.85]]);
    await page.waitForTimeout(120);
    const held = await page.evaluate(() => PINBALL.game.world.flippers.map(f => f.held));
    check(label + ': two fingers hold both flippers up', held.every(Boolean), JSON.stringify(held));
    await page.screenshot({ path: path.join(out, label + '-4-both-flippers.png') });
    await touch('touchEnd', []);
    await page.waitForTimeout(80);
    const released = await page.evaluate(() => PINBALL.game.world.flippers.map(f => f.held));
    check(label + ': lifting the fingers drops both flippers', released.every(v => !v));

    // touch high up the screen still works the flipper (zones cover the whole screen)
    await touch('touchStart', [[W * 0.2, H * 0.3]]); await page.waitForTimeout(30);
    const high = await page.evaluate(() => PINBALL.game.flip.L[0].held);
    check(label + ': a touch near the top of the left half still raises the left flipper', high);
    await touch('touchEnd', []);

    // play a while with the robot, to hit things
    await page.evaluate(() => {
      const g = PINBALL.game;
      for (let i = 0; i < 60 * 20 && g.state !== 'over'; i++) {
        const b = g.ball;
        if (g.ballWaiting()) { PINBALL.pull(0.9); PINBALL.step(1 / 60, 10); PINBALL.release(); }
        PINBALL.hold('L', b.alive && b.y > 700 && b.x < 255 && b.vy > -50);
        PINBALL.hold('R', b.alive && b.y > 700 && b.x > 255 && b.x < 470 && b.vy > -50);
        PINBALL.step(1 / 60, 1);
      }
    });
    await page.screenshot({ path: path.join(out, label + '-5-after-play.png') });
    // drain the rest: force game over
    await page.evaluate(() => {
      const g = PINBALL.game; PINBALL.hold('L', false); PINBALL.hold('R', false);
      for (let i = 0; i < 6000 && g.state !== 'over'; i++) {
        if (g.state === 'shop') { PINBALL.skipShop(); continue; }
        g.ballSaveUntil = 0;
        if (g.ballWaiting()) { PINBALL.pull(0.9); PINBALL.step(1 / 60, 5); PINBALL.release(); }
        if (g.ball && g.ball.alive && g.state === 'play' && g.ball.y < 2770) { g.ball.x = 255; g.ball.y = 2820; g.ball.vy = 500; }
        PINBALL.step(1 / 60, 1);
      }
    });
    await page.waitForTimeout(1200);
    const over = await page.evaluate(() => PINBALL.game.state);
    check(label + ': three drained balls end the game', over === 'over');
    await page.screenshot({ path: path.join(out, label + '-6-game-over.png') });
    await touch('touchStart', [[W * 0.5, H * 0.5]]); await touch('touchEnd', []);
    await page.waitForTimeout(200);
    const again = await page.evaluate(() => ({ s: PINBALL.game.state, sc: PINBALL.game.score }));
    check(label + ': a tap after game over starts a new game', again.s === 'play' && again.sc === 0);

    // pause menu
    await page.evaluate(() => PINBALL.pause(true));
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(out, label + '-7-paused.png') });
    await page.evaluate(() => PINBALL.pause(false));

    check(label + ': no errors in the page', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? `${fails} failed` : 'all ok');
  process.exit(fails ? 1 : 0);
})();
