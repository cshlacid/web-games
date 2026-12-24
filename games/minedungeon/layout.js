'use strict';

// 칸 크기 셈. 화면을 만지지 않으므로 node로 폰마다의 값을 확인할 수 있다(layout.test.js).
//
// **폰에서는 너비만 본다.** 높이에도 맞추면 8×10 층의 칸이 36px까지 줄어 "판이 너무 작다"는 말을
// 들었다. 판이 화면보다 길면 스크롤되고, 체력 줄은 위에 후보 줄은 아래에 붙어 따라온다(style.css).
// 넓은 화면에서는 너비를 다 쓰면 판이 화면을 훌쩍 넘으므로 높이도 본다.
(function (root) {

const GAP = 2;
const FRAME = 6;      // 판을 두른 돌벽의 좌우 두께(style.css의 .chamber)
const PHONE = 500;    // 이 너비까지를 폰으로 본다
const MAX_CELL = 84;
const MIN_WIDE = 44;  // 넓은 화면이 낮을 때(폰을 눕혔을 때)도 이보다 줄이지 않는다

// room: 판이 쓸 수 있는 너비, width·height: 창, chrome: 판을 뺀 나머지의 높이
function cellSize({ room, width, height, chrome, w, h }) {
  const wide = Math.floor((room - FRAME - GAP * (w - 1)) / w);
  if (width <= PHONE) return Math.min(MAX_CELL, wide);
  const tall = Math.floor((height - chrome - GAP * (h - 1)) / h);
  return Math.min(MAX_CELL, wide, Math.max(MIN_WIDE, tall));
}

// 화면 밖에 있는 줄의 수. top: 판의 위 끝, from·to: 위아래에 붙은 줄 사이로 판이 보이는 자리.
// 칸의 4분의 1까지 가린 것은 숫자가 다 보이므로 세지 않는다.
function offscreen({ top, cell, h, from, to }) {
  let above = 0;
  let below = 0;
  for (let r = 0; r < h; r++) {
    const y = top + r * (cell + GAP);
    if (y + cell / 4 < from) above += 1;
    else if (y + cell * 3 / 4 > to) below += 1;
  }
  return { above, below };
}

const api = { GAP, FRAME, cellSize, offscreen };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.MineDungeonLayout = api;

})(typeof window !== 'undefined' ? window : globalThis);
