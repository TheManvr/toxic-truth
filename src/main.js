import { TrackingEngine } from './tracking.js';
import { createInputAdapter } from './inputAdapter.js';
import { createGameState } from './gameState.js';
import { createAudioEngine } from './audio.js';
import { drawHandCursor } from './ui/dwellButton.js';
import { PAUSE_BUTTON } from './ui/hud.js';
import { createVocabCardController } from './ui/vocabCard.js';
import { createPauseOverlay } from './ui/evidenceBook.js';
import { createTitleScene } from './scenes/titleScene.js';
import { createCalibrationScene } from './scenes/calibrationScene.js';
import { createCutsceneScene } from './scenes/cutsceneScene.js';
import { createFailScene } from './scenes/failScene.js';
import { createLevel1Scene } from './scenes/level1Scene.js';
import { createLevel2Scene } from './scenes/level2Scene.js';
import { createLevel3Scene } from './scenes/level3Scene.js';
import { createLevel4Scene } from './scenes/level4Scene.js';
import { createLevel5Scene } from './scenes/level5Scene.js';

const LOGICAL_W = 1280;
const LOGICAL_H = 720;

function createAssetLoader() {
  const cache = new Map();

  function loadImage(src) {
    if (!src) return;
    if (cache.has(src)) return;
    const entry = { img: new Image(), ready: false };
    entry.img.onload = () => {
      entry.ready = true;
    };
    entry.img.onerror = () => {
      entry.ready = false;
    };
    entry.img.src = src;
    cache.set(src, entry);
  }

  function getImage(src) {
    if (!src) return null;
    if (!cache.has(src)) loadImage(src);
    const entry = cache.get(src);
    return entry && entry.ready ? entry.img : null;
  }

  function preloadList(paths) {
    for (const p of paths) loadImage(p);
  }

  return { getImage, preloadList };
}

function createPlaceholderLevelScene(levelNum, gameState) {
  return {
    enter() {},
    needsFace() { return false; },
    getButtons() {
      return [{ id: 'stub_finish', x: 490, y: 400, w: 300, h: 70, label: `Finish Level ${levelNum}`, variant: 'primary' }];
    },
    update(dt, input) {
      if (input?.dwell?.clickedId === 'stub_finish') {
        gameState.finishLevel(levelNum);
      }
    },
    draw(ctx) {
      ctx.fillStyle = '#08101c';
      ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    },
  };
}

async function boot() {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const videoEl = document.getElementById('webcam');

  const [vocabList, storyList] = await Promise.all([
    fetch('./data/vocab.json').then((r) => r.json()),
    fetch('./data/story.json').then((r) => r.json()),
  ]);

  const storyMap = new Map(storyList.map((s) => [s.id, s]));
  const assets = createAssetLoader();
  assets.preloadList([
    ...storyList.map((s) => s.image),
    'assets/backgrounds/title_forest.png',
    'assets/backgrounds/level1_bushes.png',
    'assets/backgrounds/level2_ground.png',
    'assets/backgrounds/level3_fog_bg.png',
    'assets/backgrounds/level4_canopy.png',
    'assets/backgrounds/level5_clearing.png',
    'assets/backgrounds/ending_station.png',
  ]);

  const tracking = new TrackingEngine({ vendorBase: './vendor/mediapipe' });
  const inputAdapter = createInputAdapter();
  const gameState = createGameState(vocabList);
  const audio = createAudioEngine();
  const vocabCard = createVocabCardController(audio);
  const pauseOverlay = createPauseOverlay({ audio, inputAdapter, vocabStore: gameState.vocab });

  const shared = {
    audio,
    tracking,
    inputAdapter,
    gameState,
    vocabCard,
    pauseOverlay,
    storyMap,
    assets,
  };

  const scenes = {
    TITLE: createTitleScene(shared),
    CALIBRATION: createCalibrationScene(shared),
    CUTSCENE: createCutsceneScene(shared),
    FAIL_SCREEN: createFailScene(shared),
    LEVEL_1: createLevel1Scene(shared),
    LEVEL_2: createLevel2Scene(shared),
    LEVEL_3: createLevel3Scene(shared),
    LEVEL_4: createLevel4Scene(shared),
    LEVEL_5: createLevel5Scene(shared),
    ENDING_QUIZ: createPlaceholderLevelScene(6, gameState),
    SUMMARY: createPlaceholderLevelScene(6, gameState),
  };

  // Mouse & keyboard state (active on Title click or when Mouse Fallback enabled)
  const mouseState = { x: 0.5, y: 0.5, down: false, keys: {} };
  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseState.x = (e.clientX - rect.left) / rect.width;
    mouseState.y = (e.clientY - rect.top) / rect.height;
  });
  canvas.addEventListener('pointerdown', () => {
    audio.unlock();
    mouseState.down = true;
  });
  window.addEventListener('pointerup', () => {
    mouseState.down = false;
  });
  window.addEventListener('keydown', (e) => {
    mouseState.keys[e.key] = true;
    if (e.key === 'Escape') {
      const snap = gameState.getSnapshot();
      if (snap.screen.startsWith('LEVEL_')) {
        if (pauseOverlay.isOpen()) pauseOverlay.close();
        else pauseOverlay.open('menu');
      }
    }
  });
  window.addEventListener('keyup', (e) => {
    mouseState.keys[e.key] = false;
  });

  let activeKey = null;
  let activeCutsceneId = null;
  let lastTime = performance.now();

  function syncScene() {
    const snap = gameState.getSnapshot();
    const keyChanged = snap.screen !== activeKey;
    const cutsceneChanged = snap.screen === 'CUTSCENE' && snap.cutsceneId !== activeCutsceneId;
    if (keyChanged || cutsceneChanged) {
      activeKey = snap.screen;
      activeCutsceneId = snap.cutsceneId;
      vocabCard.clear();
      if (!activeKey.startsWith('LEVEL_') && pauseOverlay.isOpen()) {
        pauseOverlay.close();
      }
      const scene = scenes[activeKey];
      tracking.setFaceEnabled(Boolean(scene?.needsFace?.()));
      scene?.enter?.();
    }
    return scenes[activeKey];
  }

  function frame(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    const scene = syncScene();
    const snap = gameState.getSnapshot();
    const isLevel = snap.screen.startsWith('LEVEL_');

    // Decide active buttons for hit-testing
    let activeButtons = [];
    if (pauseOverlay.isOpen()) {
      activeButtons = pauseOverlay.getButtons();
    } else if (vocabCard.isBlocking()) {
      activeButtons = vocabCard.getButtons();
    } else {
      activeButtons = scene?.getButtons ? scene.getButtons() : [];
      if (isLevel) {
        activeButtons = [...activeButtons, PAUSE_BUTTON];
      }
    }

    // Use mouse on TITLE before webcam is initialized, or whenever Mouse Fallback is chosen
    const useMouse =
      inputAdapter.getMode() === 'mouse' ||
      (snap.screen === 'TITLE' && !tracking.getStatus().ready);

    const rawTracking = !useMouse ? tracking.detect(now) : { hands: [], face: null, videoReady: false };
    const input = useMouse
      ? inputAdapter.updateFromMouse(mouseState, dt, activeButtons, { width: LOGICAL_W, height: LOGICAL_H })
      : inputAdapter.updateFromCamera(rawTracking, dt, snap.calibration, activeButtons, { width: LOGICAL_W, height: LOGICAL_H });

    // Update phase
    if (pauseOverlay.isOpen()) {
      pauseOverlay.update(input, {
        onRequestCamera: async () => {
          const res = await tracking.init({ videoEl });
          if (!res.ok) inputAdapter.setMode('mouse');
        },
      });
    } else if (vocabCard.isBlocking()) {
      vocabCard.update(dt, input);
    } else {
      if (isLevel && input.dwell?.clickedId === PAUSE_BUTTON.id) {
        audio.playSfx('dwellComplete');
        pauseOverlay.open('menu');
      } else {
        if (isLevel) {
          gameState.addElapsedSec(dt);
        }
        vocabCard.update(dt, input);
        scene?.update?.(dt, input, { videoEl, rawTracking });
      }
    }

    // Render phase
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    scene?.draw?.(ctx, input.dwell, {
      videoEl,
      rawTracking,
      input,
      inputMode: useMouse ? 'mouse' : 'camera',
    });

    vocabCard.draw(ctx, input.dwell);
    pauseOverlay.draw(ctx, input.dwell);
    drawHandCursor(ctx, input);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error('Failed to boot Toxic Truth:', err);
});
