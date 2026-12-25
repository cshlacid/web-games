'use strict';

// 판을 만든다. 괴물을 아무렇게나 뿌리고, 풀이기가 보이는 것만으로 끝까지 두어 본 판만 낸다.
//
// 구워 두지 않는 것은 한 판을 두어 보는 데 PC에서 몇 ms뿐이고 가장 까다로운 층도 몇 번 안에
// 걸리기 때문이다(CLAUDE.md의 표). 씨앗 하나로 같은 판이 다시 나오므로 "같은 판 다시"는
// 씨앗만 들고 있으면 된다.
(function (root) {

const node = typeof module !== 'undefined' && module.exports;
const R = node ? require('./rules.js') : root.EyesBelowRules;
const S = node ? require('./solver.js') : root.EyesBelowSolver;
const Rooms = node ? require('./rooms.js') : root.EyesBelowRooms;
const { FLOORS } = node ? require('./floors.js') : root.EyesBelowFloors;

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
//
// blur는 숫자가 흐려
// 읽지 못하는 칸의 비율이고, herbs는 약초의 수다. 보이는 보스는 시작 칸
// 위쪽에 두 칸 폭으로 앉는다.
function scatter(floor, random) {
  const { w, h, room = 'open', clues, blur = 0, herbs = 0, apart, untold, counts, hp, ease, boss } = floor;
  const n = w * h;
  const walls = Rooms.walls(room, w, h);
  const start = (h >> 1) * w + (w >> 1);
  const kinds = Array.from({ length: n }, (_, i) => (walls[i] ? R.WALL
    : R.stripe(clues, i, w)));
  let lair = null;
  if (boss && boss.kind !== 'hidden') {
    const corner = (Math.floor(h / 4) - 1) * w + (w >> 1);
    lair = [corner, corner + 1, corner + w, corner + w + 1];
    for (const i of lair) { kinds[i] = R.LAIR; walls[i] = true; }
  }
  const draw = (pool, k) => {
    const j = k + Math.floor(random() * (pool.length - k));
    [pool[k], pool[j]] = [pool[j], pool[k]];
    return pool[k];
  };
  const keep = new Set([start, ...R.scope({ w, h, kinds }, start)]);
  const pool = [];
  for (let i = 0; i < n; i++) if (!walls[i] && !keep.has(i)) pool.push(i);
  const fogged = Math.round(pool.length * blur);
  for (let k = 0; k < fogged; k++) kinds[draw(pool, k)] = 'blur';

  const board = { w, h, levels: new Array(n).fill(0), kinds, start, hp, ease };
  if (apart) board.apart = true;
  if (untold) board.untold = true;
  if (boss) board.boss = lair ? { ...boss, at: lair } : { ...boss };
  if (boss && boss.kind === 'seal') board.boss.keeper = counts.length;
  let k = 0;
  counts.forEach((count, at) => {
    for (let c = 0; c < count; c++, k++) {
      let i = draw(pool, k);
      // 한 마리가 막는 자리는 많아야 아홉 칸이라, 한 레벨이 판의 아홉에 하나를 넘지 않으면 늘 자리가 있다.
      while (apart && R.around(board, i).some((j) => board.levels[j] === at + 1)) i = draw(pool, k);
      board.levels[i] = at + 1;
    }
  });
  if (boss && boss.kind === 'hidden') board.levels[draw(pool, k++)] = boss.level;
  for (let c = 0; c < herbs; c++, k++) kinds[draw(pool, k)] = 'herb';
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
root.EyesBelowGenerator = api;

})(typeof window !== 'undefined' ? window : globalThis);
