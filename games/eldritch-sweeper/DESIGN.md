# Eldritch Sweeper — Design Doc

> **Working title.** A progressive Minesweeper-style puzzle game for Android. Instead of mines, the board hides eldritch horrors that the player, an archaeologist, must find and **seal** with wards. Cosmic horror / Cthulhu-mythos tone: slate, stone, glowing runes, dread.
>
> Lovecraft's original works are public domain in the US; mythos names and concepts are fair game.

---

## 0. Project identity and repo conventions

This game is one of several in a shared Android games repo. Later, all games will be bundled into a single **launcher** app. Every game must follow these conventions so it can run standalone now and plug into the launcher later.

| Field | Value |
|---|---|
| Game ID | `eldritch-sweeper` |
| Folder | `games/eldritch-sweeper/` |
| Standalone package name | `com.<owner>.eldritchsweeper` (set `<owner>` repo-wide) |
| Display name | Eldritch Sweeper (working title) |
| Engine | **TBD:** Godot or native Kotlin (must match the rest of the repo) |

### Repo layout (expected)

```
/
├── CLAUDE.md                 # repo-wide rules; points to each game's DESIGN.md
├── shared/                   # code reused by all games
│   ├── audio/                # audio manager (BGM layers, SFX, volume)
│   ├── save/                 # namespaced save system
│   ├── settings/             # common settings UI + storage
│   └── ui/                   # menus, buttons, transitions, confirm dialogs
├── games/
│   ├── solitaire/
│   └── eldritch-sweeper/
│       ├── DESIGN.md         # this file
│       ├── game.json         # launcher manifest (see below)
│       ├── content/          # art, audio, story text, content manifest
│       ├── seeds/            # pre-generated campaign boards
│       ├── tools/            # offline seed generator + solver (runs on PC)
│       └── src/
└── launcher/                 # future: bundles all games
```

### Launcher contract (rules this game must follow)

1. **Self-contained.** All game code and assets live under `games/eldritch-sweeper/`. Only import from `shared/`, never from another game.
2. **Manifest.** `game.json` describes the game to the launcher:
   ```json
   {
     "id": "eldritch-sweeper",
     "title": "Eldritch Sweeper",
     "version": "0.1.0",
     "icon": "content/icon.png",
     "entry": "<main scene or activity>",
     "orientation": "portrait"
   }
   ```
3. **Namespaced saves.** All save data goes through `shared/save` under the namespace `eldritch-sweeper`. No writing to global or shared keys.
4. **Clean exit.** The game exposes a single "exit to launcher" path (main menu → Quit) that stops all audio and frees resources. In standalone builds, this closes the app.
5. **No global state.** Audio buses, settings and singletons must be scoped to the game or provided by `shared/`, so two games never collide inside the launcher.
6. **Standalone build.** The game must still build and run as its own APK.

---

## 1. Game modes

| Mode | Availability | Affects ending? |
|---|---|---|
| **Campaign** | From start | Yes |
| **Free Mode** | Unlocked after beating level 20 | No |

### Main menu
- Continue / New Campaign
- Free Mode (locked until campaign complete; shown as a sealed door)
- Settings
- Quit (exit to launcher)

---

## 2. Core loop

- Tap a tile to reveal it. Revealed safe tiles show a **rune** (the clue number) counting adjacent horrors.
- Place a **seal** on a tile you believe hides a horror.
- Tapping a horror **releases** it: costs 1 sanity, triggers a jump scare, then the portal animation (§7).
- **A level is passed when every horror is either sealed or released.** Revealing all safe tiles is not enough.
- **Sanity hits 0 → game over:** the player's mind is shredded and the board dissolves into maggots. The player can restart the level, but every horror released on the failed attempt still counts toward the ending (§6).

### Board guarantee
Every campaign board is **solvable without guessing** (deduction alone, accounting for the horror types on that board). The one deliberate exception is the forced release in late levels, which is a choice, not a guess.

---

## 3. Campaign progression (20 levels)

Each grid size gets two levels: an introduction level, then a denser level. Final density: **22%**.

| Lvl | Grid | Tiles | Horrors | Density | Backdrop |
|---|---|---|---|---|---|
| 1 | 5×5 | 25 | 2 | 8% | Beach |
| 2 | 5×5 | 25 | 3 | 12% | Beach |
| 3 | 6×6 | 36 | 4 | 11% | Beach |
| 4 | 6×6 | 36 | 5 | 14% | Beach |
| 5 | 7×7 | 49 | 6 | 12% | Water |
| 6 | 7×7 | 49 | 8 | 16% | Water |
| 7 | 8×8 | 64 | 9 | 14% | Water |
| 8 | 8×8 | 64 | 11 | 17% | Water |
| 9 | 9×9 | 81 | 13 | 16% | Sky |
| 10 | 9×9 | 81 | 15 | 19% | Sky |
| 11 | 10×10 | 100 | 17 | 17% | Sky |
| 12 | 10×10 | 100 | 19 | 19% | Sky |
| 13 | 11×11 | 121 | 22 | 18% | Space |
| 14 | 11×11 | 121 | 24 | 20% | Space |
| 15 | 12×12 | 144 | 28 | 19% | Space |
| 16 | 12×12 | 144 | 30 | 21% | Space |
| 17 | 13×13 | 169 | 34 | 20% | Prismatic Void |
| 18 | 13×13 | 169 | 36 | 21% | Prismatic Void |
| 19 | 14×14 | 196 | 41 | 21% | Prismatic Void |
| 20 | 14×14 | 196 | 43 | 22% | Prismatic Void |

### Sanity and seals

| Levels | Sanity | Seals |
|---|---|---|
| 1–7 | 2 | horrors + 1 |
| 8–14 | 3 | exactly horrors |
| 15 | 4 | exactly horrors |
| 16–20 | 4 | **horrors − 1** (forced release) |

In levels 16–20 the player **must** choose a known horror to release in order to finish. That's a deliberate sacrifice.

> Forced release starts at level 16, so a flawless run releases **exactly 5** horrors. That is the Perfect ending (§6). All values are tunable after playtesting.

### Campaign reset
- **Settings → Reset Campaign.** Two-step confirm ("The seals will be broken. All progress will be lost." → hold-to-confirm button).
- Clears: level progress, release count, unsealed-horror log, Free Mode unlock.
- Keeps: settings (audio, intensity, controls) and the **Endings Seen** gallery.
- Starting a **New Campaign** from the main menu when a save exists triggers the same confirm.

---

## 4. Free Mode

Unlocked by finishing level 20. Releases in Free Mode **never** affect the campaign or endings.

| Option | Range / choices | Default |
|---|---|---|
| Grid width | 5–20 | 10 |
| Grid height | 5–20 | 10 |
| Difficulty preset | Initiate (10%), Scholar (15%), Archaeologist (20%), Madman (25%), Custom | Scholar |
| Horror count (Custom) | 1 to 35% of tiles | from preset |
| Sanity | 1–5 | 3 |
| Seals | horrors + 1 / exact / horrors − 1 | exact |
| Horror types | toggle each type (Deep One always on) | Deep One only |
| Backdrop | any unlocked backdrop, or "match difficulty" | match difficulty |
| No-guess board | on/off; on = runtime generator with a timeout, falls back to standard board with a notice | off |

- Remember last-used settings.
- Show a small summary line before starting: "12×16 · 42 horrors · 3 sanity".

---

## 5. Horror types

Each type changes clue logic. **The solver and seed generator must model every type**, or the no-guess guarantee breaks.

| Horror | Introduced | Rule |
|---|---|---|
| **Deep One** | Lvl 1 (Beach) | Basic horror. Counts as 1 on adjacent runes. |
| **Great Old One** | Lvl 5 (Water) | Counts as **2** on adjacent runes. |
| **Shoggoth** | Lvl 9 (Sky) | Occupies 2 orthogonally-adjacent tiles. One seal covers both. Counted once by each adjacent rune. |
| **Thing in the Angles** | Lvl 13 (Space) | Detected only by the 4 orthogonal neighbours, never diagonals. |
| **Herald** | Lvl 17 (Void) | Runes adjacent to a Herald display a **range** (e.g. "2–3") instead of an exact number. |

### Limits
- **Heralds:** max 1 per board on levels 17–18, max 2 on levels 19–20.
- Other special types: cap at ~25% of total horrors per board (tune in playtesting).

### Introduction screens
On the level where a type first appears, show one screen before play: name, illustration, one-line rule, and one line of flavour text from the archaeologist's journal.

---

## 6. Story

Bare bones, SNES style: short lines, one idea per screen, tap to advance. All text lives in `content/story.json` (or equivalent) so it can be edited without code changes.

### Intro (before level 1)

> 1926. A storm uncovers a stone vault on a forgotten shore.

> Your expedition breaks the outer door. Inside: tablets, carved with runes that glow in the dark.

> Professor Hale read them aloud. He has not spoken since.

> The tablets describe a prison. Its seals are failing.

> You are the only one left who can read them.

> Find what hides beneath. Seal it away. Do not look too long.

### Backdrop transitions (one screen each, shown on entering a new backdrop)

| Backdrop | Line |
|---|---|
| Beach | *The tide went out and did not come back.* |
| Water | *Something beneath the waves knows your name.* |
| Sky | *The clouds bend in directions that do not exist.* |
| Space | *The stars are not where they should be.* |
| Prismatic Void | *There is no "where" anymore. Only the seal.* |

### Run recap: "THE UNSEALED"
Shown after level 20, before the ending. A slow roll call of every horror released during the campaign (failed attempts included): an icon for each, grouped by type, with a total count. If the count is exactly 5, the screen lingers on the five forced sacrifices.

### Endings (hidden; thresholds never shown)

| Released | Ending |
|---|---|
| exactly 5 | **I. The Quiet Dawn** (Perfect, rare) |
| 6–15 | **II. Whispers** (Good) |
| 16–30 | **III. The Long Night** (Normal) |
| 31+ | **IV. Nothing Remains** (Dark) |

Scale reference: the campaign has 59 total sanity (7×2 + 7×3 + 6×4) before any game overs. Thresholds are tunable.

**I. The Quiet Dawn**
> The last seal closes. The runes go dark.

> Five horrors walk the world. That was the price. You alone will carry their names.

> The sun rises on a world that will never know how close it came.

> They will never know what was given for their peace.

**II. Whispers**
> The great one sleeps.

> But ships vanish without a trace. Small towns go quiet.

> The world calls it misfortune. You know better.

> You keep the tablets close, and you do not sleep.

**III. The Long Night**
> The seal holds. The world does not.

> Cities fall silent one by one. The survivors huddle in the light.

> Humanity endures, but it will never again be unafraid of the dark.

**IV. Nothing Remains**
> The great one is sealed. It no longer matters.

> What you released devours the world. Then the stars. Then the dark between them.

> No one is left to remember the seal, or the one who made it.

> There is only the void, and it is hungry still.

### Endings Seen gallery
Settings (or an Extras menu) shows four sealed tablets. Each one "breaks open" once its ending has been seen and can be replayed. Survives campaign reset.

---

## 7. Visual design

**Palette:** blues, greens, greys. **Red is punctuation only**: releases, madness, danger.
**Materials:** slate, stone, glowing runes. Clue numbers are rendered as luminous runes.

### Board frame
Evolves across the campaign:
- Levels 1–4: solid, carved stone.
- Gradually cracks, warps and becomes erratic.
- Levels 17–20: fully tentacled and writhing.

### Backdrops
Beach → Water → Sky → Space → Prismatic Void (§3).

### Release sequence
1. **Jump scare** (from pool, §9).
2. **Portal** opens on the tile and swallows the board.
3. Board **fades back in, tinted red**, then settles.

### Game over sequence
Final jump scare (Near Madness variant) → screen tears / mind shredding effect → board dissolves into **maggots** → "YOUR MIND IS LOST" → Restart Level / Main Menu.

### Madness feedback
At low sanity: vignette, subtle warping, ink and tentacles creeping in from screen edges.

### Interaction
- Pinch-to-zoom and pan (needed for 12×12+ on phones). Panning must never register as a tap.
- Seal input: long-press, or a reveal/seal mode toggle (playtest both).

---

## 8. Audio

- **BGM:** creepy deep bass, tense high notes, slow and grinding. Intensity layers increase by backdrop.
- **Proximity whispers:** subtle whispers swell near horrors (atmosphere, not a reliable hint).
- **Seal SFX:** beefy, chonky, satisfying. Grinding stone, heavy chains, a deep lock thud.
- **Release SFX:** portal roar/suction, then a muffled red-tinted return.
- **Game over SFX:** wet, crawling maggot texture under a collapsing drone.

All audio goes through `shared/audio` using the game's own buses.

---

## 9. Jump scares and content intensity

### Pool
- A pool of jump scares, picked randomly per release (avoid immediate repeats).
- Each scare has **2 variations**:
  - **Shaken:** sanity remaining after the hit ≥ 1
  - **Near Madness:** the hit leaves 0–1 sanity

### Content control system
Built so intensity can be dialled up (encouraged) or toned down without code changes:
- All scare, gore and game-over assets registered in **`content/manifest.json`**, each tagged with an intensity tier: `mild`, `intense`, `extreme`.
- A global **intensity setting** (in-game option + build-time default) filters which assets can play.
- Every asset must have a fallback at a lower tier so filtering never leaves a gap.
- Extra toggles: disable jump scares entirely; disable screen flash/shake.

---

## 10. Seeds and board generation

Campaign boards are **pre-generated offline** with the tools in `tools/` (runs on PC) and shipped in `seeds/`.

- **50 seeds per campaign level** → 1,000 boards. Each board stores horror positions + types + a safe start tile; a few KB total.
- Each seed can be rotated/mirrored (8 symmetries on square grids), up to **400 distinct-looking boards per level**.
- Generator: place horrors → run solver from the safe start tile → keep only boards the solver clears with no guesses (forced-release levels: solver must be able to identify every horror, with one left unsealable).
- The solver used offline is the same logic used by Free Mode's runtime no-guess option.

---

## 11. Save data (namespace `eldritch-sweeper`)

| Key | Contents |
|---|---|
| `campaign.level` | highest level reached / current level |
| `campaign.released` | total releases (includes failed attempts) |
| `campaign.unsealed_log` | list of released horror types, for the recap |
| `campaign.complete` | bool; unlocks Free Mode |
| `endings.seen` | set of ending IDs (survives reset) |
| `freemode.last_settings` | last-used Free Mode options |
| `settings.*` | audio, intensity, input mode (survives reset) |

Save after every level result (pass or game over) so releases can't be dodged by force-quitting.

---

## 12. Open questions

- **Engine:** Godot or native Kotlin? (Decide repo-wide; it shapes the launcher.)
- **Forced release at 1 sanity:** if the player is already at 1 sanity on a forced level, the sacrifice ends the run. Is that a fair fail state, or should the game guarantee at least 2 sanity remains?
- **Herald range width:** always ±1, or wider in later levels?
- **Free Mode backdrops:** unlock all at campaign end, or only those reached?
- **Working title.**
