'use strict';

// 판을 만든다. 괴물을 아무렇게나 뿌리고, 풀이기가 보이는 것만으로 끝까지 두어 본 판만 낸다.
//
// 구워 두지 않는 것은 한 판을 두어 보는 데 PC에서 몇 ms뿐이고 가장 까다로운 층도 몇 번 안에
// 걸리기 때문이다(CLAUDE.md의 표). 씨앗 하나로 같은 판이 다시 나오므로 "같은 판 다시"는
// 씨앗만 들고 있으면 된다.
(function (root) {

const node = typeof module !== 'undefined' && module.exports;
const R = node ? require('./rules.js') : root.MineDungeonRules;
const S = node ? require('./solver.js') : root.MineDungeonSolver;
const FLOORS = node ? require('./floors.js') : root.MineDungeonFloors;

function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 거르지 않은 판. 시작 칸과 그 칸이 세는 자리는 비워 처음부터 읽을 숫자가 있게 한다.
function scatter(floor, random) {
  const { w, h, clues, counts, hp, ease } = floor;
  const n = w * h;
  const start = (h >> 1) * w + (w >> 1);
  const kinds = Array.from({ length: n }, (_, i) => clues[((i % w) + Math.floor(i / w)) % clues.length]);
  const board = { w, h, levels: new Array(n).fill(0), kinds, start, hp, ease };
  const keep = new Set([start, ...R.scope(board, start)]);
  const pool = [];
  for (let i = 0; i < n; i++) if (!keep.has(i)) pool.push(i);
  let k = 0;
  counts.forEach((count, at) => {
    for (let c = 0; c < count; c++, k++) {
      const j = k + Math.floor(random() * (pool.length - k));
      [pool[k], pool[j]] = [pool[j], pool[k]];
      board.levels[pool[k]] = at + 1;
    }
  });
  return board;
}

function make(index, seed) {
  const random = rng(seed);
  for (let tries = 1; ; tries++) {
    const board = scatter(FLOORS[index], random);
    if (S.playOut(board).won) return { board, seed, tries };
  }
}

const api = { make, scatter, rng, FLOORS };

if (node) module.exports = api;
root.MineDungeonGenerator = api;

})(typeof window !== 'undefined' ? window : globalThis);
