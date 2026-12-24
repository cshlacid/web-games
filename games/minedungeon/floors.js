'use strict';

// 쉰 층의 자료. 다섯 층이 한 구역이고, 구역마다 새로운 것이 하나씩 나온다. 이름과 설명은 사전에
// 있다(`md.clue.*`, `md.zone.*`).
//
//   room:   방의 모양(rooms.js). 없으면 벽이 없는 네모난 방
//   clues:  그 층의 칸들이 쓰는 단서(rules.js의 CLUES). 여럿이면 번갈아 놓는다
//   blur:   숫자가 흐려 읽지 못하는 칸의 비율
//   counts: 레벨 1부터 차례로 마릿수
//
// **마릿수는 감으로 고치지 않는다.** 봇이 끝내는 비율이 층마다 정한 값에 가장 가까운 것을 골라
// 적은 것이다. 재는 법과 목표는 CLAUDE.md에 있다.
//
// **마릿수만 쓰는 층은 두지 않는다.** 레벨을 알 길이 없어 6×8에서도 찍지 않고 끝나는 판이
// 백에 한둘이었다. 다른 단서와 번갈아 두면 옆 칸의 숫자가 레벨을 짚어 준다.
(function (root) {

const ZONE_SIZE = 5;

const FLOORS = [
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
  { w: 7, h: 11, clues: ['sum', 'max'], counts: [8, 3, 2, 2, 2] },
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
  { w: 8, h: 13, room: 'pillars', clues: ['cross'], counts: [8, 4, 4, 2, 2, 2] },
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
  { w: 9, h: 14, clues: ['cross', 'diag'], counts: [8, 6, 5, 4, 4, 3] },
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
  { w: 9, h: 16, clues: ['sum', 'min'], blur: 0.12, counts: [13, 7, 5, 4, 4, 3, 3] },
  // 41~45 뒤엉킨 미로: 셋을 한 판에
  { w: 9, h: 16, clues: ['sum', 'max', 'cross'], counts: [9, 7, 7, 4, 5, 4] },
  { w: 9, h: 16, room: 'columns', clues: ['sum', 'cross', 'diag'], counts: [12, 6, 5, 4, 3, 2] },
  { w: 9, h: 16, room: 'halls', clues: ['sum', 'max', 'min'], counts: [13, 7, 5, 4, 3, 2, 2] },
  { w: 9, h: 17, room: 'pillars', clues: ['max', 'cross', 'diag'], counts: [15, 7, 5, 3, 3, 2, 2] },
  { w: 9, h: 17, clues: ['sum', 'count', 'diag'], blur: 0.1, counts: [9, 8, 6, 6, 5, 5, 4] },
  // 46~50 가장 깊은 어둠: 모두
  { w: 9, h: 17, clues: ['cross', 'max'], counts: [12, 7, 5, 4, 4, 3, 3] },
  { w: 9, h: 17, room: 'teeth', clues: ['sum', 'min', 'diag'], counts: [11, 7, 5, 4, 4, 3, 3] },
  { w: 9, h: 17, room: 'columns', clues: ['cross', 'max', 'count'], counts: [11, 6, 5, 5, 4, 3, 3] },
  { w: 9, h: 18, room: 'round', clues: ['diag', 'max', 'min'], blur: 0.12, counts: [9, 8, 6, 6, 5, 4, 5] },
  { w: 9, h: 18, room: 'halls', clues: ['sum', 'max', 'cross', 'diag'], blur: 0.12, counts: [12, 9, 6, 5, 4, 4, 3] },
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
root.MineDungeonFloors = api;

})(typeof window !== 'undefined' ? window : globalThis);
