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
    {"type": "flipper", "id": "flipL", "side": "L", "px": 162, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 30, "up": -38},
    {"type": "flipper", "id": "flipR", "side": "R", "px": 348, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 150, "up": 218}
  ],
  "zones": [
    {
      "id": "crypt",
      "name": "THE CRYPT",
      "y0": 1920,
      "goal": "RAMPS, LANES AND AN ORBIT: THE MIDDLE STAIRS CLIMB TO THE CHAPEL",
      "parts": [
        {"type": "wall", "id": "leftWall", "r": 3, "points": [[10, 190], [10, 700], [11.4, 717.8], [15.8, 733.0], [23.0, 745.4], [33.0, 755.0], [46.0, 762.0], [69.9, 774.1], [88.9, 787.9], [102.9, 803.5], [111.9, 820.9], [116.0, 840.0], [116, 1010]]},
        {"type": "wall", "id": "orbitLIn", "r": 3, "points": [[52.0, 190.0], [52.0, 329.9], [52.8, 347.7], [55.1, 364.4], [58.9, 380.1], [64.1, 394.9], [70.9, 408.9], [79.1, 422.2], [89.0, 434.8], [101.2, 447.5]]},
        {"type": "wall", "id": "orbitLOut", "r": 3, "points": [[10.0, 330.1], [10.9, 351.4], [13.8, 372.1], [18.6, 392.0], [25.4, 411.1], [34.1, 429.2], [44.7, 446.3], [57.2, 462.3], [70.8, 476.5]]},
        {"type": "wall", "id": "orbitRIn", "r": 3, "points": [[458, 190], [458, 300]]},
        {"type": "wall", "id": "orbitRDef", "r": 3, "points": [[500.0, 345.0], [496.1, 363.0], [491.1, 380.2], [485.0, 396.8], [477.8, 412.6], [469.4, 427.6], [460.0, 442.0]]},
        {"type": "wall", "id": "archL", "r": 3, "points": [[10.0, 190.0], [10.6, 178.4], [12.3, 166.9], [15.1, 155.5], [19.0, 144.3], [24.1, 133.3], [30.1, 122.5], [37.3, 112.0], [45.4, 101.9], [54.6, 92.3], [64.6, 83.0], [75.5, 74.3], [87.3, 66.1], [99.8, 58.5], [113.1, 51.4], [127.0, 45.1], [141.5, 39.3], [156.5, 34.3], [172.0, 30.1]]},
        {"type": "wall", "id": "archR", "r": 3, "points": [[338.0, 30.1], [353.5, 34.3], [368.5, 39.3], [383.0, 45.1], [396.9, 51.4], [410.2, 58.5], [422.7, 66.1], [434.5, 74.3], [445.4, 83.0], [455.4, 92.3], [464.6, 101.9], [472.7, 112.0], [479.9, 122.5], [485.9, 133.3], [491.0, 144.3], [494.9, 155.5], [497.7, 166.9], [499.4, 178.4], [500.0, 190.0]]},
        {"type": "gate", "id": "archGate0", "r": 3, "points": [[172.0, 30.1], [192.2, 25.7]], "blocks": [0.212, 0.977]},
        {"type": "gate", "id": "archGate1", "r": 3, "points": [[192.2, 25.7], [212.9, 22.5]], "blocks": [0.151, 0.989]},
        {"type": "gate", "id": "archGate2", "r": 3, "points": [[212.9, 22.5], [233.9, 20.6]], "blocks": [0.09, 0.996]},
        {"type": "gate", "id": "archGate3", "r": 3, "points": [[233.9, 20.6], [255.0, 20.0]], "blocks": [0.03, 1.0]},
        {"type": "gate", "id": "archGate4", "r": 3, "points": [[255.0, 20.0], [276.1, 20.6]], "blocks": [-0.03, 1.0]},
        {"type": "gate", "id": "archGate5", "r": 3, "points": [[276.1, 20.6], [297.1, 22.5]], "blocks": [-0.09, 0.996]},
        {"type": "gate", "id": "archGate6", "r": 3, "points": [[297.1, 22.5], [317.8, 25.7]], "blocks": [-0.151, 0.989]},
        {"type": "gate", "id": "archGate7", "r": 3, "points": [[317.8, 25.7], [338.0, 30.1]], "blocks": [-0.212, 0.977]},
        {"type": "rollover", "id": "graveG", "group": "grave", "x": 165, "y": 92, "r": 15, "label": "G"},
        {"type": "rollover", "id": "graveR", "group": "grave", "x": 210, "y": 86, "r": 15, "label": "R"},
        {"type": "rollover", "id": "graveA", "group": "grave", "x": 255, "y": 84, "r": 15, "label": "A"},
        {"type": "rollover", "id": "graveV", "group": "grave", "x": 300, "y": 86, "r": 15, "label": "V"},
        {"type": "rollover", "id": "graveE", "group": "grave", "x": 345, "y": 92, "r": 15, "label": "E"},
        {"type": "bumper", "id": "cauldronL", "look": "cauldron", "x": 172, "y": 178, "r": 25},
        {"type": "bumper", "id": "cauldronR", "look": "cauldron", "x": 338, "y": 178, "r": 25},
        {"type": "bumper", "id": "cauldronB", "look": "cauldron", "x": 255, "y": 222, "r": 25},
        {"type": "saucer", "id": "cryptHole", "x": 447, "y": 503, "r": 15, "hold": 1.2, "kick": [-0.55, 0.84], "kickSpeed": 560},
        {"type": "kicker", "id": "kickOL", "x": 58.0, "y": 252.0, "r": 10},
        {"type": "kicker", "id": "kickOR", "x": 452.0, "y": 252.0, "r": 10},
        {"type": "wall", "id": "rampLMouthA", "r": 3, "points": [[129.2, 451.1], [136.2, 421.1], [129.1, 367.0]]},
        {"type": "wall", "id": "rampLWallA", "r": 3, "points": [[129.1, 367.0], [129.1, 332.1], [136.1, 298.6], [149.0, 267.6], [166.8, 239.5], [188.3, 214.2], [212.7, 192.0], [239.3, 172.8], [267.3, 156.6], [296.0, 143.7], [324.7, 134.1], [352.9, 128.1], [379.6, 126.0], [396.0, 128.1], [411.0, 134.3], [423.8, 144.2], [433.7, 157.0], [439.9, 172.0], [442.0, 186.7], [443.9, 238.2], [451.9, 318.1], [458.0, 419.3], [459.0, 544.8], [459.0, 556.0]], "layer": 1},
        {"type": "wall", "id": "rampLMouthB", "r": 3, "points": [[190.8, 444.9], [183.8, 414.9], [176.9, 363.0]]},
        {"type": "wall", "id": "rampLWallB", "r": 3, "points": [[176.9, 363.0], [176.9, 336.9], [182.0, 312.8], [191.6, 289.7], [205.4, 267.9], [222.7, 247.7], [243.0, 229.3], [265.4, 213.0], [289.2, 199.3], [313.5, 188.4], [337.4, 180.4], [359.9, 175.6], [380.4, 174.0], [383.6, 174.5], [387.0, 175.9], [389.9, 178.1], [392.1, 181.0], [393.5, 184.4], [394.0, 189.3], [396.1, 241.8], [404.1, 321.9], [410.0, 420.7], [411.0, 545.2], [411.0, 556.0]], "layer": 1},
        {"type": "rampGate", "id": "rampLIn", "points": [[129.1, 367.0], [176.9, 363.0]], "dir": [0.017, -30.489], "from": 0, "to": 1, "name": "BONE RAMP"},
        {"type": "rampGate", "id": "rampLOut", "points": [[410, 540], [460, 540]], "dir": [0, 1], "from": 1, "to": 0, "made": true, "name": "BONE RAMP"},
        {"type": "wall", "id": "rampRMouthA", "r": 3, "points": [[319.2, 444.9], [326.2, 414.9], [333.1, 363.0]]},
        {"type": "wall", "id": "rampRWallA", "r": 3, "points": [[333.1, 363.0], [333.1, 336.9], [328.0, 312.8], [318.4, 289.7], [304.6, 267.9], [287.3, 247.7], [267.0, 229.3], [244.6, 213.0], [220.8, 199.3], [196.5, 188.4], [172.6, 180.4], [150.1, 175.6], [129.6, 174.0], [126.4, 174.5], [123.0, 175.9], [120.1, 178.1], [117.9, 181.0], [116.5, 184.4], [116.0, 189.3], [113.9, 241.8], [105.9, 321.9], [100.0, 420.7], [99.0, 545.2], [99.0, 556.0]], "layer": 2},
        {"type": "wall", "id": "rampRMouthB", "r": 3, "points": [[380.8, 451.1], [373.8, 421.1], [380.9, 367.0]]},
        {"type": "wall", "id": "rampRWallB", "r": 3, "points": [[380.9, 367.0], [380.9, 332.1], [373.9, 298.6], [361.0, 267.6], [343.2, 239.5], [321.7, 214.2], [297.3, 192.0], [270.7, 172.8], [242.7, 156.6], [214.0, 143.7], [185.3, 134.1], [157.1, 128.1], [130.4, 126.0], [114.0, 128.1], [99.0, 134.3], [86.2, 144.2], [76.3, 157.0], [70.1, 172.0], [68.0, 186.7], [66.1, 238.2], [58.1, 318.1], [52.0, 419.3], [51.0, 544.8], [51.0, 556.0]], "layer": 2},
        {"type": "rampGate", "id": "rampRIn", "points": [[333.1, 363.0], [380.9, 367.0]], "dir": [-0.017, -30.489], "from": 0, "to": 2, "name": "COFFIN RAMP"},
        {"type": "rampGate", "id": "rampROut", "points": [[50, 540], [100, 540]], "dir": [0, 1], "from": 2, "to": 0, "made": true, "name": "COFFIN RAMP"},
        {"type": "wall", "id": "laneAL", "r": 3, "points": [[199, 452], [205, 438], [205, 300]]},
        {"type": "wall", "id": "laneDiv", "r": 3, "points": [[255, 288], [249, 300], [249, 430], [255, 442], [261, 430], [261, 300], [255, 288]]},
        {"type": "wall", "id": "laneBR", "r": 3, "points": [[311, 452], [305, 438], [305, 300]]},
        {"type": "spinner", "id": "spinGhoul", "points": [[208, 372], [246, 372]]},
        {"type": "dropBank", "id": "zombies", "r": 4, "face": [0, 1], "targets": [[[264, 412], [302, 412]], [[264, 372], [302, 372]], [[264, 332], [302, 332]]]},
        {"type": "wall", "id": "divLTop", "r": 3, "points": [[176.9, 363.0], [205, 300]]},
        {"type": "wall", "id": "divLFoot", "r": 3, "points": [[190.8, 444.9], [199, 452]]},
        {"type": "wall", "id": "divOTop", "r": 3, "points": [[52, 292], [129.1, 367.0]]},
        {"type": "wall", "id": "divOFoot", "r": 3, "points": [[101.2, 447.5], [129.2, 451.1]]},
        {"type": "wall", "id": "divRTop", "r": 3, "points": [[333.1, 363.0], [305, 300]]},
        {"type": "wall", "id": "divRFoot", "r": 3, "points": [[319.2, 444.9], [311, 452]]},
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
        {"type": "kickback", "id": "kickback", "x": 32, "y": 690, "r": 14},
        {"type": "gate", "id": "orbitLGate", "r": 3, "points": [[10, 300], [52, 300]], "blocks": [0, 1]},
        {"type": "wall", "id": "stairsWallA", "r": 3, "points": [[206, 300], [234, 0], [234, -500]], "layer": 3},
        {"type": "wall", "id": "stairsWallB", "r": 3, "points": [[248, 300], [276, 0], [276, -500]], "layer": 3},
        {"type": "rampGate", "id": "rampCIn", "points": [[208, 300], [246, 300]], "dir": [0, -1], "from": 0, "to": 3, "name": "CHAPEL STAIRS"},
        {"type": "rampGate", "id": "rampCOut", "points": [[234, -480], [276, -480]], "dir": [0, -1], "from": 3, "to": 0, "made": true, "name": "CHAPEL STAIRS"},
        {"type": "wall", "id": "stairsCap", "r": 3, "points": [[234, -500], [276, -500]], "layer": 3},
        {"type": "saucer", "id": "boneCannon", "x": 230, "y": 268, "r": 16, "hold": 0.5, "kick": [0.093, -0.996], "kickSpeed": 1600, "upOnly": true, "cannon": true, "layer": 3}
      ],
      "enemies": [
        {"kind": "zombie", "id": "ghoul1", "y": 500, "x0": 175, "x1": 335, "speed": 34, "phase": 0},
        {"kind": "zombie", "id": "ghoul2", "y": 548, "x0": 190, "x1": 320, "speed": 26, "phase": 0.6},
        {"kind": "bat", "id": "bat1", "cx": 255, "cy": 160, "ax": 110, "ay": 25, "speed": 0.8, "phase": 0},
        {"kind": "bat", "id": "bat2", "cx": 255, "cy": 470, "ax": 120, "ay": 15, "speed": 0.5, "phase": 2}
      ]
    },
    {
      "id": "chapel",
      "name": "THE CHAPEL",
      "y0": 960,
      "goal": "CLOSE ALL 3 EYES TO LIGHT THE BELL ROPE",
      "parts": [
        {"type": "gate", "id": "laneLRoof14", "r": 3, "points": [[216.0, 52.0], [230, 84]], "blocks": [-0.916, 0.401]},
        {"type": "gate", "id": "laneLRoof13", "r": 3, "points": [[207.0, 42.3], [216.0, 52.0]], "blocks": [-0.735, 0.678]},
        {"type": "gate", "id": "laneLRoof12", "r": 3, "points": [[197.0, 34.7], [207.0, 42.3]], "blocks": [-0.6, 0.8]},
        {"type": "gate", "id": "laneLRoof11", "r": 3, "points": [[185.8, 29.3], [197.0, 34.7]], "blocks": [-0.434, 0.901]},
        {"type": "gate", "id": "laneLRoof10", "r": 3, "points": [[173.4, 26.1], [185.8, 29.3]], "blocks": [-0.254, 0.967]},
        {"type": "gate", "id": "laneLRoof9", "r": 3, "points": [[160.0, 25.0], [173.4, 26.1]], "blocks": [-0.08, 0.997]},
        {"type": "gate", "id": "laneLRoof8", "r": 3, "points": [[134.0, 27.7], [160.0, 25.0]], "blocks": [0.102, 0.995]},
        {"type": "gate", "id": "laneLRoof7", "r": 3, "points": [[108.7, 35.6], [134.0, 27.7]], "blocks": [0.298, 0.954]},
        {"type": "gate", "id": "laneLRoof6", "r": 3, "points": [[85.0, 48.4], [108.7, 35.6]], "blocks": [0.478, 0.878]},
        {"type": "gate", "id": "laneLRoof5", "r": 3, "points": [[63.6, 65.9], [85.0, 48.4]], "blocks": [0.633, 0.774]},
        {"type": "gate", "id": "laneLRoof4", "r": 3, "points": [[45.1, 87.5], [63.6, 65.9]], "blocks": [0.759, 0.651]},
        {"type": "gate", "id": "laneLRoof3", "r": 3, "points": [[30.1, 112.5], [45.1, 87.5]], "blocks": [0.857, 0.515]},
        {"type": "gate", "id": "laneLRoof2", "r": 3, "points": [[19.0, 140.1], [30.1, 112.5]], "blocks": [0.929, 0.371]},
        {"type": "gate", "id": "laneLRoof1", "r": 3, "points": [[12.3, 169.6], [19.0, 140.1]], "blocks": [0.975, 0.224]},
        {"type": "gate", "id": "laneLRoof0", "r": 3, "points": [[10.0, 200.0], [12.3, 169.6]], "blocks": [0.997, 0.075]},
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
        {"type": "wall", "id": "outSealL", "r": 4, "points": [[72, 446], [55, 470], [55, 560]]},
        {"type": "wall", "id": "leftGuide", "r": 4, "points": [[55, 560], [55, 660], [57, 676], [62, 690], [70, 702], [84, 713], [100, 721], [140, 741]]},
        {"type": "wall", "id": "rightGuide", "r": 4, "points": [[455, 560], [455, 660], [453, 676], [448, 690], [440, 702], [426, 713], [410, 721], [370, 741]]},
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
        {"type": "saucer", "id": "bellRope", "x": 255, "y": 165, "r": 15, "hold": 0.8, "kick": [0, -1], "kickSpeed": 1500, "lift": true},
        {"type": "wall", "id": "drainFunnelL", "r": 3, "points": [[149, 769], [186, 958]]},
        {"type": "wall", "id": "drainFunnelR", "r": 3, "points": [[361, 769], [324, 958]]},
        {"type": "flipper", "id": "flipL", "side": "L", "px": 150, "py": 758, "len": 90, "r0": 12.5, "r1": 6.5, "rest": 30, "up": -38},
        {"type": "flipper", "id": "flipR", "side": "R", "px": 360, "py": 758, "len": 90, "r0": 12.5, "r1": 6.5, "rest": 150, "up": 218},
        {"type": "sling", "id": "leftSling", "r": 5, "points": [[92, 562], [92, 662], [138, 688]], "face": [0, 2]},
        {"type": "sling", "id": "rightSling", "r": 5, "points": [[418, 562], [418, 662], [372, 688]], "face": [0, 2]}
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
