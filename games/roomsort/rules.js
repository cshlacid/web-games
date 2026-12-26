'use strict';

// 방 정리의 규칙. 방에 쌓인 물건을 하나씩 집어 열린 상자나 보관대로 옮긴다.
//
// 판(puzzle)은 바뀌지 않는 자료다.
//   items: [{ kind, by: [나를 덮은 물건], on: [내가 덮은 물건], ... }]
//   boxes: [{ kind, need }]  열리는 순서
//   rack:  보관대 칸 수
// 분류 상자 판은 물건이 tags(분류 하나나 둘)를 들고, 상자의 kind에 분류 이름이 온다. 물건이
// 상자보다 조금 많아서, 방이 아니라 상자가 다 끝나면 이긴다.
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
    due: {},
    // 물건이 딱 맞아떨어지는 분류 묶음들. 상자에 넣을 때만 바뀌므로 필요할 때 한 번 센다.
    tight: null,
    status: 'play',
  };
  // 만드는 중인 판은 상자 순서가 아직 없어 모을 수(due)를 따로 준다(generator.js).
  if (puzzle.due) Object.assign(state.due, puzzle.due);
  else for (const box of puzzle.boxes) state.due[box.kind] = (state.due[box.kind] || 0) + box.need;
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
    due: { ...state.due },
    tight: state.tight,
    status: state.status,
  };
}

const wanted = (state, kind) => state.open.some((box) => box && box.kind === kind);
const free = (state, i) => !state.gone[i] && state.cover[i] === 0;
const suits = (item, kind) => (item.tags ? item.tags.includes(kind) : item.kind === kind);

// 이 물건을 이 분류에 넣어도 남은 상자를 다 채울 수 있는가. 두 분류에 드는 물건을 한쪽에 다 써
// 버리면 한참 뒤에 다른 상자가 모자라는데, 그때는 어디서 잘못했는지 알 길이 없다. 그래서 그런
// 수는 처음부터 받지 않는다. 분류를 어떻게 묶어도 그 묶음에 드는 물건이 모을 수보다 적지
// 않으면 채울 수 있다(홀의 정리). 딱 맞아떨어지는 묶음의 물건을 묶음 밖에 쓰는 것만 막으면 된다.
function spare(state, i, tag) {
  if (!state.tight) state.tight = tightSets(state);
  const { tags } = state.puzzle.items[i];
  return !state.tight.some((set) => !set.has(tag) && tags.some((name) => set.has(name)));
}

function tightSets(state) {
  const { items } = state.puzzle;
  const names = Object.keys(state.due).filter((name) => state.due[name] > 0);
  const bit = {};
  names.forEach((name, b) => { bit[name] = 1 << b; });
  const count = new Map();
  const add = (i) => {
    let mask = 0;
    for (const name of items[i].tags) mask |= bit[name] || 0;
    if (mask) count.set(mask, (count.get(mask) || 0) + 1);
  };
  for (let i = 0; i < items.length; i++) if (!state.gone[i]) add(i);
  state.rack.forEach(add);
  const out = [];
  for (let set = 1; set < 1 << names.length; set++) {
    let left = 0;
    for (const [mask, n] of count) if (mask & set) left += n;
    names.forEach((name, b) => { if (set & (1 << b)) left -= state.due[name]; });
    if (left <= 0) out.push(new Set(names.filter((name, b) => set & (1 << b))));
  }
  return out;
}

// 물건을 넣을 수 있는 열린 상자들. 같은 상자가 둘이면 앞의 것만 든다.
function slotsFor(state, i) {
  const item = state.puzzle.items[i];
  const slots = [];
  state.open.forEach((box, slot) => {
    if (!box || box.have >= box.need || !suits(item, box.kind) || slots.some((s) => state.open[s].kind === box.kind)) return;
    if (!item.tags || spare(state, i, box.kind)) slots.push(slot);
  });
  return slots;
}

// 새 상자를 연다. 보관대에 있던 같은 물건은 저절로 들어간다 — 손으로 옮기게 하면 고를 것이
// 없는 두드림만 늘어난다. 그것만으로 다 차면 그 상자도 바로 치우고 다음 것을 연다.
function openBox(state, slot, events) {
  for (;;) {
    if (state.puzzle.deal) state.puzzle.deal(state, slot);
    const spec = state.puzzle.boxes[state.next];
    if (!spec) { state.open[slot] = null; events.push({ type: 'open', slot, box: null }); return; }
    state.next++;
    const box = { kind: spec.kind, need: spec.need, have: 0 };
    state.open[slot] = box;
    events.push({ type: 'open', slot, box: { ...box } });
    const { items } = state.puzzle;
    // 한 분류에만 드는 것부터 들어간다. 두 분류짜리는 다른 상자에도 쓸 수 있어 아낀다.
    const wide = (i) => (items[i].tags ? items[i].tags.length : 1);
    for (const item of state.rack.filter((i) => suits(items[i], box.kind)).sort((a, b) => wide(a) - wide(b))) {
      if (box.have === box.need) break;
      if (items[item].tags && !spare(state, item, box.kind)) continue;
      state.rack.splice(state.rack.indexOf(item), 1);
      box.have++;
      state.due[box.kind]--;
      state.tight = null;
      events.push({ type: 'pull', slot, item, have: box.have });
    }
    if (box.have < box.need) return;
    events.push({ type: 'pack', slot, kind: box.kind });
  }
}

// 물건 하나를 집는다. 집을 수 없으면 까닭만 돌려주고 아무것도 바꾸지 않는다. 들어갈 상자가 둘이면
// want(상자 자리)로 골라 줘야 한다.
function take(state, i, want) {
  if (state.status !== 'play' || state.gone[i]) return { ok: false, why: 'over' };
  const item = state.puzzle.items[i];
  if (state.cover[i] > 0) {
    return { ok: false, why: 'covered', by: item.by.filter((j) => !state.gone[j]) };
  }
  const slots = slotsFor(state, i);
  if (slots.length > 1 && !slots.includes(want)) return { ok: false, why: 'choose', slots };
  const slot = !slots.length ? -1 : slots.length > 1 ? want : slots[0];
  if (slot < 0 && state.rack.length >= state.puzzle.rack) return { ok: false, why: 'full' };

  state.gone[i] = 1;
  state.left--;
  for (const j of item.on) state.cover[j]--;

  const events = [];
  if (slot >= 0) {
    const box = state.open[slot];
    box.have++;
    state.due[box.kind]--;
    state.tight = null;
    events.push({ type: 'box', slot, item: i, have: box.have });
    if (box.have === box.need) {
      events.push({ type: 'pack', slot, kind: box.kind });
      openBox(state, slot, events);
    }
  } else {
    // 상자가 열려 있는데도 못 넣은 것이면 어느 분류에 필요해서인지 붙인다.
    const saved = item.tags && item.tags.some((name) => wanted(state, name)) ? item.tags.find((name) => !wanted(state, name)) : null;
    state.rack.push(i);
    events.push(saved ? { type: 'rack', item: i, saved } : { type: 'rack', item: i });
  }
  if (item.tags ? state.open.every((box) => !box) : state.left === 0) state.status = 'win';
  else if (stuck(state)) state.status = 'lose';
  return { ok: true, events };
}

// **보관대가 찬 것만으로는 지지 않는다.** 상자에 들어갈 물건을 집을 수 있으면 아직 둘 수가
// 있다. 원작은 마지막 칸이 차는 순간 끝나 억울하다는 불만이 많았다.
function stuck(state) {
  if (state.rack.length < state.puzzle.rack) return false;
  const { items } = state.puzzle;
  for (let i = 0; i < items.length; i++) {
    if (free(state, i) && slotsFor(state, i).length) return false;
  }
  return true;
}

function preview(state) {
  return state.puzzle.boxes.slice(state.next, state.next + PREVIEW);
}

const api = { OPEN, PREVIEW, create, clone, take, stuck, wanted, free, suits, slotsFor, preview };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RoomRules = api;

})(typeof window !== 'undefined' ? window : globalThis);
