import { GestureTracker, DEFAULT_THRESHOLDS, clamp } from './gestures.js';

export function createInputAdapter(config = {}) {
  const tracker = new GestureTracker(config);
  let mode = 'camera';

  // Mouse fallback internal state
  let prevDown = false;
  let holdSec = 0;
  let maskHoldSec = 0;
  let maskArmed = true;
  let keyNoseY = 0.5;
  let lastMouseY = null;

  function setMode(nextMode) {
    mode = nextMode === 'mouse' ? 'mouse' : 'camera';
    reset();
  }

  function getMode() {
    return mode;
  }

  function setThresholds(partial) {
    tracker.setThresholds(partial);
  }

  function reset() {
    tracker.reset();
    prevDown = false;
    holdSec = 0;
    maskHoldSec = 0;
    maskArmed = true;
    keyNoseY = 0.5;
    lastMouseY = null;
  }

  function updateFromCamera(rawTracking, dt, calibration = null, buttons = [], buttonSpace = null) {
    const frame = tracker.update({
      hands: rawTracking?.hands || [],
      face: rawTracking?.face || null,
      dt,
      calibration,
      buttons,
      buttonSpace,
    });
    return { ...frame, mode: 'camera' };
  }

  function updateFromMouse(mouseState = {}, dt = 0.016, buttons = [], buttonSpace = null) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const x = clamp(mouseState.x ?? 0.5, 0, 1);
    const y = clamp(mouseState.y ?? 0.5, 0, 1);
    const down = Boolean(mouseState.down);
    const pendingClick = Boolean(mouseState.pendingClick);
    const keys = mouseState.keys || {};

    const justPressed = (down && !prevDown) || (!down && !prevDown && pendingClick);
    const justReleased = !down && prevDown;
    if (down) {
      holdSec = justPressed ? safeDt : holdSec + safeDt;
    } else {
      holdSec = 0;
    }
    prevDown = down;

    // Button hit-test (mouse clicks immediately on press)
    let hoveredId = null;
    const list = Array.isArray(buttons) ? buttons : [];
    const px = buttonSpace ? x * buttonSpace.width : x;
    const py = buttonSpace ? y * buttonSpace.height : y;
    for (const b of list) {
      if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
        hoveredId = b.id;
        break;
      }
    }
    const clickedId = justPressed && hoveredId ? hoveredId : null;

    // Gas mask: hold 'm' or 'M' for 1.0s
    const maskKey = Boolean(keys.m || keys.M);
    let maskTriggered = false;
    if (maskKey) {
      maskHoldSec += safeDt;
      if (maskArmed && maskHoldSec >= DEFAULT_THRESHOLDS.maskHoldSec) {
        maskTriggered = true;
        maskArmed = false;
      }
    } else {
      maskHoldSec = 0;
      maskArmed = true;
    }

    // Nose dodge: ArrowUp/W or ArrowDown/S adjust vertically and persist on release until mouse moves
    const up = Boolean(keys.ArrowUp || keys.w || keys.W);
    const downKey = Boolean(keys.ArrowDown || keys.s || keys.S);
    if (up || downKey) {
      const speed = 0.85;
      if (up) keyNoseY = clamp(keyNoseY - speed * safeDt, 0, 1);
      if (downKey) keyNoseY = clamp(keyNoseY + speed * safeDt, 0, 1);
    } else if (lastMouseY === null || Math.abs(y - lastMouseY) > 0.002) {
      keyNoseY = y;
    }
    lastMouseY = y;

    const pt = { x, y };
    return {
      mode: 'mouse',
      handsCount: 1,
      pointer: pt,
      aim: pt,
      shootFired: justPressed,
      shootState: {
        armed: !down,
        aiming: !down,
        clenched: down,
      },
      openPalm: pt,
      secondaryOpenPalm: null,
      relaxedPalm: pt,
      pinch: {
        active: down,
        justPressed,
        justReleased,
        holdSec,
        x,
        y,
        handIndex: 0,
      },
      cameraFrame: {
        active: down,
        x,
        y,
        width: 0.22,
        height: 0.22,
        holdSec,
      },
      gasMask: {
        holding: maskKey,
        progress: clamp(maskHoldSec / DEFAULT_THRESHOLDS.maskHoldSec, 0, 1),
        triggered: maskTriggered,
      },
      noseY: keyNoseY,
      rawNose: { x: 0.5, y: keyNoseY },
      dwell: {
        hoveredId,
        progress: hoveredId ? 1 : 0,
        clickedId,
      },
      debug: {
        thumbToIndexMcp: null,
        pinchDist: down ? 0.1 : 1.0,
        isFingerGun: true,
        isOpenPalm: !down,
        faceCached: true,
      },
    };
  }

  return {
    setMode,
    getMode,
    setThresholds,
    reset,
    updateFromCamera,
    updateFromMouse,
  };
}
