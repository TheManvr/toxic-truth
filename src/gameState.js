import { createVocabStore } from './vocab.js';

const SEQUENCE = [
  { screen: 'CUTSCENE', cutsceneId: 'opening_1' },
  { screen: 'CUTSCENE', cutsceneId: 'opening_2' },
  { screen: 'CUTSCENE', cutsceneId: 'opening_3' },
  { screen: 'CUTSCENE', cutsceneId: 'opening_4_drive_crash' },
  { screen: 'CUTSCENE', cutsceneId: 'level1_crash' },
  { screen: 'LEVEL_1', level: 1 },
  { screen: 'CUTSCENE', cutsceneId: 'level2_aftermath' },
  { screen: 'LEVEL_2', level: 2 },
  { screen: 'CUTSCENE', cutsceneId: 'level3_valley' },
  { screen: 'LEVEL_3', level: 3 },
  { screen: 'CUTSCENE', cutsceneId: 'level4_tree' },
  { screen: 'LEVEL_4', level: 4 },
  { screen: 'CUTSCENE', cutsceneId: 'level5_night' },
  { screen: 'LEVEL_5', level: 5 },
  { screen: 'CUTSCENE', cutsceneId: 'ending_dawn' },
  { screen: 'CUTSCENE', cutsceneId: 'ending_justice' },
  { screen: 'CUTSCENE', cutsceneId: 'ending_arrest' },
  { screen: 'ENDING_QUIZ' },
  { screen: 'SUMMARY' },
];

export function createGameState(vocabList = []) {
  const vocab = createVocabStore(vocabList);

  let screen = 'TITLE';
  let sequenceIndex = -1;
  let currentLevel = 0;
  let failReason = '';
  let bulletsLeft = 12;
  let elapsedSec = 0;
  let quizScore = 0;
  let calibration = { neutralNoseY: 0.5, noseRange: 0.12 };

  function syncFromSequence() {
    const step = SEQUENCE[sequenceIndex];
    if (!step) {
      screen = 'SUMMARY';
      return;
    }
    screen = step.screen;
    if (step.level) {
      currentLevel = step.level;
    }
  }

  function startNewGame() {
    vocab.reset();
    sequenceIndex = -1;
    currentLevel = 0;
    failReason = '';
    bulletsLeft = 12;
    elapsedSec = 0;
    quizScore = 0;
    screen = 'CALIBRATION';
  }

  function setCalibration(data = {}) {
    calibration = { ...calibration, ...data };
  }

  function finishCalibration() {
    sequenceIndex = 0;
    syncFromSequence();
  }

  function advanceCutscene() {
    if (screen !== 'CUTSCENE') return;
    sequenceIndex = Math.min(sequenceIndex + 1, SEQUENCE.length - 1);
    syncFromSequence();
  }

  function finishLevel(levelNum, stats = {}) {
    if (typeof stats.bulletsLeft === 'number') {
      bulletsLeft = stats.bulletsLeft;
    }
    vocab.unlockLevel(levelNum);
    const idx = SEQUENCE.findIndex((s) => s.level === levelNum);
    if (idx >= 0) {
      sequenceIndex = Math.min(idx + 1, SEQUENCE.length - 1);
      syncFromSequence();
    }
  }

  function failLevel(reason = 'Mission failed') {
    failReason = reason;
    screen = 'FAIL_SCREEN';
  }

  function retryLevel() {
    if (screen !== 'FAIL_SCREEN') return;
    failReason = '';
    const idx = SEQUENCE.findIndex((s) => s.level === currentLevel);
    if (idx >= 0) {
      sequenceIndex = idx;
      syncFromSequence();
    }
  }

  function finishQuiz(score) {
    quizScore = Number(score) || 0;
    vocab.unlockLevel('ending');
    screen = 'SUMMARY';
  }

  function addElapsedSec(dt) {
    if (Number.isFinite(dt) && dt > 0) {
      elapsedSec += dt;
    }
  }

  function resetToTitle() {
    vocab.reset();
    screen = 'TITLE';
    sequenceIndex = -1;
    currentLevel = 0;
    failReason = '';
    bulletsLeft = 12;
    elapsedSec = 0;
    quizScore = 0;
  }

  function getSnapshot() {
    const step = sequenceIndex >= 0 ? SEQUENCE[sequenceIndex] : null;
    return {
      screen,
      cutsceneId: screen === 'CUTSCENE' && step ? step.cutsceneId : null,
      currentLevel,
      failReason,
      bulletsLeft,
      elapsedSec,
      quizScore,
      calibration: { ...calibration },
      unlockedVocabCount: vocab.getUnlocked().length,
    };
  }

  return {
    vocab,
    getSnapshot,
    startNewGame,
    setCalibration,
    finishCalibration,
    advanceCutscene,
    finishLevel,
    failLevel,
    retryLevel,
    finishQuiz,
    addElapsedSec,
    resetToTitle,
  };
}
