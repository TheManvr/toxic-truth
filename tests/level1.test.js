import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel1State } from '../src/levels/level1Logic.js';

function advanceUntilVisible(lvl) {
  for (let i = 0; i < 60; i++) {
    lvl.update(0.1, { aim: null, shootFired: false });
    const s = lvl.getSnapshot();
    if (s.mutant.state === 'emerging' || s.mutant.state === 'telegraph' || s.mutant.state === 'lunging') {
      return s;
    }
  }
  throw new Error('Mutant never emerged');
}

test('Level 1 starts with 3 hearts, 12 bullets, 5 mutant HP; hits reduce HP and misses spend bullets', () => {
  const lvl = createLevel1State(() => 0.5);
  let s = lvl.getSnapshot();
  assert.equal(s.phase, 'tutorial');
  assert.equal(s.hearts, 3);
  assert.equal(s.bullets, 12);
  assert.equal(s.mutantHp, 5);

  lvl.startPlaying();
  s = advanceUntilVisible(lvl);

  // Miss shot far away from mutant
  lvl.update(0.016, { aim: { x: 0.02, y: 0.02 }, shootFired: true });
  s = lvl.getSnapshot();
  assert.equal(s.bullets, 11);
  assert.equal(s.mutantHp, 5);

  // Hit shot directly on mutant center
  const targetAim = { x: s.mutant.x / 1280, y: s.mutant.y / 720 };
  const events = lvl.update(0.016, { aim: targetAim, shootFired: true });
  s = lvl.getSnapshot();
  assert.equal(s.bullets, 10);
  assert.equal(s.mutantHp, 4);
  assert.equal(s.mutant.state, 'hit');
  assert.ok(events.some((e) => e.type === 'SFX' && e.id === 'gunshot'));
  assert.ok(events.some((e) => e.type === 'SFX' && e.id === 'monsterGrowl'));
});

test('Level 1 unblocked lunges deal 1 heart damage each and 3 hits cause defeat', () => {
  const lvl = createLevel1State(() => 0.1);
  lvl.startPlaying();

  for (let i = 0; i < 300; i++) {
    lvl.update(0.1, { aim: null, shootFired: false });
    if (lvl.getSnapshot().phase === 'lost') break;
  }
  const s = lvl.getSnapshot();
  assert.equal(s.phase, 'lost');
  assert.equal(s.hearts, 0);
  assert.match(s.failReason, /mutant|mauled/i);
});

test('Level 1 final-bullet killing shot wins instead of losing on Out of ammo', () => {
  const lvl = createLevel1State(() => 0.5);
  lvl.startPlaying();

  // Waste 7 bullets missing, hit 4 times (1 bullet left, 1 HP left)
  for (let miss = 0; miss < 7; miss++) {
    lvl.update(0.016, { aim: { x: 0.01, y: 0.01 }, shootFired: true });
  }
  assert.equal(lvl.getSnapshot().bullets, 5);

  for (let hit = 0; hit < 4; hit++) {
    const s = advanceUntilVisible(lvl);
    lvl.update(0.016, { aim: { x: s.mutant.x / 1280, y: s.mutant.y / 720 }, shootFired: true });
  }
  assert.equal(lvl.getSnapshot().bullets, 1);
  assert.equal(lvl.getSnapshot().mutantHp, 1);

  // 12th bullet kills mutant at 1 HP -> MUST WIN!
  const sBefore = advanceUntilVisible(lvl);
  lvl.update(0.016, { aim: { x: sBefore.mutant.x / 1280, y: sBefore.mutant.y / 720 }, shootFired: true });
  const sAfter = lvl.getSnapshot();
  assert.equal(sAfter.bullets, 0);
  assert.equal(sAfter.mutantHp, 0);
  assert.equal(sAfter.phase, 'won');
});

test('Level 1 missing the 12th bullet while mutant is alive loses with Out of ammo', () => {
  const lvl = createLevel1State(() => 0.5);
  lvl.startPlaying();
  for (let i = 0; i < 12; i++) {
    lvl.update(0.016, { aim: { x: 0.01, y: 0.01 }, shootFired: true });
  }
  const s = lvl.getSnapshot();
  assert.equal(s.bullets, 0);
  assert.equal(s.phase, 'lost');
  assert.match(s.failReason, /ammo|bullet/i);
});

test('Level 1 hidden bush telegraph warns at the exact lane where the mutant emerges next', () => {
  let step = 0;
  const rng = () => [0.05, 0.5, 0.95][step++ % 3];
  const lvl = createLevel1State(rng);
  lvl.startPlaying();

  // During hidden state before emerging, record telegraph lane
  const hiddenSnap = lvl.getSnapshot();
  assert.equal(hiddenSnap.mutant.state, 'hidden');
  const warnedLane = hiddenSnap.mutant.lane;

  const emergedSnap = advanceUntilVisible(lvl);
  assert.equal(emergedSnap.mutant.lane, warnedLane, 'mutant must emerge from the exact lane where ! was shown');

  // Hit mutant -> enters hit -> enters hidden -> record next telegraph lane -> must match next emerge!
  lvl.update(0.016, { aim: { x: emergedSnap.mutant.x / 1280, y: emergedSnap.mutant.y / 720 }, shootFired: true });
  let nextHiddenLane = null;
  for (let i = 0; i < 30; i++) {
    lvl.update(0.1, { aim: null, shootFired: false });
    const s = lvl.getSnapshot();
    if (s.mutant.state === 'hidden') {
      nextHiddenLane = s.mutant.lane;
      break;
    }
  }
  assert.notEqual(nextHiddenLane, null);
  const nextEmerged = advanceUntilVisible(lvl);
  assert.equal(nextEmerged.mutant.lane, nextHiddenLane, 'second emerge lane must match hidden telegraph lane');
  assert.equal(typeof emergedSnap.mutant.variant, 'number');
  assert.notEqual(nextEmerged.mutant.variant, emergedSnap.mutant.variant, 'each mutant appearance must use a distinct monster face');
});

test('Level 1 cycles through 5 completely different mutant variants across a 5-hit battle without repeating', () => {
  const lvl = createLevel1State(() => 0.35);
  lvl.startPlaying();
  const seenVariants = new Set();
  for (let hit = 0; hit < 5; hit++) {
    const s = advanceUntilVisible(lvl);
    seenVariants.add(s.mutant.variant);
    lvl.update(0.016, { aim: { x: s.mutant.x / 1280, y: s.mutant.y / 720 }, shootFired: true });
  }
  assert.equal(lvl.getSnapshot().phase, 'won');
  assert.equal(seenVariants.size, 5, 'all 5 mutant encounters must use 5 distinct monster variants');
});
