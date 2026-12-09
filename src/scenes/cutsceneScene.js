import { drawDwellButton, drawRoundRect, wrapText, FONT_DISPLAY } from '../ui/dwellButton.js';

export function createCutsceneScene({ audio, gameState, storyMap, assets }) {
  let current = null;
  let lineIndex = 0;
  let elapsed = 0;

  function enter() {
    const snap = gameState.getSnapshot();
    current = storyMap.get(snap.cutsceneId) || null;
    lineIndex = 0;
    elapsed = 0;
    audio.setMaskBreathing(false);
    if (snap.cutsceneId?.startsWith('ending_')) {
      audio.setBgm('ending');
    } else {
      audio.setBgm('forestNight');
    }
  }

  function needsFace() {
    return false;
  }

  function getButtons() {
    const isLastLine = !current || lineIndex >= current.lines.length - 1;
    return [
      {
        id: 'cutscene_next',
        x: 980,
        y: 616,
        w: 240,
        h: 66,
        label: isLastLine ? 'Continue' : 'Next',
        fontSize: 22,
        variant: 'primary',
      },
    ];
  }

  function update(dt, input) {
    elapsed += dt;
    if (input?.dwell?.clickedId === 'cutscene_next') {
      audio.playSfx('dwellComplete');
      if (current && lineIndex < current.lines.length - 1) {
        lineIndex++;
      } else {
        gameState.advanceCutscene();
      }
    }
  }

  function draw(ctx, dwellState) {
    ctx.save();
    const img = current ? assets.getImage(current.image) : null;
    if (img) {
      // Subtle slow Ken Burns zoom
      const scale = 1 + Math.min(elapsed * 0.008, 0.06);
      const dw = 1280 * scale;
      const dh = 720 * scale;
      ctx.drawImage(img, (1280 - dw) / 2, (720 - dh) / 2, dw, dh);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, 720);
      grad.addColorStop(0, '#091529');
      grad.addColorStop(0.65, '#122842');
      grad.addColorStop(1, '#081814');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1280, 720);
    }

    // Cinematic vignette
    const vig = ctx.createLinearGradient(0, 0, 0, 720);
    vig.addColorStop(0, 'rgba(4, 9, 18, 0.55)');
    vig.addColorStop(0.45, 'rgba(4, 9, 18, 0.05)');
    vig.addColorStop(1, 'rgba(4, 9, 18, 0.92)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 1280, 720);

    // Chapter header badge top-left
    if (current) {
      drawRoundRect(ctx, 44, 34, 620, 48, 10);
      ctx.fillStyle = 'rgba(7, 16, 30, 0.82)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(57, 255, 106, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `700 20px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#39ff6a';
      ctx.fillText(current.title, 64, 58);

      // Bottom dialogue box
      drawRoundRect(ctx, 44, 502, 1192, 194, 16);
      ctx.fillStyle = 'rgba(6, 13, 25, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const line = current.lines[lineIndex] || current.lines[0];
      if (line) {
        // Speaker tag
        const speakerColor =
          line.speaker === 'Art'
            ? '#39ff6a'
            : line.speaker === 'Vikrom' || line.speaker === 'Dech'
            ? '#ff6b78'
            : '#ffc845';
        ctx.font = `700 18px ${FONT_DISPLAY}`;
        ctx.fillStyle = speakerColor;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(line.speaker.toUpperCase(), 76, 540);

        ctx.font = `500 23px ${FONT_DISPLAY}`;
        ctx.fillStyle = '#eef6ff';
        wrapText(ctx, line.text, 76, 578, 865, 34, 'left');
      }

      // Line indicator dots
      for (let i = 0; i < current.lines.length; i++) {
        ctx.fillStyle = i === lineIndex ? '#39ff6a' : 'rgba(168, 198, 229, 0.3)';
        ctx.beginPath();
        ctx.arc(82 + i * 20, 672, i === lineIndex ? 5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    for (const btn of getButtons()) {
      drawDwellButton(ctx, btn, dwellState);
    }
    ctx.restore();
  }

  return { enter, update, draw, getButtons, needsFace };
}
