/* Graveyard table layout: three stacked zones.
 *
 *   zone 2  BELL TOWER   (top)     the Bell Lich boss, bell bumpers, R.I.P. lanes
 *   zone 1  CHAPEL       (middle)  the witch, three eyes to close, candle bumpers
 *   zone 0  CRYPT        (bottom)  the plunger, cauldrons, zombie bank, walking zombies, mission hole
 *
 * Each zone is its own 540 x 960 playfield with its own flippers. Clearing a zone's goal opens
 * the gate at its top; shoot the ball through it to climb a zone. Draining in a higher zone drops
 * the ball into the zone below; draining in the Crypt loses the ball.
 *
 * This is the layout file (the design doc's table.json). Everything between the first { and the
 * last } is plain JSON; it's wrapped in a script line so the game also opens from a file.
 * Coordinates are playfield units, y grows downward. `common` parts appear in every zone.
 *
 * Part types:
 *   wall     a rail through `points`; `r` is its half-thickness
 *   arc      a curved rail: centre (cx, cy), radius, from angle a0 to a1 in degrees
 *   gate     a one-way rail: only stops balls on its `blocks` side moving toward it
 *   rampGate a rail across the mouth of the zone's ramp; it disappears while the ramp is open
 *   ramp     the sensor inside the ramp: a ball reaching it climbs to the next zone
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
 * Each zone also lists its enemies (paths the game moves them along), where a ball arriving from
 * below is held and kicked (`arrive`: x, y, direction x, direction y, speed), and where a ball
 * dropping in from above appears (`dropIn`: x, y, vx, vy).
 */
var TABLES = typeof TABLES !== 'undefined' ? TABLES : {};
TABLES.graveyard =
{
  "name": "GRAVEYARD",
  "size": [540, 960],
  "drainY": 1000,
  "serve": [516.5, 880],
  "shooterLane": { "x0": 500, "x1": 534, "waitAbove": 600 },
  "common": [
    { "type": "wall", "id": "leftWall", "r": 3, "points": [[10, 980], [10, 270]] },
    { "type": "wall", "id": "leftGuide",  "r": 4, "points": [[55, 560], [55, 710], [152, 768]] },
    { "type": "wall", "id": "rightGuide", "r": 4, "points": [[455, 560], [455, 710], [358, 768]] },
    { "type": "sling", "id": "leftSling",  "r": 5, "points": [[92, 590], [92, 690], [138, 716]], "face": [0, 2] },
    { "type": "sling", "id": "rightSling", "r": 5, "points": [[418, 590], [418, 690], [372, 716]], "face": [0, 2] },
    { "type": "flipper", "id": "flipL", "side": "L", "px": 162, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 30,  "up": -22 },
    { "type": "flipper", "id": "flipR", "side": "R", "px": 348, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 150, "up": 202 }
  ],
  "zones": [
    {
      "id": "crypt", "name": "THE CRYPT", "goal": "KNOCK DOWN ALL 5 ZOMBIES TO OPEN THE GATE",
      "dropIn": [380, 60, -150, 60],
      "parts": [
        { "type": "arc",  "id": "topArc", "r": 3, "cx": 272, "cy": 270, "radius": 262, "a0": 180, "a1": 360, "segments": 28 },
        { "type": "wall", "id": "rightWall", "r": 3, "points": [[534, 270], [534, 980]] },
        { "type": "wall", "id": "laneWall",  "r": 2, "points": [[500, 980], [500, 250]] },
        { "type": "gate", "id": "laneGate",  "r": 2, "points": [[500, 250], [500, 150]], "blocks": [-1, 0] },
        { "type": "wall", "id": "outlaneBlock", "r": 4, "points": [[498, 522], [450, 556]] },
        { "type": "plunger", "id": "plunger", "x0": 502, "x1": 531, "y": 905, "maxPull": 45 },

        { "type": "wall", "id": "rampWalls", "r": 3, "points": [[228, 182], [228, 128], [255, 108], [282, 128], [282, 182]] },
        { "type": "rampGate", "id": "rampGate", "r": 3, "points": [[231, 182], [279, 182]] },
        { "type": "ramp", "id": "ramp", "x": 255, "y": 150, "r": 16 },

        { "type": "post", "id": "orbitStop", "x": 82, "y": 137, "r": 14, "bounce": 0.7 },
        { "type": "post", "id": "tombL", "x": 108, "y": 222, "r": 12 },
        { "type": "post", "id": "tombR", "x": 402, "y": 222, "r": 12 },

        { "type": "bumper", "id": "cauldronL", "look": "cauldron", "x": 190, "y": 300, "r": 28 },
        { "type": "bumper", "id": "cauldronR", "look": "cauldron", "x": 320, "y": 300, "r": 28 },
        { "type": "bumper", "id": "cauldronB", "look": "cauldron", "x": 255, "y": 388, "r": 28 },

        { "type": "dropBank", "id": "zombies", "r": 4, "face": [-1, 0], "targets": [
          [[488, 330], [488, 354]], [[488, 362], [488, 386]], [[488, 394], [488, 418]], [[488, 426], [488, 450]], [[488, 458], [488, 482]] ] },

        { "type": "saucer", "id": "cryptHole", "x": 120, "y": 330, "r": 15, "hold": 1.2, "kick": [0.6, 0.8], "kickSpeed": 620 },
        { "type": "kickback", "id": "kickback", "x": 32, "y": 700, "r": 14 },

        { "type": "flipper", "id": "flipUL", "side": "L", "px": 22, "py": 472, "len": 62, "r0": 10, "r1": 6, "rest": 30, "up": -22 }
      ],
      "enemies": [
        { "kind": "zombie", "id": "ghoul1", "y": 470, "x0": 150, "x1": 360, "speed": 38, "phase": 0 },
        { "kind": "zombie", "id": "ghoul2", "y": 525, "x0": 170, "x1": 340, "speed": 30, "phase": 0.6 },
        { "kind": "bat", "id": "bat1", "cx": 255, "cy": 230, "ax": 150, "ay": 35, "speed": 0.9, "phase": 0 },
        { "kind": "bat", "id": "bat2", "cx": 290, "cy": 455, "ax": 120, "ay": 45, "speed": 0.7, "phase": 2 }
      ]
    },
    {
      "id": "chapel", "name": "THE CHAPEL", "goal": "CLOSE ALL 3 EYES TO OPEN THE BELL TOWER",
      "arrive": [255, 620, -0.35, -0.94, 1100],
      "dropIn": [380, 70, -150, 60],
      "parts": [
        { "type": "arc",  "id": "topArc", "r": 3, "cx": 255, "cy": 270, "radius": 245, "a0": 180, "a1": 360, "segments": 28 },
        { "type": "wall", "id": "rightWall", "r": 3, "points": [[500, 270], [500, 980]] },

        { "type": "wall", "id": "rampWalls", "r": 3, "points": [[228, 182], [228, 128], [255, 108], [282, 128], [282, 182]] },
        { "type": "rampGate", "id": "rampGate", "r": 3, "points": [[231, 182], [279, 182]] },
        { "type": "ramp", "id": "ramp", "x": 255, "y": 150, "r": 16 },

        { "type": "post", "id": "tombL", "x": 100, "y": 226, "r": 12 },
        { "type": "post", "id": "tombR", "x": 410, "y": 226, "r": 12 },

        { "type": "eye", "id": "eye1", "x": 165, "y": 320, "r": 18 },
        { "type": "eye", "id": "eye2", "x": 255, "y": 290, "r": 18 },
        { "type": "eye", "id": "eye3", "x": 345, "y": 320, "r": 18 },

        { "type": "bumper", "id": "candleL", "look": "candle", "x": 150, "y": 450, "r": 26 },
        { "type": "bumper", "id": "candleR", "look": "candle", "x": 360, "y": 450, "r": 26 },
        { "type": "bumper", "id": "candleB", "look": "candle", "x": 255, "y": 495, "r": 26 },

        { "type": "flipper", "id": "flipUL", "side": "L", "px": 22, "py": 472, "len": 62, "r0": 10, "r1": 6, "rest": 30, "up": -22 }
      ],
      "enemies": [
        { "kind": "witch", "id": "witch", "cx": 255, "cy": 225, "ax": 170, "ay": 28, "speed": 0.55, "phase": 0 },
        { "kind": "bat", "id": "bat1", "cx": 255, "cy": 395, "ax": 165, "ay": 55, "speed": 0.8, "phase": 1 },
        { "kind": "bat", "id": "bat2", "cx": 255, "cy": 565, "ax": 90, "ay": 22, "speed": 1.0, "phase": 3 }
      ]
    },
    {
      "id": "tower", "name": "THE BELL TOWER", "goal": "SLAY THE BELL LICH",
      "arrive": [255, 620, -0.35, -0.94, 1100],
      "parts": [
        { "type": "arc",  "id": "topArc", "r": 3, "cx": 255, "cy": 270, "radius": 245, "a0": 180, "a1": 360, "segments": 28 },
        { "type": "wall", "id": "rightWall", "r": 3, "points": [[500, 270], [500, 980]] },

        { "type": "wall", "id": "laneDiv1", "r": 3, "points": [[195, 60], [195, 102]] },
        { "type": "wall", "id": "laneDiv2", "r": 3, "points": [[235, 60], [235, 102]] },
        { "type": "wall", "id": "laneDiv3", "r": 3, "points": [[275, 60], [275, 102]] },
        { "type": "wall", "id": "laneDiv4", "r": 3, "points": [[315, 60], [315, 102]] },
        { "type": "lane", "id": "laneR", "x": 215, "y": 82, "r": 10, "label": "R" },
        { "type": "lane", "id": "laneI", "x": 255, "y": 82, "r": 10, "label": "I" },
        { "type": "lane", "id": "laneP", "x": 295, "y": 82, "r": 10, "label": "P" },

        { "type": "post", "id": "tombL", "x": 92, "y": 250, "r": 12 },
        { "type": "post", "id": "tombR", "x": 418, "y": 250, "r": 12 },

        { "type": "bumper", "id": "bellL", "look": "bell", "x": 160, "y": 400, "r": 26 },
        { "type": "bumper", "id": "bellR", "look": "bell", "x": 350, "y": 400, "r": 26 },
        { "type": "bumper", "id": "bellB", "look": "bell", "x": 255, "y": 475, "r": 26 }
      ],
      "enemies": [
        { "kind": "boss", "id": "lich", "cx": 255, "cy": 205, "ax": 110, "ay": 12, "speed": 0.55, "phase": 0 },
        { "kind": "bat", "id": "bat1", "cx": 255, "cy": 320, "ax": 170, "ay": 35, "speed": 1.0, "phase": 0 },
        { "kind": "bat", "id": "bat2", "cx": 255, "cy": 570, "ax": 150, "ay": 30, "speed": 0.8, "phase": 2.5 }
      ]
    }
  ]
}
;
if (typeof module !== 'undefined' && module.exports) module.exports = TABLES;
