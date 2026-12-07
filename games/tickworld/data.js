'use strict';

// 수치와 자료. 규칙은 sim.js, 땅을 읽는 법은 world.js, 땅 자체는 bake.js가 구운 chunks/에 있다.
(function () {

// 청크 한 변. 화면이 11×13칸이고 미리 불러오는 거리가 20칸이라, 32면 대개 네 장만 들고 있다.
const WORLD = { chunkSize: 32, cols: 3, rows: 3 };

// 마을 그림. 'I'가 여관 문이고, 그 바로 아래가 되살아나는 자리다.
// ','·';'·'I'·'G'가 안전지대라 적이 들어오지 못하고 그 위의 사람을 치지 못한다.
const VILLAGE_MAP = [
  '########G########',
  '#,,,,,,,;,,,,,,,#',
  '#,HHHH,,;,,HHHH,#',
  '#,HHHH,,;,,HHHH,#',
  '#,HHIH,,;,,HHHH,#',
  '#,,,;,,,;,,,,,,,#',
  '#,,,;,,,;,,,,,,,#',
  'G;;;;;;;;;;;;;;;G',
  '#,,,,,,,;,,,,,,,#',
  '#,HHH,,,;,,,HHH,#',
  '#,HHH,,,;,,,HHH,#',
  '#,,,,,,,;,,,,,,,#',
  '#,,,,,,,;,,,,,,,#',
  '########G########',
];

function village(id, x0, y0) {
  let inn = null;
  VILLAGE_MAP.forEach((row, y) => { const x = row.indexOf('I'); if (x >= 0) inn = { x: x0 + x, y: y0 + y }; });
  return {
    id, x0, y0,
    x1: x0 + VILLAGE_MAP[0].length - 1,
    y1: y0 + VILLAGE_MAP.length - 1,
    inn,
    respawn: { x: inn.x, y: inn.y + 1 },
  };
}

const VILLAGES = [village('tickton', 40, 41)];

// 이동은 SRPG처럼 한 차례에 이동력(move)만큼의 칸 중 하나로 가고, 그것으로 그 차례를 쓴다.
// 기술의 pre(준비)·post(회복)는 행동력 10일 때의 틱이다. 둘을 맞바꾸는 것이 규칙이다 —
// 준비가 길면 회복이 짧고(마법), 회복이 길면 준비가 짧다(강타). 준비 중에 대상이 범위를
// 벗어나면 빗나가므로, 준비가 긴 기술일수록 쓰는 때를 골라야 한다.
const MOVE = 10;

const SKILLS = {
  slash: { range: 1, pre: 2, post: 8, mult: 1 },
  smash: { range: 1, pre: 3, post: 17, mult: 2.2 },
  whirl: { range: 0, area: 1, pre: 6, post: 12, mult: 1 },
  staff: { range: 1, pre: 3, post: 9, mult: 0.7 },
  fireball: { range: 6, pre: 16, post: 5, mult: 2.6 },
  frost: { range: 5, pre: 9, post: 4, mult: 1, freeze: 15 },
  bite: { range: 1, pre: 5, post: 10, mult: 1 },
  fang: { range: 1, pre: 3, post: 9, mult: 1 },
  arrow: { range: 5, pre: 9, post: 10, mult: 1 },
};

// sight는 캐릭터마다 다르다. 날씨로 줄어드는 것은 나중 일이다.
const CLASSES = {
  warrior: { hp: 34, str: 6, spd: 10, sight: 5, move: 4, skills: ['slash', 'smash', 'whirl'] },
  mage: { hp: 22, str: 5, spd: 9, sight: 7, move: 3, skills: ['staff', 'fireball', 'frost'] },
};

// keep: 이보다 가까우면 물러서며 쏜다.
const MOBS = {
  slime: { hp: 12, str: 3, def: 0, spd: 6, sight: 4, move: 2, exp: 4, skill: 'bite' },
  wolf: { hp: 16, str: 4, def: 1, spd: 14, sight: 7, move: 4, exp: 9, skill: 'fang' },
  archer: { hp: 14, str: 5, def: 0, spd: 9, sight: 7, move: 3, exp: 11, skill: 'arrow', keep: 3 },
};

const GROWTH = {
  pointsPerLevel: 3,
  hpPerLevel: 2,
  hpPerPoint: 4,
  need: (lv) => 10 + 5 * lv * lv,
};

const RULES = {
  respawn: 600,      // 잡은 적이 같은 자리에 다시 나기까지
  leash: 12,         // 적이 제 자리에서 이만큼 멀어지면 쫓기를 그만둔다
  wander: 4,
  regenSafe: 4,      // 마을 안에서 1 회복하는 틱
  regenField: 50,
  regenMob: 20,
  respawnPause: 10,  // 되살아난 뒤 첫 차례까지
};

// 시간 흐름 설정. 초당 틱. 처음의 10틱(보통)은 차례 사이에 고를 틈이 없었다.
const SPEEDS = { slow: 3, normal: 5, fast: 8 };

const api = { WORLD, VILLAGE_MAP, VILLAGES, MOVE, SKILLS, CLASSES, MOBS, GROWTH, RULES, SPEEDS };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else window.TickWorldData = api;

})();
