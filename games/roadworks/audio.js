'use strict';

// 효과음만 여기서 정의한다. 컨텍스트·리미터·자동재생 처리는 ../../shared/audio.js.
//
// 공사장 소리다. 놓을 때는 다지는 소리에 짧은 음 둘, 미션이 풀리면 같은 음들이 위로 이어진다.
// 차 소리는 두지 않는다 — 백 대가 도는 화면이라 무엇을 붙여도 잡음이 된다.
(function () {
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const mallet = (tone, at, note, gain) => {
    tone({ freq: midi(note), at, dur: 0.3, type: 'triangle', gain, attack: 0.003 });
    tone({ freq: midi(note + 12), at, dur: 0.1, type: 'sine', gain: gain * 0.4, attack: 0.002 });
  };
  window.RoadSound = window.createGameAudio({
    storageKey: 'web-games.roadworks.sound',
    sfxLevel: 0.9,
    tracks: {},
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
