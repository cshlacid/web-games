'use strict';

// 백 층의 자료. 다섯 층이 한 구역이고, 구역마다 새로운 것이 하나씩 나온다. 이름과 설명은 사전에
// 있다(`md.clue.*`, `md.zone.*`).
//
//   room:   방의 모양(rooms.js). 없으면 벽이 없는 네모난 방
//   clues:  그 층의 칸들이 쓰는 단서(rules.js의 CLUES). 여럿이면 번갈아 놓는다
//   blur:   숫자가 흐려 읽지 못하는 칸의 비율
//   herbs:  약초의 수
//   apart:  같은 레벨끼리는 맞닿지 않는다, untold: 남은 마릿수를 알려 주지 않는다
//   ease:   레벨업 경험치를 깎아 주는 만큼. 없으면 2
//   counts: 레벨 1부터 차례로 마릿수
//   boss:   구역 두 개마다 마지막 층에 있는 보스(rules.js의 board.boss). 봉인지기는 counts의 가장 센 놈들이다
//
// **마릿수는 감으로 고치지 않는다.** 봇이 끝내는 비율이 층마다 정한 값에 가장 가까운 것을 골라
// 적은 것이다. 재는 법과 목표는 CLAUDE.md에 있다.
//
// **마릿수만 쓰는 층은 두지 않는다.** 레벨을 알 길이 없어 6×8에서도 찍지 않고 끝나는 판이
// 백에 한둘이었다. 가로나 세로만 쓰는 층도 없다 — 한 줄이 모두 같은 숫자라 시작한 줄에서 나가지
// 못한다. 다른 단서와 번갈아 두면 옆 칸의 숫자가 레벨을 짚어 준다.
(function (root) {

const ZONE_SIZE = 5;

const FLOORS = [
  // 열 층마다 숨은 보스, 쉰째는 봉인 보스, 백째는 페이즈 보스다(사용자가 정한 자리).
  // 1~5 이끼 낀 돌방: 합
  { w: 5, h: 6, clues: ['sum'], counts: [4, 2] },
  { w: 6, h: 7, clues: ['sum'], counts: [4, 4] },
  { w: 6, h: 8, clues: ['sum'], counts: [5, 3, 2] },
  { w: 7, h: 8, clues: ['sum'], counts: [6, 4, 3] },
  { w: 7, h: 9, clues: ['sum'], counts: [5, 3, 3, 3] },
  // 6~10 물 고인 굴: 가장 센 놈
  { w: 7, h: 9, clues: ['max'], counts: [5, 4, 3] },
  { w: 7, h: 9, clues: ['max'], counts: [5, 4, 3, 2] },
  { w: 7, h: 10, clues: ['max'], counts: [5, 4, 3, 3] },
  { w: 7, h: 10, clues: ['sum', 'max'], counts: [7, 4, 3, 2] },
  { w: 7, h: 11, clues: ['sum', 'max'], counts: [5, 4, 4, 3], boss: { kind: 'hidden', level: 8 } },
  // 11~15 무너진 회랑: 벽
  { w: 7, h: 11, room: 'round', clues: ['sum'], counts: [6, 3, 3, 3] },
  { w: 8, h: 10, room: 'pillars', clues: ['sum'], counts: [6, 5, 4, 3] },
  { w: 8, h: 10, room: 'waist', clues: ['max'], counts: [6, 4, 2, 2, 1] },
  { w: 8, h: 11, room: 'teeth', clues: ['sum', 'max'], counts: [7, 3, 2, 2, 1] },
  { w: 8, h: 11, room: 'halls', clues: ['sum'], counts: [6, 3, 3, 2, 2] },
  // 16~20 갈림길: 십자
  { w: 8, h: 11, clues: ['cross'], counts: [8, 5, 3, 3] },
  { w: 8, h: 12, clues: ['cross'], counts: [6, 4, 4, 3, 3] },
  { w: 8, h: 12, room: 'round', clues: ['cross'], counts: [7, 4, 3, 2, 2] },
  { w: 8, h: 12, clues: ['sum', 'cross'], counts: [8, 4, 3, 2, 3] },
  { w: 8, h: 13, room: 'pillars', clues: ['cross'], counts: [11, 5, 3, 2, 2], boss: { kind: 'hidden', level: 9 } },
  // 21~25 박쥐 둥지: 마릿수
  { w: 8, h: 13, clues: ['sum', 'count'], counts: [10, 6, 4, 3] },
  { w: 8, h: 13, clues: ['sum', 'count'], counts: [12, 5, 3, 2, 2] },
  { w: 9, h: 12, room: 'teeth', clues: ['sum', 'count'], counts: [7, 5, 4, 3, 4] },
  { w: 9, h: 12, room: 'columns', clues: ['cross', 'count'], counts: [7, 5, 4, 3, 3, 3] },
  { w: 9, h: 13, room: 'halls', clues: ['sum', 'count'], counts: [6, 5, 5, 4, 3, 4] },
  // 26~30 거미줄 방: 대각
  { w: 9, h: 13, clues: ['diag'], counts: [9, 5, 4, 4, 3] },
  { w: 9, h: 13, clues: ['diag'], counts: [9, 7, 5, 4, 4] },
  { w: 9, h: 13, room: 'pillars', clues: ['cross', 'diag'], counts: [10, 6, 5, 3, 2, 2] },
  { w: 9, h: 14, room: 'round', clues: ['sum', 'diag'], counts: [8, 6, 4, 4, 3, 3] },
  { w: 9, h: 14, clues: ['cross', 'diag'], counts: [10, 7, 5, 4, 3], boss: { kind: 'hidden', level: 10 } },
  // 31~35 안개 낀 못: 흐린 숫자
  { w: 9, h: 14, clues: ['sum'], blur: 0.12, counts: [13, 6, 5, 4, 3] },
  { w: 9, h: 14, clues: ['max'], blur: 0.12, counts: [7, 5, 5, 4, 3, 4] },
  { w: 9, h: 14, room: 'columns', clues: ['sum'], blur: 0.16, counts: [10, 5, 4, 3, 3, 2] },
  { w: 9, h: 15, room: 'waist', clues: ['cross'], blur: 0.18, counts: [9, 6, 4, 4, 3, 3] },
  { w: 9, h: 15, clues: ['sum', 'diag'], blur: 0.2, counts: [13, 6, 5, 3, 2, 2, 2] },
  // 36~40 뼈 묻힌 방: 가장 약한 놈
  { w: 9, h: 15, clues: ['min'], counts: [11, 7, 6, 5, 4] },
  { w: 9, h: 15, clues: ['sum', 'min'], counts: [11, 8, 5, 4, 4, 4] },
  { w: 9, h: 15, room: 'teeth', clues: ['max', 'min'], counts: [9, 6, 5, 5, 3, 3] },
  { w: 9, h: 16, room: 'halls', clues: ['cross', 'min'], counts: [12, 8, 5, 4, 3, 2, 2] },
  { w: 9, h: 16, clues: ['sum', 'min'], blur: 0.12, counts: [17, 7, 5, 4, 3, 2], boss: { kind: 'hidden', level: 14 } },
  // 41~45 뒤엉킨 미로: 셋을 한 판에
  { w: 9, h: 16, clues: ['sum', 'max', 'cross'], counts: [9, 7, 7, 4, 5, 4] },
  { w: 9, h: 16, room: 'columns', clues: ['sum', 'cross', 'diag'], counts: [12, 6, 5, 4, 3, 2] },
  { w: 9, h: 16, room: 'halls', clues: ['sum', 'max', 'min'], counts: [13, 7, 5, 4, 3, 2, 2] },
  { w: 9, h: 17, room: 'pillars', clues: ['max', 'cross', 'diag'], counts: [15, 7, 5, 3, 3, 2, 2] },
  { w: 9, h: 17, clues: ['sum', 'count', 'diag'], blur: 0.1, counts: [9, 8, 6, 6, 5, 5, 4] },
  // 46~50 깊은 어둠: 앞에서 배운 것 모두
  { w: 9, h: 17, clues: ['cross', 'max'], counts: [12, 7, 5, 4, 4, 3, 3] },
  { w: 9, h: 17, room: 'teeth', clues: ['sum', 'min', 'diag'], counts: [11, 7, 5, 4, 4, 3, 3] },
  { w: 9, h: 17, room: 'columns', clues: ['cross', 'max', 'count'], counts: [11, 6, 5, 5, 4, 3, 3] },
  { w: 9, h: 18, room: 'round', clues: ['diag', 'max', 'min'], blur: 0.12, counts: [9, 8, 6, 6, 5, 4, 5] },
  { w: 9, h: 18, room: 'round', clues: ['sum', 'max', 'cross', 'diag'], blur: 0.12, counts: [16, 8, 6, 4, 4, 3], boss: { kind: 'seal', power: 14 } },
  // 51~55 지하 수로: 가로
  { w: 9, h: 18, clues: ['sum', 'row'], counts: [20, 10, 7, 5, 3] },
  { w: 9, h: 18, room: 'pillars', clues: ['sum', 'row'], counts: [17, 8, 7, 5, 3, 3] },
  { w: 9, h: 18, clues: ['cross', 'row'], counts: [15, 9, 5, 5, 4, 4] },
  { w: 9, h: 18, clues: ['max', 'row'], counts: [12, 8, 6, 5, 5, 5, 4] },
  { w: 9, h: 18, room: 'halls', clues: ['sum', 'diag', 'row'], blur: 0.1, counts: [13, 7, 7, 5, 3, 4, 3] },
  // 56~60 깊은 갱도: 세로
  { w: 9, h: 19, clues: ['sum', 'col'], counts: [14, 9, 8, 7, 5] },
  { w: 9, h: 19, clues: ['row', 'col'], counts: [15, 11, 7, 6, 6, 5] },
  { w: 9, h: 19, room: 'columns', clues: ['max', 'col'], counts: [13, 7, 6, 5, 4, 3, 4] },
  { w: 9, h: 19, room: 'ribs', clues: ['row', 'col'], counts: [13, 9, 6, 5, 4, 4, 4] },
  { w: 9, h: 19, clues: ['sum', 'row', 'col'], blur: 0.1, counts: [14, 10, 6, 6, 5, 4], boss: { kind: 'hidden', level: 15 } },
  // 61~65 수정 굴: 같은 레벨끼리 떨어져 있다
  { w: 9, h: 19, clues: ['sum'], apart: true, counts: [14, 10, 10, 8, 6] },
  { w: 9, h: 19, clues: ['max'], apart: true, counts: [12, 8, 7, 7, 5, 5] },
  { w: 9, h: 19, room: 'lattice', clues: ['cross'], apart: true, counts: [11, 8, 7, 6, 5, 4, 4] },
  { w: 9, h: 19, clues: ['sum', 'min', 'row'], apart: true, counts: [12, 9, 6, 5, 5, 4, 4] },
  { w: 9, h: 20, room: 'teeth', clues: ['sum', 'diag'], apart: true, blur: 0.14, counts: [14, 9, 5, 5, 4, 4, 4] },
  // 66~70 석상 회랑: 센 둘
  { w: 9, h: 20, clues: ['top2'], counts: [22, 11, 6, 6, 4] },
  { w: 9, h: 20, clues: ['sum', 'top2'], counts: [15, 9, 8, 8, 7, 6] },
  { w: 9, h: 20, room: 'round', clues: ['cross', 'top2'], counts: [18, 8, 6, 4, 4, 3, 3] },
  { w: 9, h: 20, room: 'ribs', clues: ['min', 'top2'], counts: [9, 7, 8, 7, 6, 6, 5] },
  { w: 9, h: 20, clues: ['max', 'col', 'top2'], blur: 0.1, counts: [15, 12, 9, 7, 8, 6], boss: { kind: 'hidden', level: 17 } },
  // 71~75 기사의 무덤: 나이트가 뛰는 자리
  { w: 9, h: 20, clues: ['knight'], counts: [14, 11, 9, 7, 6] },
  { w: 9, h: 20, clues: ['sum', 'knight'], counts: [24, 9, 7, 5, 4, 3] },
  { w: 9, h: 20, room: 'pillars', clues: ['knight'], counts: [24, 10, 7, 4, 4, 3] },
  { w: 9, h: 20, clues: ['top2', 'knight'], counts: [17, 10, 7, 6, 5, 5, 4] },
  { w: 9, h: 20, room: 'columns', clues: ['max', 'cross', 'knight'], blur: 0.1, counts: [15, 10, 7, 6, 5, 5, 4] },
  // 76~80 등불 꺼진 방: 남은 마릿수를 모른다
  { w: 9, h: 20, clues: ['sum'], untold: true, counts: [24, 11, 8, 6, 5] },
  { w: 9, h: 20, clues: ['cross'], untold: true, counts: [15, 9, 8, 6, 6, 5] },
  { w: 9, h: 20, room: 'gates', clues: ['sum', 'max'], untold: true, counts: [15, 8, 6, 5, 4, 4, 3] },
  { w: 9, h: 21, clues: ['sum', 'knight'], untold: true, counts: [15, 9, 8, 7, 7, 5, 4] },
  { w: 9, h: 21, room: 'round', clues: ['row', 'col', 'top2'], untold: true, counts: [24, 10, 6, 6, 4, 4], boss: { kind: 'hidden', level: 14 } },
  // 81~85 약초 굴: 약초. 레벨업이 더딘 대신 약초로 버틴다
  { w: 9, h: 21, clues: ['sum'], herbs: 3, counts: [17, 11, 7, 6, 5, 5] },
  { w: 9, h: 21, clues: ['max'], herbs: 3, ease: 1, counts: [20, 11, 7, 5, 5, 4, 3] },
  { w: 9, h: 21, room: 'ribs', clues: ['cross', 'diag'], herbs: 3, ease: 1, counts: [13, 9, 7, 6, 5, 5, 4] },
  { w: 9, h: 21, clues: ['top2', 'knight'], herbs: 3, ease: 1, counts: [20, 10, 7, 4, 4, 3, 3] },
  { w: 9, h: 21, room: 'teeth', clues: ['sum', 'min'], herbs: 3, ease: 1, untold: true, blur: 0.1, counts: [17, 9, 8, 5, 5, 4, 4] },
  // 86~90 일렁이는 굴: 어림 숫자
  { w: 9, h: 21, clues: ['about'], counts: [27, 13, 7, 5, 5] },
  { w: 9, h: 21, clues: ['max', 'about'], counts: [15, 9, 8, 8, 7, 6] },
  { w: 9, h: 21, room: 'pillars', clues: ['cross', 'about'], counts: [18, 11, 9, 6, 5, 5, 4] },
  { w: 9, h: 21, clues: ['row', 'about'], apart: true, counts: [14, 10, 8, 6, 4, 5, 4] },
  { w: 9, h: 21, room: 'lattice', clues: ['knight', 'about'], herbs: 3, ease: 1, counts: [20, 10, 8, 6, 6, 5], boss: { kind: 'hidden', level: 16 } },
  // 91~95 얼어붙은 성: 넷을 한 판에
  { w: 9, h: 22, clues: ['sum', 'row', 'col', 'knight'], counts: [15, 9, 9, 6, 6, 5, 5] },
  { w: 9, h: 22, clues: ['min', 'diag', 'top2'], apart: true, counts: [14, 12, 7, 5, 4, 4, 3] },
  { w: 9, h: 22, room: 'gates', clues: ['max', 'cross', 'about'], herbs: 3, ease: 1, counts: [16, 9, 8, 6, 5, 5, 4] },
  { w: 9, h: 22, clues: ['diag', 'row', 'col'], untold: true, counts: [13, 11, 9, 7, 7, 7, 6] },
  { w: 9, h: 22, room: 'halls', clues: ['max', 'count', 'top2', 'knight'], blur: 0.12, counts: [15, 9, 8, 6, 6, 6, 6] },
  // 96~100 굴의 밑바닥: 모두
  { w: 9, h: 22, room: 'round', clues: ['sum', 'top2', 'knight'], apart: true, counts: [14, 10, 7, 6, 5, 4, 4] },
  { w: 9, h: 22, room: 'ribs', clues: ['cross', 'diag', 'about'], herbs: 3, ease: 1, counts: [15, 10, 7, 6, 5, 4, 4] },
  { w: 9, h: 22, room: 'columns', clues: ['max', 'row', 'col'], untold: true, counts: [15, 9, 7, 6, 7, 5, 5] },
  { w: 9, h: 22, room: 'gates', clues: ['min', 'top2', 'about'], herbs: 3, ease: 1, blur: 0.1, counts: [16, 10, 7, 5, 5, 4, 3] },
  { w: 9, h: 22, room: 'pillars', clues: ['sum', 'knight'], apart: true, counts: [14, 10, 7, 7, 6, 5, 4], boss: { kind: 'phase', powers: [9, 13, 18], sets: [['sum', 'knight'], ['top2', 'cross'], ['about', 'max', 'diag']] } },
].map((floor) => ({ hp: 5, ease: 2, ...floor }));

// 열린 구역의 수. 한 구역의 다섯 층 가운데 GATE개를 지나면 다음 구역이 열린다.
//
// 모두 열려 있던 판에서 깊은 층을 먼저 지난 기록이 있으므로, 지난 층이 있는 구역까지는 늘 열어 둔다.
const GATE = 3;
const ZONES = FLOORS.length / ZONE_SIZE;
const zoneAt = (floor) => Math.floor(floor / ZONE_SIZE);
const cleared = (done, zone) => done.filter((floor) => zoneAt(floor) === zone).length;

function openZones(done) {
  let open = 1;
  for (let z = 0; z < ZONES; z++) {
    const count = cleared(done, z);
    if (count) open = Math.max(open, z + 1);
    if (count >= GATE) open = Math.max(open, z + 2);
  }
  return Math.min(open, ZONES);
}

// 한 층을 지난 뒤 갈 층. 다음 층이 잠겨 있으면 그 구역에서 아직 안 지난 첫 층이고, 끝이면 -1이다.
function nextFloor(floor, done) {
  if (floor + 1 >= FLOORS.length) return -1;
  if (zoneAt(floor + 1) < openZones(done)) return floor + 1;
  const first = zoneAt(floor) * ZONE_SIZE;
  return Array.from({ length: ZONE_SIZE }, (_, k) => first + k).find((k) => !done.includes(k));
}

const api = { FLOORS, ZONE_SIZE, GATE, cleared, openZones, nextFloor };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.EyesBelowFloors = api;

})(typeof window !== 'undefined' ? window : globalThis);
