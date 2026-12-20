/* Sprite sheet layouts, the same for every table (from the design doc).
 *
 * Each table has five pictures in art/<table>/:
 *   background.png  1080 x 1920  the playfield floor and everything that never moves or lights up
 *   overlay.png     1080 x 1920  transparent; drawn above the ball (wire guides, housings)
 *   parts.png       1024 x 1024  8 x 8 grid of 128 px cells, named below
 *   toy.png         1024 x 512   4 x 2 grid of 256 px cells: the theme toy's 8 animation frames
 *   ui.png          1024 x 1024  named rectangles (logo, top bar frame, banner, menu card, buttons)
 *
 * Swap any of these files for new art with the same size and cell positions and the game picks
 * it up with no code change. Everything between the first { and the last } is plain JSON.
 *
 * `draw` says how big each kind of part is drawn on the table, in playfield units (the table is
 * 540 x 960 units, the art is 2x). A part's cell is stretched to that box, centred on the part,
 * except flippers, which are anchored at their pivot: `ax`, `ay` say where the pivot sits in the
 * cell (0 to 1). Left flipper cells point right; right flipper cells point left.
 */
var SHEETS =
{
  "parts": {
    "cell": 128,
    "rows": [
      ["flipper_L_rest", "flipper_L_up", "flipper_R_rest", "flipper_R_up", "sling_L_idle", "sling_L_hit", "sling_R_idle", "sling_R_hit"],
      ["bumper_idle", "bumper_lit", "bumper_hit_1", "bumper_hit_2", "bumper_hit_3", "saucer", "saucer_lit", "kickback_lit"],
      ["spinner_0", "spinner_1", "spinner_2", "spinner_3", "lane_off", "lane_on", "standup_A_idle", "standup_A_lit"],
      ["drop_1_up", "drop_1_down", "drop_2_up", "drop_2_down", "drop_3_up", "drop_3_down", "drop_4_up", "drop_4_down"],
      ["drop_5_up", "drop_5_down", "lock_0", "lock_1", "lock_2", "lock_3", "ball", "ball_glow"],
      ["standup_B_idle", "standup_B_lit", "standup_C_idle", "standup_C_lit", "ballsave_off", "ballsave_on", "plunger", "plunger_pulled"],
      ["arrow_off", "arrow_on", "star_off", "star_on", "x2_off", "x2_on", "extraball_off", "extraball_on"],
      ["extra_0", "extra_1", "extra_2", "extra_3", "extra_4", "extra_5", "extra_6", "extra_7"]
    ]
  },
  "toy": { "cell": 256, "cols": 4, "rows": 2 },
  "ui": {
    "logo":           [0, 0, 1024, 384],
    "topbar_frame":   [0, 384, 1024, 160],
    "mission_banner": [0, 544, 1024, 160],
    "menu_card":      [0, 704, 512, 320],
    "button":         [512, 704, 512, 160],
    "button_pressed": [512, 864, 512, 160]
  },
  "draw": {
    "flipper": { "w": 112, "h": 112, "ax": 0.15, "ay": 0.5, "len": 78 },
    "sling":   { "w": 150, "h": 150 },
    "bumper":  { "w": 66, "h": 66 },
    "saucer":  { "w": 48, "h": 48 },
    "spinner": { "w": 78, "h": 78 },
    "lane":    { "w": 30, "h": 30 },
    "drop":    { "w": 44, "h": 44, "dx": 14 },
    "ball":    { "w": 30, "h": 30 },
    "ball_glow": { "w": 52, "h": 52 },
    "plunger": { "w": 34, "h": 68 },
    "toy":     { "w": 120, "h": 120 }
  }
}
;
if (typeof module !== 'undefined' && module.exports) module.exports = SHEETS;
