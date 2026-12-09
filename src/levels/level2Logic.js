const SPOTLIGHT_RADIUS = 195;
const ITEM_HIT_RADIUS = 62;
const PHOTO_HOLD_SEC = 0.5;
const BOTTLE_SNAP_RADIUS = 115;
const DOCKED_BOTTLE = Object.freeze({ x: 135, y: 585 });

const INITIAL_ITEMS = [
  // 5 Photo targets
  { id: 'toxic_waste_barrel', kind: 'photo', label: 'Toxic Barrel', x: 230, y: 230 },
  { id: 'company_logo', kind: 'photo', label: 'Company Logo', x: 460, y: 210 },
  { id: 'dead_fish', kind: 'photo', label: 'Dead Fish', x: 760, y: 220 },
  { id: 'polluted_water', kind: 'photo', label: 'Polluted Water', x: 1040, y: 240 },
  { id: 'footprint', kind: 'photo', label: 'Footprint', x: 310, y: 440 },
  // 5 Sample pickups
  { id: 'claw', kind: 'sample', label: 'Mutant Claw', x: 540, y: 390 },
  { id: 'fang', kind: 'sample', label: 'Broken Fang', x: 760, y: 390 },
  { id: 'scale', kind: 'sample', label: 'Mutant Scale', x: 960, y: 420 },
  { id: 'venom', kind: 'sample', label: 'Toxic Venom', x: 560, y: 565 },
  { id: 'blood_sample', kind: 'sample', label: 'Blood Sample', x: 820, y: 565 },
];

export function createLevel2State() {
  let phase = 'tutorial'; // 'tutorial' | 'playing' | 'won'
  const items = INITIAL_ITEMS.map((item) => ({
    ...item,
    radius: ITEM_HIT_RADIUS,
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
    }
  }

  function findHitItem(px, py, allowedKind = null) {
    let best = null;
    let bestDist = Infinity;
    for (const item of items) {
      if (item.collected || !item.discovered) continue;
      if (allowedKind && item.kind !== allowedKind) continue;
      const d = Math.hypot(px - item.x, py - item.y);
      if (d <= item.radius && d < bestDist) {
        best = item;
        bestDist = d;
      }
    }
    return best;
  }

  function update(dt, input = {}) {
    const events = [];
    if (phase !== 'playing') return events;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    const pinch = input.pinch || {};
    const hasTwoHands = (input.handsCount || 0) >= 2;
    const pinchPx = pinch.x !== null && pinch.x !== undefined ? pinch.x * 1280 : null;
    const pinchPy = pinch.y !== null && pinch.y !== undefined ? pinch.y * 720 : null;

    // 1. Update bottle position before drag release checks ONLY when active hand is present
    //    (preserve last movable bottle position across the release frame so drop distance is accurate)
    if (hasTwoHands && input.secondaryOpenPalm && draggedSampleId) {
      bottlePos.x = input.secondaryOpenPalm.x * 1280;
      bottlePos.y = input.secondaryOpenPalm.y * 720;
      bottlePos.docked = false;
    } else if (!draggedSampleId) {
      bottlePos.x = DOCKED_BOTTLE.x;
      bottlePos.y = DOCKED_BOTTLE.y;
      bottlePos.docked = true;
    }

    // 2. Determine whether flashlight should lock (during sample drag OR 1-hand pinch)
    const shouldLockLight = Boolean(draggedSampleId) || (Boolean(pinch.active) && !hasTwoHands);
    lightPos.locked = shouldLockLight;

    if (!shouldLockLight && input.openPalm) {
      lightPos.x = input.openPalm.x * 1280;
      lightPos.y = input.openPalm.y * 720;
    }

    // 3. Discover any items illuminated by the flashlight cone
    for (const item of items) {
      if (!item.discovered) {
        const d = Math.hypot(lightPos.x - item.x, lightPos.y - item.y);
        if (d <= SPOTLIGHT_RADIUS) {
          item.discovered = true;
        }
      }
    }

    // 4. Handle Sample Dragging vs Photo Pinching (strictly separated by item.kind)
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
      // Check sample pickup first on press (instant grab)
      const hitSample = findHitItem(pinchPx, pinchPy, 'sample');
      if (hitSample && !photoTargetId) {
        draggedSampleId = hitSample.id;
        dragPos = { x: pinchPx, y: pinchPy };
        lightPos.locked = true;
        if (hasTwoHands && input.secondaryOpenPalm) {
          bottlePos.x = input.secondaryOpenPalm.x * 1280;
          bottlePos.y = input.secondaryOpenPalm.y * 720;
          bottlePos.docked = false;
        }
      } else {
        // Check photo target (0.5s hold)
        const hitPhoto = findHitItem(pinchPx, pinchPy, 'photo');
        if (hitPhoto) {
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
          }
        } else {
          photoTargetId = null;
          photoHoldSec = 0;
        }
      }
    } else {
      photoTargetId = null;
      photoHoldSec = 0;
    }

    // 5. Check victory (5 photos + 5 samples)
    if (photosCount >= 5 && samplesCount >= 5 && phase === 'playing') {
      phase = 'won';
      events.push({ type: 'SFX', id: 'levelClear' });
    }

    return events;
  }

  function getSnapshot() {
    return {
      phase,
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
    update,
    getSnapshot,
  };
}
