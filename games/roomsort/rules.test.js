'use strict';

// 방 정리의 규칙. node games/roomsort/rules.test.js
const assert = require('assert');
const R = require('./rules.js');

let passed = 0;
function test(name, fn) { fn(); passed++; }

// 물건을 'a' 또는 'a<2'(2번에 덮인 a)로 적는다.
function puzzle(list, boxes, rack) {
  const items = list.map((text) => {
    const [kind, over] = text.split('<');
    return { kind, by: over ? over.split(',').map(Number) : [], on: [] };
  });
  items.forEach((item, i) => item.by.forEach((j) => items[j].on.push(i)));
  return { items, boxes: boxes.map((b) => ({ kind: b[0], need: Number(b.slice(1)) })), rack };
}
const types = (res) => res.events.map((e) => e.type).join(' ');

test('맞는 물건은 상자로, 다 차면 새 상자가 열린다', () => {
  const s = R.create(puzzle(['a', 'a', 'b', 'c', 'd'], ['a2', 'b1', 'c1', 'd1'], 3));
  assert.deepStrictEqual(s.open.map((b) => b.kind), ['a', 'b', 'c']);
  assert.strictEqual(types(R.take(s, 0)), 'box');
  assert.strictEqual(types(R.take(s, 1)), 'box pack open');
  assert.strictEqual(s.open[0].kind, 'd');
});

test('맞는 상자가 없으면 보관대로 가고, 상자가 열리면 저절로 들어간다', () => {
  const s = R.create(puzzle(['a', 'b', 'c', 'd', 'd'], ['a1', 'b1', 'c1', 'd2'], 3));
  assert.strictEqual(types(R.take(s, 3)), 'rack');
  assert.deepStrictEqual(s.rack, [3]);
  assert.strictEqual(types(R.take(s, 0)), 'box pack open pull');
  assert.deepStrictEqual(s.rack, []);
  assert.strictEqual(s.open[0].have, 1);
});

test('보관대의 것만으로 다 차는 상자는 이어서 닫힌다', () => {
  const s = R.create(puzzle(['a', 'b', 'c', 'd', 'e'], ['a1', 'b1', 'c1', 'd1', 'e1'], 3));
  R.take(s, 3);
  assert.strictEqual(types(R.take(s, 0)), 'box pack open pull pack open');
  assert.strictEqual(s.open[0].kind, 'e');
});

test('덮인 물건은 집을 수 없고, 덮은 것을 알려 준다', () => {
  const s = R.create(puzzle(['a<1', 'b'], ['a1', 'b1'], 3));
  assert.deepStrictEqual(R.take(s, 0), { ok: false, why: 'covered', by: [1] });
  assert.strictEqual(s.left, 2);
  R.take(s, 1);
  assert.ok(R.take(s, 0).ok);
  assert.strictEqual(s.status, 'win');
});

test('보관대가 차도 상자에 넣을 물건을 집을 수 있으면 지지 않는다', () => {
  const s = R.create(puzzle(['a', 'b', 'c', 'x', 'y'], ['a1', 'b1', 'c1', 'x1', 'y1'], 1));
  R.take(s, 3);
  assert.strictEqual(s.status, 'play');
  assert.strictEqual(R.take(s, 4).why, 'full');
  assert.ok(R.take(s, 0).ok);
});

test('보관대가 차고 넣을 물건도 없으면 진다', () => {
  const s = R.create(puzzle(['a<4', 'b<4', 'c<4', 'x', 'y'], ['a1', 'b1', 'c1', 'x1', 'y1'], 1));
  R.take(s, 3);
  assert.strictEqual(s.status, 'lose');
  assert.strictEqual(R.take(s, 4).why, 'over');
});

test('다음 상자 둘을 미리 본다', () => {
  const s = R.create(puzzle(['a', 'b', 'c', 'd', 'e', 'f'], ['a1', 'b1', 'c1', 'd1', 'e1', 'f1'], 3));
  assert.deepStrictEqual(R.preview(s).map((b) => b.kind), ['d', 'e']);
  R.take(s, 0);
  assert.deepStrictEqual(R.preview(s).map((b) => b.kind), ['e', 'f']);
});

test('사본을 고쳐도 원래 진행은 그대로다', () => {
  const s = R.create(puzzle(['a', 'a', 'b'], ['a2', 'b1'], 3));
  const c = R.clone(s);
  R.take(c, 0);
  assert.strictEqual(s.open[0].have, 0);
  assert.strictEqual(s.left, 3);
});

// 분류 판. 물건을 '분류+분류'로 적는다.
function tagged(list, boxes, rack) {
  const p = puzzle(list.map(() => 'x'), boxes, rack);
  p.items.forEach((item, i) => { item.tags = list[i].split('+'); });
  return p;
}

test('두 상자에 다 맞는 물건은 어느 상자인지 골라야 들어간다', () => {
  const s = R.create(tagged(['a+b', 'a', 'b', 'a', 'b', 'c'], ['a2', 'b2', 'c1'], 3));
  assert.deepStrictEqual(R.take(s, 0), { ok: false, why: 'choose', slots: [0, 1] });
  assert.strictEqual(s.left, 6);
  assert.ok(R.take(s, 0, 1).ok);
  assert.deepStrictEqual(s.open.map((b) => b.have), [0, 1, 0]);
});

test('상자를 다 채우면 물건이 남아도 이긴다', () => {
  const s = R.create(tagged(['a', 'a+b', 'b', 'b'], ['a1', 'b1'], 3));
  R.take(s, 0);
  assert.strictEqual(s.status, 'play');
  R.take(s, 2);
  assert.strictEqual(s.status, 'win');
  assert.strictEqual(s.left, 2);
});

test('다른 상자에 꼭 필요한 두 분류짜리는 거기에만 들어간다', () => {
  // d에 드는 물건은 a+d 하나뿐이라 a에 쓰면 d를 채울 수 없다.
  const s = R.create(tagged(['a+d', 'a', 'a', 'b', 'c'], ['a2', 'b1', 'c1', 'd1'], 3));
  const res = R.take(s, 0);
  assert.strictEqual(types(res), 'rack');
  assert.strictEqual(res.events[0].saved, 'd');
  assert.strictEqual(types(R.take(s, 3)), 'box pack open pull pack open');
  R.take(s, 1); R.take(s, 2); R.take(s, 4);
  assert.strictEqual(s.status, 'win');
});

test('상자가 열리면 보관대에서 한 분류짜리부터 들어간다', () => {
  const s = R.create(tagged(['d+e', 'd', 'a', 'b', 'c', 'd', 'e', 'e'], ['a1', 'b1', 'c1', 'd1', 'e1'], 3));
  R.take(s, 0); R.take(s, 1);
  const pulls = R.take(s, 2).events.filter((e) => e.type === 'pull').map((e) => e.item);
  assert.deepStrictEqual(pulls, [1, 0]);
});

console.log(`rules: ${passed} passed`);
