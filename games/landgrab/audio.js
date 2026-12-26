'use strict';

// 효과음만 여기서 정의한다. 컨텍스트·리미터·자동재생 처리는 ../../shared/audio.js.
//
// 분필과 돌멩이가 부딪히는 소리에 실로폰 같은 음을 얹었다. 긋는 소리는 판 내내 이어지므로
// 가장 작게 두고, 위험과 맞은 소리가 그 위로 들리게 한다. 곡은 없다.
(function () {
  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  // 어떤 순서로 이어져도 부딪히지 않게 다섯 음만 쓴다.
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

  function bar(tone, at, note, gain) {
    tone({ freq: midi(note), at, dur: 0.34, type: 'triangle', gain, attack: 0.003 });
    tone({ freq: midi(note + 24), at, dur: 0.07, type: 'sine', gain: gain * 0.35, attack: 0.002 });
  }

  window.LandSound = window.createGameAudio({
    storageKey: 'web-games.landgrab.sound',
    sfxLevel: 0.9,
    tracks: {},

    sfx: {
      // 선이 길어질수록 조금씩 높아져, 보지 않아도 욕심낸 만큼이 들린다.
      draw(now, tone, length, noise) {
        const lift = Math.min(length, 60) / 60;
        noise({ at: now, dur: 0.05, gain: 0.17, type: 'bandpass', freq: 2300 + lift * 1900, q: 1.6 });
      },
      rewind(now, tone, arg, noise) {
        noise({ at: now, dur: 0.05, gain: 0.17, type: 'bandpass', freq: 1200, q: 1.6 });
      },
      edge(now, tone, arg, noise) {
        noise({ at: now, dur: 0.04, gain: 0.09, type: 'lowpass', freq: 900, q: 0.8 });
        tone({ freq: 294, at: now, dur: 0.06, type: 'sine', gain: 0.07, attack: 0.003 });
      },
      // 넓게 얻을수록 음이 많고, 판이 찰수록 높은 데서 시작한다.
      claim(now, tone, { share, done }, noise) {
        noise({ at: now, dur: 0.12, gain: 0.12, type: 'lowpass', freq: 700, q: 0.8 });
        const count = 2 + Math.min(4, Math.floor(share / 7));
        const from = Math.min(4, Math.floor(done * 5));
        for (let i = 0; i < count; i++) bar(tone, now + i * 0.065, 60 + SCALE[from + i], 0.15);
      },
      caught(now, tone, arg, noise) {
        const at = now + 0.12;
        noise({ at, dur: 0.07, gain: 0.12, type: 'bandpass', freq: 1500, glide: 500, q: 1 });
        tone({ freq: 260, glide: 1040, at, dur: 0.16, type: 'square', gain: 0.05, attack: 0.004 });
        bar(tone, at + 0.14, 84, 0.15);
      },
      danger(now, tone) {
        tone({ freq: 175, at: now, dur: 0.09, type: 'triangle', gain: 0.16, attack: 0.004 });
        tone({ freq: 165, at: now + 0.12, dur: 0.11, type: 'triangle', gain: 0.13, attack: 0.004 });
      },
      hit(now, tone, arg, noise) {
        noise({ at: now, dur: 0.22, gain: 0.26, type: 'lowpass', freq: 2200, glide: 250, q: 0.8 });
        tone({ freq: 330, glide: 82, at: now, dur: 0.34, type: 'square', gain: 0.09, attack: 0.003 });
      },
      // 사진이 선명해지는 1초에 맞춘다.
      win(now, tone, arg, noise) {
        [60, 64, 67, 72, 76, 79].forEach((note, i) => bar(tone, now + i * 0.1, note, 0.15));
        for (const note of [72, 76, 79, 84]) tone({ freq: midi(note), at: now + 0.65, dur: 1.3, type: 'sine', gain: 0.07, attack: 0.05 });
        noise({ at: now + 0.6, dur: 0.9, gain: 0.02, attack: 0.3, type: 'highpass', freq: 5000, q: 0.7 });
      },
      lose(now, tone) {
        [57, 53, 50, 45].forEach((note, i) => {
          tone({ freq: midi(note), at: now + 0.25 + i * 0.17, dur: 0.42, type: 'triangle', gain: 0.15, attack: 0.006 });
        });
      },
      click(now, tone) {
        tone({ freq: 620, at: now, dur: 0.05, type: 'sine', gain: 0.09, attack: 0.004 });
      },
    },
  });
})();
