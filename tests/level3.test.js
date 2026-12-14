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

test('Level 3 locks gas mask ON during fog run and spawns full-height toxic walls with passable gaps', () => {
  const lvl = createLevel3State(() => 0.5);
  lvl.startPlaying();

  const evOn = lvl.update(0.1, input({ gasMask: { holding: true, progress: 1, triggered: true } }));
  let s = lvl.getSnapshot();
  assert.equal(s.phase, 'playing');
  assert.equal(s.maskOn, true);
  assert.ok(evOn.some((e) => e.type === 'VOCAB' && e.id === 'gas_mask'));

  // Advance until a toxic wall spawns
  for (let i = 0; i < 20; i++) {
    lvl.update(0.1, input({ gasMask: { holding: true, progress: 1, triggered: true }, noseY: 0.1 }));
    if (lvl.getSnapshot().walls.length > 0) break;
  }
  s = lvl.getSnapshot();
  assert.equal(s.maskOn, true, 'mask must stay locked ON');
  assert.ok(s.walls.length >= 1, 'Level 3 must spawn vertical toxic walls');
  const w = s.walls[0];
  assert.ok(w.width >= 70, 'wall should have solid column width');
  assert.ok(w.gapHeight >= 180, 'wall must have a passable gap');
  assert.ok(w.gapTop >= 110 && w.gapBottom <= 650);
});

test('Level 3 colliding with upper/lower toxic wall subtracts 25% oxygen with 1.0s invulnerability and 4 hits lose', () => {
  // Spawn gap near bottom (rng = 0.95) while player stays high at top (noseY = 0.02) -> hits upper wall!
  const lvl = createLevel3State(() => 0.95);
  lvl.startPlaying();
  lvl.update(0.1, input({ gasMask: { holding: true, progress: 1, triggered: true }, noseY: 0.02 }));

  let hits = 0;
  let lastO2 = 100;
  for (let i = 0; i < 500; i++) {
    lvl.update(0.1, input({ noseY: 0.02 }));
    const s = lvl.getSnapshot();
    if (s.oxygen < lastO2) {
      assert.equal(lastO2 - s.oxygen, 25, 'each wall hit must drain exactly 25% oxygen');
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

test('Level 3 steering through wall gaps dodges walls and wins at 20 dodged walls or 60 seconds', () => {
  // Spawn gap centered (rng = 0.5) while player holds center (noseY = 0.5) -> cleanly passes every gap!
  const lvl = createLevel3State(() => 0.5);
  lvl.startPlaying();
  lvl.update(0.1, input({ gasMask: { holding: true, progress: 1, triggered: true }, noseY: 0.5 }));

  for (let i = 0; i < 700; i++) {
    lvl.update(0.1, input({ noseY: 0.5 }));
    if (lvl.getSnapshot().phase === 'won') break;
  }
  const s = lvl.getSnapshot();
  assert.equal(s.phase, 'won');
  assert.equal(s.oxygen, 100, 'passing cleanly through center gap must take zero damage');
  assert.ok(s.dodgedCount >= 20 || s.elapsedSec >= 60);
});
