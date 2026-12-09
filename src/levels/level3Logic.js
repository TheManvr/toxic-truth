const MIN_Y = 140;
const MAX_Y = 610;
const PLAYER_X = 240;
const PLAYER_RADIUS = 30;
const SURVIVE_GOAL_SEC = 60;
const DODGE_GOAL = 20;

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
  let spawnTimer = 0.7;
  let nextCloudId = 1;
  let dangerZoneTriggered = false;
  let failReason = '';
  let clouds = [];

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

    // Playing phase: gas mask stays locked ON (cannot be accidentally toggled off)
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

    // Spawn clouds
    spawnTimer -= safeDt;
    if (spawnTimer <= 0) {
      const speedScale = 1 + Math.min(0.45, elapsedSec / 90);
      clouds.push({
        id: nextCloudId++,
        x: 1350,
        y: MIN_Y + rng() * (MAX_Y - MIN_Y),
        radius: 52,
        vx: -380 * speedScale,
        counted: false,
        hit: false,
      });
      spawnTimer = Math.max(1.15, 1.75 - elapsedSec * 0.008);
    }

    // Advance clouds & test collisions
    for (const c of clouds) {
      c.x += c.vx * safeDt;
      if (!c.hit && invulnTimer <= 0) {
        const d = Math.hypot(c.x - PLAYER_X, c.y - playerY);
        if (d < PLAYER_RADIUS + c.radius * 0.78) {
          c.hit = true;
          oxygen = Math.max(0, oxygen - 25);
          invulnTimer = 1.0;
          events.push({ type: 'SFX', id: 'hitBad' });
          events.push({ type: 'PLAYER_HIT' });
          if (oxygen <= 0) {
            phase = 'lost';
            failReason = 'Oxygen depleted inside the toxic fog.';
            return events;
          }
        }
      }
      if (!c.counted && !c.hit && c.x < PLAYER_X - 55) {
        c.counted = true;
        dodgedCount += 1;
      }
    }
    clouds = clouds.filter((c) => c.x > -120);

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
      clouds: clouds.map((c) => ({ ...c })),
      failReason,
    };
  }

  return {
    startPlaying,
    update,
    getSnapshot,
  };
}
