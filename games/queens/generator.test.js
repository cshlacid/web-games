'use strict';

// 실행: node games/queens/generator.test.js
const R = require('./rules.js');
const S = require('./solver.js');
const G = require('./generator.js');

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed++;
  } else {
    failed++;
    console.log(`실패: ${name}\n  결과 ${a}\n  기대 ${e}`);
  }
}

// 크기마다 몇 판씩 뽑아 생성기가 약속한 것을 전부 확인한다. 판 하나가 밀리초
// 단위라 이 정도는 매번 돌려도 부담이 없다.
const ROUNDS = { 7: 12, 8: 8 };

const problems = {
  shape: 0, uncovered: 0, oversized: 0, notUnique: 0,
  solutionBroken: 0, notLogical: 0, orderBroken: 0,
};

// 구워 두는 크기는 아래 자료 검사가 맡는다. 그 크기는 생성이 느리고 가끔 빈손으로 끝난다.
for (const size of G.SIZES.filter((s) => !G.BAKED_SIZES.includes(s))) {
  for (let i = 0; i < ROUNDS[size]; i++) {
    const puzzle = G.generate(size, { seed: size * 1000 + i });
    if (!puzzle) { problems.shape++; continue; }

    if (!R.wellFormed(puzzle)) problems.shape++;

    const counts = new Array(size).fill(0);
    for (const id of puzzle.regions) counts[id]++;
    if (counts.some((c) => c < 2)) problems.uncovered++;
    if (counts.some((c) => c > G.MAX_REGION[size])) problems.oversized++;

    if (S.solve(puzzle, { limit: 2 }).count !== 1) problems.notUnique++;

    const cells = puzzle.solution.map((c, r) => r * size + c);
    if (!R.validate(puzzle, cells).done) problems.solutionBroken++;

    const logic = S.logicSolve(puzzle);
    if (!logic.solved) problems.notLogical++;
    // 힌트가 이 순서를 그대로 쓴다. 순서에 든 칸이 정답 자리가 아니면 힌트가
    // 틀린 자리를 짚는다.
    if (puzzle.order.length !== size
      || puzzle.order.some((cell) => !cells.includes(cell))) problems.orderBroken++;
  }
}

check('영역 모양이 온전하다', problems.shape, 0);
check('빈 영역도 한 칸짜리 영역도 없다', problems.uncovered, 0);
check('영역 크기가 상한을 넘지 않는다', problems.oversized, 0);
check('모든 판이 유일해다', problems.notUnique, 0);
check('생성기가 들고 있는 정답이 실제로 답이다', problems.solutionBroken, 0);
check('찍지 않고 논리만으로 풀린다', problems.notLogical, 0);
check('힌트 순서가 정답 자리만 담는다', problems.orderBroken, 0);

// --- 씨앗 ---
const a = G.generate(8, { seed: 7 });
const b = G.generate(8, { seed: 7 });
check('같은 씨앗은 같은 판', a.regions, b.regions);
check('다른 씨앗은 다른 판', G.generate(8, { seed: 8 }).regions.join() === a.regions.join(), false);

check('지원하지 않는 크기는 거절한다', (() => {
  try { G.generate(5); return false; } catch { return true; }
})(), true);

// --- 왕관이 둘인 판 ---
{
  const puzzle = G.generateDouble(8, { seed: 3 });
  const cells = R.solutionCells(puzzle);
  check('둘인 판: 만든 판의 모양이 온전하다', R.wellFormed(puzzle), true);
  check('둘인 판: 만든 판은 유일해다', S.solve(puzzle, { limit: 2 }).count, 1);
  check('둘인 판: 정답이 실제로 답이다', R.validate(puzzle, cells).done, true);
  check('둘인 판: 힌트 순서가 정답 자리 전부다', puzzle.order.slice().sort((x, y) => x - y), cells.slice().sort((x, y) => x - y));
  check('둘인 판: 적어 두었다 읽으면 같은 판', G.decodeDouble(8, G.encodeDouble(puzzle)).regions, puzzle.regions);
}

// 구워 둔 판을 모두 본다. 논리 풀이는 10×10 한 판에 1초 가까이 들어 앞의 몇 판만 푼다 —
// 나머지는 굽는 자리에서 이미 통과한 것이고, 여기서는 자료가 깨지지 않았는지를 본다.
{
  const D = require('./doubles.js').DOUBLES;
  const bad = { count: 0, shape: 0, oversized: 0, notUnique: 0, solution: 0, order: 0, logic: 0, long: 0 };
  for (const size of G.DOUBLE_SIZES) {
    if (!D[size] || D[size].length !== (size === 11 ? 60 : 180)) bad.count++;
    D[size].forEach((code, id) => {
      const puzzle = G.decodeDouble(size, code);
      if (!R.wellFormed(puzzle)) bad.shape++;
      const counts = new Array(size).fill(0);
      for (const g of puzzle.regions) counts[g]++;
      if (counts.some((c) => c > G.DOUBLE_CAP[size])) bad.oversized++;
      if (S.solve(puzzle, { limit: 2 }).count !== 1) bad.notUnique++;
      const cells = R.solutionCells(puzzle);
      if (!R.validate(puzzle, cells).done) bad.solution++;
      if (puzzle.order.length !== size * 2) bad.order++;
      if (id < 2 && !S.logicSolve(puzzle).solved) bad.logic++;
      if (id < 2 && S.longestTrial(puzzle) > S.SHORT_TRIAL) bad.long++;
    });
  }
  check('둘인 판 자료: 크기마다 정한 수(8~10은 180판, 11은 60판)', bad.count, 0);
  check('둘인 판 자료: 영역 모양이 온전하다', bad.shape, 0);
  check('둘인 판 자료: 영역 크기가 상한을 넘지 않는다', bad.oversized, 0);
  check('둘인 판 자료: 모두 유일해다', bad.notUnique, 0);
  check('둘인 판 자료: 정답이 실제로 답이다', bad.solution, 0);
  check('둘인 판 자료: 힌트 순서에 왕관이 다 있다', bad.order, 0);
  check('둘인 판 자료: 찍지 않고 풀린다(앞의 두 판씩)', bad.logic, 0);
  check('둘인 판 자료: 가정은 모두 짧다(앞의 두 판씩)', bad.long, 0);

  const first = G.pickDouble(9, -1, () => 0);
  check('방금 푼 판은 건너뛴다', G.pickDouble(9, first.id, () => 0).id !== first.id, true);
}

// 하나인 판도 구워 둔 크기(10×10)는 자료가 온전한지 본다.
{
  const D = require('./singles.js').SINGLES;
  const bad = { count: 0, shape: 0, lone: 0, oversized: 0, notUnique: 0, solution: 0, order: 0, logic: 0 };
  for (const size of G.BAKED_SIZES) {
    if (!D[size] || D[size].length !== 180) bad.count++;
    D[size].forEach((code, id) => {
      const puzzle = G.decodeSingle(size, code);
      if (!R.wellFormed(puzzle)) bad.shape++;
      const counts = new Array(size).fill(0);
      for (const g of puzzle.regions) counts[g]++;
      if (counts.some((c) => c < 2)) bad.lone++;
      if (counts.some((c) => c > G.MAX_REGION[size])) bad.oversized++;
      if (S.solve(puzzle, { limit: 2 }).count !== 1) bad.notUnique++;
      if (!R.validate(puzzle, puzzle.solution.map((c, r) => r * size + c)).done) bad.solution++;
      if (puzzle.order.length !== size) bad.order++;
      if (id < 5 && !S.logicSolve(puzzle).solved) bad.logic++;
    });
  }
  check('하나인 판 자료: 구워 둔 크기마다 180판', bad.count, 0);
  check('하나인 판 자료: 영역 모양이 온전하다', bad.shape, 0);
  check('하나인 판 자료: 한 칸짜리 영역이 없다', bad.lone, 0);
  check('하나인 판 자료: 영역 크기가 상한을 넘지 않는다', bad.oversized, 0);
  check('하나인 판 자료: 모두 유일해다', bad.notUnique, 0);
  check('하나인 판 자료: 정답이 실제로 답이다', bad.solution, 0);
  check('하나인 판 자료: 힌트 순서에 왕관이 다 있다', bad.order, 0);
  check('하나인 판 자료: 찍지 않고 풀린다(앞의 다섯 판)', bad.logic, 0);
}

console.log(`\n${passed}개 통과, ${failed}개 실패`);
process.exit(failed ? 1 : 0);
