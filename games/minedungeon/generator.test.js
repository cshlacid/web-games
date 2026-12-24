'use strict';

// node games/minedungeon/generator.test.js
const assert = require('assert');
const R = require('./rules.js');
const S = require('./solver.js');
const G = require('./generator.js');

for (let f = 0; f < G.FLOORS.length; f++) {
  const floor = G.FLOORS[f];
  for (let seed = 0; seed < 30; seed++) {
    const { board, tries } = G.make(f, seed);
    assert.ok(tries < 60, `${f + 1}층에서 ${tries}번 만들었다`);
    floor.counts.forEach((count, at) => {
      assert.strictEqual(board.levels.filter((lv) => lv === at + 1).length, count);
    });
    const s = R.start(board);
    assert.ok(R.hidden(s).length <= floor.w * floor.h - 9, '처음부터 읽을 숫자가 있다');
    assert.ok(S.playOut(board).won, '보이는 것만으로 끝난다');
    if (seed < 3) assert.deepStrictEqual(G.make(f, seed).board, board, '같은 씨앗이면 같은 판');
  }
}

// 순서에 여유가 있다: 숫자를 읽어 안 죽는 칸만 열면, 순서를 아무렇게나 골라도 열에 여덟은 끝난다.
// 이 아래로 내려가면 잡는 순서가 하나로 굳은 판이라는 뜻이다(CLAUDE.md의 표).
const random = G.rng(11);
const anyOrder = (able) => able[Math.floor(random() * able.length)];
for (let f = 0; f < G.FLOORS.length; f++) {
  let won = 0;
  for (let k = 0; k < 90; k++) if (S.playOut(G.make(f, k % 30).board, anyOrder).won) won += 1;
  assert.ok(won >= 72, `${f + 1}층은 순서를 안 따지면 90번 중 ${won}번만 끝난다`);
}

console.log('generator: ok');
