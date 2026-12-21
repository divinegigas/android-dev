/* The Graveyard's art list, written by tools/make-placeholder-art.js.
 * Every picture is its own PNG in this folder. A sprite with several frames has them side by side,
 * left to right, each the same size. 'size' is how big one frame is drawn on the table, in
 * playfield units; the PNG is drawn at 2 pixels per unit (so a 30 x 30 sprite is a 60 x 60 PNG).
 * 'anchor' (default: the middle) is the point of the frame that sits on the part's position.
 * 'fps' is how fast a looping sprite animates. 'decor' and 'slime' say where the wall eyeballs
 * and the slime streams sit in each zone (in that zone's own coordinates).
 * To swap in new art, replace a PNG with one of the same pixel size and frame count.
 * Everything between the first { and the last } is plain JSON.
 */
var ART = typeof ART !== 'undefined' ? ART : {};
ART.graveyard =
{
  "scale": 2,
  "backgrounds": {
    "crypt": "bg-crypt.png",
    "chapel": "bg-chapel.png",
    "tower": "bg-tower.png"
  },
  "sprites": {
    "flipper_left": {
      "file": "flipper-left.png",
      "frames": 2,
      "size": [
        112,
        44
      ],
      "anchor": [
        0.15,
        0.5
      ]
    },
    "flipper_right": {
      "file": "flipper-right.png",
      "frames": 2,
      "size": [
        112,
        44
      ],
      "anchor": [
        0.85,
        0.5
      ]
    },
    "sling_left": {
      "file": "sling-left.png",
      "frames": 2,
      "size": [
        80,
        150
      ]
    },
    "sling_right": {
      "file": "sling-right.png",
      "frames": 2,
      "size": [
        80,
        150
      ]
    },
    "cauldron": {
      "file": "cauldron.png",
      "frames": 4,
      "size": [
        66,
        66
      ],
      "fps": 4
    },
    "candle": {
      "file": "candle.png",
      "frames": 4,
      "size": [
        60,
        70
      ],
      "fps": 6
    },
    "bell": {
      "file": "bell.png",
      "frames": 4,
      "size": [
        60,
        66
      ],
      "fps": 6
    },
    "zombie_target": {
      "file": "zombie-target.png",
      "frames": 2,
      "size": [
        44,
        44
      ]
    },
    "eye_target": {
      "file": "eye-target.png",
      "frames": 4,
      "size": [
        44,
        44
      ]
    },
    "bone_cannon": {
      "file": "bone-cannon.png",
      "frames": 2,
      "size": [
        56,
        56
      ]
    },
    "tilt_button": {
      "file": "tilt-button.png",
      "frames": 4,
      "size": [
        120,
        46
      ]
    },
    "spinner": {
      "file": "spinner.png",
      "frames": 8,
      "size": [
        44,
        14
      ]
    },
    "wall_kicker": {
      "file": "wall-kicker.png",
      "frames": 2,
      "size": [
        40,
        40
      ]
    },
    "crypt_hole": {
      "file": "crypt-hole.png",
      "frames": 2,
      "size": [
        48,
        48
      ]
    },
    "bell_rope": {
      "file": "bell-rope.png",
      "frames": 2,
      "size": [
        48,
        48
      ]
    },
    "lane_skull": {
      "file": "lane-skull.png",
      "frames": 2,
      "size": [
        30,
        30
      ]
    },
    "tombstone": {
      "file": "tombstone.png",
      "frames": 3,
      "size": [
        34,
        44
      ]
    },
    "kickback": {
      "file": "kickback.png",
      "frames": 2,
      "size": [
        30,
        30
      ]
    },
    "ballsave": {
      "file": "ballsave.png",
      "frames": 2,
      "size": [
        70,
        22
      ]
    },
    "bat": {
      "file": "bat.png",
      "frames": 4,
      "size": [
        56,
        36
      ],
      "fps": 12
    },
    "zombie": {
      "file": "zombie.png",
      "frames": 4,
      "size": [
        40,
        52
      ],
      "fps": 6
    },
    "witch": {
      "file": "witch.png",
      "frames": 4,
      "size": [
        70,
        56
      ],
      "fps": 8
    },
    "lich": {
      "file": "lich.png",
      "frames": 4,
      "size": [
        110,
        110
      ],
      "fps": 3
    },
    "poof": {
      "file": "poof.png",
      "frames": 6,
      "size": [
        70,
        70
      ],
      "fps": 14
    },
    "soul": {
      "file": "soul.png",
      "frames": 2,
      "size": [
        24,
        24
      ],
      "fps": 6
    },
    "ball": {
      "file": "ball.png",
      "frames": 1,
      "size": [
        30,
        30
      ]
    },
    "ball_glow": {
      "file": "ball-glow.png",
      "frames": 1,
      "size": [
        52,
        52
      ]
    },
    "plunger": {
      "file": "plunger.png",
      "frames": 2,
      "size": [
        34,
        68
      ],
      "anchor": [
        0.5,
        0
      ]
    },
    "slime": {
      "file": "slime.png",
      "frames": 1,
      "size": [
        36,
        120
      ]
    },
    "eyeball": {
      "file": "eyeball.png",
      "frames": 4,
      "size": [
        24,
        24
      ],
      "fps": 1.5
    },
    "gargoyle": {
      "file": "gargoyle.png",
      "frames": 4,
      "size": [
        64,
        64
      ],
      "anchor": [
        0.5,
        1
      ],
      "fps": 2
    },
    "crow": {
      "file": "crow.png",
      "frames": 2,
      "size": [
        48,
        44
      ],
      "anchor": [
        0.5,
        1
      ],
      "fps": 1
    },
    "lantern": {
      "file": "lantern.png",
      "frames": 2,
      "size": [
        32,
        60
      ],
      "anchor": [
        0.5,
        0
      ]
    },
    "grave_arm": {
      "file": "grave-arm.png",
      "frames": 8,
      "size": [
        100,
        100
      ]
    },
    "logo": {
      "file": "logo.png",
      "frames": 1,
      "size": [
        380,
        143
      ]
    },
    "card": {
      "file": "card.png",
      "frames": 1,
      "size": [
        400,
        260
      ]
    },
    "button": {
      "file": "button.png",
      "frames": 2,
      "size": [
        290,
        60
      ]
    },
    "banner": {
      "file": "banner.png",
      "frames": 1,
      "size": [
        400,
        90
      ]
    },
    "topbar": {
      "file": "topbar.png",
      "frames": 1,
      "size": [
        540,
        150
      ]
    },
    "upgrade_icons": {
      "file": "upgrade-icons.png",
      "frames": 6,
      "size": [
        64,
        64
      ]
    }
  },
  "decor": {
    "crypt": [
      [
        "eyeball",
        150,
        60
      ],
      [
        "eyeball",
        400,
        70
      ],
      [
        "eyeball",
        95,
        915
      ],
      [
        "eyeball",
        405,
        930
      ],
      [
        "crow",
        165,
        40,
        0
      ],
      [
        "lantern",
        22,
        250,
        0
      ],
      [
        "lantern",
        22,
        520,
        1
      ]
    ],
    "chapel": [
      [
        "eyeball",
        140,
        812,
        0
      ],
      [
        "eyeball",
        185,
        925
      ],
      [
        "eyeball",
        360,
        900
      ],
      [
        "eyeball",
        430,
        850
      ],
      [
        "crow",
        170,
        60
      ],
      [
        "gargoyle",
        440,
        105,
        0
      ],
      [
        "lantern",
        22,
        520,
        1
      ]
    ],
    "tower": [
      [
        "crow",
        150,
        45,
        0
      ],
      [
        "crow",
        390,
        45,
        1
      ],
      [
        "gargoyle",
        505,
        640
      ],
      [
        "lantern",
        22,
        420,
        1
      ],
      [
        "eyeball",
        130,
        905
      ],
      [
        "eyeball",
        415,
        890
      ]
    ]
  },
  "slime": {}
}
;
if (typeof module !== 'undefined' && module.exports) module.exports = ART;
