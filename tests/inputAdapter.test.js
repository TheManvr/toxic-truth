import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputAdapter } from '../src/inputAdapter.js';

test('mouse fallback maps cursor, shoot, pinch hold/release, gas mask M-hold, noseY, and instant click', () => {
  const adapter = createInputAdapter();
  adapter.setMode('mouse');
  assert.equal(adapter.getMode(), 'mouse');

  const buttons = [{ id: 'play', x: 400, y: 300, w: 200, h: 80 }];
  const buttonSpace = { width: 1280, height: 720 };

  // Frame 1: Move over button & press left mouse
  let frame = adapter.updateFromMouse(
    { x: 500 / 1280, y: 340 / 720, down: true, keys: {} },
    0.1,
    buttons,
    buttonSpace
  );
  assert.equal(frame.mode, 'mouse');
  assert.equal(frame.shootFired, true);
  assert.equal(frame.pinch.active, true);
  assert.equal(frame.pinch.justPressed, true);
  assert.equal(frame.dwell.clickedId, 'play');
  assert.ok(Math.abs(frame.openPalm.x - 500 / 1280) < 1e-6);

  // Frame 2: Continue holding mouse -> no double shoot, holdSec increases
  frame = adapter.updateFromMouse(
    { x: 500 / 1280, y: 340 / 720, down: true, keys: {} },
    0.5,
    buttons,
    buttonSpace
  );
  assert.equal(frame.shootFired, false);
  assert.ok(frame.pinch.holdSec >= 0.55);

  // Frame 3: Release mouse -> pinch.justReleased true
  frame = adapter.updateFromMouse(
    { x: 500 / 1280, y: 340 / 720, down: false, keys: {} },
    0.05,
    buttons,
    buttonSpace
  );
  assert.equal(frame.pinch.active, false);
  assert.equal(frame.pinch.justReleased, true);

  // Hold 'm' key for 1.0s -> gasMask.triggered fires once
  let maskTriggers = 0;
  for (let i = 0; i < 12; i++) {
    frame = adapter.updateFromMouse(
      { x: 0.5, y: 0.25, down: false, keys: { m: true } },
      0.1,
      [],
      buttonSpace
    );
    if (frame.gasMask.triggered) maskTriggers++;
  }
  assert.equal(maskTriggers, 1);

  // Mouse Y directly drives noseY when no arrow keys pressed
  assert.ok(Math.abs(frame.noseY - 0.25) < 1e-6);

  // ArrowUp moves noseY upward
  const prevY = frame.noseY;
  frame = adapter.updateFromMouse(
    { x: 0.5, y: 0.25, down: false, keys: { ArrowUp: true } },
    0.2,
    [],
    buttonSpace
  );
  assert.ok(frame.noseY < prevY);

  // Releasing ArrowUp with stationary mouse MUST preserve noseY (not snap back to 0.25!)
  const heldY = frame.noseY;
  frame = adapter.updateFromMouse(
    { x: 0.5, y: 0.25, down: false, keys: {} },
    0.05,
    [],
    buttonSpace
  );
  assert.ok(Math.abs(frame.noseY - heldY) < 1e-6, 'releasing ArrowUp must not snap noseY back to stationary mouse Y');

  // Rapid single-frame click latched via pendingClick fires even when down is already false
  frame = adapter.updateFromMouse(
    { x: 500 / 1280, y: 340 / 720, down: false, pendingClick: true, keys: {} },
    0.016,
    buttons,
    buttonSpace
  );
  assert.equal(frame.shootFired, true);
  assert.equal(frame.dwell.clickedId, 'play');
});
