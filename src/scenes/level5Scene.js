import { createLevel5State } from '../levels/level5Logic.js';
import { drawRoundRect, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';
import { drawTutorialModal } from './level1Scene.js';

export function createLevel5Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let winDelay = -1;
  let lossHandled = false;
  let time = 0;

  function enter() {
    logic = createLevel5State();
    winDelay = -1;
    lossHandled = false;
    time = 0;
    audio.setMaskBreathing(false);
    audio.setBgm('forestNight');
  }

  function needsFace() {
    return false;
  }

  function getButtons() {
    if (!logic) return [];
    if (logic.getSnapshot().phase === 'tutorial') {
      return [
        { id: 'l5_ready', x: 490, y: 532, w: 300, h: 70, label: 'Build Shelter', fontSize: 24, variant: 'primary' },
      ];
    }
    return [];
  }

  function update(dt, input) {
    if (!logic) return;
    time += dt;

    const snap = logic.getSnapshot();
    if (snap.phase === 'tutorial') {
      if (input?.dwell?.clickedId === 'l5_ready') {
        audio.playSfx('dwellComplete');
        logic.startPlaying();
      }
      return;
    }

    if (winDelay >= 0) {
      winDelay -= dt;
      if (winDelay <= 0) {
        winDelay = -1;
        gameState.finishLevel(5);
      }
      return;
    }

    const events = logic.update(dt, input);
    for (const ev of events) {
      if (ev.type === 'SFX') audio.playSfx(ev.id);
      else if (ev.type === 'VOCAB') {
        const entry = gameState.vocab.unlock(ev.id);
        if (entry) vocabCard.showToast(entry);
      }
    }

    const after = logic.getSnapshot();
    if (after.phase === 'won' && winDelay < 0) {
      winDelay = 2.0;
    } else if (after.phase === 'lost' && !lossHandled) {
      lossHandled = true;
      gameState.failLevel(after.failReason);
    }
  }

  function draw(ctx, dwellState, { videoEl, rawTracking, input, inputMode } = {}) {
    if (!logic) return;
    const snap = logic.getSnapshot();

    ctx.save();
    // Moonlit forest clearing background
    const bg = assets.getImage('assets/backgrounds/level5_clearing.png');
    if (bg) {
      ctx.drawImage(bg, 0, 0, 1280, 720);
      ctx.fillStyle = 'rgba(5, 11, 20, 0.36)';
      ctx.fillRect(0, 0, 1280, 720);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, 720);
      grad.addColorStop(0, '#071122');
      grad.addColorStop(0.65, '#102134');
      grad.addColorStop(1, '#081519');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // Ground platform & shelter blueprint pad
    ctx.fillStyle = 'rgba(8, 18, 28, 0.72)';
    ctx.beginPath();
    ctx.ellipse(640, 465, 300, 44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw shelter structure & blueprint slots
    drawShelterBlueprint(ctx, snap.slots, snap.buildStep, time);

    // Draw unplaced ground materials (and currently dragged material on top)
    for (const item of snap.items) {
      if (item.placed || item.id === snap.draggedItemId) continue;
      drawMaterial(ctx, item, false, item.kind === expectedKindForStep(snap.buildStep, snap.slots));
    }
    if (snap.draggedItemId) {
      const dragged = snap.items.find((i) => i.id === snap.draggedItemId);
      if (dragged) drawMaterial(ctx, dragged, true, true);
    }

    // Creeping neon toxic fog from both edges as 90s timer runs down
    const fogW = 80 + snap.fogProgress * 380;
    const leftFog = ctx.createLinearGradient(0, 0, fogW, 0);
    leftFog.addColorStop(0, `rgba(57, 255, 106, ${0.15 + snap.fogProgress * 0.42})`);
    leftFog.addColorStop(1, 'rgba(57, 255, 106, 0)');
    ctx.fillStyle = leftFog;
    ctx.fillRect(0, 82, fogW, 638);

    const rightFog = ctx.createLinearGradient(1280, 0, 1280 - fogW, 0);
    rightFog.addColorStop(0, `rgba(57, 255, 106, ${0.15 + snap.fogProgress * 0.42})`);
    rightFog.addColorStop(1, 'rgba(57, 255, 106, 0)');
    ctx.fillStyle = rightFog;
    ctx.fillRect(1280 - fogW, 82, fogW, 638);

    ctx.restore();

    drawHud(
      ctx,
      {
        levelTag: 'LV 5',
        shortTitle: 'Shelter',
        buildStep: snap.phase === 'won' ? 'done' : snap.buildStep,
        timeLeftSec: snap.timeLeftSec,
        hint:
          snap.phase === 'playing' || snap.phase === 'won'
            ? {
                control: inputMode === 'mouse' ? 'DRAG & DROP' : 'PINCH & DRAG',
                goal: snap.feedbackMessage,
                accent: snap.phase === 'won' ? '#39ff6a' : '#ffc845',
              }
            : null,
      },
      dwellState,
      { videoEl, rawTracking, inputMode }
    );

    if (snap.phase === 'tutorial') {
      drawTutorialModal(ctx, {
        title: 'LEVEL 5 — SHELTER',
        subtitle: 'Build your shelter within 90 seconds before the next wave of toxic fog arrives.',
        steps: [
          {
            badge: 'DRAG & DROP',
            text:
              inputMode === 'mouse'
                ? 'Click & drag highlighted materials into the glowing yellow blueprint slots.'
                : 'Pinch a highlighted material, drag it onto a glowing yellow slot, then open fingers.',
          },
          {
            badge: 'BUILD ORDER',
            text: '1. Frame (3 Branches)  →  2. Roof (2 Leaf Bundles)  →  3. Tie (1 Rope).',
          },
        ],
        buttons: getButtons(),
        dwellState,
      });
    }
  }

  return { enter, update, draw, getButtons, needsFace };
}

function expectedKindForStep(step, slots) {
  const next = slots.find((s) => s.step === step && !s.filled);
  return next ? next.kind : null;
}

function drawShelterBlueprint(ctx, slots, buildStep, time) {
  const pulse = 0.65 + Math.sin(time * 5) * 0.35;

  // Draw placed structures cleanly in layered order: frame -> roof -> tie
  const leftPole = slots.find((s) => s.id === 'frame_left');
  const rightPole = slots.find((s) => s.id === 'frame_right');
  const beam = slots.find((s) => s.id === 'frame_beam');
  const roofL = slots.find((s) => s.id === 'roof_left');
  const roofR = slots.find((s) => s.id === 'roof_right');
  const tie = slots.find((s) => s.id === 'tie_knot');

  ctx.save();
  // Placed wooden poles
  ctx.lineCap = 'round';
  if (leftPole?.filled) {
    ctx.strokeStyle = '#7c4a21';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(455, 455);
    ctx.lineTo(625, 225);
    ctx.stroke();
  }
  if (rightPole?.filled) {
    ctx.strokeStyle = '#7c4a21';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(825, 455);
    ctx.lineTo(655, 225);
    ctx.stroke();
  }
  if (beam?.filled) {
    ctx.strokeStyle = '#9a602d';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(515, 245);
    ctx.lineTo(765, 245);
    ctx.stroke();
  }

  // Placed leaf roof layers
  if (roofL?.filled) {
    ctx.fillStyle = '#1d7a42';
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(635, 232);
    ctx.lineTo(445, 425);
    ctx.lineTo(540, 445);
    ctx.lineTo(640, 290);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (roofR?.filled) {
    ctx.fillStyle = '#1d7a42';
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(645, 232);
    ctx.lineTo(835, 425);
    ctx.lineTo(740, 445);
    ctx.lineTo(640, 290);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Placed rope knot at apex
  if (tie?.filled) {
    ctx.strokeStyle = '#ffc845';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(640, 232, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(618, 225); ctx.lineTo(662, 242);
    ctx.moveTo(662, 225); ctx.lineTo(618, 242);
    ctx.stroke();
  }

  // Draw active unfilled blueprint slots as glowing dashed targets
  for (const sl of slots) {
    if (sl.filled) continue;
    const isActive = sl.step === buildStep;
    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.strokeStyle = isActive ? `rgba(255, 200, 69, ${pulse})` : 'rgba(140, 178, 217, 0.22)';
    ctx.fillStyle = isActive ? 'rgba(255, 200, 69, 0.14)' : 'rgba(12, 24, 42, 0.25)';
    ctx.lineWidth = isActive ? 3 : 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, isActive ? 46 : 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    if (isActive) {
      ctx.font = `700 14px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffc845';
      ctx.fillText(sl.label, 0, 5);
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawMaterial(ctx, item, dragging, highlighted) {
  ctx.save();
  ctx.translate(item.x, item.y);
  if (!dragging && !highlighted) ctx.globalAlpha = 0.45;
  if (dragging) ctx.scale(1.15, 1.15);

  drawRoundRect(ctx, -64, -36, 128, 72, 14);
  ctx.fillStyle = dragging ? 'rgba(28, 58, 44, 0.96)' : 'rgba(11, 24, 42, 0.94)';
  ctx.fill();
  ctx.strokeStyle = dragging ? '#39ff6a' : highlighted ? '#ffc845' : '#325a85';
  ctx.lineWidth = dragging || highlighted ? 3 : 1.8;
  ctx.stroke();

  if (highlighted && !dragging) {
    drawRoundRect(ctx, -30, -52, 60, 20, 6);
    ctx.fillStyle = '#ffc845';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 11px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#07111f';
    ctx.fillText('GRAB', 0, -42);
  }

  // Material icon
  if (item.kind === 'large_branch' || item.kind === 'small_branch') {
    ctx.strokeStyle = item.kind === 'large_branch' ? '#8c5324' : '#b3743b';
    ctx.lineWidth = item.kind === 'large_branch' ? 12 : 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-40, 4);
    ctx.lineTo(40, -10);
    ctx.stroke();
  } else if (item.kind === 'leaf') {
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.ellipse(-10, -4, 24, 12, -0.3, 0, Math.PI * 2);
    ctx.ellipse(12, -2, 22, 11, 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === 'rope') {
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, -4, 24, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -4, 12, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#eef6ff';
  ctx.fillText(item.label, 0, 24);
  ctx.restore();
}
