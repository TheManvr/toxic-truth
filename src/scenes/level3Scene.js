import { createLevel3State } from '../levels/level3Logic.js';
import { drawRoundRect, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';
import { drawTutorialModal } from './level1Scene.js';

export function createLevel3Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let scrollX = 0;
  let hitFlash = 0;
  let prevPlayerY = 375;
  let tiltAngle = 0;
  let winHandled = false;
  let lossHandled = false;
  let time = 0;

  function enter() {
    logic = createLevel3State();
    scrollX = 0;
    hitFlash = 0;
    prevPlayerY = 375;
    tiltAngle = 0;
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
    const dy = (after.playerY - prevPlayerY) / Math.max(0.016, dt || 0.016);
    const targetTilt = Math.max(-0.22, Math.min(0.22, dy * 0.00055));
    tiltAngle += (targetTilt - tiltAngle) * Math.min(1, dt * 10);
    prevPlayerY = after.playerY;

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
    // 1. Scrolling valley background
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

    // 2. Parallax floating toxic spore motes across valley
    drawValleySpores(ctx, time);

    // 3. Scrolling billowing volumetric Toxic Fog Walls with industrial safe-gap rails
    for (const w of snap.walls) {
      drawToxicWall(ctx, w, time);
    }

    // 4. Richly illustrated tan-skinned Art runner with glasses & dual-canister gas mask
    if (snap.phase !== 'tutorial') {
      const blink = snap.invulnTimer > 0 && Math.floor(time * 16) % 2 === 0;
      if (!blink) {
        drawResearcher(ctx, snap.playerX, snap.playerY, snap.maskOn, tiltAngle, time);
      }
    }

    // 5. Subtle gas-mask visor corners when worn
    if (snap.maskOn && snap.phase === 'playing') {
      const visor = ctx.createRadialGradient(640, 360, 340, 640, 360, 770);
      visor.addColorStop(0, 'rgba(0,0,0,0)');
      visor.addColorStop(1, 'rgba(3, 14, 10, 0.56)');
      ctx.fillStyle = visor;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // 6. Hit flash
    if (hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 71, 87, ${hitFlash * 0.85})`;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // 7. Gas-mask warning prompt overlay (5s countdown)
    if (snap.phase === 'mask_warning') {
      drawRoundRect(ctx, 220, 210, 840, 265, 20);
      ctx.fillStyle = 'rgba(26, 12, 16, 0.94)';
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

function drawValleySpores(ctx, time) {
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const sx = 1280 - (((i * 97 + time * (65 + (i % 4) * 28)) % 1340) - 30);
    const sy = 100 + ((i * 67) % 580) + Math.sin(time * 2.2 + i) * 16;
    const r = 2 + (i % 3) * 1.4;
    ctx.fillStyle = `rgba(120, 255, 148, ${0.22 + Math.sin(time * 4 + i) * 0.14})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawResearcher(ctx, x, y, maskOn, tilt, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  // Clean visibility halo against dark toxic valley
  const halo = ctx.createRadialGradient(0, -2, 8, 0, -2, 58);
  halo.addColorStop(0, maskOn ? 'rgba(57, 255, 106, 0.28)' : 'rgba(125, 211, 252, 0.34)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -2, 58, 0, Math.PI * 2);
  ctx.fill();

  // Tan field backpack behind Art's shoulders
  drawRoundRect(ctx, -32, 4, 20, 32, 7);
  ctx.fillStyle = '#5c4631';
  ctx.fill();
  ctx.strokeStyle = '#24180d';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Olive field researcher jacket with collar & zipper
  const jacketGrad = ctx.createLinearGradient(-22, 6, 22, 42);
  jacketGrad.addColorStop(0, '#4f6246');
  jacketGrad.addColorStop(1, '#263324');
  drawRoundRect(ctx, -21, 7, 42, 33, 11);
  ctx.fillStyle = jacketGrad;
  ctx.fill();
  ctx.strokeStyle = '#182217';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Backpack straps & front jacket zipper
  ctx.strokeStyle = '#7a5d41';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-12, 9); ctx.lineTo(-14, 38);
  ctx.moveTo(12, 9); ctx.lineTo(14, 38);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(200, 220, 195, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 12); ctx.lineTo(0, 39);
  ctx.stroke();

  // Neck
  ctx.fillStyle = '#996439';
  ctx.fillRect(-7, 2, 14, 10);

  // Round youthful warm-tan face with soft 3D cheek shading
  const faceGrad = ctx.createRadialGradient(-4, -14, 4, 0, -10, 24);
  faceGrad.addColorStop(0, '#c89262');
  faceGrad.addColorStop(0.7, '#b0794b');
  faceGrad.addColorStop(1, '#85532c');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(0, -10, 23, 21, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3b220f';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Ear on left
  ctx.fillStyle = '#a46f43';
  ctx.beginPath();
  ctx.ellipse(-22, -10, 4.5, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Detailed short black hair with tousled fringe strands
  ctx.fillStyle = '#121822';
  ctx.beginPath();
  ctx.ellipse(0, -17, 24, 16, 0, Math.PI * 1.03, -0.03);
  ctx.lineTo(22, -14);
  ctx.lineTo(15, -21);
  ctx.lineTo(8, -16);
  ctx.lineTo(1, -21);
  ctx.lineTo(-7, -15);
  ctx.lineTo(-15, -20);
  ctx.lineTo(-22, -12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#36485e';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-4, -24, 12, Math.PI * 1.15, Math.PI * 1.78);
  ctx.stroke();

  // Crisp rectangular eyeglasses with reflective sky-blue glass sheen
  ctx.fillStyle = 'rgba(210, 242, 255, 0.42)';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4;
  drawRoundRect(ctx, -14, -16, 12, 9, 2);
  ctx.fill();
  ctx.stroke();
  drawRoundRect(ctx, 2, -16, 12, 9, 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, -12);
  ctx.lineTo(2, -12);
  ctx.stroke();

  // Eyes behind glasses
  ctx.fillStyle = '#111827';
  ctx.beginPath();
  ctx.arc(-8, -11.5, 2, 0, Math.PI * 2);
  ctx.arc(8, -11.5, 2, 0, Math.PI * 2);
  ctx.fill();

  if (maskOn) {
    // Detailed tactical dual-canister respirator gas mask
    const maskGrad = ctx.createLinearGradient(0, -6, 0, 14);
    maskGrad.addColorStop(0, '#2a3b4c');
    maskGrad.addColorStop(1, '#101922');
    drawRoundRect(ctx, -15, -5, 30, 18, 7);
    ctx.fillStyle = maskGrad;
    ctx.fill();
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Central exhale valve grille + green O2 OK LED
    ctx.fillStyle = '#0a1219';
    ctx.beginPath();
    ctx.arc(0, 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#39ff6a';
    ctx.beginPath();
    ctx.arc(0, 4, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Twin side filter canisters with amber trim
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#1f2d3a';
      ctx.beginPath();
      ctx.arc(side * 16, 5, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffc845';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Gentle animated exhaled breath mist puff
    const puffCycle = (time * 1.4) % 1;
    ctx.fillStyle = `rgba(210, 255, 232, ${(1 - puffCycle) * 0.42})`;
    ctx.beginPath();
    ctx.arc(16 + puffCycle * 28, 4 - puffCycle * 8, 4 + puffCycle * 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawToxicWall(ctx, w, time) {
  const left = w.x - w.width * 0.5;
  const topHeight = Math.max(0, w.gapTop - 82);
  const bottomHeight = Math.max(0, 720 - w.gapBottom);

  ctx.save();
  const segments = [
    { y: 82, h: topHeight, edgeY: w.gapTop, isTop: true },
    { y: w.gapBottom, h: bottomHeight, edgeY: w.gapBottom, isTop: false },
  ];

  for (const seg of segments) {
    if (seg.h <= 0) continue;

    // 1. Dense volumetric toxic chemical wall core
    const wallGrad = ctx.createLinearGradient(left - 10, 0, left + w.width + 10, 0);
    wallGrad.addColorStop(0, 'rgba(10, 58, 28, 0.72)');
    wallGrad.addColorStop(0.3, 'rgba(26, 152, 68, 0.90)');
    wallGrad.addColorStop(0.55, 'rgba(57, 240, 106, 0.94)');
    wallGrad.addColorStop(0.85, 'rgba(20, 118, 52, 0.88)');
    wallGrad.addColorStop(1, 'rgba(10, 58, 28, 0.72)');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(left, seg.y, w.width, seg.h);

    // 2. Layered billowing toxic cloud puffs along both edges of the column
    for (let py = seg.y + 18; py < seg.y + seg.h - 14; py += 36) {
      const sway = Math.sin(time * 3.8 + py * 0.06 + w.id) * 10;
      const puffR = 24 + Math.cos(time * 2.5 + py * 0.04) * 5;

      // Dark outer toxic plume
      ctx.fillStyle = 'rgba(14, 92, 42, 0.58)';
      ctx.beginPath();
      ctx.arc(left + 4 + sway * 0.5, py, puffR, 0, Math.PI * 2);
      ctx.arc(left + w.width - 4 - sway * 0.5, py + 12, puffR * 0.92, 0, Math.PI * 2);
      ctx.fill();

      // Bright glowing inner chemical core bubble
      ctx.fillStyle = 'rgba(145, 255, 168, 0.34)';
      ctx.beginPath();
      ctx.ellipse(w.x + sway * 0.65, py, w.width * 0.36, 16, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Industrial black-and-lime hazard warning bar framing the exact gap boundary
    const railY = seg.isTop ? seg.edgeY - 14 : seg.edgeY;
    ctx.save();
    drawRoundRect(ctx, left - 6, railY, w.width + 12, 14, 4);
    ctx.clip();
    ctx.fillStyle = '#0e1d15';
    ctx.fillRect(left - 6, railY, w.width + 12, 14);
    ctx.fillStyle = '#4bff82';
    for (let sx = left - 18; sx < left + w.width + 24; sx += 22) {
      ctx.beginPath();
      ctx.moveTo(sx, railY + 14);
      ctx.lineTo(sx + 10, railY);
      ctx.lineTo(sx + 20, railY);
      ctx.lineTo(sx + 10, railY + 14);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    drawRoundRect(ctx, left - 6, railY, w.width + 12, 14, 4);
    ctx.strokeStyle = '#9cffb8';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  // 4. Clean glowing airflow lines + directional SAFE GAP cue inside the safe tunnel
  const gapMidY = (w.gapTop + w.gapBottom) * 0.5;
  const arrowAlpha = 0.45 + Math.sin(time * 6 + w.id) * 0.25;

  ctx.strokeStyle = `rgba(120, 255, 180, ${arrowAlpha * 0.45})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  ctx.beginPath();
  ctx.moveTo(w.x - 42, gapMidY - 34); ctx.lineTo(w.x + 42, gapMidY - 34);
  ctx.moveTo(w.x - 42, gapMidY + 34); ctx.lineTo(w.x + 42, gapMidY + 34);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = `rgba(155, 255, 192, ${arrowAlpha + 0.15})`;
  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('◀ SAFE ▶', w.x, gapMidY);

  ctx.restore();
}
