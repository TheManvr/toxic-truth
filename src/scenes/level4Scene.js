import { createLevel4State } from '../levels/level4Logic.js';
import { drawRoundRect, FONT_DISPLAY } from '../ui/dwellButton.js';
import { drawHud } from '../ui/hud.js';
import { drawTutorialModal } from './level1Scene.js';

export function createLevel4Scene({ audio, gameState, vocabCard, assets }) {
  let logic = null;
  let badFlash = 0;
  let basketBounce = 0;
  let popups = [];
  let winDelay = -1;
  let winHandled = false;
  let lossHandled = false;
  let time = 0;

  function enter() {
    logic = createLevel4State();
    badFlash = 0;
    basketBounce = 0;
    popups = [];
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
        { id: 'l4_ready', x: 490, y: 532, w: 300, h: 70, label: 'Start Gathering', fontSize: 24, variant: 'primary' },
      ];
    }
    return [];
  }

  function handleEvents(events) {
    for (const ev of events) {
      if (ev.type === 'SFX') audio.playSfx(ev.id);
      else if (ev.type === 'CAUGHT_GOOD') {
        basketBounce = 1;
        popups.push({ text: '+1 Energy', x: ev.x, y: ev.y - 34, color: '#39ff6a', life: 0.75 });
      } else if (ev.type === 'CAUGHT_ROTTEN') {
        badFlash = 0.4;
        popups.push({ text: 'Rotten! -1 ♥', x: ev.x, y: ev.y - 34, color: '#ff4757', life: 0.85 });
      } else if (ev.type === 'VOCAB') {
        const entry = gameState.vocab.unlock(ev.id);
        if (entry) vocabCard.showToast(entry);
      }
    }
  }

  function update(dt, input) {
    if (!logic) return;
    time += dt;
    badFlash = Math.max(0, badFlash - dt);
    basketBounce = Math.max(0, basketBounce - dt * 5);
    popups = popups.filter((p) => {
      p.y -= dt * 52;
      p.life -= dt;
      return p.life > 0;
    });

    const snap = logic.getSnapshot();
    if (snap.phase === 'tutorial') {
      if (input?.dwell?.clickedId === 'l4_ready') {
        audio.playSfx('dwellComplete');
        const startEv = logic.startPlaying();
        handleEvents(startEv);
      }
      return;
    }

    if (winDelay >= 0) {
      winDelay -= dt;
      if (winDelay <= 0 && !winHandled) {
        winDelay = -1;
        winHandled = true;
        const entries = gameState.vocab.unlockLevel(4);
        vocabCard.showDeck(entries, () => {
          gameState.finishLevel(4);
        });
      }
      return;
    }

    const events = logic.update(dt, input);
    handleEvents(events);

    const after = logic.getSnapshot();
    if (after.phase === 'won' && !winHandled && winDelay < 0) {
      winDelay = 0.85;
    } else if (after.phase === 'lost' && !lossHandled) {
      lossHandled = true;
      gameState.failLevel(after.failReason);
    }
  }

  function draw(ctx, dwellState, { videoEl, rawTracking, input, inputMode } = {}) {
    if (!logic) return;
    const snap = logic.getSnapshot();

    ctx.save();
    // 1. Moonlit canopy background
    const bg = assets.getImage('assets/backgrounds/level4_canopy.png');
    if (bg) {
      ctx.drawImage(bg, 0, 0, 1280, 720);
      ctx.fillStyle = 'rgba(5, 11, 22, 0.34)';
      ctx.fillRect(0, 0, 1280, 720);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, 720);
      grad.addColorStop(0, '#071422');
      grad.addColorStop(0.6, '#0d2230');
      grad.addColorStop(1, '#09161a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // 2. Diagonal silver moonbeams & drifting night fireflies
    drawMoonbeamsAndFireflies(ctx, time);

    // 3. Falling richly shaded fruits
    for (const f of snap.fruits) {
      drawFruit(ctx, f, time);
    }

    // 4. Silhouetted overarching canopy branches & swaying hanging vines along top edge
    drawCanopyFraming(ctx, time);

    // 5. Rich woven bushcraft wicker basket (with caught fruits visibly piling inside!)
    if (snap.phase !== 'tutorial') {
      drawBasket(ctx, snap.basketX, snap.basketY, snap.basketHalfW, basketBounce, snap.goodCaught);
    }

    // 6. Floating feedback popups
    for (const p of popups) {
      ctx.font = `700 22px ${FONT_DISPLAY}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    }

    if (badFlash > 0) {
      ctx.fillStyle = `rgba(255, 55, 75, ${badFlash * 0.75})`;
      ctx.fillRect(0, 0, 1280, 720);
    }
    ctx.restore();

    drawHud(
      ctx,
      {
        levelTag: 'LV 4',
        shortTitle: 'Hungry',
        hearts: snap.hearts,
        maxHearts: snap.maxRotten,
        energy: snap.goodCaught,
        targetEnergy: snap.targetGood,
        hint:
          snap.phase === 'playing'
            ? {
                control: inputMode === 'mouse' ? 'SLIDE MOUSE' : 'SLIDE OPEN PALM',
                goal: 'Catch Red/Gold Fruit (+1)  ·  Avoid Dark Rotten Fruit (✕)',
                accent: '#39ff6a',
              }
            : null,
      },
      dwellState,
      { videoEl, rawTracking, inputMode }
    );

    if (snap.phase === 'tutorial') {
      drawTutorialModal(ctx, {
        title: 'LEVEL 4 — HUNGRY',
        subtitle: 'Catch 10 fresh or ripe fruits to restore energy. Avoid dark rotten fruit!',
        steps: [
          {
            badge: 'MOVE BASKET',
            text:
              inputMode === 'mouse'
                ? 'Slide your mouse left and right along the forest floor.'
                : 'Hold an open palm toward the camera and slide it left or right.',
          },
          {
            badge: 'GOOD vs ROTTEN',
            text: 'Red / Gold = +1 Energy. Dark Green (✕) = Rotten (-1 Heart, 3 = Defeat).',
          },
        ],
        buttons: getButtons(),
        dwellState,
      });
    }
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawMoonbeamsAndFireflies(ctx, time) {
  ctx.save();
  // Soft diagonal silver moonbeams filtering through the trees
  for (const [bx, bw] of [
    [220, 180],
    [610, 210],
    [980, 160],
  ]) {
    const beam = ctx.createLinearGradient(bx, 82, bx + 160, 680);
    beam.addColorStop(0, 'rgba(186, 230, 253, 0.11)');
    beam.addColorStop(0.65, 'rgba(186, 230, 253, 0.04)');
    beam.addColorStop(1, 'rgba(186, 230, 253, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(bx, 82);
    ctx.lineTo(bx + bw, 82);
    ctx.lineTo(bx + bw + 170, 720);
    ctx.lineTo(bx + 150, 720);
    ctx.closePath();
    ctx.fill();
  }

  // Softly glowing drifting fireflies
  for (let i = 0; i < 14; i++) {
    const fx = 90 + ((i * 89 + Math.sin(time * 0.7 + i) * 45) % 1120);
    const fy = 180 + ((i * 53 + Math.cos(time * 0.9 + i * 1.4) * 35) % 440);
    const a = 0.25 + Math.sin(time * 3.8 + i * 1.7) * 0.22;
    ctx.fillStyle = `rgba(217, 249, 157, ${a})`;
    ctx.beginPath();
    ctx.arc(fx, fy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCanopyFraming(ctx, time) {
  ctx.save();
  // Dark leafy tree canopy silhouettes hugging the top below HUD
  ctx.fillStyle = '#06151c';
  for (let i = 0; i < 10; i++) {
    const cx = i * 148 + (i % 2) * 20;
    const r = 68 + (i % 3) * 14;
    ctx.beginPath();
    ctx.arc(cx, 84, r, 0, Math.PI);
    ctx.fill();
  }
  // Highlighted lush leaf edge clusters
  ctx.fillStyle = '#0e2c2a';
  for (let i = 0; i < 9; i++) {
    const cx = 64 + i * 148;
    ctx.beginPath();
    ctx.arc(cx, 88, 44 + (i % 2) * 10, 0, Math.PI);
    ctx.fill();
  }
  // Gentle swaying hanging forest vines
  ctx.strokeStyle = 'rgba(26, 84, 56, 0.78)';
  ctx.lineWidth = 3;
  for (const [vx, vlen] of [
    [130, 86],
    [390, 68],
    [720, 74],
    [1040, 92],
  ]) {
    const sway = Math.sin(time * 1.8 + vx * 0.02) * 10;
    ctx.beginPath();
    ctx.moveTo(vx, 82);
    ctx.quadraticCurveTo(vx + sway, 82 + vlen * 0.55, vx + sway * 1.4, 82 + vlen);
    ctx.stroke();

    // Small leaves along vine
    ctx.fillStyle = '#227245';
    ctx.beginPath();
    ctx.ellipse(vx + sway * 0.7 + 7, 82 + vlen * 0.5, 8, 4, 0.4, 0, Math.PI * 2);
    ctx.ellipse(vx + sway * 1.1 - 7, 82 + vlen * 0.8, 8, 4, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFruit(ctx, f, time) {
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(Math.sin(time * 3 + f.id) * 0.08);
  const r = f.radius;

  if (f.kind === 'rotten') {
    // Swirling toxic green miasma halo
    const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, r + 20);
    aura.addColorStop(0, 'rgba(110, 230, 75, 0.48)');
    aura.addColorStop(1, 'rgba(72, 180, 50, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r + 20, 0, Math.PI * 2);
    ctx.fill();

    // Lumpy bruised decayed fruit contour
    const rotGrad = ctx.createRadialGradient(-7, -7, 4, 0, 0, r);
    rotGrad.addColorStop(0, '#5a364d');
    rotGrad.addColorStop(0.6, '#2d1c29');
    rotGrad.addColorStop(1, '#140b14');
    ctx.fillStyle = rotGrad;
    ctx.beginPath();
    ctx.moveTo(0, -r + 4);
    ctx.bezierCurveTo(r * 0.9, -r - 2, r + 4, 0, r * 0.75, r * 0.82);
    ctx.bezierCurveTo(r * 0.2, r + 5, -r * 0.4, r + 2, -r * 0.82, r * 0.72);
    ctx.bezierCurveTo(-r - 4, -2, -r * 0.85, -r, 0, -r + 4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#84cc16';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Sunken dark rot spots + glowing acid ooze drip
    ctx.fillStyle = '#0e0810';
    ctx.beginPath();
    ctx.arc(-9, -6, 6.5, 0, Math.PI * 2);
    ctx.arc(10, 6, 7.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#84ff4d';
    ctx.beginPath();
    ctx.moveTo(4, r - 6);
    ctx.quadraticCurveTo(9, r + 9, 4, r + 14);
    ctx.quadraticCurveTo(-1, r + 9, 4, r - 6);
    ctx.fill();

    // Buzzing tiny flies
    ctx.fillStyle = '#d9f99d';
    const fx = Math.cos(time * 9 + f.id) * 28;
    const fy = Math.sin(time * 12 + f.id) * 18 - 18;
    ctx.beginPath();
    ctx.arc(fx, fy, 3, 0, Math.PI * 2);
    ctx.fill();

    // Unmistakable crimson X danger mark
    ctx.strokeStyle = '#ff6b78';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-8, -8); ctx.lineTo(8, 8);
    ctx.moveTo(8, -8); ctx.lineTo(-8, 8);
    ctx.stroke();
  } else {
    const isFresh = f.kind === 'fresh';

    // Warm appetizing glow
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, r + 16);
    glow.addColorStop(0, isFresh ? 'rgba(255, 100, 100, 0.36)' : 'rgba(253, 210, 68, 0.40)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r + 16, 0, Math.PI * 2);
    ctx.fill();

    // 3D radial fruit shading
    const fruitGrad = ctx.createRadialGradient(-9, -10, 4, 2, 2, r + 4);
    if (isFresh) {
      fruitGrad.addColorStop(0, '#ff8e8e');
      fruitGrad.addColorStop(0.45, '#ef4444');
      fruitGrad.addColorStop(1, '#7f1d1d');
    } else {
      fruitGrad.addColorStop(0, '#fef08a');
      fruitGrad.addColorStop(0.5, '#f59e0b');
      fruitGrad.addColorStop(1, '#92400e');
    }

    // Authentic organic apple / ripe golden fruit silhouette
    ctx.fillStyle = fruitGrad;
    ctx.beginPath();
    if (isFresh) {
      ctx.moveTo(0, -r + 5);
      ctx.bezierCurveTo(r * 0.85, -r - 4, r + 4, -2, r * 0.72, r * 0.82);
      ctx.bezierCurveTo(r * 0.3, r + 4, 2, r - 2, 0, r - 4);
      ctx.bezierCurveTo(-2, r - 2, -r * 0.3, r + 4, -r * 0.72, r * 0.82);
      ctx.bezierCurveTo(-r - 4, -2, -r * 0.85, -r - 4, 0, -r + 5);
    } else {
      ctx.moveTo(0, -r - 2);
      ctx.bezierCurveTo(r * 0.55, -r + 2, r + 3, 2, r * 0.78, r * 0.78);
      ctx.bezierCurveTo(r * 0.32, r + 4, -r * 0.32, r + 4, -r * 0.78, r * 0.78);
      ctx.bezierCurveTo(-r - 3, 2, -r * 0.55, -r + 2, 0, -r - 2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isFresh ? '#450a0a' : '#451a03';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glossy specular crescent highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-9, -8, 7.5, 4.2, -0.6, 0, Math.PI * 2);
    ctx.fill();

    // Curved woody stem + veined bright emerald leaf
    ctx.strokeStyle = '#6b3e1b';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -r + 5);
    ctx.quadraticCurveTo(2, -r - 6, 5, -r - 11);
    ctx.stroke();

    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#064e3b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(12, -r - 4, 11, 5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#bbf7d0';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(4, -r - 1);
    ctx.lineTo(19, -r - 7);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBasket(ctx, x, y, halfW, bounce, caughtCount = 0) {
  ctx.save();
  ctx.translate(x, y + bounce * 6);
  const s = 1 + bounce * 0.08;
  ctx.scale(s, 1 / s);

  // Ground shadow beneath basket
  ctx.fillStyle = 'rgba(3, 9, 14, 0.58)';
  ctx.beginPath();
  ctx.ellipse(0, 40, halfW * 0.85, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark basket interior opening + caught fruits visibly piling up inside!
  ctx.fillStyle = '#2b1608';
  ctx.beginPath();
  ctx.ellipse(0, -16, halfW - 2, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  const visibleFruits = Math.min(8, caughtCount);
  const pileOffsets = [
    [-38, -18, '#ef4444'],
    [0, -21, '#f59e0b'],
    [36, -18, '#ef4444'],
    [-20, -24, '#f59e0b'],
    [20, -24, '#ef4444'],
    [-44, -22, '#f59e0b'],
    [44, -22, '#ef4444'],
    [0, -29, '#ef4444'],
  ];
  for (let i = 0; i < visibleFruits; i++) {
    const [fx, fy, col] = pileOffsets[i];
    ctx.fillStyle = col;
    ctx.strokeStyle = '#3b1008';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(fx, fy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(fx - 4, fy - 4, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Leather side handles
  ctx.strokeStyle = '#5c3312';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(-halfW + 2, -2, 13, Math.PI * 0.65, Math.PI * 1.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(halfW - 2, -2, 13, -Math.PI * 0.45, Math.PI * 0.35);
  ctx.stroke();

  // Curved 3D-shaded woven rattan basket body
  const bodyGrad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
  bodyGrad.addColorStop(0, '#6e3f18');
  bodyGrad.addColorStop(0.35, '#b87636');
  bodyGrad.addColorStop(0.65, '#9d6028');
  bodyGrad.addColorStop(1, '#583010');

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-halfW, -14);
  ctx.lineTo(halfW, -14);
  ctx.quadraticCurveTo(halfW - 6, 36, halfW - 26, 38);
  ctx.lineTo(-halfW + 26, 38);
  ctx.quadraticCurveTo(-halfW + 6, 36, -halfW, -14);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Cross-hatched horizontal + vertical rattan weave strips clipped inside body
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(48, 22, 6, 0.58)';
  ctx.lineWidth = 2.4;
  for (let gy = -4; gy <= 30; gy += 11) {
    ctx.beginPath();
    ctx.moveTo(-halfW, gy);
    ctx.lineTo(halfW, gy);
    ctx.stroke();
  }
  for (let gx = -halfW + 14; gx <= halfW - 14; gx += 18) {
    ctx.beginPath();
    ctx.moveTo(gx, -14);
    ctx.lineTo(gx * 0.78, 38);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = '#331705';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  // Thick braided golden rope rim along basket opening
  const rimGrad = ctx.createLinearGradient(0, -24, 0, -8);
  rimGrad.addColorStop(0, '#fde68a');
  rimGrad.addColorStop(0.55, '#d98a36');
  rimGrad.addColorStop(1, '#7c4314');
  drawRoundRect(ctx, -halfW - 6, -22, (halfW + 6) * 2, 14, 7);
  ctx.fillStyle = rimGrad;
  ctx.fill();
  ctx.strokeStyle = '#3d1e07';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Diagonal braid notches along rim
  ctx.strokeStyle = 'rgba(66, 30, 6, 0.45)';
  ctx.lineWidth = 2;
  for (let rx = -halfW + 4; rx <= halfW - 4; rx += 14) {
    ctx.beginPath();
    ctx.moveTo(rx - 4, -21);
    ctx.lineTo(rx + 4, -9);
    ctx.stroke();
  }

  ctx.restore();
}
