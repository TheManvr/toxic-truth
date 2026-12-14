import test from 'node:test';
import assert from 'node:assert/strict';
import { createTitleScene } from '../src/scenes/titleScene.js';

test('Title screen always offers BOTH Webcam and Mouse & Keyboard choices before starting', async () => {
  let mode = 'camera';
  let started = 0;
  let stoppedCam = 0;

  const scene = createTitleScene({
    audio: { unlock() {}, playSfx() {}, setBgm() {}, setMaskBreathing() {} },
    tracking: {
      async init() { return { ok: true }; },
      stop() { stoppedCam++; },
      getStatus() { return { ready: false }; },
    },
    inputAdapter: {
      getMode() { return mode; },
      setMode(m) { mode = m; },
    },
    gameState: {
      startNewGame() { started++; },
    },
    assets: { getImage() { return null; } },
  });

  scene.enter();
  const btns = scene.getButtons();
  const camBtn = btns.find((b) => b.id === 'title_start');
  const mouseBtn = btns.find((b) => b.id === 'title_mouse_mode');
  assert.ok(camBtn, 'Title screen must offer Webcam start button');
  assert.ok(mouseBtn, 'Title screen must offer Mouse & Keyboard start button upfront');

  // Selecting Mouse & Keyboard immediately stops any active webcam, sets mouse mode, and starts game
  scene.update(0.016, { dwell: { clickedId: 'title_mouse_mode' } });
  assert.equal(mode, 'mouse');
  assert.equal(stoppedCam, 1);
  assert.equal(started, 1);

  // Returning to Title and clicking Webcam MUST switch back to camera mode and start webcam!
  scene.enter();
  scene.update(0.016, { dwell: { clickedId: 'title_start' } }, { videoEl: {} });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(mode, 'camera');
  assert.equal(started, 2);
});
