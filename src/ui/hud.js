import { drawDwellButton, drawRoundRect, FONT_DISPLAY } from './dwellButton.js';

export const PAUSE_BUTTON = Object.freeze({
  id: 'hud_pause',
  x: 1126,
  y: 18,
  w: 134,
  h: 46,
  label: '❚❚ Pause',
  fontSize: 17,
  variant: 'subtle',
  radius: 12,
});

export function drawHud(ctx, hudConfig, dwellState, { videoEl, rawTracking, inputMode, maskGuide = null } = {}) {
  ctx.save();

  // Clean high-contrast top glass bar (82px)
  const barGrad = ctx.createLinearGradient(0, 0, 0, 82);
  barGrad.addColorStop(0, 'rgba(6, 14, 26, 0.90)');
  barGrad.addColorStop(1, 'rgba(8, 18, 32, 0.78)');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, 0, 1280, 82);

  ctx.fillStyle = 'rgba(57, 255, 106, 0.28)';
  ctx.fillRect(0, 81, 1280, 1.5);

  // Left: Level chip + bold clean title
  let cursorX = 20;
  if (hudConfig.levelTag) {
    const tagW = hudConfig.levelTag.length > 4 ? 76 : 64;
    drawRoundRect(ctx, cursorX, 20, tagW, 42, 10);
    ctx.fillStyle = 'rgba(57, 255, 106, 0.16)';
    ctx.fill();
    ctx.strokeStyle = '#39ff6a';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 16px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#39ff6a';
    ctx.fillText(hudConfig.levelTag, cursorX + tagW / 2, 41);
    cursorX += tagW + 14;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 20px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#f4f9ff';
  const titleText = hudConfig.shortTitle || hudConfig.title || 'Toxic Truth';
  ctx.fillText(titleText, cursorX, 41);
  const titleW = Math.min(220, Math.ceil(ctx.measureText(titleText).width));
  cursorX += titleW + 26;

  // Hearts inside a clean dark pill
  if (typeof hudConfig.hearts === 'number') {
    const maxHearts = hudConfig.maxHearts ?? 3;
    const pillW = maxHearts * 34 + 22;
    drawPillBg(ctx, cursorX, 18, pillW, 46, 'rgba(255, 71, 87, 0.35)');
    for (let i = 0; i < maxHearts; i++) {
      drawHeart(ctx, cursorX + 26 + i * 34, 42, i < hudConfig.hearts);
    }
    cursorX += pillW + 14;
  }

  // Ammo pill with bullet icon (Level 1)
  if (typeof hudConfig.bullets === 'number') {
    const lowAmmo = hudConfig.bullets <= 3;
    const accent = lowAmmo ? '#ff6b78' : '#ffc845';
    drawIconPill(ctx, cursorX, 18, 152, 46, 'AMMO', `${hudConfig.bullets}/12`, accent, 'bullet');
    cursorX += 166;
  }

  // Mutant segmented HP pips (Level 1)
  if (typeof hudConfig.mutantHp === 'number') {
    const maxHp = hudConfig.maxMutantHp || 5;
    drawSegmentedPips(ctx, cursorX, 18, 224, 46, 'MUTANTS', hudConfig.mutantHp, maxHp, '#ff4757');
    cursorX += 238;
  }

  // Level 2: Clean 2-Step Phase Pills (highlights active stage clearly!)
  if (typeof hudConfig.photos === 'number' && typeof hudConfig.samples === 'number') {
    const photoActive = hudConfig.activeStage !== 'sample';
    const sampleActive = hudConfig.activeStage === 'sample';

    drawStepStatPill(
      ctx,
      cursorX,
      18,
      198,
      46,
      '1. PHOTOS',
      `${hudConfig.photos}/5`,
      photoActive ? '#ffc845' : '#4ade80',
      photoActive,
      hudConfig.photos >= 5
    );
    cursorX += 210;

    drawStepStatPill(
      ctx,
      cursorX,
      18,
      212,
      46,
      '2. SAMPLES',
      `${hudConfig.samples}/5`,
      sampleActive ? '#39ff6a' : '#7a97b8',
      sampleActive,
      hudConfig.samples >= 5
    );
    cursorX += 224;
  }

  // Oxygen bar (Level 3)
  if (typeof hudConfig.oxygen === 'number') {
    const pct = Math.round(hudConfig.oxygen);
    const color = pct <= 25 ? '#ff4757' : pct <= 50 ? '#ffc845' : '#39ff6a';
    drawMeter(ctx, cursorX, 18, 218, 46, `O2  ${pct}%`, hudConfig.oxygen / 100, color);
    cursorX += 232;
  }

  // Walls dodged (Level 3)
  if (typeof hudConfig.dodged === 'number') {
    drawIconPill(ctx, cursorX, 18, 174, 46, 'WALLS', `${hudConfig.dodged}/20`, '#7dd3fc', 'shield');
    cursorX += 188;
  }

  // Energy bar (Level 4)
  if (typeof hudConfig.energy === 'number') {
    const target = hudConfig.targetEnergy || 10;
    drawMeter(ctx, cursorX, 18, 260, 46, `ENERGY  ${hudConfig.energy} / ${target}`, hudConfig.energy / target, '#39ff6a');
    cursorX += 274;
  }

  // Shelter 3-Step Visual Stepper (Level 5)
  if (hudConfig.buildStep || hudConfig.buildLabel) {
    drawShelterStepper(ctx, cursorX, 18, 376, 46, hudConfig.buildStep || 'frame');
    cursorX += 390;
  }

  // Timer pill with clock icon (Levels 3 & 5)
  if (typeof hudConfig.timeLeftSec === 'number') {
    const secs = Math.max(0, Math.ceil(hudConfig.timeLeftSec));
    const urgent = secs <= 15;
    drawIconPill(ctx, cursorX, 18, 134, 46, 'TIME', `${secs}s`, urgent ? '#ff4757' : '#e8f4ff', 'clock');
  }

  // Top-right Pause dwell button
  drawDwellButton(ctx, PAUSE_BUTTON, dwellState);

  // Bottom-left unified Action & Control Hint Pill (easy to scan in every level!)
  if (hudConfig.hint) {
    drawActionHintBar(ctx, hudConfig.hint);
  }

  // Bottom-right mirrored camera PiP
  drawCameraPiP(ctx, videoEl, rawTracking, inputMode, maskGuide);

  ctx.restore();
}

function drawPillBg(ctx, x, y, w, h, strokeColor = 'rgba(125, 211, 252, 0.28)', fillColor = 'rgba(12, 26, 46, 0.92)') {
  drawRoundRect(ctx, x, y, w, h, 11);
  ctx.fillStyle = fillColor;
  ctx.fill();
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function drawIconPill(ctx, x, y, w, h, label, value, accent, iconKind) {
  ctx.save();
  drawPillBg(ctx, x, y, w, h, `${accent}77`);

  const ix = x + 22;
  const iy = y + h / 2;
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;

  if (iconKind === 'bullet') {
    drawRoundRect(ctx, ix - 5, iy - 9, 10, 18, 4);
    ctx.fill();
  } else if (iconKind === 'clock') {
    ctx.beginPath();
    ctx.arc(ix, iy, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ix, iy);
    ctx.lineTo(ix, iy - 5);
    ctx.moveTo(ix, iy);
    ctx.lineTo(ix + 4, iy + 2);
    ctx.stroke();
  } else if (iconKind === 'shield') {
    ctx.beginPath();
    ctx.moveTo(ix, iy - 10);
    ctx.lineTo(ix + 8, iy - 6);
    ctx.lineTo(ix + 7, iy + 3);
    ctx.lineTo(ix, iy + 10);
    ctx.lineTo(ix - 7, iy + 3);
    ctx.lineTo(ix - 8, iy - 6);
    ctx.closePath();
    ctx.stroke();
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 11px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#94b5d6';
  ctx.fillText(label, x + 38, y + 14);

  ctx.font = `700 18px ${FONT_DISPLAY}`;
  ctx.fillStyle = accent;
  ctx.fillText(value, x + 38, y + 32);
  ctx.restore();
}

function drawSegmentedPips(ctx, x, y, w, h, label, current, max, color) {
  ctx.save();
  drawPillBg(ctx, x, y, w, h, `${color}77`);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 11px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#94b5d6';
  ctx.fillText(`${label}  ${current}/${max}`, x + 14, y + 14);

  const gap = 6;
  const pipAreaW = w - 28;
  const pipW = (pipAreaW - gap * (max - 1)) / max;
  for (let i = 0; i < max; i++) {
    const px = x + 14 + i * (pipW + gap);
    drawRoundRect(ctx, px, y + 25, pipW, 11, 4);
    ctx.fillStyle = i < current ? color : 'rgba(255, 255, 255, 0.12)';
    ctx.fill();
  }
  ctx.restore();
}

function drawStepStatPill(ctx, x, y, w, h, label, value, accent, isActive, isDone) {
  ctx.save();
  drawPillBg(
    ctx,
    x,
    y,
    w,
    h,
    isActive ? accent : isDone ? 'rgba(74, 222, 128, 0.45)' : 'rgba(122, 151, 184, 0.25)',
    isActive ? 'rgba(18, 38, 64, 0.96)' : 'rgba(10, 20, 35, 0.72)'
  );
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 12px ${FONT_DISPLAY}`;
  ctx.fillStyle = isActive ? '#eef6ff' : '#7f9cb9';
  ctx.fillText(label, x + 14, y + 14);

  ctx.font = `700 18px ${FONT_DISPLAY}`;
  ctx.fillStyle = accent;
  ctx.fillText(isDone ? `${value} ✓` : value, x + 14, y + 32);
  ctx.restore();
}

function drawShelterStepper(ctx, x, y, w, h, activeStep) {
  const steps = [
    { id: 'frame', label: '1. Frame' },
    { id: 'roof', label: '2. Roof' },
    { id: 'tie', label: '3. Tie' },
  ];
  const order = { frame: 0, roof: 1, tie: 2, done: 3 };
  const curIdx = order[activeStep] ?? 0;

  ctx.save();
  drawPillBg(ctx, x, y, w, h, 'rgba(255, 200, 69, 0.45)');
  const segW = (w - 16) / 3;
  steps.forEach((st, idx) => {
    const sx = x + 8 + idx * segW;
    const isDone = idx < curIdx;
    const isCur = idx === curIdx;
    if (isCur || isDone) {
      drawRoundRect(ctx, sx + 2, y + 6, segW - 4, h - 12, 8);
      ctx.fillStyle = isDone ? 'rgba(57, 255, 106, 0.18)' : 'rgba(255, 200, 69, 0.22)';
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 15px ${FONT_DISPLAY}`;
    ctx.fillStyle = isDone ? '#4ade80' : isCur ? '#ffc845' : '#6c87a6';
    ctx.fillText(isDone ? `${st.label} ✓` : st.label, sx + segW / 2, y + h / 2);
  });
  ctx.restore();
}

function drawActionHintBar(ctx, hint) {
  const control = hint.control || '';
  const goal = hint.goal || '';
  const accent = hint.accent || '#39ff6a';

  ctx.save();
  ctx.font = `700 14px ${FONT_DISPLAY}`;
  const ctrlW = control ? Math.ceil(ctx.measureText(control).width) + 28 : 0;
  ctx.font = `700 17px ${FONT_DISPLAY}`;
  const goalW = Math.ceil(ctx.measureText(goal).width);

  const padX = 16;
  const totalW = Math.min(980, padX * 2 + ctrlW + (ctrlW ? 14 : 0) + goalW);
  const h = 48;
  const x = 20;
  const y = 720 - h - 20;

  drawRoundRect(ctx, x, y, totalW, h, 12);
  ctx.fillStyle = 'rgba(6, 15, 28, 0.90)';
  ctx.fill();
  ctx.strokeStyle = `${accent}88`;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  let tx = x + padX;
  if (control) {
    drawRoundRect(ctx, tx, y + 9, ctrlW, 30, 8);
    ctx.fillStyle = `${accent}26`;
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 13px ${FONT_DISPLAY}`;
    ctx.fillStyle = accent;
    ctx.fillText(control, tx + ctrlW / 2, y + h / 2);
    tx += ctrlW + 14;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 17px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#f2f8ff';
  ctx.fillText(goal, tx, y + h / 2);
  ctx.restore();
}

function drawHeart(ctx, cx, cy, filled) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, 9);
  ctx.bezierCurveTo(-14, -2, -14, -14, -6, -14);
  ctx.bezierCurveTo(-1, -14, 0, -9, 0, -8);
  ctx.bezierCurveTo(0, -9, 1, -14, 6, -14);
  ctx.bezierCurveTo(14, -14, 14, -2, 0, 9);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff4757' : 'rgba(255, 71, 87, 0.16)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = filled ? '#ff99a8' : 'rgba(255, 71, 87, 0.4)';
  ctx.stroke();
  ctx.restore();
}

function drawMeter(ctx, x, y, w, h, label, ratio, color) {
  const clamped = Math.max(0, Math.min(1, ratio));
  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 11);
  ctx.fillStyle = 'rgba(10, 22, 38, 0.94)';
  ctx.fill();

  ctx.save();
  ctx.clip();
  ctx.fillStyle = `${color}55`;
  ctx.fillRect(x, y, w * clamped, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y + h - 7, w * clamped, 7);
  ctx.restore();

  ctx.strokeStyle = `${color}99`;
  ctx.lineWidth = 1.8;
  drawRoundRect(ctx, x, y, w, h, 11);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 17px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 - 2);
  ctx.restore();
}

function drawCameraPiP(ctx, videoEl, rawTracking, inputMode, maskGuide) {
  const w = 192;
  const h = 108;
  const x = 1280 - w - 20;
  const y = 720 - h - 20;

  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = 'rgba(6, 13, 24, 0.88)';
  ctx.fill();

  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 12);
  ctx.clip();

  if (inputMode === 'camera' && videoEl && videoEl.readyState >= 2) {
    ctx.save();
    ctx.translate(x + w, y);
    ctx.scale(-1, 1);
    ctx.drawImage(videoEl, 0, 0, w, h);
    ctx.restore();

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
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `700 14px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(inputMode === 'mouse' ? 'MOUSE MODE' : 'CAMERA OFF', x + w / 2, y + h / 2);
  }

  // Level 3 diegetic face-alignment guide during mask warning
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

  // Small crisp mode tag at top-right inside PiP
  drawRoundRect(ctx, x + w - 72, y + 6, 66, 20, 6);
  ctx.fillStyle = 'rgba(4, 10, 18, 0.78)';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 10px ${FONT_DISPLAY}`;
  ctx.fillStyle = inputMode === 'camera' ? '#39ff6a' : '#7dd3fc';
  ctx.fillText(inputMode === 'camera' ? '● WEBCAM' : '● MOUSE', x + w - 39, y + 16);

  ctx.restore();

  ctx.strokeStyle = maskGuide?.active ? '#ffc845' : 'rgba(57, 255, 106, 0.48)';
  ctx.lineWidth = 2;
  drawRoundRect(ctx, x, y, w, h, 12);
  ctx.stroke();

  ctx.restore();
}
