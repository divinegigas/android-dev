'use strict';
// Hellfire Klondike: background music. Original tracks, written as patterns below and
// synthesized live with Web Audio (distorted guitar, bass, drums, synth lead, arpeggio).
//
// A song is a list of sections; a section is a list of bars; a bar has up to 16 steps
// (16th notes) per instrument line:
//   k / s / h / c   drums: kick, snare, hi-hat ('x' closed, 'o' open), crash. '.' = rest.
//   g               guitar tokens, notes in semitones above the song root:
//                   '0m' palm-muted chug, '3:2' power chord held 2 steps, '.' rest
//   b               bass tokens (same format); if missing, bass doubles the guitar
//   l               lead synth tokens, notes above root + 24
//   a               arpeggio synth tokens, notes above root + 24
//   p               pad (slow organ-like power chord) tokens, notes above root + 12
//   e               electric piano chords, notes above root + 12   (token '0:4^m7' = m7 chord held 4 steps)
//   q               clean twangy guitar chords (skanks, boom-chick), above root + 12, same chord tokens
//   w               twangy clean lead guitar with a little bend, above root + 24
//   r / x           ride cymbal, hand clap ('x' = hit)
// Song options: kit ('rock' | 'boom' | 'reggae' | 'country' | 'jazz'), bassType ('saw' | 'sub' | 'round' |
// 'upright'), leadTone ('synth' | 'sax' | 'whistle' | 'melodica'), swing8 / swing16 (delay of the off-beat, in
// steps), crackle (vinyl crackle bed).

const SONGS = [];

(() => {
  // ---------------------------------------------------------------- BLOOD & CHROME
  // E minor, 150 BPM. Arpeggio intro, chugging verse riff, big open-chord chorus with a
  // soaring lead, half-time bridge, then back to the verse.
  const D_VERSE = { k: 'x..x..x...x.x..x', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
  const D_CHORUS = { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'o.x.x.x.o.x.x.x.' };
  const D_HALF = { k: 'x.........x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.x.' };
  const ARP_EM = '0 7 12 15 12 7 12 15 0 7 12 15 19 15 12 7';
  const ARP_CD = '-4 3 8 12 8 3 8 12 -2 5 10 14 10 5 10 14';
  const RIFF_A = '0m 0m 0m . 0m 0m 3:2 . 0m 0m 5:2 . 0m 6m 5m 3m';
  const RIFF_B = '0m 0m 0m . 0m 0m 3:2 . 0m 0m 7:2 . 8m 7m 5m 3m';
  const RIFF_C = '0m 0m 0m . 0m 0m 3:2 . 10:4 . . . 8:4 . . .';
  const ch = (a, b) => `${a}:2 . ${a}:2 . ${a}:2 . ${a}:2 . ${b}:2 . ${b}:2 . ${b}:2 . ${b}:2 .`;
  const CHORUS_END = '10:2 . 10:2 . 10:2 . 10:2 . 7:8 . . . . . . .';
  const LEAD = [
    '7:4 . . . 10:2 . 12:4 . . . 10:2 . 7:2 . 5:2 .',
    '3:4 . . . 5:2 . 7:6 . . . . . 5:2 . 3:2 .',
    '7:4 . . . 10:2 . 12:4 . . . 15:2 . 14:2 . 12:2 .',
    '10:4 . . . 12:4 . . . 7:8 . . . . . . .',
  ];
  SONGS.push({
    id: 'blood', title: 'BLOOD & CHROME', bpm: 150, root: 40, gain: 1,
    style: 'Heavy rock \u2022 E minor \u2022 150 BPM', color: '#c8102e', color2: '#c9ced8',
    sections: [
      // intro
      [
        { a: ARP_EM, h: 'x.x.x.x.x.x.x.x.', k: 'x...............', b: '0:16 . . . . . . . . . . . . . . .' },
        { a: ARP_CD, h: 'x.x.x.x.x.x.x.x.', k: 'x.......x.......', b: '-4:8 . . . . . . . -2:8 . . . . . . .' },
        { ...D_VERSE, c: 'x...............', g: RIFF_A },
        { ...D_VERSE, s: '....x.......xxxx', g: RIFF_C },
      ],
      // verse
      [{ ...D_VERSE, c: 'x...............', g: RIFF_A }, { ...D_VERSE, g: RIFF_B }, { ...D_VERSE, g: RIFF_A }, { ...D_VERSE, s: '....x.......x.xx', g: RIFF_C }],
      // chorus
      [
        { ...D_CHORUS, c: 'x...............', g: ch(0, 8), l: LEAD[0] },
        { ...D_CHORUS, g: ch(10, 7), l: LEAD[1] },
        { ...D_CHORUS, c: 'x...............', g: ch(0, 8), l: LEAD[2] },
        { ...D_CHORUS, s: '....x.......xxxx', g: CHORUS_END, l: LEAD[3] },
      ],
      // verse
      [{ ...D_VERSE, c: 'x...............', g: RIFF_A }, { ...D_VERSE, g: RIFF_B }, { ...D_VERSE, g: RIFF_A }, { ...D_VERSE, s: '....x.......x.xx', g: RIFF_C }],
      // bridge: half time, arpeggio, building into the last chorus
      [
        { ...D_HALF, c: 'x...............', a: ARP_EM, b: '0:16 . . . . . . . . . . . . . . .' },
        { ...D_HALF, a: ARP_CD, b: '-4:8 . . . . . . . -2:8 . . . . . . .' },
        { ...D_HALF, a: ARP_EM, b: '0:16 . . . . . . . . . . . . . . .' },
        { k: 'x.x.x.x.x.x.x.x.', s: 'x.x.x.x.xxxxxxxx', h: 'x.x.x.x.x.x.x.x.', g: '0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m 0m' },
      ],
      // last chorus
      [
        { ...D_CHORUS, c: 'x...............', g: ch(0, 8), l: LEAD[0] },
        { ...D_CHORUS, g: ch(10, 7), l: LEAD[1] },
        { ...D_CHORUS, c: 'x...............', g: ch(0, 8), l: LEAD[2] },
        { ...D_CHORUS, s: '....x.......xxxx', g: CHORUS_END, l: LEAD[3] },
      ],
    ],
    loopFrom: 1, // after the intro, loop verse -> chorus -> verse -> bridge -> chorus
  });
})();

// Moves every note in a token string by n semitones ('0m 3:2 .' -> '5m 8:2 .').
const tr = (str, n) => str.split(/\s+/).map(t => t === '.' ? t : t.replace(/^-?\d+/, v => String(+v + n))).join(' ');
const rep = (str, times) => Array(times).fill(str).join(' ');

(() => {
  // ---------------------------------------------------------------- NEON REQUIEM
  // A minor, 128 BPM. Industrial electro: four-on-the-floor kick, pulsing octave bass,
  // a glassy arpeggio, guitar stabs and a synth lead over Am - F - C - G.
  const prog = [0, -4, 3, -2];
  const BASS = '0 0 12 0 0 0 12 0 0 0 12 0 0 0 12 0';
  const ARP = '0 3 7 12 7 3 7 12 0 3 7 12 15 12 7 3';
  const ARP_MAJ = '0 4 7 12 7 4 7 12 0 4 7 12 16 12 7 4';
  const STAB = '0:2 . . . . . 0:2 . . . . . 0:2 . . .';
  const D_FLOOR = { k: 'x...x...x...x...', h: '..o...o...o...o.' };
  const D_FULL = { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.o.x.o.x.o.x.o.' };
  const arpFor = n => tr(n === 0 ? ARP : ARP_MAJ, n);
  const LEAD = [
    '12:4 . . . 10:2 . 12:2 . 15:6 . . . . . 14:2 .',
    '12:4 . . . 10:4 . . . 8:8 . . . . . . .',
    '7:4 . . . 8:2 . 10:2 . 12:6 . . . . . 10:2 .',
    '10:8 . . . . . . . 7:8 . . . . . . .',
  ];
  SONGS.push({
    id: 'neon', title: 'NEON REQUIEM', bpm: 128, root: 45, gain: 1.2,
    style: 'Industrial electro • A minor • 128 BPM', color: '#ff2bd6', color2: '#00e5ff',
    sections: [
      [{ a: arpFor(0), h: '..o...o...o...o.' }, { a: arpFor(-4), h: '..o...o...o...o.', s: '............xxxx' }],
      prog.map((n, i) => ({ ...D_FLOOR, c: i === 0 ? 'x...............' : undefined, b: tr(BASS, n), a: arpFor(n) })),
      prog.map((n, i) => ({ ...D_FULL, c: i % 2 === 0 ? 'x...............' : undefined, b: tr(BASS, n), g: tr(STAB, n), l: LEAD[i] })),
      prog.map((n, i) => ({ ...D_FULL, b: tr(BASS, n), g: tr(STAB, n), a: arpFor(n), l: LEAD[i] })),
      [
        { a: arpFor(0), p: '12:16 . . . . . . . . . . . . . . .', h: 'x...x...x...x...' },
        { a: arpFor(-4), p: '8:16 . . . . . . . . . . . . . . .', h: 'x...x...x...x...', s: '........x.x.xxxx' },
      ],
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- SINNER'S GALLOP
  // D minor, 176 BPM. Galloping metal: double-kick gallop, chugging gallop riff
  // over Dm - Bb - C - A, then a racing lead over open chords.
  const GAL = '0m . 0m 0m 0m . 0m 0m 0m . 0m 0m 0m . 0m 0m';
  const GAL_END = '0m . 0m 0m 0m . 0m 0m 3:2 . 5:2 . 7:2 . 8:2 .';
  const gp = [0, -4, -2, -5];
  const D_GAL = { k: 'x.xxx.xxx.xxx.xx', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
  const D_DRIVE = { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'o.x.o.x.o.x.o.x.' };
  const ch8 = n => rep(`${n}:2 .`, 8);
  const GLEAD = [
    '12:2 . 10:2 . 12:2 . 13:2 . 15:4 . . . 13:2 . 12:2 .',
    '10:4 . . . 8:2 . 10:2 . 12:8 . . . . . . .',
    '12:2 . 13:2 . 15:2 . 17:2 . 19:4 . . . 17:2 . 15:2 .',
    '11:4 . . . 9:4 . . . 7:8 . . . . . . .',
  ];
  SONGS.push({
    id: 'gallop', title: "SINNER'S GALLOP", bpm: 176, root: 38, gain: 0.95,
    style: 'Galloping metal • D minor • 176 BPM', color: '#ffb020', color2: '#ff3a1a',
    sections: [
      [{ ...D_GAL, c: 'x...............', g: GAL }, { ...D_GAL, s: '....x.......xxxx', g: GAL_END }],
      gp.map((n, i) => ({ ...D_GAL, c: i === 0 ? 'x...............' : undefined, g: i === 3 ? tr(GAL_END, n) : tr(GAL, n) })),
      gp.map((n, i) => ({ ...D_DRIVE, c: 'x...............', g: ch8(n), l: GLEAD[i] })),
      gp.map((n, i) => ({ ...D_GAL, g: tr(GAL, n), l: i % 2 ? GLEAD[i] : undefined })),
      gp.map((n, i) => ({ ...D_DRIVE, c: i % 2 === 0 ? 'x...............' : undefined, s: i === 3 ? '....x.......xxxx' : '....x.......x...', g: ch8(n), l: GLEAD[i] })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- CATHEDRAL OF ASH
  // C# minor, 92 BPM. Gothic doom: bell arpeggio and organ-like pad, then slow crushing
  // chords sliding down by half steps, with a mournful lead.
  const D_DOOM = { k: 'x.....x...x.....', s: '........x.......', h: 'x...x...x...x...' };
  const BELL = '12 . 19 . 24 . 19 . 12 . 19 . 24 . 27 .';
  const pad = n => `${n}:16 . . . . . . . . . . . . . . .`;
  const SLIDE = '0:8 . . . . . . . -1:4 . . . -2:4 . . .';
  const RISE = '-4:8 . . . . . . . -2:8 . . . . . . .';
  const ALEAD = [
    '7:8 . . . . . . . 8:4 . . . 7:4 . . .',
    '5:8 . . . . . . . 3:8 . . . . . . .',
    '7:4 . . . 8:4 . . . 10:4 . . . 12:4 . . .',
    '11:8 . . . . . . . 7:8 . . . . . . .',
  ];
  SONGS.push({
    id: 'ash', title: 'CATHEDRAL OF ASH', bpm: 92, root: 37, gain: 1,
    style: 'Gothic doom • C# minor • 92 BPM', color: '#c9ced8', color2: '#ff6a1a',
    sections: [
      [{ a: BELL, p: pad(12) }, { a: tr(BELL, -4), p: pad(8) }],
      [
        { ...D_DOOM, c: 'x...............', g: SLIDE, p: pad(12) },
        { ...D_DOOM, g: RISE, p: pad(8) },
        { ...D_DOOM, c: 'x...............', g: SLIDE, p: pad(12) },
        { ...D_DOOM, s: '........x...xxxx', g: RISE, p: pad(10) },
      ],
      [
        { ...D_DOOM, c: 'x...............', g: SLIDE, l: ALEAD[0], p: pad(12) },
        { ...D_DOOM, g: RISE, l: ALEAD[1], p: pad(8) },
        { ...D_DOOM, c: 'x...............', g: SLIDE, l: ALEAD[2], p: pad(12) },
        { ...D_DOOM, s: '........x.x.xxxx', g: RISE, l: ALEAD[3], p: pad(10) },
      ],
      [{ a: BELL, p: pad(12), h: 'x...x...x...x...' }, { a: tr(BELL, -4), p: pad(8), h: 'x...x...x...x...', s: '............xxxx' }],
    ],
    loopFrom: 1,
  });
})();

// Position helpers: at({0: '0:4', 8: '5:4'}) puts tokens on those steps; hits([0, 7]) makes a drum line.
const at = map => { const a = Array(16).fill('.'); for (const k in map) a[+k] = map[k]; return a.join(' '); };
const hits = (steps, ch = 'x') => { const a = Array(16).fill('.'); for (const s of steps) a[s] = ch; return a.join(''); };

(() => {
  // ---------------------------------------------------------------- CROWN OF SMOKE (hip-hop)
  // D minor, 88 BPM, swung 16ths. Boom-bap drums, deep sub bass, dusty electric piano,
  // a whistle hook and vinyl crackle. Dm7 - Bbmaj7 - Gm7 - A7.
  const ch = [[0, 'm7'], [-4, 'M7'], [5, 'm7'], [7, 'd7']];
  const D1 = { k: hits([0, 7, 10]), s: hits([4, 12]), h: 'x.x.x.x.x.x.x.o.' };
  const D2 = { k: hits([0, 3, 7, 10, 11]), s: hits([4, 12]), x: hits([12]), h: 'x.x.x.x.x.x.x.x.' };
  const sub = n => at({ 0: `${12 + n}:6`, 7: `${12 + n}:2`, 10: `${12 + n}:5` });
  const keys = ([n, q]) => at({ 0: `${n}:6^${q}`, 8: `${n}:3^${q}`, 11: `${n}:4^${q}` });
  const HOOK = [
    at({ 0: '12:3', 3: '10:1', 4: '12:4', 10: '15:2', 12: '14:4' }),
    at({ 0: '10:6', 8: '9:2', 10: '7:6' }),
    at({ 0: '5:3', 3: '7:1', 4: '10:4', 10: '12:2', 12: '10:4' }),
    at({ 0: '14:6', 8: '11:4', 12: '7:4' }),
  ];
  SONGS.push({
    id: 'smoke', title: 'CROWN OF SMOKE', bpm: 88, root: 38, gain: 0.68, kit: 'boom', bassType: 'sub', leadTone: 'whistle',
    swing16: 0.22, crackle: true,
    style: 'Hip-hop • D minor • 88 BPM', color: '#a070ff', color2: '#ffd84a',
    sections: [
      [{ e: keys(ch[0]), h: 'x.x.x.x.x.x.x.x.' }, { e: keys(ch[1]), h: 'x.x.x.x.x.x.x.x.', s: hits([14]) }],
      ch.map((c, i) => ({ ...(i % 2 ? D2 : D1), b: sub(c[0]), e: keys(c) })),
      ch.map((c, i) => ({ ...(i % 2 ? D2 : D1), b: sub(c[0]), e: keys(c), l: HOOK[i] })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- BRIMSTONE TIDE (reggae)
  // G minor, 76 BPM. One-drop drums with a rim click, offbeat guitar skank, organ bubble,
  // a round walking bass and a melodica tune. Gm - Cm - Eb - D.
  const rc = [[0, 'm'], [5, 'm'], [-4, 'M'], [7, 'M']];
  const DROP = { k: hits([8]), s: hits([8]), h: 'x.x.x.x.x.x.x.x.' };
  const skank = ([n, q]) => at({ 4: `${n}:1^${q}`, 12: `${n}:1^${q}` });
  const bubble = ([n, q]) => at({ 2: `${n}:1^${q}`, 6: `${n}:1^${q}`, 10: `${n}:1^${q}`, 14: `${n}:1^${q}` });
  const rbass = n => at({ 0: `${12 + n}:3`, 3: `${12 + n}:1`, 6: `${19 + n}:2`, 10: `${17 + n}:2`, 12: `${15 + n}:2`, 14: `${14 + n}:2` });
  const TUNE = [
    at({ 0: '7:4', 4: '10:2', 6: '12:6', 12: '10:4' }),
    at({ 0: '12:4', 4: '10:2', 6: '7:6', 12: '5:4' }),
    at({ 0: '3:4', 4: '5:2', 6: '7:6', 12: '10:4' }),
    at({ 0: '14:8', 8: '11:8' }),
  ];
  SONGS.push({
    id: 'tide', title: 'BRIMSTONE TIDE', bpm: 76, root: 43, gain: 0.7, kit: 'reggae', bassType: 'round', leadTone: 'melodica',
    swing16: 0.12,
    style: 'Reggae • G minor • 76 BPM', color: '#2ec27e', color2: '#ffcf3a',
    sections: [
      [{ ...DROP, q: skank(rc[0]) }, { ...DROP, q: skank(rc[1]), s: hits([8, 13, 14, 15]) }],
      rc.map(c => ({ ...DROP, q: skank(c), e: bubble(c), b: rbass(c[0]) })),
      rc.map((c, i) => ({ ...DROP, c: i === 0 ? hits([0]) : undefined, q: skank(c), e: bubble(c), b: rbass(c[0]), l: TUNE[i] })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- DEVIL'S CROSSROADS (country)
  // G major, 116 BPM. Train beat on brushes, boom-chick bass and strum, twangy lead licks
  // that bend into the notes. G - C - D - G.
  const cc = [0, 5, 7, 0];
  const TRAIN = { k: hits([0, 8]), s: hits([0, 2, 4, 6, 8, 10, 12, 14]), h: hits([4, 12]) };
  const boom = n => at({ 0: `${12 + n}:3`, 8: `${19 + n}:3` });
  const chick = n => at({ 4: `${n}:2^M`, 12: `${n}:2^M`, 14: `${n}:1^M` });
  const LICK = [
    at({ 0: '4:2', 2: '7:2', 4: '9:2', 6: '7:2', 8: '4:4', 12: '2:2', 14: '0:2' }),
    at({ 0: '5:4', 4: '9:2', 6: '12:2', 8: '9:4', 12: '5:4' }),
    at({ 0: '7:2', 2: '11:2', 4: '14:4', 8: '12:2', 10: '11:2', 12: '9:4' }),
    at({ 0: '7:4', 4: '4:2', 6: '2:2', 8: '0:8' }),
  ];
  SONGS.push({
    id: 'crossroads', title: "DEVIL'S CROSSROADS", bpm: 116, root: 43, gain: 2.1, kit: 'country', bassType: 'upright',
    style: 'Country • G major • 116 BPM', color: '#e0902a', color2: '#7a3a12',
    sections: [
      [{ b: boom(0), q: chick(0) }, { b: boom(7), q: chick(7), s: hits([8, 10, 12, 14]) }],
      cc.map(n => ({ ...TRAIN, b: boom(n), q: chick(n) })),
      cc.map((n, i) => ({ ...TRAIN, b: boom(n), q: chick(n), w: LICK[i] })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- HELLBILLY HIGHWAY (country metal)
  // E minor, 168 BPM. Distorted chicken-pickin' chug riff, pounding drums with a train-beat
  // snare, twangy lead licks screaming over the top. E - E - C - D.
  const hp = [0, 0, -4, -2];
  const CHUG = '0m 0m 3:1 0m 0m 5:1 0m 0m 7:1 0m 5:1 0m 3:1 0m 0m 0m';
  const DH = { k: 'x.x.x.x.x.x.x.x.', s: hits([4, 12]), h: 'x.x.x.x.x.x.x.x.' };
  const DT = { k: 'x.x.x.x.x.x.x.x.', s: hits([2, 4, 6, 10, 12, 14]), h: 'o...o...o...o...' };
  const SCREAM = [
    at({ 0: '12:2', 2: '15:1', 3: '16:1', 4: '19:2', 6: '16:2', 8: '15:2', 10: '12:2', 12: '10:2', 14: '12:2' }),
    at({ 0: '7:4', 4: '10:2', 6: '12:2', 8: '15:8' }),
    at({ 0: '12:2', 2: '15:1', 3: '16:1', 4: '19:2', 6: '16:2', 8: '15:2', 10: '12:2', 12: '10:2', 14: '12:2' }),
    at({ 0: '19:2', 2: '17:2', 4: '16:2', 6: '15:2', 8: '12:8' }),
  ];
  SONGS.push({
    id: 'hellbilly', title: 'HELLBILLY HIGHWAY', bpm: 168, root: 40, gain: 1.1,
    style: 'Country metal • E minor • 168 BPM', color: '#ff5a1a', color2: '#ffe0a0',
    sections: [
      [{ k: hits([0, 4, 8, 12]), g: CHUG }, { k: hits([0, 4, 8, 12]), s: hits([12, 13, 14, 15]), g: tr(CHUG, -2) }],
      hp.map((n, i) => ({ ...DH, c: i === 0 ? hits([0]) : undefined, g: tr(CHUG, n) })),
      hp.map((n, i) => ({ ...DT, c: i % 2 === 0 ? hits([0]) : undefined, g: tr(CHUG, n), w: SCREAM[i] })),
    ],
    loopFrom: 1,
  });

  // ---------------------------------------------------------------- VELVET INFERNO (jazz)
  // C minor, 132 BPM, swung 8ths. Ride cymbal, brushes, walking upright bass, electric piano
  // comping and a smoky sax. Dm7b5 - G7 - Cm7 - Cm7.
  const jc = [[2, 'h7'], [7, 'd7'], [0, 'm7'], [0, 'm7']];
  const WALK = [
    at({ 0: '14:4', 4: '17:4', 8: '20:4', 12: '18:4' }),
    at({ 0: '19:4', 4: '23:4', 8: '26:4', 12: '13:4' }),
    at({ 0: '12:4', 4: '15:4', 8: '19:4', 12: '22:4' }),
    at({ 0: '24:4', 4: '22:4', 8: '19:4', 12: '15:4' }),
  ];
  const SWING = { r: hits([0, 4, 6, 8, 12, 14]), h: hits([4, 12]), k: hits([0, 8]), s: hits([6]) };
  const comp = ([n, q]) => at({ 0: `${n}:2^${q}`, 6: `${n}:3^${q}` });
  const SAX = [
    at({ 0: '2:2', 2: '3:2', 4: '5:4', 8: '8:2', 10: '7:2', 12: '5:4' }),
    at({ 0: '11:3', 3: '10:1', 4: '8:2', 6: '7:2', 8: '5:2', 10: '2:2', 12: '-1:4' }),
    at({ 0: '0:6', 6: '3:2', 8: '7:4', 12: '10:4' }),
    at({ 0: '12:8', 8: '10:2', 10: '7:2', 12: '3:4' }),
  ];
  SONGS.push({
    id: 'velvet', title: 'VELVET INFERNO', bpm: 132, root: 36, gain: 1.45, kit: 'jazz', bassType: 'upright', leadTone: 'sax',
    swing8: 0.67,
    style: 'Jazz • C minor • 132 BPM', color: '#3a5aff', color2: '#e8b850',
    sections: [
      [{ r: SWING.r, h: SWING.h, b: WALK[0], e: comp(jc[0]) }, { r: SWING.r, h: SWING.h, b: WALK[1], e: comp(jc[1]) }],
      jc.map((c, i) => ({ ...SWING, b: WALK[i], e: comp(c) })),
      jc.map((c, i) => ({ ...SWING, b: WALK[i], e: comp(c), l: SAX[i] })),
    ],
    loopFrom: 1,
  });
})();

// ---------------------------------------------------------------- pattern parsing
function parseTokens(str) {
  if (!str) return null;
  const toks = str.trim().split(/\s+/);
  if (toks.length !== 16) throw new Error('music bar needs 16 steps: ' + str);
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
  song.sections.forEach((sec, i) => {
    if (i === song.loopFrom) song.loopBar = song.bars.length;
    for (const bar of sec) {
      for (const d of ['k', 's', 'h', 'c', 'r', 'x']) if (bar[d] && bar[d].length !== 16) throw new Error('drum line needs 16 steps: ' + bar[d]);
      song.bars.push({
        k: bar.k, s: bar.s, h: bar.h, c: bar.c, r: bar.r, x: bar.x,
        g: parseTokens(bar.g), b: parseTokens(bar.b), l: parseTokens(bar.l), a: parseTokens(bar.a), p: parseTokens(bar.p),
        e: parseTokens(bar.e), q: parseTokens(bar.q), w: parseTokens(bar.w),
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
      if (++this.step >= 16) { this.step = 0; this.bar++; if (this.bar >= song.bars.length) this.bar = song.loopBar; }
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
    if (p) this.pad(t, root + 12 + p.n, sd * p.len);
    const e = bar.e && bar.e[i];
    if (e) this.epiano(t, root + 12 + e.n, CHORDS[e.chord || 'M'], sd * e.len);
    const q = bar.q && bar.q[i];
    if (q) this.twang(t, root + 12, q.n, CHORDS[q.chord || 'M'], sd * q.len, 0.05);
    const w = bar.w && bar.w[i];
    if (w) this.twang(t, root + 24, w.n, [0], sd * w.len, 0.11, true);
    if (bar.r && bar.r[i] === 'x') this.ride(t);
    if (bar.x && bar.x[i] === 'x') this.clap(t);
    if (this.song.crackle && Math.random() < 0.35) this.noiseHit(t + Math.random() * sd, 0.004, 'highpass', 3000, 0.06);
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

function musicVolume() { return SAVE.music ? SAVE.musicVol : 0; } // MUSIC ON/OFF x the volume slider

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
