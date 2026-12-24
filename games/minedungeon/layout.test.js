'use strict';

// node games/minedungeon/layout.test.js
const assert = require('assert');
const L = require('./layout.js');
const { FLOORS } = require('./floors.js');

const PAD = 12;      // style.css의 --pad-x 두 몫
const CHROME = 225;  // 판을 뺀 나머지의 높이. 두 줄짜리 말까지 넣은 어림이다

// 사파리의 주소창과 아래 바가 다 보일 때의 창 크기
const PHONES = [['SE', 375, 548], ['13·14', 390, 664], ['16 Pro', 402, 680], ['16 Pro Max', 440, 762]];
for (const [name, width, height] of PHONES) {
  for (const floor of FLOORS) {
    const { w, h } = floor;
    const cell = L.cellSize({ room: width - PAD, width, height, chrome: CHROME, w, h });
    const used = cell * w + L.GAP * (w - 1) + L.FRAME;
    assert.ok(used <= width - PAD, `${name} ${w}×${h}: 판이 화면을 넘는다`);
    assert.ok(width - PAD - used < w, `${name} ${w}×${h}: 너비를 다 쓰지 않는다`);
    assert.ok(cell >= 37, `${name} ${w}×${h}: 칸이 ${cell}px뿐이다`);
    // 위아래에 붙는 줄(체력 40, 후보와 말 100)을 빼고도 판의 절반 넘게 한눈에 보인다.
    assert.ok(height - 140 > (cell + L.GAP) * h * 0.5);
  }
}

// 내려갈수록 판이 커진다. 도로 줄어들면 "계속 같은 크기"로 보인다(사용자가 한 말).
FLOORS.reduce((above, floor) => {
  assert.ok(floor.w >= above.w && floor.w * floor.h >= above.w * above.h, `${floor.w}×${floor.h}: 판이 도로 줄었다`);
  return floor;
});
assert.ok(FLOORS.every(({ w }) => w <= 9), '열 칸부터는 390 너비에서 칸이 35px라 누르기 좁다');

// 넓은 화면에서는 높이에도 맞춘다.
const pad = L.cellSize({ room: 628, width: 820, height: 1100, chrome: CHROME, w: 8, h: 10 });
assert.ok(pad > 60 && (pad + L.GAP) * 10 + CHROME <= 1100);
assert.strictEqual(L.cellSize({ room: 628, width: 844, height: 340, chrome: CHROME, w: 8, h: 10 }), 44);

console.log('layout: ok');
