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
        popups.push({ text: '+1 Energy', x: ev.x, y: ev.y - 30, color: '#39ff6a', life: 0.7 });
      } else if (ev.type === 'CAUGHT_ROTTEN') {
        badFlash = 0.4;
        popups.push({ text: 'Rotten!', x: ev.x, y: ev.y - 30, color: '#ff4757', life: 0.8 });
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
      p.y -= dt * 50;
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
    // Canopy background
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

      // Moonlit tree canopy silhouette at top
      ctx.fillStyle = '#061219';
      for (let i = 0; i < 9; i++) {
        ctx.beginPath();
        ctx.arc(i * 165, 92, 115, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Falling fruits
    for (const f of snap.fruits) {
      drawFruit(ctx, f, time);
    }

    // Woven basket
    if (snap.phase !== 'tutorial') {
      drawBasket(ctx, snap.basketX, snap.basketY, snap.basketHalfW, basketBounce);
    }

    // Floating feedback popups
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

function drawFruit(ctx, f, time) {
  ctx.save();
  ctx.translate(f.x, f.y);

  if (f.kind === 'rotten') {
    // Sickly green toxic aura
    const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 40);
    aura.addColorStop(0, 'rgba(92, 214, 72, 0.45)');
    aura.addColorStop(1, 'rgba(92, 214, 72, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, 40, 0, Math.PI * 2);
    ctx.fill();

    // Bruised dark fruit body
    ctx.fillStyle = '#3b2e35';
    ctx.strokeStyle = '#65a30d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Dark rotten spots
    ctx.fillStyle = '#141016';
    ctx.beginPath();
    ctx.arc(-9, -6, 7, 0, Math.PI * 2);
    ctx.arc(10, 6, 8, 0, Math.PI * 2);
    ctx.arc(-4, 11, 5, 0, Math.PI * 2);
    ctx.fill();

    // Buzzing tiny flies + clear red/lime X danger badge so rotten fruit is unmistakable
    ctx.fillStyle = '#bef264';
    const fx = Math.cos(time * 9 + f.id) * 26;
    const fy = Math.sin(time * 12 + f.id) * 18 - 18;
    ctx.beginPath();
    ctx.arc(fx, fy, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ff6b78';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-8, -8); ctx.lineTo(8, 8);
    ctx.moveTo(8, -8); ctx.lineTo(-8, 8);
    ctx.stroke();
  } else {
    const isFresh = f.kind === 'fresh';
    const baseColor = isFresh ? '#ef4444' : '#f59e0b';
    const hiColor = isFresh ? '#fca5a5' : '#fde68a';

    // Warm appetizing glow
    const glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 38);
    glow.addColorStop(0, isFresh ? 'rgba(239, 68, 68, 0.32)' : 'rgba(251, 191, 36, 0.35)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.arc(0, 0, f.radius, 0, Math.PI * 2);
    ctx.fill();

    // Gloss highlight
    ctx.fillStyle = hiColor;
    ctx.beginPath();
    ctx.ellipse(-9, -9, 8, 5, -0.5, 0, Math.PI * 2);
    ctx.fill();

    // Stem + bright green leaf
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -f.radius + 2);
    ctx.lineTo(3, -f.radius - 10);
    ctx.stroke();

    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(10, -f.radius - 5, 9, 4.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBasket(ctx, x, y, halfW, bounce) {
  ctx.save();
  ctx.translate(x, y + bounce * 6);
  const s = 1 + bounce * 0.08;
  ctx.scale(s, 1 / s);

  // Woven trapezoid basket
  ctx.beginPath();
  ctx.moveTo(-halfW, -16);
  ctx.lineTo(halfW, -16);
  ctx.lineTo(halfW - 22, 34);
  ctx.lineTo(-halfW + 22, 34);
  ctx.closePath();
  ctx.fillStyle = '#925d2c';
  ctx.fill();
  ctx.strokeStyle = '#ffc845';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Rim highlight
  drawRoundRect(ctx, -halfW - 6, -24, (halfW + 6) * 2, 14, 7);
  ctx.fillStyle = '#c9883e';
  ctx.fill();
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Weave lines
  ctx.strokeStyle = 'rgba(66, 32, 6, 0.55)';
  ctx.lineWidth = 2;
  for (let gx = -halfW + 24; gx <= halfW - 24; gx += 24) {
    ctx.beginPath();
    ctx.moveTo(gx, -10);
    ctx.lineTo(gx * 0.78, 32);
    ctx.stroke();
  }
  ctx.restore();
}
