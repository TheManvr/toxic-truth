const BASKET_Y = 612;
const BASKET_HALF_W = 74;
const TARGET_GOOD = 10;
const MAX_ROTTEN = 3;
const LEVEL4_VOCAB = ['hungry', 'fruit', 'fresh', 'ripe', 'rotten'];

export function createLevel4State(rng = Math.random) {
  let phase = 'tutorial'; // 'tutorial' | 'playing' | 'won' | 'lost'
  let basketX = 560;
  let goodCaught = 0;
  let rottenCaught = 0;
  let spawnTimer = 0.45;
  let elapsedSec = 0;
  let nextFruitId = 1;
  let failReason = '';
  let fruits = [];
  const emittedVocab = new Set();

  function emitVocabOnce(id, events) {
    if (!emittedVocab.has(id)) {
      emittedVocab.add(id);
      events.push({ type: 'VOCAB', id });
    }
  }

  function startPlaying() {
    const events = [];
    if (phase !== 'tutorial') return events;
    phase = 'playing';
    emitVocabOnce('hungry', events);
    return events;
  }

  function update(dt, input = {}) {
    const events = [];
    if (phase !== 'playing') return events;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    elapsedSec += safeDt;

    // Track open palm (or relaxed palm fallback) horizontally
    const palm = input.openPalm || input.relaxedPalm;
    if (palm && Number.isFinite(palm.x)) {
      const targetX = Math.max(110, Math.min(1040, palm.x * 1280));
      const blend = Math.min(1, safeDt * 16);
      basketX += (targetX - basketX) * blend;
    }

    // Spawn falling fruit from canopy
    spawnTimer -= safeDt;
    if (spawnTimer <= 0) {
      const xRoll = rng();
      const kindRoll = rng();
      const kind = kindRoll < 0.35 ? 'fresh' : kindRoll < 0.65 ? 'ripe' : 'rotten';
      const baseSpeed = 230 + Math.min(140, elapsedSec * 3.5);
      fruits.push({
        id: nextFruitId++,
        kind,
        x: 130 + xRoll * 880,
        y: 96,
        vy: baseSpeed + (kind === 'rotten' ? 20 : 0),
        radius: 28,
        caught: false,
      });
      if (kind === 'rotten') {
        emitVocabOnce('rotten', events);
      }
      spawnTimer = Math.max(0.62, 1.0 - elapsedSec * 0.008);
    }

    // Update falling fruits & check basket catches
    for (const f of fruits) {
      f.y += f.vy * safeDt;
      const inY = f.y + f.radius >= BASKET_Y - 22 && f.y - f.radius <= BASKET_Y + 26;
      const inX = Math.abs(f.x - basketX) <= BASKET_HALF_W + f.radius * 0.55;
      if (!f.caught && inY && inX) {
        f.caught = true;
        if (f.kind === 'rotten') {
          rottenCaught += 1;
          events.push({ type: 'SFX', id: 'hitBad' });
          events.push({ type: 'CAUGHT_ROTTEN', x: f.x, y: BASKET_Y });
          emitVocabOnce('rotten', events);
          if (rottenCaught >= MAX_ROTTEN) {
            phase = 'lost';
            failReason = 'Ate too much rotten toxic fruit (stomachache).';
            return events;
          }
        } else {
          goodCaught += 1;
          events.push({ type: 'SFX', id: 'pickupGood' });
          events.push({ type: 'CAUGHT_GOOD', x: f.x, y: BASKET_Y });
          emitVocabOnce('fruit', events);
          emitVocabOnce(f.kind, events);
          if (goodCaught >= TARGET_GOOD) {
            phase = 'won';
            for (const vid of LEVEL4_VOCAB) {
              emitVocabOnce(vid, events);
            }
            events.push({ type: 'SFX', id: 'levelClear' });
            return events;
          }
        }
      }
    }

    fruits = fruits.filter((f) => !f.caught && f.y < 760);
    return events;
  }

  function getSnapshot() {
    return {
      phase,
      basketX,
      basketY: BASKET_Y,
      basketHalfW: BASKET_HALF_W,
      goodCaught,
      targetGood: TARGET_GOOD,
      rottenCaught,
      maxRotten: MAX_ROTTEN,
      hearts: Math.max(0, MAX_ROTTEN - rottenCaught),
      fruits: fruits.map((f) => ({ ...f })),
      failReason,
    };
  }

  return {
    startPlaying,
    update,
    getSnapshot,
  };
}
