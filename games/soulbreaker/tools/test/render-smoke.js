// Plays Soulbreaker without a browser and saves screenshots to <folder>, using @napi-rs/canvas behind a tiny
// fake page (this cloud computer has no Chromium). It drives the real art.js through the same pointer events a
// finger sends, and checks the controls, the screens and a full run.
//   NODE_PATH=/opt/node-tools/node_modules node tools/test/render-smoke.js /tmp/soulbreaker-shots
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');

const out = process.argv[2] || '/tmp/soulbreaker-shots';
fs.mkdirSync(out, { recursive: true });
const www = path.join(__dirname, '..', '..', 'www');
GlobalFonts.registerFromPath(path.join(www, 'fonts', 'NewRocker-Regular.woff2'), 'New Rocker');
GlobalFonts.registerFromPath(path.join(www, 'fonts', 'Cinzel.woff2'), 'Cinzel');
GlobalFonts.registerFromPath(path.join(www, 'fonts', 'Oswald.woff2'), 'Oswald');

let fails = 0;
const check = (name, ok, info = '') => { console.log((ok ? '  ok   ' : '  FAIL ') + name + (info ? '  (' + info + ')' : '')); if (!ok) fails++; };

function load(cssW, cssH, store) {
  const dpr = 2;
  const main = createCanvas(cssW * dpr, cssH * dpr);
  main.style = {};
  const canvasL = {}, winL = {};
  main.addEventListener = (t, fn) => { canvasL[t] = fn; };
  main.setPointerCapture = () => {};
  const errors = [];
  const ctxObj = {
    console, Math, JSON, Map, Set, Number, Object, Array, String, Promise, Float32Array, Date,
    performance: { now: () => 0 },
    localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    navigator: { vibrate: () => true },
    requestAnimationFrame: () => {},
    getComputedStyle: () => ({ getPropertyValue: () => '0px' }),
  };
  ctxObj.window = Object.assign(ctxObj, { innerWidth: cssW, innerHeight: cssH, devicePixelRatio: dpr, addEventListener: (t, fn) => { winL[t] = fn; } });
  ctxObj.document = {
    getElementById: () => main, createElement: () => createCanvas(1, 1), addEventListener: () => {}, hidden: false, documentElement: {},
  };
  vm.createContext(ctxObj);
  for (const f of ['game.js', 'audio.js', 'art.js']) {
    try { vm.runInContext(fs.readFileSync(path.join(www, f), 'utf8'), ctxObj, { filename: f }); } catch (e) { errors.push(f + ': ' + e.stack); }
  }
  const P = ctxObj.SOULBREAKER;
  const shot = (label, name) => (ctxObj.SOULBREAKER.draw(), fs.writeFileSync(path.join(out, `${label}-${name}.png`), main.toBuffer('image/png')));
  // a finger (or mouse) at CSS pixel x, y
  const ev = (type, x, y, id = 1, pointerType = 'touch') => canvasL[type]({ clientX: x, clientY: y, pointerId: id, pointerType, preventDefault() {} });
  const key = (type, k) => winL[type]({ key: k, preventDefault() {} });
  return { P, shot, ev, key, errors, ctxObj };
}

// tap a button by its id, through real pointer events at its centre
function tap(T, id) {
  const b = T.P.buttons.find(b => b.id === id);
  if (!b) return false;
  const [x, y] = T.P.toScreen(b.x + b.w / 2, b.y + b.h / 2);
  T.ev('pointerdown', x, y); T.ev('pointerup', x, y);
  T.P.step(1 / 60, 1);
  return true;
}

// a robot that plays with a finger: follows the ball, aiming a little off centre
function robotPlay(T, seconds, opts = {}) {
  const P = T.P;
  let off = 0, down = false;
  const rnd = (() => { let a = 99; return () => (a = (a * 16807) % 2147483647) / 2147483647; })();
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) {
    const g = P.game;
    if (P.screen !== 'play') break;
    if (g.state === 'serve') {
      if (!down) { const [x, y] = P.toScreen(g.paddle.x, 600); T.ev('pointerdown', x, y); down = true; }
      else { const [x, y] = P.toScreen(g.paddle.x, 600); T.ev('pointerup', x, y); down = false; }
    } else if (g.state === 'play') {
      const b = g.ball;
      if (b.vy < 0 && b.y < 400) off = (rnd() - 0.5) * 44;
      let target = b.x + off;
      if (opts.miss && b.vy > 0 && b.y > 500) target = b.x + (b.x < 180 ? 120 : -120);
      const [x, y] = P.toScreen(target, 600);
      if (!down) { T.ev('pointerdown', x, y); down = true; } else T.ev('pointermove', x, y);
    }
    P.run(1 / 60, 1);
    if (opts.until && opts.until(P)) break;
  }
  if (down) { const [x, y] = P.toScreen(P.game.paddle.x, 600); T.ev('pointerup', x, y); }
}

for (const [label, W, H] of [['tall', 393, 852], ['wide', 360, 640]]) {
  console.log(label + ' (' + W + ' x ' + H + ')');
  const store = {};
  const T = load(W, H, store);
  check(label + ': scripts load without errors', T.errors.length === 0, T.errors.join(' | '));
  if (!T.P) { fails++; continue; }
  const P = T.P;
  P.step(1 / 60, 30);
  T.shot(label, '1-title');
  check(label + ': starts on the title', P.screen === 'title');

  // controls toggle on the title
  tap(T, 'ctl');
  check(label + ': CONTROLS switches to hold', P.game.input.mode === 'hold' && JSON.parse(store['soulbreaker.v1']).controls === 'hold');
  T.shot(label, '2-title-hold');
  tap(T, 'ctl');
  check(label + ': and back to touch', P.game.input.mode === 'touch');

  // play
  tap(T, 'play');
  P.step(1 / 60, 20);
  check(label + ': PLAY starts a run on the serve', P.screen === 'play' && P.game.state === 'serve');
  T.shot(label, '3-serve');

  // touch: the shield jumps to the finger, and lifting the finger launches
  let [x, y] = P.toScreen(80, 560);
  T.ev('pointerdown', x, y); P.step(1 / 60, 15);
  check(label + ': touch: the shield jumps to the finger', Math.abs(P.game.paddle.x - 80) < 2, 'x ' + P.game.paddle.x.toFixed(1));
  check(label + ': the ball rides the shield while the finger is down', P.game.state === 'serve' && Math.abs(P.game.ball.x - P.game.paddle.x) < 0.01);
  [x, y] = P.toScreen(250, 560);
  T.ev('pointermove', x, y); P.step(1 / 60, 15);
  check(label + ': touch: the shield follows a dragged finger', Math.abs(P.game.paddle.x - 250) < 2, 'x ' + P.game.paddle.x.toFixed(1));
  T.ev('pointerup', x, y); P.step(1 / 60, 1);
  check(label + ': lifting the finger launches the ball', P.game.state === 'play' && P.game.ball.vy < 0);
  P.step(1 / 60, 12);
  T.shot(label, '4-launched');

  // the pause button and the pause menu
  {
    const [px, py] = P.toScreen(335, 43);
    T.ev('pointerdown', px, py); T.ev('pointerup', px, py); P.step(1 / 60, 1);
    check(label + ': the pause button pauses', P.screen === 'pause');
    const before = P.game.ball.y; P.step(1 / 60, 30);
    check(label + ': nothing moves while paused', P.game.ball.y === before);
    T.shot(label, '5-pause');
    tap(T, 'ctl');
    check(label + ': CONTROLS in the pause menu switches to hold', P.game.input.mode === 'hold');
    tap(T, 'resume');
    check(label + ': RESUME goes back to play', P.screen === 'play');
  }

  // hold: pressing the left or right side moves that way, both sides stops
  {
    const g = P.game;
    const startX = g.paddle.x;
    let [lx, ly] = P.toScreen(40, 500);
    T.ev('pointerdown', lx, ly, 7); P.step(1 / 60, 12);
    check(label + ': hold: pressing the left side moves left', g.paddle.x < startX - 20, startX.toFixed(0) + ' -> ' + g.paddle.x.toFixed(0));
    const mid = g.paddle.x;
    let [rx, ry] = P.toScreen(320, 500);
    T.ev('pointerdown', rx, ry, 8); P.step(1 / 60, 20);
    check(label + ': hold: both sides at once stops', Math.abs(g.paddle.x - mid) < 12, mid.toFixed(0) + ' -> ' + g.paddle.x.toFixed(0));
    T.ev('pointerup', lx, ly, 7); const m2 = g.paddle.x; P.step(1 / 60, 12);
    check(label + ': hold: only the right side moves right', g.paddle.x > m2 + 20, m2.toFixed(0) + ' -> ' + g.paddle.x.toFixed(0));
    T.ev('pointerup', rx, ry, 8);
    // back to touch for the robot
    P.pause(true); tap(T, 'ctl'); tap(T, 'resume');
    check(label + ': back on touch', g.input.mode === 'touch');
  }

  // keyboard (PC): arrows move, space launches
  {
    const g = P.game; const x0 = g.paddle.x;
    T.key('keydown', 'ArrowRight'); P.step(1 / 60, 10); T.key('keyup', 'ArrowRight');
    check(label + ': the right arrow key moves the shield', g.paddle.x > x0 + 15);
  }

  // play with the robot until a combo shows on the scoreboard
  robotPlay(T, 60, { until: (P) => P.game.mult >= 3 && P.fx.scorePulse > 0.5 });
  T.shot(label, '6-combo');
  check(label + ': bricks break and score climbs', P.game.broken > 0 && P.game.score > 0, 'broken ' + P.game.broken + ', score ' + P.game.score);

  // lose a ball on purpose
  const ballsBefore = P.game.balls;
  robotPlay(T, 40, { miss: true, until: (P) => P.game.state === 'lost' });
  P.step(1 / 60, 10);
  T.shot(label, '7-light-lost');
  check(label + ': missing the ball loses one light', P.game.balls === ballsBefore - 1, ballsBefore + ' -> ' + P.game.balls);
  P.run(1 / 60, 90);
  check(label + ': then a new serve', P.game.state === 'serve');

  // play to the end of the level
  robotPlay(T, 600, { until: (P) => P.screen !== 'play' || (P.game.state === 'clear' && P.fx.slow > 1.2) });
  if (P.game.state === 'clear') T.shot(label, '8-last-brick');
  robotPlay(T, 600, { until: (P) => P.screen !== 'play' });
  P.step(1 / 60, 3);
  check(label + ': the robot clears the level', P.screen === 'clear', 'screen ' + P.screen + ', bricks left ' + P.game.bricksLeft);
  P.step(1 / 60, 25); T.shot(label, '9-clear-banner');
  P.run(1 / 60, 200); T.shot(label, '10-clear-results');
  check(label + ': the score is saved as the best', JSON.parse(store['soulbreaker.v1']).best === P.game.score, 'best ' + JSON.parse(store['soulbreaker.v1']).best);
  check(label + ': results show PLAY AGAIN and MENU', P.buttons.some(b => b.id === 'again') && P.buttons.some(b => b.id === 'menu'));

  // play again, then burn every ball
  tap(T, 'again');
  check(label + ': PLAY AGAIN starts a fresh run', P.screen === 'play' && P.game.balls === 3 && P.game.score === 0);
  robotPlay(T, 300, { miss: true, until: (P) => P.screen !== 'play' });
  P.step(1 / 60, 30); T.shot(label, '11-burned-banner');
  P.run(1 / 60, 200); T.shot(label, '12-burned-results');
  check(label + ': losing every ball ends the run', P.screen === 'over');
  tap(T, 'menu');
  check(label + ': MENU goes back to the title', P.screen === 'title');
  P.step(1 / 60, 10); T.shot(label, '13-title-best');
}

console.log(fails ? `\n${fails} FAILED` : '\nall render checks passed');
process.exit(fails ? 1 : 0);
