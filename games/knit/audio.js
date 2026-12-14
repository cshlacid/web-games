'use strict';

// 곡과 효과음만 여기서 정의한다. 컨텍스트·리미터·자동재생 처리는 ../../shared/audio.js.
// 다른 게임들이 화음이나 선율로 성격을 내는 것과 달리 이쪽은 **박을 뜨개바늘
// 소리가 맡는다.** 짧은 잡음 두 개를 높이만 달리해 딸깍·딸깍 번갈아 치고, 그 위에
// 오르골 같은 높은 음을 드문드문 얹는다. 코가 떠지는 효과음도 같은 잡음이라
// 곡과 판의 소리가 한 방 안에서 나는 것처럼 들린다.
(function () {
  const BPM = 76;
  const STEP = 60 / BPM / 2;
  const STEPS_PER_BAR = 8;
  const BARS = 4;

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

  // F장조 I–vi–IV–V. 판을 오래 들여다보는 게임이라 어디로도 쏠리지 않는 진행을 쓴다.
  const BARS_PLAN = [
    { root: 41, chord: [53, 57, 60], bell: [77, null, 72, null, 74, null, 72, null] },
    { root: 38, chord: [50, 57, 62], bell: [74, null, null, 69, 72, null, null, null] },
    { root: 46, chord: [58, 62, 65], bell: [70, null, 74, null, 77, null, 74, null] },
    { root: 48, chord: [55, 60, 64], bell: [72, null, null, 67, 76, null, null, null] },
  ];

  window.KnitSound = window.createGameAudio({
    storageKey: 'web-games.knit.sound',
    bgmLevel: 0.8,
    sfxLevel: 0.8,
    step: STEP,
    stepsPerLoop: BARS * STEPS_PER_BAR,

    scheduleStep(index, at, tone, noise) {
      const bar = Math.floor(index / STEPS_PER_BAR) % BARS;
      const beat = index % STEPS_PER_BAR;
      const plan = BARS_PLAN[bar];

      if (beat === 0) {
        tone({ freq: midi(plan.root), at, dur: STEP * STEPS_PER_BAR, type: 'sine', gain: 0.12, attack: 0.3 });
        for (const note of plan.chord) {
          tone({ freq: midi(note), at, dur: STEP * STEPS_PER_BAR * 0.9, type: 'triangle', gain: 0.045, attack: 0.4 });
        }
      }

      // 바늘 두 개가 번갈아 부딪는 소리. 짝수 박과 홀수 박의 높이를 달리 둔다.
      noise({ at, dur: 0.03, gain: beat % 2 ? 0.05 : 0.07, type: 'bandpass', freq: beat % 2 ? 5200 : 3800, q: 6 });

      const note = plan.bell[beat];
      if (note) {
        tone({ freq: midi(note + 12), at, dur: 0.9, type: 'sine', gain: 0.06, attack: 0.004 });
        tone({ freq: midi(note + 24), at, dur: 0.35, type: 'sine', gain: 0.018, attack: 0.004 });
      }
    },

    sfx: {
      // 실타래를 대기 자리에 올릴 때. 짧게 올라가는 두 음.
      pick(now, tone) {
        tone({ freq: midi(72), at: now, dur: 0.12, type: 'triangle', gain: 0.16, attack: 0.004 });
        tone({ freq: midi(79), at: now + 0.05, dur: 0.16, type: 'triangle', gain: 0.12, attack: 0.004 });
      },
      // 코 하나가 떠질 때. 곡의 바늘 소리와 같은 결이다.
      knit(now, tone, arg, noise) {
        noise({ at: now, dur: 0.025, gain: 0.07, type: 'bandpass', freq: 4400 + Math.random() * 900, q: 5 });
      },
      // 실타래 하나를 다 쓰고 자리를 비울 때.
      done(now, tone) {
        tone({ freq: midi(84), at: now, dur: 0.3, type: 'sine', gain: 0.14, attack: 0.004 });
        tone({ freq: midi(91), at: now + 0.06, dur: 0.35, type: 'sine', gain: 0.09, attack: 0.004 });
      },
      // 대기 자리가 꽉 차서 못 올릴 때.
      full(now, tone) {
        tone({ freq: midi(57), at: now, dur: 0.16, type: 'triangle', gain: 0.16 });
        tone({ freq: midi(58), at: now, dur: 0.16, type: 'triangle', gain: 0.12 });
      },
      // 실이 엉켜 끝날 때. 내려앉는 세 음.
      jam(now, tone) {
        [64, 60, 55].forEach((n, i) => {
          tone({ freq: midi(n), at: now + i * 0.14, dur: 0.4, type: 'triangle', gain: 0.17 });
        });
      },
      win(now, tone) {
        [65, 69, 72, 77, 81, 84].forEach((n, i) => {
          tone({ freq: midi(n), at: now + i * 0.09, dur: 0.7, type: 'sine', gain: 0.22 });
        });
      },
      click(now, tone) {
        tone({ freq: 520, glide: 660, at: now, dur: 0.09, type: 'sine', gain: 0.18 });
      },
    },
  });
})();
