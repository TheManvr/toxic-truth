const MIN_Y = 140;
const MAX_Y = 610;
const PLAYER_X = 240;
const PLAYER_RADIUS = 26;
const SURVIVE_GOAL_SEC = 60;
const DODGE_GOAL = 20;
const WALL_WIDTH = 94;
const GAP_HEIGHT = 212;
const GAP_MIN_CENTER = 228;
const GAP_MAX_CENTER = 528;

export function createLevel3State(rng = Math.random) {
  let phase = 'tutorial'; // 'tutorial' | 'mask_warning' | 'playing' | 'won' | 'lost'
  const warningMessage = 'Warning! Toxic gas ahead. Put on your gas mask.';
  let maskTimerLeft = 5.0;
  let maskProgress = 0;
  let maskOn = false;
  let playerY = (MIN_Y + MAX_Y) * 0.5;
  let oxygen = 100;
  let invulnTimer = 0;
  let elapsedSec = 0;
  let dodgedCount = 0;
  let spawnTimer = 0.75;
  let nextWallId = 1;
  let dangerZoneTriggered = false;
  let failReason = '';
  let walls = [];

  function startPlaying() {
    if (phase !== 'tutorial') return;
    phase = 'mask_warning';
    maskTimerLeft = 5.0;
    maskProgress = 0;
    maskOn = false;
  }

  function update(dt, input = {}) {
    const events = [];
    if (phase !== 'mask_warning' && phase !== 'playing') return events;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    if (phase === 'mask_warning') {
      const gm = input.gasMask || {};
      maskProgress = gm.progress || 0;

      if (gm.triggered) {
        maskOn = true;
        maskProgress = 1;
        phase = 'playing';
        events.push({ type: 'SFX', id: 'pickupGood' });
        events.push({ type: 'VOCAB', id: 'gas_mask' });
        events.push({ type: 'VOCAB', id: 'toxic_gas' });
        return events;
      }

      maskTimerLeft = Math.max(0, maskTimerLeft - safeDt);
      if (maskTimerLeft <= 0) {
        phase = 'lost';
        failReason = 'Entered toxic gas without putting on your gas mask.';
      }
      return events;
    }

    // Playing phase: gas mask stays locked ON
    elapsedSec += safeDt;
    if (invulnTimer > 0) {
      invulnTimer = Math.max(0, invulnTimer - safeDt);
    }

    if (!dangerZoneTriggered && elapsedSec >= 6) {
      dangerZoneTriggered = true;
      events.push({ type: 'VOCAB', id: 'danger_zone' });
    }

    // Smooth vertical control from calibrated noseY
    if (typeof input.noseY === 'number' && Number.isFinite(input.noseY)) {
      const targetY = MIN_Y + Math.max(0, Math.min(1, input.noseY)) * (MAX_Y - MIN_Y);
      const blend = Math.min(1, safeDt * 12);
      playerY += (targetY - playerY) * blend;
    }

    // Spawn vertical toxic fog walls with passable gaps
    spawnTimer -= safeDt;
    if (spawnTimer <= 0) {
      const speedScale = 1 + Math.min(0.42, elapsedSec / 95);
      const gapCenter = GAP_MIN_CENTER + rng() * (GAP_MAX_CENTER - GAP_MIN_CENTER);
      const gapTop = gapCenter - GAP_HEIGHT * 0.5;
      const gapBottom = gapCenter + GAP_HEIGHT * 0.5;
      walls.push({
        id: nextWallId++,
        x: 1360,
        width: WALL_WIDTH,
        gapTop,
        gapBottom,
        gapHeight: GAP_HEIGHT,
        vx: -345 * speedScale,
        counted: false,
        hit: false,
      });
      spawnTimer = Math.max(1.55, 2.25 - elapsedSec * 0.008);
    }

    // Advance walls & test upper/lower column collisions
    for (const w of walls) {
      w.x += w.vx * safeDt;
      const withinWallX =
        PLAYER_X + PLAYER_RADIUS > w.x - w.width * 0.44 &&
        PLAYER_X - PLAYER_RADIUS < w.x + w.width * 0.44;
      const hitsTopOrBottom =
        playerY - PLAYER_RADIUS < w.gapTop || playerY + PLAYER_RADIUS > w.gapBottom;

      if (!w.hit && invulnTimer <= 0 && withinWallX && hitsTopOrBottom) {
        w.hit = true;
        oxygen = Math.max(0, oxygen - 25);
        invulnTimer = 1.0;
        events.push({ type: 'SFX', id: 'hitBad' });
        events.push({ type: 'PLAYER_HIT' });
        if (oxygen <= 0) {
          phase = 'lost';
          failReason = 'Oxygen depleted inside the toxic fog walls.';
          return events;
        }
      }

      if (!w.counted && !w.hit && w.x + w.width * 0.5 < PLAYER_X - PLAYER_RADIUS) {
        w.counted = true;
        dodgedCount += 1;
      }
    }
    walls = walls.filter((w) => w.x + w.width > -80);

    if (dodgedCount >= DODGE_GOAL || elapsedSec >= SURVIVE_GOAL_SEC) {
      phase = 'won';
      events.push({ type: 'SFX', id: 'levelClear' });
    }

    return events;
  }

  function getSnapshot() {
    return {
      phase,
      warningMessage,
      maskTimerLeft,
      maskProgress,
      maskOn,
      playerX: PLAYER_X,
      playerY,
      oxygen,
      invulnTimer,
      elapsedSec,
      timeLeftSec: Math.max(0, SURVIVE_GOAL_SEC - elapsedSec),
      dodgedCount,
      walls: walls.map((w) => ({ ...w })),
      failReason,
    };
  }

  return {
    startPlaying,
    update,
    getSnapshot,
  };
}
