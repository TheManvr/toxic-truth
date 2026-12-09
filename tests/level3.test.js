import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel3State } from '../src/levels/level3Logic.js';

function input(overrides = {}) {
  return {
    gasMask: { holding: false, progress: 0, triggered: false },
    noseY: 0.5,
    ...overrides,
  };
}

test('Level 3 begins with 5s gas mask warning and loses if mask is not worn in time', () => {
  const lvl = createLevel3State(() => 0.5);
  lvl.startPlaying();
  let s = lvl.getSnapshot();
  assert.equal(s.phase, 'mask_warning');
  assert.equal(s.warningMessage, 'Warning! Toxic gas ahead. Put on your gas mask.');
  assert.equal(s.maskTimerLeft, 5.0);
  assert.equal(s.maskOn, false);

  for (let i = 0; i < 55; i++) {
    lvl.update(0.1, input());
  }
  s = lvl.getSnapshot();
  assert.equal(s.phase, 'lost');
  assert.match(s.failReason, /gas mask|toxic gas/i);
});

test('Level 3 locks gas mask ON during fog run and tracks noseY cleanly', () => {
  const lvl = createLevel3State(() => 0.5);
  lvl.startPlaying();

  const evOn = lvl.update(0.1, input({ gasMask: { holding: true, progress: 1, triggered: true } }));
  let s = lvl.getSnapshot();
  assert.equal(s.phase, 'playing');
  assert.equal(s.maskOn, true);
  assert.ok(evOn.some((e) => e.type === 'VOCAB' && e.id === 'gas_mask'));

  // Repeating mask trigger mid-fog must NOT remove mask!
  lvl.update(0.1, input({ gasMask: { holding: true, progress: 1, triggered: true }, noseY: 0.1 }));
  s = lvl.getSnapshot();
  assert.equal(s.maskOn, true);
  assert.ok(s.playerY < 260, 'playerY should move up toward top lane when noseY=0.1');
});

test('Level 3 cloud hits subtract 25% oxygen with 1.0s invulnerability and 4 hits lose', () => {
  const lvl = createLevel3State(() => 0.5);
  lvl.startPlaying();
  lvl.update(0.1, input({ gasMask: { holding: true, progress: 1, triggered: true } }));

  // Stay centered at noseY=0.5 where rng=0.5 spawns clouds
  let hits = 0;
  let lastO2 = 100;
  for (let i = 0; i < 400; i++) {
    lvl.update(0.1, input({ noseY: 0.5 }));
    const s = lvl.getSnapshot();
    if (s.oxygen < lastO2) {
      assert.equal(lastO2 - s.oxygen, 25, 'each hit must drain exactly 25% oxygen');
      assert.ok(s.invulnTimer >= 0.9 || s.phase === 'lost');
      hits++;
      lastO2 = s.oxygen;
    }
    if (s.phase === 'lost') break;
  }
  assert.equal(hits, 4);
  assert.equal(lvl.getSnapshot().phase, 'lost');
  assert.equal(lvl.getSnapshot().oxygen, 0);
});

test('Level 3 wins upon dodging 20 clouds or surviving 60 seconds', () => {
  // Spawn clouds at bottom (rng = 0.95) while player dodges safely at top (noseY = 0.05)
  const lvl = createLevel3State(() => 0.95);
  lvl.startPlaying();
  lvl.update(0.1, input({ gasMask: { holding: true, progress: 1, triggered: true }, noseY: 0.05 }));

  for (let i = 0; i < 700; i++) {
    lvl.update(0.1, input({ noseY: 0.05 }));
    if (lvl.getSnapshot().phase === 'won') break;
  }
  const s = lvl.getSnapshot();
  assert.equal(s.phase, 'won');
  assert.ok(s.dodgedCount >= 20 || s.elapsedSec >= 60);
});
