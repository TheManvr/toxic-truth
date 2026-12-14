import { createLevel1State } from '../levels/level1Logic.js';
import { drawDwellButton, drawRoundRect, wrapText, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';

const MUTANT_SPRITES = [
  'assets/sprites/mutant_1.png',
  'assets/sprites/mutant_2.png',
  'assets/sprites/mutant_3.png',
  'assets/sprites/mutant_boss.png',
];

export function createLevel1Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let muzzleFlash = 0;
  let damageFlash = 0;
  let shakeTime = 0;
  let hitSparks = [];
  let winHandled = false;
  let lossHandled = false;
  let time = 0;

  function enter() {
    logic = createLevel1State();
    muzzleFlash = 0;
    damageFlash = 0;
    shakeTime = 0;
    hitSparks = [];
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

    // Mutant creature behind/above bushes (4 distinct terrifying variants, never repeating consecutively)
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
        title: 'Level 1 — Crash Site',
        hearts: snap.hearts,
        maxHearts: 3,
        bullets: snap.bullets,
        mutantHp: snap.mutantHp,
        maxMutantHp: snap.maxMutantHp,
      },
      dwellState,
      { videoEl, rawTracking, inputMode }
    );

    // Tutorial banner overlay
    if (snap.phase === 'tutorial') {
      drawTutorialModal(ctx, {
        title: 'LEVEL 1 — CRASH SITE',
        subtitle: 'Defeat the mutated forest beast before it mauls you or your ammo runs out.',
        steps: [
          inputMode === 'mouse'
            ? 'Aim: Move your mouse crosshair over the mutant.'
            : 'Aim: Hold your open hand in front of the camera and move smoothly to aim.',
          inputMode === 'mouse'
            ? 'Shoot: Left-click to fire (12 bullets, mutant has 5 HP).'
            : 'Shoot: Clench your open hand into a fist to fire 1 bullet, then open your hand again for the next shot.',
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
  // Rustle indicator when hidden
  if (mutant.state === 'hidden' && mutant.timer < 0.35) {
    ctx.fillStyle = 'rgba(255, 200, 69, 0.7)';
    ctx.font = `700 18px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText('!', mutant.x, 455);
  }
  ctx.restore();
}

function drawCrosshair(ctx, x, y, lockedOn, firing) {
  ctx.save();
  const color = firing ? '#ffffff' : lockedOn ? '#ff4757' : '#ffc845';
  const r = firing ? 36 : lockedOn ? 26 : 30;
  ctx.strokeStyle = color;
  ctx.lineWidth = lockedOn ? 3.5 : 2.5;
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
  ctx.arc(x, y, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawTutorialModal(ctx, { title, subtitle, steps, buttons, dwellState }) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 9, 18, 0.84)';
  ctx.fillRect(0, 76, 1280, 644);

  drawRoundRect(ctx, 190, 118, 900, 510, 20);
  ctx.fillStyle = 'rgba(10, 23, 40, 0.96)';
  ctx.fill();
  ctx.strokeStyle = '#39ff6a';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `700 34px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#39ff6a';
  ctx.fillText(title, 640, 178);

  ctx.font = `500 19px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#d3e7fa';
  ctx.fillText(subtitle, 640, 220);

  steps.forEach((line, idx) => {
    const sy = 250 + idx * 88;
    drawRoundRect(ctx, 236, sy, 808, 74, 12);
    ctx.fillStyle = 'rgba(18, 38, 64, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = `500 17px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#eef6ff';
    wrapText(ctx, line, 260, sy + 28, 760, 23, 'left');
  });

  for (const btn of buttons) {
    drawDwellButton(ctx, btn, dwellState);
  }
  ctx.restore();
}
