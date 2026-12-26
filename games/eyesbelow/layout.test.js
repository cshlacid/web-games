'use strict';

// node games/eyesbelow/layout.test.js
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
    // 위아래에 붙는 줄(체력 40, 후보와 말 100)을 빼고도 판의 절반이나 열 줄이 한눈에 든다. 가장 멀리 보는 단서(세로)가
    // 제 칸까지 아홉 줄이라, 숫자와 그 숫자가 세는 칸이 늘 한 화면에 있다.
    assert.ok(height - 140 > (cell + L.GAP) * Math.min(h * 0.5, 10));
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

// 화면 밖의 줄 세기: 칸 40, 줄 간격 42, 보이는 자리 100~500
const off = (top) => L.offscreen({ top, cell: 40, h: 18, from: 100, to: 500 });
assert.deepStrictEqual(off(135), { above: 0, below: 10 });
assert.deepStrictEqual(off(100 - 42 * 3), { above: 3, below: 6 });
assert.deepStrictEqual(off(500 - 42 * 18 + 2), { above: 9, below: 0 });
assert.deepStrictEqual(L.offscreen({ top: 110, cell: 40, h: 9, from: 100, to: 500 }), { above: 0, below: 0 }, '다 드는 판에는 표시가 없다');

// --- 구역 열기 ---
const F = require('./floors.js');
const span = (a, b) => Array.from({ length: b - a + 1 }, (_, k) => a + k - 1); // 층 번호 a~b
assert.strictEqual(F.openZones([]), 1);
assert.strictEqual(F.openZones([0, 4]), 1);
assert.strictEqual(F.openZones([0, 2, 4]), 2);
assert.strictEqual(F.openZones(span(1, 10)), 3, '열 층짜리 판을 다 지난 사람');
assert.strictEqual(F.openZones([7]), 2, '먼저 지난 층의 구역은 잠그지 않는다');
assert.strictEqual(F.openZones([47]), 10);
assert.strictEqual(F.openZones(span(1, 50)), 11, '쉰 층짜리 판을 다 지난 사람');
assert.strictEqual(F.openZones(span(1, 100)), 20);
assert.strictEqual(F.nextFloor(49, span(1, 50)), 50);
assert.strictEqual(F.nextFloor(0, [0]), 1);
assert.strictEqual(F.nextFloor(4, [4]), 0, '다음 구역이 잠겨 있으면 안 지난 첫 층으로');
assert.strictEqual(F.nextFloor(4, [0, 1, 4]), 5);
assert.strictEqual(F.nextFloor(99, span(1, 100)), -1);
// 층마다 지나고 "다음"만 눌러도 끝까지 간다.
for (let floor = 0, done = []; floor !== -1;) {
  done.push(floor);
  floor = F.nextFloor(floor, done);
  if (floor === -1) assert.strictEqual(done.length, 100);
}

console.log('layout: ok');
