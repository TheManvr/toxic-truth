import { drawDwellButton, drawRoundRect, wrapText, FONT_DISPLAY, FONT_BODY } from './dwellButton.js';

export function createPauseOverlay({ audio, inputAdapter, vocabStore, assets = null }) {
  let openFlag = false;
  let tab = 'menu'; // 'menu' | 'evidence'
  let page = 0;
  let closeCallback = null;
  const ITEMS_PER_PAGE = 6;

  function open(initialTab = 'menu', onClose = null) {
    openFlag = true;
    tab = initialTab;
    page = 0;
    closeCallback = onClose;
  }

  function close() {
    openFlag = false;
    const cb = closeCallback;
    closeCallback = null;
    cb?.();
  }

  function isOpen() {
    return openFlag;
  }

  function getButtons() {
    if (!openFlag) return [];
    if (tab === 'menu') {
      const muted = audio.isMuted();
      const mode = inputAdapter.getMode();
      return [
        { id: 'pause_resume', x: 460, y: 220, w: 360, h: 68, label: 'Resume Game', variant: 'primary' },
        { id: 'pause_evidence', x: 460, y: 310, w: 360, h: 68, label: 'Evidence Book', sublabel: `${vocabStore.getUnlocked().length}/35 Words Unlocked`, variant: 'amber' },
        { id: 'pause_mute', x: 460, y: 400, w: 360, h: 64, label: `Audio: ${muted ? 'OFF' : 'ON'}`, variant: 'subtle' },
        {
          id: 'pause_input',
          x: 460,
          y: 486,
          w: 360,
          h: 64,
          label: `Controls: ${mode === 'camera' ? 'Webcam Gestures' : 'Mouse & Keyboard'}`,
          fontSize: 19,
          variant: 'subtle',
        },
      ];
    }

    const unlocked = vocabStore.getUnlocked();
    const totalPages = Math.max(1, Math.ceil(unlocked.length / ITEMS_PER_PAGE));
    const slice = unlocked.slice(page * ITEMS_PER_PAGE, (page + 1) * ITEMS_PER_PAGE);
    const btns = [
      { id: 'ev_back', x: 60, y: 36, w: 180, h: 52, label: 'Back', fontSize: 19, variant: 'subtle' },
    ];
    if (page > 0) {
      btns.push({ id: 'ev_prev', x: 440, y: 632, w: 160, h: 52, label: 'Prev Page', fontSize: 18, variant: 'subtle' });
    }
    if (page < totalPages - 1) {
      btns.push({ id: 'ev_next', x: 680, y: 632, w: 160, h: 52, label: 'Next Page', fontSize: 18, variant: 'subtle' });
    }
    slice.forEach((entry, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      btns.push({
        id: `ev_speak_${entry.id}`,
        x: 60 + col * 590 + 430,
        y: 230 + row * 126 + 24,
        w: 118,
        h: 44,
        label: 'Speak',
        fontSize: 16,
        variant: 'amber',
      });
    });
    return btns;
  }

  function update(input, { onRequestCamera } = {}) {
    if (!openFlag) return;
    const clicked = input?.dwell?.clickedId;
    if (!clicked) return;

    if (clicked === 'pause_resume') {
      audio.playSfx('dwellComplete');
      close();
    } else if (clicked === 'pause_evidence') {
      audio.playSfx('dwellComplete');
      tab = 'evidence';
      page = 0;
    } else if (clicked === 'pause_mute') {
      audio.setMuted(!audio.isMuted());
    } else if (clicked === 'pause_input') {
      audio.playSfx('dwellComplete');
      if (inputAdapter.getMode() === 'camera') {
        inputAdapter.setMode('mouse');
      } else {
        inputAdapter.setMode('camera');
        onRequestCamera?.();
      }
    } else if (clicked === 'ev_back') {
      audio.playSfx('dwellComplete');
      if (closeCallback) {
        close();
      } else {
        tab = 'menu';
      }
    } else if (clicked === 'ev_prev') {
      page = Math.max(0, page - 1);
    } else if (clicked === 'ev_next') {
      page += 1;
    } else if (clicked.startsWith('ev_speak_')) {
      const id = clicked.replace('ev_speak_', '');
      const entry = vocabStore.getById(id);
      if (entry) audio.speakWord(entry.word);
    }
  }

  function draw(ctx, dwellState) {
    if (!openFlag) return;
    const buttons = getButtons();

    ctx.save();
    ctx.fillStyle = tab === 'evidence' ? '#050b16' : 'rgba(4, 9, 18, 0.94)';
    ctx.fillRect(0, 0, 1280, 720);

    if (tab === 'menu') {
      drawRoundRect(ctx, 390, 110, 500, 490, 20);
      ctx.fillStyle = 'rgba(11, 24, 42, 0.96)';
      ctx.fill();
      ctx.strokeStyle = '#2d5785';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.font = `700 34px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#eef6ff';
      ctx.fillText('PAUSED', 640, 170);

      for (const btn of buttons) {
        drawDwellButton(ctx, btn, dwellState);
      }
    } else {
      drawEvidenceBookView(ctx, vocabStore, page, ITEMS_PER_PAGE, buttons, dwellState, assets);
    }
    ctx.restore();
  }

  return {
    open,
    close,
    isOpen,
    getButtons,
    update,
    draw,
  };
}

function drawEvidenceBookView(ctx, vocabStore, page, perPage, buttons, dwellState, assets) {
  const all = vocabStore.getAll();
  const photos = all.filter((e) => e.category === 'photo');
  const samples = all.filter((e) => e.category === 'sample');
  const photosGot = photos.filter((e) => vocabStore.isUnlocked(e.id)).length;
  const samplesGot = samples.filter((e) => vocabStore.isUnlocked(e.id)).length;
  const unlocked = vocabStore.getUnlocked();
  const totalPages = Math.max(1, Math.ceil(unlocked.length / perPage));
  const slice = unlocked.slice(page * perPage, (page + 1) * perPage);

  ctx.textAlign = 'center';
  ctx.font = `700 32px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#ffc845';
  ctx.fillText('EVIDENCE BOOK', 640, 62);

  // Evidence summary bar
  drawRoundRect(ctx, 60, 108, 1160, 96, 14);
  ctx.fillStyle = 'rgba(14, 29, 49, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 200, 69, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `700 18px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#39ff6a';
  ctx.fillText(`Case Evidence: Photos ${photosGot}/5   ·   Physical Samples ${samplesGot}/5   ·   Vocabulary ${unlocked.length}/35`, 88, 142);

  ctx.font = `400 14px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#b6d2ec';
  const evidenceLabels = [...photos, ...samples].map((item) =>
    vocabStore.isUnlocked(item.id) ? `[✓] ${item.word}` : `[ ] ???`
  );
  ctx.fillText(evidenceLabels.slice(0, 5).join('   '), 88, 170);
  ctx.fillText(evidenceLabels.slice(5, 10).join('   '), 88, 190);

  if (slice.length === 0) {
    ctx.textAlign = 'center';
    ctx.font = `400 22px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#8aa8c7';
    ctx.fillText('No vocabulary collected yet. Play through the night to record evidence!', 640, 390);
  } else {
    slice.forEach((entry, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = 60 + col * 590;
      const y = 230 + row * 126;
      const w = 570;
      const h = 112;

      drawRoundRect(ctx, x, y, w, h, 12);
      ctx.fillStyle = 'rgba(12, 26, 44, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#264970';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const thumb = entry.image && assets ? assets.getImage(entry.image) : null;
      const textX = thumb ? x + 106 : x + 20;
      const maxExampleW = thumb ? 310 : 395;
      if (thumb) {
        ctx.save();
        drawRoundRect(ctx, x + 14, y + 16, 80, 80, 10);
        ctx.clip();
        ctx.drawImage(thumb, x + 14, y + 16, 80, 80);
        ctx.restore();
        drawRoundRect(ctx, x + 14, y + 16, 80, 80, 10);
        ctx.strokeStyle = entry.category === 'sample' ? '#39ff6a' : '#ffc845';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.textAlign = 'left';
      ctx.font = `700 22px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(entry.word, textX, y + 32);

      ctx.font = `700 18px ${FONT_BODY}`;
      ctx.fillStyle = '#ffc845';
      ctx.fillText(entry.thai, textX, y + 60);

      ctx.font = `400 14px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#a8c6e5';
      wrapText(ctx, entry.example, textX, y + 86, maxExampleW, 18, 'left');
    });
  }

  ctx.textAlign = 'center';
  ctx.font = `700 16px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#8aa8c7';
  ctx.fillText(`Page ${page + 1} / ${totalPages}`, 640, 660);

  for (const btn of buttons) {
    drawDwellButton(ctx, btn, dwellState);
  }
}
