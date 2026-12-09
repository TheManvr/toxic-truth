import { drawDwellButton, drawRoundRect, FONT_DISPLAY } from './dwellButton.js';

export const PAUSE_BUTTON = Object.freeze({
  id: 'hud_pause',
  x: 1138,
  y: 18,
  w: 122,
  h: 44,
  label: 'Pause',
  fontSize: 17,
  variant: 'subtle',
  radius: 10,
});

export function drawHud(ctx, hudConfig, dwellState, { videoEl, rawTracking, inputMode, maskGuide = null } = {}) {
  ctx.save();

  // Top translucent HUD strip
  ctx.fillStyle = 'rgba(6, 13, 24, 0.72)';
  ctx.fillRect(0, 0, 1280, 76);
  ctx.fillStyle = 'rgba(57, 255, 106, 0.22)';
  ctx.fillRect(0, 75, 1280, 1);

  // Level Title on far left
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#e8f4ff';
  ctx.fillText(hudConfig.title || 'Toxic Truth', 24, 38);

  let cursorX = 310;

  // Hearts
  if (typeof hudConfig.hearts === 'number') {
    const maxHearts = hudConfig.maxHearts ?? 3;
    for (let i = 0; i < maxHearts; i++) {
      drawHeart(ctx, cursorX + i * 32, 38, i < hudConfig.hearts);
    }
    cursorX += maxHearts * 32 + 24;
  }

  // Bullets
  if (typeof hudConfig.bullets === 'number') {
    drawBadge(ctx, cursorX, 19, 138, 38, `Ammo ${hudConfig.bullets}/12`, '#ffc845');
    cursorX += 154;
  }

  // Mutant HP
  if (typeof hudConfig.mutantHp === 'number') {
    drawMeter(ctx, cursorX, 24, 175, 28, 'Mutant', hudConfig.mutantHp / (hudConfig.maxMutantHp || 5), '#ff4757');
    cursorX += 192;
  }

  // Evidence counter (Level 2)
  if (typeof hudConfig.photos === 'number' && typeof hudConfig.samples === 'number') {
    drawBadge(ctx, cursorX, 19, 275, 38, `Photos ${hudConfig.photos}/5  ·  Samples ${hudConfig.samples}/5`, '#ffc845');
    cursorX += 292;
  }

  // Oxygen bar (Level 3)
  if (typeof hudConfig.oxygen === 'number') {
    const color = hudConfig.oxygen <= 25 ? '#ff4757' : '#39ff6a';
    drawMeter(ctx, cursorX, 24, 195, 28, `O2 ${Math.round(hudConfig.oxygen)}%`, hudConfig.oxygen / 100, color);
    cursorX += 212;
  }

  // Clouds dodged (Level 3)
  if (typeof hudConfig.dodged === 'number') {
    drawBadge(ctx, cursorX, 19, 155, 38, `Dodged ${hudConfig.dodged}/20`, '#7dd3fc');
    cursorX += 170;
  }

  // Energy bar (Level 4)
  if (typeof hudConfig.energy === 'number') {
    const target = hudConfig.targetEnergy || 10;
    drawMeter(ctx, cursorX, 24, 210, 28, `Energy ${hudConfig.energy}/${target}`, hudConfig.energy / target, '#39ff6a');
    cursorX += 226;
  }

  // Build step badge (Level 5)
  if (hudConfig.buildLabel) {
    drawBadge(ctx, cursorX, 19, 240, 38, hudConfig.buildLabel, '#ffc845');
    cursorX += 256;
  }

  // Timer (Levels 3 & 5)
  if (typeof hudConfig.timeLeftSec === 'number') {
    const secs = Math.max(0, Math.ceil(hudConfig.timeLeftSec));
    const color = secs <= 15 ? '#ff4757' : '#e8f4ff';
    drawBadge(ctx, cursorX, 19, 122, 38, `${secs}s`, color);
  }

  // Top-right Pause dwell button
  drawDwellButton(ctx, PAUSE_BUTTON, dwellState);

  // Bottom-right mirrored camera PiP (diegetic field camcorder inset)
  drawCameraPiP(ctx, videoEl, rawTracking, inputMode, maskGuide);

  ctx.restore();
}

function drawHeart(ctx, cx, cy, filled) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.bezierCurveTo(-12, -2, -12, -12, -5, -12);
  ctx.bezierCurveTo(-1, -12, 0, -8, 0, -7);
  ctx.bezierCurveTo(0, -8, 1, -12, 5, -12);
  ctx.bezierCurveTo(12, -12, 12, -2, 0, 7);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff4757' : 'rgba(255, 71, 87, 0.18)';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = filled ? '#ff8fa0' : 'rgba(255, 71, 87, 0.45)';
  ctx.stroke();
  ctx.restore();
}

function drawBadge(ctx, x, y, w, h, label, accent) {
  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(13, 27, 46, 0.9)';
  ctx.fill();
  ctx.strokeStyle = `${accent}66`;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = `700 16px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.restore();
}

function drawMeter(ctx, x, y, w, h, label, ratio, color) {
  const clamped = Math.max(0, Math.min(1, ratio));
  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 8);
  ctx.fillStyle = 'rgba(10, 22, 38, 0.92)';
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = `${color}cc`;
  ctx.fillRect(x, y, w * clamped, h);
  ctx.restore();

  ctx.strokeStyle = `${color}88`;
  ctx.lineWidth = 1.5;
  drawRoundRect(ctx, x, y, w, h, 8);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 14px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2);
  ctx.restore();
}

function drawCameraPiP(ctx, videoEl, rawTracking, inputMode, maskGuide) {
  const w = 200;
  const h = 112;
  const x = 1280 - w - 20;
  const y = 720 - h - 20;

  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(6, 13, 24, 0.85)';
  ctx.fill();

  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 10);
  ctx.clip();

  if (inputMode === 'camera' && videoEl && videoEl.readyState >= 2) {
    ctx.save();
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, 0, 0, w, h);
    ctx.restore();

    // Subtle hand & nose indicators
    for (const hand of rawTracking?.hands || []) {
      const tip = hand[8];
      const palm = hand[9];
      if (palm) {
        ctx.fillStyle = '#39ff6a';
        ctx.beginPath();
        ctx.arc(x + palm.x * w, y + palm.y * h, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (tip) {
        ctx.fillStyle = '#ffc845';
        ctx.beginPath();
        ctx.arc(x + tip.x * w, y + tip.y * h, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (rawTracking?.face?.[1]) {
      const nose = rawTracking.face[1];
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.arc(x + nose.x * w, y + nose.y * h, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#0b182a';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#6f92b8';
    ctx.font = `700 13px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(inputMode === 'mouse' ? 'MOUSE MODE' : 'CAMERA OFF', x + w / 2, y + h / 2);
  }

  // Level 3 diegetic face-alignment guide during mask warning (tracks cachedFace position)
  if (maskGuide?.active) {
    const fx = maskGuide.cachedFace ? maskGuide.cachedFace.x : 0.5;
    const fy = maskGuide.cachedFace ? maskGuide.cachedFace.y + 0.03 : 0.55;
    const cx = x + Math.max(0.18, Math.min(0.82, fx)) * w;
    const cy = y + Math.max(0.22, Math.min(0.82, fy)) * h;
    ctx.strokeStyle = maskGuide.holding ? '#39ff6a' : '#ffc845';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(cx, cy, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (maskGuide.progress > 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * maskGuide.progress);
      ctx.strokeStyle = '#39ff6a';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  ctx.restore();

  // Camcorder border + subtle recording indicator dot
  ctx.strokeStyle = maskGuide?.active ? '#ffc845' : 'rgba(57, 255, 106, 0.45)';
  ctx.lineWidth = 2;
  drawRoundRect(ctx, x, y, w, h, 10);
  ctx.stroke();

  ctx.fillStyle = inputMode === 'camera' ? '#39ff6a' : '#7dd3fc';
  ctx.beginPath();
  ctx.arc(x + 12, y + 12, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
