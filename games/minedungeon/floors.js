'use strict';

// 층의 자료. 이름과 설명은 사전에 있다(`md.clue.*`).
//
//   clues:  그 층의 칸들이 쓰는 단서. 둘이면 체크무늬로 번갈아 놓는다.
//   counts: 레벨 1부터 차례로 마릿수.
//   ease:   레벨업 경험치 깎기(rules.js).
//
// 단서 규칙은 앞의 다섯 층에서 하나씩 처음 나오고, 뒤의 다섯 층에서 큰 판으로 다시 나온다.
// **마릿수만 쓰는 층은 두지 않는다.** 레벨을 알 길이 없어 6×8에서도 찍지 않고 끝나는 판이
// 백에 한둘이었다. 합과 번갈아 두면 옆 칸의 합이 레벨을 짚어 준다.
(function (root) {

const FLOORS = [
  { w: 5, h: 6, clues: ['sum'], counts: [4, 2], hp: 5, ease: 2 },
  { w: 6, h: 8, clues: ['sum'], counts: [4, 3, 2], hp: 5, ease: 2 },
  { w: 6, h: 8, clues: ['max'], counts: [4, 3, 2], hp: 5, ease: 2 },
  { w: 6, h: 8, clues: ['cross'], counts: [5, 4, 2, 1], hp: 5, ease: 2 },
  { w: 7, h: 9, clues: ['sum', 'count'], counts: [5, 4, 2, 1], hp: 5, ease: 2 },
  { w: 7, h: 9, clues: ['sum'], counts: [4, 4, 3, 2, 1], hp: 5, ease: 2 },
  { w: 8, h: 10, clues: ['max'], counts: [5, 4, 4, 3, 2], hp: 5, ease: 2 },
  { w: 8, h: 10, clues: ['cross'], counts: [4, 3, 3, 3, 3, 1], hp: 5, ease: 2 },
  { w: 8, h: 10, clues: ['sum', 'count'], counts: [4, 3, 3, 3, 2, 2], hp: 5, ease: 2 },
  { w: 8, h: 10, clues: ['cross', 'max'], counts: [5, 4, 3, 3, 2, 2, 1], hp: 5, ease: 2 },
];

if (typeof module !== 'undefined' && module.exports) module.exports = FLOORS;
root.MineDungeonFloors = FLOORS;

})(typeof window !== 'undefined' ? window : globalThis);
