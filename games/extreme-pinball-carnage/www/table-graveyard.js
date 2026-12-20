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
  "shooterLane": { "x0": 500, "x1": 534, "waitAbove": 2400 },
  "zoneHysteresis": 30,
  "common": [
    { "type": "sling", "id": "leftSling",  "r": 5, "points": [[92, 590], [92, 690], [138, 716]], "face": [0, 2] },
    { "type": "sling", "id": "rightSling", "r": 5, "points": [[418, 590], [418, 690], [372, 716]], "face": [0, 2] },
    { "type": "flipper", "id": "flipL", "side": "L", "px": 162, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 30,  "up": -22 },
    { "type": "flipper", "id": "flipR", "side": "R", "px": 348, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 150, "up": 202 }
  ],
  "zones": [
    {
      "id": "crypt", "name": "THE CRYPT", "y0": 1920,
      "goal": "KNOCK DOWN ALL 5 ZOMBIES FOR THE JACKPOT",
      "parts": [
        { "type": "wall", "id": "leftWall", "r": 3, "points": [[10, -10], [10, 705], [13, 722], [22, 736], [32, 748], [100, 788], [112, 806], [114, 1010]] },
        { "type": "wall", "id": "laneWall", "r": 2, "points": [[500, 1010], [500, -10]] },
        { "type": "wall", "id": "laneOuter", "r": 3, "points": [[534, 1010], [534, -10]] },
        { "type": "wall", "id": "chuteR", "r": 3, "points": [[500, 705], [497, 722], [488, 736], [478, 748], [410, 788], [398, 806], [396, 1010]] },
        { "type": "plunger", "id": "plunger", "x0": 502, "x1": 531, "y": 905, "maxPull": 45 },

        { "type": "post", "id": "outPostL", "x": 55, "y": 556, "r": 6, "bounce": 0.5, "plain": true },
        { "type": "post", "id": "outPostR", "x": 455, "y": 556, "r": 6, "bounce": 0.5, "plain": true },
        { "type": "gate", "id": "saveL1", "r": 4, "points": [[55, 562], [55, 710]], "blocks": [1, 0] },
        { "type": "wall", "id": "saveL2", "r": 4, "points": [[55, 710], [152, 768]] },
        { "type": "gate", "id": "saveR1", "r": 4, "points": [[455, 562], [455, 710]], "blocks": [-1, 0] },
        { "type": "wall", "id": "saveR2", "r": 4, "points": [[455, 710], [358, 768]] },

        { "type": "post", "id": "tombL", "x": 108, "y": 222, "r": 12 },
        { "type": "bumper", "id": "cauldronS1", "look": "cauldron", "x": 400, "y": 215, "r": 22 },
        { "type": "bumper", "id": "cauldronS2", "look": "cauldron", "x": 128, "y": 445, "r": 22 },

        { "type": "bumper", "id": "cauldronL", "look": "cauldron", "x": 190, "y": 300, "r": 28 },
        { "type": "bumper", "id": "cauldronR", "look": "cauldron", "x": 320, "y": 300, "r": 28 },
        { "type": "bumper", "id": "cauldronB", "look": "cauldron", "x": 255, "y": 388, "r": 28 },

        { "type": "dropBank", "id": "zombies", "r": 4, "face": [-1, 0], "targets": [
          [[488, 330], [488, 354]], [[488, 362], [488, 386]], [[488, 394], [488, 418]], [[488, 426], [488, 450]], [[488, 458], [488, 482]] ] },

        { "type": "saucer", "id": "boneCannon", "x": 33, "y": 370, "r": 16, "hold": 0.7, "kick": [0, -1], "kickSpeed": 1950, "upOnly": true, "cannon": true },
        { "type": "saucer", "id": "cryptHole", "x": 120, "y": 330, "r": 15, "hold": 1.2, "kick": [0.6, 0.8], "kickSpeed": 620 },
        { "type": "kickback", "id": "kickback", "x": 32, "y": 690, "r": 14 },

        { "type": "flipper", "id": "flipUL", "side": "L", "px": 22, "py": 472, "len": 62, "r0": 10, "r1": 6, "rest": 30, "up": -22 }
      ],
      "enemies": [
        { "kind": "zombie", "id": "ghoul1", "y": 470, "x0": 150, "x1": 360, "speed": 38, "phase": 0 },
        { "kind": "zombie", "id": "ghoul2", "y": 525, "x0": 170, "x1": 340, "speed": 30, "phase": 0.6 },
        { "kind": "bat", "id": "bat1", "cx": 255, "cy": 210, "ax": 150, "ay": 35, "speed": 0.9, "phase": 0 },
        { "kind": "bat", "id": "bat2", "cx": 290, "cy": 455, "ax": 120, "ay": 45, "speed": 0.7, "phase": 2 }
      ]
    },
    {
      "id": "chapel", "name": "THE CHAPEL", "y0": 960,
      "goal": "CLOSE ALL 3 EYES TO LIGHT THE BELL ROPE",
      "parts": [
        { "type": "wall", "id": "leftWall", "r": 3, "points": [[10, -10], [10, 970]] },
        { "type": "wall", "id": "leftGuide",  "r": 4, "points": [[55, 560], [55, 710], [152, 768]] },
        { "type": "wall", "id": "rightGuide", "r": 4, "points": [[455, 560], [455, 710], [358, 768]] },
        { "type": "wall", "id": "rightWall", "r": 3, "points": [[500, -10], [500, 30], [452, 97]] },
        { "type": "wall", "id": "laneWall",  "r": 2, "points": [[500, 970], [500, 190]] },
        { "type": "wall", "id": "laneOuter", "r": 3, "points": [[534, 970], [534, 190]] },
        { "type": "arc",  "id": "railOuter", "r": 3, "cx": 440, "cy": 190, "radius": 94, "a0": 180, "a1": 360, "segments": 22 },
        { "type": "arc",  "id": "railInner", "r": 2, "cx": 440, "cy": 190, "radius": 60, "a0": 180, "a1": 360, "segments": 16 },
        { "type": "wall", "id": "railBack",  "r": 3, "points": [[380, 190], [398, 246], [500, 300]] },
        { "type": "gate", "id": "railGate",  "r": 2, "points": [[346, 190], [380, 190]], "blocks": [0, 1] },

        { "type": "bumper", "id": "candleT", "look": "candle", "x": 100, "y": 240, "r": 24 },
        { "type": "post", "id": "tombR", "x": 300, "y": 120, "r": 12 },

        { "type": "eye", "id": "eye1", "x": 130, "y": 330, "r": 18 },
        { "type": "eye", "id": "eye2", "x": 225, "y": 300, "r": 18 },
        { "type": "eye", "id": "eye3", "x": 320, "y": 330, "r": 18 },

        { "type": "bumper", "id": "candleL", "look": "candle", "x": 150, "y": 455, "r": 26 },
        { "type": "bumper", "id": "candleR", "look": "candle", "x": 375, "y": 470, "r": 26 },
        { "type": "bumper", "id": "candleB", "look": "candle", "x": 255, "y": 525, "r": 26 },
        { "type": "bumper", "id": "candleC", "look": "candle", "x": 412, "y": 380, "r": 22 },

        { "type": "saucer", "id": "bellRope", "x": 255, "y": 165, "r": 15, "hold": 0.8, "kick": [0, -1], "kickSpeed": 1500, "lift": true },

        { "type": "arc",  "id": "cannonCurve", "r": 3, "cx": 95, "cy": 165, "radius": 85, "a0": 180, "a1": 270, "segments": 12 },
        { "type": "wall", "id": "cannonRoof", "r": 3, "points": [[10, 40], [96, 80]] }
      ],
      "enemies": [
        { "kind": "witch", "id": "witch", "cx": 215, "cy": 228, "ax": 135, "ay": 24, "speed": 0.55, "phase": 0 },
        { "kind": "bat", "id": "bat1", "cx": 255, "cy": 395, "ax": 165, "ay": 45, "speed": 0.8, "phase": 1 },
        { "kind": "bat", "id": "bat2", "cx": 255, "cy": 585, "ax": 90, "ay": 22, "speed": 1.0, "phase": 3 }
      ]
    },
    {
      "id": "tower", "name": "THE BELL TOWER", "y0": 0,
      "goal": "SLAY THE BELL LICH",
      "parts": [
        { "type": "arc",  "id": "topArc", "r": 3, "cx": 255, "cy": 270, "radius": 245, "a0": 180, "a1": 360, "segments": 28 },
        { "type": "wall", "id": "leftWall",  "r": 3, "points": [[10, 270], [10, 970]] },
        { "type": "wall", "id": "rightWall", "r": 3, "points": [[500, 270], [500, 970]] },
        { "type": "wall", "id": "leftGuide",  "r": 4, "points": [[55, 560], [55, 710], [152, 768]] },
        { "type": "wall", "id": "rightGuide", "r": 4, "points": [[455, 560], [455, 710], [358, 768]] },

        { "type": "arc",  "id": "orbitArc", "r": 3, "cx": 255, "cy": 270, "radius": 205, "a0": 196, "a1": 344, "segments": 24 },
        { "type": "wall", "id": "orbitL", "r": 3, "points": [[58, 213], [58, 262]] },
        { "type": "wall", "id": "orbitR", "r": 3, "points": [[452, 213], [452, 262]] },
        { "type": "gate", "id": "orbitGateL", "r": 3, "points": [[10, 296], [74, 352]], "blocks": [0.658, -0.753] },
        { "type": "gate", "id": "orbitGateR", "r": 3, "points": [[500, 296], [436, 352]], "blocks": [-0.658, -0.753] },
        { "type": "lane", "id": "laneR", "x": 112, "y": 92, "r": 16, "label": "R" },
        { "type": "lane", "id": "laneI", "x": 255, "y": 45, "r": 16, "label": "I" },
        { "type": "lane", "id": "laneP", "x": 398, "y": 92, "r": 16, "label": "P" },
        { "type": "bumper", "id": "bellT", "look": "bell", "x": 255, "y": 335, "r": 22 },

        { "type": "post", "id": "tombL", "x": 96, "y": 262, "r": 12 },
        { "type": "post", "id": "tombR", "x": 414, "y": 262, "r": 12 },

        { "type": "bumper", "id": "bellL", "look": "bell", "x": 160, "y": 400, "r": 26 },
        { "type": "bumper", "id": "bellR", "look": "bell", "x": 350, "y": 400, "r": 26 },
        { "type": "bumper", "id": "bellB", "look": "bell", "x": 255, "y": 475, "r": 26 }
      ],
      "enemies": [
        { "kind": "boss", "id": "lich", "cx": 255, "cy": 205, "ax": 110, "ay": 12, "speed": 0.55, "phase": 0 },
        { "kind": "bat", "id": "bat1", "cx": 255, "cy": 395, "ax": 160, "ay": 30, "speed": 1.0, "phase": 0 },
        { "kind": "bat", "id": "bat2", "cx": 255, "cy": 570, "ax": 150, "ay": 30, "speed": 0.8, "phase": 2.5 }
      ]
    }
  ]
}
;
if (typeof module !== 'undefined' && module.exports) module.exports = TABLES;
