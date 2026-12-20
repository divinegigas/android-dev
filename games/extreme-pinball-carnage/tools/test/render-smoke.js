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
  const ev = (type, x, y, id = 1) => listeners[type]({ clientX: x, clientY: y, pointerId: id, preventDefault() {} });
  script(P, shot, ev, cssW, cssH);
  res();
  }, 300));
}

const script = (P, shot, ev, W, H) => {
  const g = P.game;
  P.step(1 / 60, 30); shot('1-start');
  ev('pointerdown', W * 0.8, H * 0.5);
  ev('pointermove', W * 0.8, H * 0.65);
  P.step(1 / 60, 20); shot('2-pulling');
  ev('pointerup', W * 0.8, H * 0.65);
  P.step(1 / 60, 25); shot('3-launched');
  const robot = (frames, shotAt, name) => {
    for (let i = 0; i < frames && g.state !== 'over'; i++) {
      if (g.state === 'shop') return;
      const b = g.ball;
      if (g.ballWaiting()) { P.pull(0.85); P.step(1 / 60, 10); P.release(); }
      P.hold('L', !!b && b.alive && ((b.y > 700 && b.x < 255) || (b.x < 90 && b.y > 420 && b.y < 500)) && b.vy > 30);
      P.hold('R', !!b && b.alive && b.y > 700 && b.x > 255 && b.x < 470 && b.vy > 30);
      P.step(1 / 60, 1);
      if (i === shotAt) shot(name);
    }
  };
  robot(240, 200, '4-crypt-play');
  // open the Crypt gate and send the ball up through it
  const climb = () => { const z = g.zones[g.zone]; z.rampOpen = true; z.gates.forEach(q => { q.off = true; }); g.ball.x = 255; g.ball.y = 230; g.ball.vx = 0; g.ball.vy = -900; g.ball.heldBy = null; };
  climb(); P.step(1 / 60, 8); P.step(1 / 60, 14); shot('5-scrolling-up');
  P.step(1 / 60, 40); shot('6-chapel');
  robot(200, 150, '7-chapel-play');
  if (g.zone === 1) { climb(); P.step(1 / 60, 60); shot('8-tower'); robot(240, 160, '9-tower-play'); }
  // lose balls until the shop opens, then show it
  for (let i = 0; i < 4000 && g.state !== 'shop' && g.state !== 'over'; i++) {
    if (g.ballWaiting()) { P.pull(0.9); P.step(1 / 60, 5); P.release(); }
    if (g.ball && g.ball.alive && g.state === 'play' && g.ball.y < 850) { g.ball.x = 255; g.ball.y = 900; g.ball.vy = 500; g.ball.heldBy = null; }
    g.ballSaveUntil = 0;
    P.step(1 / 60, 1);
  }
  g.souls = 15; P.step(1 / 60, 1); shot('10-shop');
  P.buy(0); P.step(1 / 60, 30);
  for (let i = 0; i < 6000 && g.state !== 'over'; i++) {
    if (g.state === 'shop') { P.skipShop(); continue; }
    if (g.ballWaiting()) { P.pull(0.9); P.step(1 / 60, 5); P.release(); }
    if (g.ball && g.ball.alive && g.state === 'play' && g.ball.y < 850) { g.ball.x = 255; g.ball.y = 900; g.ball.vy = 500; g.ball.heldBy = null; }
    g.ballSaveUntil = 0;
    P.step(1 / 60, 1);
  }
  P.step(1 / 60, 70); console.log('  state', g.state, 'ball', g.ballNum, 'score', g.score); shot('11-game-over');
  P.pause(true); P.step(1 / 60, 1); shot('12-paused');
};
process.chdir(www);
(async () => {
  await run('tall', 393, 852, script);
  await run('wide', 360, 640, script);
  console.log('saved to', out);
})();
