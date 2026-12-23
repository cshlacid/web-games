'use strict';

// node games/knit/generator.test.js
const assert = require('assert');
const R = require('./rules.js');
const G = require('./generator.js');
const P = require('./pictures.js');
const fs = require('fs');
const path = require('path');

let passed = 0;
function test(name, fn) { fn(); passed++; }

test('난이도마다 그림이 있고, 모든 글자가 팔레트에 있다', () => {
  for (const level of G.LEVEL_NAMES) {
    const { w, h } = G.LEVELS[level];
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
    const fits = (p) => G.LEVEL_NAMES.some((l) => G.LEVELS[l].w === p.rows[0].length && G.LEVELS[l].h === p.rows.length);
  assert.ok(P.PICTURES.every(fits), '어느 난이도에도 맞지 않는 크기의 그림이 있다');
  assert.strictEqual(new Set(P.PICTURES.map((p) => p.id)).size, P.PICTURES.length, '그림 id가 겹친다');
  for (const p of P.PICTURES.filter((p) => p.photo)) {
    assert.ok(fs.existsSync(path.join(__dirname, p.photo)), `${p.id}: ${p.photo}가 없다`);
  }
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

        // 다 시도하고 뒤바꾸지 않은 줄로 돌아온 판은 순서대로 올리면 풀리게 만들어졌다.
        // 40×45에서는 그런 판의 갈래가 풀이기의 상한을 넘기도 해 따로 따지지 않는다.
        if (puzzle.shuffle === 0) continue;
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

test('묶어 뽑은 순서도 한 칸짜리 대기 자리로 다 떠진다', () => {
  for (const [index, picture] of G.picturesFor('hidden').entries()) {
    const pic = G.parsePicture(picture);
    const sequence = G.buildSequence(pic, G.mulberry32(index + 1), G.LEVELS.hidden.spool, true);
    const s = R.newState({ w: pic.w, h: pic.h, cells: pic.cells, lanes: [sequence.map((x, i) => ({ ...x, id: i }))], rack: 1 });
    for (let i = 0; i < sequence.length; i++) {
      assert.ok(!R.take(s, 0).error, `${pic.id} ${i}번째를 올릴 자리가 없다`);
      R.runToIdle(s);
    }
    assert.ok(R.won(s), pic.id);
  }
});

test('판 하나는 폰에서 기다리지 않을 만큼 빨리 만든다', () => {
  const start = Date.now();
  for (let i = 0; i < 30; i++) G.generate('hard', 1000 + i);
  assert.ok((Date.now() - start) / 30 < 50, '판 하나에 50ms 넘게 걸린다');
});

test('다음 그림은 아직 안 뜬 것부터, 다 떴으면 바로 앞 그림만 피한다', () => {
  const pictures = G.picturesFor('easy');
  const rng = G.mulberry32(7);
  const allButTwo = pictures.slice(2).map((p) => p.id);
  for (let i = 0; i < 50; i++) {
    const index = G.nextPicture('easy', allButTwo, null, rng);
    assert.ok(index === 0 || index === 1, `이미 뜬 그림 ${index}을 골랐다`);
  }
  // 남은 하나가 바로 앞 판이면 이미 뜬 것 가운데서 고른다.
  const allButOne = pictures.slice(1).map((p) => p.id);
  for (let i = 0; i < 50; i++) assert.notStrictEqual(G.nextPicture('easy', allButOne, 0, rng), 0);
  const all = pictures.map((p) => p.id);
  for (let i = 0; i < 50; i++) assert.notStrictEqual(G.nextPicture('easy', all, 3, rng), 3);
});

console.log(`generator: ${passed} passed`);
