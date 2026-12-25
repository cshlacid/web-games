'use strict';

// 곡과 효과음만 여기서 정의한다. 컨텍스트·리미터·자동재생 처리는 ../../shared/audio.js.
// 치우는 소리(툭, 바스락)가 주인공이라 곡은 낮은 줄과 느린 화음만으로 뒤에 물러나 있다.
(function () {
  const BPM = 84;
  const STEP = 60 / BPM / 2;
  const PER_BAR = 8;
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // D장조 Imaj7–vi7–ii7–V7. 느긋한 오후의 라디오 같은 흐름.
  const BARS = [
    { bass: [38, 45], chord: [54, 57, 61], tune: [null, 78, null, 76, 74, null, null, null] },
    { bass: [35, 42], chord: [54, 57, 62], tune: [null, 74, null, 73, 69, null, null, null] },
    { bass: [40, 47], chord: [55, 59, 62], tune: [null, 71, null, 74, 76, null, 78, null] },
    { bass: [33, 45], chord: [55, 59, 61], tune: [null, 76, null, null, 73, null, null, null] },
    { bass: [38, 45], chord: [54, 57, 61], tune: [null, 78, null, 81, 78, null, null, null] },
    { bass: [35, 42], chord: [54, 57, 62], tune: [null, 78, null, 76, 74, null, null, null] },
    { bass: [40, 47], chord: [55, 59, 62], tune: [null, 79, null, 78, 76, null, 74, null] },
    { bass: [33, 45], chord: [55, 59, 61], tune: [null, 73, null, 76, 74, null, null, null] },
  ];

  window.RoomSound = window.createGameAudio({
    storageKey: 'web-games.roomsort.sound',
    bgmLevel: 0.75,
    sfxLevel: 0.85,
    step: STEP,
    stepsPerLoop: BARS.length * PER_BAR,

    scheduleStep(index, at, tone, noise) {
      const bar = BARS[Math.floor(index / PER_BAR) % BARS.length];
      const beat = index % PER_BAR;
      if (beat === 0 || beat === 4) {
        tone({ freq: midi(bar.bass[beat ? 1 : 0]), at, dur: STEP * 3, type: 'triangle', gain: 0.13, attack: 0.01 });
      }
      if (beat === 2 || beat === 5) {
        for (const n of bar.chord) tone({ freq: midi(n), at, dur: STEP * 1.8, type: 'triangle', gain: 0.036, attack: 0.012 });
      }
      if (beat % 2) noise({ at, dur: 0.03, gain: 0.018, type: 'highpass', freq: 7000 });
      const n = bar.tune[beat];
      if (n) tone({ freq: midi(n), at, dur: 0.8, type: 'sine', gain: 0.05, attack: 0.01 });
    },

    sfx: {
      // 집을 때. 물건을 들어 올리는 짧은 소리.
      pick(now, tone) {
        tone({ freq: 420, glide: 700, at: now, dur: 0.08, type: 'sine', gain: 0.2 });
      },
      // 골판지 상자에 떨어질 때.
      drop(now, tone, arg, noise) {
        tone({ freq: 190, glide: 110, at: now, dur: 0.1, type: 'triangle', gain: 0.3 });
        noise({ at: now, dur: 0.05, gain: 0.1, type: 'lowpass', freq: 1500 });
      },
      // 나무 보관대에 놓을 때. 상자보다 높고 딱딱하다.
      shelve(now, tone, arg, noise) {
        tone({ freq: 520, glide: 380, at: now, dur: 0.06, type: 'triangle', gain: 0.22 });
        noise({ at: now, dur: 0.02, gain: 0.08, type: 'bandpass', freq: 2600, q: 3 });
      },
      // 상자를 닫고 테이프를 붙일 때.
      pack(now, tone, arg, noise) {
        noise({ at: now, dur: 0.16, gain: 0.1, type: 'bandpass', freq: 3200, q: 1 });
        [74, 78, 81].forEach((n, i) => tone({ freq: midi(n), at: now + 0.08 + i * 0.06, dur: 0.35, type: 'sine', gain: 0.15, attack: 0.004 }));
      },
      no(now, tone) {
        tone({ freq: 170, at: now, dur: 0.09, type: 'triangle', gain: 0.2 });
        tone({ freq: 150, at: now + 0.09, dur: 0.12, type: 'triangle', gain: 0.18 });
      },
      hint(now, tone) {
        tone({ freq: midi(81), at: now, dur: 0.25, type: 'sine', gain: 0.13, attack: 0.004 });
        tone({ freq: midi(86), at: now + 0.09, dur: 0.35, type: 'sine', gain: 0.12, attack: 0.004 });
      },
      win(now, tone) {
        [62, 66, 69, 74, 78, 81, 86].forEach((n, i) => tone({ freq: midi(n), at: now + i * 0.09, dur: 0.8, type: 'sine', gain: 0.2 }));
      },
      lose(now, tone) {
        [66, 62, 57].forEach((n, i) => tone({ freq: midi(n), at: now + i * 0.15, dur: 0.45, type: 'triangle', gain: 0.17 }));
      },
      click(now, tone) {
        tone({ freq: 520, glide: 660, at: now, dur: 0.09, type: 'sine', gain: 0.18 });
      },
    },
  });
})();
