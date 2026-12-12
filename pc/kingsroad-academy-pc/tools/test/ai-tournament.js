// Measures the computer levels by having them play each other (and two simple stand-in players).
// Run from the game folder: node tools/test/ai-tournament.js [games per pairing] [speed] [pairings]
//   speed: thinking-time factor, default 0.25 = roughly a phone (4x slower than a desktop core)
//   LEVELS env var: JSON patch of CFG.aiLevels to try settings, e.g. LEVELS='{"casual":{"margin":100}}'
//   pairings: comma list like "random-beginner,beginner-casual" (default: all)
// Games run 4 at a time in worker threads. Each pairing alternates colours and starts from varied openings.
'use strict';
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const WWW = path.resolve(__dirname, '../../www/');

function load() {
  Object.assign(globalThis, require(WWW + '/game.js'));
  Object.assign(globalThis, require(WWW + '/chess.js'));
  Object.assign(globalThis, require(WWW + '/ai.js'));
  // try settings without editing the game: LEVELS='{"casual":{"depth":1,"margin":100}}'
  if (process.env.LEVELS) for (const [id, patch] of Object.entries(JSON.parse(process.env.LEVELS))) Object.assign(CFG.aiLevels.find(l => l.id === id), patch);
}

// stand-ins for people: a total beginner (random moves) and someone a few lessons in (grabs material,
// avoids putting the piece where it can be taken back for free, gives check when it can)
const STAND_INS = {
  random: { name: 'Random mover', pick: (pos, ms, r) => ms[Math.floor(r() * ms.length)] },
  grabber: {
    name: 'Piece grabber',
    pick(pos, ms, r) {
      const V = [0, 1, 3, 3, 5, 9, 0];
      let best = -1e9, pick = [];
      for (const m of ms) {
        let v = m.cap ? V[m.cap & 7] * 10 : 0;
        if (m.promo) v += 80;
        pos.aiDo(m);
        if (pos.attacked(m.to, pos.turn)) v -= V[m.p & 7] * 10 - 1; // can be taken back
        if (pos.inCheck()) v += 2;
        if (!pos.legalMoves().length && pos.inCheck()) v += 1e6;     // sees mate in one
        pos.aiUndo();
        v += r() * 1.5;
        if (v > best) { best = v; pick = [m]; }
      }
      return pick[0];
    },
  },
};

function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function playGame({ white, black, opening, speed, seed }) {
  load();
  const r = mulberry(seed);
  const level = id => { const lv = CFG.aiLevels.find(l => l.id === id); return lv && Object.assign({}, lv, { timeMs: lv.timeMs * speed }); };
  const s = new Session('chess');
  for (const id of opening) s.play(id);
  const think = { 0: 0, 1: 0 };
  while (!s.result && s.moves.length < 240) {
    const side = s.turn, who = side ? black : white;
    const t0 = Date.now();
    let m;
    if (STAND_INS[who]) m = STAND_INS[who].pick(s.pos, s.legal(), r);
    else {
      const p = new Chess(s.pos.toString());
      m = aiThinkNow(p, level(who), s.pos.historyHashes(), r).best;
    }
    think[side] = Math.max(think[side], Date.now() - t0);
    s.play(s.pos.moveId(m));
  }
  const res = s.result ? s.result.winner : null;
  return { white, black, winner: res, reason: s.result ? s.result.reason : 'move limit', plies: s.moves.length, think };
}

if (!isMainThread) {
  parentPort.on('message', job => parentPort.postMessage(playGame(job)));
} else {
  const N = +process.argv[2] || 20, speed = +process.argv[3] || 0.25;
  const ALL = ['random-beginner', 'grabber-beginner', 'grabber-casual', 'beginner-casual', 'casual-club', 'club-expert'];
  const pairs = (process.argv[4] ? process.argv[4].split(',') : ALL).map(p => p.split('-'));
  // varied openings: a sensible first move for White, then any reply for Black
  load();
  const FIRST = ['e2e4', 'd2d4', 'c2c4', 'g1f3', 'e2e3', 'd2d3', 'g2g3', 'b2b3', 'b1c3', 'f2f4'];
  const jobs = [];
  let seed = 1;
  for (const [a, b] of pairs) {
    for (let i = 0; i < N; i++) {
      const s = new Session('chess'), r = mulberry(1000 + i);
      const w1 = FIRST[i % FIRST.length]; s.play(w1);
      const ms = s.legal(), b1 = s.pos.moveId(ms[Math.floor(r() * ms.length)]);
      const swap = i % 2 === 1;
      jobs.push({ white: swap ? b : a, black: swap ? a : b, pair: a + '-' + b, opening: [w1, b1], speed, seed: seed++ });
    }
  }
  const results = {}, t0 = Date.now();
  let next = 0, doneCount = 0;
  const report = () => {
    console.log(`\nspeed ${speed} (thinking time x${speed}), ${N} games per pairing, ${((Date.now() - t0) / 60000).toFixed(1)} min\n`);
    console.log('pairing             | A wins | draws | B wins | A score | longest think A / B (ms) | avg moves');
    for (const [a, b] of pairs) {
      const rs = results[a + '-' + b] || [];
      let aw = 0, d = 0, bw = 0, ta = 0, tb = 0, plies = 0;
      for (const g of rs) {
        const aSide = g.white === a ? 0 : 1;
        if (g.winner === null) d++; else if (g.winner === aSide) aw++; else bw++;
        ta = Math.max(ta, g.think[aSide]); tb = Math.max(tb, g.think[1 - aSide]); plies += g.plies;
      }
      const sc = rs.length ? ((aw + d / 2) / rs.length * 100).toFixed(0) + '%' : '-';
      const why = {}; rs.filter(g => g.winner === null).forEach(g => { why[g.reason] = (why[g.reason] || 0) + 1; });
      console.log(`${(a + ' v ' + b).padEnd(19)} | ${String(aw).padStart(6)} | ${String(d).padStart(5)} | ${String(bw).padStart(6)} | ${sc.padStart(7)} | ${String(ta).padStart(10)} / ${String(tb).padEnd(13)} | ${rs.length ? (plies / rs.length / 2).toFixed(0) : '-'}  ${Object.entries(why).map(([k, v]) => k + ' ' + v).join(', ')}`);
    }
  };
  for (let w = 0; w < 4; w++) {
    const worker = new Worker(__filename);
    const feed = () => { if (next < jobs.length) worker.postMessage(jobs[next++]); else worker.terminate(); };
    worker.on('message', g => {
      const key = pairs.map(p => p.join('-')).find(k => { const [a, b] = k.split('-'); return (a === g.white && b === g.black) || (a === g.black && b === g.white); });
      (results[key] = results[key] || []).push(g);
      if (++doneCount === jobs.length) report();
      else if (doneCount % 10 === 0) process.stdout.write(`${doneCount}/${jobs.length} `);
      feed();
    });
    feed();
  }
}
