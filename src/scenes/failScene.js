import { drawDwellButton, drawRoundRect, FONT_DISPLAY } from '../ui/dwellButton.js';

export function createFailScene({ audio, gameState }) {
  function enter() {
    audio.setMaskBreathing(false);
    audio.playSfx('gameOver');
  }

  function needsFace() {
    return false;
  }

  function getButtons() {
    return [
      {
        id: 'fail_retry',
        x: 470,
        y: 440,
        w: 340,
        h: 78,
        label: 'Try Again',
        sublabel: 'Restart this level',
        fontSize: 26,
        variant: 'danger',
      },
    ];
  }

  function update(dt, input) {
    if (input?.dwell?.clickedId === 'fail_retry') {
      audio.playSfx('dwellComplete');
      gameState.retryLevel();
    }
  }

  function draw(ctx, dwellState) {
    const snap = gameState.getSnapshot();
    ctx.save();
    ctx.fillStyle = '#12060b';
    ctx.fillRect(0, 0, 1280, 720);

    const glow = ctx.createRadialGradient(640, 320, 40, 640, 320, 500);
    glow.addColorStop(0, 'rgba(255, 71, 87, 0.25)');
    glow.addColorStop(1, 'rgba(18, 6, 11, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 1280, 720);

    drawRoundRect(ctx, 310, 175, 660, 390, 20);
    ctx.fillStyle = 'rgba(22, 10, 16, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#ff4757';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `700 54px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ff4757';
    ctx.fillText('YOU DID NOT SURVIVE', 640, 265);

    ctx.font = `500 24px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#f8d7dc';
    ctx.fillText(snap.failReason || 'Mission failed.', 640, 336);

    ctx.font = `400 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#b99ca3';
    ctx.fillText(`Retrying Level ${snap.currentLevel} — your previously collected vocabulary is safe.`, 640, 386);

    for (const btn of getButtons()) {
      drawDwellButton(ctx, btn, dwellState);
    }
    ctx.restore();
  }

  return { enter, update, draw, getButtons, needsFace };
}
