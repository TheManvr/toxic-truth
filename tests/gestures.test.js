import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THRESHOLDS,
  handScale,
  remapActiveZone,
  isOpenPalm,
  isClosedFist,
  PointSmoother,
  GestureTracker,
} from '../src/gestures.js';

function makeHand({
  cx = 0.5,
  cy = 0.5,
  scale = 0.1,
  thumbTipOffset = [-0.6, -0.5],
  indexTipOffset = [-0.2, -1.9],
  middleTipOffset = [0.0, -2.0],
  ringTipOffset = [0.25, -1.85],
  pinkyTipOffset = [0.45, -1.6],
} = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
  const set = (i, ox, oy) => {
    lm[i] = { x: cx + ox * scale, y: cy + oy * scale, z: 0 };
  };
  set(0, 0, 1.0);
  set(1, -0.35, 0.7);
  set(2, -0.45, 0.35);
  set(3, -0.55, 0.0);
  set(4, thumbTipOffset[0], thumbTipOffset[1]);

  set(5, -0.25, 0.0);
  set(6, -0.25, -0.6);
  set(7, -0.22, -1.2);
  set(8, indexTipOffset[0], indexTipOffset[1]);

  set(9, 0.0, 0.0);
  set(10, 0.0, -0.65);
  set(11, 0.0, -1.3);
  set(12, middleTipOffset[0], middleTipOffset[1]);

  set(13, 0.25, 0.05);
  set(14, 0.25, -0.55);
  set(15, 0.25, -1.1);
  set(16, ringTipOffset[0], ringTipOffset[1]);

  set(17, 0.45, 0.15);
  set(18, 0.45, -0.4);
  set(19, 0.45, -0.9);
  set(20, pinkyTipOffset[0], pinkyTipOffset[1]);
  return lm;
}

function makeClosedFist({ cx = 0.5, cy = 0.5, scale = 0.1 } = {}) {
  return makeHand({
    cx,
    cy,
    scale,
    thumbTipOffset: [-0.15, -0.1],
    indexTipOffset: [-0.22, 0.25],
    middleTipOffset: [0.0, 0.25],
    ringTipOffset: [0.22, 0.28],
    pinkyTipOffset: [0.42, 0.35],
  });
}

function makePinchHand({ cx = 0.5, cy = 0.5, scale = 0.1, pinchDist = 0.25 } = {}) {
  return makeHand({
    cx,
    cy,
    scale,
    thumbTipOffset: [-0.2, -1.4],
    indexTipOffset: [-0.2 + pinchDist, -1.4],
    middleTipOffset: [0.0, 0.3],
    ringTipOffset: [0.25, 0.35],
    pinkyTipOffset: [0.45, 0.4],
  });
}

function makeFace(noseX = 0.5, noseY = 0.45) {
  const face = Array.from({ length: 468 }, () => ({ x: noseX, y: noseY, z: 0 }));
  face[1] = { x: noseX, y: noseY, z: 0 };
  face[234] = { x: noseX - 0.08, y: noseY, z: 0 };
  face[454] = { x: noseX + 0.08, y: noseY, z: 0 };
  return face;
}

test('remapActiveZone expands comfortable inner webcam region to full [0, 1] screen edges', () => {
  assert.equal(remapActiveZone(0.16, 0.16), 0);
  assert.equal(remapActiveZone(0.84, 0.16), 1);
  assert.ok(Math.abs(remapActiveZone(0.5, 0.16) - 0.5) < 1e-6);
  assert.equal(remapActiveZone(0.05, 0.16), 0);
  assert.equal(remapActiveZone(0.95, 0.16), 1);
});

test('handScale clamps degenerate near-zero landmarks to 0.02 and avoids NaN', () => {
  const collapsed = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  collapsed[9] = { x: 0.50005, y: 0.50005, z: 0 };
  assert.equal(handScale(collapsed), 0.02);

  const tracker = new GestureTracker();
  const frame = tracker.update({ hands: [collapsed], face: null, dt: 0.016, buttons: [] });
  assert.equal(Number.isFinite(frame.pointer.x), true);
  assert.equal(Number.isFinite(frame.pointer.y), true);
});

test('PointSmoother averages over configured window', () => {
  const smoother = new PointSmoother(4);
  smoother.push({ x: 0, y: 0 });
  smoother.push({ x: 0.4, y: 0.2 });
  smoother.push({ x: 0.8, y: 0.4 });
  const p = smoother.push({ x: 0.8, y: 0.6 });
  assert.ok(Math.abs(p.x - 0.5) < 1e-6);
  assert.ok(Math.abs(p.y - 0.3) < 1e-6);
});

test('isOpenPalm is forgiving (allows slightly relaxed pinky/thumb) and isClosedFist detects fist cleanly', () => {
  assert.equal(isOpenPalm(makeHand()), true);
  // Relaxed open hand with pinky slightly curled still counts as open palm
  assert.equal(isOpenPalm(makeHand({ pinkyTipOffset: [0.45, -0.1] })), true);
  assert.equal(isOpenPalm(makePinchHand({ pinchDist: 0.2 })), false);
  assert.equal(isOpenPalm(makeClosedFist()), false);

  assert.equal(isClosedFist(makeClosedFist()), true);
  assert.equal(isClosedFist(makeHand()), false);
});

test('shoot fires on Open Hand -> Closed Fist, stabilizes aim on palm center, and requires reopening before next shot', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1, activeMargin: 0 });

  // 1. Open palm arms the shot and aims steadily at palm center (0.4, 0.5)
  const open = makeHand({ cx: 0.4, cy: 0.5 });
  let frame = tracker.update({ hands: [open], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, false);
  assert.ok(Math.abs(frame.aim.x - 0.4) < 1e-6, 'aim should track palm center');
  assert.ok(Math.abs(frame.aim.y - 0.5) < 1e-6);
  const aimBeforeShot = { ...frame.aim };

  // 2. Clench into a fist (even with slight hand jerk to 0.45) -> fires 1 shot and freezes aim!
  const fist = makeClosedFist({ cx: 0.45, cy: 0.52 });
  frame = tracker.update({ hands: [fist], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, true);
  assert.ok(Math.abs(frame.aim.x - aimBeforeShot.x) < 1e-6, 'aim should freeze briefly on fist clench');

  // 3. Staying in a fist -> must NOT refire
  frame = tracker.update({ hands: [fist], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, false);

  // 4. Open hand again -> re-arms without firing
  frame = tracker.update({ hands: [makeHand({ cx: 0.45, cy: 0.52 })], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, false);

  // 5. Clench fist again -> fires second shot!
  frame = tracker.update({ hands: [fist], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, true);
});

test('aim updates ONLY while hand is open and stays locked while curling/holding a closed fist', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1, activeMargin: 0 });

  // Open hand aims at (0.3, 0.4)
  let frame = tracker.update({ hands: [makeHand({ cx: 0.3, cy: 0.4 })], face: null, dt: 0.016 });
  assert.equal(frame.shootState.aiming, true);
  assert.equal(frame.shootState.armed, true);
  assert.ok(Math.abs(frame.aim.x - 0.3) < 1e-6);

  // Transitional half-curled hand drifting to (0.38, 0.46) must NOT drift aim away from (0.3, 0.4)
  const halfCurled = makeHand({
    cx: 0.38,
    cy: 0.46,
    indexTipOffset: [-0.2, -1.1],
    middleTipOffset: [0.0, -1.1],
    ringTipOffset: [0.25, -0.1],
    pinkyTipOffset: [0.45, 0.1],
  });
  frame = tracker.update({ hands: [halfCurled], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, false);
  assert.ok(Math.abs(frame.aim.x - 0.3) < 1e-6, 'aim must stay locked during curl transition');

  // Clenching fist at (0.42, 0.48) fires at the locked open-hand aim (0.3, 0.4)!
  frame = tracker.update({ hands: [makeClosedFist({ cx: 0.42, cy: 0.48 })], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, true);
  assert.equal(frame.shootState.clenched, true);
  assert.ok(Math.abs(frame.aim.x - 0.3) < 1e-6, 'shot must land at locked open-hand aim');

  // Moving closed fist later (after freeze expires) must NOT move aim until hand opens again
  frame = tracker.update({ hands: [makeClosedFist({ cx: 0.75, cy: 0.65 })], face: null, dt: 0.25 });
  assert.equal(frame.shootFired, false);
  assert.equal(frame.shootState.armed, false);
  assert.ok(Math.abs(frame.aim.x - 0.3) < 1e-6, 'closed fist must not move aim until reopened');

  // Reopening hand at (0.75, 0.65) resumes aiming and re-arms
  frame = tracker.update({ hands: [makeHand({ cx: 0.75, cy: 0.65 })], face: null, dt: 0.016 });
  assert.equal(frame.shootState.aiming, true);
  assert.equal(frame.shootState.armed, true);
  assert.ok(Math.abs(frame.aim.x - 0.75) < 1e-6);
});

test('pinch tracks hold duration with forgiving hysteresis and separates roles across 2 hands', () => {
  const tracker = new GestureTracker({ activeMargin: 0 });
  const palmHand = makeHand({ cx: 0.25, cy: 0.5 });
  const pinchHand = makePinchHand({ cx: 0.7, cy: 0.5, pinchDist: 0.42 });

  let frame = tracker.update({ hands: [palmHand, pinchHand], face: null, dt: 0.25 });
  assert.equal(frame.handsCount, 2);
  assert.equal(frame.pinch.active, true);
  assert.equal(frame.pinch.justPressed, true);
  assert.ok(frame.openPalm && Math.abs(frame.openPalm.x - 0.25) < 0.05);
  assert.ok(frame.secondaryOpenPalm && Math.abs(frame.secondaryOpenPalm.x - 0.25) < 0.05);

  // Mid hysteresis distance (0.56 between 0.48 and 0.66) stays pinched
  const midPinch = makePinchHand({ cx: 0.7, cy: 0.5, pinchDist: 0.56 });
  frame = tracker.update({ hands: [palmHand, midPinch], face: null, dt: 0.3 });
  assert.equal(frame.pinch.active, true);
  assert.ok(frame.pinch.holdSec >= DEFAULT_THRESHOLDS.photoHoldSec);

  // Open beyond 0.66 releases
  const openPinch = makePinchHand({ cx: 0.7, cy: 0.5, pinchDist: 0.78 });
  frame = tracker.update({ hands: [palmHand, openPinch], face: null, dt: 0.05 });
  assert.equal(frame.pinch.active, false);
  assert.equal(frame.pinch.justReleased, true);
});

test('gasMask completes hold even when hands occlude FaceLandmarker (2.5s cache)', () => {
  const tracker = new GestureTracker({ activeMargin: 0 });
  tracker.update({ hands: [], face: makeFace(0.5, 0.45), dt: 0.016 });

  const leftPalm = makeHand({ cx: 0.45, cy: 0.47 });
  const rightPalm = makeHand({ cx: 0.55, cy: 0.47 });

  let triggeredCount = 0;
  for (let i = 0; i < 12; i++) {
    const frame = tracker.update({ hands: [leftPalm, rightPalm], face: null, dt: 0.1 });
    if (frame.gasMask.triggered) triggeredCount++;
  }
  assert.equal(triggeredCount, 1, 'mask must trigger exactly once without refiring');

  // After 2.6s with no face and no hands, cache expires
  tracker.update({ hands: [], face: null, dt: 2.6 });
  let falseTrigger = false;
  for (let i = 0; i < 12; i++) {
    const frame = tracker.update({ hands: [leftPalm, rightPalm], face: null, dt: 0.1 });
    if (frame.gasMask.triggered) falseTrigger = true;
  }
  assert.equal(falseTrigger, false, 'expired face cache must not trigger mask');
});

test('noseDodge maps calibrated neutralNoseY +/- noseRange to [0, 1]', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1, noseRange: 0.09 });
  const cal = { neutralNoseY: 0.5 };

  let frame = tracker.update({ hands: [], face: makeFace(0.5, 0.5), dt: 0.016, calibration: cal });
  assert.ok(Math.abs(frame.noseY - 0.5) < 1e-6);

  frame = tracker.update({ hands: [], face: makeFace(0.5, 0.41), dt: 0.016, calibration: cal });
  assert.ok(Math.abs(frame.noseY - 0.0) < 1e-6);

  frame = tracker.update({ hands: [], face: makeFace(0.5, 0.59), dt: 0.016, calibration: cal });
  assert.ok(Math.abs(frame.noseY - 1.0) < 1e-6);

  frame = tracker.update({ hands: [], face: makeFace(0.5, 0.1), dt: 0.016, calibration: cal });
  assert.equal(frame.noseY, 0);
});

test('dwellClick accumulates smoothly, survives brief blip, and requires release before refire', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1, activeMargin: 0 });
  const buttons = [{ id: 'start', x: 0.4, y: 0.4, w: 0.2, h: 0.2 }];
  const pointing = makeHand({ cx: 0.52, cy: 0.69, scale: 0.1, indexTipOffset: [-0.2, -1.9] });

  let frame = tracker.update({ hands: [pointing], face: null, dt: 0.45, buttons });
  assert.equal(frame.dwell.hoveredId, 'start');
  assert.equal(frame.dwell.clickedId, null);

  // Brief tracking blip (< 0.25s grace) must not reset dwell progress
  frame = tracker.update({ hands: [], face: null, dt: 0.15, buttons });
  assert.ok(frame.dwell.progress >= 0.55);

  // Finish remaining hold -> triggers click
  frame = tracker.update({ hands: [pointing], face: null, dt: 0.4, buttons });
  assert.equal(frame.dwell.clickedId, 'start');

  // Continuing to linger must NOT double-click
  frame = tracker.update({ hands: [pointing], face: null, dt: 1.2, buttons });
  assert.equal(frame.dwell.clickedId, null);
});

test('pinch survives MediaPipe 2-hand array order swaps and preserves secondaryOpenPalm on release frame', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1, activeMargin: 0 });
  const openHand = makeHand({ cx: 0.25, cy: 0.5 });
  const pinchHand = makePinchHand({ cx: 0.72, cy: 0.5, pinchDist: 0.25 });

  let frame = tracker.update({ hands: [openHand, pinchHand], face: null, dt: 0.05 });
  assert.equal(frame.pinch.active, true);

  frame = tracker.update({ hands: [pinchHand, openHand], face: null, dt: 0.05 });
  assert.equal(frame.pinch.active, true);
  assert.equal(frame.pinch.justReleased, false);

  const relaxedRelease = makePinchHand({ cx: 0.26, cy: 0.5, pinchDist: 0.78 });
  frame = tracker.update({ hands: [relaxedRelease, openHand], face: null, dt: 0.05 });
  assert.equal(frame.pinch.justReleased, true);
  assert.ok(frame.secondaryOpenPalm, 'secondaryOpenPalm must stay available on pinchJustReleased frame');
  assert.ok(Math.abs(frame.secondaryOpenPalm.x - 0.25) < 0.05);
});

test('gasMask tolerates a single 0.10s tracking-blip drop and exposes cachedFace coordinates', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1, activeMargin: 0 });
  tracker.update({ hands: [], face: makeFace(0.62, 0.42), dt: 0.016 });

  const leftPalm = makeHand({ cx: 0.58, cy: 0.45 });
  const rightPalm = makeHand({ cx: 0.66, cy: 0.45 });

  for (let i = 0; i < 5; i++) {
    tracker.update({ hands: [leftPalm, rightPalm], face: null, dt: 0.1 });
  }
  let frame = tracker.update({ hands: [leftPalm], face: null, dt: 0.1 });
  assert.ok(frame.gasMask.progress >= 0.55, 'single tracking blip should not wipe mask hold progress');
  assert.ok(frame.cachedFace && Math.abs(frame.cachedFace.x - 0.62) < 0.02);

  let triggered = false;
  for (let i = 0; i < 5; i++) {
    frame = tracker.update({ hands: [leftPalm, rightPalm], face: null, dt: 0.1 });
    if (frame.gasMask.triggered) triggered = true;
  }
  assert.equal(triggered, true);
});
