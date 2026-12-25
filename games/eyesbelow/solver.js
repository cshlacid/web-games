'use strict';

// 보이는 것만으로 좁히는 풀이기. 생성기가 판을 거를 때와 화면의 힌트가 같은 것을 쓴다.
//
// 칸마다 가능한 레벨을 비트로 든다(비트 0 = 빈 칸, 비트 n = 레벨 n). 정답(`board.levels`)은
// 이미 연 칸과 숫자를 읽을 때만 본다 — 닫힌 칸의 레벨을 들여다보면 "찍지 않아도 된다"는
// 약속이 거짓이 된다.
//
// **규칙은 사람이 손으로 하는 것만 둔다.** 숫자 하나, 겹친 숫자 둘, 남은 마릿수. 셋 이상을
// 엮어야 풀리는 판은 생성기에서 버려진다.
(function (root) {

const R = typeof module !== 'undefined' && module.exports
  ? require('./rules.js')
  : root.EyesBelowRules;

const FULL = (1 << (R.LIMIT + 1)) - 1;
const bit = (lv) => 1 << lv;
const top = (mask) => 31 - Math.clz32(mask);
const low = (mask) => 31 - Math.clz32(mask & -mask);
// lo 이상 hi 이하만 남기는 가림.
const between = (lo, hi) => (hi < lo || hi < 0 ? 0
  : ((1 << (Math.min(hi, R.LIMIT) + 1)) - 1) & ~((1 << Math.max(lo, 0)) - 1));

// 그 판에 있는 레벨. 후보 단추가 그것뿐이므로 처음부터 아는 정보다.
const masks = new WeakMap();
function listed(board) {
  if (!masks.has(board.levels)) masks.set(board.levels, board.levels.reduce((mask, lv) => mask | bit(lv), 1));
  return masks.get(board.levels);
}

function blank(state) {
  const all = listed(state.board);
  return Array.from(state.open, (open, i) => (open ? bit(state.board.levels[i]) : all));
}

// 열린 칸마다 { at, read, value, cells }. 닫힌 칸이 하나도 안 걸린 숫자는 뺀다.
function facts(state) {
  const out = [];
  for (let i = 0; i < state.open.length; i++) {
    const read = R.readOf(state.board, i);
    if (!state.open[i] || read === 'none') continue;
    const cells = R.scope(state.board, i).filter((j) => !state.open[j]);
    if (!cells.length) continue;
    out.push({ at: i, read, value: R.clue(state, i), cells });
  }
  return out;
}

// 칸 묶음 하나가 value를 만족하도록 칸마다 남길 수 있는 레벨. 바뀌는 칸만 [칸, 비트]로.
function fit(read, value, cells, cands) {
  // 한 칸이 두 까닭으로 좁혀질 수 있어 모아 두었다가 한 번만 내보낸다.
  const kept = new Map();
  const put = (i, mask) => kept.set(i, (kept.has(i) ? kept.get(i) : cands[i]) & mask);
  if (read === 'sum') {
    let lo = 0;
    let hi = 0;
    for (const i of cells) { lo += low(cands[i]); hi += top(cands[i]); }
    for (const i of cells) {
      put(i, between(value - (hi - top(cands[i])), value - (lo - low(cands[i]))));
    }
  } else if (read === 'max') {
    const able = cells.filter((i) => cands[i] & bit(value));
    for (const i of cells) put(i, between(0, value));
    if (able.length === 1) put(able[0], bit(value));
  } else if (read === 'min') {
    // 괴물이 있다면 이보다 약하지 않고, 어딘가에 꼭 이만한 놈이 하나는 있다.
    const able = cells.filter((i) => cands[i] & bit(value));
    for (const i of cells) put(i, 1 | between(value, R.LIMIT));
    if (able.length === 1) put(able[0], bit(value));
  } else if (read === 'about') {
    // 실제 합은 보이는 값보다 1 크거나 1 작고, 0은 아니다.
    const from = value === 1 ? 2 : value - 1;
    let lo = 0;
    let hi = 0;
    for (const i of cells) { lo += low(cands[i]); hi += top(cands[i]); }
    for (const i of cells) {
      put(i, between(from - (hi - top(cands[i])), value + 1 - (lo - low(cands[i]))));
    }
  } else if (read === 'top2') {
    // 센 둘을 큰 것부터 (a, b)로 갈라 보고, 어느 갈래에서든 될 수 있는 레벨만 남긴다.
    const keep = new Map(cells.map((i) => [i, 0]));
    for (let a = Math.min(value, R.LIMIT); a * 2 >= value; a--) {
      const b = value - a;
      const under = between(0, b);
      for (const i of cells) {
        if (!(cands[i] & bit(a))) continue;
        const rest = cells.filter((j) => j !== i);
        if (rest.some((j) => !(cands[j] & under))) continue;
        const able = rest.filter((j) => cands[j] & bit(b));
        if (b && !able.length) continue;
        keep.set(i, keep.get(i) | bit(a));
        for (const j of rest) keep.set(j, keep.get(j) | (b && able.length === 1 && able[0] === j ? bit(b) : under));
      }
    }
    for (const [i, mask] of keep) put(i, mask);
  } else {
    const sure = cells.filter((i) => !(cands[i] & 1));
    const able = cells.filter((i) => cands[i] !== 1);
    if (sure.length === value) for (const i of able) if (cands[i] & 1) put(i, 1);
    if (able.length === value) for (const i of able) put(i, FULL & ~1);
  }
  return [...kept].filter(([i, mask]) => mask !== cands[i]);
}

// 규칙을 쉬운 것부터 보고, 무언가 좁혀지는 자리를 만날 때마다 visit(바뀐 칸들, 까닭)을
// 부른다. visit이 true를 돌려주면 거기서 멈춘다(힌트는 한 걸음만 필요하다).
function sweep(state, cands, visit) {
  const list = facts(state);

  for (const f of list) {
    const changes = fit(f.read, f.value, f.cells, cands);
    if (changes.length && visit(changes, { code: f.read, at: [f.at], value: f.value })) return true;
  }

  // 같은 레벨끼리 맞닿지 않는 판: 레벨이 정해진 괴물의 둘레에는 그 레벨이 없다.
  if (state.board.apart) {
    for (let i = 0; i < cands.length; i++) {
      const mask = cands[i];
      if (mask === 1 || low(mask) !== top(mask) || R.solid(state.board.kinds[i])) continue;
      const changes = R.around(state.board, i).filter((j) => !state.open[j] && cands[j] & mask).map((j) => [j, cands[j] & ~mask]);
      if (changes.length && visit(changes, { code: 'apart', at: [i], value: top(mask) })) return true;
    }
  }

  // 남은 마릿수: 다 잡은 레벨은 빼고, 어떤 레벨이 들어갈 칸이 마릿수와 같으면 그 칸들이다.
  const cells = R.hidden(state);
  const rest = state.board.untold ? [] : R.tally(state);
  for (let lv = 0; lv < rest.length; lv++) {
    const able = cells.filter((i) => cands[i] & bit(lv));
    let changes = [];
    if (!rest[lv]) changes = able.map((i) => [i, cands[i] & ~bit(lv)]);
    else if (able.length === rest[lv]) {
      changes = able.filter((i) => cands[i] !== bit(lv)).map((i) => [i, bit(lv)]);
    }
    if (changes.length && visit(changes, { code: rest[lv] ? 'tallyOnly' : 'tallyGone', at: [], value: lv })) return true;
  }

  // 한 숫자의 칸이 다른 숫자의 칸 안에 다 들어 있으면, 남는 칸이 두 숫자의 차이를 맡는다.
  // 합과 마릿수만 빼기가 된다. 나머지는 숫자 하나 규칙이 이미 다 말해 준다.
  for (const a of list) {
    if (a.read !== 'sum' && a.read !== 'count') continue;
    for (const b of list) {
      if (a === b || a.read !== b.read || a.cells.length >= b.cells.length) continue;
      if (!a.cells.every((i) => b.cells.includes(i))) continue;
      const extra = b.cells.filter((i) => !a.cells.includes(i));
      const changes = fit(a.read, b.value - a.value, extra, cands);
      if (changes.length && visit(changes, { code: 'pair', at: [b.at, a.at], value: b.value - a.value })) return true;
    }
  }
  return false;
}

// 더 좁혀지지 않을 때까지 돌린다. cands를 제자리에서 고친다.
function narrow(state, cands) {
  for (let changed = true; changed;) {
    changed = false;
    sweep(state, cands, (changes) => {
      for (const [i, mask] of changes) if ((cands[i] & mask) !== cands[i]) { cands[i] &= mask; changed = true; }
      return false;
    });
  }
  return cands;
}

function sync(state, cands) {
  for (let i = 0; i < cands.length; i++) if (state.open[i]) cands[i] = bit(state.board.levels[i]);
}

// 다음 한 수. 최악이어도 사는 칸만 고른다.
//   빈 칸으로 확정된 칸 → 싸워도 사는 칸 → 약초나 레벨업 → 없음(null)
// 레벨업을 뒤로 미루는 것은 체력을 가득 채우는 것이라 남은 체력만큼 손해이기 때문이다.
function choose(state, cands, order) {
  const cells = R.hidden(state);
  const free = cells.find((i) => cands[i] === 1);
  if (free !== undefined) return { open: free };
  const able = cells.filter((i) => R.bears(state, top(cands[i])));
  // 보스는 레벨을 이미 아는 가장 센 놈이라, 버틸 수 있으면 먼저 친다. order가 고를 때는 -1로 끼워 넣는다.
  if (R.canStrike(state)) {
    const pick = order ? order([...able, -1], cands, state) : -1;
    return pick < 0 ? { strike: true } : { open: pick };
  }
  if (able.length) return { open: (order || byWaste)(able, cands, state) };
  return refills(state, cands, cells)[0] || null;
}

// 체력을 채우는 길. 약초로 버틸 칸이 생기면 약초부터다 — 레벨업은 가득 채우므로 뒤로 미룰수록 이득이다.
function refills(state, cands, cells) {
  const herb = state.hp < state.max ? R.herbs(state)[0] : undefined;
  const out = R.canLevel(state) ? [{ levelUp: true }] : [];
  if (herb === undefined) return out;
  const hp = Math.min(state.max, state.hp + R.HEAL);
  const boss = R.lair(state);
  if (cells.some((i) => top(cands[i]) < hp) || (boss && !boss.seals && boss.power < hp)) out.unshift({ eat: herb }); else out.push({ eat: herb });
  return out;
}

function apply(state, move) {
  if (move.levelUp) R.levelUp(state);
  else if (move.strike) R.strike(state);
  else if (move.eat !== undefined) R.eat(state, move.eat);
  else R.openCell(state, move.open);
}

// 레벨이 정해진 센 놈부터. 체력을 0에 가깝게 다 쓰고 레벨업해야 버리는 체력이 적다.
// 정해지지 않은 칸은 폭이 좁은 것을 앞세운다.
function byWaste(able, cands) {
  let best = able[0];
  let score = Infinity;
  for (const i of able) {
    const s = (top(cands[i]) - low(cands[i])) * 6 - top(cands[i]);
    if (s < score) { score = s; best = i; }
  }
  return best;
}

// 지금 자리에서 보이는 것만으로 끝까지 둔다. state를 제자리에서 바꾼다.
//
// **보스를 쳐서 단서가 바뀌면 그때까지 좁힌 것을 버리고 다시 시작한다.** 앞 숫자는 화면에서 사라지므로,
// 외워 두어야만 풀리는 판을 내지 않으려는 것이다.
function finish(state, order) {
  let cands = blank(state);
  let steps = 0;
  while (!state.won && !state.lost) {
    sync(state, cands);
    narrow(state, cands);
    const move = choose(state, cands, order);
    if (!move) break;
    apply(state, move);
    if (move.strike) cands = blank(state);
    steps += 1;
  }
  return { won: state.won, steps };
}

const playOut = (board, order) => finish(R.start(board), order);
const copy = (state) => ({ ...state, open: state.open.slice(), used: state.used.slice() });

// 이 수를 두고도 찍지 않고 끝낼 길이 남는가.
function survives(state, move) {
  const next = copy(state);
  apply(next, move);
  return finish(next).won;
}

// 힌트 한 걸음. marks[i]는 사람이 적은 후보(비트), 0이면 안 적은 칸이다.
//
//   { kind: 'wrong', cells }            정답과 어긋난 표시
//   { kind: 'marks', cells: [[칸, 후보]], why }  한 걸음에 좁혀지는 칸
//   { kind: 'open', cell, worst }       열어도 되는 칸(worst: 최악의 레벨)
//   { kind: 'eat', cell }               약초를 먹을 때
//   { kind: 'strike' }                  보이는 보스를 칠 때
//   { kind: 'levelUp' } / { kind: 'dead' }
//
// **싸움을 권할 때는 그 뒤에도 끝낼 길이 남는지 끝까지 두어 보고 권한다.** 안 죽는 칸이라고
// 다 좋은 수가 아니다 — 체력 셈이 어긋나면 몇 수 뒤에 막히는데, 힌트가 그리로 데려가면 안 된다.
function hint(state, marks) {
  const { levels } = state.board;
  const wrong = R.hidden(state).filter((i) => marks[i] && !(marks[i] & bit(levels[i])));
  if (wrong.length) return { kind: 'wrong', cells: wrong };

  // 없는 레벨을 빼는 것은 화면에 남은 마릿수가 적혀 있어 걸음으로 치지 않는다.
  const alive = state.board.untold ? listed(state.board)
    : R.tally(state).reduce((mask, count, lv) => (count ? mask | bit(lv) : mask), 0);
  const cands = blank(state);
  const hidden = R.hidden(state);
  for (const i of hidden) cands[i] = alive & (marks[i] || FULL);

  const free = hidden.find((i) => cands[i] === 1);
  if (free !== undefined) return { kind: 'open', cell: free, worst: 0 };

  // 좁혀지는 것 가운데 쓸모가 큰 것을 고른다: 빈 칸 → 레벨 확정 → 이제 싸워도 사는 칸 → 나머지.
  // 처음 걸린 것을 그대로 주면 "여덟 칸이 모두 5 이하" 같은 것이 먼저 나와 판이 숫자로 덮인다.
  const steps = [null, null, null, null];
  sweep(state, cands, (changes, why) => {
    const ranks = changes.map(([i, mask]) => (mask === 1 ? 0 : low(mask) === top(mask) ? 1
      : R.bears(state, top(mask)) && !R.bears(state, top(cands[i])) ? 2 : 3));
    const rank = Math.min(...ranks);
    if (!steps[rank]) steps[rank] = { kind: 'marks', cells: changes.filter((_, k) => ranks[k] === rank), why };
    return Boolean(steps[0]);
  });
  const useful = steps[0] || steps[1] || steps[2];
  if (useful) return useful;

  if (R.canStrike(state) && survives(state, { strike: true })) return { kind: 'strike' };
  const able = hidden.filter((i) => R.bears(state, top(cands[i])));
  while (able.length) {
    const cell = byWaste(able, cands);
    if (survives(state, { open: cell })) return { kind: 'open', cell, worst: top(cands[cell]) };
    able.splice(able.indexOf(cell), 1);
  }
  if (steps[3]) return steps[3];
  const refill = refills(state, cands, hidden).find((move) => survives(state, move));
  if (refill) return refill.levelUp ? { kind: 'levelUp' } : { kind: 'eat', cell: refill.eat };
  return { kind: 'dead' };
}

const api = { FULL, bit, top, low, blank, facts, sweep, narrow, sync, choose, apply, finish, playOut, hint };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.EyesBelowSolver = api;

})(typeof window !== 'undefined' ? window : globalThis);
