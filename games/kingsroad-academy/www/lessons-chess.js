'use strict';
// Kingsroad Academy: the chess campaign, as data. One lesson runner (art.js) plays every lesson.
//
// A lesson:  { id, tier, title, subtitle, steps: [ step, ... ] }
// A step (fields are optional unless noted):
//   fen        start a new position here (the first step must have one). Lesson diagrams may leave out the kings.
//   say        (required) the instruction shown under the board
//   show       squares that glow gold, e.g. ['d8']
//   showMoves  a square whose piece shows its moves (dots), e.g. 'd4'
//   then one of:
//     (nothing)  a "read this" step: the player taps CONTINUE
//     expect     moves that complete the step, as ids: ['d4d8']. Any other move is taken back with a hint.
//                Or one of: 'mate' (any checkmating move), 'check' (any move that gives check), 'any' (any legal move).
//     goal       play freely until it's true: 'captureAll' (no enemy pieces left) or { reach: 'h8' }
//                needs `solution` (the player's moves, used by the tests and the HINT button) and `par` (moves allowed
//                before it counts as a slip)
//     game       a level index (0 = Pupil): a real game against the computer, needs `fen`. Won by checkmate;
//                UNDO and HINT each cost a slip.
//   intro      the other side's move, played on the board a moment after the step starts (the fen has that
//              side to move). Used for en passant.
//   reply      the other side's scripted answer to the player's move. Without one, the other side just passes.
//   wrong      what the card says after a wrong move (default: aim for the glowing square / have another go)
//   good       praise shown when the step is done
// A lesson may also set `done`: the line under LESSON COMPLETE (default: '<TITLE> LEARNED').
// Stars: 3 with no slips, 2 with one or two, 1 with more. A slip is a wrong move, a hint, or going over par.

LESSONS.chess = [
  {
    id: 'c01', tier: 1, title: 'The Rook', subtitle: 'Straight lines, any distance',
    steps: [
      { fen: '8/8/8/8/3R4/8/8/8 w - - 0 1', showMoves: 'd4',
        say: 'Meet the rook, the castle tower. It moves in straight lines: up, down, left or right, as many squares as it likes. The dots show everywhere it can go.' },
      { say: 'Move the rook up to the glowing square. Tap the rook, then tap the square, or drag it there.', show: ['d8'], expect: ['d4d8'],
        good: 'Straight up the column!' },
      { say: 'Now slide it all the way to the left.', show: ['a8'], expect: ['d8a8'],
        good: 'Columns are called files (a to h) and rows are called ranks (1 to 8).' },
      { say: 'One more: drop down to the bottom corner, a1.', show: ['a1'], expect: ['a8a1'],
        good: 'A rook can cross the whole board in one move.' },
      { fen: '8/8/8/8/P7/8/8/R2P4 w - - 0 1', showMoves: 'a1',
        say: "A rook can't jump over pieces. Here your own pawns block the way: it can only reach the squares with dots." },
      { say: 'Get the rook to the glowing corner by going around the pawns. It takes three moves.', show: ['h8'],
        goal: { reach: 'h8' }, solution: ['a1a3', 'a3h3', 'h3h8'], par: 3,
        good: 'Around the blockers and home!' },
      { fen: '8/8/3p4/8/8/8/8/3R4 w - - 0 1', showMoves: 'd1',
        say: 'A rook captures the same way it moves: it lands on an enemy piece and takes its place. The ring shows a capture.' },
      { say: 'Capture the black pawn.', show: ['d6'], expect: ['d1d6'],
        good: 'Captured! The pawn is off the board.' },
      { fen: '8/8/p4p2/8/8/8/5p2/R7 w - - 0 1',
        say: "Final test: capture all three pawns. They're frozen in place. Can you do it in three moves?",
        goal: 'captureAll', solution: ['a1a6', 'a6f6', 'f6f2'], par: 3,
        good: 'All three taken. You know the rook!' },
    ],
  },
  {
    id: 'c02', tier: 1, title: 'Bishop & Queen', subtitle: 'Diagonals, and the strongest piece',
    steps: [
      { fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', showMoves: 'd4',
        say: 'This is the bishop. It moves diagonally, as far as it likes, like a rook turned on its corner.' },
      { say: 'Slide the bishop to the glowing corner.', show: ['h8'], expect: ['d4h8'],
        good: 'Up the diagonal!' },
      { say: 'Now go all the way across the board to a1.', show: ['a1'], expect: ['h8a1'],
        good: 'Corner to corner in one move: the longest diagonal on the board.' },
      { fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', showMoves: 'c1',
        say: 'A bishop stays on squares of one colour for the whole game. This one lives on the dark squares, so some places take two moves to reach.' },
      { say: 'Reach the glowing square in two moves.', show: ['f8'],
        goal: { reach: 'f8' }, solution: ['c1h6', 'h6f8'], par: 2,
        good: 'Zig, zag, there!' },
      { fen: '8/2p5/8/4p3/5p2/8/8/2B5 w - - 0 1',
        say: 'Capture all three pawns with the bishop, in three moves. Watch out: pieces block the way.',
        goal: 'captureAll', solution: ['c1f4', 'f4e5', 'e5c7'], par: 3,
        good: 'Three for three!' },
      { fen: '8/8/8/8/3Q4/8/8/8 w - - 0 1', showMoves: 'd4',
        say: 'Meet the queen, the strongest piece of all. She moves like a rook AND a bishop: any straight line or diagonal, any distance.' },
      { say: 'Move her diagonally, like a bishop, to the glowing square.', show: ['h8'], expect: ['d4h8'],
        good: 'Bishop-style!' },
      { say: 'Now straight down, like a rook.', show: ['h1'], expect: ['h8h1'],
        good: 'Rook-style! That is why she is worth so much.' },
      { fen: '3n4/8/8/p7/8/8/3p4/Q7 w - - 0 1',
        say: 'Final test: capture all three black pieces with the queen, in three moves.',
        goal: 'captureAll', solution: ['a1a5', 'a5d8', 'd8d2'], par: 3,
        good: 'The queen sweeps the board!' },
    ],
  },
  {
    id: 'c03', tier: 1, title: 'Knight & King', subtitle: 'The jumper and the one you protect',
    steps: [
      { fen: '8/8/8/8/3N4/8/8/8 w - - 0 1', showMoves: 'd4',
        say: 'The knight (the horse) moves in an L shape: two squares in a straight line, then one square to the side.' },
      { say: 'Jump the knight to the glowing square.', show: ['e6'], expect: ['d4e6'],
        good: 'Two up, one across. That is the L.' },
      { fen: '8/8/8/2PPP3/2PNP3/2PPP3/8/8 w - - 0 1', showMoves: 'd4',
        say: 'The knight is the only piece that can jump over others. Boxed in by pawns? Not a problem for a knight.' },
      { say: 'Leap out of the box to the glowing square.', show: ['f5'], expect: ['d4f5'],
        good: 'Right over the top!' },
      { fen: '8/8/8/8/8/8/8/1N6 w - - 0 1',
        say: 'Get the knight to the glowing square in two jumps.', show: ['e4'],
        goal: { reach: 'e4' }, solution: ['b1c3', 'c3e4'], par: 2,
        good: 'Knights take some planning. Nicely done.' },
      { fen: '8/8/2p5/4p3/8/5p2/8/6N1 w - - 0 1',
        say: 'Capture all three pawns with the knight, in three jumps.',
        goal: 'captureAll', solution: ['g1f3', 'f3e5', 'e5c6'], par: 3,
        good: 'Hop, hop, hop: all gone!' },
      { fen: '8/8/8/8/3K4/8/8/8 w - - 0 1', showMoves: 'd4',
        say: 'This is the king. He moves just one square, in any direction. He is slow, but he is the most important piece: if he is trapped, you lose the game.' },
      { say: 'Walk the king to the glowing corner. Diagonal steps are the shortcut!', show: ['h8'],
        goal: { reach: 'h8' }, solution: ['d4e5', 'e5f6', 'f6g7', 'g7h8'], par: 4,
        good: 'The long walk home.' },
      { fen: '8/8/8/8/8/8/r7/4K3 w - - 0 1', showMoves: 'e1',
        say: 'The king may never step onto a square an enemy piece attacks. The black rook guards the whole second row, so the king can only go sideways.' },
      { fen: '8/8/8/8/8/8/3r4/4K3 w - - 0 1',
        say: 'The king can capture too, when the enemy piece next to him is not protected. Take the rook!', show: ['d2'], expect: ['e1d2'],
        good: 'Long live the king!' },
    ],
  },
  {
    id: 'c04', tier: 1, title: 'The Pawn', subtitle: 'Small, brave, and full of surprises',
    steps: [
      { fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', showMoves: 'e2',
        say: 'Pawns march forward one square at a time. On its very first move, a pawn may step two squares instead.' },
      { say: 'Take the big double step.', show: ['e4'], expect: ['e2e4'],
        good: 'Two squares at once, only on the first move.' },
      { say: 'Now one more step forward.', show: ['e5'], expect: ['e4e5'],
        good: 'Pawns can never move backwards.' },
      { fen: '8/8/8/3p1p2/4P3/8/8/8 w - - 0 1', showMoves: 'e4',
        say: 'Pawns capture differently from how they move: one square diagonally forward. The rings show the two captures.' },
      { say: 'Capture one of the black pawns.', show: ['d5', 'f5'], expect: ['e4d5', 'e4f5'],
        good: 'Diagonal capture!' },
      { fen: '8/8/8/4p3/4P3/8/8/8 w - - 0 1', showMoves: 'e4',
        say: 'A pawn cannot capture straight ahead, so a piece right in front of it blocks it completely. This pawn is stuck: no dots at all.' },
      { fen: '8/4P3/8/8/8/8/8/8 w - - 0 1',
        say: 'When a pawn reaches the far end of the board it promotes: it turns into a queen, rook, bishop or knight. Move it to the end and pick the queen.',
        show: ['e8'], expect: ['e7e8q'], wrong: 'Almost! Pick the QUEEN when the choice appears.',
        good: 'From the smallest piece to the strongest!' },
      { fen: '8/8/4p3/3P4/8/8/8/8 w - - 0 1',
        say: 'Final test: capture the pawn and then promote on the glowing square, in three moves.', show: ['e8'],
        goal: { reach: 'e8' }, solution: ['d5e6', 'e6e7', 'e7e8q'], par: 3,
        good: 'Capture, march, crown. You know the pawn!' },
    ],
  },
  {
    id: 'c05', tier: 1, title: 'Check & Mate', subtitle: 'How games are won, and two special moves',
    steps: [
      { fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1',
        say: 'When a piece attacks the enemy king, that is called CHECK. The king must get out of danger straight away.' },
      { say: 'Give check: move your rook so it attacks the black king.', show: ['a8'], expect: ['a1a8'], reply: 'e8e7',
        wrong: 'Not check yet. Find a square where the rook lines up with the black king.',
        good: 'Check! Black had to step his king out of the way.' },
      { fen: '4r3/8/8/8/8/8/8/4K3 w - - 0 1',
        say: 'Now YOUR king is in check: the rook attacks him down the column (he glows red). Move the king to a safe square.', expect: 'any',
        good: 'Safe! You can always escape check by moving the king, if there is a safe square.' },
      { fen: 'R3r3/8/8/8/8/8/8/4K3 w - - 0 1',
        say: 'Check again! This time there is a better answer: capture the attacking rook with your own rook.', show: ['e8'], expect: ['a8e8'],
        good: 'Capturing the attacker works too. (So does blocking the line.)' },
      { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1',
        say: 'CHECKMATE is a check the king cannot escape. It wins the game. Black is boxed in by his own pawns: give check on the back row!', show: ['a8'], expect: 'mate',
        good: 'Checkmate! Trapped behind his own pawns.' },
      { fen: 'k7/7Q/1K6/8/8/8/8/8 w - - 0 1',
        say: 'Your turn to find it: checkmate the black king with your queen. Your own king can help by guarding her.', expect: 'mate',
        wrong: 'That is not checkmate. Black could still escape. Try again!',
        good: 'Checkmate! The king and queen team up.' },
      { fen: 'k7/2Q5/1K6/8/8/8/8/8 b - - 0 1',
        say: 'Careful! Here Black is NOT in check but has no legal move at all. That is STALEMATE, and the game is a draw. When you are winning, always leave the enemy king a move.' },
      { fen: '8/8/8/8/8/8/8/R3K2R w KQ - 0 1', showMoves: 'e1',
        say: 'Castling: once per game, the king moves two squares toward a rook, and the rook hops over to his other side. It tucks the king away safely. Neither piece may have moved before.' },
      { say: 'Castle on the short side: move the king two squares to the right.', show: ['g1'], expect: ['e1g1'],
        good: 'Castled! The king is snug in the corner, the rook joins the game.' },
      { fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', intro: 'd7d5', show: ['d6'],
        say: 'En passant: when an enemy pawn jumps two squares and lands right beside your pawn, you may capture it as if it had moved only one. Do it now, it is only allowed straight away!',
        expect: ['e5d6'], good: 'En passant! French for "in passing". You know every move in chess now.' },
    ],
  },
  {
    id: 'c06', tier: 1, title: 'First Game', subtitle: 'A real game against Pupil', done: 'FIRST VICTORY!',
    steps: [
      { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        say: 'Time for a real game against Pupil, the academy\'s youngest student. You play White. Win by checkmate! Tips: bring out knights and bishops early, castle, and grab pieces left unguarded. HINT and UNDO are there if you need them, but each one costs a star.' },
      { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', game: 0,
        say: 'Checkmate Pupil to win. UNDO and HINT each cost a star.' },
    ],
  },
];
