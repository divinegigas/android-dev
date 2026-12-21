/* Graveyard table layout: one tall connected table built on the owner's three painted panels.
 *
 *   zone 2  BELL TOWER   (top, panel 3)     the Bell Lich in front of the rose window, bells, the orbit round the arch
 *   zone 1  CHAPEL       (middle, panel 2)  the witch, three eyes, candle bumpers, H-E-X top lanes, the bell rope
 *   zone 0  CRYPT        (bottom, panel 1)  cauldrons, the zombie bank, the mission hole, the Bone Cannon, the drain
 *
 * WRITTEN BY tools/build-table.py: change the numbers there and run it, rather than editing this file.
 *
 * The walls follow the rails painted on the panels. The three zones are one playfield, 540 wide and
 * 2880 tall; each has its own flippers. A ball past a zone's flippers drains down the middle into the
 * zone below (only the Crypt can lose the ball). Ways up: the plunger (up the shooter lane on the right,
 * over the arch into the Chapel's top lanes), the stairs up the middle of the Crypt and of the Chapel
 * (a cannon fires the ball up through the next zone's drain, past its flippers), the Bone Cannon up the
 * Crypt's left lane into the Chapel, and the lit bell rope up the left lane round the Tower's orbit.
 *
 * Coordinates: each zone's parts are in that zone's own 540 x 960 box (y grows downward); its `y0` says
 * where the box sits on the tall table. Part types are listed in game.js (buildWorld). Plain JSON
 * between the first { and the last }.
 */
var TABLES = typeof TABLES !== 'undefined' ? TABLES : {};
TABLES.graveyard =
{
 "name": "GRAVEYARD",
 "size": [
  540,
  960
 ],
 "height": 2880,
 "drainY": 2920,
 "serve": [
  495,
  2800
 ],
 "shooterLane": {
  "x0": 475,
  "x1": 515,
  "waitAbove": 2400
 },
 "zoneHysteresis": 30,
 "common": [],
 "zones": [
  {
   "id": "crypt",
   "name": "THE CRYPT",
   "y0": 1920,
   "goal": "UP THE MIDDLE: CHAPEL STAIRS  \u00b7  UP THE LEFT: BONE CANNON",
   "parts": [
    {
     "type": "wall",
     "id": "leftWall",
     "r": 3,
     "points": [
      [
       22,
       -10
      ],
      [
       22,
       776
      ],
      [
       214,
       894
      ],
      [
       218,
       900
      ],
      [
       218,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "slopeR",
     "r": 3,
     "points": [
      [
       466,
       776
      ],
      [
       273,
       894
      ],
      [
       270,
       900
      ],
      [
       270,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "laneWall",
     "r": 6,
     "points": [
      [
       469,
       -10
      ],
      [
       469,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "laneOuter",
     "r": 6,
     "points": [
      [
       521,
       -10
      ],
      [
       521,
       980
      ]
     ]
    },
    {
     "type": "plunger",
     "id": "plunger",
     "x0": 477,
     "x1": 513,
     "y": 905,
     "maxPull": 45
    },
    {
     "type": "wall",
     "id": "laneRail",
     "r": 5,
     "points": [
      [
       75,
       -10
      ],
      [
       75,
       208
      ]
     ]
    },
    {
     "type": "wall",
     "id": "spikeL",
     "r": 3,
     "points": [
      [
       80,
       212
      ],
      [
       240,
       30
      ],
      [
       240,
       -10
      ]
     ]
    },
    {
     "type": "wall",
     "id": "spikeR",
     "r": 3,
     "points": [
      [
       303,
       -10
      ],
      [
       303,
       30
      ],
      [
       466,
       200
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railLTop",
     "r": 3,
     "points": [
      [
       63,
       581
      ],
      [
       63,
       600
      ]
     ]
    },
    {
     "type": "gate",
     "id": "saveL",
     "r": 3,
     "points": [
      [
       63,
       600
      ],
      [
       63,
       728
      ]
     ],
     "blocks": [
      1.0,
      0.0
     ]
    },
    {
     "type": "wall",
     "id": "guideL",
     "r": 3,
     "points": [
      [
       63,
       728
      ],
      [
       148,
       782
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railLIn",
     "r": 3,
     "points": [
      [
       104.5,
       581
      ],
      [
       104.5,
       708
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railRIn",
     "r": 3,
     "points": [
      [
       385,
       581
      ],
      [
       385,
       702
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railRTop",
     "r": 3,
     "points": [
      [
       425,
       581
      ],
      [
       425,
       600
      ]
     ]
    },
    {
     "type": "gate",
     "id": "saveR",
     "r": 3,
     "points": [
      [
       425,
       600
      ],
      [
       425,
       728
      ]
     ],
     "blocks": [
      -1.0,
      0.0
     ]
    },
    {
     "type": "wall",
     "id": "guideR",
     "r": 3,
     "points": [
      [
       425,
       728
      ],
      [
       342,
       782
      ]
     ]
    },
    {
     "type": "kickback",
     "id": "kickback",
     "x": 44,
     "y": 705,
     "r": 14
    },
    {
     "type": "flipper",
     "id": "flipL",
     "side": "L",
     "px": 156,
     "py": 797,
     "len": 74,
     "r0": 12,
     "r1": 6.5,
     "rest": 30,
     "up": -38
    },
    {
     "type": "flipper",
     "id": "flipR",
     "side": "R",
     "px": 334,
     "py": 797,
     "len": 74,
     "r0": 12,
     "r1": 6.5,
     "rest": 150,
     "up": 218
    },
    {
     "type": "sling",
     "id": "leftSling",
     "r": 5,
     "points": [
      [
       110,
       605
      ],
      [
       110,
       700
      ],
      [
       147,
       725
      ]
     ],
     "face": [
      0,
      2
     ]
    },
    {
     "type": "sling",
     "id": "rightSling",
     "r": 5,
     "points": [
      [
       380,
       605
      ],
      [
       380,
       700
      ],
      [
       343,
       725
      ]
     ],
     "face": [
      0,
      2
     ]
    },
    {
     "type": "spinner",
     "id": "spinBone",
     "points": [
      [
       28,
       182
      ],
      [
       70,
       182
      ]
     ]
    },
    {
     "type": "saucer",
     "id": "boneCannon",
     "x": 47,
     "y": 122,
     "r": 16,
     "hold": 0.5,
     "kick": [
      0,
      -1
     ],
     "kickSpeed": 1650,
     "cannon": true
    },
    {
     "type": "gate",
     "id": "laneDrop",
     "r": 3,
     "points": [
      [
       25,
       198
      ],
      [
       70,
       248
      ]
     ],
     "blocks": [
      0.743,
      -0.669
     ]
    },
    {
     "type": "rampGate",
     "id": "stairsIn",
     "points": [
      [
       240,
       28
      ],
      [
       320,
       28
      ]
     ],
     "dir": [
      0,
      -1
     ],
     "from": 0,
     "to": 3,
     "name": "CHAPEL STAIRS"
    },
    {
     "type": "wall",
     "id": "stairsWall",
     "r": 3,
     "points": [
      [
       320,
       36
      ],
      [
       303,
       24
      ],
      [
       276,
       -5
      ],
      [
       271,
       -67
      ],
      [
       292,
       -240
      ]
     ],
     "layer": 3
    },
    {
     "type": "saucer",
     "id": "stairsScoop",
     "x": 230,
     "y": 130,
     "r": 22,
     "hold": 0.3,
     "kick": [
      0.152,
      -0.988
     ],
     "kickSpeed": 820,
     "upOnly": true,
     "catchAny": true,
     "cannon": true,
     "kickLayer": 3
    },
    {
     "type": "saucer",
     "id": "stairsCannon",
     "x": 250,
     "y": 0,
     "r": 20,
     "hold": 0.45,
     "kick": [
      0.1,
      -0.995
     ],
     "kickSpeed": 1300,
     "upOnly": true,
     "cannon": true,
     "layer": 3
    },
    {
     "type": "rampGate",
     "id": "stairsOut",
     "points": [
      [
       212,
       -228
      ],
      [
       298,
       -228
      ]
     ],
     "dir": [
      0,
      -1
     ],
     "from": 3,
     "to": 0,
     "made": true,
     "name": "CHAPEL STAIRS"
    },
    {
     "type": "rollover",
     "id": "graveG",
     "group": "grave",
     "x": 135,
     "y": 205,
     "r": 15,
     "label": "G"
    },
    {
     "type": "rollover",
     "id": "graveR",
     "group": "grave",
     "x": 185,
     "y": 150,
     "r": 15,
     "label": "R"
    },
    {
     "type": "rollover",
     "id": "graveA",
     "group": "grave",
     "x": 218,
     "y": 100,
     "r": 15,
     "label": "A"
    },
    {
     "type": "rollover",
     "id": "graveV",
     "group": "grave",
     "x": 358,
     "y": 150,
     "r": 15,
     "label": "V"
    },
    {
     "type": "rollover",
     "id": "graveE",
     "group": "grave",
     "x": 408,
     "y": 205,
     "r": 15,
     "label": "E"
    },
    {
     "type": "bumper",
     "id": "cauldronL",
     "look": "cauldron",
     "x": 338,
     "y": 245,
     "r": 25
    },
    {
     "type": "bumper",
     "id": "cauldronR",
     "look": "cauldron",
     "x": 398,
     "y": 290,
     "r": 25
    },
    {
     "type": "bumper",
     "id": "cauldronB",
     "look": "cauldron",
     "x": 345,
     "y": 330,
     "r": 25
    },
    {
     "type": "bumper",
     "id": "cauldronD",
     "look": "cauldron",
     "x": 55,
     "y": 425,
     "r": 22
    },
    {
     "type": "bumper",
     "id": "cauldronE",
     "look": "cauldron",
     "x": 150,
     "y": 410,
     "r": 23
    },
    {
     "type": "dropBank",
     "id": "zombies",
     "r": 4,
     "face": [
      -1,
      0
     ],
     "targets": [
      [
       [
        455,
        380
       ],
       [
        455,
        414
       ]
      ],
      [
       [
        455,
        424
       ],
       [
        455,
        458
       ]
      ],
      [
       [
        455,
        468
       ],
       [
        455,
        502
       ]
      ]
     ]
    },
    {
     "type": "saucer",
     "id": "cryptHole",
     "x": 92,
     "y": 455,
     "r": 15,
     "hold": 1.2,
     "kick": [
      0.55,
      0.84
     ],
     "kickSpeed": 560
    },
    {
     "type": "kicker",
     "id": "kickL",
     "x": 31,
     "y": 355,
     "r": 10
    },
    {
     "type": "kicker",
     "id": "kickR",
     "x": 457,
     "y": 300,
     "r": 10
    },
    {
     "type": "flipper",
     "id": "flipUR",
     "side": "R",
     "px": 455,
     "py": 520,
     "len": 56,
     "r0": 11,
     "r1": 6,
     "rest": 130,
     "up": 185
    }
   ],
   "enemies": [
    {
     "kind": "zombie",
     "id": "ghoul1",
     "y": 520,
     "x0": 150,
     "x1": 345,
     "speed": 32,
     "phase": 0
    },
    {
     "kind": "zombie",
     "id": "ghoul2",
     "y": 600,
     "x0": 175,
     "x1": 320,
     "speed": 26,
     "phase": 0.6
    },
    {
     "kind": "bat",
     "id": "bat1",
     "cx": 245,
     "cy": 430,
     "ax": 140,
     "ay": 20,
     "speed": 0.7,
     "phase": 0
    },
    {
     "kind": "bat",
     "id": "bat2",
     "cx": 245,
     "cy": 215,
     "ax": 90,
     "ay": 15,
     "speed": 0.9,
     "phase": 2
    },
    {
     "kind": "bat",
     "id": "bat3",
     "cx": 245,
     "cy": 680,
     "ax": 110,
     "ay": 15,
     "speed": 0.75,
     "phase": 1.2
    },
    {
     "kind": "zombie",
     "id": "ghoul3",
     "y": 440,
     "x0": 180,
     "x1": 330,
     "speed": 30,
     "phase": 0.3
    },
    {
     "kind": "bat",
     "id": "bat4",
     "cx": 300,
     "cy": 140,
     "ax": 60,
     "ay": 20,
     "speed": 1.1,
     "phase": 3.5
    }
   ]
  },
  {
   "id": "chapel",
   "name": "THE CHAPEL",
   "y0": 960,
   "goal": "CLOSE ALL 3 EYES TO LIGHT THE BELL ROPE",
   "parts": [
    {
     "type": "wall",
     "id": "leftWall",
     "r": 3,
     "points": [
      [
       22,
       -10
      ],
      [
       22,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "laneRailA",
     "r": 5,
     "points": [
      [
       75,
       -10
      ],
      [
       75,
       203
      ]
     ]
    },
    {
     "type": "wall",
     "id": "laneRailB",
     "r": 5,
     "points": [
      [
       75,
       260
      ],
      [
       75,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "slopeL",
     "r": 3,
     "points": [
      [
       80,
       756
      ],
      [
       214,
       891
      ],
      [
       217,
       895
      ]
     ]
    },
    {
     "type": "wall",
     "id": "slopeR",
     "r": 3,
     "points": [
      [
       466,
       776
      ],
      [
       273,
       893
      ],
      [
       270,
       897
      ]
     ]
    },
    {
     "type": "wall",
     "id": "drainL",
     "r": 3,
     "points": [
      [
       217,
       895
      ],
      [
       240,
       960
      ],
      [
       240,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "drainR",
     "r": 3,
     "points": [
      [
       270,
       897
      ],
      [
       303,
       960
      ],
      [
       303,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "slopeTL",
     "r": 3,
     "points": [
      [
       80,
       200
      ],
      [
       240,
       28
      ],
      [
       240,
       -10
      ]
     ]
    },
    {
     "type": "wall",
     "id": "chanR",
     "r": 3,
     "points": [
      [
       303,
       -10
      ],
      [
       303,
       12
      ],
      [
       338,
       48
      ],
      [
       338,
       186
      ]
     ]
    },
    {
     "type": "arc",
     "id": "laneArc",
     "r": 3,
     "cx": 425,
     "cy": 215,
     "radius": 93,
     "a0": 200,
     "a1": 360,
     "segments": 24
    },
    {
     "type": "wall",
     "id": "laneWall",
     "r": 6,
     "points": [
      [
       469,
       216
      ],
      [
       469,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "laneOuter",
     "r": 6,
     "points": [
      [
       521,
       215
      ],
      [
       521,
       980
      ]
     ]
    },
    {
     "type": "gate",
     "id": "laneGate",
     "r": 2,
     "points": [
      [
       463,
       212
      ],
      [
       521,
       192
      ]
     ],
     "blocks": [
      -0.326,
      -0.945
     ]
    },
    {
     "type": "wall",
     "id": "topRailA",
     "r": 3,
     "points": [
      [
       379.5,
       232
      ],
      [
       379.5,
       315
      ]
     ]
    },
    {
     "type": "wall",
     "id": "topRailB",
     "r": 3,
     "points": [
      [
       420.5,
       232
      ],
      [
       420.5,
       315
      ]
     ]
    },
    {
     "type": "rollover",
     "id": "hexH",
     "group": "hex",
     "x": 355,
     "y": 272,
     "r": 15,
     "label": "H"
    },
    {
     "type": "rollover",
     "id": "hexE",
     "group": "hex",
     "x": 400,
     "y": 272,
     "r": 15,
     "label": "E"
    },
    {
     "type": "rollover",
     "id": "hexX",
     "group": "hex",
     "x": 442,
     "y": 272,
     "r": 15,
     "label": "X"
    },
    {
     "type": "wall",
     "id": "railLOut",
     "r": 3,
     "points": [
      [
       115,
       583
      ],
      [
       115,
       729
      ],
      [
       198,
       781
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railLIn",
     "r": 3,
     "points": [
      [
       155,
       583
      ],
      [
       155,
       708
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railRIn",
     "r": 3,
     "points": [
      [
       385,
       583
      ],
      [
       385,
       708
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railROut",
     "r": 3,
     "points": [
      [
       425,
       583
      ],
      [
       425,
       720
      ],
      [
       343,
       781
      ]
     ]
    },
    {
     "type": "flipper",
     "id": "flipL",
     "side": "L",
     "px": 206,
     "py": 796,
     "len": 50,
     "r0": 11,
     "r1": 6,
     "rest": 30,
     "up": -38
    },
    {
     "type": "flipper",
     "id": "flipR",
     "side": "R",
     "px": 335,
     "py": 796,
     "len": 50,
     "r0": 11,
     "r1": 6,
     "rest": 150,
     "up": 218
    },
    {
     "type": "sling",
     "id": "leftSling",
     "r": 5,
     "points": [
      [
       160,
       605
      ],
      [
       160,
       700
      ],
      [
       195,
       725
      ]
     ],
     "face": [
      0,
      2
     ]
    },
    {
     "type": "sling",
     "id": "rightSling",
     "r": 5,
     "points": [
      [
       380,
       605
      ],
      [
       380,
       700
      ],
      [
       345,
       725
      ]
     ],
     "face": [
      0,
      2
     ]
    },
    {
     "type": "gate",
     "id": "laneTurn",
     "r": 3,
     "points": [
      [
       25,
       236
      ],
      [
       75,
       203
      ]
     ],
     "blocks": [
      0.551,
      0.835
     ]
    },
    {
     "type": "spinner",
     "id": "spinLane",
     "points": [
      [
       80,
       209
      ],
      [
       80,
       254
      ]
     ]
    },
    {
     "type": "saucer",
     "id": "bellRope",
     "x": 54,
     "y": 232,
     "r": 16,
     "hold": 0.8,
     "kick": [
      0,
      -1
     ],
     "kickSpeed": 2000,
     "lift": true,
     "catchAny": true,
     "kickLayer": 4
    },
    {
     "type": "wall",
     "id": "ropeWallA",
     "r": 0,
     "points": [
      [
       25,
       250
      ],
      [
       25,
       -390
      ]
     ],
     "layer": 4
    },
    {
     "type": "wall",
     "id": "ropeWallB",
     "r": 0,
     "points": [
      [
       75,
       250
      ],
      [
       75,
       -390
      ]
     ],
     "layer": 4
    },
    {
     "type": "rampGate",
     "id": "ropeOut",
     "points": [
      [
       25,
       -380
      ],
      [
       75,
       -380
      ]
     ],
     "dir": [
      0,
      -1
     ],
     "from": 4,
     "to": 0,
     "oneWay": true,
     "name": "BELL ROPE"
    },
    {
     "type": "rampGate",
     "id": "stairsIn",
     "points": [
      [
       240,
       28
      ],
      [
       320,
       28
      ]
     ],
     "dir": [
      0,
      -1
     ],
     "from": 0,
     "to": 3,
     "name": "TOWER STAIRS"
    },
    {
     "type": "wall",
     "id": "stairsWall",
     "r": 3,
     "points": [
      [
       320,
       36
      ],
      [
       303,
       24
      ],
      [
       276,
       -5
      ],
      [
       271,
       -67
      ],
      [
       292,
       -240
      ]
     ],
     "layer": 3
    },
    {
     "type": "saucer",
     "id": "stairsScoop",
     "x": 235,
     "y": 160,
     "r": 22,
     "hold": 0.3,
     "kick": [
      0.093,
      -0.996
     ],
     "kickSpeed": 820,
     "upOnly": true,
     "catchAny": true,
     "cannon": true,
     "kickLayer": 3
    },
    {
     "type": "saucer",
     "id": "stairsCannon",
     "x": 250,
     "y": 0,
     "r": 20,
     "hold": 0.45,
     "kick": [
      0.03,
      -1.0
     ],
     "kickSpeed": 1450,
     "upOnly": true,
     "cannon": true,
     "layer": 3
    },
    {
     "type": "rampGate",
     "id": "stairsOut",
     "points": [
      [
       212,
       -228
      ],
      [
       298,
       -228
      ]
     ],
     "dir": [
      0,
      -1
     ],
     "from": 3,
     "to": 0,
     "made": true,
     "name": "TOWER STAIRS"
    },
    {
     "type": "eye",
     "id": "eye1",
     "x": 99,
     "y": 335,
     "r": 18
    },
    {
     "type": "eye",
     "id": "eye2",
     "x": 99,
     "y": 395,
     "r": 18
    },
    {
     "type": "eye",
     "id": "eye3",
     "x": 99,
     "y": 455,
     "r": 18
    },
    {
     "type": "bumper",
     "id": "candleL",
     "look": "candle",
     "x": 330,
     "y": 395,
     "r": 24
    },
    {
     "type": "bumper",
     "id": "candleR",
     "look": "candle",
     "x": 400,
     "y": 395,
     "r": 24
    },
    {
     "type": "bumper",
     "id": "candleB",
     "look": "candle",
     "x": 365,
     "y": 470,
     "r": 24
    },
    {
     "type": "bumper",
     "id": "candleD",
     "look": "candle",
     "x": 170,
     "y": 600,
     "r": 22
    },
    {
     "type": "bumper",
     "id": "candleE",
     "look": "candle",
     "x": 438,
     "y": 478,
     "r": 20
    },
    {
     "type": "kicker",
     "id": "kickL",
     "x": 84,
     "y": 292,
     "r": 10
    },
    {
     "type": "flipper",
     "id": "flipUL",
     "side": "L",
     "px": 88,
     "py": 525,
     "len": 58,
     "r0": 11,
     "r1": 6,
     "rest": 25,
     "up": -35
    },
    {
     "type": "kicker",
     "id": "kickR",
     "x": 458,
     "y": 560,
     "r": 10
    }
   ],
   "enemies": [
    {
     "kind": "witch",
     "id": "witch",
     "cx": 250,
     "cy": 300,
     "ax": 80,
     "ay": 20,
     "speed": 0.55,
     "phase": 0
    },
    {
     "kind": "bat",
     "id": "bat1",
     "cx": 250,
     "cy": 500,
     "ax": 150,
     "ay": 30,
     "speed": 0.8,
     "phase": 1
    },
    {
     "kind": "bat",
     "id": "bat2",
     "cx": 250,
     "cy": 640,
     "ax": 90,
     "ay": 18,
     "speed": 1.0,
     "phase": 3
    },
    {
     "kind": "zombie",
     "id": "ghoul1",
     "y": 560,
     "x0": 170,
     "x1": 300,
     "speed": 26,
     "phase": 0.5
    },
    {
     "kind": "zombie",
     "id": "ghoul2",
     "y": 665,
     "x0": 200,
     "x1": 330,
     "speed": 22,
     "phase": 0.2
    },
    {
     "kind": "bat",
     "id": "bat3",
     "cx": 200,
     "cy": 400,
     "ax": 70,
     "ay": 25,
     "speed": 0.9,
     "phase": 4
    },
    {
     "kind": "bat",
     "id": "bat4",
     "cx": 300,
     "cy": 200,
     "ax": 80,
     "ay": 15,
     "speed": 1.2,
     "phase": 1.6
    }
   ]
  },
  {
   "id": "tower",
   "name": "THE BELL TOWER",
   "y0": 0,
   "goal": "SLAY THE BELL LICH",
   "parts": [
    {
     "type": "wall",
     "id": "leftWall",
     "r": 3,
     "points": [
      [
       22,
       980
      ],
      [
       22,
       285
      ]
     ]
    },
    {
     "type": "arc",
     "id": "outerArch",
     "r": 3,
     "cx": 269.5,
     "cy": 285,
     "radius": 249,
     "a0": 180,
     "a1": 360,
     "segments": 36
    },
    {
     "type": "wall",
     "id": "rightWall",
     "r": 3,
     "points": [
      [
       517,
       285
      ],
      [
       517,
       465
      ],
      [
       465,
       522
      ],
      [
       465,
       770
      ],
      [
       275,
       895
      ],
      [
       272,
       897
      ]
     ]
    },
    {
     "type": "arc",
     "id": "innerArch",
     "r": 5,
     "cx": 269.5,
     "cy": 285,
     "radius": 197.5,
     "a0": 180,
     "a1": 360,
     "segments": 30
    },
    {
     "type": "wall",
     "id": "innerL",
     "r": 5,
     "points": [
      [
       72,
       285
      ],
      [
       72,
       729
      ],
      [
       153,
       782
      ]
     ]
    },
    {
     "type": "wall",
     "id": "innerR",
     "r": 5,
     "points": [
      [
       467,
       285
      ],
      [
       467,
       430
      ],
      [
       462,
       436
      ]
     ]
    },
    {
     "type": "gate",
     "id": "orbitExit",
     "r": 3,
     "points": [
      [
       465,
       437
      ],
      [
       515,
       449
      ]
     ],
     "blocks": [
      -0.233,
      0.972
     ]
    },
    {
     "type": "wall",
     "id": "pocketRail",
     "r": 5,
     "points": [
      [
       73,
       806
      ],
      [
       73,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "slopeL",
     "r": 3,
     "points": [
      [
       78,
       805
      ],
      [
       216,
       895
      ],
      [
       219,
       897
      ]
     ]
    },
    {
     "type": "gate",
     "id": "laneDrop",
     "r": 3,
     "points": [
      [
       25,
       752
      ],
      [
       70,
       792
      ]
     ],
     "blocks": [
      0.664,
      -0.747
     ]
    },
    {
     "type": "wall",
     "id": "drainL",
     "r": 3,
     "points": [
      [
       219,
       897
      ],
      [
       240,
       960
      ],
      [
       240,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "drainR",
     "r": 3,
     "points": [
      [
       272,
       897
      ],
      [
       303,
       960
      ],
      [
       303,
       980
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railLA",
     "r": 3,
     "points": [
      [
       114.5,
       579
      ],
      [
       114.5,
       711
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railLB",
     "r": 3,
     "points": [
      [
       153,
       579
      ],
      [
       153,
       726
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railRA",
     "r": 3,
     "points": [
      [
       385,
       579
      ],
      [
       385,
       711
      ]
     ]
    },
    {
     "type": "wall",
     "id": "railRB",
     "r": 3,
     "points": [
      [
       425,
       579
      ],
      [
       425,
       726
      ],
      [
       342,
       782
      ]
     ]
    },
    {
     "type": "flipper",
     "id": "flipL",
     "side": "L",
     "px": 161,
     "py": 797,
     "len": 72,
     "r0": 12,
     "r1": 6.5,
     "rest": 30,
     "up": -38
    },
    {
     "type": "flipper",
     "id": "flipR",
     "side": "R",
     "px": 334,
     "py": 797,
     "len": 72,
     "r0": 12,
     "r1": 6.5,
     "rest": 150,
     "up": 218
    },
    {
     "type": "sling",
     "id": "leftSling",
     "r": 5,
     "points": [
      [
       161,
       600
      ],
      [
       161,
       700
      ],
      [
       197,
       725
      ]
     ],
     "face": [
      0,
      2
     ]
    },
    {
     "type": "sling",
     "id": "rightSling",
     "r": 5,
     "points": [
      [
       380,
       600
      ],
      [
       380,
       700
      ],
      [
       344,
       725
      ]
     ],
     "face": [
      0,
      2
     ]
    },
    {
     "type": "lane",
     "id": "laneR",
     "x": 111,
     "y": 127,
     "r": 16,
     "label": "R"
    },
    {
     "type": "lane",
     "id": "laneI",
     "x": 269.5,
     "y": 61,
     "r": 16,
     "label": "I"
    },
    {
     "type": "lane",
     "id": "laneP",
     "x": 428,
     "y": 127,
     "r": 16,
     "label": "P"
    },
    {
     "type": "spinner",
     "id": "spinOrbit",
     "points": [
      [
       473,
       340
      ],
      [
       513,
       340
      ]
     ]
    },
    {
     "type": "bumper",
     "id": "bellL",
     "look": "bell",
     "x": 150,
     "y": 365,
     "r": 25
    },
    {
     "type": "bumper",
     "id": "bellR",
     "look": "bell",
     "x": 392,
     "y": 365,
     "r": 25
    },
    {
     "type": "bumper",
     "id": "bellB",
     "look": "bell",
     "x": 330,
     "y": 488,
     "r": 23
    },
    {
     "type": "bumper",
     "id": "bellD",
     "look": "bell",
     "x": 130,
     "y": 462,
     "r": 22
    },
    {
     "type": "bumper",
     "id": "bellE",
     "look": "bell",
     "x": 405,
     "y": 528,
     "r": 22
    },
    {
     "type": "post",
     "id": "tombL",
     "x": 200,
     "y": 520,
     "r": 12
    },
    {
     "type": "flipper",
     "id": "flipUL",
     "side": "L",
     "px": 86,
     "py": 560,
     "len": 60,
     "r0": 11,
     "r1": 6,
     "rest": 25,
     "up": -35
    },
    {
     "type": "post",
     "id": "tombR",
     "x": 420,
     "y": 520,
     "r": 12
    },
    {
     "type": "kicker",
     "id": "kickL",
     "x": 83,
     "y": 430,
     "r": 10
    },
    {
     "type": "kicker",
     "id": "kickR",
     "x": 457,
     "y": 548,
     "r": 10
    }
   ],
   "enemies": [
    {
     "kind": "boss",
     "id": "lich",
     "cx": 270,
     "cy": 238,
     "ax": 55,
     "ay": 10,
     "speed": 0.55,
     "phase": 0
    },
    {
     "kind": "bat",
     "id": "bat1",
     "cx": 270,
     "cy": 420,
     "ax": 140,
     "ay": 25,
     "speed": 1.0,
     "phase": 0
    },
    {
     "kind": "bat",
     "id": "bat2",
     "cx": 270,
     "cy": 600,
     "ax": 120,
     "ay": 25,
     "speed": 0.8,
     "phase": 2.5
    },
    {
     "kind": "bat",
     "id": "bat3",
     "cx": 270,
     "cy": 700,
     "ax": 90,
     "ay": 15,
     "speed": 0.95,
     "phase": 1.2
    },
    {
     "kind": "witch",
     "id": "witch",
     "cx": 270,
     "cy": 330,
     "ax": 90,
     "ay": 15,
     "speed": 0.5,
     "phase": 2
    },
    {
     "kind": "zombie",
     "id": "ghoul1",
     "y": 660,
     "x0": 200,
     "x1": 320,
     "speed": 24,
     "phase": 0.4
    }
   ]
  }
 ]
}
;
if (typeof module !== 'undefined' && module.exports) module.exports = TABLES;
