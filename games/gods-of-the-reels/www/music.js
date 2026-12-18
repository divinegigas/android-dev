'use strict';
// Gods of the Reels: background music, played live by a small synth (no audio files).
//
// Each table has three tunes (see SONGS; the second and third are unlocked on its customize panel). The first ones: Egypt (Hijaz scale, darbuka, reedy lead), Olympus (Dorian, plucked lyre)
// Asgard (minor, war drums, deep horn), China (five-note scale, plucked zither), Japan (miyako-bushi scale,
// bamboo flute, taiko) and the secret table, Atlantis (Lydian mode, slow and dreamy). All original.
// During free spins the music goes up a gear: faster, a tambourine on every 16th and the lead an octave up.
//
// MUSIC.sync() starts or stops it to match SAVE.music; MUSIC.setMode('free' | 'normal'); MUSIC.setTheme(id); MUSIC.duck(sec) dips it
// under a big fanfare.

const MUSIC = (() => {
  const VOL = 0.3;
  // One tune per table. Each: tempo (normal, free spins), the scale (semitones above the key note D of each degree),
  // melody bars ("degree:length" in 16ths, r = rest, 16 per bar), the bass root of each bar (a degree, two octaves
  // down), the drum pattern per 16th (D = low drum, T = high drum, . = rest), the bass plucks, the lead's voice and
  // the drone's notes. All original.
  const SONGS = {
    // EGYPT: the Hijaz scale on D (D Eb F# G A Bb C), darbuka drums in maqsum, an oud bass and a reedy lead
    egypt: {
      name: 'SANDS OF RA', bpm: 100, bpmFree: 116, steps: [0, 1, 4, 5, 7, 8, 10], lead: 'reed', drone: [73.42, 110, 146.83],
      mel: [
        '4:4 5:2 4:2 2:4 1:4', '0:8 r:4 1:2 2:2', '3:4 4:2 5:2 4:2 3:2 2:4', '1:2 2:2 1:2 0:2 0:8',
        '7:6 6:2 5:4 4:4', '5:2 4:2 3:2 2:2 1:8', '2:4 3:2 4:2 5:4 6:4', '7:4 6:2 5:2 4:8',
        '4:2 4:2 5:2 4:2 2:8', 'r:8 2:2 3:2 4:4', '5:2 6:2 5:2 4:2 3:2 2:2 1:4', '0:12 r:4',
        'r:16', '-3:4 -2:4 -1:4 0:4', 'r:16', '1:4 0:4 -1:4 0:4',
      ],
      roots: [0, 0, 3, 0, 0, -1, 3, 0, 0, 0, -1, 0, 0, 0, 0, 0],
      drum: 'D...T...T.D.T...', bass: 'x..x..x.x...x.x.',
    },
    // OLYMPUS: the Dorian mode on D (D E F G A B C), a bright plucked lyre, a frame drum and a sunny drone
    olympus: {
      name: 'HYMN OF OLYMPUS', bpm: 96, bpmFree: 112, steps: [0, 2, 3, 5, 7, 9, 10], lead: 'lyre', drone: [73.42, 110, 220],
      mel: [
        '0:2 2:2 4:4 5:2 4:2 2:4', '3:4 2:2 1:2 0:8', '4:2 5:2 6:4 7:4 5:4', '4:8 r:4 2:4',
        '7:2 7:2 8:4 7:2 5:2 4:4', '5:4 4:2 3:2 2:8', '1:2 2:2 3:2 4:2 5:4 3:4', '2:4 1:4 0:8',
        '4:4 4:2 5:2 7:8', '6:2 5:2 4:4 r:8', '2:2 3:2 4:2 5:2 6:2 5:2 4:4', '0:12 r:4',
        'r:16', '-3:4 -1:4 0:8', 'r:16', '2:4 1:4 0:8',
      ],
      roots: [0, 3, 2, 4, 0, 3, -2, 0, 4, 2, -2, 0, 0, 0, 0, 0],
      drum: 'D.....T.D.T.T...', bass: 'x...x...x...x.x.',
    },
    // ASGARD: the minor (Aeolian) mode on D, slow war drums, a deep horn lead and a cold, low drone
    asgard: {
      name: 'HALLS OF VALOR', bpm: 88, bpmFree: 104, steps: [0, 2, 3, 5, 7, 8, 10], lead: 'horn', drone: [55, 73.42, 110],
      mel: [
        '0:8 2:4 4:4', '5:8 4:4 2:4', '3:6 2:2 0:8', '-1:8 0:8',
        '4:8 5:4 7:4', '8:8 7:4 5:4', '4:4 5:4 4:4 2:4', '0:12 r:4',
        '7:4 7:4 8:4 7:4', '5:8 4:8', '2:4 3:4 4:4 2:4', '0:16',
        'r:16', '-3:8 -2:8', 'r:16', '-1:8 0:8',
      ],
      roots: [0, 3, -2, -1, 2, 3, 2, 0, 4, 3, -2, 0, 0, -2, 0, -1],
      drum: 'D...D...D.D.T...', bass: 'x.......x...x...',
    },
    // CHINA: the five-note scale on D (D E F# A B), a plucked zither lead that bends into its notes, a big drum and woodblock
    china: {
      name: 'JADE COURT', bpm: 104, bpmFree: 120, steps: [0, 2, 4, 7, 9], lead: 'zheng', drone: [73.42, 110, 146.83],
      mel: [
        '2:2 3:2 4:4 3:2 2:2 1:4', '0:4 1:2 2:2 0:8', '4:2 5:2 6:4 5:2 4:2 3:4', '2:8 r:4 1:2 2:2',
        '5:4 4:2 5:2 7:4 6:4', '5:2 4:2 3:2 2:2 3:8', '2:2 1:2 0:2 1:2 2:4 3:4', '2:12 r:4',
        '4:2 4:2 5:4 4:2 3:2 2:4', '3:4 2:2 1:2 2:8', '0:2 1:2 2:2 3:2 4:2 5:2 6:4', '5:12 r:4',
        'r:16', '-2:4 -1:4 0:8', 'r:16', '1:4 0:4 -1:4 0:4',
      ],
      roots: [0, 0, 3, 0, 3, 2, 0, 0, 3, 1, 0, 3, 0, -2, 0, 0],
      drum: 'D.....T.D...T.T.', bass: 'x...x..xx...x...',
    },
    // JAPAN: the miyako-bushi scale on D (D Eb G A Bb), a breathy bamboo flute lead and taiko drums
    japan: {
      name: 'SHRINE PATH', bpm: 92, bpmFree: 108, steps: [0, 1, 5, 7, 8], lead: 'flute', drone: [73.42, 110, 146.83],
      mel: [
        '3:6 4:2 3:4 2:4', '1:4 2:2 1:2 0:8', '2:4 3:4 4:4 5:4', '4:8 3:4 r:4',
        '5:6 6:2 5:4 4:4', '3:2 4:2 3:2 2:2 3:8', '2:4 1:4 2:4 3:4', '0:12 r:4',
        '3:2 3:2 4:4 3:2 2:2 1:4', '2:8 r:4 3:4', '5:2 4:2 3:2 2:2 1:4 2:4', '0:12 r:4',
        'r:16', '-1:8 0:8', 'r:16', '1:4 0:4 -1:8',
      ],
      roots: [0, 0, 2, 3, 3, 2, 0, 0, 2, 0, 3, 0, 0, -2, 0, 0],
      drum: 'D.....D.D...T.T.', bass: 'x.......x.....x.',
    },
    // ATLANTIS (the secret table): the Lydian mode on D (D E F# G# A B C#), slow and dreamy, a breathy flute over
    // soft deep drums, like light moving through water
    atlantis: {
      name: 'SUNKEN LIGHT', bpm: 80, bpmFree: 96, steps: [0, 2, 4, 6, 7, 9, 11], lead: 'flute', drone: [73.42, 110, 146.83],
      mel: [
        '4:6 5:2 4:4 2:4', '3:4 2:4 1:8', '0:4 2:4 4:4 6:4', '7:8 6:4 r:4',
        '6:4 5:2 4:2 5:8', '4:2 3:2 2:2 1:2 2:8', '1:4 2:4 3:4 4:4', '2:12 r:4',
        '7:4 6:4 4:8', '5:4 4:4 3:8', '2:2 3:2 4:2 6:2 7:8', '4:12 r:4',
        'r:16', '-1:8 0:8', 'r:16', '3:4 2:4 1:8',
      ],
      roots: [0, 0, 3, 4, 3, 0, 4, 0, 5, 3, 4, 0, 0, 4, 0, 0],
      drum: 'D.......T.....T.', bass: 'x.......x...x...',
    },
    // ---- each table's second and third tunes, unlocked on its customize panel. key moves the tune up or down
    // (semitones from D); everything else as above. All original.
    // EGYPT 2, Nile at Dusk: slow, the Hijaz scale on C, a breathy flute over soft drums
    egypt2: {
      name: 'NILE AT DUSK', key: -2, bpm: 84, bpmFree: 100, steps: [0, 1, 4, 5, 7, 8, 10], lead: 'flute', drone: [73.42, 110, 146.83],
      mel: [
        '4:8 3:4 2:4', '1:6 2:2 0:8', '2:4 4:4 5:4 4:4', '3:8 r:8',
        '5:6 4:2 3:4 2:4', '3:4 2:4 1:8', '0:4 1:4 2:4 4:4', '2:12 r:4',
        '7:8 5:4 4:4', '5:4 4:4 3:8', '2:2 3:2 4:4 3:2 2:2 1:4', '0:12 r:4',
        'r:16', '-1:8 0:8', 'r:16', '2:4 1:4 0:8',
      ],
      roots: [0, -1, 2, 3, 3, 0, 0, 0, 4, 3, -1, 0, 0, -1, 0, 0],
      drum: 'D.......T...D...', bass: 'x.......x.......',
    },
    // EGYPT 3, Pharaoh's March: quick and proud, a deep horn lead and pounding drums
    egypt3: {
      name: "PHARAOH'S MARCH", key: 0, bpm: 112, bpmFree: 128, steps: [0, 1, 4, 5, 7, 8, 10], lead: 'horn', drone: [55, 73.42, 110],
      mel: [
        '0:4 0:2 1:2 2:4 3:4', '4:8 3:4 2:4', '4:4 4:2 5:2 6:4 5:4', '4:12 r:4',
        '7:4 6:2 5:2 4:4 3:4', '2:4 3:2 2:2 1:8', '0:2 1:2 2:2 3:2 4:4 5:4', '4:12 r:4',
        '7:4 7:4 8:4 7:4', '5:4 4:4 3:8', '2:4 1:2 2:2 1:4 0:4', '0:12 r:4',
        'r:16', '-3:4 -2:4 -1:4 0:4', 'r:16', '1:4 2:4 1:4 0:4',
      ],
      roots: [0, 0, 3, 0, 3, -1, 0, 0, 4, 3, -1, 0, 0, -3, 0, 0],
      drum: 'D.T.D.T.D.D.T.T.', bass: 'x...x...x...x...',
    },
    // OLYMPUS 2, Wine-Dark Sea: the Mixolydian mode on E, a flute rolling like waves, slow and warm
    olympus2: {
      name: 'WINE-DARK SEA', key: 2, bpm: 88, bpmFree: 104, steps: [0, 2, 4, 5, 7, 9, 10], lead: 'flute', drone: [73.42, 110, 220],
      mel: [
        '4:6 3:2 2:4 1:4', '0:4 1:4 2:8', '4:4 5:4 6:4 5:4', '4:12 r:4',
        '6:6 5:2 4:4 3:4', '2:4 3:4 4:8', '3:2 2:2 1:4 2:4 0:4', '0:12 r:4',
        '7:6 6:2 5:4 4:4', '5:4 6:4 7:8', '6:2 5:2 4:2 3:2 2:4 1:4', '0:12 r:4',
        'r:16', '-3:8 -1:8', 'r:16', '1:4 2:4 0:8',
      ],
      roots: [0, 0, 3, 4, 3, 2, -2, 0, 4, 3, -2, 0, 0, -3, 0, 0],
      drum: 'D.......D...T...', bass: 'x.....x.x.......',
    },
    // OLYMPUS 3, Titans Fall: the minor mode on D, war horns and a heavy drum, the battle of gods and titans
    olympus3: {
      name: 'TITANS FALL', key: 0, bpm: 108, bpmFree: 124, steps: [0, 2, 3, 5, 7, 8, 10], lead: 'horn', drone: [55, 73.42, 110],
      mel: [
        '0:4 0:4 2:4 4:4', '3:8 2:4 0:4', '5:4 4:4 3:4 2:4', '4:12 r:4',
        '7:4 7:4 8:4 7:4', '5:8 4:4 3:4', '2:4 3:4 4:4 5:4', '4:12 r:4',
        '0:2 2:2 4:4 7:4 5:4', '4:4 3:4 2:8', '3:4 2:4 1:4 -1:4', '0:12 r:4',
        'r:16', '-3:4 -1:4 0:8', 'r:16', '-1:8 0:8',
      ],
      roots: [0, 3, 3, 2, 3, 3, 2, 2, 0, 3, -2, 0, 0, -3, 0, -1],
      drum: 'D..DD...D..DT.T.', bass: 'x..xx...x..x....',
    },
    // ASGARD 2, Bifrost: the Dorian mode on E, a bright plucked lyre climbing the rainbow bridge
    asgard2: {
      name: 'BIFROST', key: 2, bpm: 100, bpmFree: 116, steps: [0, 2, 3, 5, 7, 9, 10], lead: 'lyre', drone: [73.42, 110, 220],
      mel: [
        '0:2 2:2 4:2 7:2 6:4 4:4', '5:4 4:2 3:2 2:8', '4:2 5:2 6:2 7:2 8:4 7:4', '6:12 r:4',
        '7:2 6:2 5:2 4:2 5:4 3:4', '4:4 2:4 1:8', '0:2 1:2 2:2 3:2 4:4 6:4', '7:12 r:4',
        '9:4 8:4 7:4 6:4', '7:4 5:4 4:8', '3:2 4:2 5:2 4:2 3:4 1:4', '0:12 r:4',
        'r:16', '-3:4 -1:4 0:8', 'r:16', '2:4 1:4 0:8',
      ],
      roots: [0, 3, 2, 4, 3, -2, 0, 4, 5, 3, 3, 0, 0, -3, 0, 0],
      drum: 'D.....T.D.....T.', bass: 'x...x...x...x...',
    },
    // ASGARD 3, Ragnarok: the Phrygian mode on D, fast and fierce, a horn over thundering drums
    asgard3: {
      name: 'RAGNAROK', key: 0, bpm: 120, bpmFree: 136, steps: [0, 1, 3, 5, 7, 8, 10], lead: 'horn', drone: [55, 73.42, 110],
      mel: [
        '0:4 1:4 0:4 -1:4', '0:8 2:4 1:4', '4:4 5:4 4:4 3:4', '1:12 r:4',
        '7:4 8:4 7:4 5:4', '4:8 3:4 1:4', '0:2 1:2 3:2 4:2 5:4 4:4', '1:12 r:4',
        '7:2 7:2 8:4 7:2 7:2 5:4', '4:4 3:4 1:8', '0:4 1:4 -1:4 -2:4', '0:12 r:4',
        'r:16', '-3:4 -2:4 -1:8', 'r:16', '1:8 0:8',
      ],
      roots: [0, 0, 3, 1, 3, 2, 0, 1, 4, 3, -2, 0, 0, -3, 0, 0],
      drum: 'D.D.D.T.D.D.DTDT', bass: 'x.x.x...x.x.x...',
    },
    // CHINA 2, Lantern Festival: quick and bright, the five-note scale on E, a zither and a busy woodblock
    china2: {
      name: 'LANTERN FESTIVAL', key: 2, bpm: 118, bpmFree: 134, steps: [0, 2, 4, 7, 9], lead: 'zheng', drone: [73.42, 110, 146.83],
      mel: [
        '0:2 1:2 2:2 3:2 4:4 3:4', '2:2 3:2 2:2 1:2 0:8', '3:2 4:2 5:2 6:2 7:4 6:4', '5:8 r:4 4:4',
        '5:2 5:2 6:2 5:2 4:4 3:4', '2:4 3:2 4:2 2:8', '1:2 2:2 3:2 2:2 1:4 0:4', '2:12 r:4',
        '7:4 6:2 5:2 6:4 5:4', '4:2 3:2 4:2 5:2 4:8', '3:2 2:2 1:2 0:2 1:4 2:4', '0:12 r:4',
        'r:16', '-2:4 -1:4 0:8', 'r:16', '2:2 1:2 0:4 -1:4 0:4',
      ],
      roots: [0, 0, 3, 3, 3, 0, 2, 0, 3, 3, 1, 0, 0, -2, 0, 0],
      drum: 'D.T.T.T.D.T.TTT.', bass: 'x...x.x.x...x...',
    },
    // CHINA 3, Mountain Mist: very slow, the five-note scale on C, a flute far off among the peaks
    china3: {
      name: 'MOUNTAIN MIST', key: -2, bpm: 72, bpmFree: 88, steps: [0, 2, 4, 7, 9], lead: 'flute', drone: [73.42, 110, 146.83],
      mel: [
        '4:8 3:4 4:4', '2:12 r:4', '3:4 4:4 5:8', '4:12 r:4',
        '5:6 4:2 3:8', '2:4 1:4 2:8', '0:4 1:4 2:4 4:4', '3:12 r:4',
        '6:8 5:4 4:4', '5:8 3:8', '2:4 3:4 2:4 1:4', '0:12 r:4',
        'r:16', '-1:8 0:8', 'r:16', '1:8 0:8',
      ],
      roots: [0, 0, 3, 3, 3, 0, 0, 3, 3, 3, 1, 0, 0, -1, 0, 0],
      drum: 'D...............', bass: 'x.......x.......',
    },
    // JAPAN 2, Koi Pond: the in scale on E, a plucked koto (zither) dripping like water, gentle drums
    japan2: {
      name: 'KOI POND', key: 2, bpm: 90, bpmFree: 106, steps: [0, 1, 5, 7, 8], lead: 'zheng', drone: [73.42, 110, 146.83],
      mel: [
        '4:2 3:2 2:4 3:2 2:2 1:4', '0:4 1:2 2:2 3:8', '5:2 4:2 3:4 4:2 3:2 2:4', '1:12 r:4',
        '2:2 3:2 4:2 5:2 6:4 5:4', '4:4 3:2 2:2 3:8', '2:2 1:2 0:4 1:4 2:4', '0:12 r:4',
        '7:4 6:2 5:2 4:4 3:4', '4:2 5:2 4:2 3:2 2:8', '3:4 2:4 1:4 2:4', '0:12 r:4',
        'r:16', '-1:4 -2:4 0:8', 'r:16', '2:2 1:2 0:4 -1:8',
      ],
      roots: [0, 0, 3, 2, 3, 2, 0, 0, 3, 2, 3, 0, 0, -2, 0, 0],
      drum: 'D.......T.....T.', bass: 'x.....x.x.......',
    },
    // JAPAN 3, Oni Drums: fast taiko rhythms and a fierce horn, the masks come out to dance
    japan3: {
      name: 'ONI DRUMS', key: 0, bpm: 124, bpmFree: 140, steps: [0, 1, 5, 7, 8], lead: 'horn', drone: [55, 73.42, 110],
      mel: [
        '0:4 2:4 3:4 2:4', '1:8 0:8', '3:4 4:4 5:4 4:4', '3:12 r:4',
        '5:2 5:2 6:4 5:4 4:4', '3:4 2:4 1:8', '0:2 1:2 2:2 3:2 4:8', '2:12 r:4',
        '5:4 5:4 6:4 7:4', '6:4 5:4 4:8', '3:4 2:4 1:4 -1:4', '0:12 r:4',
        'r:16', '-2:4 -1:4 0:8', 'r:16', '1:4 0:4 -1:8',
      ],
      roots: [0, 0, 2, 2, 3, 2, 0, 0, 3, 3, -1, 0, 0, -2, 0, 0],
      drum: 'D.DDT.D.DDT.DTDT', bass: 'x.xx..x.x.x...x.',
    },
    // ATLANTIS 2, Coral Garden: the Lydian mode on E, a plucked lyre over the slow swell of the sea
    atlantis2: {
      name: 'CORAL GARDEN', key: 2, bpm: 86, bpmFree: 102, steps: [0, 2, 4, 6, 7, 9, 11], lead: 'lyre', drone: [73.42, 110, 146.83],
      mel: [
        '0:2 2:2 4:2 6:2 7:4 6:4', '4:8 3:4 r:4', '2:2 4:2 6:2 8:2 9:4 8:4', '7:12 r:4',
        '6:2 4:2 3:2 2:2 3:4 4:4', '2:8 r:4 1:4', '0:2 1:2 2:2 3:2 4:4 6:4', '4:12 r:4',
        '9:4 8:4 7:4 6:4', '7:4 4:4 6:8', '4:2 3:2 2:2 1:2 2:4 1:4', '0:12 r:4',
        'r:16', '-1:8 0:8', 'r:16', '2:4 1:4 0:8',
      ],
      roots: [0, 3, 0, 4, 3, 0, 0, 4, 5, 3, 4, 0, 0, 4, 0, 0],
      drum: 'D.......D.....T.', bass: 'x.......x...x...',
    },
    // ATLANTIS 3, Kraken Deep: the minor mode on C, slow and dark, a deep horn from the bottom of the sea
    atlantis3: {
      name: 'KRAKEN DEEP', key: -2, bpm: 76, bpmFree: 92, steps: [0, 2, 3, 5, 7, 8, 10], lead: 'horn', drone: [55, 73.42, 110],
      mel: [
        '0:8 -1:4 0:4', '2:8 3:4 2:4', '0:4 2:4 4:8', '3:12 r:4',
        '5:8 4:4 3:4', '4:8 2:8', '3:4 2:4 1:4 -1:4', '0:12 r:4',
        '7:8 5:4 4:4', '5:4 4:4 3:8', '2:4 1:4 0:4 -1:4', '0:16',
        'r:16', '-3:8 -1:8', 'r:16', '-1:8 0:8',
      ],
      roots: [0, 2, 0, 3, 3, 2, -2, 0, 4, 3, -2, 0, 0, -3, 0, -1],
      drum: 'D.......D..D....', bass: 'x.......x..x....',
    },
  };
  const parse = mel => mel.map(bar => { const out = []; let t = 0; for (const tok of bar.split(' ')) { const [d, l] = tok.split(':'); if (d !== 'r') out.push([t, +d, +l]); t += +l; } return out; });
  for (const k in SONGS) SONGS[k].parsed = parse(SONGS[k].mel);
  let song = SONGS.egypt;
  const freq = deg => {
    const n = song.steps.length, o = Math.floor(deg / n), k = deg - o * n;
    return 293.66 * Math.pow(2, o + (song.steps[k] + (song.key || 0)) / 12);
  };

  let bus = null, drone = null, noise = null, timer = null, on = false, mode = 'normal';
  let nextT = 0, step = 0; // step counts 16ths since the start

  function ctx() { return AUDIO.ctx; }
  function setup() {
    const c = ctx();
    bus = c.createGain(); bus.gain.value = 0;
    bus.connect(AUDIO.master);
    const n = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noise = n;
  }
  function startDrone() {
    const c = ctx(), g = c.createGain(), lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 2;
    g.gain.value = 0.045;
    const kf = Math.pow(2, (song.key || 0) / 12), [d0, d1, d2] = song.drone.map(f => f * kf);
    const oscs = [[d0, 'sawtooth'], [d0 * 1.003, 'sawtooth'], [d1, 'triangle'], [d2, 'triangle']].map(([f, type]) => {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(lp); o.start(); return o;
    });
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 260; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    lp.connect(g); g.connect(bus);
    drone = { oscs: oscs.concat([lfo]), g };
  }
  function stopDrone() { if (!drone) return; drone.oscs.forEach(o => { try { o.stop(); } catch (e) { /* already stopped */ } }); drone.g.disconnect(); drone = null; }

  // ---- instruments (each schedules one note at time t)
  function lead(t, f, dur, vol) {
    if (song.lead === 'lyre') return lyre(t, f, dur, vol);
    if (song.lead === 'horn') return horn(t, f, dur, vol);
    if (song.lead === 'zheng') return lyre(t, f, dur, vol, true);
    if (song.lead === 'flute') return flute(t, f, dur, vol);
    const c = ctx(), o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = f; o2.frequency.value = f * 1.002;
    // vibrato that blooms on long notes, like a reed player
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.35, dur));
    vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    // a little scoop up into each note
    o.frequency.setValueAtTime(f * 0.97, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.linearRampToValueAtTime(2600, t + 0.06); lp.frequency.exponentialRampToValueAtTime(1400, t + dur); lp.Q.value = 3;
    const end = t + dur * 0.95;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.025); g.gain.setValueAtTime(vol * 0.85, Math.max(t + 0.03, end - 0.06)); g.gain.linearRampToValueAtTime(0, end);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(bus);
    [o, o2, vib].forEach(x => { x.start(t); x.stop(end + 0.02); });
  }
  // a plucked lyre: a bright attack that rings away, with a soft octave shimmer
  function lyre(t, f, dur, vol, bend) {
    const c = ctx(), o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2.003;
    if (bend) { // a zither player pressing the string: the note slides up into place
      o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.09);
      o2.frequency.setValueAtTime(f * 1.88, t); o2.frequency.exponentialRampToValueAtTime(f * 2.003, t + 0.09);
    }
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(5000, t); lp.frequency.exponentialRampToValueAtTime(1200, t + 0.4);
    const ring = Math.max(0.35, Math.min(1.4, dur * 1.6));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * 1.5, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + ring);
    const g2 = c.createGain(); g2.gain.value = 0.35; o2.connect(g2); g2.connect(lp);
    o.connect(lp); lp.connect(g); g.connect(bus);
    [o, o2].forEach(x => { x.start(t); x.stop(t + ring + 0.02); });
  }
  // a bamboo flute: a soft sine with breath noise and a slow vibrato
  function flute(t, f, dur, vol) {
    const c = ctx(), o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f * 2;
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 4.5; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.025, t + Math.min(0.5, dur));
    vib.connect(vg); vg.connect(o.frequency);
    o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f * 2, t + 0.08);
    const end = t + dur * 0.95;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * 1.3, t + 0.06); g.gain.setValueAtTime(vol, Math.max(t + 0.07, end - 0.1)); g.gain.linearRampToValueAtTime(0, end);
    o.connect(g); g.connect(bus);
    [o, vib].forEach(x => { x.start(t); x.stop(end + 0.02); });
    hiss(t, vol * 0.5, 'bandpass', f * 2, 2, Math.min(0.25, dur)); // the breath
  }
  // a deep horn: a slow swell through a dark filter
  function horn(t, f, dur, vol) {
    const c = ctx(), o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = f / 2; o2.frequency.value = f / 2 * 1.004;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(1300, t + 0.18); lp.frequency.linearRampToValueAtTime(900, t + dur); lp.Q.value = 1.5;
    const end = t + dur * 0.97;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * 1.2, t + 0.12); g.gain.setValueAtTime(vol, Math.max(t + 0.13, end - 0.12)); g.gain.linearRampToValueAtTime(0, end);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(bus);
    [o, o2].forEach(x => { x.start(t); x.stop(end + 0.02); });
  }
  function oud(t, f, vol) {
    const c = ctx(), o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = f;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 8, t); lp.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.25); lp.Q.value = 4;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.5);
  }
  function dum(t, vol) {
    const c = ctx(), o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(58, t + 0.14);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.34);
  }
  function hiss(t, vol, type, f, q, dur) {
    const c = ctx(), s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise; bp.type = type; bp.frequency.value = f; bp.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(bp); bp.connect(g); g.connect(bus); s.start(t, Math.random() * 0.3); s.stop(t + dur + 0.01);
  }
  const tek = (t, vol) => hiss(t, vol, 'bandpass', 3200, 1.2, 0.06);
  const jingle = (t, vol) => hiss(t, vol, 'highpass', 7500, 0.7, 0.09);

  // ---- the sequencer: schedules a little ahead of time so timing stays tight
  function tick() {
    const c = ctx(); if (!c) return;
    const free = mode === 'free', sp = 60 / (free ? song.bpmFree : song.bpm) / 4;
    if (nextT < c.currentTime) nextT = c.currentTime + 0.05;
    while (nextT < c.currentTime + 0.2) {
      const s16 = step % 16, bar = Math.floor(step / 16) % song.mel.length, t = nextT;
      // drums
      const dr = song.drum[s16];
      if (dr === 'D') dum(t, song.lead === 'horn' || song.lead === 'flute' ? 0.75 : 0.55);
      else if (dr === 'T') tek(t, 0.22);
      else if (s16 % 2 === 1) tek(t, 0.05); // ghost notes
      if (free) jingle(t, s16 % 4 === 2 ? 0.1 : 0.05);
      else if (s16 % 4 === 2) jingle(t, 0.04);
      // oud bass
      if (song.bass[s16] === 'x') oud(t, freq(song.roots[bar] + (s16 === 6 ? 4 : 0) - 14) * 1, s16 === 0 ? 0.32 : 0.2);
      // lead
      for (const [st, deg, len] of song.parsed[bar]) if (st === s16) lead(t, freq(deg + (free ? 7 : 0)), len * sp, free ? 0.07 : 0.08);
      step++; nextT += sp;
    }
  }

  function start() {
    if (on || !AUDIO.ctx) return;
    if (!bus) setup();
    on = true; step = 0; nextT = ctx().currentTime + 0.1;
    startDrone();
    const g = bus.gain, now = ctx().currentTime; g.cancelScheduledValues(now); g.setValueAtTime(0, now); g.linearRampToValueAtTime(VOL, now + 2);
    timer = setInterval(tick, 40); tick();
  }
  function stop() {
    if (!on) return;
    on = false; clearInterval(timer); timer = null;
    const g = bus.gain, now = ctx().currentTime; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.3);
    setTimeout(stopDrone, 400);
  }
  function sync() { if (AUDIO.ctx && SAVE.music && !document.hidden) start(); else stop(); }
  function setMode(m) { mode = m; }
  /** Switch to a table's tune (restarts the tune from its first bar). */
  function setTheme(id) {
    const next = SONGS[id] || SONGS.egypt; if (next === song) return;
    song = next; step = 0;
    if (on) { stopDrone(); startDrone(); }
  }
  function duck(sec) {
    if (!on) return;
    const g = bus.gain, now = ctx().currentTime;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(VOL * 0.35, now + 0.08); g.setValueAtTime(VOL * 0.35, now + sec); g.linearRampToValueAtTime(VOL, now + sec + 0.8);
  }
  document.addEventListener('visibilitychange', () => { if (AUDIO.ctx) { if (document.hidden) { stop(); AUDIO.ctx.suspend(); } else { AUDIO.ctx.resume(); sync(); } } });
  /** A tune's name, for the customize panel. */
  const name = id => (SONGS[id] || SONGS.egypt).name;
  return { sync, start, stop, setMode, setTheme, duck, name, get on() { return on; } };
})();
