'use strict';
// Kingsroad Academy: the Hnefatafl campaign, as data. Same format as lessons-chess.js (see the top of that file),
// on the 11 x 11 board (squares a1..k11, the throne f6, the corners a1, k1, a11, k11), with move ids like 'f3c3'.
// Positions are written with tf(): pieces on squares, then whose move it is.
//   tf('kf6 de5 Ad3', 'd')  the king on f6, a defender on e5, an attacker on d3; the defenders to move.
// The player is the side to move. Extra step answer: expect 'win' (any move that wins on the spot: the king
// reaches a corner, or the king is captured).
// Every lesson: THE LESSON, a WARM-UP, then SITUATIONS where several moves are possible and only one is right.

/** A Hnefatafl position from a list of pieces on squares ('A' attacker, 'd' defender, 'k' king). */
function tf(pieces, turn = 'a') {
  const n = 11, board = Array.from({ length: n }, () => new Array(n).fill(''));
  for (const tok of pieces.trim().split(/\s+/)) {
    const m = /^([Adk])([a-k])(\d{1,2})$/.exec(tok);
    if (!m || +m[3] < 1 || +m[3] > n) throw new Error('bad piece ' + tok);
    board[n - +m[3]]['abcdefghijk'.indexOf(m[2])] = m[1];
  }
  const rows = board.map(r => { let s = '', gap = 0; for (const ch of r) { if (!ch) { gap++; continue; } if (gap) { s += gap; gap = 0; } s += ch; } return s + (gap || ''); });
  return rows.join('/') + ' ' + turn;
}
const TF_START = '3AAAAA3/5A5/11/A4d4A/A3ddd3A/AA1ddkdd1AA/A3ddd3A/A4d4A/11/5A5/3AAAAA3 a';
const TF_CORNERS = ['a1', 'k1', 'a11', 'k11'];

LESSONS.tafl = [
  {
    id: 't01', tier: 1, title: 'Pieces & Moves', subtitle: 'Every piece moves like a rook',
    steps: [
      { part: 'THE LESSON', fen: TF_START, show: ['f6'],
        say: "Welcome to Hnefatafl, the Viking board game! It is not a fair fight: 24 blue ATTACKERS surround 12 DEFENDERS and their KING, who sits on the throne in the middle. The two sides want different things." },
      { show: TF_CORNERS,
        say: 'The DEFENDERS win if the king reaches one of the four corner squares. The ATTACKERS win if they trap the king. The attackers always move first.' },
      { fen: tf('Af3'), showMoves: 'f3',
        say: 'Every piece, the king too, moves the same way: in a straight line, as far as it likes, like a rook in chess. Never diagonally.' },
      { say: 'Slide the attacker to the glowing square. Tap it, then tap the square.', show: ['c3'], expect: ['f3c3'],
        good: 'Straight along the row.' },
      { fen: tf('Ad4 Ad7 Ab4'), showMoves: 'd4',
        say: 'Pieces cannot jump. This attacker is stuck between friends: it can only go down, or a little to the right.' },
      { fen: tf('df2 kh9', 'd'), showMoves: 'f2', show: ['f6', 'a1', 'k1', 'a11', 'k11'],
        say: 'The throne and the four corners belong to the king: no other piece may stop there. But any piece may pass straight over the empty throne, like this defender can.' },
      { part: 'WARM-UP', fen: tf('df2 kh9 Ab10', 'd'), show: ['j10'],
        say: 'Get the defender to the glowing square in two moves. The quickest way goes over the empty throne!',
        goal: { reach: 'j10' }, solution: ['f2f10', 'f10j10'], par: 2,
        good: 'Over the throne and across. Now in a real game.' },
      { part: 'SITUATION 1 OF 2', fen: tf('kf6 df5 df7 de6 dg6 dc8 dh4 Ad11 Ae11 Af10 Aa6 Ab6 Ak6 Aj6 Ae1 Af2 Ag1', 'a'), show: ['c6'],
        say: "Close the road on the left! Put an attacker on the glowing square c6. Only one of your pieces can get there in one move.",
        expect: ['b6c6'], wrong: "That piece can't reach c6 in one straight line. Look along the 6th row.",
        good: 'Right: the b6 attacker slides one square along its row.' },
      { part: 'SITUATION 2 OF 2', fen: tf('kh8 dg8 df6 Ad11 Ae11 Af10 Aa6 Ab7 Ak6 Aj5 Ae1 Af2 Ag1', 'd'), show: ['h11'],
        say: 'Now you play the defenders. Move the king next to the top-right corner: to the glowing square h11, in one move.',
        expect: ['h8h11'], wrong: 'The king moves like a rook too. Which line takes him to h11?',
        good: 'Straight up the h file. From h11 he threatens to slip into the corner.' },
    ],
  },
  {
    id: 't02', tier: 1, title: 'Capture', subtitle: 'Trap a piece between two of yours',
    steps: [
      { part: 'THE LESSON', fen: tf('Ae4 de5 Aa6 kj9'), show: ['e6'], arrows: ['a6e6'],
        say: 'To capture, trap an enemy piece between two of yours, in a straight line: one on each side. Here a defender on e5 has an attacker below it. Put another one above it!' },
      { say: 'Capture the defender: slide the attacker to e6.', show: ['e6'], expect: ['a6e6'],
        good: 'Sandwiched and taken! Captured pieces leave the board for good.' },
      { fen: tf('Ad5 Af5 de9 kj2', 'd'), arrows: ['e9e5'],
        say: "Only the side that MOVES captures. A piece may step in between two enemies safely: here the defender can go to e5 and nothing happens." },
      { say: 'Try it: move the defender in between the two attackers.', show: ['e5'], expect: ['e9e5'],
        good: 'Safe! It would only be captured if an attacker moved to trap it.' },
      { fen: tf('Ad4 de5 Af6 kj9'),
        say: 'Diagonals do not count. This defender is touched by two attackers, but not on opposite sides in a line, so it is safe.' },
      { part: 'WARM-UP', fen: tf('Ac4 dc5 Aa6 dh8 Ah7 Ak9'),
        say: 'Capture both defenders in two moves.',
        goal: 'captureAll', solution: ['a6c6', 'k9h9'], par: 2,
        good: 'Two sandwiches, two captures.' },
      { part: 'SITUATION 1 OF 2', fen: tf('kf6 df5 df7 de6 dg6 dd3 dh9 Ac3 Ae1 Ag9 Aa7 Ak5 Af11 Ab2'),
        say: 'A real game, attackers to move. One move captures a defender. Find it!',
        expect: ['e1e3'], wrong: "Not a capture. Look for a defender with an attacker on one side and an empty square on the other.",
        good: 'The d3 defender is trapped between c3 and e3.' },
      { part: 'SITUATION 2 OF 2', fen: tf('kf6 df5 df7 dg6 dd8 Ae6 Ac8 Aa5 Ak6 Af11 Ae1 Ah2', 'd'),
        say: 'Now you are the defenders. An attacker has come right up to the king. Capture it!',
        expect: ['d8d6'], wrong: 'Trap the attacker on e6: you need a defender on the square opposite one of your pieces.',
        good: 'Taken! The king himself was the other side of the sandwich: the king can help capture.' },
    ],
  },
  {
    id: 't03', tier: 1, title: 'Corners & Throne', subtitle: 'Empty special squares help you capture',
    steps: [
      { part: 'THE LESSON', fen: tf('db1 Ac3 kj9'), show: ['a1'], arrows: ['c3c1'],
        say: 'The corners work like an enemy piece, against BOTH sides. A defender next to a corner can be captured with just one attacker on its other side.' },
      { say: 'Capture the defender against the corner.', show: ['c1'], expect: ['c3c1'],
        good: 'Squashed against the corner.' },
      { fen: tf('df7 Aa8 kj2'), show: ['f6'], arrows: ['a8f8'],
        say: 'The EMPTY throne works the same way. With the king gone from it, a defender next to the throne can be trapped against it.' },
      { say: 'Capture the defender against the empty throne.', show: ['f8'], expect: ['a8f8'],
        good: 'Trapped against the throne.' },
      { fen: tf('Af7 kf6 da8 Aj2', 'd'), arrows: ['a8f8'],
        say: 'When the king sits on his throne, he is simply a defender. Attackers next to him can be trapped by the defenders, with the king as the other side.' },
      { say: 'Capture the attacker, with the king helping.', show: ['f8'], expect: ['a8f8'],
        good: 'The king is a fighter too.' },
      { part: 'WARM-UP', fen: tf('db1 df7 Ac3 Aa8'),
        say: 'Capture both defenders in two moves: one against the corner, one against the empty throne.',
        goal: 'captureAll', solution: ['c3c1', 'a8f8'], par: 2,
        good: 'Corner and throne: both on your side.' },
      { part: 'SITUATION 1 OF 2', fen: tf('kh6 dj1 dk3 db10 dg7 Ac4 Ae2 Ak6 Ah11 Aa5 Ad9 Af1'),
        say: 'Attackers to move. A defender stands next to a corner. Capture it!',
        expect: ['f1i1'], wrong: 'Find the defender beside a corner, then attack it from the other side.',
        good: 'The corner did half the work.' },
      { part: 'SITUATION 2 OF 2', fen: tf('kc9 dd5 dh8 Af7 Ag5 Ak4 Ab2 Ai10', 'd'),
        say: 'Defenders to move. The king has left the throne, and an attacker sits right next to it on f7. Can the empty throne help YOU?',
        expect: ['h8f8'], wrong: 'The empty throne is hostile to attackers too. Trap the one on f7 against it.',
        good: 'Trapped against the empty throne!' },
    ],
  },
  {
    id: 't04', tier: 1, title: 'The King Escapes', subtitle: 'Get the king to a corner',
    steps: [
      { part: 'THE LESSON', fen: tf('ka5 Aj9', 'd'), show: ['a1'], arrows: ['a5a1'],
        say: 'You play the defenders. Your goal is simple: get the king to a corner. He moves like every other piece, in straight lines.' },
      { say: 'Escape! Slide the king into the corner.', show: ['a1'], expect: 'win',
        good: 'ESCAPED! The defenders win the moment the king reaches a corner.' },
      { fen: tf('kd4 Ah6 Aa8', 'd'), arrows: ['d1a1', 'd1k1'],
        say: 'The attackers can block one road with one move. So the best trick is a king who sees TWO corners at once. From d1 he could go left to a1 or right to k1.' },
      { say: 'Move the king to d1, where he threatens both corners.', show: ['d1'], expect: ['d4d1'], reply: 'h6h1',
        good: 'Two roads! The attackers block one...' },
      { say: '...so take the other one.', expect: 'win', wrong: 'Look along the bottom row.',
        good: 'Escaped! Two threats at once cannot both be stopped.' },
      { part: 'WARM-UP', fen: tf('kk6 Ak9 de8 Ab6 Ac3', 'd'),
        say: 'Escape in one move. Which corner is open?', expect: 'win',
        wrong: 'That road is blocked. Check each line from the king.',
        good: 'Out of the corner door.' },
      { part: 'SITUATION 1 OF 2', fen: tf('kc5 dd6 de4 Ah3 Ag9 Ak7 Aa8 Ab11 Ae11 Ai6', 'd'),
        say: 'A real game. The king cannot reach a corner yet, but one king move makes TWO threats at once. Find it!',
        expect: ['c5c1', 'c5c11'], wrong: 'Look for a square on an edge where the king sees two corners.',
        good: 'Two roads open!' },
      { part: 'SITUATION 2 OF 2', fen: tf('kh5 dg6 dg4 Ad11 Ae11 Af10 Aa6 Ab4 Ae1 Af1 Ag2 Ac8 Aj8', 'd'),
        say: 'Defenders to move. Make a double threat in one move, then escape.',
        expect: ['h5k5'], reply: 'g2k2', wrong: 'Find the edge square where the king sees two corners and no attacker can stop both.',
        good: 'Double threat! The attackers can block only one...' },
      { say: 'Escape!', expect: 'win', good: 'The king is free!' },
    ],
  },
  {
    id: 't05', tier: 1, title: 'Trap the King', subtitle: 'Surround him on four sides',
    steps: [
      { part: 'THE LESSON', fen: tf('ke5 Ad5 Af5 Ae4 Aa6'), show: ['e6'],
        say: 'Now you play the attackers. The king is harder to take than other pieces: you need attackers on ALL FOUR sides of him.' },
      { say: 'Close the last side: capture the king!', show: ['e6'], expect: 'win',
        good: 'KING TAKEN! The attackers win.' },
      { fen: tf('kf7 Ae7 Ag7 Aa8'), show: ['f6', 'f8'],
        say: 'Next to the empty throne, three attackers are enough: the throne counts as the fourth.' },
      { say: 'Capture the king against the throne.', show: ['f8'], expect: 'win',
        good: 'Three attackers and the throne!' },
      { fen: tf('ka5 Aa4 Aa6 Ab5'),
        say: 'But a king on the EDGE of the board cannot be captured: there is no fourth side. So against a king near the edge, block his roads to the corners instead.' },
      { part: 'WARM-UP', fen: tf('kh8 Ag8 Ai8 Ah9 Ac7 dh3 dk2'),
        say: 'Capture the king in one move.', expect: 'win',
        wrong: 'Which side of the king is still open? Find an attacker that can reach it.',
        good: 'Surrounded!' },
      { part: 'SITUATION 1 OF 2', fen: tf('ka7 dc7 dd4 Aa4 Ae9 Ak4 Ak5 Ae1 Af2 Ag1 Ah6'),
        say: 'Danger! The king on a7 sees the corner a11 straight up the edge. Block his road before he escapes!',
        expect: ['e9a9'], wrong: 'He still gets to the corner. Put an attacker on the a file, between the king and a11.',
        good: 'Blocked. Always look at the king\'s roads first.' },
      { part: 'SITUATION 2 OF 2', fen: tf('kf6 dd6 dh4 Ae6 Ag6 Af5 Aa7 Ak3 Ac11 Ah11 Ab1'),
        say: 'The king stays on his throne, so you need all four sides. Three are taken. Finish the job!',
        expect: 'win', wrong: 'The open side is f7. Which attacker can reach it in one move?',
        good: 'Four sides: KING TAKEN!' },
    ],
  },
  {
    id: 't06', tier: 1, title: 'The Review Set', subtitle: 'Everything, one more time', done: 'HNEFATAFL BASICS COMPLETE!',
    steps: [
      { part: 'THE BOSS', fen: TF_START,
        say: 'The Tier 1 boss: a warm-up and four situations, one for each idea: capture, corners and throne, escaping, and trapping the king. (Later this becomes a real game against Pupil, once the computer learns Hnefatafl.)' },
      { part: 'WARM-UP', fen: tf('Ah2 dh3 Ab4 kj9'), say: 'Capture the defender in one move.', expect: ['b4h4'],
        wrong: 'Trap the h3 defender between two attackers in a line.', good: 'Sandwiched.' },
      { part: 'SITUATION 1 OF 4', fen: tf('kg8 dj11 dc4 Ac2 Ae3 Ak7 Ai5 Aa9 Ad10'),
        say: 'Attackers to move. Use a corner to capture.',
        expect: ['i5i11'], wrong: 'One defender stands right next to a corner. Attack it from the other side.',
        good: 'Pinned against the corner.' },
      { part: 'SITUATION 2 OF 4', fen: tf('kc9 dd2 dh8 Ae6 Ak4 Ab2 Ai10 Ad11', 'd'),
        say: 'Defenders to move. An attacker is next to the empty throne. Capture it.',
        expect: ['d2d6'], wrong: 'Use the empty throne as the other side of the sandwich.',
        good: 'The empty throne helps the defenders too.' },
      { part: 'SITUATION 3 OF 4', fen: tf('ke4 dg8 Ac6 Ah9 Aj6 Ai2 Ak7 Aa2 Ac11', 'd'),
        say: 'Defenders to move. Make two threats at once, then escape.',
        expect: ['e4e1'], reply: 'i2i1', wrong: 'Find the edge square where the king sees two corners.',
        good: 'Two roads...' },
      { say: '...and one is still open.', expect: 'win', good: 'Escaped!' },
      { part: 'SITUATION 4 OF 4', fen: tf('kg4 Af4 Ah4 Ag3 Ak5 Ab9 dd8'),
        say: 'Attackers to move. Capture the king.',
        expect: 'win', wrong: 'The king has one open side left.',
        good: 'KING TAKEN! Hnefatafl Basics complete!' },
    ],
  },
];

if (typeof module !== 'undefined') module.exports = { tf, TF_START };
