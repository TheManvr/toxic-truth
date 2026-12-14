import { TrackingEngine } from './tracking.js';
import { createInputAdapter } from './inputAdapter.js';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const video = document.getElementById('webcam');
const statusEl = document.getElementById('status');
const metricsEl = document.getElementById('metrics');
const btnCamera = document.getElementById('btnCamera');
const btnMouse = document.getElementById('btnMouse');
const btnCalNose = document.getElementById('btnCalNose');

const tracker = new TrackingEngine({ vendorBase: './vendor/mediapipe' });
tracker.setFaceEnabled(true);
const adapter = createInputAdapter();

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

const calibration = { neutralNoseY: 0.5 };
const testButtons = [{ id: 'dwell_demo', x: 960, y: 560, w: 260, h: 90 }];
const mouseState = { x: 0.5, y: 0.5, down: false, keys: {} };

let maskWorn = false;
let shotFlash = 0;
let dwellFlash = 0;
let lastFrameTime = performance.now();

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseState.x = (e.clientX - rect.left) / rect.width;
  mouseState.y = (e.clientY - rect.top) / rect.height;
});
canvas.addEventListener('pointerdown', () => { mouseState.down = true; });
window.addEventListener('pointerup', () => { mouseState.down = false; });
window.addEventListener('keydown', (e) => { mouseState.keys[e.key] = true; });
window.addEventListener('keyup', (e) => { mouseState.keys[e.key] = false; });

btnCamera.addEventListener('click', async () => {
  adapter.setMode('camera');
  btnCamera.classList.add('active');
  btnMouse.classList.remove('active');
  statusEl.textContent = 'Starting webcam and local MediaPipe models...';
  const res = await tracker.init({ videoEl: video });
  statusEl.textContent = res.ok
    ? 'Camera & MediaPipe active (100% local offline).'
    : `Camera error: ${res.error}`;
});

btnMouse.addEventListener('click', () => {
  adapter.setMode('mouse');
  btnMouse.classList.add('active');
  btnCamera.classList.remove('active');
  statusEl.textContent = 'Mouse/Keyboard fallback active (Click = shoot/pinch, Hold M = mask, Arrows/Mouse Y = nose).';
});

btnCalNose.addEventListener('click', () => {
  if (lastRawNose) {
    calibration.neutralNoseY = lastRawNose.y;
    statusEl.textContent = `Neutral nose calibrated to y=${lastRawNose.y.toFixed(3)}`;
  }
});

function bindSlider(sliderId, labelId, key) {
  const el = document.getElementById(sliderId);
  const lbl = document.getElementById(labelId);
  el.addEventListener('input', () => {
    const val = Number(el.value);
    lbl.textContent = val.toFixed(2);
    adapter.setThresholds({ [key]: val });
  });
}
bindSlider('sActiveMargin', 'vActiveMargin', 'activeMargin');
bindSlider('sFistCurl', 'vFistCurl', 'fistCurlMax');
bindSlider('sPinchEnter', 'vPinchEnter', 'pinchEnter');
bindSlider('sPinchExit', 'vPinchExit', 'pinchExit');
bindSlider('sNoseRange', 'vNoseRange', 'noseRange');

function setBadge(name, active) {
  const el = document.querySelector(`.badge[data-g="${name}"]`);
  if (el) el.classList.toggle('on', Boolean(active));
}

let lastRawNose = null;

function loop(now) {
  const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
  lastFrameTime = now;

  const raw = adapter.getMode() === 'camera' ? tracker.detect(now) : { hands: [], face: null, videoReady: false };
  const input =
    adapter.getMode() === 'camera'
      ? adapter.updateFromCamera(raw, dt, calibration, testButtons, { width: 1280, height: 720 })
      : adapter.updateFromMouse(mouseState, dt, testButtons, { width: 1280, height: 720 });

  lastRawNose = input.rawNose;
  if (input.shootFired) shotFlash = 0.35;
  if (input.dwell.clickedId) dwellFlash = 0.6;
  if (input.gasMask.triggered) maskWorn = !maskWorn;
  shotFlash = Math.max(0, shotFlash - dt);
  dwellFlash = Math.max(0, dwellFlash - dt);

  // Draw mirrored webcam feed or dark backdrop
  ctx.fillStyle = '#08101c';
  ctx.fillRect(0, 0, 1280, 720);
  if (raw.videoReady && adapter.getMode() === 'camera') {
    ctx.save();
    ctx.translate(1280, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, 1280, 720);
    ctx.restore();
    ctx.fillStyle = 'rgba(6, 14, 24, 0.35)';
    ctx.fillRect(0, 0, 1280, 720);
  }

  // Draw 21 hand landmarks per hand
  for (const hand of raw.hands || []) {
    ctx.strokeStyle = 'rgba(57, 255, 106, 0.75)';
    ctx.lineWidth = 3;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo(hand[a].x * 1280, hand[a].y * 720);
      ctx.lineTo(hand[b].x * 1280, hand[b].y * 720);
      ctx.stroke();
    }
    for (let i = 0; i < hand.length; i++) {
      ctx.fillStyle = i === 8 ? '#ffc845' : i === 9 ? '#39ff6a' : '#7dd3fc';
      ctx.beginPath();
      ctx.arc(hand[i].x * 1280, hand[i].y * 720, i === 8 || i === 9 ? 7 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Draw nose tip (face landmark 1)
  if (input.rawNose) {
    ctx.fillStyle = '#ff4757';
    ctx.beginPath();
    ctx.arc(input.rawNose.x * 1280, input.rawNose.y * 720, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw aim reticle
  if (input.aim) {
    const ax = input.aim.x * 1280;
    const ay = input.aim.y * 720;
    ctx.strokeStyle = shotFlash > 0 ? '#ff4757' : '#ffc845';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ax, ay, 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Draw dwell test button
  const b = testButtons[0];
  ctx.fillStyle = dwellFlash > 0 ? 'rgba(57,255,106,0.4)' : 'rgba(15,29,51,0.85)';
  ctx.strokeStyle = input.dwell.hoveredId === b.id ? '#39ff6a' : '#3a6696';
  ctx.lineWidth = 3;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#e6f2ff';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(dwellFlash > 0 ? 'CLICKED!' : 'Dwell Test (1s)', b.x + b.w / 2, b.y + 52);
  if (input.dwell.hoveredId === b.id && input.dwell.progress > 0) {
    ctx.fillStyle = '#39ff6a';
    ctx.fillRect(b.x, b.y + b.h - 8, b.w * input.dwell.progress, 8);
  }

  // Update badges
  setBadge('aim', Boolean(input.aim));
  setBadge('shoot', shotFlash > 0);
  setBadge('flashlight', Boolean(input.openPalm));
  setBadge('photo', input.pinch.active && input.pinch.holdSec >= 0.5);
  setBadge('drag', input.pinch.active);
  setBadge('mask', maskWorn || input.gasMask.holding);
  setBadge('nose', input.noseY !== null);
  setBadge('basket', Boolean(input.openPalm));
  setBadge('shelter', input.pinch.active);
  setBadge('dwell', dwellFlash > 0 || input.dwell.progress > 0.05);

  metricsEl.textContent = [
    `mode: ${input.mode} | hands: ${input.handsCount}`,
    `openPalm: ${input.debug.isOpenPalm} | fist: ${input.debug.isClosedFist} | armed: ${input.debug.shootArmed}`,
    `pinchDist: ${input.debug.pinchDist?.toFixed(2) ?? '--'} (hold ${input.pinch.holdSec.toFixed(2)}s)`,
    `mask: ${maskWorn ? 'ON' : 'OFF'} (hold ${(input.gasMask.progress * 100).toFixed(0)}%, faceCached=${input.debug.faceCached})`,
    `noseY: ${input.noseY?.toFixed(2) ?? '--'} (neutral=${calibration.neutralNoseY.toFixed(2)})`,
  ].join('\n');

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
