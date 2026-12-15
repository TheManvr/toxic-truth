import { createLevel1State } from '../levels/level1Logic.js';
import { drawDwellButton, drawRoundRect, wrapText, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';

const MUTANT_SPRITES = [
  'assets/sprites/mutant_1.png',
  'assets/sprites/mutant_2.png',
  'assets/sprites/mutant_3.png',
  'assets/sprites/mutant_boss.png',
  'assets/sprites/mutant_5.png',
];

const LEVEL1_HIT_VOCAB = ['flat_tire', 'crash', 'mutant', 'monster', 'bullet'];

export function createLevel1Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let muzzleFlash = 0;
  let damageFlash = 0;
  let shakeTime = 0;
  let hitSparks = [];
  let hitsLanded = 0;
  let winHandled = false;
  let lossHandled = false;
  let time = 0;

  function enter() {
    logic = createLevel1State();
    muzzleFlash = 0;
    damageFlash = 0;
    shakeTime = 0;
    hitSparks = [];
    hitsLanded = 0;
    winHandled = false;
    lossHandled = false;
    time = 0;
    audio.setMaskBreathing(false);
    audio.setBgm('battle');
  }

  function needsFace() {
    return false;
  }

  function getButtons() {
    if (!logic) return [];
    const snap = logic.getSnapshot();
    if (snap.phase === 'tutorial') {
      return [
        { id: 'l1_ready', x: 490, y: 532, w: 300, h: 70, label: 'Ready — Defend!', fontSize: 24, variant: 'primary' },
      ];
    }
    return [];
  }

  function update(dt, input) {
    if (!logic) return;
    time += dt;
    muzzleFlash = Math.max(0, muzzleFlash - dt);
    damageFlash = Math.max(0, damageFlash - dt);
    shakeTime = Math.max(0, shakeTime - dt);
    hitSparks = hitSparks.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      return p.life > 0;
    });

    const snap = logic.getSnapshot();
    if (snap.phase === 'tutorial') {
      if (input?.dwell?.clickedId === 'l1_ready') {
        audio.playSfx('dwellComplete');
        logic.startPlaying();
      }
      return;
    }

    const events = logic.update(dt, input);
    for (const ev of events) {
      if (ev.type === 'SFX') {
        audio.playSfx(ev.id);
        if (ev.id === 'gunshot') muzzleFlash = 0.12;
      } else if (ev.type === 'PLAYER_HIT') {
        damageFlash = 0.45;
        shakeTime = 0.35;
      } else if (ev.type === 'HIT_MUTANT') {
        shakeTime = 0.15;
        const vid = LEVEL1_HIT_VOCAB[hitsLanded];
        hitsLanded += 1;
        if (vid) {
          const entry = gameState.vocab.unlock(vid);
          if (entry) vocabCard.showToast(entry);
        }
        for (let i = 0; i < 14; i++) {
          const ang = (Math.PI * 2 * i) / 14;
          const spd = 120 + Math.random() * 180;
          hitSparks.push({ x: ev.x, y: ev.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.35 });
        }
      }
    }

    const after = logic.getSnapshot();
    if (after.phase === 'won' && !winHandled) {
      winHandled = true;
      audio.setBgm('forestNight');
      const entries = gameState.vocab.unlockLevel(1);
      vocabCard.showDeck(entries, () => {
        gameState.finishLevel(1, { bulletsLeft: after.bullets });
      });
    } else if (after.phase === 'lost' && !lossHandled) {
      lossHandled = true;
      gameState.failLevel(after.failReason);
    }
  }

  function draw(ctx, dwellState, { videoEl, rawTracking, input, inputMode } = {}) {
    if (!logic) return;
    const snap = logic.getSnapshot();

    ctx.save();
    if (shakeTime > 0) {
      ctx.translate((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
    }

    // Background
    const bg = assets.getImage('assets/backgrounds/level1_bushes.png');
    if (bg) {
      ctx.drawImage(bg, 0, 0, 1280, 720);
      ctx.fillStyle = 'rgba(4, 10, 20, 0.32)';
      ctx.fillRect(0, 0, 1280, 720);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, 720);
      grad.addColorStop(0, '#071021');
      grad.addColorStop(0.55, '#0f2136');
      grad.addColorStop(1, '#08121b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // Flickering overturned car headlight beam on left
    const flicker = 0.14 + Math.sin(time * 19) * 0.03;
    const beam = ctx.createRadialGradient(140, 580, 20, 420, 440, 560);
    beam.addColorStop(0, `rgba(255, 224, 130, ${flicker})`);
    beam.addColorStop(1, 'rgba(255, 224, 130, 0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, 1280, 720);

    // Mutant creature behind/above bushes (5 completely distinct terrifying variants, never repeating across 5 HP)
    if (snap.mutant.state !== 'hidden' && snap.mutant.state !== 'dead') {
      const spritePath = MUTANT_SPRITES[(snap.mutant.variant || 0) % MUTANT_SPRITES.length];
      const bossImg = assets.getImage(spritePath) || assets.getImage('assets/sprites/mutant_boss.png');
      drawMutant(ctx, snap.mutant, time, bossImg);
    }

    // Foreground dark bushes (3 ambush lanes)
    drawBushes(ctx, snap.mutant);

    // Hit sparks
    for (const p of hitSparks) {
      ctx.fillStyle = `rgba(57, 255, 106, ${p.life * 2.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crosshair in playing phase
    if (snap.phase === 'playing' && input?.aim) {
      const ax = input.aim.x * 1280;
      const ay = input.aim.y * 720;
      const vulnerable = ['emerging', 'telegraph', 'lunging'].includes(snap.mutant.state);
      const lockedOn = vulnerable && Math.hypot(ax - snap.mutant.x, ay - snap.mutant.y) <= snap.mutant.radius;
      drawCrosshair(ctx, ax, ay, lockedOn, muzzleFlash > 0);
    }

    // Muzzle flash overlay
    if (muzzleFlash > 0) {
      ctx.fillStyle = `rgba(255, 232, 160, ${muzzleFlash * 2.2})`;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // Damage red vignette
    if (damageFlash > 0) {
      ctx.fillStyle = `rgba(255, 45, 65, ${damageFlash * 0.85})`;
      ctx.fillRect(0, 0, 1280, 720);
    }

    ctx.restore();

    // HUD + Camera PiP
    drawHud(
      ctx,
      {
        levelTag: 'LV 1',
        shortTitle: 'Crash Site',
        hearts: snap.hearts,
        maxHearts: 3,
        bullets: snap.bullets,
        mutantHp: snap.mutantHp,
        maxMutantHp: snap.maxMutantHp,
        hint:
          snap.phase === 'playing'
            ? {
                control: inputMode === 'mouse' ? 'MOVE + LEFT CLICK' : 'OPEN HAND → FIST',
                goal: `Shoot all 5 mutants before they lunge! (${snap.mutantHp} left)`,
                accent: '#ffc845',
              }
            : null,
      },
      dwellState,
      { videoEl, rawTracking, inputMode }
    );

    // Tutorial banner overlay
    if (snap.phase === 'tutorial') {
      drawTutorialModal(ctx, {
        title: 'LEVEL 1 — CRASH SITE',
        subtitle: 'Defeat all 5 mutated forest beasts before they attack or your 12 bullets run out.',
        steps: [
          {
            badge: 'AIM',
            text:
              inputMode === 'mouse'
                ? 'Move your mouse crosshair onto the mutant as it pops out.'
                : 'Hold your open palm in front of the camera to move the crosshair.',
          },
          {
            badge: 'SHOOT',
            text:
              inputMode === 'mouse'
                ? 'Left-click when locked on to fire (12 bullets total).'
                : 'Clench your open hand into a fist to shoot, then open again for the next shot.',
          },
        ],
        buttons: getButtons(),
        dwellState,
      });
    }
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawMutant(ctx, m, time, bossImg = null) {
  const scale = m.radius / 80;
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.scale(scale, scale);

  const isHit = m.state === 'hit';
  const isTelegraph = m.state === 'telegraph';
  const isLunging = m.state === 'lunging';
  if (isTelegraph) {
    ctx.translate(Math.sin(time * 48) * 6, Math.cos(time * 36) * 2);
  }

  // Sinister horror aura
  const aura = ctx.createRadialGradient(0, 0, 20, 0, 0, 145);
  aura.addColorStop(0, isHit ? 'rgba(255, 255, 255, 0.75)' : isLunging ? 'rgba(255, 45, 65, 0.55)' : 'rgba(57, 255, 106, 0.32)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 145, 0, Math.PI * 2);
  ctx.fill();

  if (bossImg) {
    const drawW = 290;
    const drawH = 225;
    if (isHit) {
      ctx.filter = 'brightness(2.4) contrast(1.2)';
    } else if (isLunging) {
      ctx.filter = 'contrast(1.18) saturate(1.35)';
    }
    ctx.drawImage(bossImg, -drawW / 2, -drawH / 2 - 12, drawW, drawH);
    ctx.filter = 'none';
    ctx.restore();
    return;
  }

  // Fallback procedural silhouette if sprite is still loading
  ctx.fillStyle = isHit ? '#d9ffe6' : '#131f24';
  ctx.strokeStyle = isLunging ? '#ff4757' : '#39ff6a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-68, 52);
  ctx.lineTo(-78, -12);
  ctx.lineTo(-46, -54);
  ctx.lineTo(-18, -72);
  ctx.lineTo(0, -56);
  ctx.lineTo(20, -74);
  ctx.lineTo(52, -48);
  ctx.lineTo(76, -8);
  ctx.lineTo(64, 52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const eyeColor = isTelegraph || isLunging ? '#ff4757' : '#39ff6a';
  ctx.fillStyle = eyeColor;
  ctx.shadowColor = eyeColor;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.ellipse(-22, -16, 11, 6, 0.25, 0, Math.PI * 2);
  ctx.ellipse(22, -16, 11, 6, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawBushes(ctx, mutant) {
  const mounds = [
    { x: 180, y: 580, r: 165 },
    { x: 350, y: 600, r: 150 },
    { x: 640, y: 590, r: 175 },
    { x: 920, y: 600, r: 155 },
    { x: 1110, y: 580, r: 170 },
  ];
  ctx.save();
  for (const b of mounds) {
    ctx.fillStyle = '#07131c';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, Math.PI, 0);
    ctx.lineTo(b.x + b.r, 720);
    ctx.lineTo(b.x - b.r, 720);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(28, 72, 62, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Clear glowing ambush warning badge above the bush lane where the next mutant emerges
  if (mutant.state === 'hidden' && mutant.timer < 0.48) {
    const bx = mutant.x;
    const by = 438;
    drawRoundRect(ctx, bx - 74, by - 22, 148, 34, 10);
    ctx.fillStyle = 'rgba(28, 18, 6, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#ffc845';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = '#ffc845';
    ctx.font = `700 15px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚠ WATCH HERE', bx, by - 5);
  }
  ctx.restore();
}

function drawCrosshair(ctx, x, y, lockedOn, firing) {
  ctx.save();
  const color = firing ? '#ffffff' : lockedOn ? '#ff4757' : '#ffc845';
  const r = firing ? 38 : lockedOn ? 26 : 30;
  ctx.strokeStyle = color;
  ctx.lineWidth = lockedOn ? 4 : 2.5;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - r - 12, y); ctx.lineTo(x - 10, y);
  ctx.moveTo(x + 10, y); ctx.lineTo(x + r + 12, y);
  ctx.moveTo(x, y - r - 12); ctx.lineTo(x, y - 10);
  ctx.moveTo(x, y + 10); ctx.lineTo(x, y + r + 12);
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fill();

  if (lockedOn && !firing) {
    drawRoundRect(ctx, x - 58, y + r + 10, 116, 24, 7);
    ctx.fillStyle = 'rgba(255, 45, 65, 0.92)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 12px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LOCKED — FIRE!', x, y + r + 22);
  }
  ctx.restore();
}

export function drawTutorialModal(ctx, { title, subtitle, steps, buttons, dwellState }) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 9, 18, 0.86)';
  ctx.fillRect(0, 82, 1280, 638);

  drawRoundRect(ctx, 160, 112, 960, 520, 22);
  ctx.fillStyle = 'rgba(9, 20, 36, 0.97)';
  ctx.fill();
  ctx.strokeStyle = '#39ff6a';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 34px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#39ff6a';
  ctx.fillText(title, 640, 174);

  ctx.font = `500 19px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#d3e7fa';
  wrapText(ctx, subtitle, 640, 214, 860, 26, 'center');

  // Clean 2-column visual Step Cards (much faster & easier to scan!)
  const count = Math.min(2, steps.length);
  const cardW = count === 2 ? 426 : 860;
  const cardH = 228;
  const gap = 28;
  const startX = count === 2 ? 640 - cardW - gap / 2 : 640 - cardW / 2;
  const cardY = 266;

  steps.slice(0, 2).forEach((step, idx) => {
    const cx = startX + idx * (cardW + gap);
    const isObj = typeof step === 'object' && step !== null;
    const rawStr = isObj ? step.text : String(step);
    const colonIdx = !isObj ? rawStr.indexOf(':') : -1;
    const badgeText = isObj
      ? step.badge
      : colonIdx > 0 && colonIdx < 24
      ? rawStr.slice(0, colonIdx).toUpperCase()
      : `STEP ${idx + 1}`;
    const bodyText = isObj ? step.text : colonIdx > 0 && colonIdx < 24 ? rawStr.slice(colonIdx + 1).trim() : rawStr;
    const accent = idx === 0 ? '#7dd3fc' : '#ffc845';

    drawRoundRect(ctx, cx, cardY, cardW, cardH, 16);
    ctx.fillStyle = 'rgba(15, 33, 56, 0.92)';
    ctx.fill();
    ctx.strokeStyle = `${accent}66`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Numbered circle badge
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx + 38, cardY + 42, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#07111f';
    ctx.fillText(String(idx + 1), cx + 38, cardY + 43);

    // Bold short action headline
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 21px ${FONT_DISPLAY}`;
    ctx.fillStyle = accent;
    ctx.fillText(badgeText, cx + 68, cardY + 42);

    // Subtle divider
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(cx + 22, cardY + 74, cardW - 44, 1.5);

    // Concise high-contrast instruction body
    ctx.textBaseline = 'alphabetic';
    ctx.font = `500 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#f0f7ff';
    wrapText(ctx, bodyText, cx + 24, cardY + 110, cardW - 48, 28, 'left');
  });

  for (const btn of buttons) {
    drawDwellButton(ctx, btn, dwellState);
  }
  ctx.restore();
}
