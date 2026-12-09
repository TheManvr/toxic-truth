const TOTAL_SEC = 90;
const GRAB_RADIUS = 72;
const SNAP_RADIUS = 105;

const INITIAL_SLOTS = [
  { id: 'frame_left', step: 'frame', kind: 'large_branch', label: 'Left Pole', x: 515, y: 365 },
  { id: 'frame_right', step: 'frame', kind: 'large_branch', label: 'Right Pole', x: 765, y: 365 },
  { id: 'frame_beam', step: 'frame', kind: 'small_branch', label: 'Top Crossbeam', x: 640, y: 235 },
  { id: 'roof_left', step: 'roof', kind: 'leaf', label: 'Left Leaf Roof', x: 545, y: 300 },
  { id: 'roof_right', step: 'roof', kind: 'leaf', label: 'Right Leaf Roof', x: 735, y: 300 },
  { id: 'tie_knot', step: 'tie', kind: 'rope', label: 'Rope Knot', x: 640, y: 225 },
];

const INITIAL_ITEMS = [
  { id: 'mat_branch_1', kind: 'large_branch', label: 'Large Branch', x: 165, y: 585 },
  { id: 'mat_branch_2', kind: 'large_branch', label: 'Large Branch', x: 325, y: 605 },
  { id: 'mat_small_1', kind: 'small_branch', label: 'Small Branch', x: 485, y: 590 },
  { id: 'mat_leaf_1', kind: 'leaf', label: 'Leaf Bundle', x: 650, y: 600 },
  { id: 'mat_leaf_2', kind: 'leaf', label: 'Leaf Bundle', x: 805, y: 590 },
  { id: 'mat_rope_1', kind: 'rope', label: 'Strong Rope', x: 945, y: 595 },
];

export function createLevel5State() {
  let phase = 'tutorial'; // 'tutorial' | 'playing' | 'won' | 'lost'
  let buildStep = 'frame'; // 'frame' | 'roof' | 'tie' | 'done'
  let timeLeftSec = TOTAL_SEC;
  let draggedItemId = null;
  let feedbackMessage = 'Step 1: Drag branches to build the shelter Frame.';
  let failReason = '';
  const emittedVocab = new Set();

  const slots = INITIAL_SLOTS.map((s) => ({ ...s, filled: false }));
  const items = INITIAL_ITEMS.map((m) => ({ ...m, homeX: m.x, homeY: m.y, placed: false }));

  function emitVocabOnce(id, events) {
    if (!emittedVocab.has(id)) {
      emittedVocab.add(id);
      events.push({ type: 'VOCAB', id });
    }
  }

  function startPlaying() {
    if (phase === 'tutorial') {
      phase = 'playing';
    }
  }

  function advanceStepIfReady(events) {
    const stepSlots = slots.filter((s) => s.step === buildStep);
    if (stepSlots.every((s) => s.filled)) {
      if (buildStep === 'frame') {
        buildStep = 'roof';
        feedbackMessage = 'Step 2: Cover the Roof with Leaf Bundles!';
      } else if (buildStep === 'roof') {
        buildStep = 'tie';
        feedbackMessage = 'Step 3: Tie the shelter securely with Rope!';
      } else if (buildStep === 'tie') {
        buildStep = 'done';
        phase = 'won';
        feedbackMessage = 'Shelter complete! Safe until sunrise.';
        emitVocabOnce('shelter', events);
        emitVocabOnce('rest', events);
        events.push({ type: 'SFX', id: 'levelClear' });
      }
    }
  }

  function update(dt, input = {}) {
    const events = [];
    if (phase !== 'playing') return events;
    const safeDt = Number.isFinite(dt) && dt > 0 ? dt : 0;

    timeLeftSec = Math.max(0, timeLeftSec - safeDt);
    if (timeLeftSec <= 0) {
      phase = 'lost';
      failReason = 'Toxic fog reached you before the shelter was finished.';
      return events;
    }

    const pinch = input.pinch || {};
    const px = pinch.x !== null && pinch.x !== undefined ? pinch.x * 1280 : null;
    const py = pinch.y !== null && pinch.y !== undefined ? pinch.y * 720 : null;

    if (draggedItemId) {
      const item = items.find((i) => i.id === draggedItemId);
      if (pinch.active && px !== null && py !== null && item) {
        item.x = px;
        item.y = py;
      } else if (pinch.justReleased || !pinch.active) {
        if (item) {
          const dropX = px ?? item.x;
          const dropY = py ?? item.y;

          // First look for an active-step matching slot
          const validSlot = slots.find(
            (sl) =>
              !sl.filled &&
              sl.step === buildStep &&
              sl.kind === item.kind &&
              Math.hypot(dropX - sl.x, dropY - sl.y) <= SNAP_RADIUS
          );

          if (validSlot) {
            validSlot.filled = true;
            item.placed = true;
            item.x = validSlot.x;
            item.y = validSlot.y;
            events.push({ type: 'SFX', id: 'woodSnap' });
            if (item.kind === 'large_branch' || item.kind === 'small_branch') {
              emitVocabOnce('branch', events);
            } else if (item.kind === 'leaf') {
              emitVocabOnce('leaf', events);
            } else if (item.kind === 'rope') {
              emitVocabOnce('rope', events);
            }
            advanceStepIfReady(events);
          } else {
            // Check if player tried to place a future-step piece too early
            const prematureSlot = slots.find(
              (sl) =>
                !sl.filled &&
                sl.step !== buildStep &&
                sl.kind === item.kind &&
                Math.hypot(dropX - sl.x, dropY - sl.y) <= SNAP_RADIUS + 40
            );
            if (prematureSlot) {
              feedbackMessage =
                buildStep === 'frame'
                  ? 'Build the Frame with branches first!'
                  : 'Place the Leaf Roof before tying the rope!';
              events.push({ type: 'SFX', id: 'emptyClick' });
            }
            item.x = item.homeX;
            item.y = item.homeY;
          }
        }
        draggedItemId = null;
      }
    } else if (pinch.active && px !== null && py !== null) {
      let best = null;
      let bestDist = Infinity;
      for (const item of items) {
        if (item.placed) continue;
        const d = Math.hypot(px - item.x, py - item.y);
        if (d <= GRAB_RADIUS && d < bestDist) {
          best = item;
          bestDist = d;
        }
      }
      if (best) {
        draggedItemId = best.id;
        best.x = px;
        best.y = py;
      }
    }

    return events;
  }

  function getSnapshot() {
    return {
      phase,
      buildStep,
      timeLeftSec,
      totalSec: TOTAL_SEC,
      fogProgress: Math.max(0, Math.min(1, 1 - timeLeftSec / TOTAL_SEC)),
      slots: slots.map((s) => ({ ...s })),
      items: items.map((m) => ({ ...m })),
      draggedItemId,
      feedbackMessage,
      failReason,
    };
  }

  return {
    startPlaying,
    update,
    getSnapshot,
  };
}
