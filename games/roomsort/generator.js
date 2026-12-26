'use strict';

// 판 만들기. 물건을 방에 쌓고, 하나씩 치워 보면서 상자가 열리는 순서를 정한다.
//
// **푸는 길을 먼저 걷고 그 길에 맞춰 상자를 놓는다.** 상자 순서를 아무렇게나 뽑고 풀리는지
// 보면 물건이 많은 판은 거의 다 버리게 된다. 다음 상자는 "지금 보관대의 남은 자리로 꺼낼 수
// 있는 종류"에서만 고르므로, 걸은 순서대로 집으면 반드시 끝난다.
(function (root) {
  const node = typeof require === 'function';
  const Art = node ? require('./art.js') : root.RoomArt;
  const Rules = node ? require('./rules.js') : root.RoomRules;
  const Tags = node ? require('./tags.js') : root.RoomTags;

  // 방 그림의 크기와 물건이 놓이는 자리. 위쪽은 벽이라 비우고, 가장자리는 가장 큰 물건이
  // 기울어도 잘리지 않을 만큼 뗀다(scatter).
  const ROOM = { w: 360, h: 430, top: 72, bottom: 426 };

  // size는 물건 하나의 크기. 폰(폭 390)에서 거의 그대로 px이다. 어려움을 더 줄이면 손가락보다
  // 작아져서 찾기가 아니라 누르기가 어려워진다.
  // bury는 다음 상자로 가장 깊이 묻힌 종류를 고를 확률이다.
  const LEVELS = {
    easy: { items: 45, kinds: 9, rack: 7, size: 58, bury: 0.2 },
    normal: { items: 80, kinds: 14, rack: 7, size: 50, bury: 0.5 },
    hard: { items: 105, kinds: 18, rack: 7, size: 45, bury: 0.65 },
  };
  const LEVEL_NAMES = Object.keys(LEVELS);

  // 분류 상자. 열린 상자 셋에 맞는 물건이 이름 상자보다 훨씬 많아, 보관대를 줄이고 상자를 키워야
  // 자리를 아껴 쓸 일이 생긴다. tags는 한 판에 나오는 분류 수, need는 상자 하나에 모을 수의
  // 범위, extra는 상자에 다 들어가고도 남는 물건 수다. each는 분류마다 이 판에 내는 물건 종류 수다.
  const TAG_LEVELS = {
    easy: { items: 45, tags: 5, each: 3, rack: 5, slack: 3, size: 58, bury: 0.3, need: [3, 5], extra: 8 },
    normal: { items: 80, tags: 7, each: 3, rack: 4, slack: 3, size: 50, bury: 0.7, need: [3, 6], extra: 14 },
    hard: { items: 105, tags: 7, each: 4, rack: 4, slack: 3, size: 45, bury: 1, need: [5, 8], extra: 15 },
  };

  // 판을 만들 때 걷는 길은 보관대를 이만큼까지만 쓴다. 실제 칸 수보다 적어, 만든 길과 조금
  // 다르게 두어도 끝까지 갈 여유가 남는다.
  const SLACK = 5;
  // 이만큼 덮여야 "위에 다른 물건이 있다"고 친다. 테두리만 살짝 걸친 것까지 막으면 눈으로는
  // 꺼낼 수 있어 보이는 물건이 안 집힌다.
  const COVERED = 0.15;
  // 처음부터 이만큼은 보이게 놓는다. 다 묻힌 물건은 있는 줄도 몰라 찾을 수가 없다.
  const VISIBLE = 0.3;

  const ORDER_TRIES = 12;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // --- 물건 놓기 ---

  // 방의 점을 물건 칸(64×64)의 점으로 옮긴다.
  function toLocal(item, x, y) {
    const dx = x - item.x, dy = y - item.y;
    const half = Art.SIZE / 2;
    return [
      (dx * item.cos + dy * item.sin) / item.scale + half,
      (-dx * item.sin + dy * item.cos) / item.scale + half,
    ];
  }

  function hits(item, x, y) {
    const [lx, ly] = toLocal(item, x, y);
    return Art.solid(item.kind, item.variant, lx, ly);
  }

  function pose(item, x, y, deg) {
    const a = deg * Math.PI / 180;
    item.x = Math.round(x * 10) / 10;
    item.y = Math.round(y * 10) / 10;
    item.angle = Math.round(deg);
    item.cos = Math.cos(a);
    item.sin = Math.sin(a);
    item.reach = Art.SIZE * 0.71 * item.scale;
  }

  // 물건의 윤곽 점들을 방의 자리로 옮긴 것. 아직 보이는 점만 들고 있으며, 위에 물건이 놓일
  // 때마다 줄어든다.
  function spread(item) {
    const { spots } = Art.mask(item.kind, item.variant);
    const half = Art.SIZE / 2;
    const out = new Array(spots.length);
    for (let i = 0; i < spots.length; i += 2) {
      const lx = (spots[i] - half) * item.scale, ly = (spots[i + 1] - half) * item.scale;
      out[i] = item.x + lx * item.cos - ly * item.sin;
      out[i + 1] = item.y + lx * item.sin + ly * item.cos;
    }
    return out;
  }

  // 아래에서부터 하나씩 얹는다. 얹었을 때 밑의 것이 너무 가려지면 다른 자리를 찾는다. 다 놓고
  // 나서 묻힌 물건이 있는지 보고 버리는 것보다 빠르고, 한 판도 버리지 않는다.
  function scatter(items, size, rng) {
    const edge = size * 0.6;
    const left = edge, right = ROOM.w - edge, top = ROOM.top + edge, bottom = ROOM.bottom - edge;
    const piles = [];
    for (let i = 0; i < 7; i++) {
      piles.push([left + rng() * (right - left), top + rng() * (bottom - top)]);
    }
    // 앞쪽(아래) 물건이 대체로 위에 오게 해야 방바닥에 쌓인 것처럼 보인다.
    const depth = items.map(() => rng()).sort((a, b) => a - b);

    items.forEach((item, i) => {
      item.scale = (size / Art.SIZE) * (Art.SCALE[item.kind] || 1);
      item.bits = Art.mask(item.kind, item.variant).bits;
      let best = null;
      for (let tries = 0; tries < 60; tries++) {
        const tilt = Art.TILT[item.kind] || 8;
        let x, y;
        if (rng() < 0.45) {
          const pile = piles[Math.floor(rng() * piles.length)];
          x = pile[0] + (rng() + rng() - 1) * 62;
          y = pile[1] + (rng() + rng() - 1) * 50;
        } else {
          x = left + rng() * (right - left);
          y = top + (depth[i] * 0.55 + rng() * 0.45) * (bottom - top);
        }
        x = Math.max(left, Math.min(right, x));
        y = Math.max(top, Math.min(bottom, y));
        pose(item, x, y, (rng() * 2 - 1) * tilt);
        const press = covering(items, i);
        if (!best || press.worst > best.worst) best = { ...press, x, y, deg: item.angle };
        if (press.worst >= VISIBLE) break;
      }
      pose(item, best.x, best.y, best.deg);
      for (const { j, seen, share } of covering(items, i).list) {
        items[j].seen = seen;
        if (share >= COVERED) { items[j].by.push(i); item.on.push(j); }
      }
      item.points = spread(item);
      item.seen = item.points;
    });
  }

  // 가장 자주 도는 자리다. 점마다 이름으로 윤곽을 찾으면(hits) 어려움 한 판에 몇 배가 걸려,
  // 윤곽 격자를 물건에 달아 두고 바로 읽는다.
  function covering(items, i) {
    const top = items[i];
    const half = Art.SIZE / 2;
    const cell = Art.GRID / Art.SIZE;
    const kx = top.cos / top.scale, ky = top.sin / top.scale;
    const on = (x, y) => {
      const dx = x - top.x, dy = y - top.y;
      const c = (dx * kx + dy * ky + half) * cell, r = (dy * kx - dx * ky + half) * cell;
      return c >= 0 && r >= 0 && c < Art.GRID && r < Art.GRID && top.bits[(r | 0) * Art.GRID + (c | 0)] === 1;
    };
    const list = [];
    let worst = 1;
    for (let j = 0; j < i; j++) {
      const low = items[j];
      const reach = top.reach + low.reach;
      if (Math.abs(low.x - top.x) > reach || Math.abs(low.y - top.y) > reach) continue;
      let hidden = 0;
      for (let k = 0; k < low.points.length; k += 2) if (on(low.points[k], low.points[k + 1])) hidden++;
      if (!hidden) continue;
      const seen = [];
      for (let k = 0; k < low.seen.length; k += 2) {
        if (!on(low.seen[k], low.seen[k + 1])) seen.push(low.seen[k], low.seen[k + 1]);
      }
      worst = Math.min(worst, seen.length / low.points.length);
      list.push({ j, seen, share: hidden / (low.points.length / 2) });
    }
    return { list, worst };
  }

  // --- 상자 나누기 ---

  function split(spec, rng) {
    const kinds = shuffle(Art.NAMES.slice(), rng).slice(0, spec.kinds);
    const boxes = kinds.map((kind) => ({ kind, need: 3 }));
    let left = spec.items - boxes.length * 3;
    // 모든 종류가 한 번은 나오게 하나씩 두고, 남은 수만큼 상자를 더하거나 키운다.
    while (left >= 3 && rng() < 0.75) {
      boxes.push({ kind: kinds[Math.floor(rng() * kinds.length)], need: 3 });
      left -= 3;
    }
    while (left > 0) {
      const small = boxes.filter((box) => box.need < 5);
      if (small.length) { small[Math.floor(rng() * small.length)].need++; left--; continue; }
      const need = Math.min(3, left);
      boxes.push({ kind: kinds[Math.floor(rng() * kinds.length)], need });
      left -= need;
    }
    return boxes;
  }

  // --- 상자 순서 정하기 ---

  // i를 꺼내려면 먼저 치워야 하는 것 모두(i는 빼고).
  function above(items, gone, i) {
    const found = new Set();
    const stack = [i];
    while (stack.length) {
      for (const j of items[stack.pop()].by) {
        if (!gone[j] && !found.has(j)) { found.add(j); stack.push(j); }
      }
    }
    return found;
  }

  function order(items, boxes, rack, bury, rng) {
    const pool = boxes.slice();
    const puzzle = { items, boxes: [], rack };
    // 규칙과 같은 코드로 걷는다. 상자는 열리기 직전에 정해 끼워 넣는다.
    const state = Rules.create(puzzle);
    const path = [];

    const cost = (box) => {
      const each = [];
      let stored = state.rack.filter((i) => items[i].kind === box.kind).length;
      for (let i = 0; i < items.length; i++) {
        if (state.gone[i] || items[i].kind !== box.kind) continue;
        let n = 0;
        for (const j of above(items, state.gone, i)) {
          if (items[j].kind !== box.kind && !Rules.wanted(state, items[j].kind)) n++;
        }
        each.push(n);
      }
      each.sort((a, b) => a - b);
      return each.slice(0, Math.max(0, box.need - stored)).reduce((a, b) => a + b, 0);
    };

    const choose = () => {
      if (!pool.length) return;
      const busy = (kind) => Rules.wanted(state, kind);
      let list = pool.filter((box) => !busy(box.kind));
      // 같은 이름의 상자가 나란히 열리면 하나는 놀게 된다. 다른 것이 없을 때만 허락한다.
      if (!list.length) list = pool.slice();
      list = list.map((box) => ({ box, cost: cost(box) })).sort((a, b) => a.cost - b.cost);
      const room = SLACK - state.rack.length;
      let fit = list.filter((entry) => entry.cost <= room);
      if (!fit.length) fit = [list[0]];
      const picked = rng() < bury ? fit[fit.length - 1] : fit[Math.floor(rng() * fit.length)];
      pool.splice(pool.indexOf(picked.box), 1);
      puzzle.boxes.push(picked.box);
    };

    // 처음 세 상자.
    for (let slot = 0; slot < Rules.OPEN; slot++) {
      choose();
      const spec = puzzle.boxes[slot];
      state.open[slot] = spec ? { ...spec, have: 0 } : null;
      state.next = puzzle.boxes.length;
    }

    while (state.left > 0) {
      const open = [];
      for (let i = 0; i < items.length; i++) if (Rules.free(state, i)) open.push(i);
      const fits = open.filter((i) => Rules.wanted(state, items[i].kind));
      let pick;
      if (fits.length) {
        pick = fits[Math.floor(rng() * fits.length)];
      } else {
        let best = null;
        for (let i = 0; i < items.length; i++) {
          if (state.gone[i] || !Rules.wanted(state, items[i].kind)) continue;
          const over = above(items, state.gone, i);
          let n = 0;
          for (const j of over) if (!Rules.wanted(state, items[j].kind)) n++;
          if (!best || n < best.n) best = { n, over };
        }
        if (!best || state.rack.length >= SLACK) return null;
        const list = open.filter((i) => best.over.has(i));
        pick = list[Math.floor(rng() * list.length)];
      }
      path.push(pick);
      // 이번에 상자가 찰 것이면 다음 상자를 먼저 정해 둔다. 새 상자가 보관대의 것만으로 바로
      // 찰 수도 있어, 그때는 그다음 것까지 이어서 정해야 한다.
      state.gone[pick] = 1;
      state.left--;
      for (const j of items[pick].on) state.cover[j]--;
      const slot = state.open.findIndex((box) => box && box.kind === items[pick].kind);
      if (slot < 0) { state.rack.push(pick); continue; }
      state.open[slot].have++;
      while (state.open[slot] && state.open[slot].have === state.open[slot].need) {
        state.open[slot] = null;
        const before = puzzle.boxes.length;
        choose();
        if (puzzle.boxes.length === before) break;
        const box = { ...puzzle.boxes[before], have: 0 };
        state.open[slot] = box;
        state.next = puzzle.boxes.length;
        state.rack = state.rack.filter((i) => {
          if (items[i].kind !== box.kind || box.have === box.need) return true;
          box.have++;
          return false;
        });
      }
    }
    return { boxes: puzzle.boxes, path };
  }

  // --- 분류 상자 ---

  function splitTags(spec, rng) {
    const names = shuffle(Tags.NAMES.slice(), rng).slice(0, spec.tags);
    const [low, high] = spec.need;
    let left = spec.items - spec.extra;
    const boxes = names.map((kind) => ({ kind, need: low }));
    left -= boxes.length * low;
    while (left > 0) {
      const small = boxes.filter((box) => box.need < high);
      if (left < low || (small.length && rng() < 0.5)) {
        if (small.length) { small[Math.floor(rng() * small.length)].need++; left--; continue; }
        boxes[Math.floor(rng() * boxes.length)].need++;
        left--;
        continue;
      }
      // 같은 분류만 몰리면 그 분류의 물건으로 방이 찬다. 가장 적게 나온 것들에서 고른다.
      const times = (kind) => boxes.filter((box) => box.kind === kind).length;
      const least = Math.min(...names.map(times));
      const rare = names.filter((kind) => times(kind) === least);
      boxes.push({ kind: rare[Math.floor(rng() * rare.length)], need: low });
      left -= low;
    }
    return { names, boxes };
  }

  function fillTags(spec, { names, boxes }, rng) {
    const items = [];
    // 이 판에 나올 종류를 먼저 추린다. 다 섞어 내면 판마다 비슷해 보인다. 분류마다 두 분류짜리를 하나는
    // 넣는다 — 상자를 고르는 일이 이 방식의 재미인데, 그냥 뽑으면 한 번도 안 나오는 판이 생긴다.
    const cast = new Set();
    const wide = (kind) => Tags.KINDS[kind].filter((tag) => names.includes(tag)).length;
    for (const tag of names) {
      const list = shuffle(Tags.kindsOf(tag), rng);
      const double = list.find((kind) => wide(kind) > 1);
      if (double) cast.add(double);
      for (const kind of list) {
        if (list.filter((k) => cast.has(k)).length >= spec.each) break;
        cast.add(kind);
      }
    }
    const kindsFor = (tag) => Tags.kindsOf(tag).filter((kind) => cast.has(kind));
    const add = (list) => {
      const kind = list[Math.floor(rng() * list.length)];
      // 이 판에 상자가 없는 분류는 떼어 둔다. 남겨 두면 이름표에 나와 올 리 없는 상자를 기다리게 한다.
      items.push({ kind, tags: Tags.KINDS[kind].filter((tag) => names.includes(tag)), variant: Math.floor(rng() * Art.VARIANTS), by: [], on: [] });
    };
    for (const box of boxes) for (let n = 0; n < box.need; n++) add(kindsFor(box.kind));
    // 남는 물건은 가장 빠듯한 분류부터 채운다. 아무거나 더하면 어떤 분류는 딱 맞아떨어져, 두 분류짜리를
    // 한쪽에 못 넣게 막는 일이 잦아진다(rules.js의 spare).
    const due = (tag) => boxes.reduce((n, box) => n + (box.kind === tag ? box.need : 0), 0);
    const lent = {};
    for (const tag of names) lent[tag] = items.filter((item) => item.tags.includes(tag)).length - due(tag);
    while (items.length < spec.items) {
      const least = Math.min(...names.map((tag) => lent[tag]));
      const tight = names.filter((tag) => lent[tag] === least);
      add(kindsFor(tight[Math.floor(rng() * tight.length)]));
      for (const tag of items[items.length - 1].tags) lent[tag]++;
    }
    return items;
  }

  // 규칙대로 걸으면서 상자가 열릴 때마다 다음 것을 정한다. 걸음은 [물건, 상자 자리].
  function orderTags(items, boxes, spec, bury, rng) {
    const pool = boxes.slice();
    const due = {};
    for (const box of boxes) due[box.kind] = (due[box.kind] || 0) + box.need;
    const has = (i, kind) => items[i].tags.includes(kind);

    const cost = (state, box) => {
      const each = [];
      let need = box.need - state.rack.filter((i) => has(i, box.kind)).length;
      for (let i = 0; i < items.length; i++) {
        if (state.gone[i] || !has(i, box.kind)) continue;
        let n = 0;
        for (const j of above(items, state.gone, i)) if (!has(j, box.kind)) n++;
        each.push(n);
      }
      each.sort((a, b) => a - b);
      return each.slice(0, Math.max(0, need)).reduce((a, b) => a + b, 0);
    };
    const deal = (state) => {
      if (state.next < puzzle.boxes.length || !pool.length) return;
      let list = pool.filter((box) => !Rules.wanted(state, box.kind));
      if (!list.length) list = pool.slice();
      list = list.map((box) => ({ box, cost: cost(state, box) })).sort((a, b) => a.cost - b.cost);
      const picked = rng() < bury ? list[list.length - 1] : list[Math.floor(rng() * list.length)];
      pool.splice(pool.indexOf(picked.box), 1);
      puzzle.boxes.push(picked.box);
    };
    const puzzle = { items, boxes: [], rack: spec.slack, due, deal };
    const state = Rules.create(puzzle);
    const path = [];
    while (state.status === 'play') {
      const open = [];
      for (let i = 0; i < items.length; i++) if (Rules.free(state, i)) open.push(i);
      const fits = open.filter((i) => Rules.slotsFor(state, i).length);
      let pick;
      if (fits.length) {
        pick = fits[Math.floor(rng() * fits.length)];
      } else {
        const best = digs(state)[0];
        if (!best) return null;
        const list = open.filter((i) => best.over.includes(i));
        pick = list[Math.floor(rng() * list.length)];
      }
      const slots = Rules.slotsFor(state, pick);
      const slot = slots.length ? slots[Math.floor(rng() * slots.length)] : -1;
      if (!Rules.take(state, pick, slot).ok) return null;
      path.push([pick, slot]);
    }
    return state.status === 'win' ? { boxes: puzzle.boxes, path } : null;
  }

  // 지금 상자에 넣을 수 있지만 덮여 있는 물건들. 치우는 데 보관대를 적게 쓰는 것부터.
  function digs(state) {
    const { items } = state.puzzle;
    const list = [];
    const seen = new Set();
    for (let i = 0; i < items.length; i++) {
      if (state.gone[i] || !state.cover[i] || !Rules.slotsFor(state, i).length) continue;
      const over = [...above(items, state.gone, i)].sort((a, b) => a - b);
      const id = over.join();
      if (seen.has(id)) continue;
      seen.add(id);
      list.push({ item: i, over, store: over.filter((j) => !Rules.slotsFor(state, j).length).length });
    }
    return list.sort((a, b) => a.store - b.store);
  }

  function build(level, seed, mode) {
    const byTag = mode === 'tags';
    const spec = (byTag ? TAG_LEVELS : LEVELS)[level];
    const rng = mulberry32(seed);
    for (let tries = 1; ; tries++) {
      let boxes, items;
      if (byTag) {
        const parts = splitTags(spec, rng);
        boxes = parts.boxes;
        items = fillTags(spec, parts, rng);
      } else {
        boxes = split(spec, rng);
        items = [];
        for (const box of boxes) {
          for (let n = 0; n < box.need; n++) {
            items.push({ kind: box.kind, variant: Math.floor(rng() * Art.VARIANTS), by: [], on: [] });
          }
        }
      }
      shuffle(items, rng);
      scatter(items, spec.size, rng);
      // 걷다가 막히면 물건은 그대로 두고 상자 순서만 덜 까다롭게 다시 정한다. 물건을 놓는 것이
      // 순서를 정하는 것보다 오래 걸린다.
      let found = null;
      for (let again = 0; !found && again < ORDER_TRIES; again++) {
        const bury = spec.bury * (1 - again / ORDER_TRIES);
        found = byTag ? orderTags(items, boxes, spec, bury, rng) : order(items, boxes, spec.rack, bury, rng);
      }
      if (!found) continue;
      for (const item of items) {
        item.shown = item.seen.length / item.points.length;
        delete item.seen;
        delete item.points;
        delete item.bits;
      }
      const puzzle = { level, seed, tries, items, boxes: found.boxes, rack: spec.rack, path: found.path };
      return byTag ? { mode, ...puzzle } : puzzle;
    }
  }

  const api = { ROOM, LEVELS, TAG_LEVELS, LEVEL_NAMES, SLACK, COVERED, VISIBLE, build, hits, above, digs, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RoomGenerator = api;
})(typeof window !== 'undefined' ? window : globalThis);
