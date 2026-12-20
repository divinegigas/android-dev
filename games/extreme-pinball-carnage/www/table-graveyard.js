/* Graveyard table layout: one tall connected table with three zones stacked on top of each other.
 *
 *   zone 2  BELL TOWER   (top)     the Bell Lich boss, bell bumpers, R.I.P. lanes
 *   zone 1  CHAPEL       (middle)  the witch, three eyes to close, candle bumpers, the bell rope hole
 *   zone 0  CRYPT        (bottom)  cauldrons, zombie bank, walking zombies, mission hole, the drain
 *
 * The three zones are one playfield, 540 wide and 2880 tall. Each zone has its own flippers near its
 * bottom. A ball that gets past a higher zone's flippers falls into the zone below; a ball shot up a
 * side lane, or through the gap between a higher zone's flippers, climbs into the zone above. The
 * view follows the ball from zone to zone. The plunger shoots the ball up the shooter lane, round
 * the curved rail at its top and down into the Chapel. Only the Crypt can lose the ball; its outlanes
 * end in chutes, and a well-timed nudge can bounce a ball in a chute back onto its flipper.
 *
 * This is the layout file (the design doc's table.json). Everything between the first { and the
 * last } is plain JSON; it's wrapped in a script line so the game also opens from a file.
 *
 * Coordinates: each zone's parts and enemies are written in that zone's own 540 x 960 box (y grows
 * downward), and the zone's `y0` says where that box sits on the tall table. `common` parts appear
 * in every zone. Table-level numbers (serve, drainY, shooterLane) are in whole-table coordinates.
 *
 * Part types:
 *   wall     a rail through `points`; `r` is its half-thickness
 *   arc      a curved rail: centre (cx, cy), radius, from angle a0 to a1 in degrees
 *   gate     a one-way rail: it only stops balls on its `blocks` side that move toward it
 *            (the chute walls are gates: a nudged ball can pass out of the chute, never in;
 *            the orbit gates let a ball up into the Tower's orbit and turn it back into play)
 *   post     a round rubber post (drawn as a tombstone)
 *   bumper   a pop bumper; `look` names its sprite (cauldron, candle, bell)
 *   eye      a standup target: an open eye that closes when hit
 *   sling    a slingshot triangle; the edge from `face[0]` to `face[1]` kicks
 *   flipper  pivot, length, pivot and tip radius, rest and up angles in degrees
 *   plunger  the plunger face across the shooter lane
 *   lane     a rollover lane sensor
 *   kickback a sensor in an outlane that fires the kickback upgrade
 *   dropBank drop targets that fall away when hit from their `face` side
 *   rollover a rollover in a set (`group`); roll over every one in the set for its bonus
 *   kicker   a rubber bumper set into a wall: kicks the ball back off the wall
 *   spinner  a spinning gate across `points`: the ball passes through it and it spins, scoring per spin
 *   saucer   a kickout hole: catches a ball rolling over it, holds it, kicks it along `kick`
 *            (`upOnly`: only catches a ball moving up the table; `lift`: only works while lit)
 * Each zone also lists its enemies (paths the game moves them along).
 */
var TABLES = typeof TABLES !== 'undefined' ? TABLES : {};
TABLES.graveyard =
{
  "name": "GRAVEYARD",
  "size": [540, 960],
  "height": 2880,
  "drainY": 2920,
  "serve": [516.5, 2800],
  "shooterLane": {
    "x0": 500,
    "x1": 534,
    "waitAbove": 2400
  },
  "zoneHysteresis": 30,
  "common": [
    {"type": "sling", "id": "leftSling", "r": 5, "points": [[92, 590], [92, 690], [138, 716]], "face": [0, 2]},
    {"type": "sling", "id": "rightSling", "r": 5, "points": [[418, 590], [418, 690], [372, 716]], "face": [0, 2]},
    {"type": "flipper", "id": "flipL", "side": "L", "px": 162, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 30, "up": -22},
    {"type": "flipper", "id": "flipR", "side": "R", "px": 348, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 150, "up": 202}
  ],
  "zones": [
    {
      "id": "crypt",
      "name": "THE CRYPT",
      "y0": 1920,
      "goal": "KNOCK DOWN ALL 5 ZOMBIES FOR THE JACKPOT",
      "parts": [
        {"type": "wall", "id": "laneLOuter", "r": 3, "points": [[10.0, -10.0], [10.0, 60.1], [10.5, 93.6], [11.9, 125.1], [14.4, 154.5], [17.8, 181.8], [22.2, 207.1], [27.7, 230.4], [34.3, 251.8], [42.2, 271.2], [51.3, 288.7], [61.0, 303.0]]},
        {"type": "wall", "id": "laneLInner", "r": 3, "points": [[56.0, -10.0], [56.0, 59.9], [63.7, 92.0], [67.8, 121.5], [70.1, 148.7], [73.2, 173.5], [77.1, 195.9], [81.8, 215.8], [87.1, 233.1], [93.1, 247.8], [99.4, 260.0], [107.3, 271.4]]},
        {"type": "flipper", "id": "flipML", "side": "L", "px": 66, "py": 311, "len": 70, "r0": 11, "r1": 6, "rest": 30, "up": -22},
        {"type": "wall", "id": "leftWall", "r": 3, "points": [[58.0, 322.0], [50.0, 341.7], [42.0, 360.9], [34.0, 379.5], [26.0, 397.6], [18.0, 415.1], [10.0, 432.0], [10, 700], [11.4, 717.8], [15.8, 733.0], [23.0, 745.4], [33.0, 755.0], [46.0, 762.0], [69.9, 774.1], [88.9, 787.9], [102.9, 803.5], [111.9, 820.9], [116.0, 840.0], [116, 1010]]},
        {"type": "wall", "id": "laneRUpper", "r": 3, "points": [[248.6, 443.2], [253.1, 416.8], [262.7, 389.7], [275.9, 366.0], [291.3, 345.4], [307.7, 327.2], [324.6, 310.6], [341.2, 294.6], [357.3, 278.5], [372.7, 261.8], [389.4, 245.4], [407.5, 227.6], [425.0, 205.9], [439.6, 178.5], [448.7, 144.9], [454.1, 105.6], [456.0, 59.6], [456.0, -10.0]]},
        {"type": "wall", "id": "laneRLower", "r": 3, "points": [[375.4, 513.8], [353.4, 487.8], [337.4, 469.8], [331.4, 456.8], [334.5, 437.5], [339.2, 424.3], [346.3, 411.8], [355.9, 399.0], [368.3, 385.4], [383.2, 370.8], [400.0, 354.6], [418.2, 336.5], [436.8, 315.7], [452.9, 290.2], [465.4, 260.2], [475.0, 227.2], [483.4, 191.7], [492.0, 153.0], [497.9, 109.3]]},
        {"type": "spinner", "id": "spinLane", "points": [[445, 178], [486, 178]]},
        {"type": "saucer", "id": "boneCannon", "x": 478, "y": 125.0, "r": 16, "hold": 0.6, "kick": [0, -1], "kickSpeed": 1800, "upOnly": true, "cannon": true},
        {"type": "kicker", "id": "kickUL", "x": 87.6, "y": 214.2, "r": 10},
        {"type": "kicker", "id": "kickUR", "x": 385.2, "y": 241.1, "r": 10},
        {"type": "kicker", "id": "kickMR", "x": 372.6, "y": 389.6, "r": 10},
        {"type": "kicker", "id": "kickLL", "x": 39.5, "y": 381.9, "r": 10},
        {"type": "bumper", "id": "cauldronL", "look": "cauldron", "x": 185, "y": 215, "r": 28},
        {"type": "bumper", "id": "cauldronR", "look": "cauldron", "x": 295, "y": 190, "r": 28},
        {"type": "bumper", "id": "cauldronB", "look": "cauldron", "x": 245, "y": 295, "r": 28},
        {"type": "bumper", "id": "cauldronS1", "look": "cauldron", "x": 135, "y": 150, "r": 22},
        {"type": "bumper", "id": "cauldronS2", "look": "cauldron", "x": 118, "y": 475, "r": 22},
        {"type": "saucer", "id": "cryptHole", "x": 235, "y": 400, "r": 15, "hold": 1.2, "kick": [0.6, 0.8], "kickSpeed": 620},
        {"type": "wall", "id": "laneWall", "r": 2, "points": [[500, 1010], [500, -10]]},
        {"type": "wall", "id": "laneOuter", "r": 3, "points": [[534, 1010], [534, -10]]},
        {"type": "wall", "id": "chuteR", "r": 3, "points": [[500, 700], [498.6, 717.8], [494.2, 733.0], [487.0, 745.4], [477.0, 755.0], [464.0, 762.0], [440.1, 774.1], [421.1, 787.9], [407.1, 803.5], [398.1, 820.9], [394.0, 840.0], [394, 1010]]},
        {"type": "plunger", "id": "plunger", "x0": 502, "x1": 531, "y": 905, "maxPull": 45},
        {"type": "post", "id": "outPostL", "x": 55, "y": 556, "r": 6, "bounce": 0.5, "plain": true},
        {"type": "post", "id": "outPostR", "x": 455, "y": 556, "r": 6, "bounce": 0.5, "plain": true},
        {"type": "gate", "id": "saveL1", "r": 4, "points": [[55, 562], [55, 680]], "blocks": [1, 0]},
        {"type": "wall", "id": "saveL2", "r": 4, "points": [[55, 680], [55, 698], [55.9, 705.4], [58.5, 711.8], [62.9, 716.9], [69, 721], [152, 768]]},
        {"type": "gate", "id": "saveR1", "r": 4, "points": [[455, 562], [455, 680]], "blocks": [-1, 0]},
        {"type": "wall", "id": "saveR2", "r": 4, "points": [[455, 680], [455, 698], [454.1, 705.4], [451.5, 711.8], [447.1, 716.9], [441, 721], [358, 768]]},
        {"type": "dropBank", "id": "zombies", "r": 4, "face": [-1, 0], "targets": [[[488, 330], [488, 354]], [[488, 362], [488, 386]], [[488, 394], [488, 418]], [[488, 426], [488, 450]], [[488, 458], [488, 482]]]},
        {"type": "rollover", "id": "graveG", "group": "grave", "x": 150, "y": 80, "r": 15, "label": "G"},
        {"type": "rollover", "id": "graveR", "group": "grave", "x": 200, "y": 66, "r": 15, "label": "R"},
        {"type": "rollover", "id": "graveA", "group": "grave", "x": 255, "y": 60, "r": 15, "label": "A"},
        {"type": "rollover", "id": "graveV", "group": "grave", "x": 310, "y": 66, "r": 15, "label": "V"},
        {"type": "rollover", "id": "graveE", "group": "grave", "x": 360, "y": 80, "r": 15, "label": "E"},
        {"type": "kickback", "id": "kickback", "x": 32, "y": 690, "r": 14}
      ],
      "enemies": [
        {"kind": "zombie", "id": "ghoul1", "y": 470, "x0": 150, "x1": 360, "speed": 38, "phase": 0},
        {"kind": "zombie", "id": "ghoul2", "y": 525, "x0": 170, "x1": 340, "speed": 30, "phase": 0.6},
        {"kind": "bat", "id": "bat1", "cx": 255, "cy": 250, "ax": 120, "ay": 30, "speed": 0.9, "phase": 0},
        {"kind": "bat", "id": "bat2", "cx": 290, "cy": 455, "ax": 120, "ay": 45, "speed": 0.7, "phase": 2}
      ]
    },
    {
      "id": "chapel",
      "name": "THE CHAPEL",
      "y0": 960,
      "goal": "CLOSE ALL 3 EYES TO LIGHT THE BELL ROPE",
      "parts": [
        {"type": "wall", "id": "laneLInner", "r": 3, "points": [[132.0, 92.0], [113.3, 105.8], [97.1, 123.0], [83.5, 143.8], [72.5, 168.0], [64.0, 195.8], [58.1, 227.0], [54.8, 261.8], [54.0, 300.0], [56, 372]]},
        {"type": "gate", "id": "laneLGate", "r": 3, "points": [[10, 392], [72, 446]], "blocks": [0.657, -0.754]},
        {"type": "spinner", "id": "spinLaneL", "points": [[13, 200], [59, 200]]},
        {"type": "wall", "id": "laneRInner", "r": 3, "points": [[446.0, 360.0], [446.7, 380.1], [446.0, 400.4], [444.1, 420.9], [440.9, 441.6], [436.3, 462.5], [430.4, 483.6], [423.3, 504.8], [414.8, 526.3], [405.0, 548.0], [418, 588]]},
        {"type": "gate", "id": "laneRGate", "r": 3, "points": [[455, 560], [497, 466]], "blocks": [-0.913, -0.408]},
        {"type": "flipper", "id": "flipUR", "side": "R", "px": 334, "py": 168, "len": 56, "r0": 11, "r1": 6, "rest": 150, "up": 202},
        {"type": "wall", "id": "flipURCap", "r": 3, "points": [[364, 134], [337, 155]]},
        {"type": "kicker", "id": "kickML", "x": 64.1, "y": 227.8, "r": 10},
        {"type": "kicker", "id": "kickRU", "x": 440.1, "y": 400.0, "r": 10},
        {"type": "kicker", "id": "kickRL", "x": 430.5, "y": 461.0, "r": 10},
        {"type": "wall", "id": "leftWall", "r": 3, "points": [[10, -10], [10, 970]]},
        {"type": "wall", "id": "leftGuide", "r": 4, "points": [[55, 560], [55, 680], [56.5, 697.3], [61.1, 712.4], [68.8, 725.5], [79.4, 736.4], [93.2, 745.3], [110.0, 752.0], [152, 768]]},
        {"type": "wall", "id": "rightGuide", "r": 4, "points": [[455, 560], [455, 680], [453.5, 697.3], [448.9, 712.4], [441.2, 725.5], [430.6, 736.4], [416.8, 745.3], [400.0, 752.0], [358, 768]]},
        {"type": "wall", "id": "rightWall", "r": 3, "points": [[500, -10], [500.0, 30.0], [490.3, 36.3], [481.3, 44.6], [473.0, 54.8], [465.3, 66.9], [458.3, 81.0], [452.0, 97.0]]},
        {"type": "wall", "id": "laneWall", "r": 2, "points": [[500, 970], [500, 190]]},
        {"type": "wall", "id": "laneOuter", "r": 3, "points": [[534, 970], [534, 190]]},
        {"type": "arc", "id": "railOuter", "r": 3, "cx": 440, "cy": 190, "radius": 94, "a0": 180, "a1": 360, "segments": 22},
        {"type": "arc", "id": "railInner", "r": 2, "cx": 440, "cy": 190, "radius": 60, "a0": 180, "a1": 360, "segments": 16},
        {"type": "wall", "id": "railBack", "r": 3, "points": [[380.0, 190.0], [387.1, 208.2], [396.5, 226.7], [408.1, 245.5], [422.0, 264.8], [438.1, 284.3], [456.5, 304.2], [477.1, 324.4], [500.0, 345.0]]},
        {"type": "gate", "id": "railGate", "r": 2, "points": [[346, 190], [380, 190]], "blocks": [0, 1]},
        {"type": "bumper", "id": "candleT", "look": "candle", "x": 125, "y": 250, "r": 24},
        {"type": "post", "id": "tombR", "x": 300, "y": 120, "r": 12},
        {"type": "eye", "id": "eye1", "x": 130, "y": 330, "r": 18},
        {"type": "eye", "id": "eye2", "x": 225, "y": 300, "r": 18},
        {"type": "eye", "id": "eye3", "x": 320, "y": 330, "r": 18},
        {"type": "bumper", "id": "candleL", "look": "candle", "x": 150, "y": 455, "r": 26},
        {"type": "bumper", "id": "candleR", "look": "candle", "x": 375, "y": 470, "r": 26},
        {"type": "bumper", "id": "candleB", "look": "candle", "x": 255, "y": 525, "r": 26},
        {"type": "bumper", "id": "candleC", "look": "candle", "x": 300, "y": 420, "r": 22},
        {"type": "saucer", "id": "bellRope", "x": 255, "y": 165, "r": 15, "hold": 0.8, "kick": [0, -1], "kickSpeed": 1500, "lift": true}
      ],
      "enemies": [
        {"kind": "witch", "id": "witch", "cx": 215, "cy": 228, "ax": 135, "ay": 24, "speed": 0.55, "phase": 0},
        {"kind": "bat", "id": "bat1", "cx": 255, "cy": 395, "ax": 165, "ay": 45, "speed": 0.8, "phase": 1},
        {"kind": "bat", "id": "bat2", "cx": 255, "cy": 585, "ax": 90, "ay": 22, "speed": 1.0, "phase": 3}
      ]
    },
    {
      "id": "tower",
      "name": "THE BELL TOWER",
      "y0": 0,
      "goal": "SLAY THE BELL LICH",
      "parts": [
        {"type": "arc", "id": "topArc", "r": 3, "cx": 255, "cy": 270, "radius": 245, "a0": 180, "a1": 360, "segments": 28},
        {"type": "wall", "id": "leftWall", "r": 3, "points": [[10, 270], [10, 970]]},
        {"type": "wall", "id": "rightWall", "r": 3, "points": [[500, 270], [500, 970]]},
        {"type": "wall", "id": "leftGuide", "r": 4, "points": [[55, 560], [55, 680], [56.5, 697.3], [61.1, 712.4], [68.8, 725.5], [79.4, 736.4], [93.2, 745.3], [110.0, 752.0], [152, 768]]},
        {"type": "wall", "id": "rightGuide", "r": 4, "points": [[455, 560], [455, 680], [453.5, 697.3], [448.9, 712.4], [441.2, 725.5], [430.6, 736.4], [416.8, 745.3], [400.0, 752.0], [358, 768]]},
        {"type": "arc", "id": "orbitArc", "r": 3, "cx": 255, "cy": 270, "radius": 205, "a0": 196, "a1": 344, "segments": 24},
        {"type": "wall", "id": "orbitL", "r": 3, "points": [[58, 213], [58, 262]]},
        {"type": "wall", "id": "orbitR", "r": 3, "points": [[452, 213], [452, 262]]},
        {"type": "gate", "id": "orbitGateL", "r": 3, "points": [[10, 296], [74, 352]], "blocks": [0.658, -0.753]},
        {"type": "gate", "id": "orbitGateR", "r": 3, "points": [[500, 296], [436, 352]], "blocks": [-0.658, -0.753]},
        {"type": "lane", "id": "laneR", "x": 112, "y": 92, "r": 16, "label": "R"},
        {"type": "lane", "id": "laneI", "x": 255, "y": 45, "r": 16, "label": "I"},
        {"type": "lane", "id": "laneP", "x": 398, "y": 92, "r": 16, "label": "P"},
        {"type": "bumper", "id": "bellT", "look": "bell", "x": 255, "y": 335, "r": 22},
        {"type": "kicker", "id": "wallKickL", "x": 60, "y": 262, "r": 10},
        {"type": "kicker", "id": "wallKickR", "x": 450, "y": 262, "r": 10},
        {"type": "spinner", "id": "spinOrbit", "points": [[455, 240], [497, 240]]},
        {"type": "post", "id": "tombL", "x": 112, "y": 292, "r": 12},
        {"type": "post", "id": "tombR", "x": 398, "y": 292, "r": 12},
        {"type": "bumper", "id": "bellL", "look": "bell", "x": 160, "y": 400, "r": 26},
        {"type": "bumper", "id": "bellR", "look": "bell", "x": 350, "y": 400, "r": 26},
        {"type": "bumper", "id": "bellB", "look": "bell", "x": 255, "y": 475, "r": 26}
      ],
      "enemies": [
        {"kind": "boss", "id": "lich", "cx": 255, "cy": 205, "ax": 110, "ay": 12, "speed": 0.55, "phase": 0},
        {"kind": "bat", "id": "bat1", "cx": 255, "cy": 395, "ax": 160, "ay": 30, "speed": 1.0, "phase": 0},
        {"kind": "bat", "id": "bat2", "cx": 255, "cy": 570, "ax": 150, "ay": 30, "speed": 0.8, "phase": 2.5}
      ]
    }
  ]
}
;
if (typeof module !== 'undefined' && module.exports) module.exports = TABLES;
