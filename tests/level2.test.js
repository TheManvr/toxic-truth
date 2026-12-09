import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel2State } from '../src/levels/level2Logic.js';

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
