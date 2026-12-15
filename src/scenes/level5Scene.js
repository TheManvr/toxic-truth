import { createLevel5State } from '../levels/level5Logic.js';
import { drawRoundRect, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';
import { drawTutorialModal } from './level1Scene.js';

export function createLevel5Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let winDelay = -1;
  let winHandled = false;
  let lossHandled = false;
  let time = 0;

  function enter() {
    logic = createLevel5State();
    winDelay = -1;
    winHandled = false;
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
      if (winDelay <= 0 && !winHandled) {
        winDelay = -1;
        winHandled = true;
        const entries = gameState.vocab.unlockLevel(5);
        vocabCard.showDeck(entries, () => {
          gameState.finishLevel(5);
        });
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
    if (after.phase === 'won' && !winHandled && winDelay < 0) {
      winDelay = 1.4;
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

    // Forest clearing earth pad & detailed bushcraft A-frame survival tent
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

function drawWoodPole(ctx, x1, y1, x2, y2, thickness, barkDark, barkLight) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const len = Math.hypot(x2 - x1, y2 - y1);

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(ang);

  const grad = ctx.createLinearGradient(0, -thickness / 2, 0, thickness / 2);
  grad.addColorStop(0, barkLight);
  grad.addColorStop(0.45, barkDark);
  grad.addColorStop(1, '#261408');

  drawRoundRect(ctx, -4, -thickness / 2, len + 8, thickness, thickness * 0.45);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#190c04';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Organic wood bark grain lines & knot
  ctx.strokeStyle = 'rgba(255, 214, 165, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(14, -thickness * 0.22);
  ctx.lineTo(len * 0.48, -thickness * 0.16);
  ctx.moveTo(len * 0.35, thickness * 0.15);
  ctx.lineTo(len * 0.85, thickness * 0.2);
  ctx.stroke();

  ctx.fillStyle = '#2d1609';
  ctx.beginPath();
  ctx.ellipse(len * 0.56, 0, 7, 3, 0.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawLeafRoofSlope(ctx, isLeft) {
  const dir = isLeft ? -1 : 1;
  // Build 4 overlapping shingled bushcraft palm-frond rows from bottom to apex
  const rows = [
    { t: 0.92, spread: 1.04, fill: '#124e2b', rim: '#238249' },
    { t: 0.68, spread: 0.96, fill: '#176236', rim: '#2ea05b' },
    { t: 0.44, spread: 0.86, fill: '#1e7a43', rim: '#42bf72' },
    { t: 0.20, spread: 0.72, fill: '#258f50', rim: '#6ee79c' },
  ];

  const apexX = 640 + dir * 2;
  const apexY = 212;
  const baseX = 640 + dir * 218;
  const baseY = 468;
  const backShiftX = dir * 24;
  const backShiftY = -6;

  ctx.save();
  // Solid dark waterproof leaf-thatch under-layer so no gaps show through
  ctx.beginPath();
  ctx.moveTo(apexX, apexY);
  ctx.lineTo(apexX + backShiftX * 0.5, apexY + backShiftY * 0.55);
  ctx.lineTo(baseX + backShiftX, baseY + backShiftY);
  ctx.lineTo(baseX, baseY + 6);
  ctx.lineTo(640 + dir * 92, baseY - 12);
  ctx.lineTo(apexX + dir * 4, apexY + 56);
  ctx.closePath();
  ctx.fillStyle = '#0c351d';
  ctx.fill();
  ctx.strokeStyle = '#071f11';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Layered overlapping tropical palm fronds with central ribs & moonlight sheen
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const startX = apexX + (baseX - apexX) * Math.max(0, row.t - 0.30);
    const startY = apexY + (baseY - apexY) * Math.max(0, row.t - 0.30);
    const endX = apexX + (baseX - apexX) * row.t;
    const endY = apexY + (baseY - apexY) * row.t;

    const fronds = 4;
    for (let f = 0; f < fronds; f++) {
      const frac = f / (fronds - 1);
      const fx = startX + backShiftX * frac * 0.92;
      const fy = startY + backShiftY * frac * 0.85;
      const tipX = endX + dir * (12 + f * 7) + backShiftX * frac * 0.85;
      const tipY = endY + 14 + backShiftY * frac * 0.72;
      const midX = (fx + tipX) * 0.5 - dir * 16;
      const midY = (fy + tipY) * 0.5 + 10;

      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(midX + dir * 24, midY - 18, tipX, tipY);
      ctx.quadraticCurveTo(midX - dir * 16, midY + 16, fx, fy);
      ctx.closePath();

      const frondGrad = ctx.createLinearGradient(fx, fy, tipX, tipY);
      frondGrad.addColorStop(0, row.rim);
      frondGrad.addColorStop(1, row.fill);
      ctx.fillStyle = frondGrad;
      ctx.fill();
      ctx.strokeStyle = '#092816';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Leaf midrib vein
      ctx.strokeStyle = 'rgba(134, 239, 172, 0.42)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(midX + dir * 3, midY - 2, tipX, tipY);
      ctx.stroke();
    }
  }

  // Front doorway roof edge trim (crisp moonlight-lit frond edge framing entrance)
  ctx.beginPath();
  ctx.moveTo(apexX, apexY);
  ctx.quadraticCurveTo(640 + dir * 88, 326, 640 + dir * 140, 462);
  ctx.strokeStyle = 'rgba(134, 239, 172, 0.52)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.restore();
}

function drawShelterBlueprint(ctx, slots, buildStep, time) {
  const pulse = 0.65 + Math.sin(time * 5) * 0.35;

  const leftPole = slots.find((s) => s.id === 'frame_left');
  const rightPole = slots.find((s) => s.id === 'frame_right');
  const beam = slots.find((s) => s.id === 'frame_beam');
  const roofL = slots.find((s) => s.id === 'roof_left');
  const roofR = slots.find((s) => s.id === 'roof_right');
  const tie = slots.find((s) => s.id === 'tie_knot');
  const isComplete = Boolean(tie?.filled);

  ctx.save();

  // 1. Forest clearing mossy ground pad & ambient shadow
  const groundGrad = ctx.createRadialGradient(640, 468, 40, 640, 468, 320);
  groundGrad.addColorStop(0, 'rgba(14, 34, 28, 0.88)');
  groundGrad.addColorStop(0.65, 'rgba(9, 21, 26, 0.72)');
  groundGrad.addColorStop(1, 'rgba(6, 14, 20, 0)');
  ctx.fillStyle = groundGrad;
  ctx.beginPath();
  ctx.ellipse(640, 468, 320, 56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle decorative ground moss tufts & stones at tent corners
  ctx.fillStyle = 'rgba(34, 96, 58, 0.55)';
  for (const [mx, my, mr] of [
    [418, 466, 22],
    [862, 466, 22],
    [486, 486, 15],
    [794, 486, 15],
  ]) {
    ctx.beginPath();
    ctx.ellipse(mx, my, mr, mr * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Faint architectural ghost silhouette of the A-frame tent while still building
  if (!isComplete) {
    ctx.save();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.24)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(434, 466);
    ctx.lineTo(640, 208);
    ctx.lineTo(846, 466);
    ctx.moveTo(516, 466);
    ctx.lineTo(640, 258);
    ctx.lineTo(764, 466);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 3. Rear depth tent shadow & cozy dark interior (when at least one roof side is placed)
  if (roofL?.filled || roofR?.filled) {
    // Ground interior dark base
    ctx.beginPath();
    ctx.moveTo(640, 216);
    ctx.lineTo(492, 466);
    ctx.lineTo(788, 466);
    ctx.closePath();
    const intGrad = ctx.createLinearGradient(640, 220, 640, 466);
    intGrad.addColorStop(0, '#070f17');
    intGrad.addColorStop(0.65, '#0e1d26');
    intGrad.addColorStop(1, isComplete ? '#2c2214' : '#112228');
    ctx.fillStyle = intGrad;
    ctx.fill();

    // Woven dried-leaf sleeping mat inside the shelter doorway
    ctx.fillStyle = '#4a3a22';
    ctx.strokeStyle = '#755c34';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(576, 456);
    ctx.lineTo(704, 456);
    ctx.lineTo(726, 474);
    ctx.lineTo(554, 474);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 4. Warm flickering camp-lantern glow inside the completed tent!
  if (isComplete) {
    const flicker = 0.88 + Math.sin(time * 11) * 0.08 + Math.cos(time * 7) * 0.04;
    const warmGlow = ctx.createRadialGradient(640, 412, 12, 640, 412, 185);
    warmGlow.addColorStop(0, `rgba(255, 212, 102, ${0.78 * flicker})`);
    warmGlow.addColorStop(0.45, `rgba(255, 160, 48, ${0.34 * flicker})`);
    warmGlow.addColorStop(1, 'rgba(255, 140, 30, 0)');
    ctx.fillStyle = warmGlow;
    ctx.beginPath();
    ctx.arc(640, 412, 185, 0, Math.PI * 2);
    ctx.fill();

    // Hanging survival lantern inside the tent apex
    ctx.strokeStyle = '#a38246';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(640, 268);
    ctx.lineTo(640, 326);
    ctx.stroke();

    drawRoundRect(ctx, 628, 326, 24, 30, 7);
    ctx.fillStyle = `rgba(255, 232, 148, ${0.95 * flicker})`;
    ctx.shadowColor = '#ffb703';
    ctx.shadowBlur = 22;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#3d2b14';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  // 5. Stage 1 — Rear & Front Bark-Textured A-Frame Timber Poles
  if (leftPole?.filled) {
    // Rear perspective depth pole
    drawWoodPole(ctx, 474, 438, 648, 198, 12, '#4a2a14', '#6b3f20');
    // Main front left timber pole
    drawWoodPole(ctx, 434, 466, 650, 196, 18, '#7c4820', '#b5743e');
  }
  if (rightPole?.filled) {
    // Rear perspective depth pole
    drawWoodPole(ctx, 806, 438, 632, 198, 12, '#4a2a14', '#6b3f20');
    // Main front right timber pole
    drawWoodPole(ctx, 846, 466, 630, 196, 18, '#7c4820', '#b5743e');
  }
  if (beam?.filled) {
    // Top crossbeam + lower side purlin branches supporting the future leaf canopy
    drawWoodPole(ctx, 514, 246, 766, 246, 14, '#8b5426', '#c9884c');
    drawWoodPole(ctx, 470, 344, 578, 344, 10, '#6b3e1b', '#9a602d');
    drawWoodPole(ctx, 702, 344, 810, 344, 10, '#6b3e1b', '#9a602d');
  }

  // 6. Stage 2 — Layered Overlapping Palm-Frond Bushcraft Roof
  if (roofL?.filled) {
    drawLeafRoofSlope(ctx, true);
  }
  if (roofR?.filled) {
    drawLeafRoofSlope(ctx, false);
  }

  // Re-draw front A-frame entrance timber accents cleanly over roof inner edges for crisp depth
  if (leftPole?.filled && (roofL?.filled || roofR?.filled)) {
    drawWoodPole(ctx, 488, 468, 646, 204, 13, '#6e3e1a', '#a96b38');
  }
  if (rightPole?.filled && (roofL?.filled || roofR?.filled)) {
    drawWoodPole(ctx, 792, 468, 634, 204, 13, '#6e3e1a', '#a96b38');
  }

  // 7. Stage 3 — Braided Hemp Rope Apex Lashing + Staked Guy-Lines
  if (isComplete) {
    // Taut guy-lines anchored to wooden tent pegs on left & right
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(626, 214);
    ctx.lineTo(392, 468);
    ctx.moveTo(654, 214);
    ctx.lineTo(888, 468);
    ctx.stroke();

    // Wooden ground stakes on both sides
    for (const [px, ang] of [
      [392, -0.35],
      [888, 0.35],
    ]) {
      ctx.save();
      ctx.translate(px, 468);
      ctx.rotate(ang);
      drawRoundRect(ctx, -4, -18, 8, 24, 3);
      ctx.fillStyle = '#8b5426';
      ctx.fill();
      ctx.strokeStyle = '#241206';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // Braided criss-cross hemp rope lashing around the A-frame apex
    ctx.save();
    ctx.translate(640, 216);
    for (let i = -2; i <= 2; i++) {
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-22, i * 4 - 8);
      ctx.lineTo(22, i * 4 + 10);
      ctx.moveTo(22, i * 4 - 8);
      ctx.lineTo(-22, i * 4 + 10);
      ctx.stroke();

      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-20, i * 4 - 8);
      ctx.lineTo(20, i * 4 + 10);
      ctx.moveTo(20, i * 4 - 8);
      ctx.lineTo(-20, i * 4 + 10);
      ctx.stroke();
    }
    // Hanging knotted rope tails
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-6, 16);
    ctx.quadraticCurveTo(-14, 34, -8, 46);
    ctx.moveTo(6, 16);
    ctx.quadraticCurveTo(14, 32, 10, 44);
    ctx.stroke();
    ctx.restore();

    // Cozy warm floating dust/firefly motes around finished tent
    for (let i = 0; i < 7; i++) {
      const fx = 550 + i * 30 + Math.sin(time * 2 + i) * 14;
      const fy = 365 + Math.cos(time * 2.4 + i * 1.3) * 24;
      ctx.fillStyle = `rgba(255, 224, 120, ${0.45 + Math.sin(time * 5 + i) * 0.35})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 8. Draw active unfilled blueprint slots as glowing dashed targets
  for (const sl of slots) {
    if (sl.filled) continue;
    const isActive = sl.step === buildStep;
    ctx.save();
    ctx.translate(sl.x, sl.y);
    ctx.strokeStyle = isActive ? `rgba(255, 200, 69, ${pulse})` : 'rgba(140, 178, 217, 0.22)';
    ctx.fillStyle = isActive ? 'rgba(255, 200, 69, 0.16)' : 'rgba(12, 24, 42, 0.25)';
    ctx.lineWidth = isActive ? 3.2 : 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, isActive ? 46 : 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);

    if (isActive) {
      drawRoundRect(ctx, -58, -14, 116, 28, 8);
      ctx.fillStyle = 'rgba(8, 18, 32, 0.90)';
      ctx.fill();
      ctx.font = `700 13px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffc845';
      ctx.fillText(sl.label, 0, 0);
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

  drawRoundRect(ctx, -66, -38, 132, 76, 14);
  ctx.fillStyle = dragging ? 'rgba(24, 56, 40, 0.96)' : 'rgba(10, 22, 38, 0.94)';
  ctx.fill();
  ctx.strokeStyle = dragging ? '#39ff6a' : highlighted ? '#ffc845' : '#325a85';
  ctx.lineWidth = dragging || highlighted ? 3 : 1.8;
  ctx.stroke();

  if (highlighted && !dragging) {
    drawRoundRect(ctx, -30, -54, 60, 20, 6);
    ctx.fillStyle = '#ffc845';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 11px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#07111f';
    ctx.fillText('GRAB', 0, -44);
  }

  // Detailed illustrated material icons
  if (item.kind === 'large_branch' || item.kind === 'small_branch') {
    const thick = item.kind === 'large_branch' ? 12 : 8;
    drawWoodPole(ctx, -40, 2, 38, -12, thick, '#7c4820', '#c07e44');
    // Small side twig + tiny forest leaf
    ctx.strokeStyle = '#8c5324';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, -6);
    ctx.lineTo(18, -20);
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(22, -22, 7, 3.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === 'leaf') {
    // Stacked lush tropical palm-leaf bundle with veins
    for (const [ox, oy, rot, col] of [
      [-14, -4, -0.42, '#166534'],
      [14, -2, 0.42, '#15803d'],
      [0, -10, 0.02, '#22c55e'],
    ]) {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(rot);
      ctx.fillStyle = col;
      ctx.strokeStyle = '#092816';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#86efac';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(20, 0);
      ctx.stroke();
      ctx.restore();
    }
  } else if (item.kind === 'rope') {
    // Braided golden hemp-rope coil
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.ellipse(0, -6, 25, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.ellipse(0, -6, 25, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(0, -6, 13, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#eef6ff';
  ctx.fillText(item.label, 0, 27);
  ctx.restore();
}
