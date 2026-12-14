'use strict';

// node games/knit/generator.test.js
const assert = require('assert');
const R = require('./rules.js');
const G = require('./generator.js');
const P = require('./pictures.js');

let passed = 0;
function test(name, fn) { fn(); passed++; }

test('난이도마다 그림이 있고, 모든 글자가 팔레트에 있다', () => {
  let counted = 0;
  for (const level of G.LEVEL_NAMES) {
    const { w, h } = G.LEVELS[level];
    counted += G.nativeFor(level).length;
    const pictures = G.picturesFor(level);
    assert.ok(pictures.length >= 2, `${level}에 그림이 모자란다`);
    for (const pic of pictures) {
      for (const row of pic.rows) {
        assert.strictEqual(row.length, w, `${level} ${pic.id}: ${row}`);
        for (const ch of row) assert.ok(ch in pic.palette, `${pic.id}: ${ch}`);
      }
      assert.strictEqual(pic.rows.length, h, `${level} ${pic.id}`);
    }
  }
  assert.strictEqual(counted, P.PICTURES.length, '어느 난이도에도 맞지 않는 크기의 그림이 있다');
  assert.strictEqual(new Set(P.PICTURES.map((p) => p.id)).size, P.PICTURES.length, '그림 id가 겹친다');
});

test('두 배로 키운 그림은 코 하나가 2×2가 된다', () => {
  const big = G.doubled({ id: 'x', palette: { '.': '#fff', a: '#000' }, rows: ['.a', 'a.'] });
  assert.deepStrictEqual(big.rows, ['..aa', '..aa', 'aa..', 'aa..']);
  assert.strictEqual(G.picturesFor('hard').length, G.nativeFor('hard').length + G.nativeFor('easy').length);
  assert.strictEqual(G.picturesFor('veryhard').length, G.nativeFor('veryhard').length + G.nativeFor('normal').length);
});

// 판마다: 색별 실과 코의 수가 같고, 풀이기가 찾은 길을 규칙대로 따라 두면 다 떠진다.
test('모든 그림·난이도에서 판이 만들어지고 풀린다', () => {
  for (const level of G.LEVEL_NAMES) {
    for (let index = 0; index < G.picturesFor(level).length; index++) {
      for (let seed = 1; seed <= 8; seed++) {
        const puzzle = G.generate(level, seed * 31 + index, index);
        assert.ok(puzzle, `${level} ${index} ${seed}`);
        assert.strictEqual(puzzle.rack, G.LEVELS[level].rack);
        assert.strictEqual(puzzle.w * puzzle.h, G.LEVELS[level].w * G.LEVELS[level].h);

        const need = {};
        for (const c of puzzle.cells) need[c] = (need[c] || 0) + 1;
        const have = {};
        for (const spool of puzzle.lanes.flat()) have[spool.color] = (have[spool.color] || 0) + spool.size;
        assert.deepStrictEqual(have, need, '색마다 실과 코의 수가 같아야 한다');

        const path = [];
        assert.strictEqual(G.solve(puzzle, puzzle.rack, 100000, path), true);
        const s = R.newState(puzzle);
        for (const lane of path) {
          R.runToIdle(s);
          assert.ok(!R.take(s, lane).error);
        }
        R.runToIdle(s);
        assert.ok(R.won(s), `${level} ${index} ${seed}`);
      }
    }
  }
});

test('한 칸짜리 대기 자리로 순서대로 두면 다 떠진다(정답 순서의 성질)', () => {
  const pic = G.parsePicture(G.picturesFor('normal')[0]);
  const sequence = G.buildSequence(pic, G.mulberry32(7), G.LEVELS.normal.spool);
  const puzzle = { w: pic.w, h: pic.h, cells: pic.cells, lanes: [sequence.map((s, i) => ({ ...s, id: i }))], rack: 1 };
  const s = R.newState(puzzle);
  for (let i = 0; i < sequence.length; i++) {
    assert.ok(!R.take(s, 0).error, `${i}번째를 올릴 자리가 없다`);
    R.runToIdle(s);
  }
  assert.ok(R.won(s));
});

test('판 하나는 폰에서 기다리지 않을 만큼 빨리 만든다', () => {
  const start = Date.now();
  for (let i = 0; i < 30; i++) G.generate('hard', 1000 + i);
  assert.ok((Date.now() - start) / 30 < 50, '판 하나에 50ms 넘게 걸린다');
});

console.log(`generator: ${passed} passed`);
