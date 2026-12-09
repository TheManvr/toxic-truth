import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel5State } from '../src/levels/level5Logic.js';

function dragItemToSlot(lvl, item, slot) {
  const ev1 = lvl.update(0.05, {
    pinch: { active: true, justPressed: true, justReleased: false, x: item.x / 1280, y: item.y / 720 },
  });
  const ev2 = lvl.update(0.05, {
    pinch: { active: true, justPressed: false, justReleased: false, x: slot.x / 1280, y: slot.y / 720 },
  });
  const ev3 = lvl.update(0.05, {
    pinch: { active: false, justPressed: false, justReleased: true, x: slot.x / 1280, y: slot.y / 720 },
  });
  return [...ev1, ...ev2, ...ev3];
}

test('Level 5 enforces Frame -> Roof -> Tie order and wins with all 5 vocab words unlocked', () => {
  const lvl = createLevel5State();
  lvl.startPlaying();
  let s = lvl.getSnapshot();
  assert.equal(s.phase, 'playing');
  assert.equal(s.timeLeftSec, 90);
  assert.equal(s.buildStep, 'frame');
  assert.equal(s.slots.length, 6);
  assert.equal(s.items.length, 6);

  // Attempting to place a leaf while buildStep === 'frame' MUST reject!
  const leafItem = s.items.find((i) => i.kind === 'leaf');
  const leafSlot = s.slots.find((sl) => sl.kind === 'leaf');
  dragItemToSlot(lvl, leafItem, leafSlot);
  s = lvl.getSnapshot();
  assert.equal(s.slots.find((sl) => sl.id === leafSlot.id).filled, false);
  assert.match(s.feedbackMessage, /frame/i);

  const seenVocab = new Set();
  const collectEvents = (evs) => {
    for (const e of evs) {
      if (e.type === 'VOCAB') seenVocab.add(e.id);
    }
  };

  // Phase 1: Frame (2 large_branch + 1 small_branch)
  for (const kind of ['large_branch', 'large_branch', 'small_branch']) {
    const snap = lvl.getSnapshot();
    const item = snap.items.find((i) => !i.placed && i.kind === kind);
    const slot = snap.slots.find((sl) => !sl.filled && sl.kind === kind);
    collectEvents(dragItemToSlot(lvl, item, slot));
  }
  assert.equal(lvl.getSnapshot().buildStep, 'roof');
  assert.ok(seenVocab.has('branch'));

  // Phase 2: Roof (2 leaf bundles)
  for (let k = 0; k < 2; k++) {
    const snap = lvl.getSnapshot();
    const item = snap.items.find((i) => !i.placed && i.kind === 'leaf');
    const slot = snap.slots.find((sl) => !sl.filled && sl.kind === 'leaf');
    collectEvents(dragItemToSlot(lvl, item, slot));
  }
  assert.equal(lvl.getSnapshot().buildStep, 'tie');
  assert.ok(seenVocab.has('leaf'));

  // Phase 3: Tie (1 rope) -> completes shelter & wins!
  const snapTie = lvl.getSnapshot();
  const ropeItem = snapTie.items.find((i) => !i.placed && i.kind === 'rope');
  const ropeSlot = snapTie.slots.find((sl) => !sl.filled && sl.kind === 'rope');
  collectEvents(dragItemToSlot(lvl, ropeItem, ropeSlot));

  const finalSnap = lvl.getSnapshot();
  assert.equal(finalSnap.buildStep, 'done');
  assert.equal(finalSnap.phase, 'won');
  for (const id of ['branch', 'leaf', 'rope', 'shelter', 'rest']) {
    assert.ok(seenVocab.has(id), `expected vocab "${id}" to unlock`);
  }
});

test('Level 5 loses when the 90-second fog timer runs out', () => {
  const lvl = createLevel5State();
  lvl.startPlaying();
  for (let i = 0; i < 950; i++) {
    lvl.update(0.1, { pinch: { active: false, justPressed: false, justReleased: false } });
    if (lvl.getSnapshot().phase === 'lost') break;
  }
  const s = lvl.getSnapshot();
  assert.equal(s.phase, 'lost');
  assert.equal(s.timeLeftSec, 0);
  assert.match(s.failReason, /fog|time/i);
});
