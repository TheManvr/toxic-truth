const LANES = [
  { x: 290, y: 400 },
  { x: 640, y: 380 },
  { x: 990, y: 400 },
];

export function createLevel1State(rng = Math.random) {
  let phase = 'tutorial'; // 'tutorial' | 'playing' | 'won' | 'lost'
  let hearts = 3;
  let bullets = 12;
  const maxMutantHp = 5;
  let mutantHp = maxMutantHp;
  let failReason = '';
  let lastLane = -1;
  let variantCursor = 0;
  const VARIANT_COUNT = 5;

  const mutant = {
    state: 'hidden', // 'hidden' | 'emerging' | 'telegraph' | 'lunging' | 'hit' | 'dead'
    lane: 1,
    variant: 0,
    x: LANES[1].x,
    y: LANES[1].y,
    radius: 75,
    timer: 0.7,
    progress: 0,
  };

  function pickLane() {
    let idx = Math.floor(rng() * LANES.length) % LANES.length;
    if (idx === lastLane) {
      idx = (idx + 1) % LANES.length;
    }
    lastLane = idx;
    mutant.lane = idx;
    mutant.variant = variantCursor % VARIANT_COUNT;
    variantCursor += 1;
    mutant.x = LANES[idx].x;
    mutant.y = LANES[idx].y;
  }

  function startPlaying() {
    if (phase !== 'tutorial') return;
    phase = 'playing';
    pickLane();
    mutant.state = 'hidden';
    mutant.timer = 0.6;
    mutant.progress = 0;
  }

  function update(dt, input = {}) {
    const events = [];
    if (phase !== 'playing') return events;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    // 1. Handle shooting first so a timely shot blocks a lunge
    if (input.shootFired && bullets > 0) {
      bullets -= 1;
      events.push({ type: 'SFX', id: 'gunshot' });

      const vulnerable =
        mutant.state === 'emerging' ||
        mutant.state === 'telegraph' ||
        mutant.state === 'lunging';

      if (vulnerable && input.aim) {
        const ax = input.aim.x * 1280;
        const ay = input.aim.y * 720;
        const d = Math.hypot(ax - mutant.x, ay - mutant.y);
        if (d <= mutant.radius) {
          mutantHp -= 1;
          events.push({ type: 'SFX', id: 'monsterGrowl' });
          events.push({ type: 'HIT_MUTANT', x: mutant.x, y: mutant.y });

          if (mutantHp <= 0) {
            mutantHp = 0;
            mutant.state = 'dead';
            phase = 'won';
            events.push({ type: 'SFX', id: 'levelClear' });
            return events;
          }
          mutant.state = 'hit';
          mutant.timer = 0.55;
          mutant.progress = 0;
        }
      }

      if (phase === 'playing' && bullets <= 0 && mutantHp > 0) {
        phase = 'lost';
        failReason = 'Out of ammo — the mutant overwhelmed you.';
        return events;
      }
    } else if (input.shootFired && bullets <= 0) {
      events.push({ type: 'SFX', id: 'emptyClick' });
    }

    // 2. Advance mutant behavior state machine
    mutant.timer -= safeDt;
    if (mutant.state === 'hidden') {
      mutant.radius = 60;
      if (mutant.timer <= 0) {
        mutant.state = 'emerging';
        mutant.timer = 0.65;
        mutant.progress = 0;
        events.push({ type: 'SFX', id: 'monsterGrowl' });
      }
    } else if (mutant.state === 'emerging') {
      mutant.progress = Math.min(1, 1 - mutant.timer / 0.65);
      mutant.radius = 65 + mutant.progress * 20;
      mutant.y = LANES[mutant.lane].y + (1 - mutant.progress) * 45;
      if (mutant.timer <= 0) {
        mutant.state = 'telegraph';
        mutant.timer = 1.05;
        mutant.progress = 0;
      }
    } else if (mutant.state === 'telegraph') {
      mutant.progress = Math.min(1, 1 - mutant.timer / 1.05);
      mutant.radius = 88;
      mutant.y = LANES[mutant.lane].y;
      if (mutant.timer <= 0) {
        mutant.state = 'lunging';
        mutant.timer = 0.85;
        mutant.progress = 0;
      }
    } else if (mutant.state === 'lunging') {
      mutant.progress = Math.min(1, 1 - mutant.timer / 0.85);
      mutant.radius = 90 + mutant.progress * 80;
      mutant.x = LANES[mutant.lane].x + (640 - LANES[mutant.lane].x) * mutant.progress * 0.5;
      mutant.y = LANES[mutant.lane].y + mutant.progress * 55;
      if (mutant.timer <= 0) {
        hearts -= 1;
        events.push({ type: 'SFX', id: 'hitBad' });
        events.push({ type: 'PLAYER_HIT' });
        if (hearts <= 0) {
          hearts = 0;
          phase = 'lost';
          failReason = 'Mauled by the mutant in the dark.';
          return events;
        }
        pickLane();
        mutant.state = 'hidden';
        mutant.timer = 0.85;
        mutant.progress = 0;
      }
    } else if (mutant.state === 'hit') {
      mutant.progress = Math.min(1, 1 - mutant.timer / 0.55);
      if (mutant.timer <= 0) {
        pickLane();
        mutant.state = 'hidden';
        mutant.timer = 0.65;
        mutant.progress = 0;
      }
    }

    return events;
  }

  function getSnapshot() {
    return {
      phase,
      hearts,
      bullets,
      mutantHp,
      maxMutantHp,
      mutant: { ...mutant },
      failReason,
    };
  }

  return {
    startPlaying,
    update,
    getSnapshot,
  };
}
