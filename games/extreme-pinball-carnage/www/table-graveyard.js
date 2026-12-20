/* Graveyard table layout (stage 1: the physics sandbox).
 *
 * This is the table's layout file. Everything between the first { and the last } is plain
 * JSON (the design doc's table.json); it's wrapped in a script line only so the game also
 * opens straight from a file on a computer, where browsers refuse to load .json files.
 *
 * Coordinates are logical units: the playfield is 540 wide and 960 tall, y grows downward.
 * Collision shapes live here, separate from the art, so new art never changes how it plays.
 *
 * Part types:
 *   wall     a rail through `points`; `r` is its half-thickness
 *   arc      a curved rail: centre (cx, cy), radius, from angle a0 to a1 in degrees
 *   gate     a one-way rail: it only stops balls on its `blocks` side moving toward it
 *   post     a round rubber post (`bounce` overrides how lively it is)
 *   bumper   a pop bumper (kicks the ball hard)
 *   sling    a slingshot triangle; the edge from `face[0]` to `face[1]` kicks
 *   flipper  pivot, length, pivot and tip radius, rest and up angles in degrees
 *   plunger  the plunger face across the shooter lane: x0..x1 at height y, sinks up to maxPull
 *   lane     a rollover lane sensor (lights when the ball rolls over it)
 *   dropBank drop targets: each is a short rail that falls away when hit from its `face` side;
 *            the rail or wall behind them stops the ball once they're down
 *   spinner  a sensor line the ball spins as it passes through
 *   saucer   a kickout hole: catches a ball rolling over it, holds it `hold` s, kicks it along `kick`
 *
 * `sprite` on a part names its picture in the parts sheet (art/sheets.js); where it's left out,
 * the part type picks the usual cell.
 */
var TABLES = typeof TABLES !== 'undefined' ? TABLES : {};
TABLES.graveyard =
{
  "name": "GRAVEYARD",
  "size": [540, 960],
  "drainY": 1000,
  "serve": [516.5, 880],
  "shooterLane": { "x0": 500, "x1": 534, "waitAbove": 600 },
  "parts": [
    { "type": "wall", "id": "leftWall",  "r": 3, "points": [[10, 980], [10, 270]] },
    { "type": "arc",  "id": "topArc",    "r": 3, "cx": 272, "cy": 270, "radius": 262, "a0": 180, "a1": 360, "segments": 28 },
    { "type": "wall", "id": "rightWall", "r": 3, "points": [[534, 270], [534, 980]] },
    { "type": "wall", "id": "laneWall",  "r": 2, "points": [[500, 980], [500, 250]] },
    { "type": "gate", "id": "laneGate",  "r": 2, "points": [[500, 250], [500, 150]], "blocks": [-1, 0] },

    { "type": "wall", "id": "leftGuide",  "r": 4, "points": [[55, 560], [55, 710], [152, 768]] },
    { "type": "wall", "id": "rightGuide", "r": 4, "points": [[455, 560], [455, 710], [358, 768]] },

    { "type": "sling", "id": "leftSling",  "r": 5, "points": [[92, 590], [92, 690], [138, 716]], "face": [0, 2] },
    { "type": "sling", "id": "rightSling", "r": 5, "points": [[418, 590], [418, 690], [372, 716]], "face": [0, 2] },

    { "type": "bumper", "id": "cauldronT", "x": 255, "y": 250, "r": 28 },
    { "type": "bumper", "id": "cauldronL", "x": 185, "y": 322, "r": 28 },
    { "type": "bumper", "id": "cauldronR", "x": 325, "y": 322, "r": 28 },
    { "type": "bumper", "id": "cauldronB", "x": 255, "y": 396, "r": 28 },

    { "type": "wall", "id": "laneDiv1", "r": 3, "points": [[195, 64], [195, 106]] },
    { "type": "wall", "id": "laneDiv2", "r": 3, "points": [[235, 64], [235, 106]] },
    { "type": "wall", "id": "laneDiv3", "r": 3, "points": [[275, 64], [275, 106]] },
    { "type": "wall", "id": "laneDiv4", "r": 3, "points": [[315, 64], [315, 106]] },
    { "type": "lane", "id": "laneR", "x": 215, "y": 86, "r": 10, "label": "R" },
    { "type": "lane", "id": "laneI", "x": 255, "y": 86, "r": 10, "label": "I" },
    { "type": "lane", "id": "laneP", "x": 295, "y": 86, "r": 10, "label": "P" },

    { "type": "dropBank", "id": "zombies", "r": 4, "face": [1, 0], "resetDelay": 1.2, "targets": [
      [[24, 388], [24, 412]], [[24, 420], [24, 444]], [[24, 452], [24, 476]], [[24, 484], [24, 508]], [[24, 516], [24, 540]] ] },

    { "type": "saucer", "id": "crypt", "x": 432, "y": 318, "r": 15, "hold": 1.0, "kick": [-0.55, 0.84], "kickSpeed": 650 },
    { "type": "spinner", "id": "bat", "points": [[402, 412], [468, 412]] },

    { "type": "post", "id": "orbitStop", "x": 82, "y": 137, "r": 14, "bounce": 0.7 },
    { "type": "post", "id": "tombL", "x": 108, "y": 222, "r": 12 },
    { "type": "post", "id": "tombR", "x": 402, "y": 222, "r": 12 },

    { "type": "flipper", "id": "flipL", "side": "L", "px": 162, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 30,  "up": -22 },
    { "type": "flipper", "id": "flipR", "side": "R", "px": 348, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 150, "up": 202 },
    { "type": "flipper", "id": "flipUR", "side": "R", "px": 489, "py": 472, "len": 62, "r0": 10, "r1": 6, "rest": 150, "up": 202 },

    { "type": "plunger", "id": "plunger", "x0": 502, "x1": 531, "y": 905, "maxPull": 45 }
  ]
}
;
if (typeof module !== 'undefined' && module.exports) module.exports = TABLES;
