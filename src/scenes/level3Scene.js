import { createLevel3State } from '../levels/level3Logic.js';
import { drawRoundRect, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';
import { drawTutorialModal } from './level1Scene.js';

export function createLevel3Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let scrollX = 0;
  let hitFlash = 0;
  let winHandled = false;
  let lossHandled = false;
  let time = 0;

  function enter() {
    logic = createLevel3State();
    scrollX = 0;
    hitFlash = 0;
    winHandled = false;
    lossHandled = false;
    time = 0;
    audio.setMaskBreathing(false);
    audio.setBgm('forestNight');
  }

  function needsFace() {
    return true;
  }

  function getButtons() {
    if (!logic) return [];
    if (logic.getSnapshot().phase === 'tutorial') {
      return [
        { id: 'l3_ready', x: 490, y: 532, w: 300, h: 70, label: 'Enter Fog Zone', fontSize: 24, variant: 'primary' },
      ];
    }
    return [];
  }

  function update(dt, input) {
    if (!logic) return;
    time += dt;
    hitFlash = Math.max(0, hitFlash - dt);

    const snap = logic.getSnapshot();
    if (snap.phase === 'tutorial') {
      if (input?.dwell?.clickedId === 'l3_ready') {
        audio.playSfx('dwellComplete');
        logic.startPlaying();
        const warnEntry = gameState.vocab.unlock('warning');
        if (warnEntry) vocabCard.showToast(warnEntry);
      }
      return;
    }

    if (snap.phase === 'playing') {
      scrollX = (scrollX + dt * 210) % 1280;
    }

    const events = logic.update(dt, input);
    for (const ev of events) {
      if (ev.type === 'SFX') audio.playSfx(ev.id);
      else if (ev.type === 'PLAYER_HIT') hitFlash = 0.4;
      else if (ev.type === 'VOCAB') {
        const entry = gameState.vocab.unlock(ev.id);
        if (entry) vocabCard.showToast(entry);
      }
    }

    const after = logic.getSnapshot();
    audio.setMaskBreathing(after.phase === 'playing' && after.maskOn);

    if (after.phase === 'won' && !winHandled) {
      winHandled = true;
      audio.setMaskBreathing(false);
      const entries = gameState.vocab.unlockLevel(3);
      vocabCard.showDeck(entries, () => {
        gameState.finishLevel(3);
      });
    } else if (after.phase === 'lost' && !lossHandled) {
      lossHandled = true;
      audio.setMaskBreathing(false);
      gameState.failLevel(after.failReason);
    }
  }

  function draw(ctx, dwellState, { videoEl, rawTracking, input, inputMode } = {}) {
    if (!logic) return;
    const snap = logic.getSnapshot();

    ctx.save();
    // Scrolling valley background
    const bg = assets.getImage('assets/backgrounds/level3_fog_bg.png');
    if (bg) {
      ctx.drawImage(bg, -scrollX, 0, 1280, 720);
      ctx.drawImage(bg, 1280 - scrollX, 0, 1280, 720);
      ctx.fillStyle = 'rgba(5, 22, 16, 0.42)';
      ctx.fillRect(0, 0, 1280, 720);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, 720);
      grad.addColorStop(0, '#07171a');
      grad.addColorStop(0.5, '#0b2a22');
      grad.addColorStop(1, '#071b14');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // Draw scrolling vertical Toxic Fog Walls (upper & lower columns with safe gap)
    for (const w of snap.walls) {
      drawToxicWall(ctx, w, time);
    }

    // Draw Art (pale-tan skin, short hair, glasses + gas mask)
    if (snap.phase !== 'tutorial') {
      const blink = snap.invulnTimer > 0 && Math.floor(time * 16) % 2 === 0;
      if (!blink) {
        drawResearcher(ctx, snap.playerX, snap.playerY, snap.maskOn);
      }
    }

    // Subtle gas-mask visor corners when worn
    if (snap.maskOn && snap.phase === 'playing') {
      const visor = ctx.createRadialGradient(640, 360, 330, 640, 360, 760);
      visor.addColorStop(0, 'rgba(0,0,0,0)');
      visor.addColorStop(1, 'rgba(3, 14, 10, 0.58)');
      ctx.fillStyle = visor;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // Hit flash
    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 71, 87, ${hitFlash * 0.85})`;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // Gas-mask warning prompt overlay (5s countdown)
    if (snap.phase === 'mask_warning') {
      drawRoundRect(ctx, 220, 210, 840, 265, 20);
      ctx.fillStyle = 'rgba(26, 12, 16, 0.92)';
      ctx.fill();
      ctx.strokeStyle = '#ff4757';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 28px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ff6b78';
      ctx.fillText(snap.warningMessage, 640, 272);

      ctx.font = `700 46px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffc845';
      ctx.fillText(`${snap.maskTimerLeft.toFixed(1)}s`, 640, 342);

      ctx.font = `500 19px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#eef6ff';
      ctx.fillText(
        inputMode === 'mouse'
          ? 'Hold the M key for 1 second to secure your gas mask!'
          : 'Cover your nose & mouth with BOTH hands for ~0.8s (see bottom-right guide)!',
        640,
        396
      );

      drawRoundRect(ctx, 390, 424, 500, 22, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fill();
      if (snap.maskProgress > 0) {
        drawRoundRect(ctx, 390, 424, 500 * snap.maskProgress, 22, 10);
        ctx.fillStyle = '#39ff6a';
        ctx.fill();
      }
    }

    ctx.restore();

    drawHud(
      ctx,
      {
        levelTag: 'LV 3',
        shortTitle: 'Toxic Fog',
        oxygen: snap.oxygen,
        dodged: snap.dodgedCount,
        timeLeftSec: snap.timeLeftSec,
        hint:
          snap.phase === 'mask_warning'
            ? {
                control: inputMode === 'mouse' ? 'HOLD M KEY (1s)' : 'COVER NOSE & MOUTH',
                goal: 'Secure your gas mask before the timer hits 0!',
                accent: '#ff6b78',
              }
            : snap.phase === 'playing'
            ? {
                control: inputMode === 'mouse' ? 'MOUSE UP / DOWN' : 'MOVE HEAD UP / DOWN',
                goal: `Pass through the glowing gaps (${snap.dodgedCount}/20 walls)`,
                accent: '#39ff6a',
              }
            : null,
      },
      dwellState,
      {
        videoEl,
        rawTracking,
        inputMode,
        maskGuide:
          snap.phase === 'mask_warning'
            ? {
                active: true,
                holding: Boolean(input?.gasMask?.holding),
                progress: snap.maskProgress,
                cachedFace: input?.cachedFace || null,
              }
            : null,
      }
    );

    if (snap.phase === 'tutorial') {
      drawTutorialModal(ctx, {
        title: 'LEVEL 3 — TOXIC FOG WALLS',
        subtitle: 'Secure your gas mask quickly, then steer through 20 toxic wall gaps (or survive 60s).',
        steps: [
          {
            badge: 'PUT ON MASK',
            text:
              inputMode === 'mouse'
                ? 'Hold the M key for 1 second before the 5s warning expires.'
                : 'Cover your nose & mouth with BOTH hands for ~0.8s (locks ON automatically).',
          },
          {
            badge: 'PASS GAPS',
            text:
              inputMode === 'mouse'
                ? 'Move your mouse Up/Down (or W/S) through the glowing gaps.'
                : 'Move your head gently Up/Down to steer through each glowing wall gap.',
          },
        ],
        buttons: getButtons(),
        dwellState,
      });
    }
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawResearcher(ctx, x, y, maskOn) {
  ctx.save();
  ctx.translate(x, y);

  // Subtle highlight halo for high visibility against dark toxic valley
  const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 48);
  halo.addColorStop(0, 'rgba(125, 211, 252, 0.32)');
  halo.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.fill();

  // Field researcher jacket
  ctx.fillStyle = '#24455d';
  drawRoundRect(ctx, -20, 8, 40, 28, 10);
  ctx.fill();
  ctx.strokeStyle = '#608fb0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Head — rounder youthful warm-tan face (หน้ากลมขึ้น ผิวแทนขึ้น)
  ctx.fillStyle = '#b07a4c';
  ctx.beginPath();
  ctx.ellipse(0, -10, 22.5, 20.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7d502d';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Short dark hair (ผมสั้น)
  ctx.fillStyle = '#151c26';
  ctx.beginPath();
  ctx.ellipse(0, -16, 22.5, 16, 0, Math.PI * 1.04, -0.04);
  ctx.lineTo(20, -14);
  ctx.lineTo(13, -20);
  ctx.lineTo(0, -18);
  ctx.lineTo(-14, -20);
  ctx.lineTo(-21, -13);
  ctx.closePath();
  ctx.fill();

  // Eyeglasses (ใส่แว่น)
  ctx.strokeStyle = '#111827';
  ctx.fillStyle = 'rgba(205, 238, 255, 0.35)';
  ctx.lineWidth = 2.2;
  ctx.fillRect(-13, -15, 11, 8);
  ctx.strokeRect(-13, -15, 11, 8);
  ctx.fillRect(2, -15, 11, 8);
  ctx.strokeRect(2, -15, 11, 8);
  ctx.beginPath();
  ctx.moveTo(-2, -11);
  ctx.lineTo(2, -11);
  ctx.stroke();

  if (maskOn) {
    // Lower-face tactical respirator mask worn below/around glasses
    ctx.fillStyle = '#192633';
    drawRoundRect(ctx, -14, -4, 28, 16, 6);
    ctx.fill();
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Side filter canister
    ctx.fillStyle = '#ffc845';
    ctx.beginPath();
    ctx.arc(14, 5, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawToxicWall(ctx, w, time) {
  const left = w.x - w.width * 0.5;
  const topHeight = Math.max(0, w.gapTop - 76);
  const bottomHeight = Math.max(0, 720 - w.gapBottom);

  ctx.save();
  // Draw upper & lower solid toxic fog wall segments
  const segments = [
    { y: 76, h: topHeight, edgeY: w.gapTop, isTop: true },
    { y: w.gapBottom, h: bottomHeight, edgeY: w.gapBottom, isTop: false },
  ];

  for (const seg of segments) {
    if (seg.h <= 0) continue;

    // Dense toxic wall core
    const wallGrad = ctx.createLinearGradient(left, 0, left + w.width, 0);
    wallGrad.addColorStop(0, 'rgba(18, 92, 46, 0.78)');
    wallGrad.addColorStop(0.5, 'rgba(46, 224, 96, 0.92)');
    wallGrad.addColorStop(1, 'rgba(16, 86, 42, 0.78)');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(left, seg.y, w.width, seg.h);

    // Subtle vertical swirling fog bands inside wall
    ctx.fillStyle = 'rgba(120, 255, 152, 0.28)';
    for (let py = seg.y + 18; py < seg.y + seg.h - 14; py += 44) {
      const wobble = Math.sin(time * 3.5 + py * 0.05 + w.id) * 8;
      ctx.beginPath();
      ctx.ellipse(w.x + wobble, py, w.width * 0.52, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing neon rim framing the safe gap edge
    ctx.fillStyle = '#5bff88';
    ctx.shadowColor = '#39ff6a';
    ctx.shadowBlur = 16;
    ctx.fillRect(left - 4, seg.isTop ? seg.edgeY - 10 : seg.edgeY, w.width + 8, 10);
    ctx.shadowBlur = 0;

    // Outer hazard borders
    ctx.strokeStyle = 'rgba(168, 255, 192, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(left, seg.y, w.width, seg.h);
  }

  // Clear glowing SAFE GAP directional marker inside the opening
  const gapMidY = (w.gapTop + w.gapBottom) * 0.5;
  const arrowAlpha = 0.45 + Math.sin(time * 6 + w.id) * 0.25;
  ctx.fillStyle = `rgba(140, 255, 180, ${arrowAlpha})`;
  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('◀ SAFE ▶', w.x, gapMidY);

  ctx.restore();
}
