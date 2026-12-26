'use strict';

// node games/eyesbelow/generator.test.js
const assert = require('assert');
const R = require('./rules.js');
const S = require('./solver.js');
const G = require('./generator.js');

for (let f = 0; f < G.FLOORS.length; f++) {
  const floor = G.FLOORS[f];
  for (let seed = 0; seed < 12; seed++) {
    const { board, tries } = G.make(f, seed);
    assert.ok(tries < 60, `${f + 1}층에서 ${tries}번 만들었다`);
    floor.counts.forEach((count, at) => {
      assert.strictEqual(board.levels.filter((lv) => lv === at + 1).length, count);
    });
    const s = R.start(board);
    assert.ok(R.hidden(s).length <= floor.w * floor.h - 9 - board.kinds.filter(R.solid).length, '처음부터 읽을 숫자가 있다');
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
  for (let k = 0; k < 36; k++) if (S.playOut(G.make(f, k % 12).board, anyOrder).won) won += 1;
  assert.ok(won >= 28, `${f + 1}층은 순서를 안 따지면 36번 중 ${won}번만 끝난다`);
}

// 방의 모양: 좌우와 위아래가 같고, 시작 칸 둘레에는 벽이 없다.
const Rooms = require('./rooms.js');
for (const floor of G.FLOORS) {
  const { w, h, room = 'open' } = floor;
  const walls = Rooms.walls(room, w, h);
  walls.forEach((wall, i) => assert.strictEqual(wall, walls[w * h - 1 - i]));
  const board = G.scatter(floor, G.rng(1));
  assert.ok(R.scope(board, board.start).length === 8, `${room} ${w}×${h}: 시작 칸이 막혔다`);

  // 떨어져 나간 구석은 옆 숫자가 하나도 짚어 주지 못한다.
  const seen = new Set([walls.findIndex((wall) => !wall)]);
  for (const c of seen) {
    for (let y = Math.max(0, Math.floor(c / w) - 1); y <= Math.min(h - 1, Math.floor(c / w) + 1); y++) {
      for (let x = Math.max(0, (c % w) - 1); x <= Math.min(w - 1, (c % w) + 1); x++) {
        if (!walls[y * w + x]) seen.add(y * w + x);
      }
    }
  }
  assert.strictEqual(seen.size, walls.filter((wall) => !wall).length, `${room} ${w}×${h}: 떨어진 칸이 있다`);
}
assert.strictEqual(G.FLOORS.length, 100);

// 보스의 자리(사용자가 정했다)와, 그 층의 가장 센 놈이라는 것
G.FLOORS.forEach(({ boss, counts }, f) => {
  const n = f + 1;
  assert.strictEqual(boss && boss.kind, n % 10 ? undefined : n === 100 ? 'phase' : n === 50 ? 'seal' : 'hidden');
  if (!boss) return;
  const { board } = G.make(f, 7);
  if (boss.kind === 'hidden') {
    assert.ok(boss.level > counts.length && boss.level <= R.LIMIT);
    assert.strictEqual(board.levels.filter((lv) => lv === boss.level).length, 1);
    return;
  }
  const { at, keeper } = board.boss;
  assert.ok(at.length === 4 && at.every((i) => board.kinds[i] === R.LAIR && !board.levels[i]));
  if (boss.kind === 'seal') assert.strictEqual(board.levels.filter((lv) => lv === keeper).length, 3);
  else assert.deepStrictEqual(boss.sets[0], G.FLOORS[f].clues, '첫 모습의 단서가 그 층의 단서다');
});

// 층에 걸린 규칙이 판에 그대로 있다.
for (const [f, floor] of G.FLOORS.entries()) {
  const { board } = G.make(f, 5);
  assert.strictEqual(board.kinds.filter((kind) => kind === 'herb').length, floor.herbs || 0);
  assert.ok(board.kinds.every((kind, i) => kind !== 'herb' || !board.levels[i]), '약초 칸에는 괴물이 없다');
  assert.strictEqual(Boolean(board.untold), Boolean(floor.untold));
  if (!floor.apart) continue;
  board.levels.forEach((lv, i) => assert.ok(!lv || R.around(board, i).every((j) => board.levels[j] !== lv), `${f + 1}층: 같은 레벨이 맞닿았다`));
}

console.log('generator: ok');
