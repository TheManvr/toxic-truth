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

    // 3. Darkness fog-of-war mask with realistic warm flashlight beam + discovered halos
    if (maskCtx && snap.phase === 'playing') {
      maskCtx.globalCompositeOperation = 'source-over';
      maskCtx.clearRect(0, 0, 1280, 720);
      maskCtx.fillStyle = 'rgba(2, 6, 12, 0.91)';
      maskCtx.fillRect(0, 0, 1280, 720);

      maskCtx.globalCompositeOperation = 'destination-out';
      const cone = maskCtx.createRadialGradient(
        snap.lightPos.x,
        snap.lightPos.y,
        45,
        snap.lightPos.x,
        snap.lightPos.y,
        265
      );
      cone.addColorStop(0, 'rgba(0,0,0,1)');
      cone.addColorStop(0.68, 'rgba(0,0,0,0.88)');
      cone.addColorStop(1, 'rgba(0,0,0,0)');
      maskCtx.fillStyle = cone;
      maskCtx.beginPath();
      maskCtx.arc(snap.lightPos.x, snap.lightPos.y, 265, 0, Math.PI * 2);
      maskCtx.fill();

      for (const item of activeItems) {
        if (!item.discovered) continue;
        const halo = maskCtx.createRadialGradient(item.x, item.y, 12, item.x, item.y, 92);
        halo.addColorStop(0, 'rgba(0,0,0,0.82)');
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        maskCtx.fillStyle = halo;
        maskCtx.beginPath();
        maskCtx.arc(item.x, item.y, 92, 0, Math.PI * 2);
        maskCtx.fill();
      }

      if (snap.stage === 'sample') {
        const bGlow = maskCtx.createRadialGradient(
          snap.bottlePos.x,
          snap.bottlePos.y,
          24,
          snap.bottlePos.x,
          snap.bottlePos.y,
          145
        );
        bGlow.addColorStop(0, 'rgba(0,0,0,0.95)');
        bGlow.addColorStop(1, 'rgba(0,0,0,0)');
        maskCtx.fillStyle = bGlow;
        maskCtx.beginPath();
        maskCtx.arc(snap.bottlePos.x, snap.bottlePos.y, 145, 0, Math.PI * 2);
        maskCtx.fill();
      }

      ctx.drawImage(maskCanvas, 0, 0);

      // Subtle warm flashlight rim + drifting illuminated forest dust motes
      drawFlashlightAtmosphere(ctx, snap.lightPos.x, snap.lightPos.y, time);
    }

    // 4. Stage-specific interactive overlay: DSLR Forensic Viewfinder (2A) vs 3D Glass Lab Jar (2B)
    if (snap.phase === 'playing') {
      if (snap.stage === 'photo') {
        drawCameraViewfinder(ctx, input?.cameraFrame, snap.photoTargetId, snap.photoHoldProgress, time);
      } else {
        drawSpecimenBottle(ctx, snap.bottlePos, Boolean(snap.draggedSampleId), snap.samplesCount, time);
      }
    }

    // 5. Picked-up biological sample floating above darkness with glowing magnetic tether
    if (snap.stage === 'sample' && snap.draggedSampleId && snap.dragPos) {
      const item = activeItems.find((i) => i.id === snap.draggedSampleId);
      if (item) {
        ctx.strokeStyle = 'rgba(57, 255, 106, 0.65)';
        ctx.lineWidth = 3;
        ctx.setLineDash([9, 6]);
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
                : "Move it to your other open hand's Specimen Bottle (or corner bottle) and release.",
          },
        ],
        buttons: getButtons(),
        dwellState,
      });
    }
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawFlashlightAtmosphere(ctx, lx, ly, time) {
  ctx.save();
  // Warm realistic flashlight tint inside beam
  const warm = ctx.createRadialGradient(lx, ly, 16, lx, ly, 235);
  warm.addColorStop(0, 'rgba(255, 236, 175, 0.12)');
  warm.addColorStop(0.65, 'rgba(255, 220, 130, 0.04)');
  warm.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = warm;
  ctx.beginPath();
  ctx.arc(lx, ly, 235, 0, Math.PI * 2);
  ctx.fill();

  // Softly glowing illuminated spores drifting near beam
  for (let i = 0; i < 8; i++) {
    const a = time * 0.65 + i * 0.85;
    const dist = 48 + ((i * 29) % 135);
    const px = lx + Math.cos(a) * dist;
    const py = ly + Math.sin(a * 1.2) * dist * 0.75;
    ctx.fillStyle = `rgba(255, 244, 195, ${0.22 + Math.sin(time * 4 + i) * 0.14})`;
    ctx.beginPath();
    ctx.arc(px, py, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCameraViewfinder(ctx, camFrame, lockedId, progress, time) {
  if (!camFrame?.active) return;
  const cx = camFrame.x * 1280;
  const cy = camFrame.y * 720;
  const fw = Math.max(210, Math.min(350, (camFrame.width || 0.23) * 1280));
  const fh = Math.max(155, Math.min(250, (camFrame.height || 0.23) * 720));
  const x = cx - fw / 2;
  const y = cy - fh / 2;
  const corner = 28;
  const color = lockedId ? '#39ff6a' : '#ffc845';

  ctx.save();
  ctx.fillStyle = lockedId ? 'rgba(57, 255, 106, 0.09)' : 'rgba(255, 200, 69, 0.05)';
  ctx.fillRect(x, y, fw, fh);

  // Subtle rule-of-thirds viewfinder grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + fw / 3, y); ctx.lineTo(x + fw / 3, y + fh);
  ctx.moveTo(x + (fw * 2) / 3, y); ctx.lineTo(x + (fw * 2) / 3, y + fh);
  ctx.moveTo(x, y + fh / 3); ctx.lineTo(x + fw, y + fh / 3);
  ctx.moveTo(x, y + (fh * 2) / 3); ctx.lineTo(x + fw, y + (fh * 2) / 3);
  ctx.stroke();

  // Crisp DSLR L-brackets
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y + corner); ctx.lineTo(x, y); ctx.lineTo(x + corner, y);
  ctx.moveTo(x + fw - corner, y); ctx.lineTo(x + fw, y); ctx.lineTo(x + fw, y + corner);
  ctx.moveTo(x, y + fh - corner); ctx.lineTo(x, y + fh); ctx.lineTo(x + corner, y + fh);
  ctx.moveTo(x + fw - corner, y + fh); ctx.lineTo(x + fw, y + fh); ctx.lineTo(x + fw, y + fh - corner);
  ctx.stroke();

  // Center autofocus box + shutter ring
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.strokeRect(cx - 20, cy - 20, 40, 40);
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy); ctx.lineTo(cx + 10, cy);
  ctx.moveTo(cx, cy - 10); ctx.lineTo(cx, cy + 10);
  ctx.stroke();

  if (progress > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Top DSLR telemetry strip
  const blinkRec = Math.sin(time * 8) > 0;
  ctx.font = `700 12px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = lockedId ? '#39ff6a' : blinkRec ? '#ff4757' : '#ffc845';
  ctx.fillText(lockedId ? '● AF LOCKED — HOLD!' : '● REC   RAW', x + 10, y - 10);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(220, 238, 255, 0.78)';
  ctx.fillText('ISO 1600  1/250  F2.8', x + fw - 8, y + fh + 16);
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
    ctx.shadowBlur = 24;
  }

  // Outer forensic beacon glow
  const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 66 * pulse);
  glow.addColorStop(
    0,
    item.collected ? 'rgba(74, 222, 128, 0.25)' : isPhoto ? 'rgba(255, 200, 69, 0.45)' : 'rgba(57, 255, 106, 0.45)'
  );
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 66 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Subtle rotating forensic scanner ring on uncollected items
  if (!item.collected) {
    ctx.save();
    ctx.rotate(time * (isPhoto ? 0.9 : -1.1) + item.x * 0.01);
    ctx.strokeStyle = `${accent}99`;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const radius = 38;
  ctx.fillStyle = isDragging ? 'rgba(25, 58, 42, 0.96)' : 'rgba(10, 22, 36, 0.94)';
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
      ctx.fillStyle = 'rgba(10, 38, 22, 0.55)';
      ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    }
    ctx.restore();
  }

  // Metallic double rim bezel
  ctx.strokeStyle = accent;
  ctx.lineWidth = isDragging ? 4 : 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (item.collected) {
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-13, 1);
    ctx.lineTo(-3, 11);
    ctx.lineTo(15, -11);
    ctx.stroke();
  } else {
    // Twinkling discovery glint star on upper-right edge
    const glint = 0.5 + Math.sin(time * 7 + item.y) * 0.5;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.4 + glint * 0.55})`;
    ctx.beginPath();
    ctx.arc(24, -24, 3.2 + glint * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (photoProgress > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, 48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * photoProgress);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  if (item.discovered || isDragging) {
    const labelText = isDragging ? `PICKED UP: ${item.label}` : item.label;
    ctx.font = `700 13px ${FONT_DISPLAY}`;
    const lw = Math.ceil(ctx.measureText(labelText).width) + 18;
    drawRoundRect(ctx, -lw / 2, 46, lw, 24, 7);
    ctx.fillStyle = 'rgba(6, 15, 28, 0.92)';
    ctx.fill();
    ctx.strokeStyle = item.collected ? 'rgba(74, 222, 128, 0.65)' : `${accent}88`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = item.collected ? '#86efac' : '#f4f9ff';
    ctx.fillText(labelText, 0, 58);
  }
  ctx.restore();
}

function drawSpecimenBottle(ctx, bottlePos, highlight, count, time) {
  const pulse = highlight ? 1 + Math.sin(time * 8) * 0.07 : 1;
  ctx.save();
  ctx.translate(bottlePos.x, bottlePos.y);
  ctx.scale(pulse, pulse);

  // Soft bio-glow aura behind lab jar
  const aura = ctx.createRadialGradient(0, 8, 12, 0, 8, 78);
  aura.addColorStop(0, highlight ? 'rgba(57, 255, 106, 0.42)' : 'rgba(125, 211, 252, 0.22)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 8, 78, 0, Math.PI * 2);
  ctx.fill();

  if (highlight) {
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.arc(0, 4, 76, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    drawRoundRect(ctx, -56, -86, 112, 26, 8);
    ctx.fillStyle = 'rgba(14, 56, 32, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 12px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#39ff6a';
    ctx.fillText('DROP HERE', 0, -73);
  }

  // 3D Glass lab jar body
  const glassGrad = ctx.createLinearGradient(-34, 0, 34, 0);
  glassGrad.addColorStop(0, 'rgba(130, 210, 255, 0.28)');
  glassGrad.addColorStop(0.28, 'rgba(18, 44, 68, 0.88)');
  glassGrad.addColorStop(0.75, 'rgba(10, 26, 44, 0.92)');
  glassGrad.addColorStop(1, 'rgba(130, 210, 255, 0.22)');

  drawRoundRect(ctx, -33, -24, 66, 74, 15);
  ctx.fillStyle = glassGrad;
  ctx.fill();

  // Rising glowing bio-liquid + animated bubbles clipped inside glass jar
  const fillH = Math.min(1, count / 5) * 58;
  if (fillH > 0) {
    ctx.save();
    drawRoundRect(ctx, -29, -20, 58, 66, 12);
    ctx.clip();

    const liqTop = 46 - fillH;
    const liqGrad = ctx.createLinearGradient(0, liqTop, 0, 48);
    liqGrad.addColorStop(0, 'rgba(134, 255, 120, 0.85)');
    liqGrad.addColorStop(1, 'rgba(16, 138, 62, 0.92)');
    ctx.fillStyle = liqGrad;
    ctx.beginPath();
    ctx.moveTo(-32, 48);
    ctx.lineTo(-32, liqTop);
    ctx.quadraticCurveTo(0, liqTop + Math.sin(time * 6) * 4, 32, liqTop);
    ctx.lineTo(32, 48);
    ctx.closePath();
    ctx.fill();

    // Animated rising glowing bubbles inside liquid
    ctx.fillStyle = 'rgba(220, 255, 200, 0.72)';
    for (let i = 0; i < 4; i++) {
      const bx = -16 + i * 11;
      const by = 44 - ((time * 28 + i * 17) % Math.max(8, fillH));
      ctx.beginPath();
      ctx.arc(bx, by, 2.4 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Printed translucent forensic band label on jar
  ctx.fillStyle = 'rgba(8, 18, 30, 0.68)';
  ctx.fillRect(-31, 4, 62, 18);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 9px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#ffc845';
  ctx.fillText('BIO-SAMPLE', 0, 13);

  // Outer glass rim & specular glass reflection streak
  drawRoundRect(ctx, -33, -24, 66, 74, 15);
  ctx.strokeStyle = highlight ? '#39ff6a' : '#7dd3fc';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(235, 250, 255, 0.45)';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-22, -14);
  ctx.lineTo(-22, 34);
  ctx.stroke();

  // Glass bottle neck + ridged amber-brass screw cap
  drawRoundRect(ctx, -20, -34, 40, 12, 4);
  ctx.fillStyle = 'rgba(120, 195, 240, 0.45)';
  ctx.fill();
  ctx.strokeStyle = '#7dd3fc';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const capGrad = ctx.createLinearGradient(-23, -48, 23, -48);
  capGrad.addColorStop(0, '#b45309');
  capGrad.addColorStop(0.5, '#fcd34d');
  capGrad.addColorStop(1, '#92400e');
  drawRoundRect(ctx, -23, -49, 46, 17, 5);
  ctx.fillStyle = capGrad;
  ctx.fill();
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Cap grip ridges
  ctx.strokeStyle = 'rgba(69, 26, 3, 0.55)';
  ctx.lineWidth = 1.5;
  for (let gx = -14; gx <= 14; gx += 7) {
    ctx.beginPath();
    ctx.moveTo(gx, -46);
    ctx.lineTo(gx, -35);
    ctx.stroke();
  }

  // Bottom jar status pill
  drawRoundRect(ctx, -56, 56, 112, 24, 7);
  ctx.fillStyle = 'rgba(6, 15, 28, 0.90)';
  ctx.fill();
  ctx.strokeStyle = highlight ? '#39ff6a' : 'rgba(125, 211, 252, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#eef6ff';
  ctx.fillText(`JAR (${count}/5)`, 0, 68);
  ctx.restore();
}
