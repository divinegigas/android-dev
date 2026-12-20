// Draws Extreme Pinball Carnage frames without a browser, for screenshots when headless
// Chromium isn't available. Uses @napi-rs/canvas behind a tiny fake page.
//   NODE_PATH=/opt/node-tools/node_modules node tools/test/render-smoke.js /tmp/pinball-shots
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createCanvas, GlobalFonts, Image } = require('@napi-rs/canvas');

const out = process.argv[2] || '/tmp/pinball-shots';
fs.mkdirSync(out, { recursive: true });
const www = path.join(__dirname, '..', '..', 'www');
for (const f of ['Creepster.woff2', 'Oswald.woff2']) {
  try { GlobalFonts.registerFromPath(path.join(www, 'fonts', f), f === 'Oswald.woff2' ? 'Oswald' : 'Creepster'); } catch (e) { console.log('font', f, e.message); }
}

function run(label, cssW, cssH, script) {
  const dpr = 2;
  const main = createCanvas(cssW * dpr, cssH * dpr);
  main.style = {};
  const listeners = {};
  main.addEventListener = (t, fn) => { listeners[t] = fn; };
  main.setPointerCapture = () => {};
  let raf = null;
  const ctxObj = {
    console, Math, JSON, Map, Set, Number, Object, Array, String, Promise,
    performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem: () => {} },
    navigator: { vibrate: () => true },
    requestAnimationFrame: (fn) => { raf = fn; },
    // images load straight from the www folder
    Image,   // loads paths relative to www/ (we chdir there below)
  };
  ctxObj.window = Object.assign(ctxObj, { innerWidth: cssW, innerHeight: cssH, devicePixelRatio: dpr, addEventListener: () => {} });
  ctxObj.document = {
    getElementById: () => main,
    createElement: () => createCanvas(1, 1),
    addEventListener: () => {},
    hidden: false,
  };
  vm.createContext(ctxObj);
  for (const f of ['physics.js', 'table-graveyard.js', 'game.js', 'art/graveyard/sprites.js', 'audio.js', 'art.js']) {
    vm.runInContext(fs.readFileSync(path.join(www, f), 'utf8'), ctxObj, { filename: f });
  }
  // the scripts' top-level consts aren't on the context object; reach the hook through window
  const P = ctxObj.PINBALL;
  return new Promise(res => setTimeout(() => {
  if (!P.ready()) console.log('  sheets did not load');
  const shot = (name) => fs.writeFileSync(path.join(out, `${label}-${name}.png`), main.toBuffer('image/png'));
  const ev = (type, x, y, id = 1) => listeners[type]({ clientX: x, clientY: y, pointerId: id, timeStamp: Date.now(), preventDefault() {} });
  script(P, shot, ev, cssW, cssH);
  res();
  }, 300));
}

const script = (P, shot, ev, W, H) => {
  const g = P.game;
  const Y = (zi) => g.zones[zi].y0;                     // a zone's top on the tall table
  const put = (x, y, vx = 0, vy = 0) => { const b = g.ball; b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.heldBy = null; };
  P.step(1 / 60, 30); shot('1-start');
  ev('pointerdown', W * 0.8, H * 0.5);
  ev('pointermove', W * 0.8, H * 0.65);
  P.step(1 / 60, 20); shot('2-pulling');
  ev('pointerup', W * 0.8, H * 0.65);
  P.step(1 / 60, 22); shot('3-launched');
  P.step(1 / 60, 22); shot('4-in-the-chapel');
  const robot = (frames, shotAt, name) => {
    for (let i = 0; i < frames && g.state !== 'over'; i++) {
      if (g.state === 'shop') return;
      const b = g.ball;
      if (g.ballWaiting()) { P.pull(0.85); P.step(1 / 60, 10); P.release(); }
      const ly = b ? b.y - Y(g.zone) : 0;
      P.hold('L', !!b && b.alive && ((ly > 700 && ly < 840 && b.x < 255) || (g.zone === 0 && b.x > 92 && b.x < 150 && ly > 290 && ly < 350)) && b.vy > 30);
      P.hold('R', !!b && b.alive && ((ly > 700 && ly < 840 && b.x > 255 && b.x < 470) || (g.zone === 1 && b.x > 300 && b.x < 390 && ly > 200 && ly < 270)) && b.vy > 30);
      P.step(1 / 60, 1);
      if (i === shotAt) shot(name);
    }
  };
  robot(200, 150, '5-chapel-play');
  // drop the ball through the Chapel's flippers: the view follows it down to the Crypt
  put(255, Y(1) + 850, 0, 300); P.step(1 / 60, 10); shot('6-falling'); P.step(1 / 60, 30);
  robot(200, 120, '7-crypt-play');
  // a ball in the left chute, then a nudge (a thumb flick on the left half) saves it
  P.hold('L', false); P.hold('R', false);
  put(32, Y(0) + 540, 0, 200); P.step(1 / 60, 10); shot('8-in-the-chute');
  // hold the left flipper and press the TILT button on the apron
  P.hold('L', true);
  const tb = P.tiltButton(), dpr = 2;      // the button rect is in canvas pixels (this harness draws at 2x)
  ev('pointerdown', (tb.x + tb.w / 2) / dpr, (tb.y + tb.h / 2) / dpr, 7); P.step(1 / 60, 1);
  ev('pointerup', (tb.x + tb.w / 2) / dpr, (tb.y + tb.h / 2) / dpr, 7);
  P.step(1 / 60, 12); shot('9-nudged-back');
  P.hold('L', false);
  P.step(1 / 60, 30);
  // three quick nudges: the tilt warning
  g.nudges = []; for (let k = 0; k < 3; k++) { g.lastNudge = -9; P.nudge(1); P.step(1 / 60, 3); }
  P.step(1 / 60, 10); shot('10-tilt-warning');
  g.nudges = []; g.lastNudge = -9;
  // up into the Bell Tower
  put(255, Y(2) + 700, 0, -1300); P.step(1 / 60, 50); shot('11-tower');
  robot(240, 160, '12-tower-play');
  // lose balls until the shop opens, then show it
  const drainAll = (until) => {
    for (let i = 0; i < 6000 && !until(); i++) {
      if (g.state === 'shop' && until !== shopOpen) { P.skipShop(); continue; }
      if (g.ballWaiting()) { P.pull(0.9); P.step(1 / 60, 5); P.release(); }
      if (g.ball && g.ball.alive && g.state === 'play' && g.ball.y < Y(0) + 850) put(255, Y(0) + 900, 0, 500);
      g.ballSaveUntil = 0;
      P.step(1 / 60, 1);
    }
  };
  const shopOpen = () => g.state === 'shop' || g.state === 'over';
  drainAll(shopOpen);
  g.souls = 15; P.step(1 / 60, 1); shot('13-shop');
  P.buy(0); P.step(1 / 60, 30);
  drainAll(() => g.state === 'over');
  P.step(1 / 60, 70); console.log('  state', g.state, 'ball', g.ballNum, 'score', g.score); shot('14-game-over');
  P.pause(true); P.step(1 / 60, 1); shot('15-paused');
};
process.chdir(www);
(async () => {
  await run('tall', 393, 852, script);
  await run('wide', 360, 640, script);
  console.log('saved to', out);
})();
