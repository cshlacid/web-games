'use strict';

// 지금 판에서 끝까지 가는 길을 찾는다. 힌트와 테스트가 쓴다.
//
// **상자에 들어갈 물건은 보이는 대로 넣어도 손해가 없다.** 자리를 쓰지 않고, 밑의 것이 드러나고,
// 다음 상자가 빨리 열릴 뿐이다. 그래서 갈래는 넣을 것이 없을 때만 생긴다. 그때 할 수 있는 일은
// 결국 "묻힌 물건 하나를 정해 그 위를 다 치우는 것"이라, 물건 하나하나가 아니라 어느 묻힌
// 물건을 노릴지만 고르면 된다.
(function (root) {
  const node = typeof require === 'function';
  const Rules = node ? require('./rules.js') : root.RoomRules;
  const { above } = node ? require('./generator.js') : root.RoomGenerator;

  // 넣을 수 있는 것을 다 넣는다.
  function settle(state, path) {
    const { items } = state.puzzle;
    for (let again = true; again && state.status === 'play';) {
      again = false;
      for (let i = 0; i < items.length; i++) {
        if (!Rules.free(state, i) || !Rules.wanted(state, items[i].kind)) continue;
        Rules.take(state, i);
        if (path) path.push(i);
        again = true;
      }
    }
  }

  // 노릴 만한 묻힌 물건. 보관대에 다 들어가지 않는 것은 뺀다. 싼 것부터.
  function targets(state) {
    const { items } = state.puzzle;
    const room = state.puzzle.rack - state.rack.length;
    const list = [];
    const seen = new Set();
    for (let i = 0; i < items.length; i++) {
      if (state.gone[i] || !state.cover[i] || !Rules.wanted(state, items[i].kind)) continue;
      const over = [...above(items, state.gone, i)];
      const store = over.filter((j) => !Rules.wanted(state, items[j].kind)).length;
      if (store > room) continue;
      const id = over.sort((a, b) => a - b).join();
      if (seen.has(id)) continue;
      seen.add(id);
      list.push({ item: i, over, store });
    }
    return list.sort((a, b) => a.store - b.store);
  }

  // 위에 놓인 것부터 차례로 집는다. 도중에 상자가 바뀌어 넣을 수 있게 되는 것도 규칙이 알아서
  // 가른다. 자리가 모자라면 실패다.
  function clear(state, over, path) {
    const rest = new Set(over);
    while (rest.size) {
      let moved = false;
      for (const i of rest) {
        if (state.gone[i]) { rest.delete(i); moved = true; continue; }
        if (!Rules.free(state, i)) continue;
        if (!Rules.take(state, i).ok) return false;
        if (path) path.push(i);
        rest.delete(i);
        moved = true;
      }
      if (!moved) return false;
    }
    return true;
  }

  // { solved, path, target } 또는 { solved: false, sure }.
  // sure는 갈래를 다 보고도 길이 없다는 뜻이다. 상한에 걸려 멈춘 것이면 false.
  function solve(from, budget) {
    let left = budget || 400;
    let cut = false;
    const dead = new Set();

    function walk(state, path) {
      settle(state, path);
      if (state.status === 'win') return path;
      if (state.status === 'lose') return null;
      const id = state.gone.join('');
      if (dead.has(id)) return null;
      if (left-- <= 0) { cut = true; return null; }
      for (const target of targets(state)) {
        const next = Rules.clone(state);
        const steps = path.slice();
        if (!clear(next, target.over, steps)) continue;
        const done = walk(next, steps);
        if (done) return done;
        if (cut) return null;
      }
      dead.add(id);
      return null;
    }

    const path = walk(Rules.clone(from), []);
    return path ? { solved: true, path } : { solved: false, sure: !cut };
  }

  // 힌트 한 걸음. { code, item, target }
  //   fit   지금 상자에 들어가는 물건
  //   dig   target을 덮고 있어 먼저 치울 물건
  //   dead  이대로는 끝까지 갈 수 없다
  function hint(state) {
    const { items } = state.puzzle;
    if (state.status !== 'play') return null;
    // 많이 드러난 것보다 거의 찬 상자의 것을 먼저 짚는다. 상자 하나가 바뀌는 것이 눈에 보인다.
    let fit = null;
    for (let i = 0; i < items.length; i++) {
      if (!Rules.free(state, i)) continue;
      const box = state.open.find((b) => b && b.kind === items[i].kind);
      if (!box) continue;
      const rest = box.need - box.have;
      if (!fit || rest < fit.rest) fit = { rest, item: i };
    }
    if (fit) return { code: 'fit', item: fit.item };

    const list = targets(state);
    const answer = solve(state);
    if (!answer.solved && answer.sure) return { code: 'dead' };
    if (answer.solved) {
      // 첫 걸음이 무엇을 드러내려는 것인지 까닭을 붙인다.
      const first = answer.path[0];
      const target = list.find((entry) => entry.over.includes(first)
        && entry.over.every((j) => answer.path.includes(j)));
      return { code: 'dig', item: first, target: target ? target.item : null };
    }
    if (!list.length) return { code: 'dead' };
    const item = list[0].over.find((i) => Rules.free(state, i));
    return { code: 'dig', item, target: list[0].item };
  }

  const api = { solve, hint, targets };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RoomSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
