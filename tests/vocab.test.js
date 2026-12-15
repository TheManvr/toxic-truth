import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createVocabStore } from '../src/vocab.js';

const EXPECTED_CUTSCENE_IDS = [
  'opening_1',
  'opening_2',
  'opening_3',
  'opening_4_drive_crash',
  'level1_crash',
  'level2_aftermath',
  'level3_valley',
  'level4_tree',
  'level5_night',
  'ending_dawn',
  'ending_justice',
  'ending_arrest',
];

const EXPECTED_VOCAB = [
  ['flat tire', 'ยางแบน'],
  ['crash', 'ชน/คว่ำ'],
  ['mutant', 'สิ่งกลายพันธุ์'],
  ['monster', 'สัตว์ประหลาด'],
  ['bullet', 'กระสุน'],
  ['toxic waste barrel', 'ถังขยะสารพิษ'],
  ['company logo', 'โลโก้บริษัท'],
  ['dead fish', 'ปลาตาย'],
  ['polluted water', 'น้ำเสีย'],
  ['footprint', 'รอยเท้า'],
  ['claw', 'กรงเล็บ'],
  ['fang', 'เขี้ยว'],
  ['scale', 'เกล็ด'],
  ['venom', 'พิษจากสัตว์'],
  ['blood sample', 'ตัวอย่างเลือด'],
  ['gas mask', 'หน้ากากกันแก๊ส'],
  ['toxic gas', 'แก๊สพิษ'],
  ['breathe', 'หายใจ'],
  ['warning', 'คำเตือน'],
  ['danger zone', 'เขตอันตราย'],
  ['fresh', 'สด'],
  ['rotten', 'เน่า'],
  ['ripe', 'สุก'],
  ['hungry', 'หิว'],
  ['fruit', 'ผลไม้'],
  ['shelter', 'ที่พักพิง'],
  ['branch', 'กิ่งไม้'],
  ['leaf', 'ใบไม้'],
  ['rope', 'เชือก'],
  ['rest', 'พักผ่อน'],
  ['police', 'ตำรวจ'],
  ['evidence', 'หลักฐาน'],
  ['arrest', 'จับกุม'],
  ['expose', 'เปิดโปง'],
  ['justice', 'ความยุติธรรม'],
];

test('data/vocab.json contains all 35 canonical entries and valid categories', async () => {
  const list = JSON.parse(await fs.readFile('data/vocab.json', 'utf8'));
  assert.equal(list.length, 35);
  const ids = new Set(list.map((e) => e.id));
  assert.equal(ids.size, 35);

  for (const [word, thai] of EXPECTED_VOCAB) {
    const found = list.find((e) => e.word === word);
    assert.ok(found, `missing vocab word "${word}"`);
    assert.equal(found.thai, thai, `Thai mismatch for "${word}"`);
    assert.ok(typeof found.example === 'string' && found.example.length > 8);
    assert.ok(['vocab', 'photo', 'sample'].includes(found.category));
  }

  const photos = list.filter((e) => e.level === 2 && e.category === 'photo');
  const samples = list.filter((e) => e.level === 2 && e.category === 'sample');
  assert.equal(photos.length, 5);
  assert.equal(samples.length, 5);
  for (const item of [...photos, ...samples]) {
    assert.ok(
      typeof item.image === 'string' && item.image.startsWith('assets/evidence/') && item.image.endsWith('.png'),
      `Level 2 item "${item.id}" must have an assets/evidence/*.png image path`
    );
  }
});

test('data/story.json contains all 12 English transition cutscenes including drive crash and company arrest', async () => {
  const story = JSON.parse(await fs.readFile('data/story.json', 'utf8'));
  assert.equal(story.length, 12);
  assert.deepEqual(story.map((s) => s.id), EXPECTED_CUTSCENE_IDS);
  for (const scene of story) {
    assert.ok(scene.image.startsWith('assets/cutscenes/'));
    assert.ok(Array.isArray(scene.lines) && scene.lines.length >= 1);
    for (const line of scene.lines) {
      assert.ok(line.speaker && line.text);
      assert.equal(/[\u0E00-\u0E7F]/.test(line.text), false, `cutscene "${scene.id}" must be English-only`);
    }
  }
});

test('createVocabStore deduplicates unlocks, generates 5 unique 4-choice quiz questions, and resets cleanly', async () => {
  const list = JSON.parse(await fs.readFile('data/vocab.json', 'utf8'));
  const store = createVocabStore(list);

  assert.equal(store.getUnlocked().length, 0);
  assert.equal(store.unlock('claw').id, 'claw');
  store.unlock('claw');
  assert.equal(store.getUnlocked().length, 1);

  store.unlockLevel(1);
  assert.equal(store.getUnlocked().length, 6);

  // Deterministic PRNG
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const quiz = store.generateQuiz(5, rng);
  assert.equal(quiz.length, 5);
  const qIds = new Set(quiz.map((q) => q.id));
  assert.equal(qIds.size, 5, 'quiz must have 5 distinct words');
  for (const q of quiz) {
    assert.equal(q.choices.length, 4);
    assert.equal(new Set(q.choices).size, 4, 'quiz choices must be 4 distinct Thai meanings');
    assert.ok(q.choices.includes(q.correctThai));
  }

  store.reset();
  assert.equal(store.getUnlocked().length, 0);
});

test('every playable level has 5 vocabulary words with Thai translations and triggers vocabCard.showDeck', async () => {
  const list = JSON.parse(await fs.readFile('data/vocab.json', 'utf8'));
  const groups = [
    list.filter((e) => e.level === 1),
    list.filter((e) => e.level === 2 && e.category === 'photo'),
    list.filter((e) => e.level === 2 && e.category === 'sample'),
    list.filter((e) => e.level === 3),
    list.filter((e) => e.level === 4),
    list.filter((e) => e.level === 5),
    list.filter((e) => e.level === 'ending'),
  ];
  for (const g of groups) {
    assert.equal(g.length, 5, 'each stage group must contain exactly 5 words');
    for (const item of g) {
      assert.ok(/[\u0E00-\u0E7F]/.test(item.thai), `word "${item.word}" must include Thai translation`);
    }
  }

  for (const lvl of [1, 2, 3, 4, 5]) {
    const src = await fs.readFile(`src/scenes/level${lvl}Scene.js`, 'utf8');
    assert.ok(src.includes('vocabCard.showDeck('), `level${lvl}Scene.js must display 5-word vocabCard.showDeck`);
  }
});
