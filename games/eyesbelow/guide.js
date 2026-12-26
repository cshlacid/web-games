'use strict';

// 안내의 자료와 셈. 처음 시작할 때의 연습 판과, 층마다 처음 나오는 것의 목록이 여기 있다. 화면은
// guide-view.js, 문구는 사전에 있다(`md.tour.*`, `md.guide.*`).
//
// **무엇이 어느 층에서 처음 나오는지는 적어 두지 않고 층의 자료에서 읽는다.** 적어 두면 층을 고칠
// 때마다 어긋난다.
(function (root) {

const node = typeof module !== 'undefined' && module.exports;
const R = node ? require('./rules.js') : root.EyesBelowRules;
const S = node ? require('./solver.js') : root.EyesBelowSolver;
const Rooms = node ? require('./rooms.js') : root.EyesBelowRooms;
const { FLOORS, openZones } = node ? require('./floors.js') : root.EyesBelowFloors;

// --- 처음 나오는 것 ---

// 레벨 1과 2는 연습 판에서 직접 잡아 본다.
const FIRST_FOE = 3;

// 단서 말고 그 층에 따로 걸리는 것
const BOSSES = { hidden: 'bossHidden', seal: 'bossSeal', phase: 'bossPhase' };
const traitsOf = ({ apart, untold, herbs, boss }) => [boss && BOSSES[boss.kind], apart && 'apart', untold && 'untold', herbs && 'herb'].filter(Boolean);

// 그 층에 있는 것. 한 층에 새것이 여럿이면 이 차례로 보여 준다.
function itemsOf(floor) {
  const { w, h, room = 'open', clues, blur, counts } = FLOORS[floor];
  const items = [...traitsOf(FLOORS[floor]), ...clues];
  if (Rooms.walls(room, w, h).some(Boolean)) items.push('wall');
  if (blur) items.push('blur');
  if (clues.length > 1) items.push('mix');
  if (clues.length > 2) items.push('many');
  for (let level = FIRST_FOE; level <= counts.length; level++) items.push(`foe${level}`);
  return items;
}

// 층이 아니라 화면이나 기록에 달린 것. 화면보다 긴 판, 잠긴 구역, 힌트가 적는 후보
const EXTRA = ['tall', 'gate', 'range'];

const firstFloor = new Map();
FLOORS.forEach((_, k) => itemsOf(k).forEach((id) => { if (!firstFloor.has(id)) firstFloor.set(id, k); }));
const ITEMS = [...firstFloor.keys(), ...EXTRA];

// 층에 들어설 때 새로 보여 줄 것
function due(floor, seen, { done = [], tall = false } = {}) {
  const items = itemsOf(floor);
  if (tall) items.push('tall');
  if (done.length && openZones(done) === 1) items.push('gate');
  return items.filter((id) => !seen.has(id));
}

// 안내가 생기기 전부터 하던 사람이 이미 만난 것. played는 지난 층과 두던 층이다.
function known(played, { done = [], hints = 0 } = {}) {
  // 보스는 안내보다 늦게 들어왔다. 그 층을 지난 사람도 아직 만난 적이 없다.
  const seen = new Set(played.flatMap(itemsOf).filter((id) => !id.startsWith('boss')));
  // 열 줄부터는 폰에서 판이 화면보다 길다.
  if (played.some((floor) => FLOORS[floor].h > 9)) seen.add('tall');
  if (openZones(done) > 1) seen.add('gate');
  if (hints) seen.add('range');
  return seen;
}

// --- 보기 그림 ---
//
// 숫자를 적어 두지 않고 규칙으로 센다. 그림이 규칙과 어긋날 수 없다.
//   open: { 칸: 단서 }, foes: { 칸: 레벨 }
const EXAMPLES = {
  sum: { w: 3, h: 3, open: { 4: 'sum' }, foes: { 0: 1, 5: 2 } },
  max: { w: 3, h: 3, open: { 4: 'max' }, foes: { 0: 1, 5: 3 } },
  min: { w: 3, h: 3, open: { 4: 'min' }, foes: { 2: 5, 3: 2 } },
  count: { w: 3, h: 3, open: { 4: 'count' }, foes: { 1: 4, 6: 1 } },
  cross: { w: 5, h: 5, open: { 12: 'cross' }, foes: { 2: 2, 13: 1, 16: 4 } },
  diag: { w: 5, h: 5, open: { 12: 'diag' }, foes: { 0: 3, 8: 1, 11: 4 } },
  wall: { w: 3, h: 3, open: { 4: 'sum' }, foes: { 3: 2, 8: 1 }, walls: [1, 2, 6] },
  blur: { w: 3, h: 3, open: { 3: 'sum', 4: 'blur' }, foes: { 0: 2 } },
  mix: { w: 5, h: 3, open: { 6: 'sum', 8: 'max' }, foes: { 2: 2, 12: 3 } },
  row: { w: 7, h: 3, open: { 10: 'row' }, foes: { 7: 2, 12: 1, 3: 4 } },
  col: { w: 3, h: 7, open: { 10: 'col' }, foes: { 1: 2, 16: 1, 9: 4 } },
  top2: { w: 3, h: 3, open: { 4: 'top2' }, foes: { 0: 1, 2: 3, 7: 4 } },
  knight: { w: 5, h: 5, open: { 12: 'knight' }, foes: { 1: 2, 19: 3, 7: 4 } },
  about: { w: 3, h: 3, open: { 4: 'about' }, foes: { 0: 1, 5: 3 } },
  many: { w: 7, h: 3, open: { 8: 'sum', 10: 'max', 12: 'cross' }, foes: { 2: 1, 9: 2, 11: 3 } },
};

// 칸마다 { open, kind, value, level, wall, counted }와, 첫 숫자가 센 레벨들
function example(id) {
  const { w, h, open, foes, walls = [] } = EXAMPLES[id];
  const n = w * h;
  const at = Object.keys(open).map(Number);
  const board = {
    w, h,
    levels: Array.from({ length: n }, (_, i) => foes[i] || 0),
    kinds: Array.from({ length: n }, (_, i) => (walls.includes(i) ? R.WALL : open[i] || 'sum')),
  };
  const state = { board, open: Uint8Array.from(board.kinds, (kind, i) => (kind === R.WALL || i in open ? 1 : 0)) };
  const counted = new Set(at.flatMap((i) => R.scope(board, i)));
  const values = at.map((i) => R.clue(state, i));
  return {
    w, h, values,
    levels: R.scope(board, at[0]).map((i) => board.levels[i]).filter(Boolean),
    cells: board.levels.map((level, i) => ({
      wall: board.kinds[i] === R.WALL, open: i in open, kind: open[i], level,
      value: i in open ? R.clue(state, i) : 0, counted: counted.has(i),
    })),
  };
}

// --- 연습 판 ---
//
// 1 . . . . . 2    서로 떨어져 있어 어느 숫자든 둘레에 닫힌 칸이 하나뿐이다. 1과 2를 잡으면
// . . . . . . .    체력 5가 2로 줄고 경험치 3이 딱 차서, 레벨업하지 않으면 마지막 레벨 3을 못
// . . . . . . .    버틴다. 레벨업이 왜 있는지가 여기서 드러난다.
// . . . 3 . . .
const PRACTICE = { w: 7, h: 4, clues: ['sum'], counts: [1, 1, 1], hp: 5, ease: 2 };
const practiceBoard = () => ({
  w: 7, h: 4, start: 10, hp: 5, ease: 2,
  levels: Array.from({ length: 28 }, (_, i) => ({ 0: 1, 6: 2, 24: 3 }[i] || 0)),
  kinds: new Array(28).fill('sum'),
});

const OPEN = 'open';

// 걸음마다 빛낼 곳(at)과, 해 볼 일이 있으면 그것이 되었는지(met). met이 없으면 "다음"으로 넘긴다.
//   at: 'board' 'modes' 'gauges' 'level' 'hint' 'zone', { cell }, { mode }
const STEPS = [
  { id: 'number', at: [{ cell: 8 }, { cell: 0 }] },
  { id: 'notes', at: ['modes'] },
  { id: 'pick', at: [{ mode: 1 }], met: ({ mode }) => mode === 1 },
  { id: 'write', at: [{ cell: 0 }], met: ({ marks }) => marks[0] === S.bit(1) },
  { id: 'back', at: [{ mode: OPEN }], met: ({ mode }) => mode === OPEN },
  { id: 'fight', at: [{ cell: 0 }], met: ({ state }) => state.open[0] === 1 },
  { id: 'gauges', at: ['gauges'] },
  { id: 'second', at: [{ cell: 6 }], met: ({ state }) => state.open[6] === 1 },
  { id: 'level', at: ['level'], met: ({ state }) => state.max === 6 },
  { id: 'last', at: [{ cell: 24 }], met: ({ state }) => state.won },
  { id: 'end', at: ['hint', 'zone'] },
];

const api = { ITEMS, itemsOf, traitsOf, BOSSES, firstFloor, due, known, EXAMPLES, example, PRACTICE, practiceBoard, STEPS, OPEN };

if (node) module.exports = api;
root.EyesBelowGuide = api;

})(typeof window !== 'undefined' ? window : globalThis);
