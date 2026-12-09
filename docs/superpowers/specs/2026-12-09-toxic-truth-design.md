# Toxic Truth — Design Specification

**Date:** 2026-12-09  
**Source GDD:** `c:\Users\iconc\Downloads\Toxic Truth — เนื้อเรื่องและการออกแบบเกม.md`  
**Status:** Draft (pending user approval)

---

## 1. Intent & Why

**Toxic Truth** is a single-player browser survival-adventure and English vocabulary game controlled entirely by webcam hand and face gestures via MediaPipe Tasks Vision. Targeted at students and teenagers (for a school MEP computer project, competition submission, and public portfolio), the player steps into the shoes of **Art**, a field researcher betrayed by his own company (**Veridex Lab**) after witnessing illegal toxic waste dumping. Across 5 distinct gesture-driven levels, Art must survive one night in a contaminated forest, gather 10 pieces of evidence, learn 35 English vocabulary words, and expose the company to the police.

### Why These Design Choices Matter
- **Dual-use delivery (Offline + Public Static Web):** The game will be recorded and demonstrated locally on a Windows laptop (potentially without reliable internet at school or competition venues) **and** hosted publicly as a static website (e.g., GitHub Pages) for portfolio sharing. Therefore, it must have **zero runtime CDN dependencies** and **zero backend**.
- **Authentic game experience:** For competition Q&A, the creator will scrub through recorded gameplay video rather than using live cheat shortcuts. The main game (`index.html`) must therefore feel like a genuine, polished, linear game with **no admin panels, no level-skip buttons, and no debug chrome**.
- **English-immersion MEP experience:** Everything in the game (story cutscenes, UI, HUD, tutorials, quiz prompts) is in **English**, except the **Thai translations** of the 35 vocabulary words being taught.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Reliable real-world webcam controls:** All 10 hand/face gestures from the GDD work smoothly on a standard laptop webcam with scale normalization, frame smoothing, hysteresis (release-before-refire), and ergonomic solutions for known MediaPipe occlusion/one-hand traps.
2. **100% offline & static-host ready:** Vendored `@mediapipe/tasks-vision` (JS bundle, WASM binaries, `hand_landmarker.task`, `face_landmarker.task`), locally bundled fonts, AI-generated local images, and procedural Web Audio SFX/BGM. Double-click `start-game.bat` launches locally; uploading the folder directly hosts on GitHub Pages.
3. **Complete 5-level narrative & learning loop:** Opening cutscenes (1–3), Camera Calibration, Levels 1–5 with pre/post cutscenes, 35 vocabulary words with `en-US` Web Speech pronunciation, Evidence Book, 5-question ending quiz, and final summary screen.
4. **Cohesive hybrid presentation:** AI-generated dark atmospheric illustrations for cutscenes and level backgrounds paired with stylized Canvas 2D interactive game rendering (lighting, particles, animations) and synthesized Web Audio soundscape.
5. **High code quality & testability:** Clean separation of pure game/gesture logic from DOM/Canvas/MediaPipe adapters so core logic is verified via automated unit tests (`node --test`).

### Non-Goals
- Multiplayer, user accounts, leaderboards, or cloud persistence.
- Mobile / touch-screen support (target is desktop Chrome/Edge with webcam).
- Admin menus, level-select menus, or cutscene skip buttons inside `index.html`.
- Downloading or licensing external third-party MP3/WAV audio tracks.

### Anti-Goals (Failure Modes to Prevent)
- **Broken offline demo:** Failing to load MediaPipe WASM/models or fonts when Wi-Fi is off.
- **Unplayable gesture conflicts:** Level 2 flashlight turning off the instant a single-handed player pinches to take a photo; Level 3 gas-mask check breaking when both hands occlude Face Landmarker's nose landmark; Level 1 crosshair jerking off target while folding the thumb to shoot.
- **Disrupted action pacing:** Full-screen blocking vocab popups freezing or unfairly damaging the player mid-fall (Level 4) or eating into a 90-second timer (Level 5).
- **UI clutter / immersion breaks:** Exposing developer sliders, debug overlays, or cheat buttons on the player-facing game screens.

---

## 3. Constraints & Environment

- **Target Runtime:** Desktop Google Chrome or Microsoft Edge (Windows / macOS / Linux) via `http://localhost:<port>` or `https://` static host (required by browser `getUserMedia` and ES Modules).
- **Privacy Guarantee:** Camera frames are processed strictly in-browser; nothing is recorded, saved, or uploaded. Displayed clearly on the Title Screen before requesting camera permission.
- **Language Rule (User Decision):**
  - **100% English:** Title screen, privacy notice, camera calibration instructions, all cutscenes (characters: `Art`, `Vikrom`, `Dech`; company: `Veridex Lab`), tutorial banners, HUD labels, pause menu, Evidence Book UI, fail screen, quiz prompts, and summary screen.
  - **Thai only for vocabulary translations:** Each of the 35 vocabulary words displays its Thai meaning (`thai`) on vocab cards, Evidence Book entries, and ending quiz answer options. *(Engineering call: Omit Thai phonetic spelling and Thai example-sentence translations from the UI so the presentation stays strictly English except for the word's Thai translation; `data/vocab.json` may omit or leave them unused.)*
- **Local Development Toolchain (User Decision):**
  - Install **Node.js (LTS)** and **Git** via `winget` (performed during implementation setup after spec approval) to enable `node --test` TDD, local static serving, and atomic Git commits.
  - Include a zero-dependency Windows launcher (`start-game.bat` + `scripts/serve.mjs` or PowerShell fallback) so the finished game can be launched offline by double-clicking on any Windows machine.

---

## 4. Architecture Approaches

### Approaches Considered

| Approach | Description | Trade-offs |
| --- | --- | --- |
| **A. Zero-Build Pure ES Modules + Local Vendored MediaPipe + Pure Logic/Adapter Split (Chosen)** | Native browser `<script type="module">` matching the GDD file tree (`index.html`, `src/`, `data/`, `assets/`, `vendor/mediapipe/`). Pure logic modules (gestures, state machine, level rules, vocab, quiz) have zero DOM imports and are unit-tested with `node --test`. `FaceLandmarker` runs only on screens that need it (Calibration, Level 3, Gesture Test page). | **+** Exact match with GDD, zero build step, effortless GitHub Pages + offline deployment, readable source code for judges, fast unit testing.<br>**-** Must vendor MediaPipe ESM/WASM/`.task` files once into `vendor/mediapipe/` and use explicit relative `.js` import paths. |
| **B. Vite + npm Build Pipeline** | Install `@mediapipe/tasks-vision` via npm and bundle with Vite (`dist/`). | **+** Bare module imports and HMR.<br>**-** Adds `node_modules` and build step beyond GDD scope; offline distribution still requires bundling WASM/`.task` assets manually and serving `dist/`. |
| **C. Pure ES Modules + MediaPipe in Web Worker (`OffscreenCanvas`)** | Move MediaPipe inference to a dedicated background worker thread. | **+** Slightly isolates ML latency on very low-end CPUs.<br>**-** High complexity, WASM/WebGL worker quirks across browser versions, harder to debug; selective model execution + capped inference rate in Approach A already achieves smooth 60fps. |

### Chosen Architecture: Approach A
Selected by the user for simplicity, GDD alignment, full offline portability, readability, and clean TDD support.

---

## 5. System Architecture & Directory Structure

```text
ToxicTruth/
├─ index.html                     # Genuine game entry point (no debug/admin UI)
├─ gesture-test.html              # Standalone dev/calibration bench (unlinked from index.html)
├─ start-game.bat                 # Double-click offline Windows launcher (opens localhost in Chrome/Edge)
├─ GDD.md                         # Reference copy of original GDD (optional/reference)
├─ docs/
│  └─ superpowers/
│     └─ specs/
│        └─ 2026-12-09-toxic-truth-design.md
├─ scripts/
│  ├─ serve.mjs                   # Lightweight static HTTP server with proper MIME types (.mjs, .wasm, .task)
│  └─ fetch-mediapipe.mjs         # Reproducible script to vendor MediaPipe JS, WASM, and .task models
├─ vendor/
│  └─ mediapipe/                  # Offline-vendored @mediapipe/tasks-vision bundle, wasm/, hand_landmarker.task, face_landmarker.task
├─ data/
│  ├─ vocab.json                  # Single source of truth for all 35 vocabulary entries
│  └─ story.json                  # All English cutscene scripts, speaker names, and background image keys
├─ assets/
│  ├─ fonts/                      # Bundled local WOFF2 fonts (English display/body + Noto Sans Thai for Thai meanings)
│  ├─ cutscenes/                  # AI-generated illustrated cutscene PNGs (10 scenes)
│  └─ backgrounds/                # AI-generated level/location background PNGs (7 scenes)
├─ src/
│  ├─ main.js                     # Bootstrap, RAF loop (60fps render + adaptive ML tick), screen router
│  ├─ gameState.js                # Pure finite state machine & session stats (time, bullets, unlocked vocab, evidence)
│  ├─ tracking.js                 # Webcam capture, mirrored coordinate normalization, selective Hand/Face Landmarker wrapper
│  ├─ gestures.js                 # Pure math + stateful detectors for all 10 gestures (normalized, smoothed, hysteresis)
│  ├─ inputAdapter.js             # Unifies webcam gestures OR mouse/keyboard fallback into one InputFrame contract
│  ├─ audio.js                    # Procedural Web Audio API SFX & BGM synthesizer + Web Speech API (en-US) wrapper
│  ├─ vocab.js                    # Pure vocab registry, unlock rules, and 5-question quiz generator/evaluator
│  ├─ levels/                     # Pure simulation/state rules per level (unit-testable in Node)
│  │  ├─ level1Logic.js
│  │  ├─ level2Logic.js
│  │  ├─ level3Logic.js
│  │  ├─ level4Logic.js
│  │  └─ level5Logic.js
│  ├─ scenes/                     # Canvas 2D renderers + scene controllers wiring InputFrame → Logic → Audio/UI
│  │  ├─ titleScene.js
│  │  ├─ calibrationScene.js
│  │  ├─ cutsceneScene.js
│  │  ├─ level1Scene.js
│  │  ├─ level2Scene.js
│  │  ├─ level3Scene.js
│  │  ├─ level4Scene.js
│  │  ├─ level5Scene.js
│  │  └─ endingScene.js
│  └─ ui/
│     ├─ hud.js                   # Hearts, bullets, evidence counter, oxygen bar, energy bar, countdown timers
│     ├─ vocabCard.js             # Adaptive vocab presentation (top toast, 3s centered card, 5-word level-clear deck)
│     ├─ evidenceBook.js          # Pause-accessible Evidence Book & settings overlay (Mute, Mouse/Keyboard fallback)
│     └─ dwellButton.js           # Reusable Canvas/DOM dwell-click button with 1.0s radial ring + mouse click support
└─ tests/                         # Node built-in test runner (`node --test`) unit tests
   ├─ gestures.test.js
   ├─ gameState.test.js
   ├─ vocab.test.js
   ├─ level1.test.js
   ├─ level2.test.js
   ├─ level3.test.js
   ├─ level4.test.js
   └─ level5.test.js
```

### Pure Logic / Adapter Boundary
- `src/gestures.js`, `src/gameState.js`, `src/vocab.js`, and `src/levels/level[1-5]Logic.js` **never import DOM, Canvas, `window`, or MediaPipe**. They accept plain objects (`landmarks`, `InputFrame`, `dt`, `rng`) and return deterministic state transitions and event arrays (e.g., `{ type: 'SFX', id: 'shoot' }`, `{ type: 'VOCAB', id: 'claw' }`).
- `src/scenes/*` translate events into Canvas rendering, Web Audio playback, and Vocab Card UI updates.
- Logical Canvas resolution is fixed at **1280×720** (`16:9`) scaled crisply with aspect-ratio preservation to fill any desktop browser window.
- **Gameplay Camera PiP (per GDD):** During all gameplay scenes (`Levels 1–5`), a compact mirrored live camera preview (`~200×112` logical px, styled as a diegetic field-camcorder inset in the **bottom-right corner** — no debug numbers or sliders) shows the player's hands/face with subtle cursor/landmark feedback so players stay comfortably inside the webcam frame. During Level 3's 5-second gas-mask prompt, a clear diegetic lower-face alignment indicator guides both palms into position.

---

## 6. Camera Tracking & Gesture Engine (`src/tracking.js`, `src/gestures.js`, `src/inputAdapter.js`)

### Tracking Configuration & Performance
- **Models (vendored locally in `vendor/mediapipe/`):**
  - `HandLandmarker`: `numHands: 2`, `runningMode: 'VIDEO'`, `delegate: 'GPU'` (with automatic CPU fallback if WebGL delegate fails).
  - `FaceLandmarker`: `runningMode: 'VIDEO'`, `outputFaceBlendshapes: false` (landmarks only for speed).
- **Selective Model Execution (Engineering Call):**
  - `HandLandmarker` runs on all camera-active screens.
  - `FaceLandmarker` runs **only** during `CALIBRATION`, `LEVEL_3`, and `gesture-test.html`, cutting ML overhead nearly in half during Levels 1, 2, 4, 5, and Cutscenes.
- **Coordinate System:** Webcam feed is horizontally mirrored (`x = 1 - rawX`, `y = rawY`) before entering `gestures.js` so the player's left hand always maps to the left side of the screen.
- **Shared Signal Processing Rules:**
  1. **Scale normalization:** Every hand landmark distance is divided by `handScale = max(dist(lm[0], lm[9]), 0.02)` (wrist to middle finger MCP) so gestures work equally well near or far from the webcam.
  2. **Smoothing:** 4-frame moving average (configurable 3–5 frames) on cursor, palm center, and nose tip coordinates.
  3. **Hysteresis & Release-Before-Refire:** Every discrete trigger (`shoot`, `pinch`, `gasMask`, `dwellClick`) uses separate enter and exit thresholds and will not fire again until released.

### All 10 Gesture Specifications

| # | Gesture | Used In | Detection Rule & Ergonomic Safeguards |
| --- | --- | --- | --- |
| 1 | **Aim** | Level 1 | Smoothed index fingertip (`lm[8]`) mapped to 1280×720 canvas. When thumb begins folding toward trigger zone, aim position applies brief **120ms aim-freeze/heavy damping** *(engineering call)* so trigger pull does not jerk crosshair off the mutant. |
| 2 | **Shoot** | Level 1 | Finger-gun posture (index finger extended; ring & pinky curled) + normalized `dist(lm[4], lm[5])` drops below `0.55` (`shootEnter`) → fires 1 bullet. Must rise above `0.72` (`shootExit`) before next shot. |
| 3 | **Flashlight** | Level 2 | Open palm (5 fingers extended); smoothed palm center (`lm[9]`) controls spotlight center. Any evidence/sample illuminated inside the cone enters a **discovered soft-glow state** so moving the flashlight hand slightly aside never hides an already-found item back into pitch darkness *(engineering call)*. |
| 4 | **Photo (Pinch Hold)** | Level 2 | Distinct **Photo-only hotspots** (5 targets, camera badge on hover). Pinching (`dist(lm[4], lm[8]) < 0.38` enter, `> 0.52` exit) **directly over a discovered Photo target** and holding **0.5s** snaps the photo + camera flash + shutter SFX. Never triggers when pinching over a Sample item or empty space *(engineering call)*. |
| 5 | **Drag Sample to Bottle** | Level 2 | Distinct **Sample-only pickups** (5 items, vial badge on hover). Pinching **directly over a discovered Sample item** grabs it immediately (0s hold, zero collision with Photo). **Adaptive 2-Hand / 1-Hand Mode (User Decision + Engineering Call):**<br>• **2 hands visible:** Before grabbing, Hand A's open palm shines the flashlight. The moment Hand B pinches a Sample, the **spotlight freezes gently over the play area** and Hand A's open palm visually becomes the **movable Sample Bottle** (positioned comfortably to the side, preventing hand overlap/occlusion). Dragging the sample to Hand A's bottle and releasing pinch (`dist < bottleSnapRadius`) collects it.<br>• **1 hand visible (or mouse fallback):** While pinching a Photo target or dragging a Sample, the **spotlight stays anchored** on the last lit spot (never goes dark mid-pinch), and a **docked Sample Bottle** sits in the bottom-left corner to receive dragged samples seamlessly. |
| 6 | **Gas Mask (Put On / Remove)** | Level 3 (Put On); Gesture Lab / Post-Fog (Remove) | **Face-Zone Caching (Engineering Call):** Whenever a valid face is detected, cache nose tip (`Face lm[1]`) and face bounding radius for **2.5s** so MediaPipe losing the face when hands cover nose/mouth never breaks the gesture. Holding **both** palm centers (`lm[9]`) inside the cached lower-face zone for **1.0s** activates the mask.<br>• **Level 3 Lock-In (User Decision):** Once put on in Level 3, the mask **stays locked ON** for the rest of the fog run so players cannot accidentally remove it mid-dodge. Repeat-to-remove works in `gesture-test.html` and as an optional relief cue when exiting the fog. |
| 7 | **Nose Dodge** | Level 3 | Vertical position of `Face lm[1]` mapped relative to the player's **calibrated neutral head Y** (`neutralY ± 0.12` normalized camera height, clamped `[0, 1]`) → maps comfortably to vertical playfield height without forcing players to stand up or crouch below the desk. |
| 8 | **Palm Basket** | Level 4 | Open/relaxed palm horizontal center (`lm[9].x`) maps directly to basket X position along the bottom lane. |
| 9 | **Shelter Drag** | Level 5 | Pinch (`< 0.38` enter / `> 0.52` release hysteresis) grabs material on ground; releasing within snap radius of the currently active silhouette slot snaps it into place (strict build order: Frame → Roof → Rope). |
| 10 | **Dwell-Click** | All menus, Cutscenes, Quiz, Pause | Smoothed index tip (`lm[8]`) stays inside button bounds for **1.0s** (with 150ms tracking-blip grace buffer) → fills visible radial ring around cursor/button and activates on 100%. Requires leaving hitbox or cooldown before re-triggering. |

### Discreet Mouse & Keyboard Fallback (`src/inputAdapter.js`)
- Accessible **only** via: (a) automatic prompt on Title Screen if no webcam is found / permission denied, (b) discreet toggle inside the Pause menu, and (c) toggle on `gesture-test.html`.
- Mapping: Mouse cursor = aim / flashlight / basket / drag pointer; Left-click = shoot / pinch-hold / click buttons; Hold `M` for 1.0s = gas mask; Mouse Y or `W`/`S`/Arrow Up-Down = nose dodge; Sample bottle docks automatically in bottom-left when using mouse.

---

## 7. Story Flow, Levels & Gameplay Specifications

### Cutscene Structure (10 Transition Cutscenes Total)
Per the GDD's 10-illustration narrative budget, each inter-level cutscene serves as the single story bridge between the previous level's outcome and the next level's setup (no redundant separate post-level cutscenes):
- **3 Opening Cutscenes:** `opening_1` → `opening_2` → `opening_3`
- **5 Level-Intro / Bridge Cutscenes:** `level1_crash` (before L1), `level2_aftermath` (after L1 / before L2), `level3_valley` (after L2 / before L3), `level4_tree` (after L3 / before L4), `level5_night` (after L4 / before L5)
- **2 Ending Cutscenes:** `ending_dawn` (after L5) → `ending_justice` (police station resolution)

Each entry in `data/story.json` contains `{ id, title, image, lines: [{ speaker, text }] }` where `speaker` is `"Narrator"`, `"Art"`, `"Vikrom"`, or `"Dech"` (rendered in a clean subtitle box with `Next` dwell-click advancing through lines/panels).

### Complete Game Progression (Linear)
1. **Title Screen:** `Toxic Truth` logo, dark forest atmosphere, privacy notice, `Start` button (initializes Web Audio + requests webcam).
2. **Camera Calibration Screen:** Live mirrored camera feed with hand landmarks + nose dot. Guides player through 3 quick checks: **Open Palm**, **Pinch**, and **Center Head & Nod Up/Down** (captures `neutralNoseY` for Level 3). Completing checks enables `Continue` (dwell-click).
3. **Opening Cutscenes (1–3):**
   - `opening_1` — *What He Shouldn't Have Seen*: Art (3-year field researcher at Veridex Lab) follows a late-night company truck to the protected forest and sees workers dumping branded chemical barrels into the stream.
   - `opening_2` — *Caught*: Dech (the director's right-hand man) spots Art and phones Director Vikrom, who decides on a quieter way to silence him.
   - `opening_3` — *The Trap Mission*: Vikrom warmly assigns Art an urgent solo nighttime sampling trip to that forest. Before departure, Dech secretly slashes Art's tire.
4. **Level 1 — Crash Site**
   - *Bridge Cutscene (`level1_crash`):* 9:00 PM on the dirt forest road. Front tire blows; car flips. Art crawls out with no signal, grabbing 4 working items: **Pistol (12 bullets)**, **Flashlight**, **Sample Kit w/ Camera**, and **Gas Mask**. He sees knife marks on the tire — then hears a growl from the bushes.
   - *Tutorial Banner (English):* Aim with index finger, fold thumb down to shoot.
   - *Gameplay:* Mutant beast emerges from left/center/right bushes, pauses with an attack telegraph, then lunges toward the screen. Mutant has **5 HP**; player starts with **12 bullets** and **3 hearts**. Shooting the mutant reduces 1 HP and knocks it back into the bushes. Missing wastes a bullet; failing to stop a lunge deals 1 heart damage + brief screen shake/red flash.
   - *Win:* Mutant HP reaches 0 → Level 1 5-word vocab deck → `level2_aftermath` cutscene.
   - *Lose:* 3 hits taken (0 hearts) OR 0 bullets remaining while mutant HP > 0 → Fail Screen (`Try Again`).
   - *Vocab Unlocked (5 words on level clear):* `flat tire`, `crash`, `mutant`, `monster`, `bullet`.
5. **Level 2 — Evidence Hunt**
   - *Bridge Cutscene (`level2_aftermath`):* Looking at the fallen mutant, Art realizes its body and the forest around him prove Veridex Lab's crime. He resolves not to flee empty-handed — he will collect 5 photos and 5 physical samples to convince the police.
   - *Tutorial Banner (English):* Open palm to shine flashlight; pinch 0.5s over glowing targets to photograph; pinch samples and drag into the bottle (2-hand or 1-hand supported).
   - *Gameplay:* Pitch-dark forest floor and mutant carcass visible inside the warm radial flashlight cone (plus soft discovered glow once illuminated). 5 Photo targets (`toxic waste barrel`, `company logo`, `dead fish`, `polluted water`, `footprint`) and 5 Sample pickups (`claw`, `fang`, `scale`, `venom`, `blood sample`) are spatially separated across the scene to prevent accidental overlap. Can be collected in any order; collected items display a subtle checkmark. HUD displays `Photos X/5 · Samples Y/5`.
   - *Win:* 5/5 photos AND 5/5 samples collected → `level3_valley` cutscene.
   - *Lose:* None (exploration level; cannot exit until complete).
   - *Vocab Unlocked (10 words — 3s centered vocab card immediately on each photo/sample):* `toxic waste barrel`, `company logo`, `dead fish`, `polluted water`, `footprint`, `claw`, `fang`, `scale`, `venom`, `blood sample`.
6. **Level 3 — Toxic Fog**
   - *Bridge Cutscene (`level3_valley`):* Art's path out leads through a valley choked with neon-green chemical fog from leaking barrels.
   - *Tutorial Banner (English):* Cover nose & mouth with both hands for 1s to put on gas mask; move head up and down to dodge toxic smoke clouds.
   - *Gameplay:* Starts with bold warning `"Warning! Toxic gas ahead. Put on your gas mask."` and a **5-second countdown** (with diegetic alignment ring on the camera PiP) to put on the mask before lethal exposure. Once masked (locked ON for the run, showing subtle gas-mask visor frame + breathing audio), side-scrolling neon toxic smoke clouds drift right-to-left across vertical lanes. Player moves Art vertically via calibrated head movement. HUD shows Oxygen bar (`100%`), Time remaining (`60s`), and Clouds Dodged (`X/20`). Hitting a cloud subtracts `25%` oxygen and grants `1.0s` invulnerability frames.
   - *Win:* Survive **60 seconds** OR dodge **20 smoke clouds** (whichever comes first) → Level 3 5-word vocab deck → `level4_tree` cutscene.
   - *Lose:* Oxygen drops to `0%` OR player enters fog without mask for `> 5s` → Fail Screen (`Try Again`).
   - *Vocab Unlocked (5 words — non-blocking cue on mask/fog + full 5-word deck on clear):* `gas mask`, `toxic gas`, `breathe`, `warning`, `danger zone`.
7. **Level 4 — Hungry**
   - *Bridge Cutscene (`level4_tree`):* Hours into the night, Art is exhausted and starving. He finds a fruit tree, but toxic soil has rotted half the fruit with dark blotches.
   - *Tutorial Banner (English):* Open your palm horizontally to slide the basket and catch only fresh fruit. Avoid rotten dark-spotted fruit!
   - *Gameplay:* Fruits drop from the upper canopy at gradually increasing speed: vibrant **fresh/ripe fruits** vs **rotten fruits** (dark spots, sickly green glow, tiny buzzing particles). HUD shows Energy bar (`0/10`) and Hearts (`3/3`).
   - *Win:* Catch **10 good fruits** → `level5_night` cutscene.
   - *Lose:* Catch **3 rotten fruits** → Fail Screen (`Try Again`).
   - *Vocab Unlocked (5 words — 3s non-blocking top toast as player encounters states/first fruits, ensuring all 5 unlock by level clear):* `fresh`, `rotten`, `ripe`, `hungry`, `fruit`.
8. **Level 5 — Shelter**
   - *Bridge Cutscene (`level5_night`):* Nearly 3:00 AM. Too weak to walk further, Art must build a shelter from branches, leaves, and rope before another wave of toxic fog rolls in.
   - *Tutorial Banner (English):* Pinch materials on the ground and drag them into the glowing blueprint slots in order: Frame → Roof → Tie with Rope.
   - *Gameplay:* **90-second countdown timer** with creeping neon fog closing in from the edges. Materials sit scattered on the forest floor. Blueprint silhouettes highlight ONLY the active build phase *(engineering call for exact piece count — 6 placements total)*:
     - Phase 1 (Frame): 2 Large Branches + 1 Small Cross-Branch (3 slots)
     - Phase 2 (Roof): 2 Leaf Bundles (2 slots)
     - Phase 3 (Tie): 1 Rope Coil (1 slot)
     Snapping each piece plays a wood/leaf/rope sound and animates the shelter taking shape.
   - *Win:* All 6 slots completed within 90 seconds → `ending_dawn` cutscene.
   - *Lose:* 90-second timer expires → Fail Screen (`Try Again`).
   - *Vocab Unlocked (5 words — 3s non-blocking top toast on placing branch, leaf, rope, completing shelter + rest):* `shelter`, `branch`, `leaf`, `rope`, `rest`.
9. **Ending — Justice, Quiz & Summary**
   - *Ending Cutscenes (`ending_dawn` → `ending_justice`):* Dawn breaks over the forest; Art walks into town and hands all photos & samples to the police. Lab results confirm Veridex Lab's guilt; Vikrom and Dech are arrested, the company is prosecuted, and the forest begins recovering.
   - *Ending Vocab Deck (5 words):* `police`, `evidence`, `arrest`, `expose`, `justice`.
   - *Final Vocabulary Quiz (5 Questions):* Randomly selects 5 distinct words from the 35 collected words (1 question at a time). Shows the **English word** + audio replay button; displays 4 **Thai meaning** choices (1 correct + 3 distractors from other entries in `vocab.json`). Player selects via 1s dwell-click (or mouse fallback) with immediate visual/audio feedback.
   - *Final Summary Screen:* Shows **Total Play Time**, **Bullets Remaining** (from Level 1), **Quiz Score (X/5)**, total **Words Learned (35/35)**, a button to browse the full **Evidence Book**, and a **`Play Again`** button that resets session state cleanly.

---

## 8. Vocabulary Data Contract (`data/vocab.json`)

All 35 words live in `data/vocab.json` so content can be edited without modifying game code:

```json
{
  "id": "toxic_waste_barrel",
  "level": 2,
  "trigger": "photo",
  "word": "toxic waste barrel",
  "thai": "ถังขยะสารพิษ",
  "example": "The company dumped toxic waste barrels in the river.",
  "category": "photo"
}
```

### Canonical 35 Vocabulary Entries (Self-Contained)

| Stage | Trigger | Word — Thai Meaning |
| --- | --- | --- |
| Level 1 | Level clear | `flat tire` (ยางแบน), `crash` (ชน/คว่ำ), `mutant` (สิ่งกลายพันธุ์), `monster` (สัตว์ประหลาด), `bullet` (กระสุน) |
| Level 2 (Photos) | Each photo | `toxic waste barrel` (ถังขยะสารพิษ), `company logo` (โลโก้บริษัท), `dead fish` (ปลาตาย), `polluted water` (น้ำเสีย), `footprint` (รอยเท้า) |
| Level 2 (Samples) | Each sample | `claw` (กรงเล็บ), `fang` (เขี้ยว), `scale` (เกล็ด), `venom` (พิษจากสัตว์), `blood sample` (ตัวอย่างเลือด) |
| Level 3 | Enter fog / clear | `gas mask` (หน้ากากกันแก๊ส), `toxic gas` (แก๊สพิษ), `breathe` (หายใจ), `warning` (คำเตือน), `danger zone` (เขตอันตราย) |
| Level 4 | First fruits / states | `fresh` (สด), `rotten` (เน่า), `ripe` (สุก), `hungry` (หิว), `fruit` (ผลไม้) |
| Level 5 | Placing materials | `shelter` (ที่พักพิง), `branch` (กิ่งไม้), `leaf` (ใบไม้), `rope` (เชือก), `rest` (พักผ่อน) |
| Ending | Police station | `police` (ตำรวจ), `evidence` (หลักฐาน), `arrest` (จับกุม), `expose` (เปิดโปง), `justice` (ความยุติธรรม) |

### Adaptive Vocab Display Rules (User Decision)
1. **Top Non-Blocking Toast (Levels 4 & 5, and Level 3 mid-level cues):** Slides in at top-center for 3.0s without pausing gameplay or timers; displays `word`, `thai`, and speaks `word` via `speechSynthesis` (`en-US`).
2. **Centered 3s Card (Level 2 exploration):** Displays centered card for 3.0s with evidence icon, `word`, `thai`, `example`, and speaks `word`.
3. **5-Word Review Deck (Clearing Levels 1, 3, and Ending):** Displays all 5 words for that stage on a clean interactive card screen so the player can review each word + Thai meaning + English example and dwell/click to replay pronunciation before advancing.
4. **Evidence Book (Pause Menu & Summary):** Lists all collected evidence visuals and all unlocked vocabulary words grouped by level, with audio playback per word.

---

## 9. Visual, Art & Audio Specification

### Hybrid Asset Strategy (User Decision)
- **AI-Generated Illustrations (`image-generator`):**
  - **10 Cutscene Illustrations** (`assets/cutscenes/`, 16:9 widescreen, cohesive dark graphic-novel / atmospheric thriller style):
    1. `opening_1_dumping.png` — Night forest stream, Veridex Lab truck & glowing toxic barrels
    2. `opening_2_caught.png` — Dech watching from shadows on phone with Director Vikrom
    3. `opening_3_trap.png` — Vikrom's office / Dech covertly slashing tire by car
    4. `level1_crash.png` — Overturned car on dark dirt forest road, knife-slashed tire, glowing eyes in bushes
    5. `level2_aftermath.png` — Fallen mutant silhouette in flashlight beam amidst forest evidence
    6. `level3_valley.png` — Misty forest valley choked with glowing neon-green chemical fog
    7. `level4_tree.png` — Exhausted Art discovering a towering forest fruit tree at midnight
    8. `level5_night.png` — Deep 3 AM forest clearing with approaching green mist and fallen branches
    9. `ending_dawn.png` — Golden sunrise breaking through forest trees as Art walks toward town
    10. `ending_justice.png` — Police station evidence desk, Vikrom & Dech arrested in background
  - **7 Level/Screen Backgrounds** (`assets/backgrounds/`, 16:9):
    1. `title_forest.png` — Atmospheric midnight-blue forest silhouette with distant green mist
    2. `level1_bushes.png` — Dirt road beside overturned car headlight & dense dark bushes
    3. `level2_ground.png` — Dark forest clearing floor with subtle stream edge & fallen mutant outline (revealed by flashlight mask)
    4. `level3_fog_bg.png` — Deep dark-green scrolling parallax forest silhouettes
    5. `level4_canopy.png` — Looking beneath moonlit fruit tree canopy
    6. `level5_clearing.png` — Moonlit forest clearing for building the shelter
    7. `ending_station.png` — Warm hopeful police station / dawn backdrop for quiz & summary
- **Canvas 2D Gameplay Entities & VFX:** Drawn procedurally in matching dark-thriller/neon palette so animations (mutant lunge, recoil, flashlight volumetric cone, photo shutter flash, floating sample particles, toxic smoke puffs, mask glass visor, swaying fruit, shelter construction snapping, dwell-click glowing rings) run at crisp 60fps with zero sprite-sheet jank. Every entity renderer also supports optional image overrides in `assets/`.
- **Procedural Web Audio (`src/audio.js`):**
  - 100% synthesized via Web Audio API (`AudioContext`, oscillators, filtered white/pink noise buffers, LFOs):
    - **SFX:** `gunshot`, `emptyClick`, `shutter`, `monsterGrowl`, `maskBreath`, `pickupGood`, `hitBad`, `woodSnap`, `dwellComplete`, `levelClear`, `gameOver`.
    - **BGM:** `forestNight` (ambient dark drone + subtle wind/cricket pulses), `battle` (tense low-end rhythmic pulse for Level 1), `ending` (warm major-key hopeful chord pad).
  - Graceful silent no-op if browser audio hasn't unlocked yet; unlocked automatically on `Start`.
- **Offline-Safe Vocabulary Pronunciation (`speechSynthesis`, Engineering Call):**
  - Target Windows demo machine was verified to have local offline SAPI `en-US` voices installed (`Microsoft David Desktop`, `Microsoft Zira Desktop`).
  - `src/audio.js` selects voices with priority: (1) `localService === true` AND `lang === 'en-US'` (prevents Chrome cloud-voice hangs when offline), (2) any `localService === true` `en-*` voice, (3) any `en-US`/`en-*` voice when online, (4) clean silent no-op if no voice is available.

---

## 10. Verification & Phased Delivery Strategy

Following the GDD's incremental verification principle and Superpowers TDD discipline:
1. **Environment & Offline MediaPipe Setup:** Install Node.js & Git via `winget`, initialize Git repo, vendor MediaPipe JS/WASM/`.task` files locally into `vendor/mediapipe/`, bundle local fonts, and verify `scripts/serve.mjs` + `start-game.bat`.
2. **Phase 1 — Tracking & Gesture Bench (`gesture-test.html`):** TDD unit tests for all 10 pure gesture detectors in `src/gestures.js`, wire up `src/tracking.js` + `src/inputAdapter.js`, and verify all 10 gestures live on the user's real webcam before building levels.
3. **Phase 2 — Core Engine, Cutscenes, Audio & Vocab System:** TDD tests for `gameState.js` and `vocab.js`; build Title, Calibration, Cutscenes, Pause/Evidence Book, Vocab Cards, and procedural Web Audio.
4. **Phase 3 — Levels 1 through 5 (one level at a time):** For each level, write TDD unit tests for `levelNLogic.js` first, then implement `levelNScene.js` and verify playability.
5. **Phase 4 — Ending, Quiz, Summary & AI Art Integration:** Generate all 10 cutscene illustrations and 7 level backgrounds via `image-generator`, integrate into `assets/`, wire up Ending Quiz + Summary, and perform full end-to-end offline verification in Chrome.

---

## 11. Left to the Builder

The following implementation details are intentionally left to the implementation plan / builder and do not require further design approval:
- Exact numeric tuning defaults for gesture thresholds, smoothing window (within 3–5 frames), hitbox pixel dimensions, mutant lunge speed/timings, fruit drop cadence, and smoke cloud spawn intervals (all exposed cleanly as named constants for easy tuning).
- Exact Canvas 2D drawing paths, particle counts, transition fade durations, CSS layout styling, and Web Audio synth filter parameters.
- Exact English cutscene wording (as long as it faithfully translates and preserves all plot beats, character names `Art`/`Vikrom`/`Dech`, company `Veridex Lab`, and tone specified in Section 7).
- Exact wording of the 35 English example sentences in `data/vocab.json` (level-appropriate for teenagers/MEP students).
