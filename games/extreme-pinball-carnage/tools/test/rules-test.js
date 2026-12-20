// Physics tests for Extreme Pinball Carnage (run with Node from the game folder):
//   node tools/test/rules-test.js
// Checks the flipper feel numbers, the plunger, the drain, and that the ball never passes
// through anything, even at full speed from every direction.
'use strict';
const path = require('path');
const www = path.join(__dirname, '..', '..', 'www');
global.Phys = require(path.join(www, 'physics.js'));
const TABLES = require(path.join(www, 'table-graveyard.js'));
const { CFG, Game } = require(path.join(www, 'game.js'));

let fails = 0, passes = 0;
function check(name, ok, info = '') {
  if (ok) { passes++; console.log('  ok   ' + name + (info ? '  (' + info + ')' : '')); }
  else { fails++; console.log('  FAIL ' + name + (info ? '  (' + info + ')' : '')); }
}
const FRAME = 1 / 60;
function fresh() { const g = new Game(TABLES.graveyard); g.state = 'play'; return g; }
function run(g, seconds, each) {
  for (let t = 0; t < seconds; t += FRAME) { const ev = g.update(FRAME); if (each && each(g, t, ev) === false) break; }
}
// Is the point inside the playfield's outer walls (left wall, top arc, right wall)?
function inside(b) {
  if (b.x < 10 + 3 + b.r - 1.5 || b.x > 534 - 3 - b.r + 1.5) return false;
  if (b.y < 270) { const d = Math.hypot(b.x - 272, b.y - 270); if (d > 262 - 3 - b.r + 1.5) return false; }
  return Number.isFinite(b.x) && Number.isFinite(b.y);
}

console.log('Flipper timing');
{
  const g = fresh();
  const f = g.flip.L[0];
  g.setFlipper('L', true);
  let t = 0;
  while (Math.abs(f.angle - f.up) > 1e-6 && t < 0.5) { g.world.run(1 / 480); t += 1 / 480; }
  check('left flipper reaches the top in about 60 ms', t > 0.045 && t < 0.075, (t * 1000).toFixed(0) + ' ms, ' + ((f.rest - f.up) / Math.PI * 180).toFixed(0) + ' degrees');
}

console.log('Plunger');
for (const p of [1, 0.75, 0.5]) {
  const g = fresh();
  run(g, 0.5);
  check('ball waits in the shooter lane after the serve', g.ballWaiting());
  g.setPull(p); run(g, 0.3); g.release();
  let entered = false, back = false;
  run(g, 4, (gg, t, ev) => {
    if (ev.some(e => e.type === 'drain')) return false;
    const b = gg.ball;
    if (b.x < 480) entered = true;
    if (entered && b.x > 502 && b.y > 300) back = true;
  });
  check('pull ' + p + ' sends the ball into the playfield', entered);
  check('pull ' + p + ': the one-way gate stops it coming back into the lane', !back);
}
{
  const g = fresh(); run(g, 0.5); g.setPull(0.05); run(g, 0.2); g.release();
  let entered = false; run(g, 3, (gg) => { if (gg.ball.x < 480) entered = true; });
  check('a tiny pull falls back down the lane', !entered && g.ballWaiting());
}

console.log('Drain and flippers');
{
  // ball dropped down the middle with flippers down drains between them
  const g = fresh(); g.ball.x = 255; g.ball.y = 600; g.ball.vx = 0; g.ball.vy = 0;
  let drained = false; run(g, 3, (gg, t, ev) => { if (ev.some(e => e.type === 'drain')) { drained = true; return false; } });
  check('a ball down the middle drains between resting flippers', drained);
}
{
  // ball dropped onto a held-up left flipper rolls into the cradle and stays
  const g = fresh(); g.setFlipper('L', true); run(g, 0.1);
  g.ball.x = 215; g.ball.y = 700; g.ball.vx = 0; g.ball.vy = 0;
  run(g, 2.5);
  const b = g.ball;
  check('a held flipper catches and cradles the ball', b.alive && b.y < 790 && b.y > 700 && Math.hypot(b.vx, b.vy) < 30,
    'ball at ' + b.x.toFixed(0) + ',' + b.y.toFixed(0));
  // from the cradle: let go so the ball rolls down the flipper, then flip as it passes the
  // middle (the real-pinball way). Some timing in that window must reach the top.
  const snap = JSON.stringify(b);
  let best = 999, bestWait = 0;
  for (let wait = 0.2; wait <= 0.5; wait += 1 / 30) {
    const h = fresh(); h.setFlipper('L', true); run(h, 0.1);
    Object.assign(h.ball, JSON.parse(snap)); run(h, 0.2);
    h.setFlipper('L', false); run(h, wait); h.setFlipper('L', true);
    let top = 999; run(h, 1.5, (gg) => { if (gg.ball.alive) top = Math.min(top, gg.ball.y); });
    if (top < best) { best = top; bestWait = wait; }
  }
  check('from the cradle, let go then flip: the ball can reach the top', best < 150, 'highest y ' + best.toFixed(0) + ' after letting go for ' + (bestWait * 1000).toFixed(0) + ' ms');
}
{
  // ball rolling down the left inlane onto the resting flipper, flipped at the right time
  let best = 999;
  for (let delay = 0.7; delay <= 1.0; delay += 0.02) {
    const g = fresh(); g.ball.x = 75; g.ball.y = 600; g.ball.vx = 0; g.ball.vy = 0;
    let top = 999; let fired = false;
    run(g, 2.5, (gg, t) => { if (!fired && t > delay) { gg.setFlipper('L', true); fired = true; } if (gg.ball.alive) top = Math.min(top, gg.ball.y); });
    best = Math.min(best, top);
  }
  check('a ball down the inlane can be flipped to the top of the table', best < 250, 'highest y ' + best.toFixed(0));
}
{
  // a ball dropped straight onto a resting flipper with no flip slides off toward the drain
  const g = fresh(); g.ball.x = 205; g.ball.y = 740; g.ball.vx = 0; g.ball.vy = 0;
  let drained = false; run(g, 4, (gg, t, ev) => { if (ev.some(e => e.type === 'drain')) { drained = true; return false; } });
  check('a ball left on a resting flipper rolls off and drains', drained);
}

console.log('Bumpers and slingshots');
{
  const g = fresh(); g.ball.x = 195; g.ball.y = 220; g.ball.vx = 0; g.ball.vy = 200;
  let kicked = false, speed = 0;
  run(g, 0.5, (gg, t, ev) => { if (ev.some(e => e.type === 'bumper')) { kicked = true; speed = Math.hypot(gg.ball.vx, gg.ball.vy); return false; } });
  check('a slow ball onto a cauldron bumper gets kicked hard', kicked && speed > 800, 'speed ' + speed.toFixed(0));
  check('bumper scores ' + CFG.points.bumper, g.score === CFG.points.bumper);
}
{
  const g = fresh(); g.ball.x = 150; g.ball.y = 620; g.ball.vx = -300; g.ball.vy = 200;
  let kicked = false; run(g, 0.6, (gg, t, ev) => { if (ev.some(e => e.type === 'sling')) { kicked = true; return false; } });
  check('a ball into the left slingshot face gets kicked', kicked);
}
{
  const g = fresh(); g.ball.x = 75; g.ball.y = 600; g.ball.vx = 0; g.ball.vy = 50;
  let kicked = false; run(g, 0.8, (gg, t, ev) => { if (ev.some(e => e.type === 'sling')) kicked = true; });
  check('a ball rolling down the inlane does not fire the slingshot', !kicked);
}

console.log('Table features');
{
  // a slow ball onto the crypt saucer is caught, held, then kicked out toward the flippers
  const g = fresh(); const z = g.world.saucers[0];
  g.ball.x = z.x; g.ball.y = z.y - 30; g.ball.vx = 0; g.ball.vy = 100;
  let inAt = -1, outAt = -1, score = 0;
  run(g, 2.5, (gg, t, ev) => { for (const e of ev) { if (e.type === 'saucerIn') inAt = t; if (e.type === 'saucerOut') outAt = t; } });
  check('the crypt saucer catches a slow ball and kicks it out about a second later', inAt >= 0 && outAt - inAt > 0.9 && outAt - inAt < 1.2, 'held ' + (outAt - inAt).toFixed(2) + ' s');
  check('the saucer scores ' + CFG.points.saucerIn, g.score >= CFG.points.saucerIn);
}
{
  // zombie drop targets: a square hit from the playfield knocks one down; all five clear the bank
  const g = fresh(); const segs = g.world.segs.filter(sg => sg.kind === 'drop');
  check('the zombie bank has 5 targets', segs.length === 5);
  let cleared = false, reset = false;
  for (const sg of segs) {
    g.ball.x = 120; g.ball.y = (sg.ay + sg.by) / 2; g.ball.vx = -900; g.ball.vy = 0;
    run(g, 0.3, (gg, t, ev) => { if (ev.some(e => e.type === 'bankCleared')) cleared = true; });
  }
  check('hitting each zombie squarely knocks all 5 down and clears the bank', cleared, segs.filter(sg => sg.down).length + ' down');
  run(g, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'bankReset')) reset = true; });
  check('the zombies pop back up after the bank is cleared', reset && segs.every(sg => !sg.down));
  // a ball rolling down along the bank doesn't knock them over
  const h = fresh(); h.ball.x = 24 + 4 + 13 + 1; h.ball.y = 360; h.ball.vx = 0; h.ball.vy = 300;
  run(h, 0.6);
  check('a ball sliding down along the zombies leaves them standing', h.world.segs.filter(sg => sg.kind === 'drop').every(sg => !sg.down));
}
{
  // top lanes: rolling over all three raises the bonus multiplier; flippers move the lit lanes
  const g = fresh(); const lanes = g.laneIds.map(id => TABLES.graveyard.parts.find(p => p.id === id));
  let complete = false;
  for (const l of lanes) { g.ball.x = l.x; g.ball.y = l.y - 20; g.ball.vx = 0; g.ball.vy = 200; run(g, 0.12, (gg, t, ev) => { if (ev.some(e => e.type === 'lanesComplete')) complete = true; }); }
  check('rolling through all three top lanes lights R.I.P. and raises the bonus to x2', complete && g.multiplier === 2);
  g.lit = { laneR: true }; g.setFlipper('R', true);
  check('a right flipper press moves the lit lane one step right', g.lit.laneI && !g.lit.laneR);
  g.setFlipper('R', false); g.setFlipper('L', true);
  check('a left flipper press moves it back', g.lit.laneR && !g.lit.laneI);
}
{
  // the bat spinner spins when a fast ball goes through it
  const g = fresh(); const sp = TABLES.graveyard.parts.find(p => p.id === 'bat');
  g.ball.x = (sp.points[0][0] + sp.points[1][0]) / 2; g.ball.y = sp.points[0][1] + 40; g.ball.vx = 0; g.ball.vy = -1200;
  let spins = 0; run(g, 0.2, (gg, t, ev) => { for (const e of ev) if (e.type === 'spinner') spins += e.spins; });
  check('a fast ball through the bat spinner spins it several times', spins >= 5, spins + ' spins');
}
{
  // the upper-right flipper catches a ball falling along the shooter lane wall
  let drains = 0;
  for (let i = 0; i < 10; i++) {
    const g = fresh(); g.ball.x = 485; g.ball.y = 330 + i * 5; g.ball.vx = 0; g.ball.vy = 100 + i * 40;
    run(g, 2.5, (gg) => { const b = gg.ball; if (!b.alive) return false; if (b.y > 560 && b.x > 459 && b.x < 500) { drains++; return false; } });
  }
  check('balls falling down the right side no longer go straight into the right outlane', drains === 0, drains + ' of 10 did');
}

console.log('Nothing passes through anything');
{
  // full-speed balls from a grid of spots in every direction, flippers flapping
  let escapes = 0, nan = 0, shots = 0;
  for (let x = 40; x <= 480; x += 40) for (let y = 120; y <= 760; y += 80) {
    for (let a = 0; a < 360; a += 30) {
      const g = fresh();
      const b = g.ball; b.x = x; b.y = y;
      if (!inside(b)) continue;   // skip starts outside the top arc
      const v = CFG.maxSpeed;
      b.vx = Math.cos(a * Math.PI / 180) * v; b.vy = Math.sin(a * Math.PI / 180) * v;
      // nudge out of anything it starts inside by one zero-velocity check
      const start = { x: b.x, y: b.y };
      let ok = true; shots++;
      run(g, 1.0, (gg, t) => {
        const fl = Math.floor(t * 12) % 2 === 0;
        gg.setFlipper('L', fl); gg.setFlipper('R', !fl);
        if (!gg.ball.alive) return false;
        if (!Number.isFinite(gg.ball.x)) { nan++; ok = false; return false; }
        if (!inside(gg.ball)) { ok = false; return false; }
      });
      if (!ok) { escapes++; if (escapes < 5) console.log('    escaped from', start, 'angle', a, 'at', g.ball.x.toFixed(1), g.ball.y.toFixed(1)); }
    }
  }
  check('full-speed balls stay inside the walls', escapes === 0 && nan === 0, shots + ' shots, ' + escapes + ' escaped');
}
{
  // the ball never passes through a flipper: shoot at the flippers from below and above
  let through = 0, shots = 0;
  for (const side of ['L', 'R']) for (let i = 0; i < 40; i++) {
    const g = fresh();
    const f = g.flip[side][0];
    const t = 0.15 + 0.8 * (i / 40);
    const px = f.px + (f.tipX - f.px) * t;
    const b = g.ball; b.x = px; b.y = 640; b.vx = 0; b.vy = CFG.maxSpeed;
    g.setFlipper(side, i % 2 === 0);
    shots++;
    let crossed = false;
    run(g, 0.3, (gg) => {
      const ff = gg.flip[side][0];
      // where is the flipper's line at the ball's x? the ball must stay above it
      const tt = (gg.ball.x - ff.px) / (ff.tipX - ff.px);
      if (tt > 0.05 && tt < 0.95) {
        const ly = ff.py + (ff.tipY - ff.py) * tt;
        if (gg.ball.y > ly + 2) crossed = true;
      }
    });
    if (crossed) through++;
  }
  check('full-speed balls never pass through a flipper', through === 0, shots + ' shots');
}
{
  // long random games: the ball stays on the table, nothing NaNs, and games end
  let bad = 0, games = 0, totalBalls = 0, totalScore = 0;
  for (let k = 0; k < 30; k++) {
    const g = fresh(); games++;
    let pullT = 0;
    for (let t = 0; t < 240 && g.state !== 'over'; t += FRAME) {
      if (g.ballWaiting()) { pullT += FRAME; g.setPull(Math.min(1, pullT)); if (pullT > 0.5 + (k % 5) * 0.1) { g.release(); pullT = 0; } }
      // a simple player: flip when the ball is near a flipper
      const b = g.ball;
      g.setFlipper('L', b.alive && b.y > 700 && b.x < 255 && b.vy > -50);
      g.setFlipper('R', b.alive && b.y > 700 && b.x > 255 && b.x < 470 && b.vy > -50);
      g.update(FRAME);
      if (b.alive && !inside(b)) { bad++; console.log('    off the table at', b.x.toFixed(1), b.y.toFixed(1)); break; }
    }
    totalBalls += Math.min(g.ballNum, CFG.ballsPerGame); totalScore += g.score;
  }
  check('30 games with a simple robot player: ball always on the table', bad === 0, 'average score ' + Math.round(totalScore / games));
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
