export function createVocabStore(vocabList = []) {
  const entries = vocabList.map((e) => ({ ...e }));
  const byId = new Map(entries.map((e) => [e.id, e]));
  const unlockedOrder = [];
  const unlockedSet = new Set();

  function getAll() {
    return entries.map((e) => ({ ...e }));
  }

  function getById(id) {
    const found = byId.get(id);
    return found ? { ...found } : null;
  }

  function getByLevel(level) {
    return entries.filter((e) => e.level === level).map((e) => ({ ...e }));
  }

  function unlock(id) {
    const found = byId.get(id);
    if (!found) return null;
    if (!unlockedSet.has(id)) {
      unlockedSet.add(id);
      unlockedOrder.push(found);
    }
    return { ...found };
  }

  function unlockLevel(level) {
    const list = entries.filter((e) => e.level === level);
    for (const item of list) {
      unlock(item.id);
    }
    return list.map((e) => ({ ...e }));
  }

  function isUnlocked(id) {
    return unlockedSet.has(id);
  }

  function getUnlocked() {
    return unlockedOrder.map((e) => ({ ...e }));
  }

  function reset() {
    unlockedOrder.length = 0;
    unlockedSet.clear();
  }

  function shuffle(arr, rng) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function generateQuiz(count = 5, rng = Math.random) {
    const sourcePool = unlockedOrder.length >= count ? unlockedOrder : entries;
    const picked = shuffle(sourcePool, rng).slice(0, Math.min(count, sourcePool.length));

    return picked.map((target) => {
      const distractorPool = shuffle(
        entries.filter((e) => e.id !== target.id && e.thai !== target.thai),
        rng
      );
      const uniqueDistractors = [];
      const seenThai = new Set([target.thai]);
      for (const candidate of distractorPool) {
        if (!seenThai.has(candidate.thai)) {
          seenThai.add(candidate.thai);
          uniqueDistractors.push(candidate.thai);
        }
        if (uniqueDistractors.length === 3) break;
      }

      const choices = shuffle([target.thai, ...uniqueDistractors], rng);
      return {
        id: target.id,
        word: target.word,
        example: target.example,
        correctThai: target.thai,
        choices,
      };
    });
  }

  return {
    getAll,
    getById,
    getByLevel,
    unlock,
    unlockLevel,
    isUnlocked,
    getUnlocked,
    generateQuiz,
    reset,
  };
}
