'use strict';

// node games/eyesbelow/solver.test.js
const assert = require('assert');
const R = require('./rules.js');
const S = require('./solver.js');
const G = require('./generator.js');

const has = (mask, lv) => Boolean(mask & S.bit(lv));

function board(rows, kind, extra) {
  const text = rows.join('');
  return {
    w: rows[0].length, h: rows.length,
    levels: Array.from(text, (c) => (c === 'S' ? 0 : Number(c))),
    kinds: new Array(text.length).fill(kind || 'sum'),
    start: text.indexOf('S'), hp: 4, ease: 1, ...extra,
  };
}

// --- 규칙마다 한 번씩 ---
{
  // 숫자 하나: 합이 2면 둘레에 3 이상은 없다.
  const s = R.start(board(['200', '0S0', '000', '005']));
  const c = S.blank(s);
  S.sweep(s, c, (changes, why) => {
    assert.strictEqual(why.code, 'sum');
    for (const [i, mask] of changes) c[i] &= mask;
    return true;
  });
  assert.strictEqual(S.top(c[0]), 2);
}
{
  // 가장 센 놈: 들어갈 칸이 하나뿐이면 거기다.
  const s = R.start(board(['3S'], 'max'));
  assert.strictEqual(S.narrow(s, S.blank(s))[0], S.bit(3));
}
{
  // 마릿수: 닫힌 칸 수와 같으면 모두 괴물이다.
  const s = R.start(board(['1S2'], 'count'));
  const c = S.narrow(s, S.blank(s));
  assert.ok(!has(c[0], 0) && !has(c[2], 0));
}

{
  // 가장 약한 놈이 2면 1은 없고, 2가 들어갈 칸이 하나뿐이면 거기다.
  const s = R.start(board(['3S2', '000'], 'min'));
  const c = S.blank(s);
  c[0] &= ~S.bit(2);
  S.narrow(s, c);
  assert.ok(!has(c[0], 1) && has(c[0], 0) && has(c[0], 3));
  const one = R.start(board(['2S'], 'min'));
  assert.strictEqual(S.narrow(one, S.blank(one))[0], S.bit(2));
}

{
  // 센 둘의 합이 3이면 3 하나이거나 2와 1이다. 한 칸이 1 이하면 다른 칸이 2 이상이다.
  const s = R.start(board(['1S2'], 'top2'));
  const c = S.blank(s);
  c[0] = S.bit(0) | S.bit(1);
  S.narrow(s, c);
  assert.ok(has(c[2], 2) && !has(c[2], 0) && !has(c[2], 1) && !has(c[2], 4));
}
{
  // 어림 숫자: 보이는 값보다 2 넘게 센 놈은 없다.
  const s = R.start(board(['200', '0S0', '000', '005'], 'about'));
  const c = S.blank(s);
  S.sweep(s, c, (changes, why) => {
    assert.strictEqual(why.code, 'about');
    for (const [i, mask] of changes) c[i] &= mask;
    return true;
  });
  assert.ok(has(c[0], 2) && !has(c[0], 5));
}
{
  // 같은 레벨끼리 맞닿지 않는 판: 잡은 1의 둘레에는 1이 없다.
  const s = R.start(board(['S10', '002'], 'sum', { apart: true }));
  R.openCell(s, 1);
  assert.ok(!has(S.narrow(s, S.blank(s))[5], 1));
}
{
  // 남은 마릿수를 숨긴 판에서는 그것으로 좁히지 않는다.
  const rows = ['S00', '002', '000', '001'];
  const why = (extra) => {
    const codes = [];
    const s = R.start(board(rows, 'sum', extra));
    R.openCell(s, 11); // 하나뿐인 레벨 1을 잡는다
    S.sweep(s, S.blank(s), (_, { code }) => { codes.push(code); return false; });
    return codes;
  };
  assert.ok(why({}).includes('tallyGone'));
  assert.ok(!why({ untold: true }).includes('tallyGone'));
  // 있는 레벨은 단추에 다 있으므로 처음부터 안다.
  const s = R.start(board(rows, 'sum', { untold: true }));
  assert.strictEqual(S.blank(s)[11], S.bit(0) | S.bit(1) | S.bit(2));
}

// --- 좁힌 후보에 늘 정답이 들어 있고, 두는 내내 최악이어도 사는 칸만 연다 ---
//
// 이 둘이 "찍지 않아도 끝난다"의 뜻이다. 층마다 아무렇게나 뿌린 판(거르지 않은 판 포함)으로 본다.
for (let f = 0; f < G.FLOORS.length; f++) {
  for (let seed = 0; seed < 12; seed++) {
    const b = G.scatter(G.FLOORS[f], G.rng(seed * 31 + f));
    const s = R.start(b);
    const c = S.blank(s);
    while (!s.won && !s.lost) {
      S.sync(s, c);
      S.narrow(s, c);
      for (const i of R.hidden(s)) assert.ok(has(c[i], b.levels[i]), `${f + 1}층 씨앗 ${seed} 칸 ${i}`);
      const move = S.choose(s, c);
      if (!move) break;
      if (move.levelUp) assert.ok(R.levelUp(s));
      else if (move.eat !== undefined) assert.ok(R.eat(s, move.eat));
      else if (move.strike) { assert.ok(R.strike(s)); c.splice(0, c.length, ...S.blank(s)); }
      else {
        assert.ok(S.top(c[move.open]) < s.hp);
        assert.ok(!R.openCell(s, move.open).died);
      }
    }
  }
}

// --- 풀이기는 닫힌 칸의 레벨을 엿보지 않는다 ---
//
// 보이는 것이 똑같은 두 판을 주면 고르는 수도 같아야 한다.
{
  const a = R.start(board(['12', 'S0']));
  const b = R.start(board(['21', 'S0']));
  assert.strictEqual(R.clue(a, 2), R.clue(b, 2));
  const pick = (s) => S.choose(s, S.narrow(s, S.blank(s)));
  assert.deepStrictEqual(pick(a), pick(b));
}

// --- 보스 ---
{
  // 페이즈 보스를 치면 그때까지 좁힌 것을 비운다. 그래도 새 숫자만으로 끝까지 간다.
  for (let seed = 1; seed <= 6; seed++) {
    const s = R.start(G.make(99, seed).board);
    S.finish(s);
    assert.deepStrictEqual([s.won, s.hits], [true, 3]);
  }
}

// --- 힌트 ---
{
  // 어긋난 표시부터 짚는다.
  const s = R.start(board(['3S2', '000']));
  const marks = new Array(6).fill(0);
  marks[0] = S.bit(1);
  assert.deepStrictEqual(S.hint(s, marks), { kind: 'wrong', cells: [0] });
}
// 힌트만 따라가면 어느 층이든 끝까지 간다. 힌트마다 판이 바뀌므로 제자리걸음도 없다.
for (let f = 0; f < G.FLOORS.length; f++) {
  for (let seed = 1; seed <= 2; seed++) {
    const { board: b } = G.make(f, seed);
    const s = R.start(b);
    const marks = new Array(b.w * b.h).fill(0);
    let count = 0;
    while (!s.won) {
      const h = S.hint(s, marks);
      assert.ok(++count < 700, '제자리걸음');
      assert.ok(['marks', 'open', 'levelUp', 'eat', 'strike'].includes(h.kind), `${f + 1}층 씨앗 ${seed}: ${h.kind}`);
      if (h.kind === 'marks') {
        for (const [i, mask] of h.cells) {
          assert.notStrictEqual(marks[i], mask);
          assert.ok(has(mask, b.levels[i]));
          marks[i] = mask;
        }
      } else if (h.kind === 'levelUp') R.levelUp(s);
      else if (h.kind === 'strike') assert.ok(R.strike(s));
      else if (h.kind === 'eat') assert.ok(R.eat(s, h.cell));
      else {
        assert.ok(b.levels[h.cell] <= h.worst);
        assert.ok(!R.openCell(s, h.cell).died);
      }
      assert.ok(!s.lost);
    }
  }
}

console.log('solver: ok');
