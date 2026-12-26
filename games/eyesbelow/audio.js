'use strict';

// 곡과 효과음만 여기서 정의한다. 컨텍스트·리미터·자동재생 처리는 ../../shared/audio.js.
//
// 굴속이라 곡은 낮은 울림 하나에 물방울 같은 음이 드문드문 떨어지는 것이 전부다. 오래
// 들여다보며 셈하는 게임이라 가락이 앞에 나오면 방해가 된다.
(function () {
  const BPM = 60;
  const STEP = 60 / BPM / 2;
  const STEPS_PER_BAR = 8;

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  const BARS = [
    { bass: 33, drops: { 2: 72, 5: 76 } },
    { bass: 33, drops: { 3: 79 } },
    { bass: 29, drops: { 1: 72, 6: 77 } },
    { bass: 31, drops: { 4: 74 } },
  ];

  window.EyesBelowSound = window.createGameAudio({
    storageKey: 'web-games.minedungeon.sound',
    bgmLevel: 0.65,
    sfxLevel: 0.85,
    step: STEP,
    stepsPerLoop: BARS.length * STEPS_PER_BAR,

    scheduleStep(index, at, tone, noise) {
      const bar = BARS[Math.floor(index / STEPS_PER_BAR) % BARS.length];
      const beat = index % STEPS_PER_BAR;
      if (beat === 0) {
        tone({ freq: midi(bar.bass), at, dur: STEP * 7.6, type: 'triangle', gain: 0.13, attack: 0.4 });
        tone({ freq: midi(bar.bass + 7), at, dur: STEP * 7, type: 'sine', gain: 0.045, attack: 0.6 });
        noise({ at, dur: STEP * 6, gain: 0.01, attack: 1, type: 'lowpass', freq: 300, q: 0.7 });
      }
      const drop = bar.drops[beat];
      if (drop) {
        tone({ freq: midi(drop) * 1.03, glide: midi(drop), at, dur: 0.5, type: 'sine', gain: 0.035, attack: 0.004 });
        tone({ freq: midi(drop), at: at + 0.28, dur: 0.4, type: 'sine', gain: 0.012, attack: 0.004 });
      }
    },

    sfx: {
      open(now, tone, arg, noise) {
        noise({ at: now, dur: 0.06, gain: 0.07, type: 'lowpass', freq: 1400, q: 0.8 });
        tone({ freq: 330, at: now, dur: 0.05, type: 'sine', gain: 0.05, attack: 0.004 });
      },
      // 센 놈일수록 낮고 길게 울린다.
      hit(now, tone, strong, noise) {
        const level = Math.min(strong, 8);
        noise({ at: now, dur: 0.1, gain: 0.14, type: 'lowpass', freq: 1100 - level * 90, q: 0.9 });
        tone({ freq: 230 - level * 18, glide: 90, at: now, dur: 0.12 + level * 0.025, type: 'square', gain: 0.07, attack: 0.004 });
      },
      mark(now, tone) {
        tone({ freq: 740, at: now, dur: 0.05, type: 'sine', gain: 0.06, attack: 0.004 });
      },
      eat(now, tone, arg, noise) {
        noise({ at: now, dur: 0.05, gain: 0.06, type: 'highpass', freq: 2200, q: 0.7 });
        [392, 523].forEach((freq, i) => {
          tone({ freq, at: now + 0.05 + i * 0.09, dur: 0.22, type: 'triangle', gain: 0.1, attack: 0.006 });
        });
      },
      levelUp(now, tone) {
        [523, 659, 784].forEach((freq, i) => {
          tone({ freq, at: now + i * 0.07, dur: 0.3, type: 'triangle', gain: 0.11, attack: 0.006 });
        });
      },
      hint(now, tone) {
        tone({ freq: 880, at: now, dur: 0.12, type: 'sine', gain: 0.08, attack: 0.006 });
        tone({ freq: 1175, at: now + 0.08, dur: 0.16, type: 'sine', gain: 0.06, attack: 0.006 });
      },
      win(now, tone) {
        [392, 523, 659, 784].forEach((freq, i) => {
          tone({ freq, at: now + i * 0.1, dur: 0.7, type: 'sine', gain: 0.16, attack: 0.008 });
        });
      },
      lose(now, tone) {
        [220, 185, 147].forEach((freq, i) => {
          tone({ freq, at: now + i * 0.16, dur: 0.5, type: 'triangle', gain: 0.14, attack: 0.008 });
        });
      },
      click(now, tone) {
        tone({ freq: 620, at: now, dur: 0.05, type: 'sine', gain: 0.09, attack: 0.004 });
      },
    },
  });
})();
