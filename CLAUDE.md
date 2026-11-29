# Rules for this repo: simple Android games

This repo holds several small Android games. Every game follows the same recipe as Void Survivors
(`divinegigas/void-survivors-`): the game is a web page (HTML5 canvas, plain JavaScript), it's playtested in
a claude.ai web link, and Capacitor wraps it as an Android app that GitHub Actions builds for the phone.

Read this file first in every session, then the game's own `README.md`.

## 1. The owner

- Not a programmer. Explain things plainly: what changed, how to try it, what to test. If they must do something
  themselves, walk through it step by step.
- Plays on an Android phone (APK from GitHub Releases) and in the web playtest link.
- Builds in small steps and tweaks a lot. Loves style, "pomp and celebration": flashy wins, juicy feedback,
  big moments. Every game should feel stylish, not plain.

## 2. Repo layout

```
CLAUDE.md                     these rules (shared by every game)
README.md                     list of games + how to install them
.github/workflows/android.yml builds an APK for every game in games/ and posts it to Releases
games/<game-id>/              one folder per game, fully self-contained:
  www/                          the game itself (this is what the phone app loads)
    index.html, game.css        page shell; bundled fonts in www/fonts (SIL OFL only)
    game.js                     rules + TUNING block (CFG) + saves. No drawing.
    audio.js                    sound effects, synthesized in code (no audio files)
    music.js                    (optional) background music as patterns + a live synth
    art.js                      everything you see, input, main loop, window.<GAME> test hook
  artifact.html                 the same game wrapped for the claude.ai playtest link (Google Fonts)
  capacitor.config.json         app id + name (appId never changes once published, or saves are lost)
  package.json, package-lock.json  Capacitor 6.2.1
  android/                      Capacitor Android project (generated once with `npx cap add android`, then customised)
  tools/test/                   headless tests (Node + Playwright)
  tools/make-icon.js            draws the launcher icons
  README.md                     what the game is, design notes, how it works, the numbers
```

A game folder is a "game" to the build when it has a `capacitor.config.json`.

PC versions live in `pc/<game-id>-pc/` (same `www/` + `artifact.html` + `tools/test/` + `README.md` shape, no
`capacitor.config.json`, no `android/`). They are **separate projects** from the Android games: never change a
game in `games/` while working on its PC version, or the other way round. A PC version has its own save key,
its own playtest link and its own plan in its `README.md`. A PC version is also an Electron desktop app
(`package.json`, `desktop/`): `.github/workflows/pc.yml` builds a Linux AppImage for every `pc/*/desktop/main.js`
and posts it to the release tagged `<game-id>-latest`, only when run by hand, on pushes to `main`, or on a push whose
commit message contains `[build pc]` (same rule as APKs: build it when the owner asks).

## 3. How we work (every change)

**Build in small steps.** Never build a whole game in one go. Agree the next step with the owner, build just
that, make it playable in the web playtest link, and stop so they can try it. A step is something they can see
and play (for example: "cards on the table and dragging", then "the win celebration", then "card backs").
Ask before starting the next step. The phone app (APK) is only built when the owner says they're happy (§4).

For each step:

1. Make the change in `www/*.js`: small, targeted edits. Gameplay numbers live in the `CFG` block at the top of
   `game.js`, with comments.
2. Check syntax: `node --check www/game.js` (and every other file you touched).
3. Run the rules tests: `node tools/test/rules-test.js` (from the game folder).
4. Playtest headless with Playwright (Chromium is preinstalled; `require('playwright')`, never reinstall it):
   `node tools/test/flow-smoke.js <folder>` drives the real game through the test hook and saves screenshots.
   **Look at the screenshots** before calling anything done: overlaps, cut-off text and stacked popups only
   show up there. Use a phone viewport (393 x 852, deviceScaleFactor 2).
5. Update the game's `README.md` when a rule or number changes.
6. Commit with a plain-English message (what changed for the player), then push.
7. Republish the web playtest link (see §5). This is how the owner plays every step.
8. Tell the owner: what changed, the link to try it, what to test, any worries, and what the next step
   could be, in plain words. Then wait for their feedback.

## 4. Phone app (APK)

- APKs are built **only when the owner is happy with the web version and asks for one** ("build the APK").
  Start the build by running the workflow by hand (GitHub Actions → "Android games" → Run workflow, or the
  GitHub tools' workflow-run trigger on the current branch). Pushes to `main` also build. Pushes to working
  branches don't, so playtest steps don't spam Releases.
- The workflow `.github/workflows/android.yml` runs each game's rules tests, then
  `npm ci`, `npx cap sync android`, `./gradlew assembleDebug`, and posts `<game-id>.apk` to the release tagged
  `<game-id>-latest` ("<Game Name> (latest build #N)").
- Install on the phone: GitHub → Releases → the game's latest build → tap the `.apk` → allow installs from the
  browser the first time → Install. Later builds install over the old one and keep saves, because:
  - each game has one fixed signing key in `android/app/games-debug.keystore` (password `android`; a debug key,
    fine for your own phone, not the Play Store);
  - `versionCode` is the GitHub run number, so every build is newer.
- Android customisations every game gets (copy from an existing game): full screen with hidden system bars and
  screen kept awake (`MainActivity.java`), portrait only and `VIBRATE` permission (`AndroidManifest.xml`), the
  signing config and versionCode (`android/app/build.gradle`), splash/background colour (`values/*_colors.xml`,
  `styles.xml`, `drawable/splash.xml`), launcher icons from `tools/make-icon.js`.
- This cloud environment can't download the Android SDK, so APKs are only built by GitHub Actions. Check the
  run on GitHub after pushing; if it fails, read the job log and fix it.

## 5. Web playtest link

- Each game has its own claude.ai Artifact. Publish `artifact.html` with `files` mapping the scripts from
  `www/` (`game.js`, `audio.js`, `art.js`, ...).
- The link for each game is listed in its `README.md`. In a new session, `read` the artifact first, then publish
  with its `url` so the link stays the same.

## 6. Code conventions

- Plain JavaScript, no build step, no frameworks, no npm packages in the game itself. Classic `<script>` tags in
  load order (`game.js` → `audio.js` → `art.js`) sharing top-level names.
- `game.js` must also load in Node (`module.exports` at the bottom, guarded) so the rules can be unit-tested.
- Draw everything in code on a canvas (cards, sprites, icons). Pre-render expensive things (card faces, glows,
  backgrounds) to offscreen canvases; avoid `shadowBlur` on things drawn many times per frame (it's slow on phones).
- Design in units: the layout is 360 x 740 units, `u` = device pixels per unit. Respect safe areas
  (`env(safe-area-inset-*)`).
- Saves go in `localStorage` under one versioned key per game (e.g. `hellfire.v1`), wrapped in try/catch.
- Sound: Web Audio, synthesized, started on the first tap. Keep effects quiet; music and sound toggles where it
  makes sense. Vibration through `navigator.vibrate`, with a setting.
- Expose a test hook on `window` (e.g. `window.HELLFIRE`) with the state and a `step(dt, n)` fast-forward.

## 7. Content rules

- Original art, music, names and characters only. Games can share a genre or mechanics with famous games, but
  never copy a specific game's name, characters, art, music or levels.
- Fonts: SIL Open Font License only, bundled in `www/fonts` with their `OFL-*.txt`.
- No personal details in the repo.

## 8. Adding a new game

1. `mkdir games/<game-id>` and copy `package.json` / `capacitor.config.json` from an existing game; set a new
   `appId` (`com.divinegigas.<name>`) and `appName`.
2. Write `www/` (copy the page shell from an existing game).
3. `npm install`, then `npx cap add android`, then apply the Android customisations from §4 (new keystore:
   `keytool -genkeypair -keystore android/app/games-debug.keystore -storepass android -keypass android
   -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Android Debug,O=Android,C=US"`).
4. Add `tools/test/` (rules test + flow smoke test with screenshots) and `tools/make-icon.js`.
5. Add the game to the root `README.md`. Push: the workflow picks it up automatically.
