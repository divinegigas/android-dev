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

    { "type": "bumper", "id": "cauldronL", "x": 195, "y": 300, "r": 28 },
    { "type": "bumper", "id": "cauldronR", "x": 315, "y": 300, "r": 28 },
    { "type": "bumper", "id": "cauldronB", "x": 255, "y": 392, "r": 28 },

    { "type": "post", "id": "orbitStop", "x": 82, "y": 137, "r": 14, "bounce": 0.7 },
    { "type": "post", "id": "tombL", "x": 108, "y": 222, "r": 12 },
    { "type": "post", "id": "tombR", "x": 402, "y": 222, "r": 12 },

    { "type": "flipper", "id": "flipL", "side": "L", "px": 162, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 30,  "up": -22 },
    { "type": "flipper", "id": "flipR", "side": "R", "px": 348, "py": 786, "len": 78, "r0": 12, "r1": 6.5, "rest": 150, "up": 202 },

    { "type": "plunger", "id": "plunger", "x0": 502, "x1": 531, "y": 905, "maxPull": 45 }
  ]
}
;
if (typeof module !== 'undefined' && module.exports) module.exports = TABLES;
