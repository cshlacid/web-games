'use strict';

// 뜨개질 퍼즐의 규칙. 화면과 생성기가 같이 쓴다.
//
// 그림은 아래에서 위로 뜬다. 열마다 가장 아래의 아직 안 뜬 코 하나만 뜰 수 있고,
// 대기 자리에 오른 실타래는 그런 코 가운데 제 색인 것을 한 번에 하나씩 뜬다.
// 줄 단위가 아니라 열 단위로 둔 것은, 줄 단위면 한 줄에 색이 여섯 개만 섞여도
// 그 여섯을 다 올리기 전에는 아무것도 못 떠서 대기 자리 크기가 곧 판의 성패가
// 되기 때문이다. 열 단위면 열마다 다른 높이로 자라며 고를 길이 생긴다.
(function () {
  function newState(puzzle, rackSize) {
    return {
      w: puzzle.w,
      h: puzzle.h,
      cells: puzzle.cells,
      lanes: puzzle.lanes,
      pos: puzzle.lanes.map(() => 0),
      height: new Array(puzzle.w).fill(0),
      knitted: 0,
      rack: new Array(rackSize || puzzle.rack).fill(null),
    };
  }

  function clone(state) {
    return {
      w: state.w,
      h: state.h,
      cells: state.cells,
      lanes: state.lanes,
      pos: state.pos.slice(),
      height: state.height.slice(),
      knitted: state.knitted,
      rack: state.rack.map((s) => (s ? { id: s.id, color: s.color, left: s.left } : null)),
    };
  }

  function front(state, lane) {
    const list = state.lanes[lane];
    return list && state.pos[lane] < list.length ? list[state.pos[lane]] : null;
  }

  // 그 열에서 다음에 뜰 코의 자리. 다 떴으면 -1.
  function nextRow(state, col) {
    return state.h - 1 - state.height[col];
  }

  function nextColor(state, col) {
    const row = nextRow(state, col);
    return row < 0 ? -1 : state.cells[row * state.w + col];
  }

  // 같은 색 코가 여러 열에 걸려 있으면 가장 아래 것부터, 같은 높이면 왼쪽부터 뜬다.
  // 생성기가 판을 검사할 때도 이 순서로 떠 보므로 둘이 어긋나면 안 된다.
  function pickColumn(state, color) {
    let best = -1;
    for (let col = 0; col < state.w; col++) {
      if (nextColor(state, col) !== color) continue;
      if (best < 0 || state.height[col] < state.height[best]) best = col;
    }
    return best;
  }

  function canKnit(state, color) {
    return pickColumn(state, color) >= 0;
  }

  function freeSlot(state) {
    return state.rack.indexOf(null);
  }

  function take(state, lane) {
    const spool = front(state, lane);
    if (!spool) return { error: 'empty' };
    const slot = freeSlot(state);
    if (slot < 0) return { error: 'full' };
    state.rack[slot] = { id: spool.id, color: spool.color, left: spool.size };
    state.pos[lane]++;
    return { slot, spool };
  }

  // 대기 자리의 실타래가 왼쪽부터 차례로 코 하나씩 뜬다. 떠진 코마다 사건 하나.
  function step(state) {
    const events = [];
    for (let slot = 0; slot < state.rack.length; slot++) {
      const spool = state.rack[slot];
      if (!spool) continue;
      const col = pickColumn(state, spool.color);
      if (col < 0) continue;
      const row = nextRow(state, col);
      state.height[col]++;
      state.knitted++;
      spool.left--;
      const finished = spool.left === 0;
      if (finished) state.rack[slot] = null;
      events.push({ slot, id: spool.id, color: spool.color, row, col, left: spool.left, finished });
    }
    return events;
  }

  function idle(state) {
    return state.rack.every((s) => !s || !canKnit(state, s.color));
  }

  function won(state) {
    return state.knitted === state.w * state.h;
  }

  // 대기 자리가 꽉 찼는데 어느 실타래도 뜰 코가 없으면 더 할 수 있는 것이 없다.
  // 빈 자리가 하나라도 있으면 막힌 것이 아니다 — 실타래 줄이 비었어도 남은 코의
  // 색은 전부 대기 자리에 있으므로(색마다 실과 코의 수가 같다) 어느 하나는 뜰 수 있다.
  function stuck(state) {
    return freeSlot(state) < 0 && idle(state);
  }

  function runToIdle(state) {
    while (step(state).length) { /* 멈출 때까지 */ }
    return state;
  }

  const api = { newState, clone, front, nextRow, nextColor, pickColumn, canKnit, freeSlot, take, step, idle, won, stuck, runToIdle };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.KnitRules = api;
})();
