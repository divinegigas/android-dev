'use strict';
// Kingsroad Academy: how Hnefatafl looks. A Viking board of pale ash squares carved into a dark, iron-bound
// frame with a blue inlay; the throne (centre) and the four escape corners are dark, with a carved knot.
// Pieces are round domed playing pieces, like the glass and bone ones found in Viking graves:
//   'A' attackers   dark iron-blue glass
//   'd' defenders   pale bone
//   'k' the king    a taller bone piece wearing a golden horned helmet
// Loaded before art.js; everything here runs at draw time and uses art.js helpers (canvas, seeded).

const TAFL_CHARS = ['A', 'd', 'k'];
// The prizes (COSMETICS.taflBoards / taflPieces in game.js) are colourings of the one board and piece drawing.
const TAFL_BOARDS = {
  ash: { frame: ['#3a2a1e', '#221710', '#120c08'], streak: '255,220,170', sq: ['#ead9b8', '#dcc69c'], grain: '120,80,40', edge: '60,35,15', special: ['#2f5d8c', '#173556'], knot: '200,230,255', inlay: '#1e8cff', coord: '220,235,255' },
  frost: { frame: ['#dfeaf3', '#a9c3d8', '#6f8ea8'], streak: '255,255,255', sq: ['#fbfdff', '#e6eef5'], grain: '110,140,170', edge: '60,90,120', special: ['#7cc6ff', '#2f7fc4'], knot: '255,255,255', inlay: '#ffffff', coord: '20,45,70' },
  ember: { frame: ['#2a0e06', '#160604', '#080202'], streak: '255,120,40', sq: ['#4a3426', '#3a281c'], grain: '255,140,60', edge: '0,0,0', special: ['#ff7a1a', '#9a2a00'], knot: '255,230,170', inlay: '#ff6a00', coord: '255,190,140' },
  aurora: { frame: ['#0b1030', '#070a20', '#02030c'], streak: '120,255,200', sq: ['#1c2350', '#151b40'], grain: '120,255,200', edge: '0,0,0', special: ['#22e3a0', '#6a2bd9'], knot: '235,255,245', inlay: '#3dffb2', coord: '170,255,220' },
};
// a piece style: [highlight, mid, deep, rim] dome colours, base, outline, carved mark; per side (A raiders, d defenders) and the king's helmet
const TAFL_PIECE_STYLES = {
  glass: { A: { dome: ['#9fd2ff', '#2b78c8', '#0c2e5a', '#040c18'], base: '#06101c', line: '0,0,0', mark: '170,215,255' }, d: { dome: ['#fffaf0', '#f1e3c4', '#c9ac78', '#8a6a3c'], base: '#6b5232', line: '70,45,20', mark: '110,75,35' }, helm: ['#fff3b0', '#f0b429', '#a86a00'] },
  amber: { A: { dome: ['#8a8a94', '#2a2a30', '#101014', '#000000'], base: '#050505', line: '0,0,0', mark: '210,210,220' }, d: { dome: ['#fff2b8', '#ffb627', '#c66a00', '#6e3200'], base: '#5a2a00', line: '70,30,0', mark: '120,50,0' }, helm: ['#ffffff', '#ffd76a', '#b07a00'] },
  iron: { A: { dome: ['#e0a070', '#8a4a22', '#4a2410', '#1a0a04'], base: '#1a0c06', line: '30,10,0', mark: '255,200,160' }, d: { dome: ['#ffffff', '#dfe6ee', '#9aa6b4', '#56606c'], base: '#3a424c', line: '30,40,50', mark: '70,80,95' }, helm: ['#ffffff', '#cfd8e2', '#6a7684'] },
  rune: { A: { dome: ['#b8b8b0', '#6e6e68', '#3c3c38', '#1a1a18'], base: '#141412', line: '0,0,0', mark: '255,60,40' }, d: { dome: ['#f4efe2', '#cfc6b0', '#9a8f78', '#5e5644'], base: '#4a4232', line: '40,35,25', mark: '220,30,20' }, helm: ['#ffd0c0', '#e0402a', '#801808'] },
  dragon: { A: { dome: ['#b8ffd8', '#1fbf6a', '#0a5a2e', '#022010'], base: '#03180c', line: '0,20,8', mark: '200,255,220' }, d: { dome: ['#fff8d0', '#ffd23a', '#d08a00', '#7a4a00'], base: '#6a3e00', line: '70,40,0', mark: '120,60,0' }, helm: ['#fffbe0', '#ffe066', '#c08000'] },
};
let TAFL_BOARD_ID = 'ash', TAFL_PIECES_ID = 'glass';
const TAFL_NAMES = { A: 'ATTACKER', d: 'DEFENDER', k: 'KING' };

/** The board for a tafl variant (VARIANTS.tafl or .brandubh), squares `sq` px, frame `fr`. */
function drawTaflBoard(V, orient, bw, fr, sq, dpr, style = TAFL_BOARD_ID) {
  const G = V.grid, N = G.files, n = sq * N, P = TAFL_BOARDS[style] || TAFL_BOARDS.ash;
  const c = canvas(bw, bw), x = c.getContext('2d');
  // frame: dark stained wood with iron corner plates and a blue inlay line
  const fg = x.createLinearGradient(0, 0, bw, bw);
  fg.addColorStop(0, P.frame[0]); fg.addColorStop(0.5, P.frame[1]); fg.addColorStop(1, P.frame[2]);
  x.fillStyle = fg; x.fillRect(0, 0, bw, bw);
  const r = seeded(77);
  for (let i = 0; i < 30; i++) {
    x.strokeStyle = `rgba(${P.streak},${0.02 + r() * 0.04})`; x.lineWidth = (0.5 + r()) * dpr;
    const Y = r() * bw; x.beginPath(); x.moveTo(0, Y); x.bezierCurveTo(bw * 0.3, Y + (r() - 0.5) * 8 * dpr, bw * 0.7, Y + (r() - 0.5) * 8 * dpr, bw, Y); x.stroke();
  }
  // squares: pale ash, alternating a touch, each with a carved edge
  for (let cell = 0; cell < G.size; cell++) {
    let cx = cell % N, cy = Math.floor(cell / N);
    if (orient) { cx = N - 1 - cx; cy = N - 1 - cy; }
    const X = fr + cx * sq, Y = fr + (N - 1 - cy) * sq, sp = V.special[cell];
    if (sp) {
      const g = x.createLinearGradient(X, Y, X + sq, Y + sq);
      g.addColorStop(0, P.special[0]); g.addColorStop(1, P.special[1]);
      x.fillStyle = g; x.fillRect(X, Y, sq, sq);
      // a carved knot: a ring with a cross through it (a sun cross on the throne, a ring on the corners)
      x.strokeStyle = `rgba(${P.knot},0.75)`; x.lineWidth = Math.max(1, sq * 0.06);
      x.beginPath(); x.arc(X + sq / 2, Y + sq / 2, sq * 0.26, 0, Math.PI * 2); x.stroke();
      if (sp === 1) {
        x.beginPath(); x.moveTo(X + sq * 0.16, Y + sq / 2); x.lineTo(X + sq * 0.84, Y + sq / 2);
        x.moveTo(X + sq / 2, Y + sq * 0.16); x.lineTo(X + sq / 2, Y + sq * 0.84); x.stroke();
      } else {
        x.fillStyle = `rgba(${P.knot},0.75)`; x.beginPath(); x.arc(X + sq / 2, Y + sq / 2, sq * 0.08, 0, Math.PI * 2); x.fill();
      }
    } else {
      const light = (cx + cy) % 2 === 0;
      x.fillStyle = light ? P.sq[0] : P.sq[1]; x.fillRect(X, Y, sq, sq);
      // a few grain lines
      x.strokeStyle = `rgba(${P.grain},0.12)`; x.lineWidth = Math.max(0.6, sq * 0.02);
      for (let k = 0; k < 3; k++) { const yy = Y + sq * (0.2 + 0.3 * k + r() * 0.1); x.beginPath(); x.moveTo(X, yy); x.quadraticCurveTo(X + sq / 2, yy + (r() - 0.5) * sq * 0.15, X + sq, yy); x.stroke(); }
    }
    // carved edge: dark bottom-right, light top-left
    x.fillStyle = `rgba(${P.edge},0.35)`; x.fillRect(X, Y + sq - Math.max(1, sq * 0.04), sq, Math.max(1, sq * 0.04)); x.fillRect(X + sq - Math.max(1, sq * 0.04), Y, Math.max(1, sq * 0.04), sq);
    x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(X, Y, sq, Math.max(1, sq * 0.03)); x.fillRect(X, Y, Math.max(1, sq * 0.03), sq);
  }
  // the inlay around the squares
  x.strokeStyle = P.inlay; x.lineWidth = 2 * dpr; x.strokeRect(fr - 2.5 * dpr, fr - 2.5 * dpr, n + 5 * dpr, n + 5 * dpr);
  x.strokeStyle = 'rgba(0,0,0,0.6)'; x.lineWidth = 1 * dpr; x.strokeRect(fr - 0.5 * dpr, fr - 0.5 * dpr, n + 1 * dpr, n + 1 * dpr);
  // coordinates: letters along the bottom, numbers up the left
  x.font = `700 ${Math.round(fr * 0.58)}px ${F_DISPLAY}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = `rgba(${P.coord},0.8)`;
  for (let i = 0; i < N; i++) {
    const file = 'abcdefghijk'[orient ? N - 1 - i : i], rank = String(orient ? i + 1 : N - i);
    x.fillText(file, fr + sq * i + sq / 2, bw - fr / 2 + 0.5);
    x.fillText(rank, fr / 2, fr + sq * i + sq / 2 + 0.5);
  }
  return c;
}

/** One domed piece, `size` px square. */
function makeTaflSprite(ch, size, style = TAFL_PIECES_ID) {
  const c = canvas(size, size), x = c.getContext('2d'), s = size, cx = s / 2;
  const king = ch === 'k', dark = ch === 'A', Q = TAFL_PIECE_STYLES[style] || TAFL_PIECE_STYLES.glass, P = dark ? Q.A : Q.d;
  const rad = s * (king ? 0.36 : 0.34), cy = s * (king ? 0.56 : 0.55);
  // the base: a flat ring under the dome
  x.fillStyle = P.base;
  x.beginPath(); x.ellipse(cx, cy + rad * 0.42, rad * 1.02, rad * 0.42, 0, 0, Math.PI * 2); x.fill();
  // the dome
  const g = x.createRadialGradient(cx - rad * 0.35, cy - rad * 0.45, rad * 0.1, cx, cy, rad * 1.15);
  if (dark) { g.addColorStop(0, P.dome[0]); g.addColorStop(0.25, P.dome[1]); g.addColorStop(0.7, P.dome[2]); g.addColorStop(1, P.dome[3]); }
  else { g.addColorStop(0, P.dome[0]); g.addColorStop(0.35, P.dome[1]); g.addColorStop(0.8, P.dome[2]); g.addColorStop(1, P.dome[3]); }
  x.fillStyle = g;
  x.beginPath(); x.ellipse(cx, cy, rad, rad * (king ? 0.98 : 0.86), 0, Math.PI, 0); x.ellipse(cx, cy, rad, rad * 0.42, 0, 0, Math.PI); x.fill();
  x.strokeStyle = `rgba(${P.line},0.7)`; x.lineWidth = Math.max(1, s * 0.025); x.stroke();
  // a carved mark on top: a little rune-like cross on attackers, a dot ring on defenders
  x.strokeStyle = `rgba(${P.mark},${style === 'rune' ? 0.95 : 0.55})`; x.lineWidth = Math.max(1, s * 0.03);
  if (dark) {
    x.beginPath(); x.moveTo(cx - rad * 0.32, cy - rad * 0.2); x.lineTo(cx + rad * 0.32, cy - rad * 0.2);
    x.moveTo(cx, cy - rad * 0.5); x.lineTo(cx, cy + rad * 0.1); x.stroke();
  } else if (!king) {
    x.beginPath(); x.ellipse(cx, cy - rad * 0.15, rad * 0.32, rad * 0.22, 0, 0, Math.PI * 2); x.stroke();
  }
  // a shine
  x.fillStyle = 'rgba(255,255,255,0.45)'; x.beginPath(); x.ellipse(cx - rad * 0.38, cy - rad * 0.48, rad * 0.22, rad * 0.11, -0.6, 0, Math.PI * 2); x.fill();
  if (king) {
    // a golden horned helmet on top
    const hy = cy - rad * 0.72, gold = x.createLinearGradient(0, hy - rad * 0.5, 0, hy + rad * 0.3);
    gold.addColorStop(0, Q.helm[0]); gold.addColorStop(0.5, Q.helm[1]); gold.addColorStop(1, Q.helm[2]);
    x.fillStyle = gold; x.strokeStyle = '#4a2a00'; x.lineWidth = Math.max(1, s * 0.022);
    // horns
    for (const dir of [-1, 1]) {
      x.beginPath();
      x.moveTo(cx + dir * rad * 0.35, hy + rad * 0.05);
      x.quadraticCurveTo(cx + dir * rad * 0.95, hy - rad * 0.05, cx + dir * rad * 0.82, hy - rad * 0.62);
      x.quadraticCurveTo(cx + dir * rad * 0.72, hy - rad * 0.2, cx + dir * rad * 0.3, hy - rad * 0.18);
      x.closePath(); x.fill(); x.stroke();
    }
    // the cap
    x.beginPath(); x.ellipse(cx, hy, rad * 0.42, rad * 0.36, 0, Math.PI, 0); x.lineTo(cx + rad * 0.46, hy + rad * 0.08); x.lineTo(cx - rad * 0.46, hy + rad * 0.08); x.closePath(); x.fill(); x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.5)'; x.beginPath(); x.ellipse(cx - rad * 0.14, hy - rad * 0.18, rad * 0.1, rad * 0.06, -0.5, 0, Math.PI * 2); x.fill();
  }
  return c;
}

/** A small Brandubh board with a few pieces on it, for the STYLE menu and the tier ceremony. */
function taflBoardPreview(style, size) {
  const V = VARIANTS.brandubh, fr = Math.max(4, Math.round(size * 0.07)), sq = (size - 2 * fr) / 7;
  const c = drawTaflBoard(V, 0, size, fr, sq, 1, style), x = c.getContext('2d');
  const put = (ch, name) => { const cell = V.grid.cellOf(name), X = cell % 7, Y = Math.floor(cell / 7); x.drawImage(makeTaflSprite(ch, Math.round(sq)), fr + X * sq, fr + (6 - Y) * sq); };
  [['k', 'd4'], ['d', 'd5'], ['d', 'c4'], ['A', 'd7'], ['A', 'a4'], ['A', 'e2'], ['d', 'f4']].forEach(([ch, n]) => put(ch, n));
  return c;
}
