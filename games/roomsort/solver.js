'use strict';

// 지금 판에서 끝까지 가는 길을 찾는다. 힌트와 테스트가 쓴다.
//
// **상자에 들어갈 물건은 보이는 대로 넣어도 손해가 없다.** 자리를 쓰지 않고, 밑의 것이 드러나고,
// 다음 상자가 빨리 열릴 뿐이다. 그래서 갈래는 둘뿐이다. 넣을 것이 없을 때 어느 묻힌 물건을
// 노릴지(그 위를 다 치운다), 그리고 상자의 남은 자리보다 같은 물건이 더 많이 보일 때 어느 것을
// 넣을지. 뒤의 것을 아무거나로 두었더니 힌트를 그대로 따라가다 막히는 판이 나왔다 — 무엇을
// 넣느냐에 따라 드러나는 것이 다르다.
(function (root) {
  const node = typeof require === 'function';
  const Rules = node ? require('./rules.js') : root.RoomRules;
  const { above, digs, mulberry32 } = node ? require('./generator.js') : root.RoomGenerator;

  // 넣을 수 있는 것을 다 넣는다. 같은 물건 중에 골라야 하는 자리에서는 멈추고 그 후보를
  // 돌려준다. 많이 드러내는 것부터.
  function settle(state, path) {
    const { items } = state.puzzle;
    while (state.status === 'play') {
      const fits = new Map();
      for (let i = 0; i < items.length; i++) {
        if (!Rules.free(state, i) || !Rules.wanted(state, items[i].kind)) continue;
        if (!fits.has(items[i].kind)) fits.set(items[i].kind, []);
        fits.get(items[i].kind).push(i);
      }
      if (!fits.size) return null;
      // 거의 찬 상자부터 넣는다. 힌트가 이 순서대로 나가고, 상자 하나가 바뀌는 것이 눈에 보인다.
      let sure = null;
      let pick = null;
      for (const [kind, list] of fits) {
        let rest = 0;
        for (const box of state.open) if (box && box.kind === kind) rest += box.need - box.have;
        const entry = { rest, list };
        if (list.length <= rest) { if (!sure || rest < sure.rest) sure = entry; } else if (!pick || rest < pick.rest) pick = entry;
      }
      if (!sure) {
        const opens = (i) => items[i].on.filter((j) => !state.gone[j] && state.cover[j] === 1).length;
        return pick.list.sort((a, b) => opens(b) - opens(a));
      }
      Rules.take(state, sure.list[0]);
      if (path) path.push(sure.list[0]);
    }
    return null;
  }

  // 노릴 만한 묻힌 물건. 싼 것부터. 보관대에 다 들어가지 않는 것도 넣는다 — 치우는 도중에
  // 상자가 바뀌면서 보관대가 비기도 해서, 정말 안 되는지는 치워 봐야 안다(clear).
  function targets(state) {
    const { items } = state.puzzle;
    const list = [];
    const seen = new Set();
    for (let i = 0; i < items.length; i++) {
      if (state.gone[i] || !state.cover[i] || !Rules.wanted(state, items[i].kind)) continue;
      const over = [...above(items, state.gone, i)];
      const store = over.filter((j) => !Rules.wanted(state, items[j].kind)).length;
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

  const key = (state) => `${state.gone.join('')}/${state.rack.join()}/${state.open.map((box) => (box ? box.have : '')).join()}`;

  // { solved, path, target } 또는 { solved: false, sure }.
  // sure는 갈래를 다 보고도 길이 없다는 뜻이다. 상한에 걸려 멈춘 것이면 false.
  function solve(from, budget) {
    let left = budget || 400;
    let cut = false;
    const dead = new Set();

    function walk(state, path) {
      const choice = settle(state, path);
      if (state.status === 'win') return path;
      if (state.status === 'lose') return null;
      const id = key(state);
      if (dead.has(id)) return null;
      if (left-- <= 0) { cut = true; return null; }
      for (const i of choice || []) {
        const next = Rules.clone(state);
        Rules.take(next, i);
        const done = walk(next, [...path, i]);
        if (done) return done;
        if (cut) return null;
      }
      for (const target of choice ? [] : targets(state)) {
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

  // 분류 상자는 넣을 것이 늘 여럿이고 무엇을 어디에 넣느냐가 다 갈래라, 위처럼 갈래를 세면 끝이
  // 없다. 대신 넣을 것은 아무거나 넣고 없으면 싸게 드러나는 것을 파며 끝까지 가 보기를 되풀이한다.
  // 처음 판은 두세 번 안에 길이 나온다. 못 찾았다고 길이 없는 것은 아니라서 sure는 늘 false다.
  const RUNS = 24;

  function wander(from, runs) {
    const { items } = from.puzzle;
    const rng = mulberry32(from.left * 7919 + from.rack.length);
    const any = (list) => list[Math.floor(rng() * list.length)];
    for (let run = 0; run < (runs || RUNS); run++) {
      const state = Rules.clone(from);
      const path = [];
      const go = (item) => {
        const slot = any(Rules.slotsFor(state, item)) ?? -1;
        path.push({ item, slot });
        return Rules.take(state, item, slot).ok;
      };
      // 넣을 수 있는 것 아무거나. 다 모아 놓고 뽑으면 한 걸음마다 물건 백 개를 끝까지 보게 된다.
      const fit = () => {
        const start = Math.floor(rng() * items.length);
        for (let n = 0; n < items.length; n++) {
          const i = (start + n) % items.length;
          if (Rules.free(state, i) && Rules.slotsFor(state, i).length) return i;
        }
        return -1;
      };
      while (state.status === 'play') {
        const ready = fit();
        if (ready >= 0) { go(ready); continue; }
        const room = state.puzzle.rack - state.rack.length;
        const list = digs(state);
        const cheap = list.filter((entry) => entry.store <= Math.min(room, list[0].store + (run ? 1 : 0)));
        if (!cheap.length) break;
        const rest = new Set(any(cheap).over);
        // 치우다가 넣을 것이 드러나면 그것부터 넣는다. 상자가 바뀌어 덜 치워도 될 수 있다.
        while (rest.size && state.status === 'play') {
          const next = [...rest].find((i) => Rules.free(state, i));
          if (next == null || !go(next)) break;
          rest.delete(next);
          if (fit() >= 0) break;
        }
      }
      if (state.status === 'win') return { solved: true, path };
    }
    return { solved: false, sure: false };
  }

  // 앞서 찾은 길. 힌트를 따라온 사람에게는 같은 길의 다음 걸음을 준다. 걸음마다 새로 찾으면
  // 길이 바뀔 수 있고, 남은 갈래가 많으면 이번에는 못 찾을 수도 있다.
  let plan = { puzzle: null, steps: new Map() };

  function follow(state) {
    if (plan.puzzle === state.puzzle && plan.steps.has(key(state))) return { solved: true, first: plan.steps.get(key(state)) };
    const answer = state.puzzle.mode === 'tags' ? wander(state) : solve(state);
    if (!answer.solved) return answer;
    plan = { puzzle: state.puzzle, steps: new Map() };
    const walker = Rules.clone(state);
    for (const step of answer.path) {
      plan.steps.set(key(walker), step);
      if (step.item == null) Rules.take(walker, step);
      else Rules.take(walker, step.item, step.slot);
    }
    return { solved: true, first: answer.path[0] };
  }

  // 힌트 한 걸음. { code, item, target }
  //   fit   지금 상자에 들어가는 물건
  //   dig   target을 덮고 있어 먼저 치울 물건
  //   dead  이대로는 끝까지 갈 수 없다
  // 분류 상자에서는 fit에 넣을 상자 자리(slot)가 붙는다.
  function hint(state) {
    const { items } = state.puzzle;
    if (state.status !== 'play') return null;
    if (state.puzzle.mode === 'tags') return hintTags(state);
    const fits = (i) => Rules.wanted(state, items[i].kind);
    const answer = follow(state);
    if (!answer.solved && answer.sure) return { code: 'dead' };
    if (answer.solved && fits(answer.first)) return { code: 'fit', item: answer.first };
    if (!answer.solved) {
      const item = items.findIndex((it, i) => Rules.free(state, i) && fits(i));
      if (item >= 0) return { code: 'fit', item };
    }
    // 무엇을 드러내려고 치우는 것인지 까닭을 붙인다. 가장 적게 치우면 되는 것을 든다.
    const list = targets(state);
    if (answer.solved) {
      const target = list.find((entry) => entry.over.includes(answer.first));
      return { code: 'dig', item: answer.first, target: target ? target.item : null };
    }
    if (!list.length) return { code: 'dead' };
    return { code: 'dig', item: list[0].over.find((i) => Rules.free(state, i)), target: list[0].item };
  }

  function hintTags(state) {
    const { items } = state.puzzle;
    const { solved, first } = follow(state);
    if (solved && first.slot >= 0) return { code: 'fit', item: first.item, slot: first.slot };
    if (!solved) {
      const item = items.findIndex((_, i) => Rules.free(state, i) && Rules.slotsFor(state, i).length);
      if (item >= 0) return { code: 'fit', item, slot: Rules.slotsFor(state, item)[0] };
    }
    const list = digs(state);
    if (solved) {
      const target = list.find((entry) => entry.over.includes(first.item));
      return { code: 'dig', item: first.item, target: target ? target.item : null };
    }
    // 넣을 것도 없고 무엇을 파려 해도 보관대가 모자라면 막힌 것이다.
    if (!list.length || list[0].store > state.puzzle.rack - state.rack.length) return { code: 'dead' };
    return { code: 'dig', item: list[0].over.find((i) => Rules.free(state, i)), target: list[0].item };
  }

  const api = { solve, wander, hint, targets };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RoomSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
