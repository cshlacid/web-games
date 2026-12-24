'use strict';

// node games/minedungeon/rules.test.js
const assert = require('assert');
const R = require('./rules.js');

// 줄로 적은 판. 숫자가 레벨이고 S가 시작 칸이다.
function board(rows, extra) {
  const text = rows.join('');
  return {
    w: rows[0].length, h: rows.length,
    levels: Array.from(text, (c) => (c === 'S' ? 0 : Number(c))),
    kinds: new Array(text.length).fill('sum'),
    start: text.indexOf('S'), hp: 4, ease: 1, ...extra,
  };
}
const fill = (b, kind) => ({ ...b, kinds: b.kinds.map(() => kind) });

// --- 단서 ---
{
  const b = board(['1000', '0S20', '0003']);
  const s = R.start(b);
  assert.deepStrictEqual(Array.from(s.open).filter(Boolean).length, 1, '숫자가 있으면 시작 칸만 열린다');
  assert.strictEqual(R.clue(s, 5), 3);
  assert.strictEqual(R.clue(R.start(fill(b, 'max')), 5), 2);
  assert.strictEqual(R.clue(R.start(fill(b, 'count')), 5), 2);
  assert.strictEqual(R.clue(R.start(fill(b, 'cross')), 5), 2, '십자는 대각선의 1을 세지 않는다');
}
{
  // 십자는 두 칸까지만 간다.
  const s = R.start(fill(board(['S0012']), 'cross'));
  assert.strictEqual(R.clue(s, 2), 3);
  assert.deepStrictEqual(R.scope(s.board, 2).sort(), [0, 1, 3, 4]);
}

{
  // 대각은 비스듬히 두 칸까지. 가장 약한 놈은 빈 칸을 세지 않는다.
  const s = R.start(fill(board(['S000', '0200', '0030', '0000']), 'diag'));
  assert.strictEqual(R.clue(s, 0), 5);
  const m = R.start(fill(board(['2S3', '000']), 'min'));
  assert.strictEqual(R.clue(m, 1), 2);
  R.openCell(m, 0);
  assert.strictEqual(R.clue(m, 1), 3, '약한 놈을 잡으면 그다음 놈이 드러난다');
}

// --- 벽 ---
{
  const b = fill(board(['S0012']), 'cross');
  b.kinds[3] = R.WALL;
  b.levels[3] = 0;
  const s = R.start(b);
  assert.deepStrictEqual(R.scope(b, 2).sort(), [0, 1], '십자는 벽 너머를 보지 못한다');
  assert.ok(!R.hidden(s).includes(3), '벽은 열 칸이 아니다');
  assert.ok(!s.open[4], '벽이 옆 칸을 저절로 열지 않는다');
}

// --- 흐린 숫자 ---
{
  const b = board(['0S0', '000', '002']);
  b.kinds[1] = 'sum';
  b.kinds[4] = 'blur';
  const s = R.start(b);
  assert.strictEqual(R.clue(s, 4), null, '0이 아니라 모르는 것이다');
  const alone = board(['S0', '00']);
  alone.kinds.fill('blur');
  assert.strictEqual(R.hidden(R.start(alone)).length, 3, '흐린 칸은 둘레가 비었어도 저절로 열지 않는다');
}

// --- 잡은 괴물은 숫자에서 빠지고, 0이 되면 둘레가 저절로 열린다 ---
{
  const s = R.start(board(['S100', '0000', '0003']));
  assert.strictEqual(R.clue(s, 0), 1);
  const seen = R.openCell(s, 1);
  assert.strictEqual(seen.level, 1);
  assert.strictEqual(R.clue(s, 0), 0);
  assert.ok(s.open[4] && s.open[5], '0이 된 칸의 둘레가 열린다');
  assert.ok(!s.open[11], '괴물은 저절로 열리지 않는다');
  assert.strictEqual(s.hp, 3);
  assert.strictEqual(s.xp, 1);
}

// --- 가장 센 놈을 잡으면 그다음 놈이 드러난다 ---
{
  const s = R.start(fill(board(['3S2', '000']), 'max'));
  assert.strictEqual(R.clue(s, 1), 3);
  R.openCell(s, 0);
  assert.strictEqual(R.clue(s, 1), 2);
}

// --- 체력이 0이 되면 진다 ---
{
  const s = R.start(board(['3S4']));
  assert.ok(R.bears(s, 3) && !R.bears(s, 4));
  assert.ok(!R.openCell(s, 0).died);
  assert.strictEqual(s.hp, 1);
  assert.ok(R.levelUp(s), '4에서 1을 깎은 3이면 올린다');
  assert.strictEqual(s.hp, 5);
  assert.strictEqual(s.max, 5);
  assert.strictEqual(s.xp, 0);
  R.openCell(s, 2);
  assert.ok(s.won);
}
for (const level of [4, 5]) {
  const s = R.start(board([`${level}S1`]));
  assert.ok(R.openCell(s, 0).died, `체력 4로 레벨 ${level}`);
  assert.strictEqual(s.hp, 0);
  assert.ok(s.lost && !s.stuck);
  assert.strictEqual(R.openCell(s, 2), null, '진 뒤에는 열리지 않는다');
}

// --- 레벨업 값 ---
{
  const s = R.start(board(['2S1']));
  assert.strictEqual(R.need(s), 3);
  R.openCell(s, 0);
  assert.ok(!R.levelUp(s), '경험치가 모자라면 올리지 못한다');
  const e = R.start(board(['2S1'], { ease: 2 }));
  R.openCell(e, 0);
  assert.ok(R.levelUp(e));
}

// --- 더 둘 수 없으면 거기서 끝난다 ---
{
  const s = R.start(board(['2S2']));
  R.openCell(s, 0);
  assert.ok(s.lost && s.stuck, '체력 2에 레벨 2만 남았고 경험치는 2다');
  // 빈 칸이 하나라도 숨어 있으면 아직 끝이 아니다.
  const t = R.start(board(['2S200', '00000']));
  R.openCell(t, 0);
  assert.ok(!t.lost);
}

console.log('rules: ok');
