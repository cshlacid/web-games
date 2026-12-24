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

console.log('generator: ok');
