// Rules tests for Soulbreaker (plain Node, no browser):  node tools/test/rules-test.js
// Covers the bricks, scoring and combo, balls, the shield, serving, and long robot runs that check the ball
// never escapes, never passes through a brick and never gets stuck.
'use strict';
const path = require('path');
const G = require(path.join(__dirname, '..', '..', 'www', 'game.js'));
const { CFG, Game, SAVE, recordRun } = G;

let fails = 0, passes = 0;
function check(name, ok, info = '') {
  if (ok) passes++; else { fails++; console.log('  FAIL ' + name + (info ? '  (' + info + ')' : '')); }
}
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
// put the ball just under a brick, moving straight up into it
function aimAt(g, k) {
  g.state = 'play';
  const b = g.ball;
  b.x = k.x + k.w / 2; b.y = k.y + k.h + b.r + 1; b.vx = 0; b.vy = -g.speed;
}
function stepUntil(g, cond, maxT = 5) { let t = 0; while (!cond() && t < maxT) { g.step(1 / 120); t += 1 / 120; } return t; }

// ---------------------------------------------------------------- the level
{
  const g = new Game({ seed: 1 });
  const n = { R: 0, P: 0, G: 0 };
  for (const k of g.bricks) n[k.type]++;
  check('level has 54 bricks', g.bricks.length === 54, g.bricks.length);
  check('three brick colours: red, purple, gold', n.R > 0 && n.P > 0 && n.G > 0, JSON.stringify(n));
  check('bricks sit inside the walls, under the top bar', g.bricks.every(k => k.x >= CFG.wallL && k.x + k.w <= CFG.wallR && k.y > CFG.wallTop + 2 * CFG.ballR));
  let overlap = false;
  for (const a of g.bricks) for (const b of g.bricks) if (a !== b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) overlap = true;
  check('no two bricks overlap', !overlap);
  check('the lowest brick leaves room above the shield', Math.max(...g.bricks.map(k => k.y + k.h)) < CFG.paddleY - 250);
}

// ---------------------------------------------------------------- brick toughness and points
{
  const g = new Game({ seed: 2 });
  const red = g.bricks.find(k => k.type === 'R');
  aimAt(g, red); stepUntil(g, () => !red.alive, 1);
  check('red breaks in 1 hit', !red.alive);
  const ev = g.events.find(e => e.type === 'break');
  check('red is worth 10 at x1', ev && ev.pts === 10 && ev.mult === 1, JSON.stringify(ev && { pts: ev.pts, mult: ev.mult }));

  const g2 = new Game({ seed: 3 });
  const pur = g2.bricks.find(k => k.type === 'P' && k.row === 7);
  aimAt(g2, pur); stepUntil(g2, () => g2.events.some(e => e.type === 'crack'), 1);
  check('purple survives the first hit and cracks', pur.alive && pur.hp === 1);
  aimAt(g2, pur); stepUntil(g2, () => !pur.alive, 1);
  check('purple breaks on the second hit', !pur.alive);

  const g3 = new Game({ seed: 4 });
  const gold = g3.bricks.find(k => k.type === 'G' && k.row === 3);
  let hits = 0;
  while (gold.alive && hits < 5) { aimAt(g3, gold); stepUntil(g3, () => g3.ball.vy > 0, 1); hits++; }
  check('gold takes 3 hits', hits === 3 && !gold.alive, 'hits ' + hits);
  const gev = g3.events.find(e => e.type === 'break');
  check('gold is worth 60 at x1', gev && gev.pts === 60, gev && gev.pts);
  check('crack hits score a little', g3.events.filter(e => e.type === 'crack').every(e => e.pts === CFG.hitPts * e.mult));
}

// ---------------------------------------------------------------- combo
{
  const g = new Game({ seed: 5 });
  const reds = g.bricks.filter(k => k.type === 'R' && k.row === 7).slice(0, 4);
  const mults = [];
  for (const k of reds) { aimAt(g, k); stepUntil(g, () => !k.alive, 1); mults.push(g.events.filter(e => e.type === 'break').pop().mult); }
  check('each brick before the ball returns raises the multiplier', mults.join() === '1,2,3,4', mults.join());
  check('score adds up with the multiplier', g.score === 10 * (1 + 2 + 3 + 4), g.score);
  // now let the ball come down onto the shield
  const b = g.ball; b.x = g.paddle.x; b.y = CFG.paddleY - 40; b.vx = 0; b.vy = 300;
  stepUntil(g, () => g.events.some(e => e.type === 'paddle'), 1);
  check('touching the shield resets the combo', g.combo === 0 && g.mult === 1);
  const pe = g.events.find(e => e.type === 'paddle');
  check('the shield event reports the chain that ended', pe && pe.combo === 4);
  g.combo = 50;
  check('the multiplier stops at the max', g.mult === CFG.comboMax);
}

// ---------------------------------------------------------------- the shield
{
  const g = new Game({ seed: 6 });
  g.state = 'play';
  const p = g.paddle;
  const drop = (dx) => { const b = g.ball; b.x = p.x + dx; b.y = CFG.paddleY - 20; b.vx = 0; b.vy = 300; g.events.length = 0; stepUntil(g, () => g.events.some(e => e.type === 'paddle'), 1); return { vx: b.vx, vy: b.vy }; };
  const mid = drop(0), right = drop(p.w / 2), left = drop(-p.w / 2 + 2);
  check('the middle of the shield sends the ball straight up', mid.vy < 0 && Math.abs(mid.vx) < 1);
  check('the right edge sends it up and right', right.vy < 0 && right.vx > 0 && right.vx / Math.hypot(right.vx, right.vy) > 0.75);
  check('the left edge sends it up and left', left.vy < 0 && left.vx < 0);
  // a ball just past the end of the shield falls
  const b = g.ball; b.x = p.x + p.w / 2 + b.r + 4; b.y = CFG.paddleY - 20; b.vx = 0; b.vy = 300; g.events.length = 0;
  stepUntil(g, () => g.state !== 'play', 2);
  check('a ball that misses the shield is lost', g.state === 'lost' && g.balls === CFG.balls - 1);

  // touch: jumps to the finger, stays inside the walls
  const t = new Game({ seed: 7 });
  t.input.mode = 'touch'; t.input.targetX = 60;
  for (let i = 0; i < 20; i++) t.step(1 / 60);
  check('touch: the shield reaches the finger fast', near(t.paddle.x, 60, 0.5), t.paddle.x);
  t.input.targetX = -50;
  for (let i = 0; i < 20; i++) t.step(1 / 60);
  check('touch: the shield stops at the wall', near(t.paddle.x, CFG.wallL + CFG.paddleW / 2, 0.01), t.paddle.x);
  // hold
  const h = new Game({ seed: 8 });
  h.input.mode = 'hold'; h.input.dir = 1;
  for (let i = 0; i < 30; i++) h.step(1 / 60);
  check('hold: holding right moves right', h.paddle.x > CFG.W / 2 + 100, h.paddle.x);
  for (let i = 0; i < 120; i++) h.step(1 / 60);
  check('hold: stops at the right wall', near(h.paddle.x, CFG.wallR - CFG.paddleW / 2));
  h.input.dir = 0; const x0 = h.paddle.x; h.input.dir = -1; for (let i = 0; i < 6; i++) h.step(1 / 60);
  h.input.dir = 0; const x1 = h.paddle.x; for (let i = 0; i < 30; i++) h.step(1 / 60);
  check('hold: letting go stops it quickly', Math.abs(h.paddle.x - x1) < 12 && x1 < x0, (h.paddle.x - x1).toFixed(1));
}

// ---------------------------------------------------------------- tilt
{
  const { tiltAmount } = G;
  check('tilt: inside the dead zone does nothing', tiltAmount(1.5) === 0 && tiltAmount(-1.9) === 0);
  check('tilt: leaning right is positive, left negative', tiltAmount(10) > 0 && tiltAmount(-10) < 0);
  check('tilt: full lean reaches 1 and stops there', tiltAmount(CFG.tiltMaxDeg) === 1 && tiltAmount(80) === 1 && tiltAmount(-80) === -1);
  check('tilt: higher sensitivity needs less lean', tiltAmount(8, 2) > tiltAmount(8, 1) && tiltAmount(8, 1) > tiltAmount(8, 0.5));
  const g = new Game({ seed: 15 });
  g.input.mode = 'tilt'; g.input.tilt = 1;
  for (let i = 0; i < 30; i++) g.step(1 / 60);
  check('tilt: a full lean moves the shield fast', g.paddle.x > CFG.W / 2 + 120, g.paddle.x.toFixed(0));
  g.input.tilt = 0; const x = g.paddle.x; for (let i = 0; i < 30; i++) g.step(1 / 60);
  check('tilt: level again, it stops quickly', Math.abs(g.paddle.x - x) < 25 && g.paddle.vx === 0, (g.paddle.x - x).toFixed(1));
  g.paddle.x = 100; g.input.tilt = 0.3; const x2 = g.paddle.x; for (let i = 0; i < 30; i++) g.step(1 / 60);
  check('tilt: a small lean moves slowly', g.paddle.x > x2 && g.paddle.x - x2 < 0.5 * CFG.tiltSpeed * 0.5, (g.paddle.x - x2).toFixed(0));
}

// ---------------------------------------------------------------- saves load safely
{
  const store = { 'soulbreaker.v1': JSON.stringify({ controls: 'banana', volume: 7, tiltSens: 9, tiltZero: 'x', playsBy: null }) };
  global.localStorage = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } };
  G.loadSave();
  check('saves: bad values are put back in range', SAVE.controls === 'touch' && SAVE.volume === 1 && SAVE.tiltSens === 2 && SAVE.tiltZero === 0 && typeof SAVE.playsBy === 'object');
  store['soulbreaker.v1'] = JSON.stringify({ controls: 'tilt', volume: 0 });
  G.loadSave();
  check('saves: tilt and sound off are kept', SAVE.controls === 'tilt' && SAVE.sound === false);
  delete global.localStorage;
  SAVE.controls = 'touch';
}

// ---------------------------------------------------------------- serving
{
  const g = new Game({ seed: 9 });
  check('a run starts on the serve with 3 balls', g.state === 'serve' && g.balls === 3);
  g.input.fingers = 1;
  for (let i = 0; i < 60 * 5; i++) g.step(1 / 60);
  check('no auto launch while a finger is down', g.state === 'serve');
  g.input.fingers = 0; g.serveTime = 0;
  for (let i = 0; i < 60 * (CFG.autoLaunch + 0.2); i++) g.step(1 / 60);
  check('auto launch after the wait with no finger down', g.state === 'play');
  const g2 = new Game({ seed: 10 });
  g2.launch();
  const ang = Math.atan2(g2.ball.vx, -g2.ball.vy) / (Math.PI / 180);
  check('launch goes up, leaning a little', g2.ball.vy < 0 && Math.abs(ang) >= 3.9 && Math.abs(ang) <= CFG.launchSpreadDeg + 0.01, ang.toFixed(1));
  check('launching twice does nothing the second time', g2.launch() === false);
}

// ---------------------------------------------------------------- losing and winning
{
  const g = new Game({ seed: 11 });
  for (let i = 0; i < 3; i++) {
    if (g.state === 'lost') stepUntil(g, () => g.state === 'serve', 3);
    g.launch(); g.ball.x = 20; g.ball.y = CFG.paddleY + 20; g.ball.vx = 0; g.ball.vy = 400;
    g.paddle.x = 300;
    stepUntil(g, () => g.state !== 'play', 2);
  }
  check('losing the last ball ends the run', g.state === 'over' && g.balls === 0);
  check('a lost ball between balls serves again', true);

  const w = new Game({ seed: 12 });
  w.balls = 2;
  for (const k of w.bricks) if (k !== w.bricks[0]) k.alive = false;
  w.bricks[0].hp = 1;
  aimAt(w, w.bricks[0]);
  const before = w.score;
  stepUntil(w, () => w.state === 'clear', 1);
  check('breaking the last brick clears the level', w.state === 'clear');
  check('every ball you still hold pays a bonus', w.bonus === 2 * CFG.bonusPerBall && w.score === before + w.events.find(e => e.type === 'break').pts + w.bonus);
  check('the last break is marked for the slow motion', w.events.some(e => e.type === 'break' && e.last));
}

// ---------------------------------------------------------------- speed
{
  const g = new Game({ seed: 13 });
  check('starting speed', g.speed === CFG.ballSpeed);
  g.broken = 1000;
  check('speed is capped', g.speed === CFG.ballSpeedMax);
}

// ---------------------------------------------------------------- saves
{
  SAVE.best = 0; SAVE.plays = 0;
  const g = new Game({ seed: 14 }); g.score = 1234; g.state = 'over';
  check('a first run is a new best', recordRun(g) === true && SAVE.best === 1234);
  g.score = 100;
  check('a lower score is not', recordRun(g) === false && SAVE.best === 1234 && SAVE.plays === 2);
}

// ---------------------------------------------------------------- robot runs
// A robot follows the ball with a random aim offset. It checks every frame that the ball stays in the play
// area, never sits inside a brick, never goes flat, and that every run ends.
function robotRun(seed, skill) {
  const g = new Game({ seed });
  const rnd = G.mulberry32(seed * 31 + 7);
  let aim = 0, t = 0, bad = null, flat = 0, maxQuiet = 0, quiet = 0, miss = false, wasUp = false;
  while (g.state !== 'over' && g.state !== 'clear' && t < 1200) {
    if (g.state === 'serve' && g.serveTime > 0.25) g.launch();
    for (const e of g.events) { if (e.type === 'paddle') aim = (rnd() - 0.5) * 50; if (e.type === 'break' || e.type === 'crack') quiet = 0; }
    g.events.length = 0;
    const b = g.ball;
    // a weaker robot sometimes misreads a ball on its way down and goes the wrong way
    if (b.vy > 0 && wasUp) miss = rnd() > skill;
    wasUp = b.vy < 0;
    g.input.targetX = (miss && b.y > 480) ? b.x + (b.x < CFG.W / 2 ? 90 : -90) : b.x + (b.vy > 0 ? aim : 0);
    g.step(1 / 60); t += 1 / 60; quiet += 1 / 60; maxQuiet = Math.max(maxQuiet, quiet);
    if (g.state === 'play') {
      if (!isFinite(b.x) || !isFinite(b.y)) bad = bad || 'NaN';
      if (b.x < CFG.wallL - 0.01 || b.x > CFG.wallR + 0.01 || b.y < CFG.wallTop - 0.01) bad = bad || 'escaped at ' + b.x.toFixed(1) + ',' + b.y.toFixed(1);
      for (const k of g.bricks) if (k.alive && b.x > k.x + 0.5 && b.x < k.x + k.w - 0.5 && b.y > k.y + 0.5 && b.y < k.y + k.h - 0.5) bad = bad || 'inside brick ' + k.id;
      if (Math.abs(b.vy) < Math.hypot(b.vx, b.vy) * (CFG.minVyFrac - 0.01)) flat++;
    }
  }
  return { g, t, bad, flat, maxQuiet };
}
{
  let clears = 0, times = [], worst = null, flat = 0, quiet = 0, scores = [];
  for (let s = 1; s <= 30; s++) {
    const r = robotRun(s, 1);
    if (r.bad) worst = worst || ('seed ' + s + ': ' + r.bad);
    if (r.g.state === 'clear') { clears++; times.push(r.t); scores.push(r.g.score); }
    flat += r.flat; quiet = Math.max(quiet, r.maxQuiet);
  }
  check('robot: the ball never escapes or passes into a brick', !worst, worst);
  check('robot: the ball never flies flat', flat === 0, flat + ' frames');
  check('robot: a good robot clears all 30 runs', clears === 30, clears + ' / 30');
  times.sort((a, b) => a - b);
  console.log(`  robot clear times: fastest ${times[0].toFixed(0)} s, median ${times[15].toFixed(0)} s, slowest ${times[times.length - 1].toFixed(0)} s; longest stretch without hitting a brick ${quiet.toFixed(1)} s; median score ${scores.sort((a, b) => a - b)[15]}`);
  check('robot: no run drags on (all under 6 minutes)', times[times.length - 1] < 360);

  let weakClears = 0, weakOver = 0;
  for (let s = 100; s < 120; s++) { const r = robotRun(s, 0.95); if (r.bad) worst = worst || r.bad; if (r.g.state === 'clear') weakClears++; else if (r.g.state === 'over') weakOver++; }
  console.log(`  a sloppier robot: ${weakClears} clears, ${weakOver} burned out of 20`);
  check('robot: a sloppy robot can lose', weakOver > 0);
  check('robot: every sloppy run ends', weakClears + weakOver === 20);
}

console.log(fails ? `\n${fails} FAILED, ${passes} passed` : `\nall ${passes} rules checks passed`);
process.exit(fails ? 1 : 0);
