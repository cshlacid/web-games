'use strict';

// 곡과 효과음만 여기서 정의한다. 컨텍스트·리미터·자동재생 처리는 ../../shared/audio.js.
//
// 공사장 소리다. 놓을 때는 다지는 소리에 짧은 음 둘, 미션이 풀리면 같은 음들이 위로 이어진다.
// 차 소리는 두지 않는다 — 백 대가 도는 화면이라 무엇을 붙여도 잡음이 된다.
//
// 곡은 라디오를 작게 틀어 둔 정도다. 막힌 길을 들여다보며 생각하는 화면이라 가락은 드문드문 나오고,
// 북 대신 짧은 잡음으로 박만 짚는다. 효과음이 레 장조라 곡도 같은 조에 둔다 — 길을 놓는 소리가
// 어느 마디에 떨어져도 부딪히지 않는다. 열여섯 마디(약 42초)를 돌려 되풀이가 덜 들리게 한다.
(function () {
  const STEP = 60 / 92 / 2;
  // [베이스, 화음, 가락{8분음표 자리: 음}]
  const A = [
    [38, [54, 57, 61], { 0: 78, 3: 76, 6: 73 }],
    [35, [54, 57, 62], { 2: 74 }],
    [43, [55, 59, 66], { 0: 71, 3: 74, 5: 78 }],
    [45, [55, 59, 64], { 2: 76 }],
  ];
  const A2 = [
    [38, [54, 57, 61], { 0: 81, 3: 78, 6: 76 }],
    [35, [54, 57, 62], { 2: 78, 6: 74 }],
    [43, [55, 59, 66], { 1: 71, 4: 74 }],
    [45, [55, 59, 64], {}],
  ];
  const B = [
    [40, [55, 59, 62], { 0: 79, 2: 78, 4: 74 }],
    [45, [55, 59, 64], { 3: 76 }],
    [42, [57, 61, 64], { 0: 78, 2: 76, 4: 73 }],
    [35, [54, 57, 62], { 3: 74 }],
  ];
  const BARS = [...A, ...A2, ...B, ...A2];

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const mallet = (tone, at, note, gain) => {
    tone({ freq: midi(note), at, dur: 0.3, type: 'triangle', gain, attack: 0.003 });
    tone({ freq: midi(note + 12), at, dur: 0.1, type: 'sine', gain: gain * 0.4, attack: 0.002 });
  };
  window.RoadSound = window.createGameAudio({
    storageKey: 'web-games.roadworks.sound',
    bgmLevel: 1,
    sfxLevel: 0.9,
    step: STEP,
    stepsPerLoop: BARS.length * 8,

    scheduleStep(index, at, tone, noise) {
      const [bass, chord, tune] = BARS[Math.floor(index / 8)], beat = index % 8;
      if (beat === 0 || beat === 5) tone({ freq: midi(bass), at, dur: beat ? STEP * 2.4 : STEP * 4, type: 'triangle', gain: beat ? 0.1 : 0.15, attack: 0.02 });
      // 화음은 엇박에 짧게. 길게 깔면 차가 막힌 화면이 더 답답하게 들린다.
      if (beat === 2 || beat === 6) chord.forEach((n, i) => tone({ freq: midi(n), at: at + i * 0.012, dur: STEP * 1.7, type: 'triangle', gain: 0.045, attack: 0.008 }));
      if (beat % 2 === 1) noise({ at, dur: 0.05, gain: 0.012, type: 'highpass', freq: 6500, q: 0.6 });
      if (beat === 4) noise({ at, dur: 0.09, gain: 0.03, type: 'bandpass', freq: 1700, q: 0.8 });
      if (tune[beat]) {
        tone({ freq: midi(tune[beat]), at, dur: 0.75, type: 'sine', gain: 0.075, attack: 0.006 });
        tone({ freq: midi(tune[beat] + 12), at, dur: 0.18, type: 'sine', gain: 0.018, attack: 0.003 });
      }
    },

    sfx: {
      grab(now, tone) { tone({ freq: midi(67), at: now, dur: 0.07, type: 'triangle', gain: 0.12, attack: 0.002 }); },
      place(now, tone, arg, noise) {
        noise({ at: now, dur: 0.12, gain: 0.3, type: 'lowpass', freq: 500, glide: 160, q: 0.8 });
        mallet(tone, now + 0.04, 62, 0.17); mallet(tone, now + 0.13, 69, 0.17);
      },
      light(now, tone) { mallet(tone, now, 74, 0.15); mallet(tone, now + 0.09, 81, 0.15); },
      remove(now, tone, arg, noise) {
        noise({ at: now, dur: 0.16, gain: 0.18, type: 'bandpass', freq: 1400, glide: 400, q: 0.9 });
        mallet(tone, now + 0.02, 64, 0.13); mallet(tone, now + 0.11, 57, 0.13);
      },
      bad(now, tone) {
        tone({ freq: 196, at: now, dur: 0.1, type: 'square', gain: 0.05, attack: 0.004 });
        tone({ freq: 165, at: now + 0.11, dur: 0.14, type: 'square', gain: 0.05, attack: 0.004 });
      },
      go(now, tone) { [62, 62, 69].forEach((n, i) => mallet(tone, now + i * 0.12, n, 0.16)); },
      step(now, tone) { [62, 66, 69].forEach((n, i) => mallet(tone, now + i * 0.1, n, 0.16)); },
      win(now, tone) {
        [62, 66, 69, 74, 78].forEach((n, i) => mallet(tone, now + i * 0.1, n, 0.17));
        for (const n of [62, 69, 74]) tone({ freq: midi(n), at: now + 0.5, dur: 1.1, type: 'sine', gain: 0.07, attack: 0.04 });
      },
      lose(now, tone) { [64, 60, 57].forEach((n, i) => mallet(tone, now + i * 0.16, n, 0.15)); },
    },
  });
})();
