'use strict';

// 판 만들기와 풀이기. node games/roomsort/generator.test.js
const assert = require('assert');
const Art = require('./art.js');
const R = require('./rules.js');
const G = require('./generator.js');
const S = require('./solver.js');

const BOARDS = Number(process.argv[2]) || 120;
let passed = 0;
function test(name, fn) { fn(); passed++; }

const boards = {};
const times = {};
for (const level of G.LEVEL_NAMES) {
  boards[level] = [];
  times[level] = [];
  for (let seed = 1; seed <= BOARDS; seed++) {
    const at = process.hrtime.bigint();
    boards[level].push(G.build(level, seed));
    times[level].push(Number(process.hrtime.bigint() - at) / 1e6);
  }
}
const each = (fn) => { for (const level of G.LEVEL_NAMES) boards[level].forEach((p) => fn(p, G.LEVELS[level], level)); };

test('물건과 상자의 수가 맞고, 종류가 다 나온다', () => each((p, spec) => {
  assert.strictEqual(p.items.length, spec.items);
  assert.strictEqual(new Set(p.items.map((i) => i.kind)).size, spec.kinds);
  const need = {};
  for (const box of p.boxes) need[box.kind] = (need[box.kind] || 0) + box.need;
  const have = {};
  for (const item of p.items) have[item.kind] = (have[item.kind] || 0) + 1;
  assert.deepStrictEqual(need, have);
  for (const box of p.boxes) assert.ok(box.need >= 1 && box.need <= 5);
}));

test('만들며 걸은 길을 규칙대로 다시 두면 끝까지 간다', () => each((p) => {
  const s = R.create(p);
  for (const i of p.path) {
    assert.ok(R.take(s, i).ok);
    assert.ok(s.rack.length <= G.SLACK);
  }
  assert.strictEqual(s.status, 'win');
}));

test('덮는 사이는 언제나 위에서 아래로만 이어진다', () => each((p) => {
  p.items.forEach((item, i) => {
    for (const j of item.by) { assert.ok(j > i); assert.ok(p.items[j].on.includes(i)); }
  });
}));

test('물건은 방 안에 있고, 거의 묻힌 것은 드물다', () => {
  let low = 0, all = 0;
  each((p) => p.items.forEach((item) => {
    const r = Art.SIZE * item.scale * 0.5;
    assert.ok(item.x > r * 0.8 && item.x < G.ROOM.w - r * 0.8 && item.y > G.ROOM.top && item.y < G.ROOM.h - r * 0.8);
    all++;
    if (item.shown < G.VISIBLE) low++;
    assert.ok(item.shown > 0.12, `${p.level} ${p.seed}: ${item.shown}`);
  }));
  assert.ok(low / all < 0.005, `${low}/${all}`);
});

test('같은 씨앗은 같은 판이다', () => {
  for (const level of G.LEVEL_NAMES) assert.deepStrictEqual(G.build(level, 7), G.build(level, 7));
});

test('윤곽은 그림 칸 안에 있고 비어 있지 않다', () => {
  for (const kind of Art.NAMES) {
    for (let v = 0; v < Art.VARIANTS; v++) assert.ok(Art.mask(kind, v).spots.length > 60, `${kind} ${v}`);
  }
});

test('힌트만 따라가도 끝까지 가고, 한 번에 0.2초를 넘지 않는다', () => {
  let worst = 0;
  for (const level of G.LEVEL_NAMES) {
    for (const p of boards[level].slice(0, 40)) {
      const s = R.create(p);
      while (s.status === 'play') {
        const at = Date.now();
        const h = S.hint(s);
        worst = Math.max(worst, Date.now() - at);
        assert.ok(h.code === 'fit' || h.code === 'dig', `${level} ${p.seed} ${h.code}`);
        if (h.code === 'dig' && h.target != null) assert.ok(G.above(p.items, s.gone, h.target).has(h.item));
        assert.ok(R.take(s, h.item).ok);
      }
      assert.strictEqual(s.status, 'win', `${level} ${p.seed}`);
    }
  }
  assert.ok(worst < 200, `${worst}ms`);
});

test('막힌 판은 막혔다고 한다', () => {
  // x를 치우면 a가 드러나지만 보관대가 한 칸이라 y까지는 못 치운다.
  const items = [{ kind: 'a', by: [1, 2], on: [] }, { kind: 'x', by: [], on: [0] }, { kind: 'y', by: [], on: [0] }];
  const s = R.create({ items, boxes: [{ kind: 'a', need: 1 }], rack: 1 });
  assert.deepStrictEqual(S.hint(s), { code: 'dead' });
});

for (const level of G.LEVEL_NAMES) {
  const list = times[level].sort((a, b) => a - b);
  console.log(`  ${level}: 판 만들기 평균 ${(list.reduce((a, b) => a + b, 0) / list.length).toFixed(0)}ms, 최대 ${list[list.length - 1].toFixed(0)}ms`);
}
console.log(`generator: ${passed} passed (난이도마다 ${BOARDS}판)`);
