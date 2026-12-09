import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveVendorUrls } from '../src/tracking.js';

test('resolveVendorUrls resolves MediaPipe bundle, wasm, and models relative to document baseURI (never /src/)', () => {
  const local = resolveVendorUrls('./vendor/mediapipe', 'http://localhost:8080/');
  assert.equal(local.bundle, 'http://localhost:8080/vendor/mediapipe/vision_bundle.mjs');
  assert.equal(local.wasm, 'http://localhost:8080/vendor/mediapipe/wasm');
  assert.equal(local.handModel, 'http://localhost:8080/vendor/mediapipe/hand_landmarker.task');
  assert.equal(local.faceModel, 'http://localhost:8080/vendor/mediapipe/face_landmarker.task');

  const ghPages = resolveVendorUrls('./vendor/mediapipe', 'https://user.github.io/ToxicTruth/index.html');
  assert.equal(ghPages.bundle, 'https://user.github.io/ToxicTruth/vendor/mediapipe/vision_bundle.mjs');
  assert.equal(ghPages.wasm, 'https://user.github.io/ToxicTruth/vendor/mediapipe/wasm');
});
