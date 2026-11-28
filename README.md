# Hellfire Klondike

A loud, stylish Klondike solitaire for Android: crimson and gold, gothic, drifting embers, a combo-driven
style rank, and a win sequence that goes off like a rock show.

Everything (cards, card backs, sound effects, music sting) is generated in code, so the app has no
image or audio assets and no third-party dependencies.

## Features

- **4 difficulties, all dealt winnable**: every deal is checked by a built-in solver before you see it.
  | Mode | Draw | Passes through the stock |
  |---|---|---|
  | Rookie | 1 | unlimited |
  | Hunter | 1 | 3 |
  | Legend | 3 | unlimited |
  | Inferno | 3 | 3 |
- **True Chaos mode**: a pure `SecureRandom` shuffle with no solver check. Some deals can't be won.
- **5 procedurally drawn card backs**: Crimson Coat, Obsidian Edge (sword), Hellfire, Gilded Sin, Neon Demon.
- **Style meter (D → C → B → A → S → SS → SSS)**: chains of quick, productive moves build combos and rank you up.
  Idling drains the meter, and undo costs you ("LAME").
- **Victory**: white flash, screen shake and shockwave rings, a slammed VICTORY banner, a distorted power-chord
  riff with kick and crash, a vibration pattern, fireworks, every card bouncing off the foundations with
  motion trails, then a results card with a final grade, time, moves, style score, and best-time/streak tracking.
- Tap a card to auto-move it to the best spot, or drag and drop. Undo, auto-complete ("CURTAIN CALL!") once
  everything is face up, and a no-moves detector.
- Per-difficulty stats: wins / played, best time, streak.

## Building

Requirements: Android SDK with platform 35, JDK 17+.

```bash
./gradlew assembleDebug          # app/build/outputs/apk/debug/app-debug.apk
./gradlew installDebug           # install to a connected device
./gradlew testDebugUnitTest      # rules engine + solver tests
```

Or open the folder in Android Studio and press Run. Min SDK 26 (Android 8.0), portrait only.

## Layout

```
app/src/main/java/com/divinegigas/hellfire/
  MainActivity.kt         full-screen host activity
  game/Klondike.kt        rules engine (moves, stock passes, undo, auto-complete)
  game/Solver.kt          DFS solver used to verify deals are winnable
  game/Difficulty.kt      difficulty table + dealer
  ui/GameView.kt          the whole game UI: title, dealing, table, win show
  ui/CardArt.kt           card faces, suit shapes and the 5 card backs
  ui/Synth.kt             real-time software synth for all sounds
  ui/Fx.kt, StyleMeter.kt particles, popups, embers, style rank
  ui/Prefs.kt             settings + stats
```
