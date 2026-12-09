import { createLevel2State } from '../levels/level2Logic.js';
import { drawRoundRect, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';
import { drawTutorialModal } from './level1Scene.js';

export function createLevel2Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let flashAlpha = 0;
  let winDelay = -1;
  let time = 0;

  // Offscreen canvas for smooth darkness + radial flashlight cutout
  const maskCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (maskCanvas) {
    maskCanvas.width = 1280;
    maskCanvas.height = 720;
  }
  const maskCtx = maskCanvas ? maskCanvas.getContext('2d') : null;

  function enter() {
    logic = createLevel2State();
    flashAlpha = 0;
    winDelay = -1;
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
        { id: 'l2_ready', x: 490, y: 532, w: 300, h: 70, label: 'Start Search', fontSize: 24, variant: 'primary' },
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

    if (winDelay >= 0) {
      winDelay -= dt;
      if (winDelay <= 0) {
        winDelay = -1;
        gameState.finishLevel(2);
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

    if (logic.getSnapshot().phase === 'won' && winDelay < 0) {
      // Allow the final 3s centered vocab card to display cleanly before advancing
      winDelay = 3.1;
    }
  }

  function draw(ctx, dwellState, { videoEl, rawTracking, input, inputMode } = {}) {
    if (!logic) return;
    const snap = logic.getSnapshot();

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

      // Subtle toxic stream strip along top-right & fallen mutant silhouette center
      ctx.fillStyle = 'rgba(28, 201, 80, 0.14)';
      ctx.beginPath();
      ctx.ellipse(910, 235, 290, 62, -0.06, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(15, 25, 32, 0.9)';
      ctx.beginPath();
      ctx.ellipse(710, 470, 220, 125, 0.08, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Draw all 10 evidence items on the ground
    for (const item of snap.items) {
      if (snap.draggedSampleId === item.id) continue;
      drawEvidenceItem(ctx, item, time, snap.photoTargetId === item.id ? snap.photoHoldProgress : 0);
    }

    // 3. Darkness fog-of-war mask with radial flashlight cone + faint discovered halos
    if (maskCtx && snap.phase === 'playing') {
      maskCtx.globalCompositeOperation = 'source-over';
      maskCtx.clearRect(0, 0, 1280, 720);
      maskCtx.fillStyle = 'rgba(2, 6, 12, 0.94)';
      maskCtx.fillRect(0, 0, 1280, 720);

      maskCtx.globalCompositeOperation = 'destination-out';
      // Main flashlight cone
      const cone = maskCtx.createRadialGradient(
        snap.lightPos.x,
        snap.lightPos.y,
        40,
        snap.lightPos.x,
        snap.lightPos.y,
        245
      );
      cone.addColorStop(0, 'rgba(0,0,0,1)');
      cone.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      cone.addColorStop(1, 'rgba(0,0,0,0)');
      maskCtx.fillStyle = cone;
      maskCtx.beginPath();
      maskCtx.arc(snap.lightPos.x, snap.lightPos.y, 245, 0, Math.PI * 2);
      maskCtx.fill();

      // Soft discovered glow windows so found evidence never vanishes back into pitch darkness
      for (const item of snap.items) {
        if (!item.discovered) continue;
        const halo = maskCtx.createRadialGradient(item.x, item.y, 12, item.x, item.y, 82);
        halo.addColorStop(0, 'rgba(0,0,0,0.75)');
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        maskCtx.fillStyle = halo;
        maskCtx.beginPath();
        maskCtx.arc(item.x, item.y, 82, 0, Math.PI * 2);
        maskCtx.fill();
      }

      // Keep sample bottle always visible
      const bGlow = maskCtx.createRadialGradient(
        snap.bottlePos.x,
        snap.bottlePos.y,
        20,
        snap.bottlePos.x,
        snap.bottlePos.y,
        120
      );
      bGlow.addColorStop(0, 'rgba(0,0,0,0.92)');
      bGlow.addColorStop(1, 'rgba(0,0,0,0)');
      maskCtx.fillStyle = bGlow;
      maskCtx.beginPath();
      maskCtx.arc(snap.bottlePos.x, snap.bottlePos.y, 120, 0, Math.PI * 2);
      maskCtx.fill();

      ctx.drawImage(maskCanvas, 0, 0);

      // Subtle warm tint on flashlight rim
      const rim = ctx.createRadialGradient(
        snap.lightPos.x,
        snap.lightPos.y,
        10,
        snap.lightPos.x,
        snap.lightPos.y,
        220
      );
      rim.addColorStop(0, 'rgba(255, 232, 165, 0.14)');
      rim.addColorStop(1, 'rgba(255, 232, 165, 0)');
      ctx.fillStyle = rim;
      ctx.beginPath();
      ctx.arc(snap.lightPos.x, snap.lightPos.y, 220, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Draw Specimen Bottle (movable in 2-hand mode or docked bottom-left in 1-hand/mouse)
    if (snap.phase === 'playing') {
      drawSpecimenBottle(ctx, snap.bottlePos, Boolean(snap.draggedSampleId), snap.samplesCount, time);
    }

    // 5. Draw currently dragged sample above darkness
    if (snap.draggedSampleId && snap.dragPos) {
      const item = snap.items.find((i) => i.id === snap.draggedSampleId);
      if (item) {
        drawEvidenceItem(ctx, { ...item, x: snap.dragPos.x, y: snap.dragPos.y }, time, 0, true);
        // Guide line to bottle
        ctx.strokeStyle = 'rgba(57, 255, 106, 0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(snap.dragPos.x, snap.dragPos.y);
        ctx.lineTo(snap.bottlePos.x, snap.bottlePos.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 6. Camera shutter flash
    if (flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha})`;
      ctx.fillRect(0, 0, 1280, 720);
    }
    ctx.restore();

    // HUD + Camera PiP
    drawHud(
      ctx,
      {
        title: 'Level 2 — Evidence Hunt',
        photos: snap.photosCount,
        samples: snap.samplesCount,
      },
      dwellState,
      { videoEl, rawTracking, inputMode }
    );

    if (snap.phase === 'tutorial') {
      drawTutorialModal(ctx, {
        title: 'LEVEL 2 — EVIDENCE HUNT',
        subtitle: 'Search the pitch-dark forest to collect 5 Photos and 5 Biological Samples.',
        steps: [
          inputMode === 'mouse'
            ? 'Flashlight: Move your mouse to sweep the dark clearing and reveal glowing evidence.'
            : 'Flashlight: Open your palm (5 fingers spread) to shine light and reveal evidence.',
          inputMode === 'mouse'
            ? 'Photo (Yellow): Hold Left-click 0.5s over a camera hotspot to snap a photo.'
            : 'Photo (Yellow): Pinch thumb & index finger for 0.5s over a camera hotspot.',
          inputMode === 'mouse'
            ? 'Sample (Green): Click & drag glowing samples into the Specimen Bottle (bottom-left).'
            : 'Sample (Green): Pinch a sample and drag it to your other hand\'s bottle (or the docked corner bottle).',
        ],
        buttons: getButtons(),
        dwellState,
      });
    }
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawEvidenceItem(ctx, item, time, photoProgress, isDragging = false) {
  const pulse = 1 + Math.sin(time * 4 + item.x * 0.02) * 0.08;
  const isPhoto = item.kind === 'photo';
  const accent = item.collected ? '#4ade80' : isPhoto ? '#ffc845' : '#39ff6a';

  ctx.save();
  ctx.translate(item.x, item.y);

  // Subtle glow ring
  const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 56 * pulse);
  glow.addColorStop(0, item.collected ? 'rgba(74, 222, 128, 0.25)' : isPhoto ? 'rgba(255, 200, 69, 0.35)' : 'rgba(57, 255, 106, 0.35)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 56 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Circle badge
  ctx.fillStyle = isDragging ? 'rgba(25, 58, 42, 0.95)' : 'rgba(12, 26, 40, 0.9)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = isDragging ? 3.5 : 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Simple iconic glyph inside
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  if (item.collected) {
    ctx.beginPath();
    ctx.moveTo(-12, 1);
    ctx.lineTo(-3, 10);
    ctx.lineTo(14, -10);
    ctx.stroke();
  } else if (isPhoto) {
    // Camera icon
    drawRoundRect(ctx, -15, -9, 30, 20, 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 1, 6, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Specimen droplet/claw icon
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(13, 2, 0, 14);
    ctx.quadraticCurveTo(-13, 2, 0, -14);
    ctx.fill();
  }

  // Photo 0.5s progress ring
  if (photoProgress > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, 40, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * photoProgress);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Label beneath discovered items
  if (item.discovered || isDragging) {
    ctx.font = `700 13px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = item.collected ? '#86efac' : '#f1f7ff';
    ctx.fillText(item.label, 0, 50);
  }
  ctx.restore();
}

function drawSpecimenBottle(ctx, bottlePos, highlight, count, time) {
  const pulse = highlight ? 1 + Math.sin(time * 8) * 0.08 : 1;
  ctx.save();
  ctx.translate(bottlePos.x, bottlePos.y);
  ctx.scale(pulse, pulse);

  // Snap target ring when dragging a sample
  if (highlight) {
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Glass bottle silhouette
  drawRoundRect(ctx, -28, -26, 56, 68, 12);
  ctx.fillStyle = 'rgba(15, 42, 64, 0.88)';
  ctx.fill();
  ctx.strokeStyle = highlight ? '#39ff6a' : '#7dd3fc';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Cork / cap
  drawRoundRect(ctx, -16, -42, 32, 16, 4);
  ctx.fillStyle = '#ffc845';
  ctx.fill();

  // Fill level by samples collected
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
