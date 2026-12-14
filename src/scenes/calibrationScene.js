import { drawDwellButton, drawRoundRect, wrapText, FONT_DISPLAY } from '../ui/dwellButton.js';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

export function createCalibrationScene({ audio, tracking, inputAdapter, gameState }) {
  let checks = { shoot: false, pinch: false, head: false };
  let minNoseY = Infinity;
  let maxNoseY = -Infinity;
  let noseSamples = [];

  function enter() {
    checks = { shoot: false, pinch: false, head: false };
    minNoseY = Infinity;
    maxNoseY = -Infinity;
    noseSamples = [];
    audio.setMaskBreathing(false);
    audio.setBgm('forestNight');
  }

  function needsFace() {
    return true;
  }

  function getButtons() {
    const allDone = checks.shoot && checks.pinch && checks.head;
    const isMouse = inputAdapter.getMode() === 'mouse';
    const btns = [
      {
        id: 'cal_continue',
        x: 840,
        y: 590,
        w: 340,
        h: 74,
        label: isMouse || allDone ? 'Continue to Story' : 'Continue Anyway',
        sublabel: isMouse ? 'Click to begin' : 'Hover finger ~0.75s',
        fontSize: 22,
        variant: isMouse || allDone ? 'primary' : 'subtle',
      },
    ];
    if (!isMouse) {
      btns.push({
        id: 'cal_switch_mouse',
        x: 60,
        y: 598,
        w: 310,
        h: 62,
        label: 'Switch to Mouse & Keyboard',
        fontSize: 18,
        variant: 'amber',
      });
    }
    return btns;
  }

  function update(dt, input) {
    if (input.mode === 'camera') {
      if (input.shootFired && !checks.shoot) {
        checks.shoot = true;
        audio.playSfx('pickupGood');
      }
      if (input.pinch?.active && !checks.pinch) {
        checks.pinch = true;
        audio.playSfx('pickupGood');
      }
      if (input.rawNose) {
        const ny = input.rawNose.y;
        noseSamples.push(ny);
        if (noseSamples.length > 60) noseSamples.shift();
        minNoseY = Math.min(minNoseY, ny);
        maxNoseY = Math.max(maxNoseY, ny);
        if (maxNoseY - minNoseY >= 0.05 && !checks.head) {
          checks.head = true;
          audio.playSfx('pickupGood');
        }
      }
    }

    if (input?.dwell?.clickedId === 'cal_switch_mouse') {
      audio.playSfx('dwellComplete');
      tracking?.stop?.();
      inputAdapter.setMode('mouse');
    } else if (input?.dwell?.clickedId === 'cal_continue') {
      audio.playSfx('dwellComplete');
      if (noseSamples.length > 0) {
        const avg = noseSamples.reduce((a, b) => a + b, 0) / noseSamples.length;
        gameState.setCalibration({ neutralNoseY: avg });
      }
      gameState.finishCalibration();
    }
  }

  function draw(ctx, dwellState, { videoEl, rawTracking, input } = {}) {
    ctx.save();
    ctx.fillStyle = '#07111f';
    ctx.fillRect(0, 0, 1280, 720);

    ctx.textAlign = 'left';
    ctx.font = `700 34px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#39ff6a';
    ctx.fillText('CAMERA CALIBRATION', 60, 68);

    ctx.font = `400 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#a8c6e5';
    ctx.fillText(
      inputAdapter.getMode() === 'mouse'
        ? 'Mouse & Keyboard mode is active. Review your controls below before beginning.'
        : 'Test your gestures in front of the webcam so every level tracks cleanly.',
      60,
      104
    );

    if (inputAdapter.getMode() === 'mouse') {
      drawMouseGuide(ctx);
    } else {
      // Mirrored live camera box on the left
      const vx = 60;
      const vy = 136;
      const vw = 720;
      const vh = 450;

      drawRoundRect(ctx, vx, vy, vw, vh, 16);
      ctx.fillStyle = '#0b192c';
      ctx.fill();

      ctx.save();
      drawRoundRect(ctx, vx, vy, vw, vh, 16);
      ctx.clip();
      if (videoEl && videoEl.readyState >= 2) {
        ctx.save();
        ctx.translate(vx + vw, vy);
        ctx.scale(-1, 1);
        ctx.drawImage(videoEl, 0, 0, vw, vh);
        ctx.restore();
        ctx.fillStyle = 'rgba(6, 14, 24, 0.2)';
        ctx.fillRect(vx, vy, vw, vh);
      }

      // Draw hand skeleton & nose tip inside preview
      for (const hand of rawTracking?.hands || []) {
        ctx.strokeStyle = 'rgba(57, 255, 106, 0.85)';
        ctx.lineWidth = 2.5;
        for (const [a, b] of HAND_CONNECTIONS) {
          ctx.beginPath();
          ctx.moveTo(vx + hand[a].x * vw, vy + hand[a].y * vh);
          ctx.lineTo(vx + hand[b].x * vw, vy + hand[b].y * vh);
          ctx.stroke();
        }
        for (let i = 0; i < hand.length; i++) {
          ctx.fillStyle = i === 8 ? '#ffc845' : '#39ff6a';
          ctx.beginPath();
          ctx.arc(vx + hand[i].x * vw, vy + hand[i].y * vh, i === 8 ? 6 : 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (input?.rawNose) {
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.arc(vx + input.rawNose.x * vw, vy + input.rawNose.y * vh, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = '#2d5785';
      ctx.lineWidth = 2.5;
      drawRoundRect(ctx, vx, vy, vw, vh, 16);
      ctx.stroke();

      // Right checklist cards
      drawCheckCard(ctx, 820, 140, '1. Open Hand -> Fist', 'Open your hand to aim/shine light, then clench into a fist to shoot!', checks.shoot);
      drawCheckCard(ctx, 820, 286, '2. Pinch Fingers', 'Touch thumb and index fingertip together (Photos & Dragging).', checks.pinch);
      drawCheckCard(ctx, 820, 432, '3. Nod Head Up & Down', 'Calibrates your center head height for dodging toxic fog.', checks.head);
    }

    for (const btn of getButtons()) {
      drawDwellButton(ctx, btn, dwellState);
    }
    ctx.restore();
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawCheckCard(ctx, x, y, title, desc, done) {
  drawRoundRect(ctx, x, y, 400, 124, 14);
  ctx.fillStyle = done ? 'rgba(20, 62, 40, 0.85)' : 'rgba(13, 27, 46, 0.9)';
  ctx.fill();
  ctx.strokeStyle = done ? '#39ff6a' : '#2a4d75';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `700 22px ${FONT_DISPLAY}`;
  ctx.fillStyle = done ? '#39ff6a' : '#eef6ff';
  ctx.fillText(`${done ? '✓ ' : '○ '}${title}`, x + 22, y + 42);

  ctx.font = `400 15px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#b4d0eb';
  wrapText(ctx, desc, x + 22, y + 74, 356, 22, 'left');
}

function drawMouseGuide(ctx) {
  drawRoundRect(ctx, 60, 148, 1160, 400, 16);
  ctx.fillStyle = 'rgba(13, 27, 46, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#ffc845';
  ctx.lineWidth = 2;
  ctx.stroke();

  const items = [
    ['Level 1 — Crash Site', 'Move mouse to aim at the mutant, Left-click to fire.'],
    ['Level 2 — Evidence Hunt', 'Move mouse to shine flashlight, Hold Left-click 0.5s on photo targets, Drag samples to the bottom-left bottle.'],
    ['Level 3 — Toxic Fog', 'Hold M for 1 second to put on the gas mask, then move Mouse Up/Down (or W/S / Arrow keys) to dodge smoke.'],
    ['Level 4 — Hungry', 'Slide mouse left and right to catch fresh fruit and avoid dark rotten fruit.'],
    ['Level 5 — Shelter', 'Click and drag branches, leaves, and rope into the glowing blueprint slots in order.'],
  ];

  ctx.textAlign = 'left';
  items.forEach(([title, desc], idx) => {
    const y = 205 + idx * 66;
    ctx.font = `700 20px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#39ff6a';
    ctx.fillText(title, 100, y);
    ctx.font = `400 17px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#dcebfa';
    ctx.fillText(desc, 100, y + 26);
  });
}
