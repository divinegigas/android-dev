'use strict';
// Kingsroad Academy: the shared core every variant plugs into.
//   CFG        the numbers to tweak
//   SquareGrid / HexGrid   board geometry: cells and the directions between them (one interface)
//   VARIANTS   the rules modules (chess.js registers Chess; shogi, hnefatafl, glinski come later)
//   Session    one game: holds the position and history, checks every move, saves and resumes
//   SAVE       settings and saved games in localStorage
// No drawing here: that's art.js.

// ================================================================== TUNING
const CFG = {
  moveAnim: 0.22,        // seconds a piece takes to slide to its new square
  captureFade: 0.3,      // seconds a captured piece takes to vanish
  dragLift: 1.25,        // how much bigger a piece gets while you drag it
  flipAnim: 0.5,         // seconds the board takes to turn around
  autoFlipDelay: 0.45,   // pass-and-play auto-flip: pause after a move before the board turns
  checkToast: 1.1,       // seconds the "CHECK!" banner shows
  overDelay: 0.9,        // pause between the final move and the game-over show
  moveListShown: 6,      // moves shown in the ticker under the board
  // ---- lessons
  lessonReplyDelay: 0.55, // seconds before the other side's scripted reply
  lessonStepPause: 1.5,   // seconds the praise shows before the next step
  lessonHintLevel: { id: 'hint', name: 'Hint', depth: 3, timeMs: 350, margin: 0, blunder: 0 }, // the search behind HINT in a lesson game
  // ---- the computer opponent (ai.js)
  aiSliceMs: 10,         // thinking time per animation frame, so the board never freezes
  aiMinThink: 0.5,       // seconds: never reply faster than this (instant replies feel rude)
  // Names are the academy ranks: Pupil, Squire, Knight, Master (ids stay beginner..expert).
  // depth: how many moves ahead it looks; timeMs: thinking limit per move;
  // margin: picks at random among moves within this many hundredths of a pawn of its best (deliberate slips);
  // blunder: chance of a plain random move
  aiLevels: [
    { id: 'beginner', name: 'Pupil', depth: 1, timeMs: 400, margin: 250, blunder: 0.25, desc: 'Still learning. Makes plenty of mistakes' },
    { id: 'casual', name: 'Squire', depth: 1, timeMs: 800, margin: 80, blunder: 0.08, desc: 'Sensible, with the odd slip' },
    { id: 'club', name: 'Knight', depth: 3, timeMs: 1500, margin: 0, blunder: 0, desc: 'No gifts. Looks three moves ahead' },
    { id: 'expert', name: 'Master', depth: 40, timeMs: 4000, margin: 0, blunder: 0, desc: 'Thinks deep, up to 4 seconds a move' },
  ],
};

// ================================================================== geometry
// Every board is a list of cells numbered 0..size-1. Rules code only uses:
//   size, step(cell, dir), ray(cell, dir), name(cell), cellOf(name), colorOf(cell), xy(cell)
// so it never assumes squares.

/** A rectangular board. Cell = y * files + x, with x = file (0 = a) and y = rank (0 = rank 1, at the bottom). */
class SquareGrid {
  constructor(files, ranks) {
    this.kind = 'square';
    this.files = files; this.ranks = ranks; this.size = files * ranks;
    this.colors = 2;
    this.dirs = {
      orth: [[1, 0], [-1, 0], [0, 1], [0, -1]],
      diag: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
      knight: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]],
    };
  }
  x(c) { return c % this.files; }
  y(c) { return Math.floor(c / this.files); }
  at(x, y) { return x >= 0 && y >= 0 && x < this.files && y < this.ranks ? y * this.files + x : -1; }
  step(c, d) { return this.at(this.x(c) + d[0], this.y(c) + d[1]); }
  ray(c, d) { const out = []; for (let n = this.step(c, d); n >= 0; n = this.step(n, d)) out.push(n); return out; }
  /** 0 = dark square, 1 = light square (a1 is dark). */
  colorOf(c) { return (this.x(c) + this.y(c)) % 2; }
  name(c) { return 'abcdefghijklmnopqrstuvwxyz'[this.x(c)] + (this.y(c) + 1); }
  cellOf(s) { const m = /^([a-z])(\d+)$/.exec(s || ''); return m ? this.at(m[1].charCodeAt(0) - 97, +m[2] - 1) : -1; }
  /** Centre of a cell in board units (one cell = 1 unit; y grows upward). */
  xy(c) { return [this.x(c) + 0.5, this.y(c) + 0.5]; }
}

/** A hexagon of hexagons with flat-topped cells (Gliński's board has radius 5 = 91 cells).
 *  Axial coordinates (q, r): q is the file (left to right), r goes up the file.
 *  The six orthogonal neighbours are (0,±1), (±1,0), (1,-1), (-1,1); the six diagonals sit between them. */
class HexGrid {
  constructor(radius) {
    this.kind = 'hex';
    this.radius = radius; this.colors = 3;
    this.q = []; this.r = []; this.index = new Map();
    for (let q = -radius; q <= radius; q++) {
      for (let r = Math.max(-radius, -radius - q); r <= Math.min(radius, radius - q); r++) {
        this.index.set(q + ',' + r, this.q.length);
        this.q.push(q); this.r.push(r);
      }
    }
    this.size = this.q.length;
    this.files = this.ranks = 2 * radius + 1; // cells across, for the screen layout
    this.dirs = {
      orth: [[0, 1], [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1]],
      diag: [[1, 1], [2, -1], [1, -2], [-1, -1], [-2, 1], [-1, 2]],
    };
  }
  at(q, r) { const v = this.index.get(q + ',' + r); return v === undefined ? -1 : v; }
  step(c, d) { return this.at(this.q[c] + d[0], this.r[c] + d[1]); }
  ray(c, d) { const out = []; for (let n = this.step(c, d); n >= 0; n = this.step(n, d)) out.push(n); return out; }
  /** Three cell shades: 0, 1, 2. Neighbours never share a shade; diagonal steps keep it. */
  colorOf(c) { return (((this.q[c] - this.r[c]) % 3) + 3) % 3; }
  /** Gliński names: files a..l without j, ranks counted from the bottom of each file. */
  name(c) {
    const q = this.q[c], rmin = Math.max(-this.radius, -this.radius - q);
    return 'abcdefghiklmnopq'[q + this.radius] + (this.r[c] - rmin + 1);
  }
  cellOf(s) {
    const m = /^([a-z])(\d+)$/.exec(s || ''); if (!m) return -1;
    const f = 'abcdefghiklmnopq'.indexOf(m[1]); if (f < 0) return -1;
    const q = f - this.radius, rmin = Math.max(-this.radius, -this.radius - q);
    return this.at(q, rmin + +m[2] - 1);
  }
  /** Centre in board units: neighbouring centres are sqrt(3) apart (hex side = 1). */
  xy(c) { return [1.5 * this.q[c], Math.sqrt(3) * (this.r[c] + this.q[c] / 2)]; }
}

// ================================================================== variants
// Each rules module registers itself here with the same interface:
//   new V(posString?)  .load(str) .toString()  .turn  .legalMoves()  .make(m)  .undo()
//   .result() -> null | { winner: 0|1|null, reason }   .moveId(m) / .parseMove(str)   .san(m)
//   static id, name, grid, START
const VARIANTS = {};

// ================================================================== session
/** One game, whoever is moving: touch, AI or (later) another phone all go through play(). */
class Session {
  /** mode: 'pass' (two players, one phone), 'ai' (meta = { level, human: 0 white | 1 black }) or 'lan' (two
   *  phones on one wifi; meta = { me: my side, opp: { id, nick }, host }). */
  constructor(variantId, start, mode = 'pass', meta = {}) {
    const V = VARIANTS[variantId];
    if (!V) throw new Error('unknown variant ' + variantId);
    this.variant = variantId; this.mode = mode; this.meta = Object.assign({}, meta);
    this.start = start || V.START;
    this.pos = new V(this.start);
    this.moves = [];   // move ids ('e2e4', 'e7e8q')
    this.sans = [];    // the same moves in algebraic notation ('e4', 'e8=Q+')
    this.result = this.pos.result();
  }
  get turn() { return this.pos.turn; }
  legal() { return this.result ? [] : this.pos.legalMoves(); }
  /** Plays a move (a move object from legal(), or its id). Returns { move, san } or null if it isn't legal. */
  play(m) {
    if (this.result) return null;
    const id = typeof m === 'string' ? m : this.pos.moveId(m);
    const move = this.pos.legalMoves().find(x => this.pos.moveId(x) === id);
    if (!move) return null;
    const san = this.pos.san(move);
    this.pos.make(move);
    this.moves.push(id); this.sans.push(san);
    this.result = this.pos.result();
    return { move, san };
  }
  /** Lessons: gives the turn straight back to the player (the other side "passes"). */
  passTurn() { this.pos.passTurn(); this.result = this.pos.result(); }
  /** Takes back the last move. Returns false if there's nothing to undo. */
  undo() {
    if (!this.moves.length) return false;
    this.pos.undo(); this.moves.pop(); this.sans.pop();
    this.result = this.pos.result();
    return true;
  }
  serialize() { return { v: this.variant, mode: this.mode, meta: this.meta, start: this.start, moves: this.moves.slice() }; }
  static restore(data) {
    if (!data || !VARIANTS[data.v]) return null;
    try {
      const s = new Session(data.v, data.start, data.mode, data.meta);
      for (const id of data.moves || []) if (!s.play(id)) return null;
      return s;
    } catch (e) { return null; }
  }
}

// ================================================================== lessons
// Lessons are data, one file per variant (lessons-chess.js fills LESSONS.chess). See that file for the format.
const LESSONS = {};

/** Plays one lesson: which step we're on, checking the player's moves, slips and stars. No drawing (art.js shows it). */
class LessonRun {
  constructor(variant, def) {
    this.variant = variant; this.def = def;
    this.i = -1; this.slips = 0; this.complete = false; this.session = null;
    this.next();
  }
  get step() { return this.def.steps[this.i]; }
  /** 'read' (tap CONTINUE), 'move' (one right move), 'goal' (play until the goal is met) or 'game' (a real game
   *  against the computer, won by checkmate). */
  get kind() { const st = this.step; return st.game !== undefined ? 'game' : st.expect ? 'move' : st.goal ? 'goal' : 'read'; }
  /** The header label: the nearest `part` at or before this step (null: show STEP N OF M). */
  get part() { for (let j = this.i; j >= 0; j--) if (this.def.steps[j].part) return this.def.steps[j].part; return null; }
  get stars() { return this.slips === 0 ? 3 : this.slips <= 2 ? 2 : 1; }
  /** Moves on to the next step (or finishes). Returns true when the position changed to a new one. */
  next() {
    this.i++;
    if (this.i >= this.def.steps.length) { this.complete = true; this.i = this.def.steps.length - 1; return false; }
    const st = this.step;
    let fresh = false;
    if (st.fen) {
      const game = st.game !== undefined;
      this.session = new Session(this.variant, st.fen, game ? 'ai' : 'lesson');
      // with an intro move the other side moves first, so the player is the side NOT to move
      // (a game step may name the player's side: then the computer opens if it's its turn)
      this.side = st.side !== undefined ? st.side : st.intro ? 1 - this.session.turn : this.session.turn;
      if (game) this.session.meta = { level: st.game, human: this.side, pick: this.side };
      fresh = true;
    }
    this.stepStart = this.session.serialize(); this.stepMoves = 0; this.offTrack = false; this.stepDone = false; this.introPlayed = false;
    return fresh;
  }
  /** The other side's opening move for this step (played by the screen after a pause), or null. */
  get intro() { const st = this.step; return st.intro && !this.introPlayed && this.session.turn !== this.side ? st.intro : null; }
  /** Call once the intro move is on the board: a restart comes back to here. */
  introDone() { this.introPlayed = true; this.stepStart = this.session.serialize(); }
  /** Does move `id` (already played on the session) satisfy this step's `expect`? */
  matches(id) {
    const e = this.step.expect, s = this.session;
    if (Array.isArray(e)) return e.includes(id);
    if (e === 'any') return true;
    if (e === 'check') return s.pos.inCheck();
    if (e === 'mate') return !!s.result && s.result.reason === 'checkmate';
    if (e === 'win') return !!s.result && s.result.winner === this.side; // Hnefatafl: the king escapes or is taken
    return false;
  }
  /** A move that completes a move step. */
  answer() {
    const e = this.step.expect, s = this.session;
    if (Array.isArray(e)) return e[0];
    for (const m of s.legal()) {
      const id = s.pos.moveId(m);
      s.play(m); const ok = this.matches(id); s.undo();
      if (ok) return id;
    }
    return null;
  }
  /** Puts the board back to how this step began. */
  restartStep() {
    this.session = Session.restore(this.stepStart); this.stepMoves = 0; this.offTrack = false;
  }
  /** Call after the player's move `id` has been played on the session.
   *  Returns 'wrong' (take it back), 'progress' (keep going) or 'done' (step complete). */
  played(id) {
    const st = this.step;
    if (this.kind === 'move') {
      if (!this.matches(id)) { this.slips++; return 'wrong'; }
      this.stepDone = true; return 'done';
    }
    if (this.kind !== 'goal') return 'wrong';
    if (st.solution[this.stepMoves] !== id) this.offTrack = true;
    this.stepMoves++;
    if (this.goalMet()) { if (this.stepMoves > st.par) this.slips++; this.stepDone = true; return 'done'; }
    if (this.stepMoves === st.par) this.slips++; // used up the moves without finishing
    return 'progress';
  }
  /** After a right move: the scripted reply to play, or null (then the other side passes). */
  reply() { return this.step.reply || null; }
  goalMet() {
    const g = this.step.goal, pos = this.session.pos, G = VARIANTS[this.variant].grid;
    if (g === 'captureAll') { for (let c = 0; c < G.size; c++) { const ch = pos.pieceAt(c); if (ch && (ch === ch.toLowerCase() ? 1 : 0) !== this.side) return false; } return true; }
    if (g && g.reach) { const ch = pos.pieceAt(G.cellOf(g.reach)); return !!ch && (ch === ch.toLowerCase() ? 1 : 0) === this.side; }
    return false;
  }
  /** A game step was won in `moves` of your moves: going over the step's par costs a slip. */
  gameWon(moves) { const par = this.step.par; if (par && moves > par) this.slips++; }
  /** Tier 3 lessons switch the HINT button off. */
  get noHints() { return !!this.def.noHints; }
  /** The move to suggest, as an id. Costs a slip. In a goal step you've wandered from, the step restarts first. */
  hint() {
    this.slips++;
    const st = this.step;
    if (this.kind === 'move') return this.answer();
    if (this.kind === 'goal') {
      if (this.offTrack) this.restartStep();
      return st.solution[this.stepMoves];
    }
    return null;
  }
}

// ================================================================== the campaign: 20 lessons in three tiers
// Each tier ends with a boss lesson. A tier's boss can be challenged as soon as the tier is reached, which skips
// the lessons before it; beating the boss completes the tier, opens the next one, and leaves every lesson in it
// open to play for stars.
const CAMPAIGN = {
  size: 20,
  tiers: [
    { n: 1, name: 'Basics', desc: 'How every piece moves', from: 0, to: 5, boss: 'Beat Pupil in a full game', reward: 'candy' },
    { n: 2, name: 'Guided Puzzles', desc: 'Tactics, with hints', from: 6, to: 14, boss: 'The review set', reward: 'neon' },
    { n: 3, name: 'Challenges', desc: 'No hints. Prove it.', from: 15, to: 19, boss: 'The final position', reward: 'chrome' },
  ],
};
/** Where the player stands in a variant's campaign. `lessons` is SAVE.lessons ({ id: { stars } }).
 *  Returns { nodes: [{ i, def, tier, boss, done, stars, open, skip }], tiers: [{ reached, complete }], current }. */
function campaignState(variant, lessons) {
  const defs = LESSONS[variant] || [];
  const done = i => !!(defs[i] && lessons[defs[i].id] && lessons[defs[i].id].stars > 0);
  const tiers = [];
  CAMPAIGN.tiers.forEach((t, k) => {
    const reached = k === 0 || tiers[k - 1].complete;
    tiers.push({ reached, complete: reached && done(t.to) });
  });
  const nodes = [];
  for (let i = 0; i < CAMPAIGN.size; i++) {
    const k = CAMPAIGN.tiers.findIndex(t => i >= t.from && i <= t.to), t = CAMPAIGN.tiers[k], ts = tiers[k];
    const def = defs[i] || null, boss = i === t.to;
    const inOrder = i === t.from || done(i - 1);
    const open = !!def && ts.reached && (inOrder || ts.complete || done(i) || boss);
    nodes.push({ i, def, tier: k, boss, done: done(i), stars: def && lessons[def.id] ? lessons[def.id].stars : 0, open,
      skip: open && boss && !inOrder && !ts.complete && !done(i) });
  }
  const cur = nodes.find(n => n.open && !n.done && !n.skip);
  return { nodes, tiers, current: cur ? cur.i : -1 };
}

// ================================================================== cosmetics: boards, piece sets, music
// Boards unlock by completing a tier (beating its boss), music tracks with stars (all lessons, all variants),
// piece styles by beating a game's Squire, Knight and Master computer levels once (PIECE_SETS).
const COSMETICS = {
  boards: [
    { id: 'wood', name: 'Classic Wood', desc: 'Polished academy oak' },
    { id: 'candy', name: 'Cartoony Candy', desc: 'Bubblegum and sky, with a candy frame', tier: 0 },
    { id: 'neon', name: 'Neon Arcade', desc: 'Glowing tubes in the dark', tier: 1 },
    { id: 'chrome', name: '90s CGI Chrome', desc: 'Shiny, ray-traced, totally radical', tier: 2 },
  ],
  // piece styles: one shared list for every game (see PIECE_SETS below); each list name is an alias of it
  pieces: null,
  // shogi prizes (placeholders: the same board and pieces in new colours, to be redesigned)
  shogiBoards: [
    { id: 'kaya', name: 'Classic Kaya', desc: 'Golden kaya wood in a crimson frame' },
    { id: 'sakura', name: 'Cherry Blossom', desc: 'Pale pink wood, a blossom-pink frame', tier: 0 },
    { id: 'ink', name: 'Ink & Steel', desc: 'Cool grey wood, black frame, red inlay', tier: 1 },
    { id: 'lacquer', name: 'Gold Leaf', desc: 'Gold leaf on black lacquer', tier: 2 },
  ],
  shogiPieces: null,
  // Hnefatafl prizes (both board sizes share them): boards for each tier, piece styles for each computer level
  taflBoards: [
    { id: 'ash', name: 'Classic Ash', desc: 'Pale ash squares, an iron-bound frame' },
    { id: 'frost', name: 'Frost Birch', desc: 'White birch and ice from the far north', tier: 0 },
    { id: 'ember', name: 'Ember Hall', desc: 'Charred oak lit by the hearth fire', tier: 1 },
    { id: 'aurora', name: 'Northern Lights', desc: 'A night-sky board under the aurora', tier: 2 },
  ],
  taflPieces: null,
  // hex chess prizes: boards for each tier
  glinskiBoards: [
    { id: 'emerald', name: 'Emerald Hall', desc: 'Cream, sage and green hexagons, an emerald inlay' },
    { id: 'marble', name: 'Grey Marble', desc: 'White, grey and slate stone', tier: 0 },
    { id: 'honey', name: 'Honeycomb', desc: 'Three shades of honey in a dark hive', tier: 1 },
    { id: 'neon', name: 'Neon Hive', desc: 'Night-blue cells with glowing edges', tier: 2 },
  ],
  glinskiPieces: null,
  // music: Study Hall is free; each game has three tracks to win with stars from its own lessons (MUSIC_STARS),
  // a jazzy one, an upbeat one and one from the game's culture. Every track plays everywhere (SAVE.track is global).
  music: [
    { id: 'hall', name: 'Study Hall', desc: 'Lo-fi beats, warm keys and harp', stars: 0 },
    { id: 'cafe', name: 'Café Gambit', desc: 'A piano trio in a smoky chess café', game: 'chess', mood: 'jazzy' },
    { id: 'arcade', name: 'Night Arcade', desc: 'Synthwave: pulsing bass, neon arpeggios', game: 'chess', mood: 'upbeat' },
    { id: 'tourney', name: 'Grand Tourney', desc: 'A knightly march of brass and drums', game: 'chess', mood: 'culture' },
    { id: 'kissa', name: 'Kissa After Hours', desc: 'A Tokyo jazz café late at night', game: 'shogi', mood: 'jazzy' },
    { id: 'citypop', name: 'Shibuya Drive', desc: '80s city-pop: slap bass, a night drive', game: 'shogi', mood: 'upbeat' },
    { id: 'shrine', name: 'Shrine Garden', desc: 'Koto and shakuhachi over taiko drums', game: 'shogi', mood: 'culture' },
    { id: 'fjord', name: 'Fjord Night', desc: 'Nordic jazz: piano, flugelhorn, wide open space', game: 'tafl', mood: 'jazzy' },
    { id: 'reel', name: 'Longship Reel', desc: 'A folk-rock reel of fiddle and bodhrán', game: 'tafl', mood: 'upbeat' },
    { id: 'skald', name: "Skald's Hall", desc: 'Drone, frame drum, lyre, voices and the lur', game: 'tafl', mood: 'culture' },
    { id: 'warsaw', name: 'Warsaw Nocturne', desc: 'Polish cool jazz: a dark tenor sax ballad', game: 'glinski', mood: 'jazzy' },
    { id: 'hive', name: 'Hive Swing', desc: 'Electro-swing: a 1930s band on a club beat', game: 'glinski', mood: 'upbeat' },
    { id: 'mazurka', name: 'Village Mazurka', desc: 'A Polish folk dance in 3/4, fiddle and accordion', game: 'glinski', mood: 'culture' },
  ],
};
// Piece styles: every style works in every game (art.js draws each one in each game's shapes). Three are free;
// each game has three more to win, one for each of its Squire, Knight and Master computer levels.
// `game` + `level` say where a style is won; `home` is the game whose look it was designed for.
const PIECE_SETS = [
  { id: 'wood', name: 'Classic Wood', desc: 'Hand-turned on the lathe', home: 'chess' },
  { id: 'boxwood', name: 'Boxwood', desc: 'Classic pale yellow boxwood', home: 'shogi' },
  { id: 'glass', name: 'Glass & Bone', desc: 'Blue glass raiders, bone defenders', home: 'tafl' },
  { id: 'cartoony', name: 'Cartoony', desc: 'Big eyes, bouncy shapes', home: 'chess', game: 'chess', level: 'casual' },
  { id: 'royal', name: 'Royal Gold', desc: 'Gold against royal purple', home: 'chess', game: 'chess', level: 'club' },
  { id: 'cgi', name: '90s CGI', desc: 'Mirror chrome against candy-red glass', home: 'chess', game: 'chess', level: 'expert' },
  { id: 'cherry', name: 'Cherry Wood', desc: 'Rosy pink wood', home: 'shogi', game: 'shogi', level: 'casual' },
  { id: 'ebony', name: 'Ebony', desc: 'Black wood with white ink', home: 'shogi', game: 'shogi', level: 'club' },
  { id: 'gilded', name: 'Gilded', desc: 'Solid gold, for a master', home: 'shogi', game: 'shogi', level: 'expert' },
  { id: 'amber', name: 'Amber & Jet', desc: 'Black jet against honey amber', home: 'tafl', game: 'tafl', level: 'casual' },
  { id: 'iron', name: 'Iron & Silver', desc: 'Rusted iron against polished silver', home: 'tafl', game: 'tafl', level: 'club' },
  { id: 'dragon', name: 'Dragon Gold', desc: 'Emerald against a hoard of gold', home: 'tafl', game: 'tafl', level: 'expert' },
  { id: 'marble', name: 'Ivory & Onyx', desc: 'Polished marble and black stone', home: 'chess', game: 'glinski', level: 'casual' },
  { id: 'jade', name: 'Jade', desc: 'Carved green stone', home: 'shogi', game: 'glinski', level: 'club' },
  { id: 'rune', name: 'Runestones', desc: 'Carved stones with glowing red runes', home: 'tafl', game: 'glinski', level: 'expert' },
];
COSMETICS.pieces = COSMETICS.shogiPieces = COSMETICS.taflPieces = COSMETICS.glinskiPieces = PIECE_SETS;
/** Stars a game's track needs, out of the 60 its 20 lessons hold. */
const MUSIC_STARS = { jazzy: 6, upbeat: 18, culture: 30 };
COSMETICS.music.forEach(m => { if (m.game) m.stars = MUSIC_STARS[m.mood]; });
/** The free style each game starts with. */
const PIECE_DEFAULT = { chess: 'wood', shogi: 'boxwood', tafl: 'glass', glinski: 'wood' };
/** Which game's campaign and wins a list of cosmetics belongs to ('shogiBoards' -> 'shogi'). */
const cosmeticVariant = kind => (/^(shogi|tafl|glinski)/.exec(kind) || [null, 'chess'])[1];
/** The game whose prizes a variant wins: both Hnefatafl boards share the tafl prizes. */
const prizeVariant = vid => (vid === 'brandubh' ? 'tafl' : vid);
/** The SAVE.beaten key for a win at a level: 'club' for chess, 'shogi.club', 'tafl.club', 'glinski.club'. */
const beatenKey = (vid, levelId) => (vid === 'chess' ? '' : vid + '.') + levelId;
/** Is a cosmetic available? lessons = SAVE.lessons, beaten = SAVE.beaten ({ levelId: true }). */
function cosmeticOpen(kind, id, lessons, beaten = SAVE.beaten) {
  const item = COSMETICS[kind].find(x => x.id === id);
  if (!item || item.soon) return false;
  const vid = item.game || cosmeticVariant(kind);
  if (item.level) return !!(beaten && beaten[beatenKey(vid, item.level)]);
  if (item.stars !== undefined) return (item.game ? gameStars(item.game, lessons) : starTotal(lessons)) >= item.stars;
  if (item.tier === undefined) return true;
  return campaignState(vid, lessons).tiers[item.tier].complete;
}
/** Records a win against a computer level. Returns the piece style it unlocks if this is the first win, else null.
 *  Each game has its own styles to win (PIECE_SETS); Hnefatafl on either board counts as Hnefatafl. */
function recordWin(levelIdx, vid = 'chess') {
  vid = prizeVariant(vid);
  const lv = CFG.aiLevels[levelIdx];
  const key = beatenKey(vid, lv && lv.id);
  if (!lv || SAVE.beaten[key]) return null;
  SAVE.beaten[key] = true; saveNow();
  return PIECE_SETS.find(p => p.game === vid && p.level === lv.id) || null;
}
/** Every star earned in every lesson. */
function starTotal(lessons) { let n = 0; for (const k in lessons) n += lessons[k].stars || 0; return n; }
/** The stars earned in one game's lessons (Hnefatafl's cover both boards). */
function gameStars(vid, lessons) { let n = 0; for (const d of LESSONS[prizeVariant(vid)] || []) n += (lessons[d.id] && lessons[d.id].stars) || 0; return n; }

// ================================================================== saves
const SAVE_KEY = 'kingsroad-pc.v1'; // the PC version keeps its own save (separate from the phone)
const SAVE_DEFAULTS = { sound: true, vibe: true, autoFlip: false, aiLevel: 1, aiSide: 0, lastSlot: null, games: {}, lessons: {}, rewards: {}, board: 'wood', music: true, track: 'hall', pieces: 'wood', beaten: {}, shogiKanji: false, shogiAiLevel: 0, shogiAiSide: 0, shogiBoard: 'kaya', shogiPieces: 'boxwood', taflBoard: 'ash', taflPieces: 'glass', taflAiLevel: 0, taflAiSide: 1, taflAiBoard: 'brandubh', glinskiBoard: 'emerald', glinskiPieces: 'wood', glinskiAiLevel: 0, glinskiAiSide: 0, netId: '', netNick: '', friends: [], lanSide: 2, lanBoard: 'brandubh', res: [1600, 900], fullscreen: false };
const SAVE = (() => {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch (e) { /* no storage (Node) or bad data */ }
  return Object.assign({}, SAVE_DEFAULTS, s, { games: Object.assign({}, s.games), lessons: Object.assign({}, s.lessons), rewards: Object.assign({}, s.rewards), beaten: Object.assign({}, s.beaten) });
})();
function saveNow() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(SAVE)); } catch (e) { /* storage full or blocked */ }
}
/** Saves (or clears, when the game is over) the game in a slot such as 'chess.pass'. */
function storeGame(slot, session) {
  if (session && !session.result && session.moves.length) { SAVE.games[slot] = session.serialize(); SAVE.lastSlot = slot; }
  else delete SAVE.games[slot];
  saveNow();
}
const loadGame = slot => Session.restore(SAVE.games[slot]);

if (typeof module !== 'undefined') {
  module.exports = { beatenKey, CFG, SquareGrid, HexGrid, VARIANTS, LESSONS, LessonRun, CAMPAIGN, campaignState, COSMETICS, PIECE_SETS, PIECE_DEFAULT, cosmeticOpen, cosmeticVariant, prizeVariant, starTotal, gameStars, MUSIC_STARS, recordWin, Session, SAVE, saveNow, storeGame, loadGame };
}
