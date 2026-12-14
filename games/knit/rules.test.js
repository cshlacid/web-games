'use strict';

// node games/knit/rules.test.js
const assert = require('assert');
const R = require('./rules.js');

// 3×2 판: 위 줄 0 1 0, 아래 줄 1 1 0
function tiny(lanes, rack) {
  return R.newState({ w: 3, h: 2, cells: [0, 1, 0, 1, 1, 0], lanes, rack: rack || 2 });
}

let passed = 0;
function test(name, fn) { fn(); passed++; }

test('열마다 가장 아래 코만 뜰 수 있다', () => {
  const s = tiny([[]]);
  assert.strictEqual(R.nextColor(s, 0), 1);
  assert.strictEqual(R.nextColor(s, 2), 0);
  assert.ok(R.canKnit(s, 0));
  s.height[2] = 2;
  assert.ok(!R.canKnit(s, 0), '0번 색은 위 줄에만 남았는데 그 아래가 안 떠졌다');
  assert.strictEqual(R.nextColor(s, 2), -1);
});

test('같은 색이 여러 열에 걸리면 낮은 열부터, 같은 높이면 왼쪽부터', () => {
  const s = tiny([[]]);
  assert.strictEqual(R.pickColumn(s, 1), 0);
  s.height[0] = 1;
  assert.strictEqual(R.pickColumn(s, 1), 1);
});

test('줄의 맨 앞만 꺼내고, 자리가 차면 못 올린다', () => {
  const s = tiny([[{ id: 0, color: 1, size: 3 }, { id: 1, color: 0, size: 3 }]], 1);
  assert.deepStrictEqual(R.take(s, 0).slot, 0);
  assert.strictEqual(R.take(s, 0).error, 'full');
  assert.strictEqual(R.front(s, 0).id, 1);
  assert.strictEqual(R.take(s, 1).error, 'empty');
});

test('뜨면 남은 수가 줄고, 다 쓰면 자리를 비운다', () => {
  const s = tiny([[{ id: 0, color: 1, size: 3 }, { id: 1, color: 0, size: 3 }]], 2);
  R.take(s, 0);
  const first = R.step(s);
  assert.deepStrictEqual(first.map((e) => [e.row, e.col, e.left]), [[1, 0, 2]]);
  R.step(s);
  const last = R.step(s);
  assert.ok(last[0].finished);
  assert.strictEqual(s.rack[0], null);
  assert.strictEqual(s.knitted, 3);
});

test('꽉 찼는데 뜰 것이 없으면 막힘, 빈 자리가 있으면 아님', () => {
  const s = tiny([[{ id: 0, color: 0, size: 1 }], [{ id: 1, color: 0, size: 2 }]], 1);
  s.height = [0, 0, 2];
  R.take(s, 0);
  assert.ok(R.idle(s));
  assert.ok(R.stuck(s));
  s.rack[0] = null;
  assert.ok(!R.stuck(s));
});

test('다 뜨면 끝', () => {
  const s = tiny([[{ id: 0, color: 1, size: 3 }], [{ id: 1, color: 0, size: 3 }]], 2);
  R.take(s, 0);
  R.take(s, 1);
  R.runToIdle(s);
  assert.ok(R.won(s));
});

console.log(`rules: ${passed} passed`);
