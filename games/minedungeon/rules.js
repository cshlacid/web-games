'use strict';

// 판과 싸움의 규칙. 화면을 모르고, 판을 만드는 일(generator.js)과 푸는 일(solver.js)도 모른다.
//
// **숫자는 아직 숨어 있는 괴물만 센다.** 잡은 괴물을 계속 세면 사람이 그만큼을 매번 빼며
// 읽어야 한다. '가장 센 놈' 층에서는 차이가 더 크다 — 센 놈을 잡는 순간 그다음 놈이 드러난다.
(function (root) {

// 단서 하나가 어느 칸을(shape) 어떻게(read) 읽는가.
//   sum: 레벨 합, max: 가장 높은 레벨, count: 마릿수
const CLUES = {
  sum: { shape: 'ring', read: 'sum' },
  max: { shape: 'ring', read: 'max' },
  cross: { shape: 'cross', read: 'sum' },
  count: { shape: 'ring', read: 'count' },
};

// 가장 높은 레벨. 후보를 적는 단추가 폰 폭에 한 줄로 들어가는 한계이기도 하다.
const TOP = 7;

const RING = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
// 십자는 줄 끝까지 가지 않고 두 칸씩이다. 끝까지 더하면 8×10에서 숫자가 서른을 넘어
// 손으로 나눠 볼 수 없고, 두 칸이면 둘레와 똑같이 여덟 칸이라 숫자의 크기가 비슷하다.
const CROSS = [[0, -1], [0, -2], [0, 1], [0, 2], [-1, 0], [-2, 0], [1, 0], [2, 0]];

function reach(w, h, shape) {
  const steps = shape === 'cross' ? CROSS : RING;
  return Array.from({ length: w * h }, (_, i) => {
    const x = i % w;
    const y = (i - x) / w;
    const out = [];
    for (const [dx, dy] of steps) {
      const a = x + dx;
      const b = y + dy;
      if (a >= 0 && b >= 0 && a < w && b < h) out.push(b * w + a);
    }
    return out;
  });
}

const reachCache = new Map();
function reachOf(w, h, shape) {
  const key = `${w}x${h}${shape}`;
  if (!reachCache.has(key)) reachCache.set(key, reach(w, h, shape));
  return reachCache.get(key);
}

// board: { w, h, levels, kinds, start, hp, ease }
//   levels[i]: 0이면 빈 칸, kinds[i]: 그 칸이 어떤 단서를 보여 주는지(CLUES의 이름)
//   ease: 레벨업에 드는 경험치를 최대 체력에서 얼마나 깎아 주는가
//
// **레벨업에 드는 경험치는 최대 체력에 묶고, 순서에 여유가 남게 깎는다.** 체력을 잃은 만큼
// 경험치를 얻는데 체력이 0이 되면 지므로 한 번 채운 체력으로 얻는 경험치는 최대 체력 - 1까지다.
// 1만 깎으면 체력을 1만 남기고 다 써야 레벨업에 닿아 잡는 순서가 하나로 굳는다. 2를 깎으면
// 채울 때마다 1을 흘려도 된다.
function start(board) {
  const n = board.w * board.h;
  const state = {
    board,
    open: new Uint8Array(n),
    hp: board.hp,
    max: board.hp,
    xp: 0,
    lost: false,
    won: false,
    stuck: false,
  };
  spread(state, [board.start]);
  settle(state);
  return state;
}

function scope(board, i) {
  return reachOf(board.w, board.h, CLUES[board.kinds[i]].shape)[i];
}

function clue(state, i) {
  const { board, open } = state;
  const read = CLUES[board.kinds[i]].read;
  let value = 0;
  for (const j of scope(board, i)) {
    const lv = board.levels[j];
    if (open[j] || !lv) continue;
    if (read === 'sum') value += lv;
    else if (read === 'count') value += 1;
    else if (lv > value) value = lv;
  }
  return value;
}

// 숫자가 0이 된 칸은 세는 자리가 모두 비었다는 뜻이라 저절로 연다. 괴물을 잡아 0이 된
// 칸도 마찬가지다 — 사람이 하나하나 눌러야 하면 판단 없는 손일만 늘어난다.
function spread(state, cells) {
  const { board, open } = state;
  const opened = [];
  const queue = cells.slice();
  const show = (i) => { if (!open[i]) { open[i] = 1; opened.push(i); } };
  queue.forEach(show);
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < open.length; i++) {
      if (!open[i] || clue(state, i)) continue;
      for (const j of scope(board, i)) if (!open[j]) { show(j); changed = true; }
    }
  }
  return opened;
}

function hidden(state) {
  const out = [];
  for (let i = 0; i < state.open.length; i++) if (!state.open[i]) out.push(i);
  return out;
}

const need = (state) => state.max - state.board.ease;
// 이 레벨과 싸우고도 서 있는가. 체력이 0이 되면 진다.
const bears = (state, level) => level < state.hp;
const canLevel = (state) => !state.lost && !state.won && state.xp >= need(state);

// 남은 괴물이 모두 지금 체력으로 못 버틸 만큼 세고 레벨업도 할 수 없으면 더 둘 수가 없다. 알려 주지
// 않으면 질 것이 뻔한 칸을 눌러야만 끝난다.
function settle(state) {
  const rest = hidden(state);
  if (!rest.length) { state.won = true; return; }
  if (canLevel(state)) return;
  if (rest.every((i) => !bears(state, state.board.levels[i]))) {
    state.stuck = true;
    state.lost = true;
  }
}

// 칸을 연다. 무슨 일이 있었는지를 돌려주고, 이미 연 칸이면 null.
function openCell(state, i) {
  if (state.lost || state.won || state.open[i]) return null;
  const level = state.board.levels[i];
  if (!bears(state, level)) {
    state.open[i] = 1;
    state.hp = 0;
    state.lost = true;
    return { level, opened: [i], died: true };
  }
  state.hp -= level;
  state.xp += level;
  const opened = spread(state, [i]);
  settle(state);
  return { level, opened, died: false };
}

function levelUp(state) {
  if (!canLevel(state)) return false;
  state.xp -= need(state);
  state.max += 1;
  state.hp = state.max;
  settle(state);
  return true;
}

// 레벨마다 아직 숨은 마릿수. 자리 0은 숨은 빈 칸의 수다. 화면에도 그대로 보여 주므로
// 사람도 아는 정보다.
function tally(state) {
  const out = new Array(TOP + 1).fill(0);
  for (const i of hidden(state)) out[state.board.levels[i]] += 1;
  return out;
}

const api = { CLUES, TOP, start, scope, clue, openCell, levelUp, canLevel, need, bears, tally, hidden };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.MineDungeonRules = api;

})(typeof window !== 'undefined' ? window : globalThis);
