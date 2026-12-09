import { drawDwellButton, drawRoundRect, FONT_DISPLAY, FONT_BODY } from '../ui/dwellButton.js';

export function createEndingQuizScene({ audio, gameState, vocabCard, assets }) {
  let stage = 'vocab_deck'; // 'vocab_deck' | 'quiz' | 'feedback'
  let questions = [];
  let qIndex = 0;
  let score = 0;
  let lastPicked = null;
  let lastCorrect = false;
  let feedbackTimer = 0;

  function enter() {
    stage = 'vocab_deck';
    questions = [];
    qIndex = 0;
    score = 0;
    lastPicked = null;
    lastCorrect = false;
    feedbackTimer = 0;
    audio.setMaskBreathing(false);
    audio.setBgm('ending');

    const endingEntries = gameState.vocab.unlockLevel('ending');
    vocabCard.showDeck(endingEntries, () => {
      questions = gameState.vocab.generateQuiz(5);
      qIndex = 0;
      stage = 'quiz';
      if (questions[0]) {
        audio.speakWord(questions[0].word);
      }
    });
  }

  function needsFace() {
    return false;
  }

  function getButtons() {
    if (stage !== 'quiz') return [];
    const q = questions[qIndex];
    if (!q) return [];
    const btns = [
      {
        id: 'quiz_speak',
        x: 530,
        y: 248,
        w: 220,
        h: 48,
        label: 'Hear Word Again',
        fontSize: 16,
        variant: 'amber',
      },
    ];
    q.choices.forEach((choiceThai, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      btns.push({
        id: `quiz_choice_${i}`,
        x: 180 + col * 480,
        y: 345 + row * 124,
        w: 440,
        h: 92,
        label: choiceThai,
        fontSize: 26,
        variant: 'subtle',
      });
    });
    return btns;
  }

  function update(dt, input) {
    if (stage === 'feedback') {
      feedbackTimer -= dt;
      if (feedbackTimer <= 0) {
        qIndex += 1;
        if (qIndex >= questions.length) {
          gameState.finishQuiz(score);
        } else {
          stage = 'quiz';
          lastPicked = null;
          if (questions[qIndex]) audio.speakWord(questions[qIndex].word);
        }
      }
      return;
    }

    if (stage !== 'quiz') return;
    const q = questions[qIndex];
    const clicked = input?.dwell?.clickedId;
    if (!q || !clicked) return;

    if (clicked === 'quiz_speak') {
      audio.speakWord(q.word);
      return;
    }

    if (clicked.startsWith('quiz_choice_')) {
      const idx = Number(clicked.replace('quiz_choice_', ''));
      const chosen = q.choices[idx];
      if (!chosen) return;
      lastPicked = chosen;
      lastCorrect = chosen === q.correctThai;
      if (lastCorrect) {
        score += 1;
        audio.playSfx('quizCorrect');
      } else {
        audio.playSfx('quizWrong');
      }
      stage = 'feedback';
      feedbackTimer = 1.4;
    }
  }

  function draw(ctx, dwellState) {
    ctx.save();
    drawEndingBackdrop(ctx, assets);

    if (stage === 'quiz' || stage === 'feedback') {
      const q = questions[qIndex];
      if (q) {
        ctx.textAlign = 'center';
        ctx.font = `700 18px ${FONT_DISPLAY}`;
        ctx.fillStyle = '#39ff6a';
        ctx.fillText(`FINAL VOCABULARY REVIEW — QUESTION ${qIndex + 1} / ${questions.length}`, 640, 74);

        // Question card
        drawRoundRect(ctx, 250, 108, 780, 206, 18);
        ctx.fillStyle = 'rgba(9, 22, 40, 0.94)';
        ctx.fill();
        ctx.strokeStyle = '#ffc845';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.font = `500 17px ${FONT_DISPLAY}`;
        ctx.fillStyle = '#a4c2e0';
        ctx.fillText('Choose the correct Thai meaning for:', 640, 146);

        ctx.font = `700 50px ${FONT_DISPLAY}`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(q.word, 640, 210);

        if (stage === 'quiz') {
          for (const btn of getButtons()) {
            drawDwellButton(ctx, btn, dwellState);
          }
        } else {
          // Feedback view showing correct answer clearly
          q.choices.forEach((choiceThai, i) => {
            const col = i % 2;
            const row = Math.floor(i / 2);
            const bx = 180 + col * 480;
            const by = 345 + row * 124;
            const isAnswer = choiceThai === q.correctThai;
            const isPicked = choiceThai === lastPicked;

            drawRoundRect(ctx, bx, by, 440, 92, 12);
            ctx.fillStyle = isAnswer
              ? 'rgba(20, 72, 42, 0.96)'
              : isPicked
              ? 'rgba(84, 22, 32, 0.95)'
              : 'rgba(12, 23, 38, 0.72)';
            ctx.fill();
            ctx.strokeStyle = isAnswer ? '#39ff6a' : isPicked ? '#ff4757' : '#264466';
            ctx.lineWidth = isAnswer || isPicked ? 3 : 1.5;
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `700 26px ${FONT_BODY}`;
            ctx.fillStyle = isAnswer ? '#9effb8' : isPicked ? '#ffb3bc' : '#94b2cf';
            ctx.fillText(choiceThai, bx + 220, by + 46);
          });

          ctx.textAlign = 'center';
          ctx.textBaseline = 'alphabetic';
          ctx.font = `700 28px ${FONT_DISPLAY}`;
          ctx.fillStyle = lastCorrect ? '#39ff6a' : '#ff6b78';
          ctx.fillText(
            lastCorrect ? 'Correct!' : `Correct answer: ${q.correctThai}`,
            640,
            636
          );
        }
      }
    }
    ctx.restore();
  }

  return { enter, update, draw, getButtons, needsFace };
}

export function createSummaryScene({ audio, gameState, pauseOverlay, assets }) {
  function enter() {
    audio.setMaskBreathing(false);
    audio.setBgm('ending');
    audio.playSfx('levelClear');
  }

  function needsFace() {
    return false;
  }

  function getButtons() {
    return [
      { id: 'sum_evidence', x: 310, y: 556, w: 300, h: 72, label: 'Evidence Book', sublabel: 'Review all 35 words', fontSize: 22, variant: 'amber' },
      { id: 'sum_again', x: 670, y: 556, w: 300, h: 72, label: 'Play Again', sublabel: 'Start a new night', fontSize: 22, variant: 'primary' },
    ];
  }

  function update(dt, input) {
    const clicked = input?.dwell?.clickedId;
    if (!clicked) return;

    if (clicked === 'sum_evidence') {
      audio.playSfx('dwellComplete');
      pauseOverlay.open('evidence', () => {});
    } else if (clicked === 'sum_again') {
      audio.playSfx('dwellComplete');
      gameState.resetToTitle();
    }
  }

  function draw(ctx, dwellState) {
    const snap = gameState.getSnapshot();
    const mins = Math.floor(snap.elapsedSec / 60);
    const secs = Math.floor(snap.elapsedSec % 60);
    const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    ctx.save();
    drawEndingBackdrop(ctx, assets);

    ctx.textAlign = 'center';
    ctx.font = `700 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#39ff6a';
    ctx.fillText('CASE CLOSED — VERIDEX LAB EXPOSED', 640, 88);

    ctx.font = `700 54px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('TOXIC TRUTH REVEALED', 640, 152);

    ctx.font = `500 21px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#c2dcf5';
    ctx.fillText('Vikrom and Dech have been arrested, and the forest is finally recovering.', 640, 198);

    // 4 Stat cards
    const cards = [
      { label: 'TOTAL TIME', value: timeStr, color: '#7dd3fc' },
      { label: 'BULLETS LEFT', value: `${snap.bulletsLeft} / 12`, color: '#ffc845' },
      { label: 'QUIZ SCORE', value: `${snap.quizScore} / 5`, color: '#39ff6a' },
      { label: 'VOCABULARY', value: `${snap.unlockedVocabCount} / 35`, color: '#39ff6a' },
    ];

    cards.forEach((c, i) => {
      const cx = 140 + i * 255;
      const cy = 260;
      drawRoundRect(ctx, cx, cy, 235, 165, 16);
      ctx.fillStyle = 'rgba(10, 24, 42, 0.92)';
      ctx.fill();
      ctx.strokeStyle = `${c.color}66`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = `700 15px ${FONT_DISPLAY}`;
      ctx.fillStyle = '#9db9d6';
      ctx.fillText(c.label, cx + 117, cy + 48);

      ctx.font = `700 42px ${FONT_DISPLAY}`;
      ctx.fillStyle = c.color;
      ctx.fillText(c.value, cx + 117, cy + 112);
    });

    ctx.font = `400 18px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#b4d0eb';
    ctx.fillText('Open the Evidence Book to revisit every photograph, sample, and English word you learned.', 640, 492);

    for (const btn of getButtons()) {
      drawDwellButton(ctx, btn, dwellState);
    }
    ctx.restore();
  }

  return { enter, update, draw, getButtons, needsFace };
}

function drawEndingBackdrop(ctx, assets) {
  const bg = assets.getImage('assets/backgrounds/ending_station.png');
  if (bg) {
    ctx.drawImage(bg, 0, 0, 1280, 720);
    ctx.fillStyle = 'rgba(6, 14, 26, 0.72)';
    ctx.fillRect(0, 0, 1280, 720);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, 720);
    grad.addColorStop(0, '#0a182d');
    grad.addColorStop(0.55, '#122b44');
    grad.addColorStop(1, '#1c2b2c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 720);
  }
}
