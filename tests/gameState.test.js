import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createGameState } from '../src/gameState.js';

test('linear game progression walks Title -> Calibration -> 10 Cutscenes & 5 Levels -> Quiz -> Summary', async () => {
  const vocabList = JSON.parse(await fs.readFile('data/vocab.json', 'utf8'));
  const gs = createGameState(vocabList);

  assert.equal(gs.getSnapshot().screen, 'TITLE');
  gs.startNewGame();
  assert.equal(gs.getSnapshot().screen, 'CALIBRATION');

  gs.setCalibration({ neutralNoseY: 0.48 });
  gs.finishCalibration();
  assert.equal(gs.getSnapshot().screen, 'CUTSCENE');
  assert.equal(gs.getSnapshot().cutsceneId, 'opening_1');

  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().cutsceneId, 'opening_2');
  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().cutsceneId, 'opening_3');
  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().cutsceneId, 'opening_4_drive_crash');
  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().cutsceneId, 'level1_crash');

  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().screen, 'LEVEL_1');

  // Level 1 fail & retry keeps prior state clean and retries ONLY Level 1
  gs.failLevel('Out of ammo');
  assert.equal(gs.getSnapshot().screen, 'FAIL_SCREEN');
  assert.equal(gs.getSnapshot().failReason, 'Out of ammo');
  gs.retryLevel();
  assert.equal(gs.getSnapshot().screen, 'LEVEL_1');

  // Finish Level 1 with 7 bullets left
  gs.addElapsedSec(45);
  gs.finishLevel(1, { bulletsLeft: 7 });
  assert.equal(gs.getSnapshot().bulletsLeft, 7);
  assert.equal(gs.getSnapshot().screen, 'CUTSCENE');
  assert.equal(gs.getSnapshot().cutsceneId, 'level2_aftermath');

  // Walk through Level 2..5
  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().screen, 'LEVEL_2');
  gs.vocab.unlock('toxic_waste_barrel');
  gs.finishLevel(2);
  assert.equal(gs.getSnapshot().cutsceneId, 'level3_valley');

  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().screen, 'LEVEL_3');
  // Fail Level 3 and retry -> must preserve Level 1 bullets & Level 2 vocab!
  gs.failLevel('Oxygen depleted');
  gs.retryLevel();
  assert.equal(gs.getSnapshot().screen, 'LEVEL_3');
  assert.equal(gs.getSnapshot().bulletsLeft, 7);
  assert.equal(gs.vocab.isUnlocked('toxic_waste_barrel'), true);

  gs.finishLevel(3);
  assert.equal(gs.getSnapshot().cutsceneId, 'level4_tree');
  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().screen, 'LEVEL_4');
  gs.finishLevel(4);
  assert.equal(gs.getSnapshot().cutsceneId, 'level5_night');
  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().screen, 'LEVEL_5');
  gs.finishLevel(5);
  assert.equal(gs.getSnapshot().screen, 'CUTSCENE');
  assert.equal(gs.getSnapshot().cutsceneId, 'ending_dawn');

  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().cutsceneId, 'ending_justice');
  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().cutsceneId, 'ending_arrest');
  gs.advanceCutscene();
  assert.equal(gs.getSnapshot().screen, 'ENDING_QUIZ');

  gs.finishQuiz(4);
  assert.equal(gs.getSnapshot().screen, 'SUMMARY');
  assert.equal(gs.getSnapshot().quizScore, 4);
  assert.equal(gs.getSnapshot().bulletsLeft, 7);
  assert.equal(gs.getSnapshot().elapsedSec, 45);

  // Play Again / resetToTitle wipes all stats and unlocked vocab cleanly
  gs.resetToTitle();
  const fresh = gs.getSnapshot();
  assert.equal(fresh.screen, 'TITLE');
  assert.equal(fresh.elapsedSec, 0);
  assert.equal(fresh.bulletsLeft, 12);
  assert.equal(fresh.quizScore, 0);
  assert.equal(gs.vocab.getUnlocked().length, 0);
});
