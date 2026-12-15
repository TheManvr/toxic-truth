import { createLevel2State } from '../levels/level2Logic.js';
import { drawRoundRect, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';
import { drawTutorialModal } from './level1Scene.js';

export function createLevel2Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let flashAlpha = 0;
  let photoDeckDelay = -1;
  let photoDeckShown = false;
  let winDelay = -1;
  let winHandled = false;
  let time = 0;

  const maskCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (maskCanvas) {
    maskCanvas.width = 1280;
    maskCanvas.height = 720;
  }
  const maskCtx = maskCanvas ? maskCanvas.getContext('2d') : null;

  function enter() {
    logic = createLevel2State();
    flashAlpha = 0;
    photoDeckDelay = -1;
    photoDeckShown = false;
    winDelay = -1;
    winHandled = false;
    time = 0;
    audio.setMaskBreathing(false);
    audio.setBgm('forestNight');
  }

  function needsFace() {
    return false;
  }

  function getButtons() {
    if (!logic) return [];
    const snap = logic.getSnapshot();
    if (snap.phase === 'tutorial') {
      return [
        { id: 'l2_ready', x: 470, y: 532, w: 340, h: 70, label: 'Start Photo Hunt', fontSize: 23, variant: 'primary' },
      ];
    }
    if (snap.phase === 'sample_tutorial') {
      return [
        { id: 'l2_start_samples', x: 460, y: 532, w: 360, h: 70, label: 'Start Sample Collection', fontSize: 22, variant: 'primary' },
      ];
    }
    return [];
  }

  function update(dt, input) {
    if (!logic) return;
    time += dt;
    flashAlpha = Math.max(0, flashAlpha - dt * 2.4);

    const snap = logic.getSnapshot();
    if (snap.phase === 'tutorial') {
      if (input?.dwell?.clickedId === 'l2_ready') {
        audio.playSfx('dwellComplete');
        logic.startPlaying();
      }
      return;
    }
    if (snap.phase === 'sample_tutorial') {
      if (photoDeckDelay >= 0) {
        photoDeckDelay -= dt;
        if (photoDeckDelay <= 0 && !photoDeckShown) {
          photoDeckDelay = -1;
          photoDeckShown = true;
          const photoEntries = gameState.vocab
            .getByLevel(2)
            .filter((e) => e.category === 'photo')
            .map((e) => gameState.vocab.unlock(e.id));
          vocabCard.showDeck(photoEntries, () => {});
        }
        return;
      }
      if (input?.dwell?.clickedId === 'l2_start_samples') {
        audio.playSfx('dwellComplete');
        logic.startSamplePhase();
      }
      return;
    }

    if (winDelay >= 0) {
      winDelay -= dt;
      if (winDelay <= 0 && !winHandled) {
        winDelay = -1;
        winHandled = true;
        const sampleEntries = gameState.vocab
          .getByLevel(2)
          .filter((e) => e.category === 'sample')
          .map((e) => gameState.vocab.unlock(e.id));
        vocabCard.showDeck(sampleEntries, () => {
          gameState.finishLevel(2);
        });
      }
      return;
    }

    const events = logic.update(dt, input);
    for (const ev of events) {
      if (ev.type === 'SFX') audio.playSfx(ev.id);
      else if (ev.type === 'FLASH') flashAlpha = 0.9;
      else if (ev.type === 'VOCAB') {
        const entry = gameState.vocab.unlock(ev.id);
        if (entry) vocabCard.showCentered(entry);
      }
    }

    const after = logic.getSnapshot();
    if (after.phase === 'sample_tutorial' && !photoDeckShown && photoDeckDelay < 0) {
      photoDeckDelay = 1.6;
    } else if (after.phase === 'won' && !winHandled && winDelay < 0) {
      winDelay = 1.6;
    }
  }

  function draw(ctx, dwellState, { videoEl, rawTracking, input, inputMode } = {}) {
    if (!logic) return;
    const snap = logic.getSnapshot();
    const activeItems = snap.items.filter((i) => i.kind === snap.stage);

    ctx.save();
    // 1. Forest floor background
    const bg = assets.getImage('assets/backgrounds/level2_ground.png');
    if (bg) {
      ctx.drawImage(bg, 0, 0, 1280, 720);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, 720);
      grad.addColorStop(0, '#0a1926');
      grad.addColorStop(0.5, '#0e2228');
      grad.addColorStop(1, '#09161b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // 2. Draw ONLY the active mini-game's items (5 photos in stage 1, OR 5 samples in stage 2)
    for (const item of activeItems) {
      if (snap.draggedSampleId === item.id) continue;
      const thumb = assets.getImage(`assets/evidence/${item.id}.png`);
      drawEvidenceItem(ctx, item, time, snap.photoTargetId === item.id ? snap.photoHoldProgress : 0, false, thumb);
    }

    // 3. Darkness fog-of-war mask with radial flashlight cone + discovered halos
    if (maskCtx && snap.phase === 'playing') {
      maskCtx.globalCompositeOperation = 'source-over';
      maskCtx.clearRect(0, 0, 1280, 720);
      maskCtx.fillStyle = 'rgba(2, 6, 12, 0.92)';
      maskCtx.fillRect(0, 0, 1280, 720);

      maskCtx.globalCompositeOperation = 'destination-out';
      const cone = maskCtx.createRadialGradient(
        snap.lightPos.x,
        snap.lightPos.y,
        45,
        snap.lightPos.x,
        snap.lightPos.y,
        255
      );
      cone.addColorStop(0, 'rgba(0,0,0,1)');
      cone.addColorStop(0.7, 'rgba(0,0,0,0.88)');
      cone.addColorStop(1, 'rgba(0,0,0,0)');
      maskCtx.fillStyle = cone;
      maskCtx.beginPath();
      maskCtx.arc(snap.lightPos.x, snap.lightPos.y, 255, 0, Math.PI * 2);
      maskCtx.fill();

      for (const item of activeItems) {
        if (!item.discovered) continue;
        const halo = maskCtx.createRadialGradient(item.x, item.y, 12, item.x, item.y, 88);
        halo.addColorStop(0, 'rgba(0,0,0,0.78)');
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        maskCtx.fillStyle = halo;
        maskCtx.beginPath();
        maskCtx.arc(item.x, item.y, 88, 0, Math.PI * 2);
        maskCtx.fill();
      }

      if (snap.stage === 'sample') {
        const bGlow = maskCtx.createRadialGradient(
          snap.bottlePos.x,
          snap.bottlePos.y,
          20,
          snap.bottlePos.x,
          snap.bottlePos.y,
          130
        );
        bGlow.addColorStop(0, 'rgba(0,0,0,0.92)');
        bGlow.addColorStop(1, 'rgba(0,0,0,0)');
        maskCtx.fillStyle = bGlow;
        maskCtx.beginPath();
        maskCtx.arc(snap.bottlePos.x, snap.bottlePos.y, 130, 0, Math.PI * 2);
        maskCtx.fill();
      }

      ctx.drawImage(maskCanvas, 0, 0);
    }

    // 4. Stage-specific interactive overlay: Camera Viewfinder (Stage 1) vs Specimen Bottle (Stage 2)
    if (snap.phase === 'playing') {
      if (snap.stage === 'photo') {
        drawCameraViewfinder(ctx, input?.cameraFrame, snap.photoTargetId, snap.photoHoldProgress, inputMode);
      } else {
        drawSpecimenBottle(ctx, snap.bottlePos, Boolean(snap.draggedSampleId), snap.samplesCount, time);
      }
    }

    // 5. Picked-up biological sample floating above darkness
    if (snap.stage === 'sample' && snap.draggedSampleId && snap.dragPos) {
      const item = activeItems.find((i) => i.id === snap.draggedSampleId);
      if (item) {
        // Lifted drop-shadow + guide line to specimen bottle
        ctx.strokeStyle = 'rgba(57, 255, 106, 0.55)';
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(snap.dragPos.x, snap.dragPos.y);
        ctx.lineTo(snap.bottlePos.x, snap.bottlePos.y);
        ctx.stroke();
        ctx.setLineDash([]);

        const thumb = assets.getImage(`assets/evidence/${item.id}.png`);
        drawEvidenceItem(ctx, { ...item, x: snap.dragPos.x, y: snap.dragPos.y - 10 }, time, 0, true, thumb);
      }
    }

    // 6. Camera shutter flash
    if (flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
      ctx.fillRect(0, 0, 1280, 720);
    }
    ctx.restore();

    // HUD + Camera PiP
    const isPhotoStage = snap.stage === 'photo';
    drawHud(
      ctx,
      {
        levelTag: isPhotoStage ? 'LV 2A' : 'LV 2B',
        shortTitle: isPhotoStage ? 'Photo Hunt' : 'Sample Pickup',
        photos: snap.photosCount,
        samples: snap.samplesCount,
        activeStage: snap.stage,
        hint:
          snap.phase === 'playing'
            ? isPhotoStage
              ? {
                  control: inputMode === 'mouse' ? 'HOLD LEFT CLICK 0.5s' : '2-HAND CAMERA FRAME',
                  goal: `Photograph glowing evidence (${snap.photosCount}/5)`,
                  accent: '#ffc845',
                }
              : {
                  control: inputMode === 'mouse' ? 'DRAG → BOTTLE' : 'PINCH & DROP IN BOTTLE',
                  goal: snap.draggedSampleId
                    ? 'Carry sample into the Specimen Bottle and release!'
                    : `Pinch a glowing sample to pick it up (${snap.samplesCount}/5)`,
                  accent: '#39ff6a',
                }
            : null,
      },
      dwellState,
      { videoEl, rawTracking, inputMode }
    );

    if (snap.phase === 'tutorial') {
      drawTutorialModal(ctx, {
        title: 'LEVEL 2 (PART 1/2) — PHOTO EVIDENCE',
        subtitle: 'Sweep the dark forest floor and photograph all 5 crime-scene clues.',
        steps: [
          {
            badge: 'SEARCH',
            text:
              inputMode === 'mouse'
                ? 'Move your mouse to shine the flashlight and reveal glowing clues.'
                : 'Hold one open hand up to shine the flashlight and reveal 5 clues.',
          },
          {
            badge: 'SNAP PHOTO',
            text:
              inputMode === 'mouse'
                ? 'Hold Left-click for 0.5s over each clue to snap a photo.'
                : 'Raise BOTH hands in a camera-frame shape around a clue for 0.5s!',
          },
        ],
        buttons: getButtons(),
        dwellState,
      });
    } else if (snap.phase === 'sample_tutorial') {
      drawTutorialModal(ctx, {
        title: 'LEVEL 2 (PART 2/2) — SAMPLE PICKUP',
        subtitle: 'All 5 photos captured! Now collect 5 biological samples from the mutant.',
        steps: [
          {
            badge: 'PICK UP',
            text:
              inputMode === 'mouse'
                ? 'Click and hold on a glowing green sample to pick it up.'
                : 'Pinch thumb & index finger together over a sample to pick it up!',
          },
          {
            badge: 'SEAL SAMPLE',
            text:
              inputMode === 'mouse'
                ? 'Drag it into the Specimen Bottle in the bottom-left and release.'
                : 'Move it to your other open hand\'s Specimen Bottle (or corner bottle) and release.',
          },
        ],
        buttons: getButtons(),
        dwellState,
      });
    }
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawCameraViewfinder(ctx, camFrame, lockedId, progress) {
  if (!camFrame?.active) return;
  const cx = camFrame.x * 1280;
  const cy = camFrame.y * 720;
  const fw = Math.max(190, Math.min(340, (camFrame.width || 0.22) * 1280));
  const fh = Math.max(145, Math.min(240, (camFrame.height || 0.22) * 720));
  const x = cx - fw / 2;
  const y = cy - fh / 2;
  const corner = 26;
  const color = lockedId ? '#39ff6a' : '#ffc845';

  ctx.save();
  ctx.fillStyle = lockedId ? 'rgba(57, 255, 106, 0.08)' : 'rgba(255, 200, 69, 0.05)';
  ctx.fillRect(x, y, fw, fh);

  // Camera viewfinder L-brackets
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  // Top-left
  ctx.moveTo(x, y + corner); ctx.lineTo(x, y); ctx.lineTo(x + corner, y);
  // Top-right
  ctx.moveTo(x + fw - corner, y); ctx.lineTo(x + fw, y); ctx.lineTo(x + fw, y + corner);
  // Bottom-left
  ctx.moveTo(x, y + fh - corner); ctx.lineTo(x, y + fh); ctx.lineTo(x + corner, y + fh);
  // Bottom-right
  ctx.moveTo(x + fw - corner, y + fh); ctx.lineTo(x + fw, y + fh); ctx.lineTo(x + fw, y + fh - corner);
  ctx.stroke();

  // Center focus cross + 0.5s shutter ring
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy);
  ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy + 12);
  ctx.stroke();

  if (progress > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.fillText(lockedId ? '● LOCKED — HOLD!' : '○ CAMERA FRAME', x + 10, y - 10);
  ctx.restore();
}

function drawEvidenceItem(ctx, item, time, photoProgress, isDragging = false, thumbImg = null) {
  const pulse = 1 + Math.sin(time * 4 + item.x * 0.02) * 0.08;
  const isPhoto = item.kind === 'photo';
  const accent = item.collected ? '#4ade80' : isPhoto ? '#ffc845' : '#39ff6a';

  ctx.save();
  ctx.translate(item.x, item.y);
  if (isDragging) {
    ctx.scale(1.24, 1.24);
    ctx.shadowColor = '#39ff6a';
    ctx.shadowBlur = 22;
  }

  const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 62 * pulse);
  glow.addColorStop(0, item.collected ? 'rgba(74, 222, 128, 0.25)' : isPhoto ? 'rgba(255, 200, 69, 0.42)' : 'rgba(57, 255, 106, 0.42)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 62 * pulse, 0, Math.PI * 2);
  ctx.fill();

  const radius = 38;
  ctx.fillStyle = isDragging ? 'rgba(25, 58, 42, 0.96)' : 'rgba(12, 26, 40, 0.92)';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();

  if (thumbImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(thumbImg, -radius, -radius, radius * 2, radius * 2);
    if (item.collected) {
      ctx.fillStyle = 'rgba(10, 38, 22, 0.52)';
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }
    ctx.restore();
  }

  ctx.strokeStyle = accent;
  ctx.lineWidth = isDragging ? 4 : 3;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (item.collected) {
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-13, 1);
    ctx.lineTo(-3, 11);
    ctx.lineTo(15, -11);
    ctx.stroke();
  } else if (!thumbImg) {
    ctx.fillStyle = accent;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2.5;
    if (isPhoto) {
      drawRoundRect(ctx, -15, -9, 30, 20, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 1, 6, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.quadraticCurveTo(13, 2, 0, 14);
      ctx.quadraticCurveTo(-13, 2, 0, -14);
      ctx.fill();
    }
  }

  if (photoProgress > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * photoProgress);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  if (item.discovered || isDragging) {
    const labelText = isDragging ? `PICKED UP: ${item.label}` : item.label;
    ctx.font = `700 13px ${FONT_DISPLAY}`;
    const lw = Math.ceil(ctx.measureText(labelText).width) + 18;
    drawRoundRect(ctx, -lw / 2, 44, lw, 24, 7);
    ctx.fillStyle = 'rgba(6, 15, 28, 0.90)';
    ctx.fill();
    ctx.strokeStyle = item.collected ? 'rgba(74, 222, 128, 0.65)' : `${accent}88`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = item.collected ? '#86efac' : '#f4f9ff';
    ctx.fillText(labelText, 0, 56);
  }
  ctx.restore();
}

function drawSpecimenBottle(ctx, bottlePos, highlight, count, time) {
  const pulse = highlight ? 1 + Math.sin(time * 8) * 0.08 : 1;
  ctx.save();
  ctx.translate(bottlePos.x, bottlePos.y);
  ctx.scale(pulse, pulse);

  if (highlight) {
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    drawRoundRect(ctx, -56, -78, 112, 26, 8);
    ctx.fillStyle = 'rgba(18, 62, 36, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 12px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#39ff6a';
    ctx.fillText('DROP HERE', 0, -65);
  }

  drawRoundRect(ctx, -28, -26, 56, 68, 12);
  ctx.fillStyle = 'rgba(15, 42, 64, 0.88)';
  ctx.fill();
  ctx.strokeStyle = highlight ? '#39ff6a' : '#7dd3fc';
  ctx.lineWidth = 3;
  ctx.stroke();

  drawRoundRect(ctx, -16, -42, 32, 16, 4);
  ctx.fillStyle = '#ffc845';
  ctx.fill();

  const fillH = Math.min(1, count / 5) * 52;
  if (fillH > 0) {
    ctx.fillStyle = 'rgba(57, 255, 106, 0.55)';
    ctx.fillRect(-23, 38 - fillH, 46, fillH);
  }

  ctx.textAlign = 'center';
  ctx.font = `700 14px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#eef6ff';
  ctx.fillText(`BOTTLE (${count}/5)`, 0, 62);
  ctx.restore();
}
