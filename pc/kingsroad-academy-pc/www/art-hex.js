'use strict';
// Kingsroad Academy: how Gliński's hex chess looks. 91 flat-topped hexagons in three shades inside a dark,
// six-sided frame with an emerald inlay; file letters under the board, rank numbers up the left edge.
// The pieces are the chess pieces (whatever set is on in chess STYLE).
// Loaded before art.js; everything here runs at draw time and uses art.js helpers (canvas, seeded).

// The prizes (COSMETICS.glinskiBoards in game.js) are colourings of the one board drawing.
// cell: [light, mid, dark] shades; frame gradient; inlay; coordinates; last move / select / dot marks
const HEX_BOARDS = {
  emerald: { cell: ['#e9e4cf', '#b9c9a2', '#6f9a72'], frame: ['#0f2a1e', '#081a12', '#030a06'], inlay: '#16cf7f', coord: '200,255,225', edge: '0,40,20' },
  marble: { cell: ['#fbfbf8', '#d9dadb', '#9fa3a8'], frame: ['#3a3d42', '#1f2125', '#0c0d10'], inlay: '#e8e8ea', coord: '235,235,240', edge: '30,30,35' },
  honey: { cell: ['#ffe9b0', '#f0b84a', '#b2711c'], frame: ['#3a1e06', '#241104', '#100702'], inlay: '#ffcc33', coord: '255,225,160', edge: '70,35,0' },
  neon: { cell: ['#2a2f55', '#1c1f3d', '#121429'], frame: ['#06071a', '#03040f', '#000000'], inlay: '#3dffb2', coord: '170,255,220', edge: '0,0,0', glow: '#3dffb2' },
};
let HEX_BOARD_ID = 'emerald';

/** The corners of a flat-topped hexagon of side `s` around (x, y), as a path on context `c`. */
function hexPath(c, x, y, s) {
  c.beginPath();
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; c.lineTo(x + s * Math.cos(a), y + s * Math.sin(a)); }
  c.closePath();
}
/** Centre of a hex cell in a board image of `bw` pixels whose cells are `sq` pixels across (flat side to flat side). */
function hexCellXY(G, cell, bw, sq, orient) {
  const s = sq / Math.sqrt(3), o = orient ? -1 : 1, [ux, uy] = G.xy(cell);
  return [bw / 2 + ux * s * o, bw / 2 - uy * s * o];
}

/** The board for hex chess: `bw` pixels square, cells `sq` pixels across. */
function drawHexBoard(V, orient, bw, fr, sq, dpr, style = HEX_BOARD_ID, coords = true) {
  const G = V.grid, P = HEX_BOARDS[style] || HEX_BOARDS.emerald, s = sq / Math.sqrt(3);
  const c = canvas(bw, bw), x = c.getContext('2d');
  // the frame: a big hexagon with points at the top and bottom (the shape the cells make), dark stained wood
  const fg = x.createLinearGradient(0, 0, bw, bw);
  fg.addColorStop(0, P.frame[0]); fg.addColorStop(0.5, P.frame[1]); fg.addColorStop(1, P.frame[2]);
  x.fillStyle = fg;
  const R = bw / 2 - 0.5;
  x.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 2 + k * Math.PI / 3; x.lineTo(bw / 2 + R * Math.cos(a), bw / 2 + R * Math.sin(a)); } x.closePath();
  x.fill();
  const r = seeded(91);
  for (let i = 0; i < 24; i++) {
    x.strokeStyle = `rgba(255,255,255,${0.015 + r() * 0.03})`; x.lineWidth = (0.5 + r()) * dpr;
    const Y = r() * bw; x.beginPath(); x.moveTo(bw * 0.1, Y); x.bezierCurveTo(bw * 0.35, Y + (r() - 0.5) * 8 * dpr, bw * 0.65, Y + (r() - 0.5) * 8 * dpr, bw * 0.9, Y); x.stroke();
  }
  // the inlay: the outline of the whole board of cells, drawn as a thick line under them
  x.save(); x.lineJoin = 'round';
  for (let cell = 0; cell < G.size; cell++) {
    const [cx, cy] = hexCellXY(G, cell, bw, sq, orient);
    hexPath(x, cx, cy, s + 2.2 * dpr); x.fillStyle = P.inlay; x.fill();
  }
  x.restore();
  // the cells: three shades, each with a soft bevel (light top-left, dark bottom-right)
  for (let cell = 0; cell < G.size; cell++) {
    const [cx, cy] = hexCellXY(G, cell, bw, sq, orient), shade = G.colorOf(cell);
    const col = P.cell[[0, 1, 2][shade]];
    hexPath(x, cx, cy, s - 0.4 * dpr); x.fillStyle = col; x.fill();
    const g = x.createLinearGradient(cx - s, cy - s, cx + s, cy + s);
    g.addColorStop(0, 'rgba(255,255,255,0.18)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(${P.edge},0.22)`);
    x.fillStyle = g; x.fill();
    x.strokeStyle = `rgba(${P.edge},0.45)`; x.lineWidth = Math.max(1, s * 0.05); x.stroke();
    if (P.glow) { x.strokeStyle = P.glow; x.globalAlpha = 0.25; x.lineWidth = Math.max(1, s * 0.03); hexPath(x, cx, cy, s * 0.82); x.stroke(); x.globalAlpha = 1; }
  }
  if (coords) {
    // file letters under the bottom cell of each file; rank numbers beside the left edge (a1..a6, then b7..f11)
    x.font = `700 ${Math.round(Math.max(8 * dpr, sq * 0.3))}px ${F_DISPLAY}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = `rgba(${P.coord},0.85)`;
    const files = 'abcdefghikl', o = orient ? -1 : 1;
    for (let fi = 0; fi < 11; fi++) {
      const len = 11 - Math.abs(fi - 5), bottom = G.cellOf(files[fi] + (orient ? len : 1));
      const [cx, cy] = hexCellXY(G, bottom, bw, sq, orient);
      x.fillText(files[fi], cx, cy + sq * 0.78);
    }
    const left = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'b7', 'c8', 'd9', 'e10', 'f11'];
    const right = ['l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'k7', 'i8', 'h9', 'g10', 'f11'];
    (orient ? right : left).forEach((n, k) => {
      const [cx, cy] = hexCellXY(G, G.cellOf(n), bw, sq, orient);
      x.fillText(String(k + 1), cx + (k < 6 ? -1.35 : -0.95) * s, cy + (k < 6 ? 0 : -0.5) * sq);
    });
  }
  return c;
}
/** A small board for the style menu with a few pieces on it. */
function hexBoardPreview(style, size) {
  const V = VARIANTS.glinski, sq = Math.floor(size / 11.6);
  const c = drawHexBoard(V, 0, size, 0, sq, L.dpr, style, false), x = c.getContext('2d');
  for (const [ch, n] of [['k', 'g10'], ['q', 'e10'], ['b', 'f9'], ['p', 'e7'], ['n', 'h9'], ['P', 'f5'], ['B', 'f2'], ['Q', 'e1'], ['K', 'g1'], ['N', 'd1']]) {
    const [cx, cy] = hexCellXY(V.grid, V.grid.cellOf(n), size, sq, 0);
    x.drawImage(makePieceSprite(ch, sq, HEX_PIECES_ID), cx - sq / 2, cy - sq / 2);
  }
  return c;
}
