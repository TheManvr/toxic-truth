import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THRESHOLDS,
  handScale,
  isOpenPalm,
  isFingerGunPose,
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
  // Wrist (0) and MCPs (5, 9, 13, 17)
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

function makeFingerGun({ cx = 0.5, cy = 0.5, scale = 0.1, thumbToIndexMcp = 0.9 } = {}) {
  // Index MCP (5) is at (-0.25, 0.0); place thumb tip (4) directly above at distance thumbToIndexMcp * scale
  return makeHand({
    cx,
    cy,
    scale,
    thumbTipOffset: [-0.25, -thumbToIndexMcp],
    indexTipOffset: [-0.25, -1.9],
    middleTipOffset: [0.0, 0.35],
    ringTipOffset: [0.25, 0.4],
    pinkyTipOffset: [0.45, 0.45],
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

test('isOpenPalm distinguishes open hand from curled/pinching hand', () => {
  assert.equal(isOpenPalm(makeHand()), true);
  assert.equal(isOpenPalm(makePinchHand({ pinchDist: 0.2 })), false);
  assert.equal(isOpenPalm(makeFingerGun()), false);
});

test('shoot requires release past shootExit before refiring and stabilizes aim on pull', () => {
  const tracker = new GestureTracker();
  // Prime aim at cx = 0.4
  const ready = makeFingerGun({ cx: 0.4, cy: 0.5, thumbToIndexMcp: 0.9 });
  let frame = tracker.update({ hands: [ready], face: null, dt: 0.016 });
  const aimBeforeShot = { ...frame.aim };
  assert.equal(frame.shootFired, false);

  // Pull trigger (0.48 < 0.55) with sudden hand jerk cx=0.46 -> should fire and freeze aim
  const firing = makeFingerGun({ cx: 0.46, cy: 0.5, thumbToIndexMcp: 0.48 });
  frame = tracker.update({ hands: [firing], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, true);
  assert.ok(Math.abs(frame.aim.x - aimBeforeShot.x) < 1e-6, 'aim should freeze briefly on trigger pull');

  // Still holding trigger -> must not refire
  frame = tracker.update({ hands: [firing], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, false);

  // Partial release (0.65 < shootExit 0.72) -> still must not re-arm
  const partial = makeFingerGun({ cx: 0.46, cy: 0.5, thumbToIndexMcp: 0.65 });
  tracker.update({ hands: [partial], face: null, dt: 0.016 });
  frame = tracker.update({ hands: [firing], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, false);

  // Full release (0.85 > 0.72) then pull again -> fires second shot
  const released = makeFingerGun({ cx: 0.46, cy: 0.5, thumbToIndexMcp: 0.85 });
  tracker.update({ hands: [released], face: null, dt: 0.016 });
  frame = tracker.update({ hands: [firing], face: null, dt: 0.016 });
  assert.equal(frame.shootFired, true);
});

test('pinch tracks hold duration with hysteresis and separates roles across 2 hands', () => {
  const tracker = new GestureTracker();
  const palmHand = makeHand({ cx: 0.25, cy: 0.5 });
  const pinchHand = makePinchHand({ cx: 0.7, cy: 0.5, pinchDist: 0.25 });

  let frame = tracker.update({ hands: [palmHand, pinchHand], face: null, dt: 0.25 });
  assert.equal(frame.handsCount, 2);
  assert.equal(frame.pinch.active, true);
  assert.equal(frame.pinch.justPressed, true);
  assert.ok(frame.openPalm && Math.abs(frame.openPalm.x - 0.25) < 0.05);
  assert.ok(frame.secondaryOpenPalm && Math.abs(frame.secondaryOpenPalm.x - 0.25) < 0.05);

  // Mid hysteresis distance (0.45 between 0.38 and 0.52) stays pinched
  const midPinch = makePinchHand({ cx: 0.7, cy: 0.5, pinchDist: 0.45 });
  frame = tracker.update({ hands: [palmHand, midPinch], face: null, dt: 0.3 });
  assert.equal(frame.pinch.active, true);
  assert.ok(frame.pinch.holdSec >= DEFAULT_THRESHOLDS.photoHoldSec);

  // Open beyond 0.52 releases
  const openPinch = makePinchHand({ cx: 0.7, cy: 0.5, pinchDist: 0.7 });
  frame = tracker.update({ hands: [palmHand, openPinch], face: null, dt: 0.05 });
  assert.equal(frame.pinch.active, false);
  assert.equal(frame.pinch.justReleased, true);
});

test('gasMask completes 1.0s hold even when hands occlude FaceLandmarker (2.5s cache)', () => {
  const tracker = new GestureTracker();
  // Frame 0: face visible at (0.5, 0.45)
  tracker.update({ hands: [], face: makeFace(0.5, 0.45), dt: 0.016 });

  const leftPalm = makeHand({ cx: 0.45, cy: 0.47 });
  const rightPalm = makeHand({ cx: 0.55, cy: 0.47 });

  let triggeredCount = 0;
  for (let i = 0; i < 12; i++) {
    // Face landmarks dropped (null) due to both hands covering nose/mouth!
    const frame = tracker.update({ hands: [leftPalm, rightPalm], face: null, dt: 0.1 });
    if (frame.gasMask.triggered) triggeredCount++;
  }
  assert.equal(triggeredCount, 1, 'mask must trigger exactly once after 1.0s without refiring');

  // After 2.6s with no face and no hands, cache expires so putting hands up cannot falsely trigger
  tracker.update({ hands: [], face: null, dt: 2.6 });
  let falseTrigger = false;
  for (let i = 0; i < 12; i++) {
    const frame = tracker.update({ hands: [leftPalm, rightPalm], face: null, dt: 0.1 });
    if (frame.gasMask.triggered) falseTrigger = true;
  }
  assert.equal(falseTrigger, false, 'expired face cache must not trigger mask');
});

test('noseDodge maps calibrated neutralNoseY +/- 0.12 to [0, 1]', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1 });
  const cal = { neutralNoseY: 0.5 };

  let frame = tracker.update({ hands: [], face: makeFace(0.5, 0.5), dt: 0.016, calibration: cal });
  assert.ok(Math.abs(frame.noseY - 0.5) < 1e-6);

  frame = tracker.update({ hands: [], face: makeFace(0.5, 0.38), dt: 0.016, calibration: cal });
  assert.ok(Math.abs(frame.noseY - 0.0) < 1e-6);

  frame = tracker.update({ hands: [], face: makeFace(0.5, 0.62), dt: 0.016, calibration: cal });
  assert.ok(Math.abs(frame.noseY - 1.0) < 1e-6);

  frame = tracker.update({ hands: [], face: makeFace(0.5, 0.1), dt: 0.016, calibration: cal });
  assert.equal(frame.noseY, 0);
});

test('dwellClick accumulates 1.0s, survives 0.10s blip, and requires release before refire', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1 });
  const buttons = [{ id: 'start', x: 0.4, y: 0.4, w: 0.2, h: 0.2 }];
  // Place index tip (lm[8]) at (0.5, 0.5)
  const pointing = makeHand({ cx: 0.52, cy: 0.69, scale: 0.1, indexTipOffset: [-0.2, -1.9] });

  let frame = tracker.update({ hands: [pointing], face: null, dt: 0.6, buttons });
  assert.equal(frame.dwell.hoveredId, 'start');
  assert.equal(frame.dwell.clickedId, null);

  // Brief tracking blip (< 0.15s grace) must not reset dwell progress
  frame = tracker.update({ hands: [], face: null, dt: 0.1, buttons });
  assert.ok(frame.dwell.progress >= 0.59);

  // Finish remaining 0.45s -> triggers click
  frame = tracker.update({ hands: [pointing], face: null, dt: 0.45, buttons });
  assert.equal(frame.dwell.clickedId, 'start');

  // Continuing to linger must NOT double-click
  frame = tracker.update({ hands: [pointing], face: null, dt: 1.2, buttons });
  assert.equal(frame.dwell.clickedId, null);
});

test('pinch survives MediaPipe 2-hand array order swaps and preserves secondaryOpenPalm on release frame', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1 });
  const openHand = makeHand({ cx: 0.25, cy: 0.5 });
  const pinchHand = makePinchHand({ cx: 0.72, cy: 0.5, pinchDist: 0.22 });

  // Frame 1: [open, pinch] -> starts pinch
  let frame = tracker.update({ hands: [openHand, pinchHand], face: null, dt: 0.05 });
  assert.equal(frame.pinch.active, true);

  // Frame 2: MediaPipe swaps array order to [pinch, open] -> must NOT drop pinch!
  frame = tracker.update({ hands: [pinchHand, openHand], face: null, dt: 0.05 });
  assert.equal(frame.pinch.active, true);
  assert.equal(frame.pinch.justReleased, false);

  // Frame 3: Pinching hand releases slightly (not yet a full open palm) near Hand A -> secondaryOpenPalm MUST remain populated!
  const relaxedRelease = makePinchHand({ cx: 0.26, cy: 0.5, pinchDist: 0.65 });
  frame = tracker.update({ hands: [relaxedRelease, openHand], face: null, dt: 0.05 });
  assert.equal(frame.pinch.justReleased, true);
  assert.ok(frame.secondaryOpenPalm, 'secondaryOpenPalm must stay available on pinchJustReleased frame');
  assert.ok(Math.abs(frame.secondaryOpenPalm.x - 0.25) < 0.05);
});

test('gasMask tolerates a single 0.10s tracking-blip drop and exposes cachedFace coordinates', () => {
  const tracker = new GestureTracker({ smoothingFrames: 1 });
  tracker.update({ hands: [], face: makeFace(0.62, 0.42), dt: 0.016 });

  const leftPalm = makeHand({ cx: 0.58, cy: 0.45 });
  const rightPalm = makeHand({ cx: 0.66, cy: 0.45 });

  // Hold 0.6s
  for (let i = 0; i < 6; i++) {
    tracker.update({ hands: [leftPalm, rightPalm], face: null, dt: 0.1 });
  }
  // 1-frame overlap blip (only 1 hand detected for 0.10s) -> must NOT reset progress to 0!
  let frame = tracker.update({ hands: [leftPalm], face: null, dt: 0.1 });
  assert.ok(frame.gasMask.progress >= 0.59, 'single tracking blip should not wipe mask hold progress');
  assert.ok(frame.cachedFace && Math.abs(frame.cachedFace.x - 0.62) < 0.02);

  // Finish remaining 0.45s -> triggers cleanly
  let triggered = false;
  for (let i = 0; i < 5; i++) {
    frame = tracker.update({ hands: [leftPalm, rightPalm], face: null, dt: 0.1 });
    if (frame.gasMask.triggered) triggered = true;
  }
  assert.equal(triggered, true);
});
