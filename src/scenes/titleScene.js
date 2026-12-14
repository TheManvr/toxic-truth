import { drawDwellButton, drawRoundRect, wrapText, FONT_DISPLAY } from '../ui/dwellButton.js';

export function createTitleScene({ audio, tracking, inputAdapter, gameState, assets }) {
  let state = 'ready'; // 'ready' | 'loading' | 'camera_error'
  let errorMsg = '';
  let time = 0;

  function enter() {
    state = 'ready';
    errorMsg = '';
    audio.setMaskBreathing(false);
    audio.setBgm('forestNight');
  }

  function needsFace() {
    return false;
  }

  function getButtons() {
    if (state === 'loading') return [];
    if (state === 'camera_error') {
      return [
        { id: 'title_retry_cam', x: 310, y: 500, w: 300, h: 74, label: 'Retry Webcam', sublabel: 'Try camera again', fontSize: 22, variant: 'primary' },
        { id: 'title_mouse_mode', x: 650, y: 500, w: 320, h: 74, label: 'Play with Mouse', sublabel: 'Mouse & Keyboard mode', fontSize: 22, variant: 'amber' },
      ];
    }
    return [
      { id: 'title_start', x: 290, y: 478, w: 330, h: 82, label: 'Play with Webcam', sublabel: 'Hand & Head Gestures', fontSize: 24, variant: 'primary' },
      { id: 'title_mouse_mode', x: 660, y: 478, w: 330, h: 82, label: 'Play with Mouse', sublabel: 'Mouse & Keyboard Controls', fontSize: 24, variant: 'amber' },
    ];
  }

  async function startWithCamera(videoEl) {
    audio.unlock();
    audio.playSfx('dwellComplete');
    audio.setBgm('forestNight');

    state = 'loading';
    const res = await tracking.init({ videoEl });
    if (res.ok) {
      inputAdapter.setMode('camera');
      gameState.startNewGame();
    } else {
      state = 'camera_error';
      errorMsg = res.error || 'Webcam permission denied or no camera detected.';
    }
  }

  function update(dt, input, { videoEl } = {}) {
    time += dt;
    const clicked = input?.dwell?.clickedId;
    if (!clicked) return;

    if (clicked === 'title_start' || clicked === 'title_retry_cam') {
      startWithCamera(videoEl);
    } else if (clicked === 'title_mouse_mode') {
      audio.unlock();
      audio.playSfx('dwellComplete');
      tracking.stop?.();
      inputAdapter.setMode('mouse');
      gameState.startNewGame();
    }
  }

  function draw(ctx, dwellState) {
    const bg = assets.getImage('assets/backgrounds/title_forest.png');
    if (bg) {
      ctx.drawImage(bg, 0, 0, 1280, 720);
      ctx.fillStyle = 'rgba(5, 11, 22, 0.56)';
      ctx.fillRect(0, 0, 1280, 720);
    } else {
      drawFallbackForest(ctx, time);
    }

    // Floating toxic spores
    ctx.save();
    for (let i = 0; i < 24; i++) {
      const px = ((i * 197 + time * 18) % 1320) - 20;
      const py = 540 + Math.sin(time * 0.9 + i) * 110;
      ctx.fillStyle = `rgba(57, 255, 106, ${0.15 + (i % 4) * 0.06})`;
      ctx.beginPath();
      ctx.arc(px, py, 2 + (i % 3) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Title block
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `700 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#39ff6a';
    ctx.fillText('WEBCAM SURVIVAL & ENGLISH VOCABULARY ADVENTURE', 640, 175);

    ctx.shadowColor = 'rgba(57, 255, 106, 0.45)';
    ctx.shadowBlur = 28;
    ctx.font = `700 88px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#eef6ff';
    ctx.fillText('TOXIC TRUTH', 640, 265);
    ctx.shadowBlur = 0;

    ctx.font = `500 22px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#b4d0eb';
    ctx.fillText('Survive the contaminated forest. Collect 10 pieces of evidence. Expose Veridex Lab.', 640, 326);

    // Privacy notice panel
    drawRoundRect(ctx, 290, 368, 700, 76, 14);
    ctx.fillStyle = 'rgba(9, 20, 36, 0.84)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = `500 16px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#9dd2f5';
    wrapText(
      ctx,
      'Privacy Notice: This game uses your webcam for hand & head gestures. All AI tracking runs 100% locally in your browser — video is never recorded or uploaded.',
      640,
      398,
      650,
      24,
      'center'
    );

    if (state === 'loading') {
      ctx.font = `700 24px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#39ff6a';
      ctx.fillText('Initializing webcam & local MediaPipe AI models...', 640, 515);
    } else if (state === 'camera_error') {
      ctx.font = `700 19px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ff6b78';
      ctx.fillText(errorMsg, 640, 474);
    }

    for (const btn of getButtons()) {
      drawDwellButton(ctx, btn, dwellState);
    }

    ctx.font = `400 15px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#7395b8';
    ctx.fillText('Choose Webcam Gestures or Mouse & Keyboard before starting — you can also switch anytime in Pause.', 640, 646);
    ctx.restore();
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawFallbackForest(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, 720);
  grad.addColorStop(0, '#071020');
  grad.addColorStop(0.6, '#0d2238');
  grad.addColorStop(1, '#09241b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);

  // Subtle green fog glow near bottom
  const fog = ctx.createRadialGradient(640, 680, 40, 640, 680, 560);
  fog.addColorStop(0, `rgba(57, 255, 106, ${0.22 + Math.sin(time) * 0.04})`);
  fog.addColorStop(1, 'rgba(57, 255, 106, 0)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, 1280, 720);

  // Tree silhouettes
  ctx.fillStyle = '#040a14';
  for (let i = 0; i < 16; i++) {
    const tx = i * 90 - 20;
    const tw = 24 + (i % 3) * 14;
    ctx.fillRect(tx, 160 + (i % 4) * 35, tw, 560);
  }
}
