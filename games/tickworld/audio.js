'use strict';

// 곡과 효과음만 여기서 정의한다. 컨텍스트·리미터·자동재생 처리는 ../../shared/audio.js.
//
// 박마다 나무 딱따기 소리를 아주 작게 둔다 — 시계 초침처럼 들리게 해서, 시간이 흐른다는
// 규칙을 귀로도 느끼게 하려는 것이다. 그 위에 느린 5음 아르페지오를 얹는다.
(function () {
  const BPM = 100;
  const STEP = 60 / BPM / 2;

  const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
  const CHORDS = [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]];
  const ARP = [0, 1, 2, 1, 2, 0, 1, -1];

  window.TickWorldSound = window.createGameAudio({
    storageKey: 'web-games.tickworld.sound',
    bgmLevel: 0.5,
    sfxLevel: 0.85,
    step: STEP,
    stepsPerLoop: CHORDS.length * 16,

    scheduleStep(index, at, tone) {
      const bar = Math.floor(index / 16) % CHORDS.length;
      const s = index % 16;
      const chord = CHORDS[bar];
      if (s % 2 === 0) tone({ freq: s % 4 === 0 ? 1800 : 1400, at, dur: 0.025, type: 'triangle', gain: 0.025, attack: 0.001 });
      if (s === 0) tone({ freq: midi(chord[0] - 12), at, dur: STEP * 14, type: 'sine', gain: 0.07, attack: 0.08 });
      const n = ARP[s % 8];
      if (s % 2 === 0 && n >= 0) tone({ freq: midi(chord[n] + 12), at, dur: STEP * 3, type: 'triangle', gain: 0.03, attack: 0.01 });
    },

    sfx: {
      step(now, tone) { tone({ freq: 260, at: now, dur: 0.03, type: 'triangle', gain: 0.035, attack: 0.002 }); },
      cast(now, tone) { tone({ freq: 660, at: now, dur: 0.12, type: 'sine', gain: 0.05, attack: 0.01 }); },
      charge(now, tone) {
        tone({ freq: 440, at: now, dur: 0.25, type: 'sine', gain: 0.05, attack: 0.05 });
        tone({ freq: 660, at: now + 0.08, dur: 0.25, type: 'sine', gain: 0.04, attack: 0.05 });
      },
      hit(now, tone) { tone({ freq: 520, at: now, dur: 0.07, type: 'square', gain: 0.05, attack: 0.002 }); },
      hurt(now, tone) { tone({ freq: 140, at: now, dur: 0.2, type: 'square', gain: 0.07, attack: 0.003 }); },
      miss(now, tone) { tone({ freq: 900, at: now, dur: 0.06, type: 'sine', gain: 0.04, attack: 0.002 }); tone({ freq: 700, at: now + 0.05, dur: 0.06, type: 'sine', gain: 0.03, attack: 0.002 }); },
      kill(now, tone) {
        tone({ freq: 660, at: now, dur: 0.08, type: 'sine', gain: 0.09, attack: 0.003 });
        tone({ freq: 990, at: now + 0.06, dur: 0.12, type: 'sine', gain: 0.07, attack: 0.003 });
      },
      level(now, tone) {
        [60, 64, 67, 72].forEach((n, i) => tone({ freq: midi(n + 12), at: now + i * 0.08, dur: 0.5, type: 'sine', gain: 0.1, attack: 0.006 }));
      },
      death(now, tone) {
        [64, 60, 57, 52].forEach((n, i) => tone({ freq: midi(n), at: now + i * 0.18, dur: 0.5, type: 'triangle', gain: 0.1, attack: 0.01 }));
      },
      rest(now, tone) {
        [67, 72, 76].forEach((n, i) => tone({ freq: midi(n), at: now + i * 0.1, dur: 0.6, type: 'sine', gain: 0.07, attack: 0.02 }));
      },
      ready(now, tone) { tone({ freq: 1320, at: now, dur: 0.04, type: 'sine', gain: 0.04, attack: 0.002 }); },
      spotted(now, tone) { tone({ freq: 330, at: now, dur: 0.12, type: 'sawtooth', gain: 0.03, attack: 0.005 }); },
      click(now, tone) { tone({ freq: 620, at: now, dur: 0.05, type: 'sine', gain: 0.09, attack: 0.004 }); },
      nope(now, tone) { tone({ freq: 180, at: now, dur: 0.08, type: 'square', gain: 0.04, attack: 0.003 }); },
    },
  });
})();
