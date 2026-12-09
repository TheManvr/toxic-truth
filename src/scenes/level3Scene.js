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

      // Parallax scrolling tree silhouettes
      ctx.fillStyle = 'rgba(4, 14, 14, 0.72)';
      for (let i = -1; i < 12; i++) {
        const tx = i * 130 - (scrollX % 130);
        ctx.fillRect(tx, 90 + (i % 3) * 35, 34, 630);
      }
    }

    // Ambient low neon mist
    const mist = ctx.createLinearGradient(0, 500, 0, 720);
    mist.addColorStop(0, 'rgba(57, 255, 106, 0)');
    mist.addColorStop(1, 'rgba(57, 255, 106, 0.25)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 500, 1280, 220);

    // Draw toxic smoke clouds
    for (const c of snap.clouds) {
      drawToxicCloud(ctx, c, time);
    }

    // Draw Art character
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
      visor.addColorStop(1, 'rgba(3, 14, 10, 0.62)');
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
          : 'Cover your nose & mouth with BOTH hands for 1 second (see bottom-right guide)!',
        640,
        396
      );

      // Mask hold progress bar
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

    // HUD + Camera PiP with Level 3 diegetic face alignment ring
    drawHud(
      ctx,
      {
        title: 'Level 3 — Toxic Fog',
        oxygen: snap.oxygen,
        dodged: snap.dodgedCount,
        timeLeftSec: snap.timeLeftSec,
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
        title: 'LEVEL 3 — TOXIC FOG',
        subtitle: 'Put on your gas mask quickly, then weave past 20 toxic clouds or survive 60 seconds.',
        steps: [
          inputMode === 'mouse'
            ? 'Gas Mask: Hold M for 1 second before the 5-second warning expires.'
            : 'Gas Mask: Cover your nose & mouth with BOTH hands for 1 second (locks ON once secured).',
          inputMode === 'mouse'
            ? 'Dodge Clouds: Move Mouse Up/Down (or W/S / Arrow keys) to avoid neon smoke clouds.'
            : 'Dodge Clouds: Move your head gently up and down to steer clear of neon smoke clouds.',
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

  // Subtle glow halo
  const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 48);
  halo.addColorStop(0, 'rgba(125, 211, 252, 0.35)');
  halo.addColorStop(1, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, Math.PI * 2);
  ctx.fill();

  // Jacket torso
  ctx.fillStyle = '#1f4e78';
  drawRoundRect(ctx, -20, 8, 40, 28, 10);
  ctx.fill();

  // Head
  ctx.fillStyle = '#e8c4a0';
  ctx.beginPath();
  ctx.arc(0, -10, 20, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = '#182230';
  ctx.beginPath();
  ctx.arc(0, -14, 20, Math.PI, 0);
  ctx.fill();

  if (maskOn) {
    // Gas mask goggles + respirator canister
    ctx.fillStyle = '#1b2836';
    drawRoundRect(ctx, -16, -16, 32, 24, 8);
    ctx.fill();
    ctx.fillStyle = '#39ff6a';
    ctx.beginPath();
    ctx.arc(-6, -8, 5, 0, Math.PI * 2);
    ctx.arc(8, -8, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffc845';
    ctx.beginPath();
    ctx.arc(16, 4, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawToxicCloud(ctx, c, time) {
  ctx.save();
  ctx.translate(c.x, c.y);

  const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, c.radius * 1.25);
  grad.addColorStop(0, 'rgba(57, 255, 106, 0.85)');
  grad.addColorStop(0.6, 'rgba(28, 175, 72, 0.55)');
  grad.addColorStop(1, 'rgba(12, 85, 36, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, c.radius * 1.25, 0, Math.PI * 2);
  ctx.fill();

  // Swirling puffs
  ctx.fillStyle = 'rgba(72, 255, 120, 0.45)';
  for (let i = 0; i < 4; i++) {
    const ang = time * 1.5 + i * (Math.PI / 2);
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * 18, Math.sin(ang) * 14, c.radius * 0.46, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
