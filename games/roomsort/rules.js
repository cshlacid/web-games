'use strict';

// 방 정리의 규칙. 방에 쌓인 물건을 하나씩 집어 열린 상자나 보관대로 옮긴다.
//
// 판(puzzle)은 바뀌지 않는 자료다.
//   items: [{ kind, by: [나를 덮은 물건], on: [내가 덮은 물건], ... }]
//   boxes: [{ kind, need }]  열리는 순서
//   rack:  보관대 칸 수
// 진행(state)은 여기서만 고친다.
(function (root) {

const OPEN = 3;
// 원작은 다음 상자를 알려 주지 않아 운에 맡기는 느낌이라는 불만이 많다. 둘을 미리 보인다.
const PREVIEW = 2;

function create(puzzle) {
  const state = {
    puzzle,
    gone: new Uint8Array(puzzle.items.length),
    cover: puzzle.items.map((item) => item.by.length),
    open: [],
    next: 0,
    rack: [],
    left: puzzle.items.length,
    status: 'play',
  };
  for (let slot = 0; slot < OPEN; slot++) state.open.push(null);
  for (let slot = 0; slot < OPEN; slot++) openBox(state, slot, []);
  return state;
}

function clone(state) {
  return {
    puzzle: state.puzzle,
    gone: state.gone.slice(),
    cover: state.cover.slice(),
    open: state.open.map((box) => (box ? { ...box } : null)),
    next: state.next,
    rack: state.rack.slice(),
    left: state.left,
    status: state.status,
  };
}

const wanted = (state, kind) => state.open.some((box) => box && box.kind === kind);
const free = (state, i) => !state.gone[i] && state.cover[i] === 0;

// 새 상자를 연다. 보관대에 있던 같은 물건은 저절로 들어간다 — 손으로 옮기게 하면 고를 것이
// 없는 두드림만 늘어난다. 그것만으로 다 차면 그 상자도 바로 치우고 다음 것을 연다.
function openBox(state, slot, events) {
  for (;;) {
    const spec = state.puzzle.boxes[state.next];
    if (!spec) { state.open[slot] = null; events.push({ type: 'open', slot, box: null }); return; }
    state.next++;
    const box = { kind: spec.kind, need: spec.need, have: 0 };
    state.open[slot] = box;
    events.push({ type: 'open', slot, box: { ...box } });
    for (let i = 0; i < state.rack.length && box.have < box.need;) {
      const item = state.rack[i];
      if (state.puzzle.items[item].kind !== box.kind) { i++; continue; }
      state.rack.splice(i, 1);
      box.have++;
      events.push({ type: 'pull', slot, item, have: box.have });
    }
    if (box.have < box.need) return;
    events.push({ type: 'pack', slot, kind: box.kind });
  }
}

// 물건 하나를 집는다. 집을 수 없으면 까닭만 돌려주고 아무것도 바꾸지 않는다.
function take(state, i) {
  if (state.status !== 'play' || state.gone[i]) return { ok: false, why: 'over' };
  const item = state.puzzle.items[i];
  if (state.cover[i] > 0) {
    return { ok: false, why: 'covered', by: item.by.filter((j) => !state.gone[j]) };
  }
  const slot = state.open.findIndex((box) => box && box.kind === item.kind);
  if (slot < 0 && state.rack.length >= state.puzzle.rack) return { ok: false, why: 'full' };

  state.gone[i] = 1;
  state.left--;
  for (const j of item.on) state.cover[j]--;

  const events = [];
  if (slot >= 0) {
    const box = state.open[slot];
    box.have++;
    events.push({ type: 'box', slot, item: i, have: box.have });
    if (box.have === box.need) {
      events.push({ type: 'pack', slot, kind: box.kind });
      openBox(state, slot, events);
    }
  } else {
    state.rack.push(i);
    events.push({ type: 'rack', item: i });
  }
  if (state.left === 0) state.status = 'win';
  else if (stuck(state)) state.status = 'lose';
  return { ok: true, events };
}

// **보관대가 찬 것만으로는 지지 않는다.** 상자에 들어갈 물건을 집을 수 있으면 아직 둘 수가
// 있다. 원작은 마지막 칸이 차는 순간 끝나 억울하다는 불만이 많았다.
function stuck(state) {
  if (state.rack.length < state.puzzle.rack) return false;
  const { items } = state.puzzle;
  for (let i = 0; i < items.length; i++) {
    if (free(state, i) && wanted(state, items[i].kind)) return false;
  }
  return true;
}

function preview(state) {
  return state.puzzle.boxes.slice(state.next, state.next + PREVIEW);
}

const api = { OPEN, PREVIEW, create, clone, take, stuck, wanted, free, preview };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RoomRules = api;

})(typeof window !== 'undefined' ? window : globalThis);
