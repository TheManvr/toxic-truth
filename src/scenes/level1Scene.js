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
  let muzzlePos = { x: 640, y: 360 };
  let damageFlash = 0;
  let shakeTime = 0;
  let hitSparks = [];
  let shockwaves = [];
  let hitsLanded = 0;
  let winHandled = false;
  let lossHandled = false;
  let time = 0;

  function enter() {
    logic = createLevel1State();
    muzzleFlash = 0;
    muzzlePos = { x: 640, y: 360 };
    damageFlash = 0;
    shakeTime = 0;
    hitSparks = [];
    shockwaves = [];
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
      p.vy += 320 * dt;
      p.life -= dt;
      return p.life > 0;
    });
    shockwaves = shockwaves.filter((s) => {
      s.r += 260 * dt;
      s.life -= dt;
      return s.life > 0;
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
        if (ev.id === 'gunshot') {
          muzzleFlash = 0.16;
          if (input?.aim) {
            muzzlePos = { x: input.aim.x * 1280, y: input.aim.y * 720 };
          }
        }
      } else if (ev.type === 'PLAYER_HIT') {
        damageFlash = 0.45;
        shakeTime = 0.35;
      } else if (ev.type === 'HIT_MUTANT') {
        shakeTime = 0.16;
        const vid = LEVEL1_HIT_VOCAB[hitsLanded];
        hitsLanded += 1;
        if (vid) {
          const entry = gameState.vocab.unlock(vid);
          if (entry) vocabCard.showToast(entry);
        }
        shockwaves.push({ x: ev.x, y: ev.y, r: 20, life: 0.32 });
        for (let i = 0; i < 20; i++) {
          const ang = (Math.PI * 2 * i) / 20 + Math.random() * 0.25;
          const spd = 110 + Math.random() * 220;
          hitSparks.push({
            x: ev.x,
            y: ev.y,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd - 60,
            size: 3 + Math.random() * 4.5,
            color: i % 3 === 0 ? '#ffc845' : '#39ff6a',
            life: 0.42 + Math.random() * 0.18,
          });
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

    // 1. Background forest
    const bg = assets.getImage('assets/backgrounds/level1_bushes.png');
    if (bg) {
      ctx.drawImage(bg, 0, 0, 1280, 720);
      ctx.fillStyle = 'rgba(4, 10, 20, 0.34)';
      ctx.fillRect(0, 0, 1280, 720);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, 720);
      grad.addColorStop(0, '#071021');
      grad.addColorStop(0.55, '#0f2136');
      grad.addColorStop(1, '#08121b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // 2. Flickering overturned van headlight volumetric beam + illuminated dust motes
    drawHeadlightBeam(ctx, time);

    // 3. Mutant creature behind/above bushes (5 completely distinct terrifying variants)
    if (snap.mutant.state !== 'hidden' && snap.mutant.state !== 'dead') {
      const spritePath = MUTANT_SPRITES[(snap.mutant.variant || 0) % MUTANT_SPRITES.length];
      const bossImg = assets.getImage(spritePath) || assets.getImage('assets/sprites/mutant_boss.png');
      drawMutant(ctx, snap.mutant, time, bossImg);
    }

    // 4. Rich layered woodland bushes, serrated ferns & gnarled roots (3 ambush lanes)
    drawBushes(ctx, snap.mutant, time);

    // 5. Atmospheric storm rain streaks across foreground
    drawStormRain(ctx, time);

    // 6. Expanding impact shockwaves & glowing toxic acid hit sparks
    for (const s of shockwaves) {
      ctx.strokeStyle = `rgba(57, 255, 106, ${Math.max(0, s.life * 2.5)})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of hitSparks) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2.2));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 7. Directional muzzle blast starburst at shot coordinates
    if (muzzleFlash > 0) {
      drawMuzzleBlast(ctx, muzzlePos.x, muzzlePos.y, muzzleFlash / 0.16);
      ctx.fillStyle = `rgba(255, 224, 145, ${muzzleFlash * 1.4})`;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // 8. Tactical Open-Hand -> Closed-Fist Crosshair in playing phase
    if (snap.phase === 'playing' && input?.aim) {
      const ax = input.aim.x * 1280;
      const ay = input.aim.y * 720;
      const vulnerable = ['emerging', 'telegraph', 'lunging'].includes(snap.mutant.state);
      const lockedOn = vulnerable && Math.hypot(ax - snap.mutant.x, ay - snap.mutant.y) <= snap.mutant.radius;
      drawCrosshair(ctx, ax, ay, lockedOn, muzzleFlash > 0, input.shootState, inputMode, time);
    }

    // 9. Damage crimson edge vignette
    if (damageFlash > 0) {
      const vig = ctx.createRadialGradient(640, 360, 180, 640, 360, 760);
      vig.addColorStop(0, `rgba(255, 35, 55, ${damageFlash * 0.25})`);
      vig.addColorStop(1, `rgba(255, 25, 45, ${damageFlash * 0.92})`);
      ctx.fillStyle = vig;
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
                control: inputMode === 'mouse' ? 'MOVE + LEFT CLICK' : '✋ OPEN HAND AIM  ·  ✊ FIST SHOOT',
                goal: `Defeat all 5 mutants! (${snap.mutantHp} left)`,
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
            badge: 'OPEN HAND — AIM',
            text:
              inputMode === 'mouse'
                ? 'Move your mouse crosshair onto the mutant as it pops out.'
                : 'Open your hand wide toward the camera to aim smoothly across the bushes.',
          },
          {
            badge: 'CLOSED FIST — SHOOT',
            text:
              inputMode === 'mouse'
                ? 'Left-click when locked on to fire (12 bullets total).'
                : 'Clench your hand into a fist to fire 1 bullet (aim locks steady!), then open your hand again.',
          },
        ],
        buttons: getButtons(),
        dwellState,
      });
    }
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawHeadlightBeam(ctx, time) {
  ctx.save();
  const flicker = 0.14 + Math.sin(time * 19) * 0.025 + Math.cos(time * 7) * 0.015;

  // Conical headlight beam sweeping right from overturned van
  const coneGrad = ctx.createLinearGradient(60, 560, 780, 340);
  coneGrad.addColorStop(0, `rgba(255, 226, 138, ${flicker * 1.45})`);
  coneGrad.addColorStop(0.55, `rgba(255, 210, 110, ${flicker * 0.55})`);
  coneGrad.addColorStop(1, 'rgba(255, 200, 90, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(0, 520);
  ctx.lineTo(860, 210);
  ctx.lineTo(940, 580);
  ctx.lineTo(0, 640);
  ctx.closePath();
  ctx.fill();

  // Warm headlight lamp source glow on far-left
  const lamp = ctx.createRadialGradient(42, 575, 8, 42, 575, 130);
  lamp.addColorStop(0, `rgba(255, 248, 210, ${0.42 + flicker})`);
  lamp.addColorStop(1, 'rgba(255, 210, 100, 0)');
  ctx.fillStyle = lamp;
  ctx.beginPath();
  ctx.arc(42, 575, 130, 0, Math.PI * 2);
  ctx.fill();

  // Floating illuminated dust motes inside the beam
  for (let i = 0; i < 12; i++) {
    const mx = 120 + ((i * 63 + time * 18) % 620);
    const my = 410 + Math.sin(time * 1.4 + i * 2.1) * 75;
    ctx.fillStyle = `rgba(255, 238, 175, ${0.18 + Math.sin(time * 4 + i) * 0.12})`;
    ctx.beginPath();
    ctx.arc(mx, my, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStormRain(ctx, time) {
  ctx.save();
  ctx.strokeStyle = 'rgba(170, 215, 245, 0.18)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 42; i++) {
    const rx = ((i * 97 + time * 160) % 1340) - 30;
    const ry = ((i * 151 + time * 680) % 760) - 40;
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 10, ry + 34);
  }
  ctx.stroke();
  ctx.restore();
}

function drawMuzzleBlast(ctx, x, y, intensity) {
  ctx.save();
  ctx.translate(x, y);
  const rays = 8;
  const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 72 * intensity);
  grad.addColorStop(0, `rgba(255, 255, 240, ${0.95 * intensity})`);
  grad.addColorStop(0.45, `rgba(255, 200, 70, ${0.65 * intensity})`);
  grad.addColorStop(1, 'rgba(255, 120, 30, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  for (let i = 0; i < rays * 2; i++) {
    const r = i % 2 === 0 ? 74 * intensity : 24 * intensity;
    const a = (Math.PI * i) / rays;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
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
  const aura = ctx.createRadialGradient(0, 0, 20, 0, 0, 152);
  aura.addColorStop(
    0,
    isHit ? 'rgba(255, 255, 255, 0.8)' : isLunging ? 'rgba(255, 45, 65, 0.6)' : 'rgba(57, 255, 106, 0.35)'
  );
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 152, 0, Math.PI * 2);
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

  ctx.fillStyle = isHit ? '#d9ffe6' : '#131f24';
  ctx.strokeStyle = isLunging ? '#ff4757' : '#39ff6a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawFernFrond(ctx, x, y, len, angle, fillCol, veinCol) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fillCol;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.35, -len * 0.24, len, 0);
  ctx.quadraticCurveTo(len * 0.35, len * 0.24, 0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = veinCol;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len * 0.9, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBushes(ctx, mutant, time) {
  const clusters = [
    { x: 145, y: 625, r: 145, lane: 0 },
    { x: 325, y: 618, r: 155, lane: 0 },
    { x: 640, y: 608, r: 170, lane: 1 },
    { x: 955, y: 618, r: 155, lane: 2 },
    { x: 1135, y: 625, r: 145, lane: 2 },
  ];

  ctx.save();
  // Ground dark forest undergrowth base
  const floorGrad = ctx.createLinearGradient(0, 560, 0, 720);
  floorGrad.addColorStop(0, 'rgba(4, 12, 18, 0.15)');
  floorGrad.addColorStop(1, 'rgba(3, 9, 14, 0.96)');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, 560, 1280, 160);

  for (const b of clusters) {
    const rustling = mutant.state === 'hidden' && mutant.timer < 0.5 && mutant.lane === b.lane;
    const sway = rustling ? Math.sin(time * 42) * 7 : Math.sin(time * 1.6 + b.x * 0.01) * 2;

    ctx.save();
    ctx.translate(b.x + sway, b.y);

    // 1. Deep organic back shrub mass (no geometric stroke seams!)
    ctx.fillStyle = '#041016';
    for (const [ox, oy, rx, ry] of [
      [-b.r * 0.65, 28, b.r * 0.52, b.r * 0.42],
      [b.r * 0.65, 28, b.r * 0.52, b.r * 0.42],
      [-b.r * 0.30, 0, b.r * 0.48, b.r * 0.45],
      [b.r * 0.30, 0, b.r * 0.48, b.r * 0.45],
      [0, -18, b.r * 0.55, b.r * 0.48],
    ]) {
      ctx.beginPath();
      ctx.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Layered overlapping bushcraft leaves fanning out naturally around the shrub crown
    const backLeafCol = rustling ? '#154434' : '#0a2224';
    const midLeafCol = rustling ? '#1f5e45' : '#10312e';
    const rimVein = rustling ? 'rgba(90, 255, 145, 0.55)' : 'rgba(92, 188, 146, 0.35)';

    for (let i = -4; i <= 4; i++) {
      const ang = -Math.PI / 2 + i * 0.24;
      const len = b.r * (0.72 + (1 - Math.abs(i) / 5) * 0.28);
      drawFernFrond(ctx, i * 18, 38, len, ang, i % 2 === 0 ? backLeafCol : midLeafCol, rimVein);
    }

    // 3. Foreground crisp dark-emerald fern fronds for depth & moonlight rim
    drawFernFrond(ctx, -68, 70, 96, -2.28, '#143d35', 'rgba(116, 224, 174, 0.45)');
    drawFernFrond(ctx, -22, 62, 112, -1.80, '#184a3d', 'rgba(134, 240, 188, 0.48)');
    drawFernFrond(ctx, 24, 62, 108, -1.32, '#184a3d', 'rgba(134, 240, 188, 0.48)');
    drawFernFrond(ctx, 70, 70, 92, -0.84, '#143d35', 'rgba(116, 224, 174, 0.45)');

    // Toxic glowing rustle spores when a beast is hiding inside this exact bush
    if (rustling) {
      for (let i = 0; i < 4; i++) {
        const sx = Math.sin(time * 12 + i * 2) * 58;
        const sy = -36 - ((time * 85 + i * 24) % 58);
        ctx.fillStyle = 'rgba(57, 255, 106, 0.72)';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Clear glowing ambush warning badge above the bush lane where the next mutant emerges
  if (mutant.state === 'hidden' && mutant.timer < 0.48) {
    const bx = mutant.x;
    const by = 434 + Math.sin(time * 24) * 4;
    drawRoundRect(ctx, bx - 78, by - 22, 156, 36, 10);
    ctx.fillStyle = 'rgba(28, 16, 6, 0.94)';
    ctx.fill();
    ctx.strokeStyle = '#ffc845';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = '#ffc845';
    ctx.font = `700 15px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚠ WATCH HERE', bx, by - 4);
  }
  ctx.restore();
}

function drawCrosshair(ctx, x, y, lockedOn, firing, shootState, inputMode, time) {
  ctx.save();
  const isWebcam = inputMode === 'camera';
  const armed = isWebcam ? Boolean(shootState?.armed) : true;
  const needsReopen = isWebcam && !armed;

  const color = firing
    ? '#ffffff'
    : needsReopen
    ? '#7dd3fc'
    : lockedOn
    ? '#ff4757'
    : '#39ff6a';
  const r = firing ? 40 : lockedOn ? 27 : needsReopen ? 22 : 32;

  // Soft outer tactical halo
  const halo = ctx.createRadialGradient(x, y, 4, x, y, r + 18);
  halo.addColorStop(0, `${color}33`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r + 18, 0, Math.PI * 2);
  ctx.fill();

  // Rotating outer segmented brackets
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lockedOn ? time * 3.5 : time * 0.8);
  ctx.strokeStyle = color;
  ctx.lineWidth = lockedOn ? 4 : 2.8;
  for (let i = 0; i < 4; i++) {
    const a0 = i * (Math.PI / 2) + 0.25;
    const a1 = a0 + 0.92;
    ctx.beginPath();
    ctx.arc(0, 0, r, a0, a1);
    ctx.stroke();
  }
  ctx.restore();

  // Precision crosshair lines
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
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

  // Clear live gesture badge under crosshair (Open Hand -> Fist!)
  let tagText = '';
  let tagBg = 'rgba(8, 20, 34, 0.90)';
  let tagColor = '#eef6ff';
  if (needsReopen) {
    tagText = '✋ OPEN HAND TO AIM';
    tagBg = 'rgba(14, 34, 58, 0.94)';
    tagColor = '#7dd3fc';
  } else if (lockedOn && !firing) {
    tagText = isWebcam ? '✊ CLENCH FIST — FIRE!' : 'LOCKED — CLICK TO FIRE!';
    tagBg = 'rgba(235, 38, 60, 0.95)';
    tagColor = '#ffffff';
  } else if (isWebcam && !firing) {
    tagText = '✋ AIM  ·  ✊ FIST FIRE';
    tagBg = 'rgba(8, 26, 20, 0.88)';
    tagColor = '#39ff6a';
  }

  if (tagText) {
    ctx.font = `700 12px ${FONT_DISPLAY}`;
    const tw = Math.ceil(ctx.measureText(tagText).width) + 20;
    drawRoundRect(ctx, x - tw / 2, y + r + 12, tw, 25, 8);
    ctx.fillStyle = tagBg;
    ctx.fill();
    ctx.strokeStyle = `${color}aa`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = tagColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, x, y + r + 24.5);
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

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(cx + 38, cardY + 42, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#07111f';
    ctx.fillText(String(idx + 1), cx + 38, cardY + 43);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 21px ${FONT_DISPLAY}`;
    ctx.fillStyle = accent;
    ctx.fillText(badgeText, cx + 68, cardY + 42);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(cx + 22, cardY + 74, cardW - 44, 1.5);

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
