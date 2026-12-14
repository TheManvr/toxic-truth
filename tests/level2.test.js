import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel2State } from '../src/levels/level2Logic.js';
import { GestureTracker } from '../src/gestures.js';

function emptyInput(overrides = {}) {
  return {
    handsCount: 1,
    openPalm: null,
    secondaryOpenPalm: null,
    pinch: { active: false, justPressed: false, justReleased: false, holdSec: 0, x: null, y: null },
    ...overrides,
  };
}

test('Level 2 initializes 5 photo targets and 5 samples separated by >= 120px', () => {
  const lvl = createLevel2State();
  const s = lvl.getSnapshot();
  assert.equal(s.phase, 'tutorial');
  assert.equal(s.items.length, 10);
  const photos = s.items.filter((i) => i.kind === 'photo');
  const samples = s.items.filter((i) => i.kind === 'sample');
  assert.equal(photos.length, 5);
  assert.equal(samples.length, 5);

  for (let i = 0; i < s.items.length; i++) {
    for (let j = i + 1; j < s.items.length; j++) {
      const a = s.items[i];
      const b = s.items[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(d >= 120, `items ${a.id} and ${b.id} too close (${d.toFixed(1)}px)`);
    }
  }
});

test('Level 2 flashlight discovers items persistently and 0.5s pinch snaps photo without grabbing samples', () => {
  const lvl = createLevel2State();
  lvl.startPlaying();
  const barrel = lvl.getSnapshot().items.find((i) => i.id === 'toxic_waste_barrel');

  // Shine flashlight over barrel
  lvl.update(0.05, emptyInput({ openPalm: { x: barrel.x / 1280, y: barrel.y / 720 } }));
  assert.equal(lvl.getSnapshot().items.find((i) => i.id === 'toxic_waste_barrel').discovered, true);

  // Move flashlight away -> stays discovered!
  lvl.update(0.05, emptyInput({ openPalm: { x: 0.95, y: 0.95 } }));
  assert.equal(lvl.getSnapshot().items.find((i) => i.id === 'toxic_waste_barrel').discovered, true);

  // Pinch over barrel in 1-hand mode for 0.5s -> light stays locked, photo snaps
  const px = barrel.x / 1280;
  const py = barrel.y / 720;
  lvl.update(0.25, emptyInput({
    handsCount: 1,
    pinch: { active: true, justPressed: true, justReleased: false, holdSec: 0.25, x: px, y: py },
  }));
  assert.equal(lvl.getSnapshot().lightPos.locked, true);
  assert.equal(lvl.getSnapshot().draggedSampleId, null);

  const events = lvl.update(0.3, emptyInput({
    handsCount: 1,
    pinch: { active: true, justPressed: false, justReleased: false, holdSec: 0.55, x: px, y: py },
  }));
  const after = lvl.getSnapshot();
  assert.equal(after.photosCount, 1);
  assert.equal(after.items.find((i) => i.id === 'toxic_waste_barrel').collected, true);
  assert.ok(events.some((e) => e.type === 'SFX' && e.id === 'shutter'));
  assert.ok(events.some((e) => e.type === 'VOCAB' && e.id === 'toxic_waste_barrel'));
});

test('Level 2 supports 2-hand movable bottle drag AND 1-hand docked bottle drag until 5+5 win', () => {
  const lvl = createLevel2State();
  lvl.startPlaying();

  // Discover all items first
  for (const item of lvl.getSnapshot().items) {
    lvl.update(0.05, emptyInput({ openPalm: { x: item.x / 1280, y: item.y / 720 } }));
  }

  // Test 2-hand drag on first sample ('claw'): Hand A holds movable bottle at (0.2, 0.5)
  const claw = lvl.getSnapshot().items.find((i) => i.id === 'claw');
  lvl.update(0.05, emptyInput({
    handsCount: 2,
    openPalm: { x: 0.2, y: 0.5 },
    secondaryOpenPalm: { x: 0.2, y: 0.5 },
    pinch: { active: true, justPressed: true, justReleased: false, holdSec: 0.05, x: claw.x / 1280, y: claw.y / 720 },
  }));
  let s = lvl.getSnapshot();
  assert.equal(s.draggedSampleId, 'claw');
  assert.equal(s.lightPos.locked, true);
  assert.equal(s.bottlePos.docked, false);
  assert.ok(Math.abs(s.bottlePos.x - 0.2 * 1280) < 2);

  // Release pinch right over Hand A's movable bottle
  const ev2h = lvl.update(0.05, emptyInput({
    handsCount: 2,
    openPalm: { x: 0.2, y: 0.5 },
    secondaryOpenPalm: { x: 0.2, y: 0.5 },
    pinch: { active: false, justPressed: false, justReleased: true, holdSec: 0, x: 0.2, y: 0.5 },
  }));
  assert.equal(lvl.getSnapshot().samplesCount, 1);
  assert.ok(ev2h.some((e) => e.type === 'VOCAB' && e.id === 'claw'));

  // Collect remaining 4 samples via 1-hand docked bottle & all 5 photos -> wins!
  for (const item of lvl.getSnapshot().items) {
    if (item.collected) continue;
    if (item.kind === 'photo') {
      lvl.update(0.3, emptyInput({
        handsCount: 1,
        pinch: { active: true, justPressed: true, justReleased: false, holdSec: 0.3, x: item.x / 1280, y: item.y / 720 },
      }));
      lvl.update(0.3, emptyInput({
        handsCount: 1,
        pinch: { active: true, justPressed: false, justReleased: false, holdSec: 0.6, x: item.x / 1280, y: item.y / 720 },
      }));
      lvl.update(0.05, emptyInput({
        handsCount: 1,
        pinch: { active: false, justPressed: false, justReleased: true, holdSec: 0, x: item.x / 1280, y: item.y / 720 },
      }));
    } else {
      lvl.update(0.05, emptyInput({
        handsCount: 1,
        pinch: { active: true, justPressed: true, justReleased: false, holdSec: 0.05, x: item.x / 1280, y: item.y / 720 },
      }));
      const bPos = lvl.getSnapshot().bottlePos;
      assert.equal(bPos.docked, true);
      lvl.update(0.05, emptyInput({
        handsCount: 1,
        pinch: { active: false, justPressed: false, justReleased: true, holdSec: 0, x: bPos.x / 1280, y: bPos.y / 720 },
      }));
    }
  }

  const finalSnap = lvl.getSnapshot();
  assert.equal(finalSnap.photosCount, 5);
  assert.equal(finalSnap.samplesCount, 5);
  assert.equal(finalSnap.phase, 'won');
});

test('Level 2 + real GestureTracker 2-hand drag collects sample when pinching hand releases over open-palm bottle', () => {
  function makeHand({ cx, cy, scale = 0.1, pinchDist = null }) {
    const lm = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
    const set = (i, ox, oy) => { lm[i] = { x: cx + ox * scale, y: cy + oy * scale, z: 0 }; };
    set(0, 0, 1.0);
    set(5, -0.25, 0); set(6, -0.25, -0.6); set(7, -0.22, -1.2);
    set(9, 0, 0); set(10, 0, -0.65); set(11, 0, -1.3);
    set(13, 0.25, 0.05); set(14, 0.25, -0.55); set(15, 0.25, -1.1);
    set(17, 0.45, 0.15); set(18, 0.45, -0.4); set(19, 0.45, -0.9);
    if (pinchDist === null) {
      set(4, -0.6, -0.5); set(8, -0.2, -1.9); set(12, 0, -2.0); set(16, 0.25, -1.85); set(20, 0.45, -1.6);
    } else {
      // Center pinch point right at (cx, cy)
      set(4, -pinchDist * 0.5, 0); set(8, pinchDist * 0.5, 0);
      set(12, 0, 0.35); set(16, 0.25, 0.4); set(20, 0.45, 0.45);
    }
    return lm;
  }

  const tracker = new GestureTracker({ smoothingFrames: 1, activeMargin: 0 });
  const lvl = createLevel2State();
  lvl.startPlaying();

  const claw = lvl.getSnapshot().items.find((i) => i.id === 'claw');
  const cx = claw.x / 1280;
  const cy = claw.y / 720;

  // 1. Hand A shines flashlight over claw to discover it
  let g = tracker.update({ hands: [makeHand({ cx, cy })], dt: 0.05 });
  lvl.update(0.05, g);

  // 2. Hand A moves aside (0.28, 0.35) while Hand B pinches claw
  const bottleHand = makeHand({ cx: 0.28, cy: 0.35 });
  g = tracker.update({ hands: [bottleHand, makeHand({ cx, cy, pinchDist: 0.2 })], dt: 0.05 });
  lvl.update(0.05, g);
  assert.equal(lvl.getSnapshot().draggedSampleId, 'claw');

  // 3. Hand B moves directly over Hand A's open palm (0.28, 0.35) and releases pinch
  g = tracker.update({ hands: [bottleHand, makeHand({ cx: 0.28, cy: 0.35, pinchDist: 0.2 })], dt: 0.05 });
  lvl.update(0.05, g);
  g = tracker.update({ hands: [bottleHand, makeHand({ cx: 0.28, cy: 0.35, pinchDist: 0.68 })], dt: 0.05 });
  lvl.update(0.05, g);

  assert.equal(lvl.getSnapshot().samplesCount, 1, 'real 2-hand release over Hand A bottle must collect sample');
});
