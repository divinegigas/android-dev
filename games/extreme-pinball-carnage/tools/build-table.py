#!/usr/bin/env python3
"""Writes www/table-graveyard.js: the Graveyard table built on the owner's three painted panels (Dec 21).

   python3 tools/build-table.py            (from the game folder)

Every wall follows a rail painted on the panels (measured in table units: each panel is 540 x 960).
Panel 1 is the Crypt (bottom), panel 2 the Chapel (middle), panel 3 the Bell Tower (top). Where two
panels meet, the lower panel's top channel sits about 27 units right of the upper panel's drain, so
the drain walls of the upper panel lean over in their last 65 units to meet it (the backgrounds are
bent the same way by tools/fit-panels.py).
Edit the numbers here, run it, and the table file is rewritten. Plain Python, no packages.
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'www', 'table-graveyard.js')


def wall(id, pts, r=3, **kw):
    return dict(type='wall', id=id, r=r, points=[[round(x, 1), round(y, 1)] for x, y in pts], **kw)


def gate(id, a, b, blocks, r=3):
    l = math.hypot(*blocks)
    return dict(type='gate', id=id, r=r, points=[list(a), list(b)], blocks=[round(blocks[0] / l, 3), round(blocks[1] / l, 3)])


def flippers(lx, rx, y, length, r0=12, r1=6.5):
    return [dict(type='flipper', id='flipL', side='L', px=lx, py=y, len=length, r0=r0, r1=r1, rest=30, up=-38),
            dict(type='flipper', id='flipR', side='R', px=rx, py=y, len=length, r0=r0, r1=r1, rest=150, up=218)]


def slings(lx, rx, top=605, bottom=700, foot=725, reach=37):
    return [dict(type='sling', id='leftSling', r=5, points=[[lx, top], [lx, bottom], [lx + reach, foot]], face=[0, 2]),
            dict(type='sling', id='rightSling', r=5, points=[[rx, top], [rx, bottom], [rx - reach, foot]], face=[0, 2])]


def stairs(name, kick_dir, kick_speed, scoop):
    """The stairs up the middle: a ball going up the channel at the top of a zone crosses onto ramp layer 3,
    drops into the stairs cannon and is fired up through the next zone's drain and past its flippers (layer 3
    doesn't touch them), coming off the ramp above them. The stairs scoop lower down the middle catches a ball
    rolling up through it and lobs it up into the same cannon."""
    l = math.hypot(*kick_dir)
    sx, sy = scoop
    d = (250 - sx, 0 - sy); dl = math.hypot(*d)
    return [
        dict(type='rampGate', id='stairsIn', points=[[240, 28], [320, 28]], dir=[0, -1], **{'from': 0}, to=3, name=name),
        wall('stairsWall', [(320, 36), (303, 24), (276, -5), (271, -67), (292, -240)], layer=3),
        dict(type='saucer', id='stairsScoop', x=sx, y=sy, r=22, hold=0.3, kick=[round(d[0] / dl, 3), round(d[1] / dl, 3)],
             kickSpeed=820, upOnly=True, catchAny=True, cannon=True, kickLayer=3),
        dict(type='saucer', id='stairsCannon', x=250, y=0, r=20, hold=0.45, kick=[round(kick_dir[0] / l, 3), round(kick_dir[1] / l, 3)],
             kickSpeed=kick_speed, upOnly=True, cannon=True, layer=3),
        dict(type='rampGate', id='stairsOut', points=[[212, -228], [298, -228]], dir=[0, -1], **{'from': 3}, to=0, made=True,
             name=name),
    ]


# drain walls at the bottom of the Chapel and Tower lean right to meet the channel of the zone below
def drain_walls(lx, ly, rx, ry):
    return [wall('drainL', [(lx, ly), (240, 960), (240, 980)]), wall('drainR', [(rx, ry), (303, 960), (303, 980)])]


# ---------------------------------------------------------------------------------------------
# THE CRYPT (panel 1, bottom)
crypt = [
    # outer walls, the bottom slopes and the drain
    wall('leftWall', [(22, -10), (22, 776), (214, 894), (218, 900), (218, 980)]),
    wall('slopeR', [(466, 776), (273, 894), (270, 900), (270, 980)]),
    wall('laneWall', [(469, -10), (469, 980)], r=6),          # the shooter lane's inner wall (right edge of play)
    wall('laneOuter', [(521, -10), (521, 980)], r=6),
    dict(type='plunger', id='plunger', x0=477, x1=513, y=905, maxPull=45),
    # the left lane up to the Chapel, and the spiked walls up to the middle channel
    wall('laneRail', [(75, -10), (75, 208)], r=5),
    wall('spikeL', [(80, 212), (240, 30), (240, -10)]),
    wall('spikeR', [(303, -10), (303, 30), (466, 200)]),
    # inlanes and outlanes: the outlane rails are one-way at the bottom, so a nudge can bounce a ball
    # out of the outlane into the inlane (never the other way)
    wall('railLTop', [(63, 581), (63, 600)]),
    gate('saveL', (63, 600), (63, 728), (1, 0)),
    wall('guideL', [(63, 728), (148, 782)]),
    wall('railLIn', [(104.5, 581), (104.5, 708)]),
    wall('railRIn', [(385, 581), (385, 702)]),
    wall('railRTop', [(425, 581), (425, 600)]),
    gate('saveR', (425, 600), (425, 728), (-1, 0)),
    wall('guideR', [(425, 728), (342, 782)]),
    dict(type='kickback', id='kickback', x=44, y=705, r=14),
    *flippers(156, 334, 797, 74),
    *slings(110, 380),
    # the Bone Cannon at the top of the left lane: fires a ball coming up the lane on up into the Chapel
    dict(type='spinner', id='spinBone', points=[[28, 182], [70, 182]]),
    dict(type='saucer', id='boneCannon', x=47, y=122, r=16, hold=0.5, kick=[0, -1], kickSpeed=1650, cannon=True),
    gate('laneDrop', (25, 198), (70, 248), (0.743, -0.669)),   # (the cannon also catches a ball falling back down the lane)
    # the Chapel Stairs up the middle
    *stairs('CHAPEL STAIRS', (0.1, -1), 1300, scoop=(230, 130)),
    # G-R-A-V-E rollovers along the spiked walls
    dict(type='rollover', id='graveG', group='grave', x=135, y=205, r=15, label='G'),
    dict(type='rollover', id='graveR', group='grave', x=185, y=150, r=15, label='R'),
    dict(type='rollover', id='graveA', group='grave', x=218, y=100, r=15, label='A'),
    dict(type='rollover', id='graveV', group='grave', x=358, y=150, r=15, label='V'),
    dict(type='rollover', id='graveE', group='grave', x=408, y=205, r=15, label='E'),
    # cauldron pop bumpers, the zombie bank on the right wall, the mission hole, wall bumpers
    dict(type='bumper', id='cauldronL', look='cauldron', x=338, y=245, r=25),
    dict(type='bumper', id='cauldronR', look='cauldron', x=398, y=290, r=25),
    dict(type='bumper', id='cauldronB', look='cauldron', x=345, y=330, r=25),
    dict(type='bumper', id='cauldronD', look='cauldron', x=55, y=425, r=22),
    dict(type='bumper', id='cauldronE', look='cauldron', x=150, y=410, r=23),
    dict(type='dropBank', id='zombies', r=4, face=[-1, 0], targets=[[[455, 380], [455, 414]], [[455, 424], [455, 458]], [[455, 468], [455, 502]]]),
    dict(type='saucer', id='cryptHole', x=92, y=455, r=15, hold=1.2, kick=[0.55, 0.84], kickSpeed=560),
    dict(type='kicker', id='kickL', x=31, y=355, r=10),
    dict(type='kicker', id='kickR', x=457, y=300, r=10),
    # the extra flipper on the right wall, under the zombies: shoots up the left side at the Bone Cannon lane
    dict(type='flipper', id='flipUR', side='R', px=455, py=520, len=56, r0=11, r1=6, rest=130, up=185),
]
crypt_enemies = [
    dict(kind='zombie', id='ghoul1', y=520, x0=150, x1=345, speed=32, phase=0),
    dict(kind='zombie', id='ghoul2', y=600, x0=175, x1=320, speed=26, phase=0.6),
    dict(kind='bat', id='bat1', cx=245, cy=430, ax=140, ay=20, speed=0.7, phase=0),
    dict(kind='bat', id='bat2', cx=245, cy=215, ax=90, ay=15, speed=0.9, phase=2),
    dict(kind='bat', id='bat3', cx=245, cy=680, ax=110, ay=15, speed=0.75, phase=1.2),
    dict(kind='zombie', id='ghoul3', y=440, x0=180, x1=330, speed=30, phase=0.3),
    dict(kind='bat', id='bat4', cx=300, cy=140, ax=60, ay=20, speed=1.1, phase=3.5),
]

# ---------------------------------------------------------------------------------------------
# THE CHAPEL (panel 2, middle)
chapel = [
    wall('leftWall', [(22, -10), (22, 980)]),
    wall('laneRailA', [(75, -10), (75, 203)], r=5),
    wall('laneRailB', [(75, 260), (75, 980)], r=5),           # the left lane goes on down past the slime pool
    wall('slopeL', [(80, 756), (214, 891), (217, 895)]),
    wall('slopeR', [(466, 776), (273, 893), (270, 897)]),
    *drain_walls(217, 895, 270, 897),
    wall('slopeTL', [(80, 200), (240, 28), (240, -10)]),
    wall('chanR', [(303, -10), (303, 12), (338, 48), (338, 186)]),
    # the shooter lane comes up the right side and turns over the arch into the top lanes
    dict(type='arc', id='laneArc', r=3, cx=425, cy=215, radius=93, a0=200, a1=360, segments=24),
    wall('laneWall', [(469, 216), (469, 980)], r=6),
    wall('laneOuter', [(521, 215), (521, 980)], r=6),
    gate('laneGate', (463, 212), (521, 192), (-0.326, -0.946), r=2),      # a ball over the arch can't fall back down the shooter lane
    wall('topRailA', [(379.5, 232), (379.5, 315)]),
    wall('topRailB', [(420.5, 232), (420.5, 315)]),
    dict(type='rollover', id='hexH', group='hex', x=355, y=272, r=15, label='H'),
    dict(type='rollover', id='hexE', group='hex', x=400, y=272, r=15, label='E'),
    dict(type='rollover', id='hexX', group='hex', x=442, y=272, r=15, label='X'),
    # inlanes, outlanes, flippers, slingshots
    wall('railLOut', [(115, 583), (115, 729), (198, 781)]),
    wall('railLIn', [(155, 583), (155, 708)]),
    wall('railRIn', [(385, 583), (385, 708)]),
    wall('railROut', [(425, 583), (425, 720), (343, 781)]),
    *flippers(206, 335, 796, 50, r0=11, r1=6),
    *slings(160, 380, reach=35),
    # the left lane: a ball fired up from the Crypt's Bone Cannon is turned out into the Chapel through
    # the gap in the lane wall; with the bell rope lit, the rope catches it (or a shot into the gap) and
    # throws it up the lane into the Bell Tower's orbit
    gate('laneTurn', (25, 236), (75, 203), (0.551, 0.835)),
    dict(type='spinner', id='spinLane', points=[[80, 209], [80, 254]]),
    dict(type='saucer', id='bellRope', x=54, y=232, r=16, hold=0.8, kick=[0, -1], kickSpeed=2000, lift=True, catchAny=True, kickLayer=4),
    wall('ropeWallA', [(25, 250), (25, -390)], r=0, layer=4),
    wall('ropeWallB', [(75, 250), (75, -390)], r=0, layer=4),
    dict(type='rampGate', id='ropeOut', points=[[25, -380], [75, -380]], dir=[0, -1], **{'from': 4}, to=0, oneWay=True, name='BELL ROPE'),
    # the Tower Stairs up the middle channel
    *stairs('TOWER STAIRS', (0.03, -1), 1450, scoop=(235, 160)),
    # three eyes under the top-left wall, candle bumpers under the top lanes, wall bumpers
    dict(type='eye', id='eye1', x=99, y=335, r=18),
    dict(type='eye', id='eye2', x=99, y=395, r=18),
    dict(type='eye', id='eye3', x=99, y=455, r=18),
    dict(type='bumper', id='candleL', look='candle', x=330, y=395, r=24),
    dict(type='bumper', id='candleR', look='candle', x=400, y=395, r=24),
    dict(type='bumper', id='candleB', look='candle', x=365, y=470, r=24),
    dict(type='bumper', id='candleD', look='candle', x=170, y=600, r=22),
    dict(type='bumper', id='candleE', look='candle', x=438, y=478, r=20),
    dict(type='kicker', id='kickL', x=84, y=292, r=10),
    # the extra flipper on the left wall, under the eyes: shoots up the middle at the Tower Stairs and the top lanes
    dict(type='flipper', id='flipUL', side='L', px=88, py=525, len=58, r0=11, r1=6, rest=25, up=-35),
    dict(type='kicker', id='kickR', x=458, y=560, r=10),
]
chapel_enemies = [
    dict(kind='witch', id='witch', cx=250, cy=300, ax=80, ay=20, speed=0.55, phase=0),
    dict(kind='bat', id='bat1', cx=250, cy=500, ax=150, ay=30, speed=0.8, phase=1),
    dict(kind='bat', id='bat2', cx=250, cy=640, ax=90, ay=18, speed=1.0, phase=3),
    dict(kind='zombie', id='ghoul1', y=560, x0=170, x1=300, speed=26, phase=0.5),
    dict(kind='zombie', id='ghoul2', y=665, x0=200, x1=330, speed=22, phase=0.2),
    dict(kind='bat', id='bat3', cx=200, cy=400, ax=70, ay=25, speed=0.9, phase=4),
    dict(kind='bat', id='bat4', cx=300, cy=200, ax=80, ay=15, speed=1.2, phase=1.6),
]

# ---------------------------------------------------------------------------------------------
# THE BELL TOWER (panel 3, top)
AX, AY = 269.5, 285          # the centre of both arches
tower = [
    # the outer arch and walls; the orbit lane runs between the outer and inner arches
    wall('leftWall', [(22, 980), (22, AY)]),
    dict(type='arc', id='outerArch', r=3, cx=AX, cy=AY, radius=249, a0=180, a1=360, segments=36),
    wall('rightWall', [(517, AY), (517, 465), (465, 522), (465, 770), (275, 895), (272, 897)]),
    dict(type='arc', id='innerArch', r=5, cx=AX, cy=AY, radius=197.5, a0=180, a1=360, segments=30),
    wall('innerL', [(72, AY), (72, 729), (153, 782)], r=5),
    wall('innerR', [(467, AY), (467, 430), (462, 436)], r=5),
    gate('orbitExit', (465, 437), (515, 449), (-0.233, 0.972)),   # the orbit only runs one way: up the left, down the right
    # the left lane's bottom: a ball falling back down it is turned out over the dirt into the drain
    wall('pocketRail', [(73, 806), (73, 980)], r=5),
    wall('slopeL', [(78, 805), (216, 895), (219, 897)]),
    gate('laneDrop', (25, 752), (70, 792), (0.664, -0.747)),
    *drain_walls(219, 897, 272, 897),
    # inlanes, flippers, slingshots
    wall('railLA', [(114.5, 579), (114.5, 711)]),
    wall('railLB', [(153, 579), (153, 726)]),
    wall('railRA', [(385, 579), (385, 711)]),
    wall('railRB', [(425, 579), (425, 726), (342, 782)]),
    *flippers(161, 334, 797, 72),
    *slings(161, 380, top=600, reach=36),
    # R, I and P round the orbit: light all three to raise the points multiplier
    dict(type='lane', id='laneR', x=111, y=127, r=16, label='R'),
    dict(type='lane', id='laneI', x=269.5, y=61, r=16, label='I'),
    dict(type='lane', id='laneP', x=428, y=127, r=16, label='P'),
    dict(type='spinner', id='spinOrbit', points=[[473, 340], [513, 340]]),
    # bell bumpers, tombstones and wall bumpers under the rose window (the Bell Lich floats in front of it)
    dict(type='bumper', id='bellL', look='bell', x=150, y=365, r=25),
    dict(type='bumper', id='bellR', look='bell', x=392, y=365, r=25),
    dict(type='bumper', id='bellB', look='bell', x=330, y=488, r=23),
    dict(type='bumper', id='bellD', look='bell', x=130, y=462, r=22),
    dict(type='bumper', id='bellE', look='bell', x=405, y=528, r=22),
    dict(type='post', id='tombL', x=200, y=520, r=12),
    # the extra flipper on the left wall: shoots up at the Bell Lich
    dict(type='flipper', id='flipUL', side='L', px=86, py=560, len=60, r0=11, r1=6, rest=25, up=-35),
    dict(type='post', id='tombR', x=420, y=520, r=12),
    dict(type='kicker', id='kickL', x=83, y=430, r=10),
    dict(type='kicker', id='kickR', x=457, y=548, r=10),
]
tower_enemies = [
    dict(kind='boss', id='lich', cx=270, cy=238, ax=55, ay=10, speed=0.55, phase=0),
    dict(kind='bat', id='bat1', cx=270, cy=420, ax=140, ay=25, speed=1.0, phase=0),
    dict(kind='bat', id='bat2', cx=270, cy=600, ax=120, ay=25, speed=0.8, phase=2.5),
    dict(kind='bat', id='bat3', cx=270, cy=700, ax=90, ay=15, speed=0.95, phase=1.2),
    dict(kind='witch', id='witch', cx=270, cy=330, ax=90, ay=15, speed=0.5, phase=2),
    dict(kind='zombie', id='ghoul1', y=660, x0=200, x1=320, speed=24, phase=0.4),
]

table = {
    "name": "GRAVEYARD",
    "size": [540, 960],
    "height": 2880,
    "drainY": 2920,
    "serve": [495, 2800],
    "shooterLane": {"x0": 475, "x1": 515, "waitAbove": 2400},
    "zoneHysteresis": 30,
    "common": [],
    "zones": [
        {"id": "crypt", "name": "THE CRYPT", "y0": 1920,
         "goal": "UP THE MIDDLE: CHAPEL STAIRS  \u00b7  UP THE LEFT: BONE CANNON", "parts": crypt, "enemies": crypt_enemies},
        {"id": "chapel", "name": "THE CHAPEL", "y0": 960,
         "goal": "CLOSE ALL 3 EYES TO LIGHT THE BELL ROPE", "parts": chapel, "enemies": chapel_enemies},
        {"id": "tower", "name": "THE BELL TOWER", "y0": 0,
         "goal": "SLAY THE BELL LICH", "parts": tower, "enemies": tower_enemies},
    ],
}

HEADER = '''/* Graveyard table layout: one tall connected table built on the owner's three painted panels.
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
'''

if __name__ == '__main__':
    with open(OUT, 'w') as f:
        f.write(HEADER)
        f.write(json.dumps(table, indent=1))
        f.write("\n;\nif (typeof module !== 'undefined' && module.exports) module.exports = TABLES;\n")
    n = sum(len(z['parts']) for z in table['zones'])
    print('wrote', os.path.relpath(OUT), '-', n, 'parts')
