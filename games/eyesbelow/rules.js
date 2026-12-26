'use strict';

// 판과 싸움의 규칙. 화면을 모르고, 판을 만드는 일(generator.js)과 푸는 일(solver.js)도 모른다.
//
// **숫자는 아직 숨어 있는 괴물만 센다.** 잡은 괴물을 계속 세면 사람이 그만큼을 매번 빼며
// 읽어야 한다. '가장 센 놈' 층에서는 차이가 더 크다 — 센 놈을 잡는 순간 그다음 놈이 드러난다.
(function (root) {

// 단서 하나가 어느 칸을(shape) 어떻게(read) 읽는가.
//   sum: 레벨 합, max: 가장 높은 레벨, min: 가장 낮은 레벨, count: 마릿수, top2: 센 둘의 합
//   about: 레벨 합에서 1만큼 어긋난 값, none: 읽지 못한다
//
// **어느 것이든 0이면 세는 자리에 괴물이 없다는 뜻이어야 한다.** 그래야 0에서 저절로 열린다.
// '홀수 레벨의 수'나 '가장 센 놈과 약한 놈의 차이' 같은 것은 0이어도 괴물이 있을 수 있어 뺐다.
const CLUES = {
  sum: { shape: 'ring', read: 'sum' },
  max: { shape: 'ring', read: 'max' },
  cross: { shape: 'cross', read: 'sum' },
  count: { shape: 'ring', read: 'count' },
  diag: { shape: 'diag', read: 'sum' },
  min: { shape: 'ring', read: 'min' },
  blur: { shape: 'ring', read: 'none' },
  row: { shape: 'row', read: 'sum' },
  col: { shape: 'col', read: 'sum' },
  top2: { shape: 'ring', read: 'top2' },
  knight: { shape: 'knight', read: 'sum' },
  about: { shape: 'ring', read: 'about' },
  // 숫자 대신 약초가 돋은 빈 칸. 열어 두었다가 원할 때 한 번 먹는다.
  herb: { shape: 'ring', read: 'none' },
};

// 약초 하나가 채우는 체력
const HEAL = 3;

// 가장 높은 레벨. 후보를 적는 단추가 폰 폭에 한 줄로 들어가는 한계이기도 하다.
const TOP = 7;
// 보스까지 넣은 가장 높은 레벨. 후보를 비트로 드는 풀이기의 한계다.
const LIMIT = 24;

const RING = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
// 십자와 대각은 끝까지 가지 않고 두 칸씩이다. 끝까지 더하면 8×10에서 숫자가 서른을 넘어
// 손으로 나눠 볼 수 없고, 두 칸이면 둘레와 똑같이 여덟 칸이라 숫자의 크기가 비슷하다.
// 가로와 세로는 두 쪽뿐이라 네 칸씩 가야 여덟 칸이 된다.
const RAYS = {
  cross: { far: 2, ways: [[0, -1], [0, 1], [-1, 0], [1, 0]] },
  diag: { far: 2, ways: [[-1, -1], [1, -1], [-1, 1], [1, 1]] },
  row: { far: 4, ways: [[-1, 0], [1, 0]] },
  col: { far: 4, ways: [[0, -1], [0, 1]] },
};
// 체스의 나이트가 가는 자리. 건너뛰는 것이라 벽 너머도 센다.
const KNIGHT = [[-1, -2], [1, -2], [-2, -1], [2, -1], [-2, 1], [2, 1], [-1, 2], [1, 2]];

// 칸마다 세는 자리. 벽은 세지 않고, 십자와 대각은 벽 너머를 보지 못한다.
function look({ w, h, kinds }) {
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && !solid(kinds[y * w + x]);
  return kinds.map((kind, i) => {
    if (solid(kind)) return [];
    const x = i % w;
    const y = (i - x) / w;
    const { shape } = CLUES[kind];
    const out = [];
    if (!RAYS[shape]) {
      for (const [dx, dy] of shape === 'ring' ? RING : KNIGHT) if (inside(x + dx, y + dy)) out.push((y + dy) * w + x + dx);
    } else {
      for (const [dx, dy] of RAYS[shape].ways) {
        for (let far = 1; far <= RAYS[shape].far && inside(x + dx * far, y + dy * far); far++) {
          out.push((y + dy * far) * w + x + dx * far);
        }
      }
    }
    return out;
  });
}

// 벽의 자리. kinds에 단서 이름 대신 적는다.
const WALL = 'wall';
// 보이는 보스가 깔고 앉은 칸. 단서에게는 벽과 같다.
const LAIR = 'lair';
const solid = (kind) => kind === WALL || kind === LAIR;

// 판은 한 번 만들면 바뀌지 않으므로 판마다 한 번만 센다.
const looks = new WeakMap();
function scope(board, i) {
  if (!looks.has(board)) looks.set(board, look(board));
  return looks.get(board)[i];
}

// 둘레 여덟 칸. 단서와 상관없이 맞닿은 칸을 볼 때 쓴다.
const rings = new WeakMap();
function around(board, i) {
  if (!rings.has(board)) rings.set(board, look({ ...board, kinds: board.kinds.map((kind) => (solid(kind) ? WALL : 'sum')) }));
  return rings.get(board)[i];
}

// board: { w, h, levels, kinds, start, hp, ease, apart?, untold?, boss? }
//   levels[i]: 0이면 빈 칸, kinds[i]: 그 칸이 어떤 단서를 보여 주는지(CLUES의 이름) 또는 WALL
//   ease: 레벨업에 드는 경험치를 최대 체력에서 얼마나 깎아 주는가
//   apart: 같은 레벨끼리는 맞닿지 않는 판, untold: 남은 마릿수를 알려 주지 않는 판
//   boss: 보스가 있는 판. **보스를 쓰러뜨리면 칸이 남아 있어도 층을 지난다.**
//     { kind: 'hidden', level }              괴물처럼 숨어 있는, 그 판에서 가장 센 놈
//     { kind: 'seal', at, power, keeper }    처음부터 보인다. 레벨 keeper를 다 잡아야 싸울 수 있다
//     { kind: 'phase', at, powers, sets }    처음부터 보인다. 칠 때마다 단서가 sets의 다음 것으로 바뀐다
//
// **레벨업에 드는 경험치는 최대 체력에 묶고, 순서에 여유가 남게 깎는다.** 체력을 잃은 만큼
// 경험치를 얻는데 체력이 0이 되면 지므로 한 번 채운 체력으로 얻는 경험치는 최대 체력 - 1까지다.
// 1만 깎으면 체력을 1만 남기고 다 써야 레벨업에 닿아 잡는 순서가 하나로 굳는다. 2를 깎으면
// 채울 때마다 1을 흘려도 된다.
function start(board) {
  const state = {
    board,
    // 벽은 처음부터 연 칸으로 친다. 숨은 칸을 세는 자리마다 벽을 따로 거르지 않아도 된다.
    open: Uint8Array.from(board.kinds, (kind) => (solid(kind) ? 1 : 0)),
    hp: board.hp,
    max: board.hp,
    used: new Uint8Array(board.levels.length), // 먹은 약초
    hits: 0, // 보이는 보스를 친 수
    xp: 0,
    lost: false,
    won: false,
    stuck: false,
  };
  spread(state, [board.start]);
  settle(state);
  return state;
}

const readOf = (board, i) => (solid(board.kinds[i]) ? 'none' : CLUES[board.kinds[i]].read);

// 어림 숫자가 어느 쪽으로 어긋나는가. 칸마다 정해져 있어 괴물을 잡을 때마다 흔들리지 않는다.
const tilt = (i) => ((Math.imul(i + 1, 2654435761) >>> 16) & 1 ? 1 : -1);

// 칸이 보여 주는 숫자. 읽지 못하는 칸은 null이다 — 0과 섞이면 저절로 열려 버린다.
function clue(state, i) {
  const { board, open } = state;
  const read = readOf(board, i);
  if (read === 'none') return null;
  let value = 0;
  let second = 0;
  for (const j of scope(board, i)) {
    const lv = board.levels[j];
    if (open[j] || !lv) continue;
    if (read === 'sum' || read === 'about') value += lv;
    else if (read === 'count') value += 1;
    else if (read === 'max') value = Math.max(value, lv);
    else if (read === 'top2') [value, second] = lv > value ? [lv, value] : [value, Math.max(second, lv)];
    else value = value ? Math.min(value, lv) : lv;
  }
  // 어긋난 값이 0이 되면 빈 자리로 읽히므로 그때는 반대쪽으로 어긋난다.
  if (read === 'about' && value) return value + tilt(i) || value + 1;
  return value + second;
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
      if (!open[i] || clue(state, i) !== 0) continue;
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

const herbs = (state) => state.board.kinds.flatMap((kind, i) => (kind === 'herb' && state.open[i] && !state.used[i] ? [i] : []));

// 보이는 보스가 지금 어떤가. 보이는 보스가 없으면 null이다.
//   power: 싸우면 잃는 체력, seals: 남은 봉인
function lair(state) {
  const { boss, levels } = state.board;
  if (!boss || !boss.at) return null;
  if (boss.kind === 'phase') return { power: boss.powers[Math.min(state.hits, boss.powers.length - 1)], seals: 0 };
  let seals = 0;
  for (let i = 0; i < levels.length; i++) if (levels[i] === boss.keeper && !state.open[i]) seals += 1;
  return { power: boss.power, seals };
}

function canStrike(state) {
  if (state.lost || state.won) return false;
  const foe = lair(state);
  return Boolean(foe) && !foe.seals && bears(state, foe.power);
}

// 칠 때마다 단서만 바뀐 판. 벽과 약초는 그대로다. 단서의 자리를 판마다 한 번만 세므로 한 번 만든 것을 다시 쓴다.
const phases = new WeakMap();
function phaseOf(board, k) {
  if (!phases.has(board.levels)) phases.set(board.levels, []);
  const made = phases.get(board.levels);
  const set = board.boss.sets[k];
  made[k] = made[k] || { ...board, kinds: board.kinds.map((kind, i) => (solid(kind) || kind === 'herb' ? kind : stripe(set, i, board.w))) };
  return made[k];
}

// 단서가 여럿이면 비스듬한 줄무늬로 번갈아 놓는다(둘이면 체크무늬가 된다).
const stripe = (set, i, w) => set[((i % w) + Math.floor(i / w)) % set.length];

// 보이는 보스를 친다. 이기거나, 단서가 바뀌고 새 숫자가 0인 자리가 저절로 열린다.
function strike(state) {
  if (!canStrike(state)) return null;
  const { boss } = state.board;
  const { power } = lair(state);
  state.hp -= power;
  state.xp += power;
  state.hits += 1;
  if (boss.kind === 'seal' || state.hits === boss.powers.length) {
    state.won = true;
    return { power, opened: [] };
  }
  state.board = phaseOf(state.board, state.hits);
  const opened = spread(state, []);
  settle(state);
  return { power, opened };
}

// 남은 괴물이 모두 지금 체력으로 못 버틸 만큼 세고 레벨업도 할 수 없으면 더 둘 수가 없다. 알려 주지
// 않으면 질 것이 뻔한 칸을 눌러야만 끝난다.
function settle(state) {
  const rest = hidden(state);
  if (!rest.length && !lair(state)) { state.won = true; return; }
  if (canLevel(state) || canStrike(state) || (state.hp < state.max && herbs(state).length)) return;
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
  const { boss } = state.board;
  if (boss && boss.kind === 'hidden' && level === boss.level) {
    state.open[i] = 1;
    state.won = true;
    return { level, opened: [i], died: false };
  }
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

// 열어 둔 약초를 먹는다. 체력이 가득하면 먹지 않는다.
function eat(state, i) {
  if (state.lost || state.won || state.hp >= state.max || !herbs(state).includes(i)) return false;
  state.used[i] = 1;
  state.hp = Math.min(state.max, state.hp + HEAL);
  settle(state);
  return true;
}

// 레벨마다 아직 숨은 마릿수. 자리 0은 숨은 빈 칸의 수다. 화면에도 그대로 보여 주므로
// 사람도 아는 정보다(untold인 판만 빼고 — 거기서는 풀이기도 이것을 보면 안 된다).
function tally(state) {
  const out = new Array(LIMIT + 1).fill(0);
  for (const i of hidden(state)) out[state.board.levels[i]] += 1;
  return out;
}

const api = { CLUES, TOP, LIMIT, HEAL, WALL, LAIR, solid, stripe, lair, canStrike, strike, start, readOf, scope, around, clue, openCell, levelUp, herbs, eat, canLevel, need, bears, tally, hidden };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.EyesBelowRules = api;

})(typeof window !== 'undefined' ? window : globalThis);
