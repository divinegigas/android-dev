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
//     goal       play freely until it's true: 'captureAll' (no enemy pieces left) or { reach: 'h8' }
//                needs `solution` (the player's moves, used by the tests and the HINT button) and `par` (moves allowed
//                before it counts as a slip)
//   reply      the other side's scripted answer to the player's move. Without one, the other side just passes.
//   good       praise shown when the step is done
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
];
