import { drawDwellButton, drawRoundRect, wrapText, FONT_DISPLAY, FONT_BODY } from './dwellButton.js';

export function createVocabCardController(audio, assets = null) {
  let toast = null; // { entry, remaining }
  const toastQueue = [];

  let centered = null; // { entry, remaining }
  const centeredQueue = [];

  let deck = null; // { entries, onContinue, selectedIndex }

  function showToast(entry) {
    if (!entry) return;
    if (!toast) {
      toast = { entry, remaining: 3.0 };
      audio?.speakWord(entry.word);
    } else if (toast.entry.id !== entry.id && !toastQueue.some((e) => e.id === entry.id)) {
      toastQueue.push(entry);
    }
  }

  function showCentered(entry) {
    if (!entry) return;
    if (!centered) {
      centered = { entry, remaining: 3.0 };
      audio?.speakWord(entry.word);
    } else {
      centeredQueue.push(entry);
    }
  }

  function showDeck(entries, onContinue) {
    toast = null;
    toastQueue.length = 0;
    centered = null;
    centeredQueue.length = 0;
    deck = {
      entries: Array.isArray(entries) ? entries : [],
      onContinue,
      selectedIndex: 0,
    };
    if (deck.entries[0]) {
      audio?.speakWord(deck.entries[0].word);
    }
  }

  function clear() {
    toast = null;
    toastQueue.length = 0;
    centered = null;
    centeredQueue.length = 0;
    deck = null;
  }

  function isBlocking() {
    return Boolean(deck);
  }

  function getButtons() {
    if (!deck) return [];
    const btns = deck.entries.map((entry, idx) => ({
      id: `deck_word_${idx}`,
      x: 118,
      y: 162 + idx * 82,
      w: 452,
      h: 70,
      label: `${idx + 1}. ${entry.word}`,
      sublabel: entry.thai,
      sublabelColor: idx === deck.selectedIndex ? '#ffe082' : '#ffc845',
      fontSize: 21,
      variant: idx === deck.selectedIndex ? 'amber' : 'subtle',
    }));
    btns.push({
      id: 'deck_continue',
      x: 840,
      y: 594,
      w: 320,
      h: 70,
      label: 'Continue →',
      fontSize: 24,
      variant: 'primary',
    });
    return btns;
  }

  function update(dt, input) {
    if (toast) {
      toast.remaining -= dt;
      if (toast.remaining <= 0) {
        const next = toastQueue.shift();
        if (next) {
          toast = { entry: next, remaining: 3.0 };
          audio?.speakWord(next.word);
        } else {
          toast = null;
        }
      }
    }

    if (centered) {
      centered.remaining -= dt;
      if (centered.remaining <= 0) {
        const next = centeredQueue.shift();
        if (next) {
          centered = { entry: next, remaining: 3.0 };
          audio?.speakWord(next.word);
        } else {
          centered = null;
        }
      }
    }

    if (deck && input?.dwell?.clickedId) {
      const id = input.dwell.clickedId;
      if (id === 'deck_continue') {
        audio?.playSfx('dwellComplete');
        const cb = deck.onContinue;
        deck = null;
        cb?.();
      } else if (id.startsWith('deck_word_')) {
        const idx = Number(id.replace('deck_word_', ''));
        if (deck.entries[idx]) {
          deck.selectedIndex = idx;
          audio?.speakWord(deck.entries[idx].word);
        }
      }
    }
  }

  function draw(ctx, dwellState) {
    if (deck) {
      drawDeckOverlay(ctx, deck, getButtons(), dwellState, assets);
      return;
    }
    if (centered) {
      drawCenteredCard(ctx, centered, assets);
    }
    if (toast) {
      drawTopToast(ctx, toast);
    }
  }

  return {
    showToast,
    showCentered,
    showDeck,
    clear,
    isBlocking,
    getButtons,
    update,
    draw,
  };
}

function drawTopToast(ctx, toast) {
  const { entry, remaining } = toast;
  const w = 520;
  const h = 84;
  const x = (1280 - w) / 2;
  const y = 90;

  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = 'rgba(10, 24, 42, 0.94)';
  ctx.fill();
  ctx.strokeStyle = '#ffc845';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Progress bar
  ctx.fillStyle = 'rgba(255, 200, 69, 0.75)';
  ctx.fillRect(x + 16, y + h - 6, (w - 32) * Math.max(0, remaining / 3.0), 3);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 13px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#39ff6a';
  ctx.fillText('NEW VOCABULARY', x + 22, y + 22);

  ctx.font = `700 26px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(entry.word, x + 22, y + 54);

  ctx.textAlign = 'right';
  ctx.font = `700 24px ${FONT_BODY}`;
  ctx.fillStyle = '#ffc845';
  ctx.fillText(entry.thai, x + w - 22, y + 50);
  ctx.restore();
}

function drawCenteredCard(ctx, centered, assets) {
  const { entry, remaining } = centered;
  const thumb = entry.image && assets ? assets.getImage(entry.image) : null;
  const w = thumb ? 680 : 560;
  const h = 236;
  const x = (1280 - w) / 2;
  const y = (720 - h) / 2 - 20;

  ctx.save();
  drawRoundRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = 'rgba(8, 20, 36, 0.96)';
  ctx.fill();
  ctx.strokeStyle = '#ffc845';
  ctx.lineWidth = 3;
  ctx.stroke();

  if (thumb) {
    const ix = x + 24;
    const iy = y + 30;
    const isize = 166;
    ctx.save();
    drawRoundRect(ctx, ix, iy, isize, isize, 14);
    ctx.clip();
    ctx.drawImage(thumb, ix, iy, isize, isize);
    ctx.restore();
    drawRoundRect(ctx, ix, iy, isize, isize, 14);
    ctx.strokeStyle = entry.category === 'sample' ? '#39ff6a' : '#ffc845';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  const textCenterX = thumb ? x + 212 + (w - 232) / 2 : x + w / 2;
  const textMaxW = thumb ? w - 256 : w - 64;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 14px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#39ff6a';
  const badge = entry.category === 'photo' ? 'EVIDENCE PHOTOGRAPHED' : entry.category === 'sample' ? 'SAMPLE COLLECTED' : 'VOCABULARY UNLOCKED';
  ctx.fillText(badge, textCenterX, y + 34);

  ctx.font = `700 34px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(entry.word, textCenterX, y + 82);

  ctx.font = `700 28px ${FONT_BODY}`;
  ctx.fillStyle = '#ffc845';
  ctx.fillText(entry.thai, textCenterX, y + 126);

  ctx.font = `400 16px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#c5dcf3';
  wrapText(ctx, `"${entry.example}"`, textCenterX, y + 168, textMaxW, 23, 'center');

  // Bottom countdown bar
  ctx.fillStyle = '#ffc845';
  ctx.fillRect(x + 24, y + h - 10, (w - 48) * Math.max(0, remaining / 3.0), 4);
  ctx.restore();
}

function drawDeckOverlay(ctx, deck, buttons, dwellState, assets) {
  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 20, 0.94)';
  ctx.fillRect(0, 0, 1280, 720);

  const count = deck.entries.length;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 34px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#39ff6a';
  ctx.fillText(`STAGE VOCABULARY — ${count} WORDS`, 640, 72);

  ctx.font = `500 18px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#b4d0ec';
  ctx.fillText('Select any word to hear pronunciation and review its Thai meaning, then choose Continue.', 640, 112);

  for (const btn of buttons) {
    drawDwellButton(ctx, btn, dwellState);
  }

  // Detail card on right side for selected word (with optional evidence/sample thumbnail)
  const selected = deck.entries[deck.selectedIndex] || deck.entries[0];
  if (selected) {
    const px = 602;
    const py = 162;
    const pw = 560;
    const ph = 398;
    drawRoundRect(ctx, px, py, pw, ph, 18);
    ctx.fillStyle = 'rgba(13, 28, 48, 0.96)';
    ctx.fill();
    ctx.strokeStyle = '#ffc845';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const thumb = selected.image && assets ? assets.getImage(selected.image) : null;
    if (thumb) {
      const isize = 132;
      const ix = px + pw - isize - 28;
      const iy = py + 28;
      ctx.save();
      drawRoundRect(ctx, ix, iy, isize, isize, 14);
      ctx.clip();
      ctx.drawImage(thumb, ix, iy, isize, isize);
      ctx.restore();
      drawRoundRect(ctx, ix, iy, isize, isize, 14);
      ctx.strokeStyle = selected.category === 'sample' ? '#39ff6a' : '#ffc845';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    const headMaxW = thumb ? pw - 200 : pw - 72;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 14px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#39ff6a';
    ctx.fillText(`WORD ${deck.selectedIndex + 1} OF ${count}`, px + 34, py + 44);

    ctx.font = `700 38px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    wrapText(ctx, selected.word, px + 34, py + 98, headMaxW, 42, 'left');

    ctx.font = `700 32px ${FONT_BODY}`;
    ctx.fillStyle = '#ffc845';
    ctx.fillText(selected.thai, px + 34, py + 178);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(px + 34, py + 206, pw - 68, 1.5);

    ctx.font = `700 14px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('EXAMPLE SENTENCE', px + 34, py + 242);

    ctx.font = `400 22px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#dcebfa';
    wrapText(ctx, `"${selected.example}"`, px + 34, py + 280, pw - 68, 32, 'left');
  }
  ctx.restore();
}
