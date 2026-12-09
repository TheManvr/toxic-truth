# Toxic Truth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete offline-ready, static-web, webcam gesture-controlled survival and English vocabulary game **Toxic Truth** (5 levels, 10 illustrated cutscenes, 35 vocabulary words, Evidence Book, 5-question quiz, and procedural Web Audio).

**Architecture:** Zero-build native ES Modules (`type="module"`) over HTML5 Canvas 2D (`1280×720` logical resolution) with locally vendored `@mediapipe/tasks-vision` (JS, WASM, `hand_landmarker.task`, `face_landmarker.task`) and bundled offline fonts. All gesture math, state transitions, vocabulary/quiz logic, and level simulations live in pure DOM-free JS modules verified with `node --test`, while thin Canvas/DOM/MediaPipe/WebAudio adapters render and play them at 60fps with selective `FaceLandmarker` execution (Calibration, Level 3, and `gesture-test.html` only).

**Tech Stack:** Plain HTML5, CSS3, ES2022 Modules, Canvas 2D, `@mediapipe/tasks-vision` (vendored locally), Web Audio API, Web Speech API (`speechSynthesis`), Node.js LTS (`node --test` + lightweight static server), Git.

**Spec:** `docs/superpowers/specs/2026-12-09-toxic-truth-design.md`

## Global Constraints

- **Zero runtime CDN dependencies:** MediaPipe bundle, WASM, `.task` models, fonts, and images must all load from relative local paths (`vendor/`, `assets/`, `data/`) so the app works 100% offline on `http://localhost` and on static hosting (GitHub Pages).
- **100% English UI & Story, Thai meanings only for vocabulary:** Every button, HUD label, tutorial, cutscene, privacy notice, pause menu, and quiz prompt is English (characters: `Art`, `Vikrom`, `Dech`; company: `Veridex Lab`). Thai text appears ONLY as the vocabulary translation (`thai`) on vocab cards, Evidence Book entries, and quiz choices (no Thai phonetics or Thai example sentences).
- **Authentic linear game in `index.html`:** No admin panels, cheat shortcuts, level-select menus, or cutscene skip buttons on player screens. Standalone `gesture-test.html` is unlinked from `index.html`. Mouse/keyboard fallback is discreetly accessible only from the Pause menu or when no webcam is available.
- **Logical Canvas & PiP:** 1280×720 aspect-preserved Canvas 2D; compact mirrored camcorder-style camera PiP (`~200×112` logical px) in bottom-right corner on all gameplay screens (`Levels 1–5`).
- **Pure-logic testability:** `src/gestures.js`, `src/gameState.js`, `src/vocab.js`, `src/inputAdapter.js` (pure mapper), `src/audio.js` (voice selector), and `src/levels/level[1-5]Logic.js` must run cleanly in Node without DOM/Canvas/MediaPipe globals.
- **Zero third-party copyrighted audio:** All SFX and BGM are synthesized via Web Audio API.

## Review Focus

1. **Degenerate hand scale (`dist(lm[0], lm[9]) ≈ 0`):** Very small or collapsed hand landmarks must clamp scale to `>= 0.02` and never emit `NaN` or `Infinity` (pinned in Task 2).
2. **Face occlusion during Level 3 gas-mask hold:** When both palms cover nose/mouth and `FaceLandmarker` returns `null`, cached lower-face coordinates must persist for `2.5s` so the 1.0s mask hold still completes (pinned in Task 2).
3. **Quiz distractor uniqueness & `Play Again` state reset:** Generating 5 quiz questions must always produce 5 unique words with 4 distinct Thai choices (including the exact correct answer) without mutating source data, and `Play Again` must wipe prior unlocked vocab/stats cleanly (pinned in Task 4).
4. **Offline `speechSynthesis` cloud-voice hang:** When offline, `pickOfflineEnglishVoice` must strictly prioritize `localService === true` `en-US` voices (e.g. Windows SAPI David/Zira) over cloud voices and return `null` gracefully if none exist (pinned in Task 5).
5. **Level 1 final-bullet kill race:** Firing the 12th bullet (`bulletsLeft` drops to `0`) and dealing the killing hit (`mutantHp` drops to `0`) on the same shot MUST resolve as a **WIN**, never an "Out of ammo" loss (pinned in Task 7).

---

### Task 1: Dev Toolchain, Git Repo, Offline Static Server & Vendored MediaPipe/Fonts

**Files:**
- Create: `scripts/serve.mjs`
- Create: `scripts/fetch-mediapipe.mjs`
- Create: `start-game.bat`
- Create: `GDD.md` (reference copy from `c:\Users\iconc\Downloads\Toxic Truth — เนื้อเรื่องและการออกแบบเกม.md`)
- Create: `vendor/mediapipe/*` (vendored ESM bundle, `wasm/`, `hand_landmarker.task`, `face_landmarker.task`)
- Create: `assets/fonts/*` (local WOFF2 fonts: English UI font + `Noto Sans Thai`)
- Create: `.gitignore`
- Test: `tests/server.test.js`

**Interfaces:**
- Produces:
  - `createStaticServer(rootDir)` in `scripts/serve.mjs` → returns Node `http.Server` with MIME map for `.html`, `.js`, `.mjs`, `.css`, `.json`, `.png`, `.svg`, `.woff2`, `.wasm`, `.task` and path-traversal (`403`) protection.
  - Local asset paths: `vendor/mediapipe/vision_bundle.mjs`, `vendor/mediapipe/wasm/`, `vendor/mediapipe/hand_landmarker.task`, `vendor/mediapipe/face_landmarker.task`.

- [ ] **Step 1: Install Node.js LTS & Git via `winget` (if not on PATH) and initialize Git repository**

Run via PowerShell:
`winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements`
`winget install -e --id Git.Git --accept-package-agreements --accept-source-agreements`
Refresh PATH, verify `node -v` (v20+) and `git --version`, run `git init`, configure local `user.name`/`user.email` if unset, create `.gitignore` (ignoring `.DS_Store`, `Thumbs.db`), copy GDD to `GDD.md`.

- [ ] **Step 2: Write the failing server test in `tests/server.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createStaticServer } from '../scripts/serve.mjs';

test('serves static files with exact MIME types and blocks traversal', async () => {
  const server = createStaticServer(path.resolve('tests/fixtures/server'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  try {
    const jsRes = await fetch(`http://127.0.0.1:${port}/sample.mjs`);
    assert.equal(jsRes.status, 200);
    assert.match(jsRes.headers.get('content-type'), /javascript/);

    const wasmRes = await fetch(`http://127.0.0.1:${port}/sample.wasm`);
    assert.equal(wasmRes.headers.get('content-type'), 'application/wasm');

    const taskRes = await fetch(`http://127.0.0.1:${port}/sample.task`);
    assert.equal(taskRes.headers.get('content-type'), 'application/octet-stream');

    const badRes = await fetch(`http://127.0.0.1:${port}/..%2F..%2Fpackage.json`);
    assert.equal(badRes.status, 403);
  } finally {
    server.close();
  }
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `node --test tests/server.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `../scripts/serve.mjs`).

- [ ] **Step 4: Implement `scripts/serve.mjs`, `start-game.bat`, and `scripts/fetch-mediapipe.mjs`**

- `scripts/serve.mjs`: Export `createStaticServer(rootDir)`; when invoked directly (`process.argv[1]` matches), listen on `process.env.PORT || 8080` at `127.0.0.1` and print `http://localhost:<port>`. Add `Cache-Control: no-store` in dev and normalize/verify resolved path starts with `path.resolve(rootDir)`.
- `scripts/fetch-mediapipe.mjs`: Download pinned `@mediapipe/tasks-vision@0.10.14` `vision_bundle.mjs`, `wasm/vision_wasm_internal.js`, `wasm/vision_wasm_internal.wasm`, `wasm/vision_wasm_nosimd_internal.js`, `wasm/vision_wasm_nosimd_internal.wasm`, `hand_landmarker.task` (float16), `face_landmarker.task` (float16), and local `Noto Sans Thai` + `Space Grotesk` WOFF2 font files into `vendor/mediapipe/` and `assets/fonts/`. Verify non-zero byte sizes.
- `start-game.bat`: Start `node scripts/serve.mjs` on port `8080` (with fallback check if `node` missing) and launch `http://localhost:8080` in default browser.

- [ ] **Step 5: Run fetch script and server tests to verify**

Run: `node scripts/fetch-mediapipe.mjs` then `node --test tests/server.test.js`
Expected: All vendored MediaPipe/font files exist on disk (>10 KB each) and `tests/server.test.js` PASSES.

- [ ] **Step 6: Commit**

```bash
git add .gitignore GDD.md docs/ scripts/ start-game.bat vendor/ assets/fonts/ tests/server.test.js tests/fixtures/
git commit -m "chore: bootstrap repo, offline static server, and vendored MediaPipe/fonts"
```

---

### Task 2: Pure Gesture Recognition Engine (`src/gestures.js`)

**Files:**
- Create: `src/gestures.js`
- Test: `tests/gestures.test.js`

**Interfaces:**
- Produces in `src/gestures.js`:
  - `DEFAULT_THRESHOLDS` (named constants for shoot enter `0.55` / exit `0.72`, pinch enter `0.38` / exit `0.52`, photoHoldSec `0.5`, maskHoldSec `1.0`, faceCacheSec `2.5`, dwellHoldSec `1.0`, dwellGraceSec `0.15`, aimFreezeSec `0.12`, noseRange `0.12`, smoothingFrames `4`).
  - `handScale(landmarks)` → `number` (`>= 0.02`, distance `lm[0]` to `lm[9]`).
  - `isOpenPalm(landmarks, thresholds)` → `boolean`.
  - `isFingerGunPose(landmarks, thresholds)` → `boolean`.
  - `PointSmoother(windowSize = 4)` → `{ push(pt), reset() }` returning smoothed `{ x, y }`.
  - `GestureTracker(config?)` → `{ update({ hands, face, dt, calibration, buttons }), reset() }` returning normalized `GestureFrame`:
    ```js
    {
      handsCount, // 0, 1, or 2
      pointer,    // smoothed primary index tip { x, y } in [0..1] or null
      aim,        // smoothed index tip with 120ms aim-freeze on trigger pull
      shootFired, // boolean (one-shot edge, requires release before refire)
      openPalm,   // { x, y } of primary open palm (lm[9]) or null
      secondaryOpenPalm, // { x, y } of other open palm when 2 hands visible, or null
      pinch: { active, justPressed, justReleased, holdSec, x, y, handIndex },
      gasMask: { progress, triggered, holding }, // dual-palm near cached face zone
      noseY,      // calibrated [0..1] vertical position or null
      rawNose,    // { x, y } or null
      dwell: { hoveredId, progress, clickedId } // 1.0s dwell with 150ms grace
    }
    ```

- [ ] **Step 1: Write the failing unit tests in `tests/gestures.test.js`**

Write tests with synthetic 21-point hand landmark helpers and face landmark helpers asserting:
1. `handScale` clamps near-zero/degenerate landmarks (`dist = 0.0001`) to `0.02` so normalized distances are never `NaN`/`Infinity` (Review Focus #1).
2. `PointSmoother(4)` averages up to 4 frames smoothly.
3. `aim` + `shoot`: finger-gun with `dist(4,5)/scale = 0.50` fires `shootFired: true` once; holding at `0.50` on next frame gives `shootFired: false`; raising to `0.65` (below `shootExit 0.72`) still does NOT re-arm; raising to `0.80` then dropping to `0.50` fires a second shot; `aim` holds steady during the 120ms trigger freeze window.
4. `isOpenPalm` returns `true` when all 5 fingertips are extended away from wrist, `false` when curled/pinching.
5. `pinch`: enters at `dist(4,8)/scale < 0.38`, tracks `holdSec` across frames (`0.5s` photo threshold), stays active at `0.45`, releases only above `0.52` (`justReleased: true`).
6. `gasMask` with **face occlusion** (Review Focus #2): frame 0 detects `face` nose at `(0.5, 0.45)`, frames 1..12 pass `face: null` (hands occluding face) with both palm centers `(0.46, 0.48)` and `(0.54, 0.48)` for `dt = 0.1s` each → `gasMask.triggered === true` at `t >= 1.0s`, does not refire until palms move away, and expires cached face after `2.5s` of absence.
7. `noseDodge`: with `calibration.neutralNoseY = 0.50`, `rawNose.y = 0.50 → noseY = 0.5`, `0.38 → 0.0`, `0.62 → 1.0`, `0.10 → 0.0` (clamped).
8. `dwellClick`: pointer inside button rect accumulates to `1.0s` → emits `clickedId`, survives a single `0.10s` `pointer: null` blip (`< 0.15s` grace), and does not double-click while lingering.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/gestures.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `../src/gestures.js`).

- [ ] **Step 3: Implement `src/gestures.js`**

Implement all pure landmark helpers, `PointSmoother`, and `GestureTracker` matching the exact `GestureFrame` contract and thresholds above. Handle 2-hand role resolution cleanly (when one hand is pinching and the other is open palm, populate both `pinch` and `openPalm` from their respective hands).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/gestures.test.js`
Expected: All gesture tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/gestures.js tests/gestures.test.js
git commit -m "feat: implement pure normalized gesture recognition engine with occlusion caching"
```

---

### Task 3: Unified Input Adapter, MediaPipe Tracking Wrapper & Standalone Gesture Test Bench

**Files:**
- Create: `src/inputAdapter.js`
- Create: `src/tracking.js`
- Create: `gesture-test.html`
- Create: `src/gestureTestMain.js`
- Test: `tests/inputAdapter.test.js`

**Interfaces:**
- Consumes: `GestureTracker` from `src/gestures.js`; local `vendor/mediapipe/vision_bundle.mjs`, `wasm/`, `.task` models.
- Produces:
  - `createInputAdapter()` in `src/inputAdapter.js` → `{ setMode('camera'|'mouse'), getMode(), updateFromMouse(mouseState, dt, buttons), updateFromCamera(rawTracking, dt, calibration, buttons) }` returning a unified `InputFrame` (same shape as `GestureFrame` plus `mode: 'camera'|'mouse'`).
  - `TrackingEngine` in `src/tracking.js` → `{ init({ videoEl }), setFaceEnabled(bool), detect(nowMs), getStatus(), stop() }` returning `{ hands, face, videoReady, error }`.

- [ ] **Step 1: Write the failing test in `tests/inputAdapter.test.js`**

Assert that `createInputAdapter()` in `'mouse'` mode maps:
- mouse `(x, y)` → `pointer`, `aim`, `openPalm`
- left mouse click edge → `shootFired: true` and `dwell.clickedId` on hovered button immediately
- left mouse hold → `pinch.active === true`, increments `pinch.holdSec`, emits `pinch.justReleased` on mouse-up
- holding key `'m'` for `1.0s` → `gasMask.triggered === true`
- mouse `y` or `ArrowUp`/`ArrowDown`/`w`/`s` → smooth `noseY` in `[0..1]`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/inputAdapter.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/inputAdapter.js`, `src/tracking.js`, `gesture-test.html`, and `src/gestureTestMain.js`**

- `src/inputAdapter.js`: Pure unified input mapper wrapping `GestureTracker` for camera mode and synthetic mouse/keyboard synthesis for mouse mode.
- `src/tracking.js`: Load `FilesetResolver`, `HandLandmarker`, `FaceLandmarker` from `./vendor/mediapipe/vision_bundle.mjs` pointing `wasm` to `./vendor/mediapipe/wasm` and models to `./vendor/mediapipe/*.task`. Mirror X (`x = 1 - lm.x`) on all returned landmarks. Try `delegate: 'GPU'` and fall back to `'CPU'` automatically. Only invoke `faceLandmarker.detectForVideo()` when `faceEnabled === true`.
- `gesture-test.html` + `src/gestureTestMain.js`: Standalone unlinked calibration/dev page drawing mirrored camera video, 21-point hand skeletons, nose tip dot, live badges for all 10 gestures, normalized distance meters, threshold tuning sliders, and a camera/mouse toggle.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/inputAdapter.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/inputAdapter.js src/tracking.js gesture-test.html src/gestureTestMain.js tests/inputAdapter.test.js
git commit -m "feat: add unified input adapter, local MediaPipe tracker, and gesture test bench"
```

---

### Task 4: Vocabulary Registry, Story Data, Game State Machine & Quiz Logic

**Files:**
- Create: `data/vocab.json`
- Create: `data/story.json`
- Create: `src/vocab.js`
- Create: `src/gameState.js`
- Test: `tests/vocab.test.js`
- Test: `tests/gameState.test.js`

**Interfaces:**
- Produces:
  - `data/vocab.json`: Array of 35 exact canonical entries `{ id, level: 1|2|3|4|5|'ending', trigger, word, thai, example, category: 'vocab'|'photo'|'sample' }` matching Spec Section 8 (Level 2 entries with `category: 'photo'|'sample'` also drive the Evidence Book checklist — single source of truth).
  - `data/story.json`: Object/array of all 10 English transition cutscenes (`opening_1`, `opening_2`, `opening_3`, `level1_crash`, `level2_aftermath`, `level3_valley`, `level4_tree`, `level5_night`, `ending_dawn`, `ending_justice`), each `{ id, title, image, lines: [{ speaker, text }] }`.
  - `createVocabStore(vocabList)` in `src/vocab.js` → `{ getById(id), getByLevel(level), unlock(id), unlockLevel(level), getUnlocked(), isUnlocked(id), generateQuiz(count = 5, rng?), reset() }`.
  - `createGameState(vocabList)` in `src/gameState.js` → `{ getSnapshot(), startNewGame(), finishCalibration(), advanceCutscene(), finishLevel(levelNum, stats?), failLevel(reason), retryLevel(), setCalibration(data), finishQuiz(score), resetToTitle(), addElapsedSec(dt) }`.

- [ ] **Step 1: Write failing tests in `tests/vocab.test.js` and `tests/gameState.test.js`**

- `tests/vocab.test.js`:
  - Loads `data/vocab.json`: asserts exactly 35 unique `id`s, exact canonical words & Thai meanings across levels `1, 2 (5 photo + 5 sample), 3, 4, 5, ending (level 6)`, non-empty English `example`, zero Thai phonetic fields required.
  - Loads `data/story.json`: asserts exactly 10 cutscenes matching the 10 IDs, each with `image` under `assets/cutscenes/` and non-empty English `lines`.
  - Tests `unlock` deduplication and `generateQuiz(5, deterministicRng)` (Review Focus #3): returns 5 unique words, each with 4 distinct `choices` containing the exact correct Thai meaning, never duplicates choices, handles small pools safely, and `reset()` clears unlocked list.
- `tests/gameState.test.js`:
  - Verifies exact linear progression: `TITLE → CALIBRATION → CUTSCENE(opening_1..3, level1_crash) → LEVEL_1 → CUTSCENE(level2_aftermath) → LEVEL_2 → CUTSCENE(level3_valley) → LEVEL_3 → CUTSCENE(level4_tree) → LEVEL_4 → CUTSCENE(level5_night) → LEVEL_5 → CUTSCENE(ending_dawn, ending_justice) → ENDING_QUIZ → SUMMARY`.
  - Verifies `failLevel(reason) → FAIL_SCREEN → retryLevel()` restarts ONLY the current level without losing previously unlocked vocab or resetting `bulletsLeft` from earlier levels.
  - Verifies `resetToTitle()` / `startNewGame()` wipes prior elapsed time, bullets, quiz score, and unlocked vocab (Review Focus #3).

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/vocab.test.js tests/gameState.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Author `data/vocab.json`, `data/story.json`, `src/vocab.js`, and `src/gameState.js`**

Author all 35 canonical English/Thai vocab entries with teen-appropriate English examples, all 10 atmospheric English cutscene scripts faithfully translating the GDD story (`Art`, `Vikrom`, `Dech`, `Veridex Lab`), `src/vocab.js`, and `src/gameState.js`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/vocab.test.js tests/gameState.test.js`
Expected: All vocab, story, quiz, and state-machine tests PASS.

- [ ] **Step 5: Commit**

```bash
git add data/vocab.json data/story.json src/vocab.js src/gameState.js tests/vocab.test.js tests/gameState.test.js
git commit -m "feat: add 35-word vocab data, 10 English cutscenes, quiz generator, and game state machine"
```

---

### Task 5: Procedural Web Audio Synthesizer & Offline-Safe Speech (`src/audio.js`)

**Files:**
- Create: `src/audio.js`
- Test: `tests/audio.test.js`

**Interfaces:**
- Produces in `src/audio.js`:
  - `pickOfflineEnglishVoice(voices, isOnline = true)` → `SpeechSynthesisVoice | null` (pure function).
  - `createAudioEngine()` → `{ unlock(), setMuted(bool), isMuted(), playSfx(name), setBgm(trackName | null), setMaskBreathing(active), speakWord(text), stopSpeech() }`.
  - Supported SFX keys: `gunshot`, `emptyClick`, `shutter`, `monsterGrowl`, `pickupGood`, `hitBad`, `woodSnap`, `dwellComplete`, `levelClear`, `gameOver`, `quizCorrect`, `quizWrong`.
  - Supported BGM keys: `forestNight`, `battle`, `ending`, `null`.

- [ ] **Step 1: Write the failing test in `tests/audio.test.js`**

Test `pickOfflineEnglishVoice` (Review Focus #4):
- When `isOnline = false`, given `[Google US English (localService: false), Microsoft Zira Desktop (en-US, localService: true), Microsoft Pattara (th-TH, localService: true)]`, MUST pick `Microsoft Zira Desktop`.
- When `isOnline = false` and no `en-US` local voice exists, picks local `en-GB` (`localService: true`).
- When `isOnline = false` and only cloud voices or non-English voices exist, returns `null` (never picks a hanging cloud voice or Thai voice).
- When `isOnline = true`, prefers `en-US` local first, then `en-US` cloud, then any `en-*`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/audio.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/audio.js`**

Implement `pickOfflineEnglishVoice` and `createAudioEngine()` using Web Audio API (`AudioContext` lazily unlocked on `unlock()`): noise-burst gunshot, resonant click, crisp double-click camera shutter, low sawtooth-LFO monster growl, bandpass-filtered pink-noise breathing loop for Level 3 gas mask, bright chime for good fruit, low squelch for rotten hit, woody thud for shelter snap, harmonic fanfare for level clear, dark descending synth for game over, plus gentle ambient BGM pads (`forestNight`, `battle`, `ending`). Wrap `window.speechSynthesis` safely using `pickOfflineEnglishVoice`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/audio.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/audio.js tests/audio.test.js
git commit -m "feat: add procedural Web Audio SFX/BGM synthesizer and offline-safe speech"
```

---

### Task 6: App Shell, Shared UI Layer (Dwell Buttons, HUD + Camera PiP, Adaptive Vocab Cards, Pause/Evidence Book) & Non-Level Scenes

**Files:**
- Create: `index.html`
- Create: `styles.css`
- Create: `src/ui/dwellButton.js`
- Create: `src/ui/hud.js`
- Create: `src/ui/vocabCard.js`
- Create: `src/ui/evidenceBook.js`
- Create: `src/scenes/titleScene.js`
- Create: `src/scenes/calibrationScene.js`
- Create: `src/scenes/cutsceneScene.js`
- Create: `src/scenes/failScene.js`
- Create: `src/main.js`

**Interfaces:**
- Consumes: `createInputAdapter`, `TrackingEngine`, `createGameState`, `createVocabStore`, `createAudioEngine`, `data/vocab.json`, `data/story.json`.
- Produces:
  - `drawDwellButton(ctx, btn, dwellState)` in `src/ui/dwellButton.js` (canonical button object `{ id, x, y, w, h, label, sublabel?, variant? }`).
  - `drawHud(ctx, hudConfig, videoEl, trackingStatus, maskPrompt?)` in `src/ui/hud.js` (hearts, bullets, evidence counter, oxygen bar, energy bar, timer, top-right Pause button hitbox, styled bottom-right `200×112` mirrored camera PiP with optional Level 3 face-alignment ring, and glowing hand cursor).
  - `createVocabCardController()` in `src/ui/vocabCard.js` → `{ showToast(entry), showCentered(entry), showDeck(entries, onContinue), update(dt, input), draw(ctx), isBlocking(), getButtons() }`.
  - `createPauseOverlay()` in `src/ui/evidenceBook.js` → `{ open(), close(), isOpen(), setTab('menu'|'evidence'), update(input, ctxCallbacks), draw(ctx, state) }`.
  - Standard scene interface used by `src/main.js`: `{ enter(ctx), update(dt, input), draw(ctx), getButtons(), needsFace() }`.

- [ ] **Step 1: Create `index.html` and `styles.css`**

- `index.html`: Loads `styles.css`, single full-viewport `<canvas id="gameCanvas" width="1280" height="720">`, hidden `<video id="webcam" playsinline muted>`, and `<script type="module" src="./src/main.js">`. Zero admin/debug controls.
- `styles.css`: Local `@font-face` declarations pointing to `assets/fonts/`, dark midnight-blue backdrop (`#050a12`), crisp letterboxed 16:9 canvas centering, custom cursor styling.

- [ ] **Step 2: Implement UI modules (`src/ui/dwellButton.js`, `src/ui/hud.js`, `src/ui/vocabCard.js`, `src/ui/evidenceBook.js`)**

- Ensure `vocabCard.js` displays ONLY `word`, `thai`, and English `example` (no Thai phonetics) and triggers `audio.speakWord(entry.word)` automatically on display and on deck word selection.
- Ensure `evidenceBook.js` provides Resume, Audio Mute toggle, discreet Mouse/Keyboard fallback toggle, and Evidence Book tab listing collected Level 2 photos/samples and all unlocked vocabulary words grouped by level with replay pronunciation buttons.

- [ ] **Step 3: Implement `titleScene.js`, `calibrationScene.js`, `cutsceneScene.js`, `failScene.js`, and `src/main.js`**

- `titleScene.js`: Atmospheric title art (with graceful procedural fallback before AI images are added), explicit local-only camera privacy notice, `Start` button (clickable to unlock AudioContext + request webcam; if camera unavailable/denied, shows clear error panel offering `Play with Mouse & Keyboard`).
- `calibrationScene.js`: Live mirrored webcam with hand skeleton + nose dot; 3 interactive checks (`Open Palm`, `Pinch`, `Center Head & Nod Up/Down` recording `neutralNoseY`) → `Continue` dwell button.
- `cutsceneScene.js`: Full-screen cutscene illustration + translucent dark subtitle bar (`speaker` + English `text`) + 1s dwell-click `Next` button.
- `failScene.js`: Atmospheric defeat overlay showing exact fail reason + `Try Again` dwell-click button.
- `src/main.js`: Loads `vocab.json` & `story.json`, manages 60fps RAF loop, enables `FaceLandmarker` ONLY when `activeScene.needsFace()` is `true`, handles `Esc` / top-right `Pause` dwell-button, and wires placeholder hooks for Levels 1–5 & Ending (populated in Tasks 7–12).

- [ ] **Step 4: Run existing unit test suite & syntax-check all new ES modules**

Run: `node --test` and `node --check src/main.js src/ui/dwellButton.js src/ui/hud.js src/ui/vocabCard.js src/ui/evidenceBook.js src/scenes/titleScene.js src/scenes/calibrationScene.js src/scenes/cutsceneScene.js src/scenes/failScene.js`
Expected: Zero syntax errors, all existing tests PASS.

- [ ] **Step 5: Commit**

```bash
git add index.html styles.css src/main.js src/ui/ src/scenes/
git commit -m "feat: add app shell, HUD with camera PiP, adaptive vocab cards, Evidence Book, and core scenes"
```

---

### Task 7: Level 1 — Crash Site (Pure Logic + Scene)

**Files:**
- Create: `src/levels/level1Logic.js`
- Create: `src/scenes/level1Scene.js`
- Modify: `src/main.js` (register `level1Scene`)
- Test: `tests/level1.test.js`

**Interfaces:**
- Consumes: `InputFrame`, `audio`, `vocabCard`, `hud`, `dwellButton`.
- Produces:
  - `createLevel1State(rng?)` in `src/levels/level1Logic.js` → `{ update(dt, input), getSnapshot() }`.
  - Snapshot fields: `{ phase: 'tutorial'|'playing'|'won'|'lost', hearts: 3, bullets: 12, mutantHp: 5, maxMutantHp: 5, mutant: { state: 'hidden'|'emerging'|'telegraph'|'lunging'|'hit'|'dead', lane: 0|1|2, x, y, radius, progress }, failReason, events }`.

- [ ] **Step 1: Write the failing unit tests in `tests/level1.test.js`**

Assert:
1. Initial state has `hearts = 3`, `bullets = 12`, `mutantHp = 5`.
2. Firing while `aim` is inside mutant hitbox during `emerging`/`telegraph`/`lunging` decrements `bullets` by 1, decrements `mutantHp` by 1, transitions mutant to `'hit'` knockback, and emits `SFX: gunshot` + `SFX: monsterGrowl`.
3. Firing outside mutant hitbox decrements `bullets` by 1 without reducing `mutantHp`.
4. Unblocked lunge reaching completion decrements `hearts` by 1 and emits `SFX: hitBad`; 3 hits → `phase: 'lost'`, `failReason: 'Mauled by the mutant'`.
5. **Final-bullet kill race (Review Focus #5):** When `bullets === 1` and `mutantHp === 1`, a hit shot results in `bullets === 0`, `mutantHp === 0`, and `phase === 'won'` (NOT `'lost'`).
6. Firing the final bullet and missing while `mutantHp >= 1` results in `phase === 'lost'`, `failReason: 'Out of ammo'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/level1.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/levels/level1Logic.js`, `src/scenes/level1Scene.js`, and wire into `src/main.js`**

- `level1Scene.js`: Pre-level English tutorial banner (`Aim with index finger, fold thumb down to shoot` + `Ready` dwell button), atmospheric night road/bushes backdrop, stylized animated mutant beast emerging from left/center/right bushes with glowing eyes & lunge scale-up, crosshair, muzzle flash, red hit vignette + screen shake, and 5-word Level 1 vocab review deck upon victory (`flat tire`, `crash`, `mutant`, `monster`, `bullet`), passing remaining `bullets` into `gameState.finishLevel(1, { bulletsLeft })`.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/level1.test.js` and `node --check src/scenes/level1Scene.js`
Expected: PASS, zero syntax errors.

- [ ] **Step 5: Commit**

```bash
git add src/levels/level1Logic.js src/scenes/level1Scene.js src/main.js tests/level1.test.js
git commit -m "feat: implement Level 1 Crash Site logic, tests, and scene"
```

---

### Task 8: Level 2 — Evidence Hunt (Pure Logic + Scene)

**Files:**
- Create: `src/levels/level2Logic.js`
- Create: `src/scenes/level2Scene.js`
- Modify: `src/main.js` (register `level2Scene`)
- Test: `tests/level2.test.js`

**Interfaces:**
- Consumes: `InputFrame`, `audio`, `vocabCard`, `hud`, `dwellButton`.
- Produces:
  - `createLevel2State()` in `src/levels/level2Logic.js` → `{ update(dt, input), getSnapshot() }`.
  - Snapshot fields: `{ phase: 'tutorial'|'playing'|'won', lightPos: { x, y, locked }, bottlePos: { x, y, docked }, items: Array<{ id, kind: 'photo'|'sample', x, y, radius, discovered, collected }>, photoTargetId, photoHoldProgress, draggedSampleId, photosCount, samplesCount, events }`.

- [ ] **Step 1: Write the failing unit tests in `tests/level2.test.js`**

Assert:
1. Initializes 5 `photo` items (`toxic_waste_barrel`, `company_logo`, `dead_fish`, `polluted_water`, `footprint`) and 5 `sample` items (`claw`, `fang`, `scale`, `venom`, `blood_sample`) with pairwise center separation `>= 120px` (zero accidental overlap).
2. Moving `openPalm` within spotlight radius marks nearby items `discovered: true`, and `discovered` stays `true` after moving the flashlight away.
3. Pinching directly over a discovered `photo` item for `0.5s` marks it `collected`, increments `photosCount`, and emits `SFX: shutter` + `VOCAB: <id>` (never grabs a sample).
4. Pinching directly over a discovered `sample` item immediately sets `draggedSampleId` (`0s` hold, never triggers photo progress).
5. **2-hand drag-to-bottle:** While `draggedSampleId` is active and `handsCount === 2`, `lightPos.locked === true` and `bottlePos` follows `secondaryOpenPalm` (`docked: false`); releasing pinch within bottle snap radius collects the sample and emits `VOCAB: <id>`.
6. **1-hand / mouse fallback:** While pinching a photo or dragging a sample with `handsCount <= 1`, `lightPos.locked === true` (flashlight never dies mid-pinch) and `bottlePos.docked === true` at bottom-left; releasing sample over docked bottle collects it.
7. Collecting all 5 photos + 5 samples transitions `phase` to `'won'`; there is no fail state.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/level2.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/levels/level2Logic.js`, `src/scenes/level2Scene.js`, and wire into `src/main.js`**

- `level2Scene.js`: Pre-level English tutorial banner, dark forest-ground canvas masked with a warm radial flashlight cone + faint amber discovered glow on spotted evidence, distinct icons/badges for Photo hotspots (camera ring + 0.5s fill) vs Sample pickups (glass vial + drag trail), animated camera flash overlay, movable/docked specimen bottle, HUD `Photos X/5 · Samples Y/5`, and centered 3s vocab card per collected item.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/level2.test.js` and `node --check src/scenes/level2Scene.js`
Expected: PASS, zero syntax errors.

- [ ] **Step 5: Commit**

```bash
git add src/levels/level2Logic.js src/scenes/level2Scene.js src/main.js tests/level2.test.js
git commit -m "feat: implement Level 2 Evidence Hunt adaptive 2-hand/1-hand logic, tests, and scene"
```

---

### Task 9: Level 3 — Toxic Fog (Pure Logic + Scene)

**Files:**
- Create: `src/levels/level3Logic.js`
- Create: `src/scenes/level3Scene.js`
- Modify: `src/main.js` (register `level3Scene`)
- Test: `tests/level3.test.js`

**Interfaces:**
- Consumes: `InputFrame` (requires `needsFace() => true`), `audio`, `vocabCard`, `hud`, `dwellButton`.
- Produces:
  - `createLevel3State(rng?)` in `src/levels/level3Logic.js` → `{ update(dt, input), getSnapshot() }`.
  - Snapshot fields: `{ phase: 'tutorial'|'mask_warning'|'playing'|'won'|'lost', warningMessage, maskTimerLeft, maskProgress, maskOn, playerY, oxygen, invulnTimer, elapsedSec, timeLeftSec, dodgedCount, clouds, failReason, events }`.

- [ ] **Step 1: Write the failing unit tests in `tests/level3.test.js`**

Assert:
1. Enters `'mask_warning'` with `warningMessage === 'Warning! Toxic gas ahead. Put on your gas mask.'`, `maskTimerLeft === 5.0`, `maskOn === false`.
2. Failing to complete `gasMask.triggered` within `5.0s` transitions to `phase: 'lost'`.
3. Receiving `gasMask.triggered === true` sets `maskOn = true`, enters `'playing'`, emits `VOCAB: gas_mask`, and subsequent `gasMask.triggered` signals while `'playing'` do **NOT** turn `maskOn` off (mask locked ON during fog run).
4. Player vertical `playerY` tracks `input.noseY` smoothly within playfield bounds.
5. Colliding with a toxic smoke cloud subtracts `25` from `oxygen` (starting at `100`) and grants `1.0s` invulnerability so the same cloud does not hit repeatedly on adjacent frames; `oxygen <= 0` → `phase: 'lost'`.
6. Clouds passing behind player increment `dodgedCount`; reaching `dodgedCount >= 20` OR `elapsedSec >= 60` transitions to `phase: 'won'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/level3.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/levels/level3Logic.js`, `src/scenes/level3Scene.js`, and wire into `src/main.js`**

- `level3Scene.js`: `needsFace() => true`, pre-level English tutorial banner, bold warning prompt + 5s countdown + diegetic face-alignment guide on the bottom-right camera PiP, gas-mask visor frame & breathing audio loop once worn, scrolling parallax valley + swirling neon-green smoke clouds, HUD Oxygen bar + Timer + Dodged `X/20`, non-blocking mid-level vocab toasts (`gas mask`, `toxic gas`, `danger zone`), and 5-word Level 3 vocab deck on clear (`gas mask`, `toxic gas`, `breathe`, `warning`, `danger zone`).

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/level3.test.js` and `node --check src/scenes/level3Scene.js`
Expected: PASS, zero syntax errors.

- [ ] **Step 5: Commit**

```bash
git add src/levels/level3Logic.js src/scenes/level3Scene.js src/main.js tests/level3.test.js
git commit -m "feat: implement Level 3 Toxic Fog mask-lock and nose-dodge logic, tests, and scene"
```

---

### Task 10: Level 4 — Hungry (Pure Logic + Scene)

**Files:**
- Create: `src/levels/level4Logic.js`
- Create: `src/scenes/level4Scene.js`
- Modify: `src/main.js` (register `level4Scene`)
- Test: `tests/level4.test.js`

**Interfaces:**
- Consumes: `InputFrame`, `audio`, `vocabCard`, `hud`, `dwellButton`.
- Produces:
  - `createLevel4State(rng?)` in `src/levels/level4Logic.js` → `{ update(dt, input), getSnapshot() }`.
  - Snapshot fields: `{ phase: 'tutorial'|'playing'|'won'|'lost', basketX, goodCaught, targetGood: 10, rottenCaught, maxRotten: 3, hearts, fruits: Array<{ id, kind: 'fresh'|'ripe'|'rotten', x, y, vy, radius }>, failReason, events }`.

- [ ] **Step 1: Write the failing unit tests in `tests/level4.test.js`**

Assert:
1. Basket horizontal `basketX` tracks `input.openPalm.x` (clamped within canvas margins).
2. Catching a `'fresh'` or `'ripe'` fruit increments `goodCaught`, emits `SFX: pickupGood`, and emits non-blocking vocab events (`hungry` at level start, `fruit`/`fresh`/`ripe` on first catches, `rotten` on first rotten spawn/catch) so all 5 words unlock without pausing gameplay.
3. Catching 10 good fruits transitions to `phase: 'won'` and ensures all 5 Level 4 words (`fresh`, `rotten`, `ripe`, `hungry`, `fruit`) have emitted unlock events.
4. Catching a `'rotten'` fruit increments `rottenCaught`, decrements `hearts`, emits `SFX: hitBad`; 3 rotten fruits → `phase: 'lost'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/level4.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/levels/level4Logic.js`, `src/scenes/level4Scene.js`, and wire into `src/main.js`**

- `level4Scene.js`: Pre-level English tutorial banner, moonlit tree canopy backdrop, distinct juicy fresh/ripe fruits vs dark-spotted sickly-green rotten fruits with buzzing spore particles, woven hand-controlled basket, Energy bar (`X/10`) + 3 Hearts HUD, and non-blocking top vocab toasts (`vocabCard.showToast`).

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/level4.test.js` and `node --check src/scenes/level4Scene.js`
Expected: PASS, zero syntax errors.

- [ ] **Step 5: Commit**

```bash
git add src/levels/level4Logic.js src/scenes/level4Scene.js src/main.js tests/level4.test.js
git commit -m "feat: implement Level 4 Hungry fruit-catching logic, tests, and scene"
```

---

### Task 11: Level 5 — Shelter (Pure Logic + Scene)

**Files:**
- Create: `src/levels/level5Logic.js`
- Create: `src/scenes/level5Scene.js`
- Modify: `src/main.js` (register `level5Scene`)
- Test: `tests/level5.test.js`

**Interfaces:**
- Consumes: `InputFrame`, `audio`, `vocabCard`, `hud`, `dwellButton`.
- Produces:
  - `createLevel5State()` in `src/levels/level5Logic.js` → `{ update(dt, input), getSnapshot() }`.
  - Snapshot fields: `{ phase: 'tutorial'|'playing'|'won'|'lost', buildStep: 'frame'|'roof'|'tie'|'done', timeLeftSec, totalSec: 90, fogProgress, slots, items, draggedItemId, feedbackMessage, failReason, events }`.

- [ ] **Step 1: Write the failing unit tests in `tests/level5.test.js`**

Assert:
1. Initializes `timeLeftSec = 90`, `buildStep = 'frame'`, 6 slots (3 `frame`: 2 `large_branch` + 1 `small_branch`; 2 `roof`: 2 `leaf`; 1 `tie`: 1 `rope`), and 6 matching draggable materials on the forest floor.
2. Pinching and dropping a `leaf` or `rope` during `buildStep === 'frame'` rejects the placement (material returns to floor, `feedbackMessage` guides player to build the frame first).
3. Completing all 3 `frame` slots advances `buildStep` to `'roof'` and emits `VOCAB: branch`; completing 2 `roof` slots advances to `'tie'` and emits `VOCAB: leaf`; placing `rope` completes the shelter, transitions to `phase: 'won'`, and unlocks `rope`, `shelter`, and `rest`.
4. Letting `timeLeftSec` reach `0` before completion transitions to `phase: 'lost'`, `failReason: 'Toxic fog reached you'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/level5.test.js`
Expected: FAIL (`ERR_MODULE_NOT_FOUND`).

- [ ] **Step 3: Implement `src/levels/level5Logic.js`, `src/scenes/level5Scene.js`, and wire into `src/main.js`**

- `level5Scene.js`: Pre-level English tutorial banner, moonlit forest clearing backdrop with creeping neon-green fog closing in around screen edges as 90s counts down, highlighted active-phase blueprint silhouettes (Frame → Roof → Tie), pinch-draggable branches/leaves/rope with snap glow + `woodSnap` SFX, and non-blocking top vocab toasts.

- [ ] **Step 4: Run tests to verify pass**

Run: `node --test tests/level5.test.js` and `node --check src/scenes/level5Scene.js`
Expected: PASS, zero syntax errors.

- [ ] **Step 5: Commit**

```bash
git add src/levels/level5Logic.js src/scenes/level5Scene.js src/main.js tests/level5.test.js
git commit -m "feat: implement Level 5 Shelter drag-and-build logic, tests, and scene"
```

---

### Task 12: Ending Scene (Vocab Deck, 5-Question Quiz, Summary), AI Art Assets (17 Images) & End-to-End Verification

**Files:**
- Create: `src/scenes/endingScene.js`
- Create: `assets/cutscenes/*.png` (10 cohesive AI-generated illustrations)
- Create: `assets/backgrounds/*.png` (7 cohesive AI-generated backgrounds)
- Modify: `src/main.js` (register `endingScene` + image preloader with fallback)

**Interfaces:**
- Consumes: `gameState`, `vocabStore`, `audio`, `vocabCard`, `evidenceBook`, `dwellButton`, `assets/cutscenes/*.png`, `assets/backgrounds/*.png`.
- Produces: Complete playable ending flow: Ending 5-word vocab deck (`police`, `evidence`, `arrest`, `expose`, `justice`) → 5-question multiple-choice quiz (English word + replay audio button → 4 Thai meaning dwell buttons with instant feedback) → Final Summary (Total Play Time, Bullets Remaining, Quiz Score `X/5`, Words Learned `35/35`, `Evidence Book` button, `Play Again` button).

- [ ] **Step 1: Implement `src/scenes/endingScene.js` and wire into `src/main.js`**

Implement the 3 ending sub-stages (`ending_vocab_deck` → `quiz` → `summary`) with 1s dwell-click support and clean `Play Again` session reset. Add lightweight asset preloader in `src/main.js` that loads all cutscene and background PNGs gracefully (falling back to atmospheric Canvas gradients if any image fails).

- [ ] **Step 2: Generate all 10 cutscene illustrations and 7 level backgrounds via `image-generator`**

Generate all 17 16:9 images in one consistent dark atmospheric graphic-novel aesthetic (midnight-blue forest, neon-green toxic mist, warm amber lighting, no embedded text) and save to exact paths in `assets/cutscenes/` and `assets/backgrounds/` matching Spec Section 9 and `data/story.json`.

- [ ] **Step 3: Run full automated test suite**

Run: `node --test`
Expected: Every test file (`server`, `gestures`, `inputAdapter`, `vocab`, `gameState`, `audio`, `level1`..`level5`) PASSES with 0 failures.

- [ ] **Step 4: Start local static server and verify live in browser**

Run `scripts/serve.mjs` and inspect `http://localhost:8080` (`index.html`) and `http://localhost:8080/gesture-test.html` in the built-in browser subagent (using Mouse/Keyboard fallback path to verify every screen from Title → Cutscenes → Levels 1–5 → Quiz → Summary, zero console errors, zero 404s, local MediaPipe/fonts/images loaded strictly from `localhost`).

- [ ] **Step 5: Final commit**

```bash
git add src/scenes/endingScene.js src/main.js assets/cutscenes/ assets/backgrounds/
git commit -m "feat: add Ending quiz/summary, AI-generated cutscene & background art, and verify E2E"
```
