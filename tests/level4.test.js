import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel4State } from '../src/levels/level4Logic.js';

test('Level 4 basket tracks openPalm X, catches 10 good fruits to win, and unlocks all 5 vocab words', () => {
  // Cycle deterministic rng values that produce both fresh (0.1) and ripe (0.45) fruits at predictable X
  const seq = [0.5, 0.1, 0.5, 0.45, 0.5, 0.2, 0.5, 0.55];
  let idx = 0;
  const rng = () => seq[idx++ % seq.length];

  const lvl = createLevel4State(rng);
  const startEv = lvl.startPlaying();
  assert.ok(startEv.some((e) => e.type === 'VOCAB' && e.id === 'hungry'));

  const seenVocab = new Set(startEv.filter((e) => e.type === 'VOCAB').map((e) => e.id));

  for (let i = 0; i < 600; i++) {
    const snap = lvl.getSnapshot();
    const targetGood = snap.fruits.find((f) => f.kind !== 'rotten');
    const aimX = targetGood ? targetGood.x / 1280 : 0.5;
    const events = lvl.update(0.1, { openPalm: { x: aimX, y: 0.7 } });
    for (const e of events) {
      if (e.type === 'VOCAB') seenVocab.add(e.id);
    }
    if (lvl.getSnapshot().phase === 'won') break;
  }

  const finalSnap = lvl.getSnapshot();
  assert.equal(finalSnap.phase, 'won');
  assert.equal(finalSnap.goodCaught, 10);
  for (const id of ['fresh', 'rotten', 'ripe', 'hungry', 'fruit']) {
    assert.ok(seenVocab.has(id), `expected vocab "${id}" to unlock by Level 4 clear`);
  }
});

test('Level 4 catching 3 rotten fruits drains all 3 hearts and causes defeat', () => {
  // Always spawn rotten fruit (kind roll >= 0.65) in center (x roll = 0.5)
  const seq = [0.5, 0.85];
  let idx = 0;
  const rng = () => seq[idx++ % seq.length];

  const lvl = createLevel4State(rng);
  lvl.startPlaying();

  for (let i = 0; i < 400; i++) {
    lvl.update(0.1, { openPalm: { x: 0.5, y: 0.7 } });
    if (lvl.getSnapshot().phase === 'lost') break;
  }

  const snap = lvl.getSnapshot();
  assert.equal(snap.phase, 'lost');
  assert.equal(snap.rottenCaught, 3);
  assert.equal(snap.hearts, 0);
  assert.match(snap.failReason, /rotten|stomach/i);
});
