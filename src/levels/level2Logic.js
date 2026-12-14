const SPOTLIGHT_RADIUS = 205;
const PHOTO_HIT_RADIUS = 115;
const SAMPLE_HIT_RADIUS = 70;
const PHOTO_HOLD_SEC = 0.5;
const BOTTLE_SNAP_RADIUS = 125;
const DOCKED_BOTTLE = Object.freeze({ x: 135, y: 585 });

const INITIAL_ITEMS = [
  // Phase 1: 5 Photo targets (well-spaced across the dark forest clearing)
  { id: 'toxic_waste_barrel', kind: 'photo', label: 'Toxic Barrel', x: 240, y: 240 },
  { id: 'company_logo', kind: 'photo', label: 'Company Logo', x: 540, y: 210 },
  { id: 'dead_fish', kind: 'photo', label: 'Dead Fish', x: 960, y: 230 },
  { id: 'polluted_water', kind: 'photo', label: 'Polluted Water', x: 860, y: 460 },
  { id: 'footprint', kind: 'photo', label: 'Footprint', x: 340, y: 470 },
  // Phase 2: 5 Biological Samples (around the fallen mutant — separate mini-game!)
  { id: 'claw', kind: 'sample', label: 'Mutant Claw', x: 330, y: 270 },
  { id: 'fang', kind: 'sample', label: 'Broken Fang', x: 640, y: 230 },
  { id: 'scale', kind: 'sample', label: 'Mutant Scale', x: 950, y: 280 },
  { id: 'venom', kind: 'sample', label: 'Toxic Venom', x: 470, y: 480 },
  { id: 'blood_sample', kind: 'sample', label: 'Blood Sample', x: 820, y: 495 },
];

export function createLevel2State() {
  let phase = 'tutorial'; // 'tutorial' | 'playing' | 'sample_tutorial' | 'won'
  let stage = 'photo'; // 'photo' | 'sample'
  const items = INITIAL_ITEMS.map((item) => ({
    ...item,
    radius: item.kind === 'photo' ? PHOTO_HIT_RADIUS : SAMPLE_HIT_RADIUS,
    discovered: false,
    collected: false,
  }));

  const lightPos = { x: 640, y: 360, locked: false };
  const bottlePos = { x: DOCKED_BOTTLE.x, y: DOCKED_BOTTLE.y, docked: true };
  let photoTargetId = null;
  let photoHoldSec = 0;
  let draggedSampleId = null;
  let dragPos = null;
  let photosCount = 0;
  let samplesCount = 0;

  function startPlaying() {
    if (phase === 'tutorial') {
      phase = 'playing';
      stage = 'photo';
    }
  }

  function startSamplePhase() {
    if (phase === 'sample_tutorial') {
      phase = 'playing';
      stage = 'sample';
      photoTargetId = null;
      photoHoldSec = 0;
      draggedSampleId = null;
      dragPos = null;
    }
  }

  function findHitItem(px, py, allowedKind, requireDiscovered = true) {
    let best = null;
    let bestDist = Infinity;
    for (const item of items) {
      if (item.collected || item.kind !== allowedKind) continue;
      if (requireDiscovered && !item.discovered) continue;
      const d = Math.hypot(px - item.x, py - item.y);
      if (d <= item.radius && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  function discoverAround(cx, cy, radius, kind) {
    for (const item of items) {
      if (item.kind !== kind || item.discovered) continue;
      if (Math.hypot(cx - item.x, cy - item.y) <= radius) {
        item.discovered = true;
      }
    }
  }

  function update(dt, input = {}) {
    const events = [];
    if (phase !== 'playing') return events;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    // ------------------------------------------------------------------
    // STAGE 1: PHOTO EVIDENCE MINI-GAME (2-hand camera-frame gesture)
    // ------------------------------------------------------------------
    if (stage === 'photo') {
      draggedSampleId = null;
      dragPos = null;
      const camFrame = input.cameraFrame || {};
      const palm = input.openPalm || input.relaxedPalm;

      if (camFrame.active && camFrame.x !== null && camFrame.x !== undefined) {
        const fx = camFrame.x * 1280;
        const fy = camFrame.y * 720;
        lightPos.x = fx;
        lightPos.y = fy;
        lightPos.locked = false;
        discoverAround(fx, fy, SPOTLIGHT_RADIUS, 'photo');

        const hitPhoto = findHitItem(fx, fy, 'photo', false);
        if (hitPhoto) {
          hitPhoto.discovered = true;
          if (photoTargetId === hitPhoto.id) {
            photoHoldSec += safeDt;
          } else {
            photoTargetId = hitPhoto.id;
            photoHoldSec = safeDt;
          }
          if (photoHoldSec >= PHOTO_HOLD_SEC) {
            hitPhoto.collected = true;
            photosCount += 1;
            photoTargetId = null;
            photoHoldSec = 0;
            events.push({ type: 'SFX', id: 'shutter' });
            events.push({ type: 'FLASH' });
            events.push({ type: 'VOCAB', id: hitPhoto.id });
            if (photosCount >= 5) {
              stage = 'sample';
              phase = 'sample_tutorial';
              events.push({ type: 'SFX', id: 'levelClear' });
            }
          }
        } else {
          photoTargetId = null;
          photoHoldSec = 0;
        }
      } else {
        photoTargetId = null;
        photoHoldSec = 0;
        lightPos.locked = false;
        if (palm) {
          lightPos.x = palm.x * 1280;
          lightPos.y = palm.y * 720;
          discoverAround(lightPos.x, lightPos.y, SPOTLIGHT_RADIUS, 'photo');
        }
      }
      return events;
    }

    // ------------------------------------------------------------------
    // STAGE 2: BIOLOGICAL SAMPLE MINI-GAME (pinch to pick up into bottle)
    // ------------------------------------------------------------------
    const pinch = input.pinch || {};
    const hasTwoHands = (input.handsCount || 0) >= 2;
    const pinchPx = pinch.x !== null && pinch.x !== undefined ? pinch.x * 1280 : null;
    const pinchPy = pinch.y !== null && pinch.y !== undefined ? pinch.y * 720 : null;

    if (hasTwoHands && input.secondaryOpenPalm && draggedSampleId) {
      bottlePos.x = input.secondaryOpenPalm.x * 1280;
      bottlePos.y = input.secondaryOpenPalm.y * 720;
      bottlePos.docked = false;
    } else if (!draggedSampleId) {
      bottlePos.x = DOCKED_BOTTLE.x;
      bottlePos.y = DOCKED_BOTTLE.y;
      bottlePos.docked = true;
    }

    const shouldLockLight = Boolean(draggedSampleId) || (Boolean(pinch.active) && !hasTwoHands);
    lightPos.locked = shouldLockLight;

    const palm = input.openPalm || input.relaxedPalm;
    if (!shouldLockLight && palm) {
      lightPos.x = palm.x * 1280;
      lightPos.y = palm.y * 720;
    }
    discoverAround(lightPos.x, lightPos.y, SPOTLIGHT_RADIUS, 'sample');

    if (draggedSampleId) {
      if (pinch.active && pinchPx !== null && pinchPy !== null) {
        dragPos = { x: pinchPx, y: pinchPy };
      } else if (pinch.justReleased || !pinch.active) {
        const releaseX = pinchPx ?? dragPos?.x ?? 0;
        const releaseY = pinchPy ?? dragPos?.y ?? 0;
        const dBottle = Math.hypot(releaseX - bottlePos.x, releaseY - bottlePos.y);
        if (dBottle <= BOTTLE_SNAP_RADIUS) {
          const sample = items.find((i) => i.id === draggedSampleId);
          if (sample && !sample.collected) {
            sample.collected = true;
            samplesCount += 1;
            events.push({ type: 'SFX', id: 'pickupGood' });
            events.push({ type: 'VOCAB', id: sample.id });
          }
        }
        draggedSampleId = null;
        dragPos = null;
        bottlePos.x = DOCKED_BOTTLE.x;
        bottlePos.y = DOCKED_BOTTLE.y;
        bottlePos.docked = true;
      }
    } else if (pinch.active && pinchPx !== null && pinchPy !== null) {
      const hitSample = findHitItem(pinchPx, pinchPy, 'sample', true);
      if (hitSample) {
        draggedSampleId = hitSample.id;
        dragPos = { x: pinchPx, y: pinchPy };
        lightPos.locked = true;
        if (hasTwoHands && input.secondaryOpenPalm) {
          bottlePos.x = input.secondaryOpenPalm.x * 1280;
          bottlePos.y = input.secondaryOpenPalm.y * 720;
          bottlePos.docked = false;
        }
      }
    }

    if (samplesCount >= 5 && phase === 'playing') {
      phase = 'won';
      events.push({ type: 'SFX', id: 'levelClear' });
    }

    return events;
  }

  function getSnapshot() {
    return {
      phase,
      stage,
      lightPos: { ...lightPos },
      bottlePos: { ...bottlePos },
      items: items.map((i) => ({ ...i })),
      photoTargetId,
      photoHoldProgress: Math.min(1, photoHoldSec / PHOTO_HOLD_SEC),
      draggedSampleId,
      dragPos: dragPos ? { ...dragPos } : null,
      photosCount,
      samplesCount,
    };
  }

  return {
    startPlaying,
    startSamplePhase,
    update,
    getSnapshot,
  };
}
