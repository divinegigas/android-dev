'use strict';
// Kingsroad Academy: how shogi looks. The board (kaya wood with ruled lines and four star points) and the
// five-sided wooden pieces. Pieces come in two faces, switched with SAVE.shogiKanji:
//   learner icons (default): a letter, plus a little map of where the piece can go (dots = one step,
//                            arrows = as far as it likes). Promoted pieces are drawn in red.
//   kanji:                   the traditional characters (red when promoted).
// Sprites are drawn pointing up; the board turns the ones facing the other way (art.js blitPiece).
// Loaded before art.js; everything here runs at draw time and uses art.js helpers (canvas, seeded).

const F_KANJI = '"Noto Serif CJK JP", "Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", "Noto Sans CJK JP", "WenQuanYi Zen Hei", serif';
const SHOGI_KANJI = { P: '歩', L: '香', N: '桂', S: '銀', G: '金', B: '角', R: '飛', K: '王', k: '玉',
  '+P': 'と', '+L': '杏', '+N': '圭', '+S': '全', '+B': '馬', '+R': '龍' };
const SHOGI_NAMES = { P: 'PAWN', L: 'LANCE', N: 'KNIGHT', S: 'SILVER', G: 'GOLD', B: 'BISHOP', R: 'ROOK', K: 'KING',
  '+P': 'TOKIN', '+L': 'GOLD LANCE', '+N': 'GOLD KNIGHT', '+S': 'GOLD SILVER', '+B': 'HORSE', '+R': 'DRAGON' };
/** Traditional sets have bigger pieces for bigger ranks. */
const SHOGI_SCALE = { K: 1, R: 0.96, B: 0.96, G: 0.93, S: 0.93, N: 0.9, L: 0.88, P: 0.85 };
// where each piece can go, from Sente's side: s = single steps [dx, dy up], r = slides (as far as it likes)
const SG_GOLD_V = [[-1, 1], [0, 1], [1, 1], [-1, 0], [1, 0], [0, -1]];
const SG_ORTH_V = [[0, 1], [0, -1], [1, 0], [-1, 0]], SG_DIAG_V = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
const SHOGI_MOVES = {
  P: { s: [[0, 1]] }, L: { r: [[0, 1]] }, N: { s: [[-1, 2], [1, 2]] }, S: { s: [[-1, 1], [0, 1], [1, 1], [-1, -1], [1, -1]] },
  G: { s: SG_GOLD_V }, K: { s: SG_ORTH_V.concat(SG_DIAG_V) }, B: { r: SG_DIAG_V }, R: { r: SG_ORTH_V },
  '+P': { s: SG_GOLD_V }, '+L': { s: SG_GOLD_V }, '+N': { s: SG_GOLD_V }, '+S': { s: SG_GOLD_V },
  '+B': { r: SG_DIAG_V, s: SG_ORTH_V }, '+R': { r: SG_ORTH_V, s: SG_DIAG_V },
};

// ------------------------------------------------------------ prizes: shogi boards and piece styles
// (COSMETICS.shogiBoards / shogiPieces in game.js). Placeholders for now: the same board and pieces in new colours.
const SHOGI_BOARDS = {
  kaya: { frame: ['#7a0a1c', '#4a0410', '#2a0208'], wood: ['#f6d48a', '#eabf6c', '#f2cb7c'], grain: '150,90,30', line: '40,20,6', inlay: '#e8b850', coord: '255,226,200' },
  sakura: { frame: ['#d94a86', '#a3245e', '#6e1240'], wood: ['#ffe4ee', '#f9c9da', '#ffd9e6'], grain: '200,80,130', line: '110,30,70', inlay: '#ffffff', coord: '255,235,245' },
  ink: { frame: ['#2b2f3a', '#15171d', '#08090c'], wood: ['#d9dde4', '#c3c9d3', '#d0d5dd'], grain: '60,70,90', line: '15,18,26', inlay: '#ff2a48', coord: '230,235,245' },
  lacquer: { frame: ['#1a1a1a', '#0a0a0a', '#000000'], wood: ['#ffe27a', '#e8b234', '#f7cf55'], grain: '140,80,0', line: '60,30,0', inlay: '#ff2a48', coord: '255,215,120' },
};
const SHOGI_PIECE_STYLES = {
  boxwood: { face: ['#fff0c8', '#f2cf88', '#ddb064'], edge: '#8a5520', line: '#5a3210', ink: '#1c1008', promo: '#c8102e' },
  cherry: { face: ['#ffe6ee', '#f7bccf', '#e893ae'], edge: '#9c3a5c', line: '#6e1f3a', ink: '#3a0a1e', promo: '#d0004a' },
  ebony: { face: ['#4a4a52', '#2c2c32', '#18181c'], edge: '#0a0a0c', line: '#000000', ink: '#f4efe4', promo: '#ff4a62' },
  jade: { face: ['#dff7e6', '#9ed9b4', '#6cbf8e'], edge: '#2c6e48', line: '#1a4a2e', ink: '#0e2a1a', promo: '#c8102e' },
  gilded: { face: ['#fff6c2', '#ffd64a', '#e0a000'], edge: '#8a5a00', line: '#5a3a00', ink: '#2a1600', promo: '#d0002a' },
};
let SHOGI_BOARD_ID = 'kaya', SHOGI_PIECES_ID = 'boxwood';

/** The board: a crimson lacquer frame with a gold inlay, kaya wood, ruled lines, star points, and the
 *  coordinates the move list uses (files 9..1 along the top, ranks a..i down the right side). */
function drawShogiBoard(orient, bw, fr, sq, dpr, style = SHOGI_BOARD_ID) {
  const c = canvas(bw, bw), x = c.getContext('2d'), n = sq * 9, P = SHOGI_BOARDS[style] || SHOGI_BOARDS.kaya;
  // frame
  const fg = x.createLinearGradient(0, 0, bw, bw);
  fg.addColorStop(0, P.frame[0]); fg.addColorStop(0.5, P.frame[1]); fg.addColorStop(1, P.frame[2]);
  x.fillStyle = fg; x.fillRect(0, 0, bw, bw);
  x.strokeStyle = 'rgba(255,255,255,0.18)'; x.lineWidth = 1 * dpr; x.strokeRect(0.5 * dpr, 0.5 * dpr, bw - dpr, bw - dpr);
  // kaya wood: warm yellow with soft wavy grain
  const wg = x.createLinearGradient(fr, fr, fr + n, fr + n);
  wg.addColorStop(0, P.wood[0]); wg.addColorStop(0.5, P.wood[1]); wg.addColorStop(1, P.wood[2]);
  x.fillStyle = wg; x.fillRect(fr, fr, n, n);
  x.save(); x.beginPath(); x.rect(fr, fr, n, n); x.clip();
  const r = seeded(31);
  for (let i = 0; i < 46; i++) {
    x.strokeStyle = `rgba(${P.grain},${0.05 + r() * 0.08})`; x.lineWidth = (0.6 + r() * 1.6) * dpr;
    const X = fr + r() * n, amp = (4 + r() * 10) * dpr;
    x.beginPath(); x.moveTo(X, fr);
    x.bezierCurveTo(X + amp, fr + n * 0.33, X - amp, fr + n * 0.66, X + amp * 0.4, fr + n); x.stroke();
  }
  const lg = x.createRadialGradient(fr + n * 0.4, fr + n * 0.3, 0, fr + n * 0.4, fr + n * 0.3, n * 0.9);
  lg.addColorStop(0, 'rgba(255,245,210,0.22)'); lg.addColorStop(1, 'rgba(120,60,10,0.12)');
  x.fillStyle = lg; x.fillRect(fr, fr, n, n);
  x.restore();
  // ruled lines and the four star points
  x.strokeStyle = `rgba(${P.line},0.85)`; x.lineWidth = Math.max(1, 1.1 * dpr);
  x.beginPath();
  for (let i = 0; i <= 9; i++) {
    const p = Math.round(fr + i * sq) + 0.5;
    x.moveTo(p, fr); x.lineTo(p, fr + n); x.moveTo(fr, p); x.lineTo(fr + n, p);
  }
  x.stroke();
  x.lineWidth = 2.2 * dpr; x.strokeRect(fr, fr, n, n);
  x.fillStyle = `rgba(${P.line},0.95)`;
  for (const [i, j] of [[3, 3], [6, 3], [3, 6], [6, 6]]) { x.beginPath(); x.arc(fr + i * sq, fr + j * sq, 2.6 * dpr, 0, Math.PI * 2); x.fill(); }
  // gold inlay around the playing area
  x.strokeStyle = P.inlay; x.lineWidth = 1.4 * dpr; x.strokeRect(fr - 3.5 * dpr, fr - 3.5 * dpr, n + 7 * dpr, n + 7 * dpr);
  // coordinates
  x.font = `700 ${Math.round(fr * 0.62)}px ${F_HEAD}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = `rgba(${P.coord},0.85)`;
  for (let i = 0; i < 9; i++) {
    x.fillText(String(orient ? i + 1 : 9 - i), fr + sq * i + sq / 2, fr / 2 - 0.5 * dpr);
    x.fillText('abcdefghi'[orient ? 8 - i : i], bw - fr / 2, fr + sq * i + sq / 2);
  }
  return c;
}

/** One shogi piece, pointing up, filling a `size` square. `ch` is the SFEN letter ('P', '+r', 'k'...). */
function makeShogiSprite(ch, size, kanji = SAVE.shogiKanji, style = SHOGI_PIECES_ID) {
  const c = canvas(size, size), x = c.getContext('2d'), Q = SHOGI_PIECE_STYLES[style] || SHOGI_PIECE_STYLES.boxwood;
  const gote = ch !== ch.toUpperCase(), key = ch.toUpperCase(), base = key.replace('+', ''), promoted = key[0] === '+';
  x.scale(size / 100, size / 100);
  const s = SHOGI_SCALE[base], w = 78 * s, h = 92 * s, cx = 50, top = 50 - h / 2 + 1, bot = 50 + h / 2 - 2;
  const outline = dy => {
    x.beginPath();
    x.moveTo(cx, top + dy);
    x.lineTo(cx + w * 0.4, top + h * 0.2 + dy);
    x.lineTo(cx + w * 0.5, bot + dy);
    x.lineTo(cx - w * 0.5, bot + dy);
    x.lineTo(cx - w * 0.4, top + h * 0.2 + dy);
    x.closePath();
  };
  // the edge (thickness), then the face
  x.fillStyle = 'rgba(0,0,0,0.35)'; outline(5); x.fill();
  x.fillStyle = Q.edge; outline(3); x.fill();
  const g = x.createLinearGradient(cx - w / 2, top, cx + w / 2, bot);
  g.addColorStop(0, Q.face[0]); g.addColorStop(0.55, Q.face[1]); g.addColorStop(1, Q.face[2]);
  x.fillStyle = g; outline(0); x.fill();
  x.strokeStyle = Q.line; x.lineWidth = 1.8; x.lineJoin = 'round'; outline(0); x.stroke();
  // a soft bevel highlight
  x.strokeStyle = 'rgba(255,255,255,0.6)'; x.lineWidth = 1.2;
  x.beginPath(); x.moveTo(cx - w * 0.44, bot - 2); x.lineTo(cx - w * 0.35, top + h * 0.22); x.lineTo(cx, top + 2.5); x.stroke();
  const ink = promoted ? Q.promo : Q.ink;
  x.fillStyle = ink; x.strokeStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (kanji) {
    const glyph = base === 'K' && gote ? SHOGI_KANJI.k : SHOGI_KANJI[key];
    x.font = `700 ${Math.round(h * 0.5)}px ${F_KANJI}`;
    x.fillText(glyph, cx, top + h * 0.6);
    return c;
  }
  // learner face: the letter up top, the move map below
  const label = (promoted ? '+' : '') + base;
  x.font = `700 ${Math.round((promoted ? 27 : 31) * s)}px ${F_HEAD}`;
  x.fillText(label, cx, top + h * 0.37);
  const my = top + h * 0.75, sp = 8.2 * s, dot = 3.1 * s, mv = SHOGI_MOVES[key];
  x.globalAlpha = 0.35; x.fillRect(cx - dot, my - dot, dot * 2, dot * 2); x.globalAlpha = 1; // the piece itself
  for (const [dx, dy] of mv.s || []) { x.beginPath(); x.arc(cx + dx * sp, my - dy * sp, dot, 0, Math.PI * 2); x.fill(); }
  x.lineWidth = 2.4 * s; x.lineCap = 'round';
  for (const [dx, dy] of mv.r || []) {
    const len = Math.hypot(dx, dy), ux = dx / len, uy = -dy / len, L2 = sp * (dx && dy ? 2.1 : 1.9);
    const ex = cx + ux * L2, ey = my + uy * L2, a = 3.6 * s;
    x.beginPath(); x.moveTo(cx + ux * dot * 1.2, my + uy * dot * 1.2); x.lineTo(ex - ux * a * 0.6, ey - uy * a * 0.6); x.stroke();
    x.beginPath(); x.moveTo(ex + ux * a * 0.5, ey + uy * a * 0.5); x.lineTo(ex - ux * a + uy * a, ey - uy * a - ux * a); x.lineTo(ex - ux * a - uy * a, ey - uy * a + ux * a); x.closePath(); x.fill();
  }
  return c;
}

/** A small shogi board with a few pieces on it, for the style menu and the tier ceremony. */
function shogiBoardPreview(style, size, pieces = SHOGI_PIECES_ID) {
  const fr = Math.round(size * 0.04), sq = Math.floor((size - fr * 2) / 9), bw = sq * 9 + fr * 2;
  const c = drawShogiBoard(0, bw, fr, sq, 1, style), x = c.getContext('2d');
  const put = (ch, f, r) => {
    const img = makeShogiSprite(ch, sq, false, pieces), px = fr + (9 - f) * sq, py = fr + 'abcdefghi'.indexOf(r) * sq;
    if (ch === ch.toUpperCase()) x.drawImage(img, px, py);
    else { x.save(); x.translate(px + sq / 2, py + sq / 2); x.rotate(Math.PI); x.drawImage(img, -sq / 2, -sq / 2); x.restore(); }
  };
  [['k', 5, 'a'], ['g', 4, 'a'], ['p', 5, 'c'], ['p', 3, 'd'], ['P', 7, 'f'], ['B', 8, 'h'], ['R', 2, 'h'], ['K', 5, 'i'], ['G', 6, 'i']].forEach(a => put(...a));
  return c;
}

/** Every shogi piece letter (both sides), for the sprite atlas. */
const SHOGI_CHARS = (() => {
  const out = [];
  for (const k of ['P', 'L', 'N', 'S', 'G', 'B', 'R', 'K', '+P', '+L', '+N', '+S', '+B', '+R']) out.push(k, k.toLowerCase());
  return out;
})();
