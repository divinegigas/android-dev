'use strict';
// Jingle Klondike: background music. Christmas tracks written as patterns below and
// synthesized live with Web Audio. Six are arrangements of traditional public-domain
// carols (Jingle Bells, Deck the Halls, God Rest Ye Merry Gentlemen, Joy to the World,
// We Wish You a Merry Christmas, Good King Wenceslas); three are original tunes.
//
// A song is a list of sections; a section is a list of bars; a bar has 16 steps (16th notes),
// or song.steps (12 for a waltz) per instrument line:
//   k / s / h / c   drums: kick, snare, hi-hat ('x' closed, 'o' open), crash. '.' = rest.
//   j               sleigh bells ('x' shake, 'o' long shake)
//   g               guitar tokens, notes in semitones above the song root:
//                   '0m' palm-muted chug, '3:2' power chord held 2 steps, '.' rest
//   b               bass tokens (same format); if missing, bass doubles the guitar
//   l               lead tokens, notes above root + 24 (song.leadTone: synth, sax, whistle, melodica,
//                   brass, choir, bell)
//   n               glockenspiel / celesta tokens, notes above root + 36
//   u               tubular bells (church chimes), notes above root + 12
//   a               arpeggio synth tokens, notes above root + 24
//   p               pad tokens, notes above root + 12 (song.padTone 'choir': a sung chord, token '0:16^M')
//   e               electric piano chords, notes above root + 12   (token '0:4^m7' = m7 chord held 4 steps;
//                   song.keys 'organ' plays them on an organ)
//   q               clean twangy guitar chords, above root + 12, same chord tokens
//   w               twangy clean lead guitar with a little bend, above root + 24
//   r / x           ride cymbal, hand clap ('x' = hit)
// Song options: kit ('rock' | 'boom' | 'reggae' | 'country' | 'jazz'), bassType ('saw' | 'sub' | 'round' |
// 'upright'), swing8 / swing16 (delay of the off-beat, in steps), crackle (vinyl crackle bed).

const SONGS = [];

// Moves every note in a token string by n semitones ('0m 3:2 .' -> '5m 8:2 .').
const tr = (str, n) => str.split(/\s+/).map(t => t === '.' ? t : t.replace(/^-?\d+/, v => String(+v + n))).join(' ');
const rep = (str, times) => Array(times).fill(str).join(' ');
// Position helpers: at({0: '0:4', 8: '5:4'}) puts tokens on those steps; hits([0, 7]) makes a drum line.
const at = (map, n = 16) => { const a = Array(n).fill('.'); for (const k in map) a[+k] = map[k]; return a.join(' '); };
const hits = (steps, ch = 'x', n = 16) => { const a = Array(n).fill('.'); for (const s of steps) a[s] = ch; return a.join(''); };
const every = (step, ch = 'x', n = 16) => hits([...Array(n / step).keys()].map(i => i * step), ch, n);

/** A tune written as 'note:length' tokens ('r:4' = rest), cut into bars of n steps. '|' is just for reading. */
function mel(str, n = 16) {
  const toks = str.split(/\s+/).filter(t => t && t !== '|');
  const out = [];
  let pos = 0;
  for (const t of toks) {
    const [note, len] = t.split(':');
    const bar = Math.floor(pos / n);
    while (out.length <= bar) out.push(Array(n).fill('.'));
    if (note !== 'r') out[bar][pos % n] = `${note}:${len}`;
    pos += +len;
  }
  if (pos % n) throw new Error('tune does not fill its last bar: ' + str.slice(0, 40));
  return out.map(b => b.join(' '));
}

/** Chords, one bar each: '0 5 2d7 9m|7' -> [[[0,'M']], [[5,'M']], [[2,'d7']], [[9,'m'],[7,'M']]] ('|' = two halves). */
function prog(str) {
  return str.trim().split(/\s+/).map(bar => bar.split('|').map(c => {
    const m = /^(-?\d+)(.*)$/.exec(c);
    return [+m[1], m[2] || 'M'];
  }));
}
/** The chord at each half of a bar: [[n, q], [n, q]]. */
const halves = bar => [bar[0], bar[1] || bar[0]];

(() => {
  // ---------------------------------------------------------------- JINGLE BELLS (rock'n'roll)
  // G major, 160 BPM. Sleigh bells on every beat, boogie bass, guitar chops on 2 and 4,
  // the verse on a twangy guitar and the chorus on big brass with a glockenspiel on top.
  const VERSE = mel(`-5:4 4:4 2:4 0:4 | -5:12 -5:2 -5:2 | -5:4 4:4 2:4 0:4 | -3:16 |
    -3:4 5:4 4:4 2:4 | -1:16 | 7:4 7:4 5:4 2:4 | 4:16 |
    -5:4 4:4 2:4 0:4 | -5:16 | -5:4 4:4 2:4 0:4 | -3:12 -3:4 |
    -3:4 5:4 4:4 2:4 | 7:4 7:4 7:4 7:4 | 9:4 7:4 5:4 2:4 | 0:8 7:8`);
  const CHORUS = mel(`4:4 4:4 4:8 | 4:4 4:4 4:8 | 4:4 7:4 0:6 2:2 | 4:16 |
    5:4 5:4 5:6 5:2 | 5:4 4:4 4:4 4:2 4:2 | 4:4 2:4 2:4 4:4 | 2:8 7:8 |
    4:4 4:4 4:8 | 4:4 4:4 4:8 | 4:4 7:4 0:6 2:2 | 4:16 |
    5:4 5:4 5:4 5:4 | 5:4 4:4 4:4 4:2 4:2 | 7:4 7:4 5:4 2:4 | 0:16`);
  const VC = prog('0 0 0 5 5 7 7 0 0 0 0 5 5 7 2d7 7');
  const CC = prog('0 0 0 0 5 0 2d7 7 0 0 0 0 5 0 7 0');
  const boogie = bar => { const [[a], [b]] = halves(bar); return at({ 0: `${12 + a}:2`, 2: `${16 + a}:2`, 4: `${19 + a}:2`, 6: `${21 + a}:2`, 8: `${12 + b}:2`, 10: `${16 + b}:2`, 12: `${19 + b}:2`, 14: `${21 + b}:2` }); };
  const chop = bar => { const [[a, qa], [b, qb]] = halves(bar); return at({ 4: `${a}:2^${qa}`, 12: `${b}:2^${qb}`, 14: `${b}:1^${qb}` }); };
  const D = { k: hits([0, 6, 8]), s: hits([4, 12]), h: every(2), j: every(4, 'o') };
  const D2 = { k: hits([0, 6, 8, 10]), s: hits([4, 12]), h: every(2), j: 'x.xxx.xxx.xxx.xx' };
  SONGS.push({
    id: 'sleigh', title: 'JINGLE BELLS', bpm: 160, root: 43, gain: 1.3, kit: 'country', bassType: 'upright', leadTone: 'brass',
    style: "Sleigh-bell rock'n'roll • G major • 160 BPM", color: '#d4202c', color2: '#ffe08a',
    sections: [
      [
        { j: 'x.xxx.xxx.xxx.xx', n: at({ 0: '0:2', 2: '4:2', 4: '7:2', 6: '12:2', 8: '7:2', 10: '4:2', 12: '7:4' }) },
        { j: 'x.xxx.xxx.xxx.xx', n: at({ 0: '2:2', 2: '6:2', 4: '9:2', 6: '14:4' }), s: hits([8, 10, 12, 13, 14, 15]), k: hits([0, 8]) },
      ],
      VERSE.map((w, i) => ({ ...D, c: i % 8 === 0 ? hits([0]) : undefined, b: boogie(VC[i]), q: chop(VC[i]), w })),
      CHORUS.map((l, i) => ({ ...D2, c: i % 4 === 0 ? hits([0]) : undefined, b: boogie(CC[i]), q: chop(CC[i]), l, n: i % 8 < 4 ? l : undefined })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- DECK THE HALLS (synthwave)
  // F major, 116 BPM. Pulsing bass, a glassy arpeggio and a choir under the tune: first round
  // on a glockenspiel, second round on a soaring synth lead.
  const TUNE = mel(`7:6 5:2 4:4 2:4 | 0:4 2:4 4:4 0:4 | 2:2 4:2 5:2 2:2 4:6 2:2 | 0:4 -1:4 0:8 |
    7:6 5:2 4:4 2:4 | 0:4 2:4 4:4 0:4 | 2:2 4:2 5:2 2:2 4:6 2:2 | 0:4 -1:4 0:8 |
    2:6 4:2 5:4 2:4 | 4:6 5:2 7:4 2:4 | 4:2 6:2 7:4 9:2 11:2 12:4 | 11:4 9:4 7:8 |
    7:6 5:2 4:4 2:4 | 0:4 2:4 4:4 0:4 | 5:2 5:2 5:2 5:2 4:6 2:2 | 0:4 -1:4 0:8`);
  const DC = prog('0 0 5|0 7|0 0 0 5|0 7|0 7 0|7 2|7 7 0 0 5|0 7|0');
  const pulse = bar => { const [[a], [b]] = halves(bar); const m = {}; for (let s = 0; s < 16; s += 2) m[s] = `${12 + (s < 8 ? a : b)}:2`; return at(m); };
  const arp = bar => { const [[a, qa]] = halves(bar), t = qa === 'm' ? 3 : 4; return [-12, t - 12, -5, 0, -5, t - 12, -5, 0, -12, t - 12, -5, 0, t, 0, -5, t - 12].map(x => x + a).join(' '); };
  const choir = bar => { const [[a, qa], [b, qb]] = halves(bar); return a === b ? at({ 0: `${a}:16^${qa}` }) : at({ 0: `${a}:8^${qa}`, 8: `${b}:8^${qb}` }); };
  const DF = { k: every(4), h: hits([2, 6, 10, 14], 'o'), j: every(2) };
  const DF2 = { k: every(4), s: hits([4, 12]), h: hits([2, 6, 10, 14], 'o'), j: 'xxxxxxxxxxxxxxxx' };
  SONGS.push({
    id: 'halls', title: 'DECK THE HALLS', bpm: 116, root: 41, gain: 1.32, padTone: 'choir',
    style: 'Synthwave • F major • 116 BPM', color: '#1fae5b', color2: '#ff4fd8',
    sections: [
      [0, 1, 2, 3].map(i => ({ a: arp(DC[i]), p: choir(DC[i]), s: i === 3 ? hits([8, 10, 12, 13, 14, 15]) : undefined })),
      TUNE.map((n, i) => ({ ...DF, c: i % 4 === 0 ? hits([0]) : undefined, b: pulse(DC[i]), a: arp(DC[i]), p: choir(DC[i]), n })),
      TUNE.map((l, i) => ({ ...DF2, c: i % 4 === 0 ? hits([0]) : undefined, b: pulse(DC[i]), a: arp(DC[i]), p: choir(DC[i]), l, n: i >= 12 ? l : undefined })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- GOD REST YE MERRY (heavy rock)
  // E minor, 150 BPM. Church bells and a choir open it, then chugging guitars, the carol on a
  // screaming synth lead, a riff break, and the carol again with bells ringing on top.
  const CAROL = mel(`0:4 7:4 7:4 5:4 | 3:4 2:4 0:4 -2:4 | 0:4 2:4 3:4 5:4 | 7:12 0:4 |
    0:4 7:4 7:4 5:4 | 3:4 2:4 0:4 -2:4 | 0:4 2:4 3:4 5:4 | 7:12 7:4 |
    8:4 5:4 7:4 8:4 | 10:4 12:4 7:4 5:4 | 3:4 0:4 2:4 3:4 | 5:8 3:4 5:4 |
    7:4 8:4 10:4 12:4 | 7:4 5:4 3:4 2:4 | 0:4 -2:4 3:4 2:4 | 0:16`);
  const GC = prog('0 0|-2 -4|-2 7 0 0|-2 -4|-2 7 -4 -2|7 0 5 3|-4 7 0|-2 0');
  const pc = bar => { const [[a], [b]] = halves(bar); return `${rep(`${a}:2 .`, 4)} ${rep(`${b}:2 .`, 4)}`; };
  const RIFF = '0m 0m 7:2 . 0m 0m 5:2 . 0m 0m 3:2 . 2:2 . 3:2 .';
  const RIFF2 = '0m 0m 7:2 . 0m 0m 8:2 . 0m 0m 10:2 . 8:2 . 7:2 .';
  const DR = { k: 'x..x..x...x.x..x', s: hits([4, 12]), h: every(2) };
  const DCH = { k: every(2), s: hits([4, 12]), h: 'o.x.x.x.o.x.x.x.' };
  const bells = bar => { const [[a]] = halves(bar); return at({ 0: `${a + 12}:16` }); };
  const sing = bar => { const [[a], [b]] = halves(bar); return a === b ? at({ 0: `${a}:16^p` }) : at({ 0: `${a}:8^p`, 8: `${b}:8^p` }); }; // open fifths
  const riffBars = [
    { ...DR, c: hits([0]), g: RIFF }, { ...DR, g: RIFF2 }, { ...DR, g: RIFF },
    { ...DR, s: '....x.......xxxx', g: '0m 0m 7:2 . 0m 0m 5:2 . 3:4 . . . 2:4 . . .', l: at({ 12: '0:4' }) },
  ];
  SONGS.push({
    id: 'rest', title: 'GOD REST YE MERRY', bpm: 150, root: 40, gain: 1, padTone: 'choir',
    style: 'Heavy rock & church bells • E minor • 150 BPM', color: '#8a0f1c', color2: '#e8c070',
    sections: [
      [
        { u: at({ 0: '12:8', 8: '7:8' }), p: at({ 0: '0:16^m' }) },
        { u: at({ 0: '8:8', 8: '7:8' }), p: at({ 0: '-4:16^M' }) },
        { u: at({ 0: '12:8', 8: '7:8' }), p: at({ 0: '0:16^m' }), k: hits([0, 8]) },
        { u: at({ 0: '7:16' }), p: at({ 0: '7:16^M' }), k: every(4), s: hits([8, 10, 12, 13, 14, 15]), l: at({ 12: '0:4' }) },
      ],
      CAROL.map((l, i) => ({ ...DCH, c: i % 4 === 0 ? hits([0]) : undefined, g: pc(GC[i]), l })),
      riffBars,
      CAROL.map((l, i) => ({ ...DCH, c: i % 4 === 0 ? hits([0]) : undefined, g: pc(GC[i]), l, u: bells(GC[i]), p: sing(GC[i]) })),
      riffBars,
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- JOY TO THE WORLD (big-band swing)
  // D major, 140 BPM, swung 8ths. Ride cymbal, walking bass, piano comping, sleigh bells on 2 and 4,
  // the carol on a brass section, then again on glockenspiel over a choir.
  const JOY = mel(`12:8 11:6 9:2 | 7:12 5:4 | 4:8 2:8 | 0:12 7:4 |
    9:12 9:4 | 11:12 11:4 | 12:12 12:4 | 12:4 11:4 9:4 7:4 |
    7:6 5:2 4:4 12:4 | 12:4 11:4 9:4 7:4 | 7:6 5:2 4:4 4:4 | 4:4 4:4 4:4 4:2 5:2 |
    7:12 5:2 4:2 | 2:4 2:4 2:4 2:2 4:2 | 5:12 4:2 2:2 | 0:4 12:8 9:4 |
    7:6 5:2 4:4 5:4 | 4:8 2:8 | 0:16 | r:16`);
  const JC = prog('0 5|7 7 0 5 7d7 0 0 0|7d7 0 0|7d7 0 7d7 7d7 0 0|5 0|7d7 0|7d7 0 0');
  const walk = (bar, next) => {
    const [[a], [b]] = halves(bar), nx = halves(next)[0][0];
    const notes = a === b ? [a, a + 4, a + 7, nx + 11] : [a, a + 7, b, b + 4];
    return at({ 0: `${12 + notes[0]}:4`, 4: `${12 + notes[1]}:4`, 8: `${12 + notes[2]}:4`, 12: `${12 + notes[3]}:4` });
  };
  const comp = bar => { const [[a, qa], [b, qb]] = halves(bar); const q = x => x === 'M' ? 'M7' : x; return at({ 0: `${a}:2^${q(qa)}`, 6: `${a}:2^${q(qa)}`, 10: `${b}:3^${q(qb)}` }); };
  const SW = { r: hits([0, 4, 6, 8, 12, 14]), k: hits([0, 8]), s: hits([6, 14]), j: hits([4, 12], 'o') };
  const jw = i => walk(JC[i], JC[(i + 1) % JC.length]);
  SONGS.push({
    id: 'joy', title: 'JOY TO THE WORLD', bpm: 140, root: 38, gain: 1.75, kit: 'jazz', bassType: 'upright', leadTone: 'brass',
    swing8: 0.6, padTone: 'choir',
    style: 'Big-band swing • D major • 140 BPM', color: '#e8b020', color2: '#c81e3a',
    sections: [
      [
        { ...SW, b: jw(16), e: comp(JC[16]), n: at({ 0: '0:2', 2: '-1:2', 4: '-3:2', 6: '-5:2', 8: '-7:4', 12: '-8:4' }) },
        { ...SW, b: jw(17), e: comp(JC[17]), n: at({ 0: '-10:4', 4: '-8:4', 8: '-5:8' }) },
        { ...SW, b: jw(18), e: comp(JC[18]) },
        { ...SW, b: walk(JC[18], JC[0]), e: comp(JC[17]), c: hits([0]), s: hits([6, 10, 12, 14]) },
      ],
      JOY.map((l, i) => ({ ...SW, c: i % 8 === 0 ? hits([0]) : undefined, b: jw(i), e: comp(JC[i]), l })),
      JOY.map((n, i) => ({ ...SW, c: i % 8 === 0 ? hits([0]) : undefined, b: jw(i), e: comp(JC[i]), n, p: i >= 11 ? at({ 0: `${halves(JC[i])[0][0]}:16^M` }) : undefined, l: i >= 15 ? n : undefined })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- WE WISH YOU A MERRY CHRISTMAS (jazz waltz)
  // G major, waltz time (12 steps a bar), 160 BPM. Brushes and ride, bass on the one, piano on
  // two and three, sleigh bells, the tune on a warm sax, then on a glockenspiel.
  const W = 12;
  const WISH = mel(`0:4 0:2 2:2 0:2 -1:2 | -3:4 -3:4 -3:4 | 2:4 2:2 4:2 2:2 0:2 | -1:4 -5:4 -5:4 |
    4:4 4:2 5:2 4:2 2:2 | 0:4 -3:4 -5:2 -5:2 | -3:4 2:4 -1:4 | 0:8 -5:4 |
    0:4 0:4 0:4 | -1:8 -1:4 | 0:4 -1:4 -3:4 | -5:8 2:4 |
    4:4 2:4 0:4 | 7:4 -5:4 -5:2 -5:2 | -3:4 2:4 -1:4 | 0:8 -5:4`, W);
  const WC = prog('0 5 2d7 7 4d7 9m 5|7 0 0 7 9m 7 0 7 5|7 0');
  const oom = bar => { const [[a, qa], [b, qb]] = halves(bar); return at({ 4: `${a}:2^${qa}`, 8: `${b}:2^${qb}` }, W); };
  const wb = bar => { const [[a], [b]] = halves(bar); return at(a === b ? { 0: `${12 + a}:4`, 8: `${19 + a}:3` } : { 0: `${12 + a}:4`, 6: `${12 + b}:4` }, W); };
  const WD = { k: hits([0], 'x', W), r: hits([0, 4, 6, 8], 'x', W), s: hits([8], 'x', W), j: hits([4, 8], 'x', W) };
  SONGS.push({
    id: 'wish', title: 'WE WISH YOU A MERRY CHRISTMAS', bpm: 160, root: 43, gain: 2.25, steps: W, kit: 'jazz', bassType: 'upright',
    leadTone: 'sax', swing8: 0.3,
    style: 'Jazz waltz • G major • 3/4', color: '#2a6fdb', color2: '#f4f0ff',
    sections: [
      [
        { ...WD, b: wb(WC[0]), e: oom(WC[0]), n: at({ 0: '0:2', 2: '4:2', 4: '7:2', 6: '12:6' }, W) },
        { ...WD, b: wb(WC[1]), e: oom(WC[1]), n: at({ 0: '-3:2', 2: '0:2', 4: '5:2', 6: '9:6' }, W) },
        { ...WD, b: wb(WC[2]), e: oom(WC[2]) },
        { ...WD, b: wb(WC[3]), e: oom(WC[3]), l: at({ 8: '-5:4' }, W) },
      ],
      WISH.map((l, i) => ({ ...WD, c: i % 8 === 0 ? hits([0], 'x', W) : undefined, b: wb(WC[i]), e: oom(WC[i]), l })),
      WISH.map((n, i) => ({ ...WD, c: i % 8 === 0 ? hits([0], 'x', W) : undefined, b: wb(WC[i]), e: oom(WC[i]), n, l: i === 15 ? n : undefined })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- GOOD KING WENCESLAS (ska)
  // G major, 160 BPM. Organ and guitar skanking on the off-beats, a bouncing bass, the carol on a
  // brass section, and a glockenspiel joining in the second time round.
  const KING = mel(`0:4 0:4 0:4 2:4 | 0:4 0:4 -5:8 | -3:4 -5:4 -3:4 -1:4 | 0:8 0:8 |
    0:4 0:4 0:4 2:4 | 0:4 0:4 -5:8 | -3:4 -5:4 -3:4 -1:4 | 0:8 0:8 |
    7:4 5:4 4:4 2:4 | 4:4 2:4 0:8 | -3:4 -5:4 -3:4 -1:4 | 0:8 0:8 |
    -5:4 -5:4 -3:4 -1:4 | 0:4 0:4 2:8 | 7:4 5:4 4:4 2:4 | 0:8 5:8 | 0:16 | r:16`);
  const KC = prog('0 0|7 9m|7 0 0 0|7 9m|7 0 7 0 9m|7 0 7 0|2 7|5 0|5 0 7');
  const skank = bar => { const [[a, qa], [b, qb]] = halves(bar); return at({ 2: `${a}:1^${qa}`, 6: `${a}:1^${qa}`, 10: `${b}:1^${qb}`, 14: `${b}:1^${qb}` }); };
  const bounce = bar => { const [[a], [b]] = halves(bar); return a === b ? at({ 0: `${12 + a}:3`, 4: `${16 + a}:3`, 8: `${19 + a}:3`, 12: `${16 + a}:3` }) : at({ 0: `${12 + a}:3`, 4: `${19 + a}:3`, 8: `${12 + b}:3`, 12: `${19 + b}:3` }); };
  const SK = { k: hits([0, 8]), s: hits([4, 12]), h: every(2), j: hits([2, 6, 10, 14]) };
  SONGS.push({
    id: 'king', title: 'GOOD KING WENCESLAS', bpm: 160, root: 43, gain: 0.62, kit: 'reggae', bassType: 'round', leadTone: 'brass', keys: 'organ',
    style: 'Ska • G major • 160 BPM', color: '#7a2bd6', color2: '#ffd23a',
    sections: [
      [0, 0, 7, 0].map((n, i) => ({ ...SK, s: i === 3 ? hits([4, 10, 12, 13, 14, 15]) : SK.s, e: skank([[n, 'M']]), q: skank([[n, 'M']]), b: bounce([[n, 'M']]) })),
      KING.map((l, i) => ({ ...SK, c: i % 4 === 0 ? hits([0]) : undefined, e: skank(KC[i]), q: skank(KC[i]), b: bounce(KC[i]), l })),
      KING.map((l, i) => ({ ...SK, c: i % 4 === 0 ? hits([0]) : undefined, e: skank(KC[i]), q: skank(KC[i]), b: bounce(KC[i]), l, n: tr(l, 12) })),
    ],
    loopFrom: 1,
  });
})();

(() => {
  // ---------------------------------------------------------------- SNOWFALL SERENADE (lo-fi hip-hop, original)
  // C major, 78 BPM, swung 16ths. Dusty electric piano, deep sub bass, vinyl crackle, a soft
  // sleigh bell and a celesta melody like snow drifting past a window. Fmaj7 - Em7 - Dm7 - Cmaj7.
  const ch = prog('5M7 4m7 2m7 0M7');
  const keys = ([[n, q]]) => at({ 0: `${n}:6^${q}`, 8: `${n}:3^${q}`, 11: `${n}:4^${q}` });
  const sub = ([[n]]) => at({ 0: `${12 + n}:6`, 7: `${12 + n}:2`, 10: `${12 + n}:5` });
  const D1 = { k: hits([0, 7, 10]), s: hits([4, 12]), h: 'x.x.x.x.x.x.x.o.', j: hits([6, 14]) };
  const D2 = { k: hits([0, 3, 7, 10, 11]), s: hits([4, 12]), x: hits([12]), h: every(2), j: hits([6, 14]) };
  const HOOK = [
    at({ 0: '-3:3', 3: '0:1', 4: '4:4', 10: '5:2', 12: '4:4' }),
    at({ 0: '2:3', 3: '-1:1', 4: '-5:4', 10: '-1:2', 12: '2:4' }),
    at({ 0: '0:3', 3: '-3:1', 4: '-7:4', 8: '-3:2', 10: '0:2', 12: '5:4' }),
    at({ 0: '4:6', 6: '2:2', 8: '-1:4', 12: '-5:4' }),
  ];
  const HOOK2 = [
    at({ 0: '9:4', 4: '7:2', 6: '4:6', 12: '0:4' }),
    at({ 0: '7:4', 4: '4:2', 6: '2:6', 12: '-1:4' }),
    at({ 0: '5:4', 4: '2:2', 6: '0:2', 8: '-3:4', 12: '0:4' }),
    at({ 0: '7:16' }),
  ];
  SONGS.push({
    id: 'snowfall', title: 'SNOWFALL SERENADE', bpm: 78, root: 36, gain: 0.75, kit: 'boom', bassType: 'sub', padTone: 'choir',
    swing16: 0.2, crackle: true,
    style: 'Lo-fi hip-hop • C major • 78 BPM', color: '#7fc8ff', color2: '#ffffff',
    sections: [
      ch.map((c, i) => ({ e: keys(c), h: every(2), n: i === 3 ? at({ 8: '7:2', 10: '4:2', 12: '0:4' }) : undefined })),
      ch.map((c, i) => ({ ...(i % 2 ? D2 : D1), b: sub(c), e: keys(c) })),
      ch.map((c, i) => ({ ...(i % 2 ? D2 : D1), b: sub(c), e: keys(c), n: HOOK[i] })),
      ch.map((c, i) => ({ ...(i % 2 ? D2 : D1), b: sub(c), e: keys(c), n: HOOK2[i], p: at({ 0: `${c[0][0]}:16^${c[0][1] === 'm7' ? 'm' : 'M'}` }) })),
      ch.map((c, i) => ({ ...(i % 2 ? D2 : D1), b: sub(c), e: keys(c), n: HOOK[i] })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- TINSEL & CHROME (nu-disco, original)
  // C major, 120 BPM. Four on the floor, octave bass, claps, sleigh bells on every 16th, a choir pad,
  // a brass hook and a glockenspiel sparkling arpeggios. Dm7 - G7 - Cmaj7 - A7.
  const dc = prog('2m7 7d7 0M7 9d7');
  const oct = ([[n]]) => rep(`${12 + n}:1 . ${24 + n}:1 .`, 4);
  const sparkle = ([[n, q]]) => { const t = q === 'm7' ? 3 : 4, s = q === 'M7' ? 11 : 10; return rep([0, t, 7, s].map(x => x + n).join(' '), 4); };
  const pad = ([[n, q]]) => at({ 0: `${n}:16^${q}` });
  const FLOOR = { k: every(4), x: hits([4, 12]), h: hits([2, 6, 10, 14], 'o'), j: 'xxxxxxxxxxxxxxxx' };
  const BRASS = [
    at({ 0: '14:2', 2: '17:2', 4: '21:4', 8: '19:2', 10: '17:2', 12: '14:4' }),
    at({ 0: '11:2', 2: '14:2', 4: '17:4', 8: '19:2', 10: '17:2', 12: '14:2', 14: '11:2' }),
    at({ 0: '12:4', 4: '16:4', 8: '19:8' }),
    at({ 0: '21:2', 2: '19:2', 4: '16:2', 6: '13:2', 8: '9:8' }),
  ];
  SONGS.push({
    id: 'tinsel', title: 'TINSEL & CHROME', bpm: 120, root: 36, gain: 0.83, leadTone: 'brass', padTone: 'choir', bassType: 'round',
    style: 'Nu-disco • C major • 120 BPM', color: '#ff3d7f', color2: '#c0c8d8',
    sections: [
      dc.map((c, i) => ({ k: every(4), b: oct(c), n: sparkle(c), s: i === 3 ? hits([8, 10, 12, 13, 14, 15]) : undefined })),
      dc.map((c, i) => ({ ...FLOOR, c: i === 0 ? hits([0]) : undefined, b: oct(c), p: pad(c) })),
      dc.map((c, i) => ({ ...FLOOR, c: i === 0 ? hits([0]) : undefined, b: oct(c), p: pad(c), l: BRASS[i] })),
      dc.map((c, i) => ({ ...FLOOR, c: i % 2 === 0 ? hits([0]) : undefined, b: oct(c), l: BRASS[i], n: sparkle(c) })),
      dc.map((c, i) => ({ p: pad(c), n: sparkle(c), h: hits([2, 6, 10, 14], 'o'), j: every(2), s: i === 3 ? hits([8, 10, 12, 13, 14, 15]) : undefined })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- NORTH STAR CATHEDRAL (epic, original)
  // D minor, 92 BPM. A choir, tubular bells and a celesta ostinato build into half-time drums,
  // heavy guitars and a soaring lead. Dm - Bb - F - C.
  const nc = prog('0m -4 3 -2');
  const ost = ([[n, q]]) => { const t = q === 'm' ? 3 : 4; return at({ 0: `${n}:2`, 2: `${n + 7}:2`, 4: `${n + 12}:2`, 6: `${n + t}:2`, 8: `${n + 7}:2`, 10: `${n + 12}:2`, 12: `${n + t}:2`, 14: `${n + 7}:2` }); };
  const sung = ([[n, q]]) => at({ 0: `${n}:16^${q}` });
  const toll = ([[n]]) => at({ 0: `${n + 12}:8`, 8: `${n + 19}:8` });
  const HALF = { k: hits([0, 10]), s: hits([8]), h: every(2) };
  const BIG = { k: hits([0, 3, 6, 10]), s: hits([8]), h: hits([0, 4, 8, 12], 'o') };
  const SOAR = [
    at({ 0: '12:6', 6: '14:2', 8: '15:4', 12: '14:4' }),
    at({ 0: '10:8', 8: '12:2', 10: '10:2', 12: '9:4' }),
    at({ 0: '12:6', 6: '15:2', 8: '17:4', 12: '15:4' }),
    at({ 0: '14:8', 8: '12:8' }),
    at({ 0: '17:6', 6: '19:2', 8: '20:4', 12: '19:4' }),
    at({ 0: '17:8', 8: '15:4', 12: '14:4' }),
    at({ 0: '15:6', 6: '17:2', 8: '19:4', 12: '20:4' }),
    at({ 0: '19:8', 8: '21:8' }),
  ];
  const power = ([[n]]) => rep(`${n}:2 .`, 8);
  SONGS.push({
    id: 'northstar', title: 'NORTH STAR CATHEDRAL', bpm: 92, root: 38, gain: 1.25, padTone: 'choir',
    style: 'Epic choir & bells • D minor • 92 BPM', color: '#f4d77a', color2: '#2b3f8c',
    sections: [
      nc.map(c => ({ p: sung(c), u: toll(c), n: ost(c) })),
      nc.map((c, i) => ({ ...HALF, c: i === 0 ? hits([0]) : undefined, p: sung(c), n: ost(c), b: at({ 0: `${12 + c[0][0]}:16` }) })),
      [...nc, ...nc].map((c, i) => ({ ...BIG, c: i % 4 === 0 ? hits([0]) : undefined, g: power(c), p: sung(c), l: SOAR[i], u: i % 2 === 0 ? toll(c) : undefined })),
      nc.map((c, i) => ({ p: sung(c), u: toll(c), n: ost(c), k: hits([0]), s: i === 3 ? hits([8, 10, 12, 13, 14, 15]) : undefined })),
    ],
    loopFrom: 1,
  });
})();

// ---------------------------------------------------------------- pattern parsing
function parseTokens(str, n = 16) {
  if (!str) return null;
  const toks = str.trim().split(/\s+/);
  if (toks.length !== n) throw new Error(`music bar needs ${n} steps: ` + str);
  return toks.map(t => {
    if (t === '.') return null;
    const m = /^(-?\d+)(m|:(\d+))?(?:\^(\w+))?$/.exec(t);
    if (!m) throw new Error('bad music token ' + t);
    if (m[4] && !CHORDS[m[4]]) throw new Error('unknown chord ' + t);
    return { n: +m[1], mute: m[2] === 'm', len: m[3] ? +m[3] : 1, chord: m[4] || null };
  });
}
const CHORDS = {
  M: [0, 4, 7], m: [0, 3, 7], p: [0, 7, 12], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], d7: [0, 4, 7, 10],
  h7: [0, 3, 6, 10], m9: [0, 3, 7, 10, 14], s4: [0, 5, 7],
};
function parseSong(song) {
  song.bars = [];
  song.loopBar = 0;
  const n = song.steps = song.steps || 16;
  song.sections.forEach((sec, i) => {
    if (i === song.loopFrom) song.loopBar = song.bars.length;
    for (const bar of sec) {
      for (const d of ['k', 's', 'h', 'c', 'r', 'x', 'j']) if (bar[d] && bar[d].length !== n) throw new Error(`drum line needs ${n} steps: ` + bar[d]);
      const P = s => parseTokens(s, n);
      song.bars.push({
        k: bar.k, s: bar.s, h: bar.h, c: bar.c, r: bar.r, x: bar.x, j: bar.j,
        g: P(bar.g), b: P(bar.b), l: P(bar.l), a: P(bar.a), p: P(bar.p),
        e: P(bar.e), q: P(bar.q), w: P(bar.w), n: P(bar.n), u: P(bar.u),
      });
    }
  });
  return song;
}
SONGS.forEach(parseSong);

// ---------------------------------------------------------------- the synth
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// One player plays one song into one audio context (live or offline).
class SongPlayer {
  constructor(ctx, dest, song) {
    this.ctx = ctx; this.song = song;
    this.out = ctx.createGain(); this.out.gain.value = 0.3 * (song.gain || 1);
    this.out.connect(dest);
    this.stepDur = 60 / song.bpm / 4;
    this.bar = 0; this.step = 0; this.next = 0;
    // shared noise buffer for drums
    const n = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, n, n);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // guitar bus: distortion -> cabinet-ish filtering
    this.gtr = ctx.createGain(); this.gtr.gain.value = 0.5;
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) { const x = i / 1023.5 - 1; curve[i] = Math.tanh(x * 9) * 0.9; }
    shaper.curve = curve; shaper.oversample = 'none';
    const cab = ctx.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3600; cab.Q.value = 0.8;
    const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 700; mid.gain.value = -5; mid.Q.value = 1;
    const gOut = ctx.createGain(); gOut.gain.value = 0.32;
    this.gtr.connect(shaper); shaper.connect(cab); cab.connect(mid); mid.connect(gOut); gOut.connect(this.out);
    // synth bus with a dotted-8th echo
    this.syn = ctx.createGain(); this.syn.gain.value = 1;
    const delay = ctx.createDelay(1); delay.delayTime.value = this.stepDur * 3;
    const fb = ctx.createGain(); fb.gain.value = 0.32;
    const wet = ctx.createGain(); wet.gain.value = 0.35;
    this.syn.connect(this.out); this.syn.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(this.out);
  }

  start(t) { this.next = t; this.bar = 0; this.step = 0; }
  stop(t) { this.out.gain.setTargetAtTime(0, t, 0.08); setTimeout(() => this.out.disconnect(), 1500); }

  /** Schedules every step that starts before `until` (seconds, context time). */
  tick(until) {
    const song = this.song;
    while (this.next < until) {
      // swing: push the off-beat 8ths (jazz) or 16ths (hip-hop) a little late
      let t = this.next;
      if (song.swing8 && this.step % 4 === 2) t += song.swing8 * this.stepDur;
      if (song.swing16 && this.step % 2 === 1) t += song.swing16 * this.stepDur;
      this.playStep(song.bars[this.bar], this.step, t);
      this.next += this.stepDur;
      if (++this.step >= song.steps) { this.step = 0; this.bar++; if (this.bar >= song.bars.length) this.bar = song.loopBar; }
    }
  }

  playStep(bar, i, t) {
    const sd = this.stepDur, root = this.song.root;
    if (bar.k && bar.k[i] === 'x') this.kick(t);
    if (bar.s && bar.s[i] === 'x') this.snare(t, bar.s.indexOf('xxx') >= 0 && i >= 8 ? 0.7 : 1);
    if (bar.h && bar.h[i] !== '.') this.hat(t, bar.h[i] === 'o');
    if (bar.c && bar.c[i] === 'x') this.crash(t);
    const g = bar.g && bar.g[i];
    if (g) this.guitar(t, root + g.n, g.mute ? sd * 0.9 : sd * g.len, g.mute);
    const b = bar.b ? bar.b[i] : g;
    if (b) this.bass(t, root - 12 + b.n, b.mute ? sd * 0.9 : sd * b.len);
    const l = bar.l && bar.l[i];
    if (l) this.lead(t, root + 24 + l.n, sd * l.len);
    const a = bar.a && bar.a[i];
    if (a) this.arp(t, root + 24 + a.n, sd * 0.9);
    const p = bar.p && bar.p[i];
    if (p) { if (this.song.padTone === 'choir') this.choir(t, root + 12 + p.n, CHORDS[p.chord || 'p'], sd * p.len, 0.035); else this.pad(t, root + 12 + p.n, sd * p.len); }
    const e = bar.e && bar.e[i];
    if (e) (this.song.keys === 'organ' ? this.organ : this.epiano).call(this, t, root + 12 + e.n, CHORDS[e.chord || 'M'], sd * e.len);
    const n = bar.n && bar.n[i];
    if (n) this.glock(t, root + 36 + n.n, n.chord ? CHORDS[n.chord] : [0], sd * n.len);
    const u = bar.u && bar.u[i];
    if (u) this.chime(t, root + 12 + u.n);
    if (bar.j && bar.j[i] !== '.') this.sleigh(t, bar.j[i] === 'o');
    const q = bar.q && bar.q[i];
    if (q) this.twang(t, root + 12, q.n, CHORDS[q.chord || 'M'], sd * q.len, 0.05);
    const w = bar.w && bar.w[i];
    if (w) this.twang(t, root + 24, w.n, [0], sd * w.len, 0.11, true);
    if (bar.r && bar.r[i] === 'x') this.ride(t);
    if (bar.x && bar.x[i] === 'x') this.clap(t);
    if (this.song.crackle && Math.random() < 0.35) this.noiseHit(t + Math.random() * sd, 0.004, 'highpass', 3000, 0.06);
  }

  // ------------------------------------------------ Christmas instruments
  // sleigh bells: a shake of tiny metallic jingles, made once into a sound clip and replayed (cheap on phones)
  sleigh(t, long) {
    if (!this.bells) {
      const rate = this.ctx.sampleRate, make = secs => {
        const buf = this.ctx.createBuffer(1, Math.floor(rate * secs), rate), d = buf.getChannelData(0);
        for (let k = 0; k < 9; k++) { // each little bell rings at its own pitch, a moment apart
          const f = 4200 + Math.random() * 4800, at = Math.floor(Math.random() * rate * secs * 0.35), dec = secs * (0.12 + Math.random() * 0.2);
          for (let i = at; i < d.length; i++) { const x = (i - at) / rate; d[i] += Math.sin(2 * Math.PI * f * x) * Math.exp(-x / dec) * 0.25; }
        }
        let prev = 0; // plus a bright rattle (high-passed noise)
        for (let i = 0; i < d.length; i++) { const n = Math.random() * 2 - 1, x = i / rate; d[i] += (n - prev) * 0.35 * Math.exp(-x / (secs * 0.25)); prev = n; }
        return buf;
      };
      this.bells = [make(0.09), make(0.28)];
    }
    const src = this.ctx.createBufferSource(); src.buffer = this.bells[long ? 1 : 0];
    src.playbackRate.value = 0.94 + Math.random() * 0.12;
    const g = this.ctx.createGain(); g.gain.value = long ? 0.16 : 0.12;
    src.connect(g); g.connect(this.out); src.start(t);
  }

  // glockenspiel / celesta: a pure tone with the bar's bright, slightly out-of-tune overtones
  glock(t, note, chord, dur) {
    for (const k of chord) {
      const f = mtof(note + k), ring = Math.min(1.6, 0.5 + dur * 1.5);
      for (const [mult, peak, decay] of [[1, 0.06, ring], [2.76, 0.018, ring * 0.35], [5.4, 0.008, 0.12]]) {
        const g = this.env(t, peak, 0.002, 0.005, decay); g.connect(this.syn);
        this.osc('sine', f * mult, t, decay + 0.05, g);
      }
    }
  }

  // tubular bells: a long, inharmonic church-bell ring
  chime(t, note) {
    const f = mtof(note);
    for (const [mult, peak, decay] of [[1, 0.05, 2.6], [2.0, 0.035, 2], [3.0, 0.025, 1.4], [4.2, 0.018, 0.9], [5.4, 0.012, 0.6], [0.5, 0.015, 3]]) {
      const g = this.env(t, peak, 0.003, 0.01, decay); g.connect(this.syn);
      this.osc('sine', f * mult, t, decay + 0.05, g);
    }
    this.noiseHit(t, 0.03, 'highpass', 5000, 0.04);
  }

  // a sung chord: buzzy voices through 'ah' vowel formants, slow swell and vibrato
  choir(t, note, chord, dur, peak) {
    const g = this.env(t, peak, Math.min(0.35, dur * 0.3), Math.max(0.05, dur * 0.6), 0.6);
    g.connect(this.syn);
    const f1 = this.ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = 750; f1.Q.value = 3;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.Q.value = 2;
    f1.connect(g); lp.connect(g);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 5.2;
    const depth = this.ctx.createGain(); depth.gain.value = 9;
    lfo.connect(depth); lfo.start(t); lfo.stop(t + dur + 0.7);
    for (const k of chord) for (const det of [-11, 11]) {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(note + k); o.detune.value = det;
      depth.connect(o.detune); o.connect(f1); o.connect(lp); o.start(t); o.stop(t + dur + 0.7);
    }
  }

  // drawbar organ for ska skanks: a short percussive click and a bright, hollow tone
  organ(t, note, chord, dur) {
    const g = this.env(t, 0.022, 0.003, Math.max(0.02, dur * 0.7), 0.05); g.connect(this.out);
    for (const k of chord) {
      const f = mtof(note + k);
      this.osc('square', f, t, dur + 0.1, g); this.osc('sine', f * 2, t, dur + 0.1, g);
    }
    const c = this.env(t, 0.04, 0.001, 0.005, 0.03); c.connect(this.out); this.osc('sine', mtof(note + 24), t, 0.05, c);
  }

  // electric piano: soft sine tines with a bell-like attack
  epiano(t, note, chord, dur) {
    const g = this.env(t, 0.045, 0.004, Math.max(0.02, dur * 0.4), Math.max(0.2, dur * 0.8));
    g.connect(this.syn);
    for (const k of chord) {
      const f = mtof(note + k);
      this.osc('sine', f, t, dur * 1.3 + 0.2, g);
      const bell = this.env(t, 0.5, 0.002, 0.01, 0.25); bell.connect(g);
      this.osc('sine', f * 4, t, 0.3, bell);
    }
  }

  // clean guitar with a resonant pluck; `bend` slides up into the note like a country lick
  twang(t, base, n, chord, dur, peak, bend = false) {
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 5;
    f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.18);
    const g = this.env(t, peak, 0.002, Math.max(0.01, dur * 0.3), Math.max(0.08, dur * 0.7));
    f.connect(g); g.connect(this.out);
    for (const k of chord) {
      const fr = mtof(base + n + k);
      const o = this.osc('sawtooth', fr, t, dur + 0.2, f, 4);
      if (bend) { o.frequency.setValueAtTime(fr * 0.944, t); o.frequency.exponentialRampToValueAtTime(fr, t + 0.07); }
      this.osc('triangle', fr * 2, t, dur * 0.5 + 0.1, f);
    }
  }

  ride(t) {
    this.noiseHit(t, 0.35, 'bandpass', 6500, 0.09, 1.5);
    const g = this.env(t, 0.02, 0.001, 0.01, 0.4); g.connect(this.out);
    this.osc('square', 3150, t, 0.4, g); this.osc('square', 4730, t, 0.4, g);
  }

  clap(t) {
    for (const d of [0, 0.011, 0.022]) this.noiseHit(t + d, d === 0.022 ? 0.14 : 0.01, 'bandpass', 1300, 0.35, 1.2);
  }

  // slow-swelling organ-like power chord (root, fifth, octave)
  pad(t, note, dur) {
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500;
    const g = this.env(t, 0.06, Math.min(0.5, dur * 0.4), Math.max(0.05, dur * 0.5), 0.7);
    f.connect(g); g.connect(this.syn);
    for (const [k, det] of [[0, -8], [0, 8], [7, 0], [12, 0]]) this.osc('sawtooth', mtof(note + k), t, dur + 0.8, f, det);
  }

  env(t, peak, attack, hold, release) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return g;
  }

  osc(type, freq, t, dur, dest, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq; o.detune.value = detune;
    o.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  kick(t) {
    const kit = this.song.kit;
    const boom = kit === 'boom', soft = kit === 'jazz' || kit === 'country';
    const g = this.env(t, soft ? 0.5 : boom ? 1 : 0.9, 0.002, 0.02, boom ? 0.42 : 0.22);
    g.connect(this.out);
    const o = this.osc('sine', boom ? 120 : 150, t, boom ? 0.5 : 0.3, g);
    o.frequency.setValueAtTime(boom ? 120 : 150, t); o.frequency.exponentialRampToValueAtTime(boom ? 38 : 42, t + (boom ? 0.18 : 0.12));
  }

  noiseHit(t, dur, type, freq, gain, q = 0.7) {
    const src = this.ctx.createBufferSource(); src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.env(t, gain, 0.001, 0.005, dur);
    src.connect(f); f.connect(g); g.connect(this.out);
    src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
  }

  snare(t, v = 1) {
    const kit = this.song.kit;
    if (kit === 'reggae') { // cross-stick rim click
      this.noiseHit(t, 0.03, 'bandpass', 2600, 0.5 * v, 2);
      const g = this.env(t, 0.25 * v, 0.001, 0.005, 0.03); g.connect(this.out); this.osc('triangle', 820, t, 0.05, g);
      return;
    }
    if (kit === 'jazz' || kit === 'country') { this.noiseHit(t, 0.12, 'highpass', 2600, 0.16 * v); return; } // brushes
    if (kit === 'boom') { this.noiseHit(t, 0.24, 'bandpass', 1800, 0.6 * v, 0.6); }
    this.noiseHit(t, 0.16, 'highpass', 1400, 0.45 * v);
    const g = this.env(t, 0.35 * v, 0.001, 0.01, 0.08); g.connect(this.out);
    this.osc('triangle', 190, t, 0.12, g);
  }
  hat(t, open) { this.noiseHit(t, open ? 0.22 : 0.035, 'highpass', 8000, open ? 0.13 : 0.11); }
  crash(t) { this.noiseHit(t, 1.6, 'highpass', 4500, 0.22); }

  guitar(t, note, dur, mute) {
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = mute ? 700 : 2600;
    const g = this.env(t, mute ? 0.9 : 0.75, 0.004, Math.max(0.01, dur - 0.06), mute ? 0.05 : 0.12);
    f.connect(g); g.connect(this.gtr);
    const fr = mtof(note);
    // chug = one string; open = power chord (root + fifth). The distortion thickens both.
    this.osc('sawtooth', fr, t, dur + 0.15, f, mute ? 0 : -6);
    if (!mute) this.osc('sawtooth', fr * 1.4983, t, dur + 0.15, f, 6);
  }

  bass(t, note, dur) {
    const type = this.song.bassType || 'saw', fr = mtof(note);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.value = type === 'saw' ? 420 : type === 'upright' ? 900 : 500; f.Q.value = type === 'saw' ? 2 : 0.7;
    const pluck = type === 'upright';
    const g = pluck ? this.env(t, 0.8, 0.003, 0.03, Math.max(0.15, dur * 0.9))
      : this.env(t, type === 'sub' ? 0.85 : type === 'round' ? 0.8 : 0.65, 0.006, Math.max(0.01, dur - 0.06), 0.08);
    f.connect(g); g.connect(this.out);
    if (type === 'saw') this.osc('sawtooth', fr, t, dur + 0.1, f);
    else if (type === 'sub') { this.osc('sine', fr, t, dur + 0.15, f); this.osc('triangle', fr * 2, t, dur + 0.15, f); }
    else { this.osc('triangle', fr, t, dur + 0.15, f); this.osc('sine', fr * 2, t, dur * 0.6 + 0.1, f); }
  }

  lead(t, note, dur) {
    const tone = this.song.leadTone || 'synth';
    if (tone === 'brass') return this.brass(t, note, dur);
    if (tone === 'choir') return this.choir(t, note - 12, [0, 12], dur, 0.08);
    if (tone === 'bell') return this.glock(t, note + 12, [0], dur);
    if (tone !== 'synth') return this.lead2(t, note, dur, tone);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200; f.Q.value = 3;
    const g = this.env(t, 0.13, 0.015, Math.max(0.02, dur - 0.08), 0.18);
    f.connect(g); g.connect(this.syn);
    const fr = mtof(note);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 5.8;
    const depth = this.ctx.createGain(); depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(fr * 0.012, t + Math.min(0.4, dur));
    lfo.connect(depth); lfo.start(t); lfo.stop(t + dur + 0.25);
    for (const det of [-9, 9]) { const o = this.osc('sawtooth', fr, t, dur + 0.2, f, det); depth.connect(o.frequency); }
    this.osc('square', fr / 2, t, dur + 0.2, f);
  }

  // brass section: stacked saws (with a lower octave) through a filter that opens with a punchy 'blat'
  brass(t, note, dur) {
    const fr = mtof(note);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.5;
    f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(3400, t + 0.05);
    f.frequency.exponentialRampToValueAtTime(1800, t + 0.25);
    const g = this.env(t, 0.1, 0.025, Math.max(0.02, dur - 0.06), 0.12);
    f.connect(g); g.connect(this.syn);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 5.5;
    const depth = this.ctx.createGain(); depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(fr * 0.008, t + Math.min(0.5, dur + 0.01));
    lfo.connect(depth); lfo.start(t); lfo.stop(t + dur + 0.2);
    for (const [m, det] of [[1, -7], [1, 7], [0.5, 0]]) { const o = this.osc('sawtooth', fr * m, t, dur + 0.15, f, det); depth.connect(o.frequency); }
  }

  // sax (breathy and warm), whistle (pure, with vibrato) and melodica (reedy) leads
  lead2(t, note, dur, tone) {
    const fr = mtof(note);
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.value = tone === 'sax' ? 1900 : tone === 'melodica' ? 2400 : 5000; f.Q.value = tone === 'sax' ? 2 : 1;
    const g = this.env(t, tone === 'whistle' ? 0.09 : 0.12, tone === 'sax' ? 0.04 : 0.02, Math.max(0.02, dur - 0.1), 0.15);
    f.connect(g); g.connect(this.syn);
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = tone === 'whistle' ? 6.5 : 5;
    const depth = this.ctx.createGain(); depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(fr * (tone === 'sax' ? 0.01 : 0.015), t + Math.min(0.35, dur));
    lfo.connect(depth); lfo.start(t); lfo.stop(t + dur + 0.25);
    const waves = tone === 'sax' ? ['sawtooth', 'triangle'] : tone === 'melodica' ? ['square'] : ['sine'];
    for (const wv of waves) { const o = this.osc(wv, fr, t, dur + 0.2, f, wv === 'triangle' ? 5 : 0); depth.connect(o.frequency); }
    if (tone === 'sax') this.noiseHit(t, Math.min(0.3, dur), 'bandpass', 1500, 0.025, 2); // breath
  }

  arp(t, note, dur) {
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(3800, t); f.frequency.exponentialRampToValueAtTime(500, t + dur);
    const g = this.env(t, 0.12, 0.003, 0.02, dur);
    f.connect(g); g.connect(this.syn);
    this.osc('square', mtof(note), t, dur + 0.05, f);
    this.osc('sawtooth', mtof(note + 12), t, dur + 0.05, f, 6);
  }
}

// ---------------------------------------------------------------- live playback
const MUSIC = { player: null, bus: null, timer: null, songId: null, ducked: false };

function musicVolume() { return SAVE.music ? 1 : 0; }

function musicStart(id) {
  const ctx = AUDIO.ctx;
  if (!ctx) return;
  const song = SONGS.find(s => s.id === id) || SONGS[0];
  if (!MUSIC.bus) {
    MUSIC.bus = ctx.createGain();
    MUSIC.bus.gain.value = musicVolume();
    MUSIC.bus.connect(AUDIO.comp);
  }
  if (MUSIC.player && MUSIC.songId === song.id) return;
  if (MUSIC.player) MUSIC.player.stop(ctx.currentTime);
  MUSIC.songId = song.id;
  MUSIC.player = new SongPlayer(ctx, MUSIC.bus, song);
  MUSIC.player.start(ctx.currentTime + 0.1);
  if (!MUSIC.timer) MUSIC.timer = setInterval(() => { if (MUSIC.player && AUDIO.ctx.state === 'running') MUSIC.player.tick(AUDIO.ctx.currentTime + 0.3); }, 60);
}

function musicApplyVolume() {
  if (!MUSIC.bus) return;
  const target = musicVolume() * (MUSIC.ducked ? 0.15 : 1);
  MUSIC.bus.gain.setTargetAtTime(target, AUDIO.ctx.currentTime, 0.15);
}

/** Lowers the music (e.g. under the victory riff) and brings it back after `seconds`. */
function musicDuck(seconds) {
  MUSIC.ducked = true; musicApplyVolume();
  setTimeout(() => { MUSIC.ducked = false; musicApplyVolume(); }, seconds * 1000);
}

// pause everything when the app goes to the background
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => {
  if (!AUDIO.ctx) return;
  if (document.hidden) AUDIO.ctx.suspend();
  else AUDIO.ctx.resume();
});

if (typeof module !== 'undefined') module.exports = { SONGS, SongPlayer };
