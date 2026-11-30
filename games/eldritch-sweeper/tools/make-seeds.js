// Makes the campaign boards ahead of time and writes them to www/seeds.js.
// Every board is checked by the no-guess solver. Each is later dealt with one of 8 rotations/mirrors,
// so 12 boards give 96 different-looking layouts.
// Run from the game folder: node tools/make-seeds.js [levels, e.g. 1-20] [workers]
const { fork } = require('child_process');
const fs = require('fs'), path = require('path');
const COUNT = n => (n <= 8 ? 40 : n <= 14 ? 24 : 12); // boards per level
const OUT = path.resolve(__dirname, '../www/seeds.js');

if (process.argv[2] === '--worker') { // a worker: make the boards for one level and send them back
  global.SEEDS = {}; // don't read the old seeds while making new ones
  const G = require('../www/game.js');
  const n = +process.argv[3], lv = G.LEVELS[n - 1], out = [];
  let seed = n * 100003;
  while (out.length < COUNT(n)) {
    const b = G.generateBoard(lv.size, lv.size, G.mixFor(lv), G.sealsFor(lv), seed++, 12);
    if (b.verified) out.push(G.boardToSeed(b));
  }
  process.send({ n, seeds: out });
  process.exit(0);
}

const [a, b] = (process.argv[2] || '1-20').split('-').map(Number);
const workers = +(process.argv[3] || 4);
const todo = []; for (let n = b || a; n >= a; n--) todo.push(n); // hardest first
let old = {};
try { global.SEEDS = undefined; old = require(OUT); } catch (e) { /* none yet */ }
const result = Object.assign({}, old);
let running = 0;
const t0 = Date.now();
const next = () => {
  if (!todo.length) { if (!running) write(); return; }
  const n = todo.shift(); running++;
  const w = fork(__filename, ['--worker', String(n)]);
  w.on('message', m => { result[m.n] = m.seeds; console.log(`level ${m.n}: ${m.seeds.length} boards (${((Date.now() - t0) / 1000).toFixed(0)} s)`); write(); });
  w.on('exit', () => { running--; next(); });
};
function write() {
  const lines = Object.keys(result).sort((x, y) => x - y).map(k => `  ${k}: ${JSON.stringify(result[k])},`);
  fs.writeFileSync(OUT, `// Campaign boards, made by tools/make-seeds.js. Every one is solvable without guessing.\nconst SEEDS = {\n${lines.join('\n')}\n};\nif (typeof module !== 'undefined') module.exports = SEEDS;\n`);
}
for (let k = 0; k < workers; k++) next();
