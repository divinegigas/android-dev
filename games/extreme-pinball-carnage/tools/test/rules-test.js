// Physics and rules tests for Extreme Pinball Carnage (run with Node from the game folder):
//   node tools/test/rules-test.js
// Flipper feel, plunger, drains, nothing passing through anything, and the Graveyard's three
// zones: climbing and falling, zone goals, enemies, the boss, missions, ranks, souls and upgrades.
'use strict';
const path = require('path');
const www = path.join(__dirname, '..', '..', 'www');
global.Phys = require(path.join(www, 'physics.js'));
const TABLES = require(path.join(www, 'table-graveyard.js'));
const { CFG, Game } = require(path.join(www, 'game.js'));
const T = TABLES.graveyard;

let fails = 0, passes = 0;
function check(name, ok, info = '') {
  if (ok) { passes++; console.log('  ok   ' + name + (info ? '  (' + info + ')' : '')); }
  else { fails++; console.log('  FAIL ' + name + (info ? '  (' + info + ')' : '')); }
}
const FRAME = 1 / 60;
// a game in play; `quiet` sends every enemy away so physics checks aren't knocked about
function fresh(quiet = true) {
  const g = new Game(T); g.state = 'play';
  if (quiet) for (const z of g.zones) for (const en of z.enemies) { en.alive = false; en.respawnAt = Infinity; }
  return g;
}
// put the ball in zone z (as if it had just climbed there, minus the wait)
function inZone(g, z) { if (g.zone === z) return; for (const q of g.zones) q.world.balls.length = 0; g.zone = z; g.ball = g.world.addBall(255, 600); }
function run(g, seconds, each) {
  for (let t = 0; t < seconds; t += FRAME) { const ev = g.update(FRAME); if (each && each(g, t, ev) === false) break; }
}
const flip = (g, id) => g.world.flippers.find(f => f.id === id);
// Is the ball inside the current zone's outer walls?
function inside(g, b) {
  const arc = g.zones[g.zone].def.parts.find(p => p.type === 'arc');
  const right = arc.cx + arc.radius;
  if (b.x < 10 + 3 + b.r - 1.5 || b.x > right - 3 - b.r + 1.5) return false;
  if (b.y < arc.cy) { const d = Math.hypot(b.x - arc.cx, b.y - arc.cy); if (d > arc.radius - 3 - b.r + 1.5) return false; }
  return Number.isFinite(b.x) && Number.isFinite(b.y);
}

console.log('Flippers');
{
  const g = fresh(); const f = flip(g, 'flipL');
  g.setFlipper('L', true);
  let t = 0;
  while (Math.abs(f.angle - f.up) > 1e-6 && t < 0.5) { g.world.run(1 / 480); t += 1 / 480; }
  check('a flipper turns 52 degrees in about 60 ms', t > 0.045 && t < 0.075, (t * 1000).toFixed(0) + ' ms');
  check('the left half raises both left flippers in the Crypt (lower and upper)', g.world.flippers.filter(q => q.side === 'L').every(q => q.held) && !!flip(g, 'flipUL'));
}
{
  // a ball down the left inlane can be flipped to the top of the Crypt
  let best = 999;
  for (let delay = 0.7; delay <= 1.0; delay += 0.02) {
    const g = fresh(); g.ball.x = 75; g.ball.y = 600; g.ball.vx = 0; g.ball.vy = 0;
    let top = 999, fired = false;
    run(g, 2.5, (gg, t) => { if (!fired && t > delay) { gg.setFlipper('L', true); fired = true; } if (gg.ball.alive && gg.zone === 0) top = Math.min(top, gg.ball.y); });
    best = Math.min(best, top);
  }
  check('a ball down the inlane can be flipped to the top of the table', best < 250, 'highest y ' + best.toFixed(0));
}
{
  const g = fresh(); g.setFlipper('L', true); run(g, 0.1);
  g.ball.x = 215; g.ball.y = 700; g.ball.vx = 0; g.ball.vy = 0;
  run(g, 2.5);
  check('a held flipper catches and cradles the ball', g.ball.alive && g.ball.y > 700 && g.ball.y < 790 && Math.hypot(g.ball.vx, g.ball.vy) < 30);
}
{
  // the upper-left flipper catches a ball falling down the left wall
  let caught = 0;
  for (let i = 0; i < 8; i++) {
    const g = fresh(); g.ball.x = 30; g.ball.y = 300 + i * 10; g.ball.vx = 0; g.ball.vy = 100 + i * 50;
    let out = false; run(g, 1.5, (gg) => { if (gg.ball.y > 560 && gg.ball.x < 55) { out = true; return false; } });
    if (!out) caught++;
  }
  check('the upper-left flipper stops balls falling straight down the left wall into the outlane', caught === 8, caught + ' of 8');
}

console.log('Plunger and drains');
for (const p of [1, 0.7, 0.5]) {
  const g = fresh(); run(g, 0.5);
  g.setPull(p); run(g, 0.3); g.release();
  let entered = false, back = false;
  run(g, 3, (gg, t, ev) => {
    if (ev.some(e => e.type === 'drain' || e.type === 'ballSaved' || e.type === 'zoneUp')) return false;
    if (gg.ball.x < 480) entered = true;
    if (entered && gg.ball.x > 502 && gg.ball.y > 300) back = true;
  });
  check('pull ' + p + ' sends the ball into the Crypt and the gate keeps it out of the lane', entered && !back);
}
{
  const g = fresh(); run(g, 0.5); g.setPull(0.05); run(g, 0.2); g.release();
  let entered = false; run(g, 3, (gg) => { if (gg.ball.x < 480) entered = true; });
  check('a tiny pull falls back down the lane', !entered && g.ballWaiting());
}
{
  const g = fresh(); g.ball.x = 255; g.ball.y = 600; g.ball.vx = 0; g.ball.vy = 0;
  let drained = false; run(g, 3, (gg, t, ev) => { if (ev.some(e => e.type === 'drain')) { drained = true; return false; } });
  check('a ball down the middle of the Crypt is lost', drained && g.state === 'lost');
}
{
  const g = fresh(); run(g, 0.3); g.setPull(1); run(g, 0.2); g.release(); run(g, 0.3);
  g.ball.x = 255; g.ball.y = 900; g.ball.vx = 0; g.ball.vy = 400;
  let saved = false; run(g, 1, (gg, t, ev) => { if (ev.some(e => e.type === 'ballSaved')) { saved = true; return false; } });
  check('a drain in the first seconds of a ball is saved: the ball goes back on the plunger', saved && g.ballWaiting() && g.state === 'play');
}
{
  // the right outlane is closed off in the Crypt: balls down the right side reach the right inlane
  let outlane = 0;
  for (let i = 0; i < 10; i++) {
    const g = fresh(); g.ball.x = 485; g.ball.y = 500 + i * 3; g.ball.vx = 0; g.ball.vy = 100 + i * 40;
    run(g, 2, (gg) => { const b = gg.ball; if (!b.alive) return false; if (b.y > 580 && b.x > 459) { outlane++; return false; } });
  }
  check('balls falling down the right side of the Crypt don\'t drop into a right outlane', outlane === 0, outlane + ' of 10 did');
}

console.log('Zones');
{
  // the Crypt gate is shut until all five zombie targets are down
  const g = fresh(); const z = g.zones[0];
  g.ball.x = 255; g.ball.y = 240; g.ball.vx = 0; g.ball.vy = -900;
  let up = false; run(g, 0.8, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneUp')) up = true; });
  check('a shot up the middle bounces off the shut Crypt gate', !up && g.zone === 0);
  for (const sg of z.drops) {
    g.ball.x = 420; g.ball.y = (sg.ay + sg.by) / 2; g.ball.vx = 900; g.ball.vy = 0; g.ball.heldBy = null;
    run(g, 0.25);
  }
  check('knocking down all 5 zombies opens the Crypt gate', z.rampOpen && z.gates.every(q => q.off), z.drops.filter(d => d.down).length + ' down');
  g.ball.x = 255; g.ball.y = 240; g.ball.vx = 0; g.ball.vy = -900; g.ball.heldBy = null;
  let moved = false; run(g, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneUp')) moved = true; });
  check('a shot through the open gate climbs to the Chapel', moved && g.zone === 1 && g.state === 'play');
  check('the climb shuts the Crypt gate and stands the zombies back up', !z.rampOpen && z.drops.every(d => !d.down));
  // falling back down
  const b = g.ball; b.heldBy = null; b.x = 255; b.y = 850; b.vx = 0; b.vy = 500;
  let down = false; run(g, 2, (gg, t, ev) => { if (ev.some(e => e.type === 'zoneDown')) down = true; });
  check('draining in the Chapel drops the ball into the Crypt, not out of the game', down && g.zone === 0 && g.state === 'play' && g.ball.alive && g.ballNum === 1);
}
{
  // Chapel: close the three eyes, climb to the Bell Tower
  const g = fresh(); inZone(g, 1); const z = g.zones[1];
  for (const c of z.eyes) { g.ball.heldBy = null; g.ball.x = c.x; g.ball.y = c.y + 60; g.ball.vx = 0; g.ball.vy = -800; run(g, 0.2); }
  check('hitting the three eyes closes them and opens the Chapel gate', z.eyes.every(c => c.closed) && z.rampOpen);
  g.ball.heldBy = null; g.ball.x = 255; g.ball.y = 240; g.ball.vx = 0; g.ball.vy = -900;
  run(g, 2);
  check('a shot through the open gate climbs to the Bell Tower', g.zone === 2);
}
{
  // the arrival kick from below heads into the zone, not straight back down
  for (const zi of [1, 2]) {
    const g = fresh(); g.move = { from: zi - 1, to: zi, t: 0 }; g.state = 'move'; g.zones[zi - 1].world.balls.length = 0;
    let top = 999;
    run(g, CFG.zoneMoveTime + CFG.arriveHold + 0.6, (gg) => { if (gg.zone === zi && gg.ball.alive) top = Math.min(top, gg.ball.y); });
    check(`a ball arriving in ${T.zones[zi].name} is held, then kicked up the table`, g.zone === zi && top < 520, 'reached y ' + top.toFixed(0));
  }
}

console.log('Enemies, boss, missions, ranks, souls');
{
  const g = fresh(false); const bat = g.zones[0].enemies.find(e => e.kind === 'bat');
  run(g, 0.05);
  const souls = g.souls;
  g.ball.x = bat.x; g.ball.y = bat.y + 30; g.ball.vx = 0; g.ball.vy = -900;
  let killed = false; run(g, 0.2, (gg, t, ev) => { if (ev.some(e => e.type === 'enemyKill' && e.kind === 'bat')) killed = true; });
  check('a hard hit kills a bat and pays a soul', killed && !bat.alive && g.souls > souls);
  run(g, CFG.enemies.bat.respawn + 1);
  check('the bat comes back after a few seconds', bat.alive);
}
{
  const g = fresh(false); const zom = g.zones[0].enemies.find(e => e.kind === 'zombie');
  g.mods.hexDamage = 1; zom.lastDmg = -9;
  g.hitEnemy(zom, 900, []); check('a walking zombie takes 2 hits', zom.alive && zom.hp === 1);
  g.clock += 1; g.hitEnemy(zom, 900, []); check('...and dies on the second', !zom.alive);
  const z2 = g.zones[0].enemies.find(e => e.kind === 'zombie' && e !== zom); g.clock += 1;
  g.hitEnemy(z2, 60, []); check('a soft touch doesn\'t hurt an enemy', z2.hp === z2.maxHp);
}
{
  const g = fresh(false); const lich = g.zones[2].enemies.find(e => e.kind === 'boss');
  const out = [];
  let hits = 0;
  while (lich.alive && hits < 20) { g.clock += 1; g.hitEnemy(lich, 900, out); hits++; }
  check('the Bell Lich takes ' + CFG.enemies.boss.hp + ' hits to slay', hits === CFG.enemies.boss.hp, hits + ' hits');
  check('slaying the Lich pays big, raises the rank and makes it tougher next time',
    out.some(e => e.type === 'bossDefeated') && g.rank === 1 && lich.maxHp === CFG.enemies.boss.hp + CFG.enemies.boss.hpGrow);
}
{
  // missions: the Crypt hole starts one; finishing it in time pays; two raise the rank
  const g = fresh(); const hole = g.world.saucers[0];
  const shoot = () => { g.ball.heldBy = null; g.ball.x = hole.x; g.ball.y = hole.y - 30; g.ball.vx = 0; g.ball.vy = 100; run(g, 0.4); };
  shoot();
  check('the Crypt hole starts the first mission', g.mission && g.mission.def.id === 'potion');
  const out = [];
  for (let i = 0; i < 12; i++) g.count('bumper:0', out);
  check('12 cauldron hits complete BREW THE POTION', !g.mission && out.some(e => e.type === 'missionComplete') && g.missionsDone === 1);
  run(g, 2.5); shoot();
  check('the next hole shot starts the next mission', g.mission && g.mission.def.id === 'bats');
  g.count('kill:bat', out); g.count('kill:bat', out); g.count('kill:bat', out);
  check('two missions raise the rank to ' + CFG.ranks[1], g.rank === 1 && out.some(e => e.type === 'rankUp'));
  run(g, 2.5); shoot();
  const m = g.mission; let failed = false;
  run(g, m.def.time + 1, (gg, t, ev) => { if (ev.some(e => e.type === 'missionFailed')) failed = true; gg.ball.x = 300; gg.ball.y = 700; gg.ball.vx = 0; gg.ball.vy = 0; gg.ball.heldBy = null; });
  check('a mission not finished in time fails', failed && !g.mission);
}
{
  // between balls: the shop, upgrades and their effects
  const g = fresh(); g.souls = 40;
  g.ball.x = 255; g.ball.y = 900; g.ball.vy = 500; g.ballSaveUntil = 0;
  run(g, 2.5);
  check('losing a ball (with balls left) opens the upgrade shop', g.state === 'shop' && g.shop.offers.length === 3);
  const before = g.cfg.flipperBounce;
  g.shop.offers[0] = CFG.upgrades.find(u => u.id === 'flippers');
  check('buying an upgrade spends souls and serves the next ball', g.buy(0) && g.souls === 30 && g.state === 'play' && g.ballNum === 2 && g.ballWaiting());
  check('Bone Flippers make the flippers hit harder', g.cfg.flipperBounce > before);
  g.ball.x = 255; g.ball.y = 900; g.ball.vy = 500; g.ballSaveUntil = 0; run(g, 2.5);
  g.shop.offers[0] = CFG.upgrades.find(u => u.id === 'kickback');
  g.buy(0); run(g, 0.3);
  g.ball.x = 32; g.ball.y = 640; g.ball.vx = 0; g.ball.vy = 300; g.ballSaveUntil = 0;
  let fired = false; run(g, 0.5, (gg, t, ev) => { if (ev.some(e => e.type === 'kickbackFired')) fired = true; });
  check('the Kickback upgrade saves a ball from the left outlane', fired && g.ball.alive && g.ball.y < 700);
  g.ball.x = 255; g.ball.y = 900; g.ball.vy = 500; g.ballSaveUntil = 0; run(g, 2.5);
  check('losing the last ball ends the game', g.state === 'over');
}
{
  // a newGame resets upgrades
  const g = fresh(); g.cfg.flipperBounce += 1; g.mods.kickback = true; g.newGame();
  check('a new game starts without upgrades', g.cfg.flipperBounce === CFG.flipperBounce && !g.mods.kickback && g.souls === 0);
}

console.log('Nothing passes through anything');
for (let zi = 0; zi < 3; zi++) {
  let escapes = 0, shots = 0;
  for (let x = 40; x <= 480; x += 40) for (let y = 120; y <= 760; y += 80) for (let a = 0; a < 360; a += 45) {
    const g = fresh(false); inZone(g, zi);
    const b = g.ball; b.x = x; b.y = y;
    if (!inside(g, b)) continue;
    b.vx = Math.cos(a * Math.PI / 180) * CFG.maxSpeed; b.vy = Math.sin(a * Math.PI / 180) * CFG.maxSpeed;
    shots++;
    let ok = true;
    run(g, 0.8, (gg, t) => {
      const fl = Math.floor(t * 12) % 2 === 0;
      gg.setFlipper('L', fl); gg.setFlipper('R', !fl);
      if (gg.zone !== zi || !gg.ball.alive || gg.state !== 'play') return false;
      if (!inside(gg, gg.ball)) { ok = false; return false; }
    });
    if (!ok) { escapes++; if (escapes < 4) console.log('    escaped in zone', zi, 'from', x, y, 'angle', a, 'at', g.ball.x.toFixed(1), g.ball.y.toFixed(1)); }
  }
  check(`full-speed balls stay inside ${T.zones[zi].name}'s walls`, escapes === 0, shots + ' shots');
}
{
  let through = 0, shots = 0;
  for (const id of ['flipL', 'flipR', 'flipUL']) for (let i = 0; i < 30; i++) {
    const g = fresh(); const f = flip(g, id);
    const tt0 = 0.15 + 0.8 * (i / 30);
    g.ball.x = f.px + (f.tipX - f.px) * tt0; g.ball.y = f.py - 150; g.ball.vx = 0; g.ball.vy = CFG.maxSpeed;
    g.setFlipper(f.side, i % 2 === 0);
    shots++;
    let crossed = false;
    run(g, 0.25, (gg) => {
      const tt = (gg.ball.x - f.px) / (f.tipX - f.px);
      if (tt > 0.05 && tt < 0.95 && gg.ball.y > f.py + (f.tipY - f.py) * tt + 2 && gg.ball.y < f.py + 60) crossed = true;
    });
    if (crossed) through++;
  }
  check('full-speed balls never pass through a flipper', through === 0, shots + ' shots');
}
{
  // robot games across all zones: the ball always stays on the table, games end, nothing gets stuck for long
  let bad = 0, shoves = 0, games = 0, score = 0, climbs = 0;
  for (let k = 0; k < 20; k++) {
    const g = new Game(T); games++;
    let pullT = 0;
    for (let t = 0; t < 300 && g.state !== 'over'; t += FRAME) {
      if (g.state === 'shop') { if (!g.buy(k % 3)) g.leaveShop(); continue; }
      if (g.ballWaiting()) { pullT += FRAME; g.setPull(Math.min(1, pullT)); if (pullT > 0.5 + (k % 5) * 0.1) { g.release(); pullT = 0; } }
      const b = g.ball;
      if (b && b.alive && g.state === 'play') {
        g.setFlipper('L', (b.y > 700 && b.x < 255 && b.vy > 30) || (b.x < 90 && b.y > 420 && b.y < 500 && b.vy > 30));
        g.setFlipper('R', b.y > 700 && b.x > 255 && b.x < 470 && b.vy > 30);
      }
      const ev = g.update(FRAME);
      for (const e of ev) { if (e.type === 'shove') shoves++; if (e.type === 'zoneUp') climbs++; }
      if (b && b.alive && g.state === 'play' && !inside(g, b)) { bad++; console.log('    off the table in zone', g.zone, b.x.toFixed(1), b.y.toFixed(1)); break; }
    }
    score += g.score;
  }
  check('20 robot games: the ball always stays on the table', bad === 0, 'average score ' + Math.round(score / games) + ', ' + climbs + ' climbs, ' + shoves + ' stuck-ball shoves');
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
