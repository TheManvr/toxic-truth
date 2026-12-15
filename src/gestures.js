export const DEFAULT_THRESHOLDS = Object.freeze({
  minHandScale: 0.02,
  smoothingFrames: 3,
  activeMargin: 0.16,
  fistCurlMax: 0.92,
  aimFreezeSec: 0.18,
  pinchEnter: 0.48,
  pinchExit: 0.66,
  photoHoldSec: 0.5,
  maskHoldSec: 0.8,
  maskGraceSec: 0.25,
  faceCacheSec: 2.5,
  maskZoneMultiplier: 2.8,
  noseRange: 0.09,
  dwellHoldSec: 0.75,
  dwellGraceSec: 0.25,
});

export function dist2D(a, b) {
  if (!a || !b) return Infinity;
  const dx = (a.x ?? 0) - (b.x ?? 0);
  const dy = (a.y ?? 0) - (b.y ?? 0);
  return Math.hypot(dx, dy);
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function remapActiveZone(value, margin = DEFAULT_THRESHOLDS.activeMargin) {
  const m = clamp(Number.isFinite(margin) ? margin : 0, 0, 0.4);
  if (m <= 0) return clamp(value, 0, 1);
  return clamp((value - m) / (1 - 2 * m), 0, 1);
}

export function handScale(landmarks, minScale = DEFAULT_THRESHOLDS.minHandScale) {
  if (!landmarks || landmarks.length < 10) return minScale;
  const raw = dist2D(landmarks[0], landmarks[9]);
  if (!Number.isFinite(raw) || raw < minScale) return minScale;
  return raw;
}

function isFingerExtended(lm, tipIdx, pipIdx, mcpIdx, scale) {
  const wrist = lm[0];
  const dTip = dist2D(wrist, lm[tipIdx]);
  const dPip = dist2D(wrist, lm[pipIdx]);
  const dMcp = dist2D(wrist, lm[mcpIdx]);
  return dTip > dPip + 0.05 * scale && dTip > dMcp + 0.14 * scale;
}

function isFingerCurled(lm, tipIdx, pipIdx, scale, fistCurlMax = DEFAULT_THRESHOLDS.fistCurlMax) {
  const wrist = lm[0];
  const palm = lm[9];
  const dTip = dist2D(wrist, lm[tipIdx]);
  const dPip = dist2D(wrist, lm[pipIdx]);
  const dPalm = dist2D(palm, lm[tipIdx]) / scale;
  return dTip <= dPip + 0.16 * scale || dPalm <= fistCurlMax;
}

export function isOpenPalm(landmarks, thresholds = DEFAULT_THRESHOLDS) {
  if (!landmarks || landmarks.length < 21) return false;
  const scale = handScale(landmarks, thresholds.minHandScale);
  const extendedCount =
    (isFingerExtended(landmarks, 8, 6, 5, scale) ? 1 : 0) +
    (isFingerExtended(landmarks, 12, 10, 9, scale) ? 1 : 0) +
    (isFingerExtended(landmarks, 16, 14, 13, scale) ? 1 : 0) +
    (isFingerExtended(landmarks, 20, 18, 17, scale) ? 1 : 0);
  // Forgiving: 3+ fingers open (works comfortably even if pinky or thumb tilts slightly)
  return extendedCount >= 3;
}

export function isClosedFist(landmarks, thresholds = DEFAULT_THRESHOLDS) {
  if (!landmarks || landmarks.length < 21) return false;
  const scale = handScale(landmarks, thresholds.minHandScale);
  const curlMax = thresholds.fistCurlMax ?? DEFAULT_THRESHOLDS.fistCurlMax;
  const indexCurled = isFingerCurled(landmarks, 8, 6, scale, curlMax);
  const middleCurled = isFingerCurled(landmarks, 12, 10, scale, curlMax);
  const ringCurled = isFingerCurled(landmarks, 16, 14, scale, curlMax);
  const pinkyCurled = isFingerCurled(landmarks, 20, 18, scale, curlMax);
  const curledCount =
    (indexCurled ? 1 : 0) +
    (middleCurled ? 1 : 0) +
    (ringCurled ? 1 : 0) +
    (pinkyCurled ? 1 : 0);
  // Index must be curled into palm so pinching (index extended to thumb) never falsely reads as a fist
  return indexCurled && curledCount >= 3;
}

export function isPhotoFrameHand(landmarks, thresholds = DEFAULT_THRESHOLDS) {
  if (!landmarks || landmarks.length < 21) return false;
  const scale = handScale(landmarks, thresholds.minHandScale);
  const indexExt = isFingerExtended(landmarks, 8, 6, 5, scale);
  const thumbOut =
    dist2D(landmarks[4], landmarks[5]) / scale > 0.35 ||
    dist2D(landmarks[4], landmarks[8]) / scale > 0.55;
  return indexExt && thumbOut;
}

export function isFingerGunPose(landmarks, thresholds = DEFAULT_THRESHOLDS) {
  if (!landmarks || landmarks.length < 21) return false;
  const scale = handScale(landmarks, thresholds.minHandScale);
  const indexExt = isFingerExtended(landmarks, 8, 6, 5, scale);
  const ringCurled = isFingerCurled(landmarks, 16, 14, scale);
  const pinkyCurled = isFingerCurled(landmarks, 20, 18, scale);
  return indexExt && ringCurled && pinkyCurled;
}

export class PointSmoother {
  constructor(windowSize = DEFAULT_THRESHOLDS.smoothingFrames) {
    this.windowSize = Math.max(1, Math.round(windowSize));
    this.samples = [];
  }

  push(pt) {
    if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
      return this.last();
    }
    this.samples.push({ x: pt.x, y: pt.y });
    if (this.samples.length > this.windowSize) {
      this.samples.shift();
    }
    let sx = 0;
    let sy = 0;
    for (const s of this.samples) {
      sx += s.x;
      sy += s.y;
    }
    return { x: sx / this.samples.length, y: sy / this.samples.length };
  }

  last() {
    if (this.samples.length === 0) return null;
    let sx = 0;
    let sy = 0;
    for (const s of this.samples) {
      sx += s.x;
      sy += s.y;
    }
    return { x: sx / this.samples.length, y: sy / this.samples.length };
  }

  reset() {
    this.samples.length = 0;
  }
}

export class GestureTracker {
  constructor(config = {}) {
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...config };
    this.pointerSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.aimSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.palmSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.secondaryPalmSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.pinchSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.frameSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.noseSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.reset();
  }

  setThresholds(partial) {
    this.thresholds = { ...this.thresholds, ...partial };
  }

  reset() {
    this.pointerSmoother.reset();
    this.aimSmoother.reset();
    this.palmSmoother.reset();
    this.secondaryPalmSmoother.reset();
    this.pinchSmoother.reset();
    this.frameSmoother.reset();
    this.noseSmoother.reset();

    this.shootArmed = false;
    this.lastStableAim = null;
    this.aimFreezeRemaining = 0;

    this.pinchActive = false;
    this.pinchHoldSec = 0;
    this.pinchHandIndex = -1;
    this.cameraFrameHoldSec = 0;

    this.cachedFace = null;
    this.faceCacheAge = Infinity;
    this.maskHoldSec = 0;
    this.maskGraceRemaining = 0;
    this.maskArmed = true;

    this.dwellTargetId = null;
    this.dwellElapsed = 0;
    this.dwellGraceRemaining = 0;
    this.dwellLockedId = null;
  }

  update({ hands = [], face = null, dt = 0.016, calibration = null, buttons = [], buttonSpace = null } = {}) {
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const t = this.thresholds;
    const validHands = Array.isArray(hands)
      ? hands.filter((h) => Array.isArray(h) && h.length >= 21)
      : [];

    // 1. Face & Nose tracking + 2.5s face cache for occlusion resilience
    let rawNose = null;
    let noseY = null;
    if (Array.isArray(face) && face.length > 1 && face[1]) {
      const smoothedNose = this.noseSmoother.push({ x: face[1].x, y: face[1].y });
      rawNose = smoothedNose;
      const faceWidth =
        face.length > 454 && face[234] && face[454]
          ? Math.max(dist2D(face[234], face[454]) * 0.5, 0.07)
          : 0.09;
      this.cachedFace = { x: smoothedNose.x, y: smoothedNose.y, radius: faceWidth };
      this.faceCacheAge = 0;

      const neutralY = calibration?.neutralNoseY ?? 0.5;
      const range = calibration?.noseRange ?? t.noseRange;
      noseY = clamp((smoothedNose.y - (neutralY - range)) / (2 * range), 0, 1);
    } else {
      this.faceCacheAge += safeDt;
      if (this.faceCacheAge > t.faceCacheSec) {
        this.cachedFace = null;
      }
    }

    // 2. Analyze each hand (remap screen points via activeMargin for effortless full-screen reach)
    const margin = t.activeMargin;
    const handAnalyses = validHands.map((lm, index) => {
      const scale = handScale(lm, t.minHandScale);
      const pinchDist = dist2D(lm[4], lm[8]) / scale;
      const open = isOpenPalm(lm, t);
      const fist = isClosedFist(lm, t);
      const photoFrameHand = isPhotoFrameHand(lm, t);
      const rawPalmCenter = { x: clamp(lm[9].x, 0, 1), y: clamp(lm[9].y, 0, 1) };
      const rawPinchX = (lm[4].x + lm[8].x) * 0.5;
      const rawPinchY = (lm[4].y + lm[8].y) * 0.5;

      return {
        index,
        lm,
        scale,
        pinchDist,
        open,
        fist,
        photoFrameHand,
        rawPalmCenter,
        indexTip: {
          x: remapActiveZone(lm[8].x, margin),
          y: remapActiveZone(lm[8].y, margin),
        },
        palmCenter: {
          x: remapActiveZone(lm[9].x, margin),
          y: remapActiveZone(lm[9].y, margin),
        },
        pinchPoint: {
          x: remapActiveZone(rawPinchX, margin),
          y: remapActiveZone(rawPinchY, margin),
        },
      };
    });

    // 3. Pinch detection with hysteresis + spatial matching (immune to MediaPipe 2-hand index swaps)
    let pinchJustPressed = false;
    let pinchJustReleased = false;
    let releasedPinchIndex = -1;
    let chosenPinch = null;
    if (handAnalyses.length > 0) {
      if (this.pinchActive) {
        const lastPinchPt = this.pinchSmoother.last();
        const stillPinching = handAnalyses.filter((h) => h.pinchDist <= t.pinchExit);
        if (stillPinching.length > 0) {
          chosenPinch = lastPinchPt
            ? stillPinching.reduce((best, cur) =>
                dist2D(cur.pinchPoint, lastPinchPt) < dist2D(best.pinchPoint, lastPinchPt) ? cur : best
              )
            : stillPinching[0];
        } else if (lastPinchPt) {
          chosenPinch = handAnalyses.reduce((best, cur) =>
            dist2D(cur.pinchPoint, lastPinchPt) < dist2D(best.pinchPoint, lastPinchPt) ? cur : best
          );
        } else {
          chosenPinch = handAnalyses[0];
        }
      } else {
        chosenPinch = handAnalyses.reduce((best, cur) =>
          cur.pinchDist < best.pinchDist ? cur : best
        );
      }
    }

    let pinchPos = null;
    if (chosenPinch) {
      if (!this.pinchActive && chosenPinch.pinchDist < t.pinchEnter) {
        this.pinchActive = true;
        this.pinchHoldSec = safeDt;
        this.pinchHandIndex = chosenPinch.index;
        pinchJustPressed = true;
        pinchPos = this.pinchSmoother.push(chosenPinch.pinchPoint);
      } else if (this.pinchActive) {
        if (chosenPinch.pinchDist > t.pinchExit) {
          releasedPinchIndex = chosenPinch.index;
          this.pinchActive = false;
          this.pinchHoldSec = 0;
          this.pinchHandIndex = -1;
          pinchJustReleased = true;
          pinchPos = { ...chosenPinch.pinchPoint };
          this.pinchSmoother.reset();
        } else {
          this.pinchHoldSec += safeDt;
          this.pinchHandIndex = chosenPinch.index;
          pinchPos = this.pinchSmoother.push(chosenPinch.pinchPoint);
        }
      }
    } else if (this.pinchActive) {
      this.pinchActive = false;
      this.pinchHoldSec = 0;
      this.pinchHandIndex = -1;
      pinchJustReleased = true;
      this.pinchSmoother.reset();
    }

    // 4. Open palm & secondary open palm (prioritize non-pinching open palm; preserve across release frame)
    const excludedIdx = this.pinchActive ? this.pinchHandIndex : pinchJustReleased ? releasedPinchIndex : -1;
    const openHands = handAnalyses.filter((h) => h.open && h.index !== excludedIdx);
    let openPalm = null;
    let secondaryOpenPalm = null;
    if (openHands.length > 0) {
      openPalm = this.palmSmoother.push(openHands[0].palmCenter);
      if (this.pinchActive || pinchJustReleased) {
        secondaryOpenPalm = openPalm;
      } else if (openHands.length > 1) {
        secondaryOpenPalm = this.secondaryPalmSmoother.push(openHands[1].palmCenter);
      } else {
        this.secondaryPalmSmoother.reset();
      }
    } else {
      this.palmSmoother.reset();
      this.secondaryPalmSmoother.reset();
    }

    // 5. Pointer, Strict Open-Hand Aim & Closed-Fist Shooting
    const primaryHand = handAnalyses[0] || null;
    let pointer = null;
    let aim = null;
    let shootFired = false;
    let aimingOpen = false;
    let fistClenched = false;

    if (this.aimFreezeRemaining > 0) {
      this.aimFreezeRemaining = Math.max(0, this.aimFreezeRemaining - safeDt);
    }

    if (primaryHand) {
      pointer = this.pointerSmoother.push(primaryHand.indexTip);
      aimingOpen = primaryHand.open && !primaryHand.fist;
      fistClenched = primaryHand.fist;

      if (aimingOpen) {
        this.shootArmed = true;
        const smoothedPalmAim = this.aimSmoother.push(primaryHand.palmCenter);
        if (this.aimFreezeRemaining > 0 && this.lastStableAim) {
          aim = { ...this.lastStableAim };
        } else {
          aim = { ...smoothedPalmAim };
          this.lastStableAim = { ...smoothedPalmAim };
        }
      } else {
        if (this.shootArmed && fistClenched) {
          shootFired = true;
          this.shootArmed = false;
          this.aimFreezeRemaining = t.aimFreezeSec;
        }
        // Keep aim strictly locked on last open-hand aim while curling or holding a fist (zero drift!)
        aim = this.lastStableAim ? { ...this.lastStableAim } : { ...primaryHand.palmCenter };
      }
    } else {
      this.pointerSmoother.reset();
      this.aimSmoother.reset();
      this.lastStableAim = null;
      this.shootArmed = false;
    }

    // 6. Camera-Frame Gesture (two hands framing a photo viewfinder around a target)
    let cameraFrame = { active: false, x: null, y: null, width: 0, height: 0, holdSec: 0 };
    if (handAnalyses.length >= 2) {
      const h0 = handAnalyses[0];
      const h1 = handAnalyses[1];
      const sep = dist2D(h0.palmCenter, h1.palmCenter);
      if (h0.photoFrameHand && h1.photoFrameHand && sep >= 0.08 && sep <= 0.88) {
        this.cameraFrameHoldSec += safeDt;
        const center = this.frameSmoother.push({
          x: (h0.palmCenter.x + h1.palmCenter.x) * 0.5,
          y: (h0.palmCenter.y + h1.palmCenter.y) * 0.5,
        });
        cameraFrame = {
          active: true,
          x: center.x,
          y: center.y,
          width: Math.max(0.18, Math.abs(h1.palmCenter.x - h0.palmCenter.x)),
          height: Math.max(0.18, Math.abs(h1.palmCenter.y - h0.palmCenter.y) + 0.14),
          holdSec: this.cameraFrameHoldSec,
        };
      } else {
        this.cameraFrameHoldSec = 0;
        this.frameSmoother.reset();
      }
    } else {
      this.cameraFrameHoldSec = 0;
      this.frameSmoother.reset();
    }

    // 7. Gas Mask (both raw palms near cached lower-face zone, with blip grace)
    let maskHolding = false;
    let maskTriggered = false;
    let palmsInMaskZone = false;
    if (this.cachedFace && handAnalyses.length >= 2) {
      const zoneRadius = this.cachedFace.radius * t.maskZoneMultiplier;
      const mouthCenter = { x: this.cachedFace.x, y: this.cachedFace.y + 0.03 };
      const d0 = dist2D(handAnalyses[0].rawPalmCenter, mouthCenter);
      const d1 = dist2D(handAnalyses[1].rawPalmCenter, mouthCenter);
      palmsInMaskZone = d0 <= zoneRadius && d1 <= zoneRadius;
    }

    if (palmsInMaskZone) {
      maskHolding = true;
      this.maskGraceRemaining = t.maskGraceSec;
      this.maskHoldSec += safeDt;
      if (this.maskArmed && this.maskHoldSec >= t.maskHoldSec) {
        maskTriggered = true;
        this.maskArmed = false;
      }
    } else if (this.maskHoldSec > 0 && this.maskGraceRemaining > 0 && this.cachedFace) {
      this.maskGraceRemaining -= safeDt;
      if (this.maskGraceRemaining <= 0) {
        this.maskHoldSec = 0;
        this.maskArmed = true;
      }
    } else {
      this.maskHoldSec = 0;
      this.maskGraceRemaining = 0;
      this.maskArmed = true;
    }

    // 7. Dwell-click (0.75s with 250ms tracking-blip grace + release-before-refire)
    const dwell = this.#updateDwell(pointer, buttons, buttonSpace, safeDt);

    return {
      handsCount: handAnalyses.length,
      pointer,
      aim,
      shootFired,
      shootState: {
        armed: this.shootArmed,
        aiming: aimingOpen,
        clenched: fistClenched,
      },
      openPalm,
      secondaryOpenPalm,
      relaxedPalm: primaryHand ? { ...primaryHand.palmCenter } : null,
      pinch: {
        active: this.pinchActive,
        justPressed: pinchJustPressed,
        justReleased: pinchJustReleased,
        holdSec: this.pinchHoldSec,
        x: pinchPos ? pinchPos.x : chosenPinch ? chosenPinch.pinchPoint.x : null,
        y: pinchPos ? pinchPos.y : chosenPinch ? chosenPinch.pinchPoint.y : null,
        handIndex: this.pinchHandIndex,
      },
      cameraFrame,
      gasMask: {
        holding: maskHolding,
        progress: clamp(this.maskHoldSec / t.maskHoldSec, 0, 1),
        triggered: maskTriggered,
      },
      noseY,
      rawNose,
      cachedFace: this.cachedFace ? { ...this.cachedFace } : null,
      dwell,
      debug: {
        isOpenPalm: Boolean(openPalm),
        isClosedFist: primaryHand ? primaryHand.fist : false,
        shootArmed: this.shootArmed,
        pinchDist: chosenPinch ? chosenPinch.pinchDist : null,
        faceCached: Boolean(this.cachedFace),
      },
    };
  }

  #updateDwell(pointer, buttons, buttonSpace, dt) {
    const t = this.thresholds;
    const list = Array.isArray(buttons) ? buttons : [];
    let hoveredId = null;

    if (pointer && list.length > 0) {
      const px = buttonSpace ? pointer.x * buttonSpace.width : pointer.x;
      const py = buttonSpace ? pointer.y * buttonSpace.height : pointer.y;
      for (const b of list) {
        if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
          hoveredId = b.id;
          break;
        }
      }
    }

    let clickedId = null;
    if (hoveredId) {
      this.dwellGraceRemaining = t.dwellGraceSec;
      if (hoveredId !== this.dwellTargetId) {
        this.dwellTargetId = hoveredId;
        this.dwellElapsed = dt;
        if (this.dwellLockedId !== hoveredId) {
          this.dwellLockedId = null;
        }
      } else {
        this.dwellElapsed += dt;
      }

      if (this.dwellLockedId !== hoveredId && this.dwellElapsed >= t.dwellHoldSec) {
        clickedId = hoveredId;
        this.dwellLockedId = hoveredId;
      }
    } else if (this.dwellTargetId && this.dwellGraceRemaining > 0) {
      this.dwellGraceRemaining -= dt;
      if (this.dwellGraceRemaining <= 0) {
        this.dwellTargetId = null;
        this.dwellElapsed = 0;
        this.dwellLockedId = null;
      }
    } else {
      this.dwellTargetId = null;
      this.dwellElapsed = 0;
      this.dwellLockedId = null;
    }

    const progress =
      this.dwellTargetId && this.dwellLockedId !== this.dwellTargetId
        ? clamp(this.dwellElapsed / t.dwellHoldSec, 0, 1)
        : 0;

    return {
      hoveredId: this.dwellTargetId,
      progress,
      clickedId,
    };
  }
}
