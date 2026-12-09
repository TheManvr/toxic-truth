export const DEFAULT_THRESHOLDS = Object.freeze({
  minHandScale: 0.02,
  smoothingFrames: 4,
  shootEnter: 0.55,
  shootExit: 0.72,
  aimFreezeSec: 0.12,
  pinchEnter: 0.38,
  pinchExit: 0.52,
  photoHoldSec: 0.5,
  maskHoldSec: 1.0,
  maskGraceSec: 0.18,
  faceCacheSec: 2.5,
  maskZoneMultiplier: 2.2,
  noseRange: 0.12,
  dwellHoldSec: 1.0,
  dwellGraceSec: 0.15,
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
  return dTip > dPip + 0.12 * scale && dTip > dMcp + 0.25 * scale;
}

function isFingerCurled(lm, tipIdx, pipIdx, scale) {
  const wrist = lm[0];
  const dTip = dist2D(wrist, lm[tipIdx]);
  const dPip = dist2D(wrist, lm[pipIdx]);
  return dTip <= dPip + 0.18 * scale;
}

export function isOpenPalm(landmarks, thresholds = DEFAULT_THRESHOLDS) {
  if (!landmarks || landmarks.length < 21) return false;
  const scale = handScale(landmarks, thresholds.minHandScale);
  const indexExt = isFingerExtended(landmarks, 8, 6, 5, scale);
  const middleExt = isFingerExtended(landmarks, 12, 10, 9, scale);
  const ringExt = isFingerExtended(landmarks, 16, 14, 13, scale);
  const pinkyExt = isFingerExtended(landmarks, 20, 18, 17, scale);
  const thumbSpread = dist2D(landmarks[4], landmarks[8]) / scale > thresholds.pinchExit;
  const thumbOut = dist2D(landmarks[4], landmarks[9]) / scale > 0.45;
  return indexExt && middleExt && ringExt && pinkyExt && thumbSpread && thumbOut;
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
    this.palmSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.secondaryPalmSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.pinchSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.noseSmoother = new PointSmoother(this.thresholds.smoothingFrames);
    this.reset();
  }

  setThresholds(partial) {
    this.thresholds = { ...this.thresholds, ...partial };
  }

  reset() {
    this.pointerSmoother.reset();
    this.palmSmoother.reset();
    this.secondaryPalmSmoother.reset();
    this.pinchSmoother.reset();
    this.noseSmoother.reset();

    this.shootArmed = true;
    this.lastStableAim = null;
    this.aimFreezeRemaining = 0;

    this.pinchActive = false;
    this.pinchHoldSec = 0;
    this.pinchHandIndex = -1;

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

    // 2. Analyze each hand
    const handAnalyses = validHands.map((lm, index) => {
      const scale = handScale(lm, t.minHandScale);
      const pinchDist = dist2D(lm[4], lm[8]) / scale;
      const thumbToIndexMcp = dist2D(lm[4], lm[5]) / scale;
      const open = isOpenPalm(lm, t);
      const gun = isFingerGunPose(lm, t);
      return {
        index,
        lm,
        scale,
        pinchDist,
        thumbToIndexMcp,
        open,
        gun,
        indexTip: { x: clamp(lm[8].x, 0, 1), y: clamp(lm[8].y, 0, 1) },
        palmCenter: { x: clamp(lm[9].x, 0, 1), y: clamp(lm[9].y, 0, 1) },
        pinchPoint: {
          x: clamp((lm[4].x + lm[8].x) * 0.5, 0, 1),
          y: clamp((lm[4].y + lm[8].y) * 0.5, 0, 1),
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

    // 5. Pointer, Aim & Shoot (finger-gun thumb drop with 120ms aim-freeze)
    const primaryHand = handAnalyses.find((h) => h.gun) || handAnalyses[0] || null;
    let pointer = null;
    let aim = null;
    let shootFired = false;

    if (this.aimFreezeRemaining > 0) {
      this.aimFreezeRemaining = Math.max(0, this.aimFreezeRemaining - safeDt);
    }

    if (primaryHand) {
      pointer = this.pointerSmoother.push(primaryHand.indexTip);
      const isGun = primaryHand.gun;
      const thumbDist = primaryHand.thumbToIndexMcp;

      if (isGun) {
        if (this.shootArmed && thumbDist < t.shootEnter) {
          shootFired = true;
          this.shootArmed = false;
          this.aimFreezeRemaining = t.aimFreezeSec;
        } else if (!this.shootArmed && thumbDist > t.shootExit) {
          this.shootArmed = true;
        }
      } else if (thumbDist > t.shootExit) {
        this.shootArmed = true;
      }

      if (this.aimFreezeRemaining > 0 && this.lastStableAim) {
        aim = { ...this.lastStableAim };
      } else {
        aim = { ...pointer };
        this.lastStableAim = { ...pointer };
      }
    } else {
      this.pointerSmoother.reset();
      this.lastStableAim = null;
      this.shootArmed = true;
    }

    // 6. Gas Mask (both palms near cached lower-face zone for 1.0s, with blip grace)
    let maskHolding = false;
    let maskTriggered = false;
    let palmsInMaskZone = false;
    if (this.cachedFace && handAnalyses.length >= 2) {
      const zoneRadius = this.cachedFace.radius * t.maskZoneMultiplier;
      const mouthCenter = { x: this.cachedFace.x, y: this.cachedFace.y + 0.03 };
      const d0 = dist2D(handAnalyses[0].palmCenter, mouthCenter);
      const d1 = dist2D(handAnalyses[1].palmCenter, mouthCenter);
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

    // 7. Dwell-click (1.0s with 150ms tracking-blip grace + release-before-refire)
    const dwell = this.#updateDwell(pointer, buttons, buttonSpace, safeDt);

    return {
      handsCount: handAnalyses.length,
      pointer,
      aim,
      shootFired,
      openPalm,
      secondaryOpenPalm,
      relaxedPalm: handAnalyses[0] ? { ...handAnalyses[0].palmCenter } : null,
      pinch: {
        active: this.pinchActive,
        justPressed: pinchJustPressed,
        justReleased: pinchJustReleased,
        holdSec: this.pinchHoldSec,
        x: pinchPos ? pinchPos.x : chosenPinch ? chosenPinch.pinchPoint.x : null,
        y: pinchPos ? pinchPos.y : chosenPinch ? chosenPinch.pinchPoint.y : null,
        handIndex: this.pinchHandIndex,
      },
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
        thumbToIndexMcp: primaryHand ? primaryHand.thumbToIndexMcp : null,
        pinchDist: chosenPinch ? chosenPinch.pinchDist : null,
        isFingerGun: primaryHand ? primaryHand.gun : false,
        isOpenPalm: Boolean(openPalm),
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
