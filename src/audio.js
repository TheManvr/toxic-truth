export function pickOfflineEnglishVoice(voices = [], isOnline = true) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  const norm = (lang) => String(lang || '').toLowerCase().replace(/_/g, '-');

  const localEnUs = voices.find((v) => v.localService === true && norm(v.lang) === 'en-us');
  if (localEnUs) return localEnUs;

  const localEnAny = voices.find((v) => v.localService === true && norm(v.lang).startsWith('en'));
  if (localEnAny) return localEnAny;

  if (!isOnline) {
    return null;
  }

  const cloudEnUs = voices.find((v) => norm(v.lang) === 'en-us');
  if (cloudEnUs) return cloudEnUs;

  const cloudEnAny = voices.find((v) => norm(v.lang).startsWith('en'));
  return cloudEnAny || null;
}

export function canSpeakSafely(voices = [], isOnline = true) {
  if (isOnline) return true;
  return Boolean(pickOfflineEnglishVoice(voices, false));
}

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let noiseBuffer = null;
  let muted = false;
  let currentBgm = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let maskInterval = null;
  let cachedVoices = [];

  function refreshVoices() {
    if (typeof window !== 'undefined' && window.speechSynthesis?.getVoices) {
      const list = window.speechSynthesis.getVoices();
      if (list && list.length > 0) cachedVoices = list;
    }
  }

  if (typeof window !== 'undefined' && window.speechSynthesis) {
    refreshVoices();
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', refreshVoices);
    } catch {
      // ignore
    }
  }

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.7;
      masterGain.connect(ctx.destination);
      noiseBuffer = createNoiseBuffer(ctx);
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function createNoiseBuffer(audioCtx) {
    const length = audioCtx.sampleRate * 1.5;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function unlock() {
    ensureContext();
    refreshVoices();
  }

  function setMuted(flag) {
    muted = Boolean(flag);
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.02);
    }
    if (muted) stopSpeech();
  }

  function isMuted() {
    return muted;
  }

  function tone({ type = 'sine', freq = 440, endFreq = null, duration = 0.2, gain = 0.25, delay = 0 } = {}) {
    const audioCtx = ensureContext();
    if (!audioCtx || muted) return;
    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.015, duration * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noiseBurst({ duration = 0.15, filterType = 'bandpass', freq = 1000, q = 1, gain = 0.3, delay = 0 } = {}) {
    const audioCtx = ensureContext();
    if (!audioCtx || !noiseBuffer || muted) return;
    const now = audioCtx.currentTime + delay;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, now);
    filter.Q.value = q;
    const g = audioCtx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  function playSfx(name) {
    if (muted) return;
    switch (name) {
      case 'gunshot':
        noiseBurst({ duration: 0.18, filterType: 'lowpass', freq: 1800, gain: 0.45 });
        tone({ type: 'sawtooth', freq: 180, endFreq: 42, duration: 0.16, gain: 0.35 });
        break;
      case 'emptyClick':
        tone({ type: 'triangle', freq: 1200, endFreq: 600, duration: 0.05, gain: 0.18 });
        break;
      case 'shutter':
        noiseBurst({ duration: 0.05, filterType: 'highpass', freq: 2200, gain: 0.3 });
        noiseBurst({ duration: 0.06, filterType: 'bandpass', freq: 1400, gain: 0.25, delay: 0.07 });
        break;
      case 'monsterGrowl':
        tone({ type: 'sawtooth', freq: 95, endFreq: 52, duration: 0.45, gain: 0.3 });
        tone({ type: 'square', freq: 72, endFreq: 45, duration: 0.4, gain: 0.18, delay: 0.04 });
        noiseBurst({ duration: 0.35, filterType: 'lowpass', freq: 450, gain: 0.2 });
        break;
      case 'pickupGood':
        tone({ type: 'sine', freq: 523.25, endFreq: 659.25, duration: 0.14, gain: 0.22 });
        tone({ type: 'sine', freq: 783.99, duration: 0.18, gain: 0.2, delay: 0.09 });
        break;
      case 'hitBad':
        tone({ type: 'sawtooth', freq: 160, endFreq: 55, duration: 0.26, gain: 0.3 });
        noiseBurst({ duration: 0.18, filterType: 'lowpass', freq: 600, gain: 0.25 });
        break;
      case 'woodSnap':
        tone({ type: 'triangle', freq: 240, endFreq: 95, duration: 0.1, gain: 0.3 });
        noiseBurst({ duration: 0.07, filterType: 'bandpass', freq: 900, gain: 0.22 });
        break;
      case 'dwellComplete':
        tone({ type: 'sine', freq: 587.33, duration: 0.09, gain: 0.16 });
        tone({ type: 'sine', freq: 880, duration: 0.12, gain: 0.16, delay: 0.06 });
        break;
      case 'quizCorrect':
        tone({ type: 'triangle', freq: 523.25, duration: 0.12, gain: 0.22 });
        tone({ type: 'triangle', freq: 659.25, duration: 0.12, gain: 0.22, delay: 0.09 });
        tone({ type: 'triangle', freq: 783.99, duration: 0.22, gain: 0.24, delay: 0.18 });
        break;
      case 'quizWrong':
        tone({ type: 'sawtooth', freq: 220, endFreq: 140, duration: 0.28, gain: 0.22 });
        break;
      case 'levelClear':
        tone({ type: 'triangle', freq: 440, duration: 0.16, gain: 0.22 });
        tone({ type: 'triangle', freq: 554.37, duration: 0.16, gain: 0.22, delay: 0.12 });
        tone({ type: 'triangle', freq: 659.25, duration: 0.18, gain: 0.24, delay: 0.24 });
        tone({ type: 'triangle', freq: 880, duration: 0.35, gain: 0.26, delay: 0.36 });
        break;
      case 'gameOver':
        tone({ type: 'sawtooth', freq: 261.63, endFreq: 233.08, duration: 0.28, gain: 0.22 });
        tone({ type: 'sawtooth', freq: 220, endFreq: 174.61, duration: 0.35, gain: 0.22, delay: 0.24 });
        tone({ type: 'sawtooth', freq: 146.83, endFreq: 98, duration: 0.55, gain: 0.24, delay: 0.52 });
        break;
      default:
        break;
    }
  }

  function setMaskBreathing(active) {
    if (!active) {
      if (maskInterval) {
        clearInterval(maskInterval);
        maskInterval = null;
      }
      return;
    }
    if (maskInterval) return;
    const playBreath = () => {
      if (muted) return;
      noiseBurst({ duration: 0.55, filterType: 'bandpass', freq: 520, q: 2.5, gain: 0.08 });
      noiseBurst({ duration: 0.65, filterType: 'bandpass', freq: 380, q: 2.0, gain: 0.07, delay: 0.75 });
    };
    playBreath();
    maskInterval = setInterval(playBreath, 2400);
  }

  function setBgm(trackName) {
    if (trackName === currentBgm) return;
    currentBgm = trackName;
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
    if (!trackName || typeof setInterval === 'undefined') return;
    bgmStep = 0;

    if (trackName === 'forestNight') {
      const notes = [110, 130.81, 146.83, 123.47];
      bgmTimer = setInterval(() => {
        if (muted || !ctx) return;
        const n = notes[bgmStep % notes.length];
        tone({ type: 'sine', freq: n, duration: 1.8, gain: 0.05 });
        tone({ type: 'triangle', freq: n * 2, duration: 1.2, gain: 0.02, delay: 0.4 });
        bgmStep++;
      }, 2200);
    } else if (trackName === 'battle') {
      const bass = [82.41, 82.41, 98.0, 73.42];
      bgmTimer = setInterval(() => {
        if (muted || !ctx) return;
        const n = bass[bgmStep % bass.length];
        tone({ type: 'sawtooth', freq: n, endFreq: n * 0.92, duration: 0.28, gain: 0.07 });
        if (bgmStep % 2 === 1) {
          noiseBurst({ duration: 0.08, filterType: 'highpass', freq: 2400, gain: 0.04 });
        }
        bgmStep++;
      }, 420);
    } else if (trackName === 'ending') {
      const chords = [
        [261.63, 329.63, 392.0],
        [293.66, 369.99, 440.0],
        [329.63, 392.0, 493.88],
        [261.63, 329.63, 523.25],
      ];
      bgmTimer = setInterval(() => {
        if (muted || !ctx) return;
        const chord = chords[bgmStep % chords.length];
        for (const f of chord) {
          tone({ type: 'triangle', freq: f, duration: 1.7, gain: 0.035 });
        }
        bgmStep++;
      }, 1900);
    }
  }

  function stopSpeech() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  function speakWord(text) {
    if (muted || !text || typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      const synth = window.speechSynthesis;
      refreshVoices();
      const voices = cachedVoices.length > 0 ? cachedVoices : (synth.getVoices ? synth.getVoices() : []);
      const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
      if (!canSpeakSafely(voices, isOnline)) {
        return;
      }
      const chosen = pickOfflineEnglishVoice(voices, isOnline);

      synth.cancel();
      const utter = new SpeechSynthesisUtterance(String(text));
      utter.lang = 'en-US';
      utter.rate = 0.92;
      if (chosen) {
        utter.voice = chosen;
      }
      synth.speak(utter);
    } catch {
      // graceful silent fallback
    }
  }

  return {
    unlock,
    setMuted,
    isMuted,
    playSfx,
    setBgm,
    setMaskBreathing,
    speakWord,
    stopSpeech,
  };
}
