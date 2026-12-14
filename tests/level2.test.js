import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel2State } from '../src/levels/level2Logic.js';
import { GestureTracker } from '../src/gestures.js';

function emptyInput(overrides = {}) {
  return {
    mode: 'camera',
    handsCount: 1,
    openPalm: null,
    secondaryOpenPalm: null,
    cameraFrame: { active: false, x: null, y: null, width: 0, height: 0, holdSec: 0 },
    pinch: { active: false, justPressed: false, justReleased: false, holdSec: 0, x: null, y: null },
    ...overrides,
  };
}

test('Level 2 starts in Photo Phase (5 photos only), then transitions to separate Sample Phase (5 samples)', () => {
  const lvl = createLevel2State();
  const s = lvl.getSnapshot();
  assert.equal(s.phase, 'tutorial');
  assert.equal(s.stage, 'photo');
  assert.equal(s.items.length, 10);

  const photos = s.items.filter((i) => i.kind === 'photo');
  const samples = s.items.filter((i) => i.kind === 'sample');
  assert.equal(photos.length, 5);
  assert.equal(samples.length, 5);

  // Pairwise distance within each phase >= 140px
  for (const group of [photos, samples]) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const d = Math.hypot(group[i].x - group[j].x, group[i].y - group[j].y);
        assert.ok(d >= 140, `items ${group[i].id} and ${group[j].id} too close (${d.toFixed(1)}px)`);
      }
    }
  }
});

test('Level 2 Photo Phase uses camera-frame gesture (cannot grab samples yet), then unlocks Sample Phase', () => {
  const lvl = createLevel2State();
  lvl.startPlaying();
  assert.equal(lvl.getSnapshot().stage, 'photo');

  // Trying to pinch a sample during Photo Phase must NOT grab it!
  const claw = lvl.getSnapshot().items.find((i) => i.id === 'claw');
  lvl.update(0.05, emptyInput({ openPalm: { x: claw.x / 1280, y: claw.y / 720 } }));
  lvl.update(0.05, emptyInput({
    pinch: { active: true, justPressed: true, justReleased: false, holdSec: 0.05, x: claw.x / 1280, y: claw.y / 720 },
  }));
  assert.equal(lvl.getSnapshot().draggedSampleId, null, 'samples must not be grabbable during Photo Phase');

  // Complete all 5 photos using the two-hand cameraFrame gesture (0.5s hold over each photo target)
  const photoIds = ['toxic_waste_barrel', 'company_logo', 'dead_fish', 'polluted_water', 'footprint'];
  for (const pid of photoIds) {
    const target = lvl.getSnapshot().items.find((i) => i.id === pid);
    const fx = target.x / 1280;
    const fy = target.y / 720;
    // Shine flashlight or frame directly to discover
    lvl.update(0.05, emptyInput({ openPalm: { x: fx, y: fy } }));
    // Hold camera-frame gesture for 0.55s
    lvl.update(0.3, emptyInput({
      handsCount: 2,
      cameraFrame: { active: true, x: fx, y: fy, width: 0.25, height: 0.2, holdSec: 0.3 },
    }));
    const evs = lvl.update(0.3, emptyInput({
      handsCount: 2,
      cameraFrame: { active: true, x: fx, y: fy, width: 0.25, height: 0.2, holdSec: 0.6 },
    }));
    assert.ok(evs.some((e) => e.type === 'SFX' && e.id === 'shutter'));
    assert.ok(evs.some((e) => e.type === 'VOCAB' && e.id === pid));
  }

  // Should transition to Sample Phase tutorial (separate mini-game!)
  let snap = lvl.getSnapshot();
  assert.equal(snap.photosCount, 5);
  assert.equal(snap.stage, 'sample');
  assert.equal(snap.phase, 'sample_tutorial');

  // Start Sample Phase and collect all 5 samples via pinch-and-pick-up into bottle
  lvl.startSamplePhase();
  assert.equal(lvl.getSnapshot().phase, 'playing');

  const sampleIds = ['claw', 'fang', 'scale', 'venom', 'blood_sample'];
  for (const sid of sampleIds) {
    const item = lvl.getSnapshot().items.find((i) => i.id === sid);
    const sx = item.x / 1280;
    const sy = item.y / 720;
    lvl.update(0.05, emptyInput({ openPalm: { x: sx, y: sy } }));
    lvl.update(0.05, emptyInput({
      handsCount: 1,
      pinch: { active: true, justPressed: true, justReleased: false, holdSec: 0.05, x: sx, y: sy },
    }));
    assert.equal(lvl.getSnapshot().draggedSampleId, sid);
    const bPos = lvl.getSnapshot().bottlePos;
    const evDrop = lvl.update(0.05, emptyInput({
      handsCount: 1,
      pinch: { active: false, justPressed: false, justReleased: true, holdSec: 0, x: bPos.x / 1280, y: bPos.y / 720 },
    }));
    assert.ok(evDrop.some((e) => e.type === 'VOCAB' && e.id === sid));
  }

  const finalSnap = lvl.getSnapshot();
  assert.equal(finalSnap.photosCount, 5);
  assert.equal(finalSnap.samplesCount, 5);
  assert.equal(finalSnap.phase, 'won');
});

test('Level 2 + real GestureTracker camera-frame gesture takes photo AND 2-hand pinch picks up sample into bottle', () => {
  function makeHand({ cx, cy, scale = 0.1, mode = 'open', pinchDist = 0.2 }) {
    const lm = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
    const set = (i, ox, oy) => { lm[i] = { x: cx + ox * scale, y: cy + oy * scale, z: 0 }; };
    set(0, 0, 1.0);
    set(5, -0.25, 0); set(6, -0.25, -0.6); set(7, -0.22, -1.2);
    set(9, 0, 0); set(10, 0, -0.65); set(11, 0, -1.3);
    set(13, 0.25, 0.05); set(14, 0.25, -0.55); set(15, 0.25, -1.1);
    set(17, 0.45, 0.15); set(18, 0.45, -0.4); set(19, 0.45, -0.9);
    if (mode === 'open') {
      set(4, -0.6, -0.5); set(8, -0.2, -1.9); set(12, 0, -2.0); set(16, 0.25, -1.85); set(20, 0.45, -1.6);
    } else if (mode === 'lframe') {
      // L-shape photo-frame hand (thumb & index extended, other fingers relaxed/curled)
      set(4, 0.75, 0.0); set(8, -0.22, -1.9); set(12, 0, 0.35); set(16, 0.25, 0.4); set(20, 0.45, 0.45);
    } else if (mode === 'pinch') {
      set(4, -pinchDist * 0.5, 0); set(8, pinchDist * 0.5, 0);
      set(12, 0, 0.35); set(16, 0.25, 0.4); set(20, 0.45, 0.45);
    }
    return lm;
  }

  const tracker = new GestureTracker({ smoothingFrames: 1, activeMargin: 0 });
  const lvl = createLevel2State();
  lvl.startPlaying();

  // Frame the first photo target ('toxic_waste_barrel') with two L-frame hands centered on it
  const barrel = lvl.getSnapshot().items.find((i) => i.id === 'toxic_waste_barrel');
  const bx = barrel.x / 1280;
  const by = barrel.y / 720;
  const leftFrame = makeHand({ cx: bx - 0.12, cy: by, mode: 'lframe' });
  const rightFrame = makeHand({ cx: bx + 0.12, cy: by, mode: 'lframe' });

  let g = tracker.update({ hands: [leftFrame, rightFrame], dt: 0.3 });
  assert.equal(g.cameraFrame.active, true, 'two L-shape hands should activate cameraFrame gesture');
  lvl.update(0.3, g);
  g = tracker.update({ hands: [leftFrame, rightFrame], dt: 0.3 });
  lvl.update(0.3, g);
  assert.equal(lvl.getSnapshot().photosCount, 1, 'cameraFrame hold over target must snap photo');

  // Finish remaining 4 photos via synthetic input to enter Sample Phase
  for (const item of lvl.getSnapshot().items.filter((i) => i.kind === 'photo' && !i.collected)) {
    const fx = item.x / 1280;
    const fy = item.y / 720;
    lvl.update(0.6, emptyInput({ handsCount: 2, cameraFrame: { active: true, x: fx, y: fy, width: 0.25, height: 0.2, holdSec: 0.6 } }));
  }
  lvl.startSamplePhase();

  // Pick up 'claw' with real GestureTracker 2-hand pinch and release over open-palm bottle
  const claw = lvl.getSnapshot().items.find((i) => i.id === 'claw');
  const cx = claw.x / 1280;
  const cy = claw.y / 720;
  g = tracker.update({ hands: [makeHand({ cx, cy, mode: 'open' })], dt: 0.05 });
  lvl.update(0.05, g);

  const bottleHand = makeHand({ cx: 0.28, cy: 0.35, mode: 'open' });
  g = tracker.update({ hands: [bottleHand, makeHand({ cx, cy, mode: 'pinch', pinchDist: 0.2 })], dt: 0.05 });
  lvl.update(0.05, g);
  assert.equal(lvl.getSnapshot().draggedSampleId, 'claw');

  g = tracker.update({ hands: [bottleHand, makeHand({ cx: 0.28, cy: 0.35, mode: 'pinch', pinchDist: 0.2 })], dt: 0.05 });
  lvl.update(0.05, g);
  g = tracker.update({ hands: [bottleHand, makeHand({ cx: 0.28, cy: 0.35, mode: 'pinch', pinchDist: 0.78 })], dt: 0.05 });
  lvl.update(0.05, g);

  assert.equal(lvl.getSnapshot().samplesCount, 1);
});
