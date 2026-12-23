'use strict';

// 그림 하나에서 실타래 줄을 만든다.
//
// **정답 순서를 먼저 뽑고 거기서 실타래를 나눈다.** 대기 자리가 한 칸뿐이라고 치고
// 그림을 아래에서부터 떠 가며, 지금 뜰 수 있는 색 하나를 골라 그 색만으로 이어 뜰 수
// 있는 만큼(그 색을 뜨다 드러나는 같은 색까지)을 실타래 하나로 끊는다. 이렇게 나온
// 줄은 순서대로 올리기만 하면 반드시 끝까지 떠진다.
//
// 그 순서를 실타래 줄 여섯 개에 나눠 담을 때, 순서를 지키면 다음에 필요한 실타래가
// 언제나 어느 줄의 맨 앞에 있어 대기 자리를 쓸 일이 없다. 그래서 줄 안에서 이웃한
// 둘을 일부러 뒤바꾼다 — 필요한 실타래가 아직 못 쓰는 실타래 뒤에 묻히고, 앞의 것을
// 대기 자리에 잠시 올려 두어야 꺼낼 수 있게 된다. 뒤바꾼 판은 풀이기로 그 대기 자리
// 크기에서 풀리는지 확인하고, 안 풀리면 덜 뒤바꿔 다시 만든다.
(function () {
  const R = typeof require === 'function' ? require('./rules.js') : window.KnitRules;
  const P = typeof require === 'function' ? require('./pictures.js') : window.KnitPictures;

  const LANES = 6;

  // **난이도는 그림의 크기다.** 대기 자리 수와 뒤섞는 정도는 셋이 같고, 그림이 커지면
  // 실타래가 늘어 줄이 깊어지고 고를 일이 많아진다. 처음에는 대기 자리 수(6·5·4)로
  // 갈랐는데, 사용자가 그림 크기로 가르자고 해서 바꿨다.
  //
  // spool은 실타래 하나가 뜨는 코 수의 범위. 그림이 커질수록 같이 키운다 — 너무
  // 작으면 큰 그림에서 실타래가 백 개를 넘어 한 판이 늘어지고, 너무 크면 한 번 올린
  // 실타래가 오래 자리를 차지해 고를 것이 없어진다.
  //
  // 어려움과 매우 어려움은 대기 자리를 하나 줄인다(처음에는 매우 어려움만). 그림만 더 키우면 한 판이 길어질 뿐 고르는
  // 맛은 어려움과 비슷했다. 12×14 쉬움은 너무 쉽다고 해서(사용자) 없애고 하나씩 내린
  // 뒤, 매우 어려움에 40×45를 새로 그렸다.
  const SHUFFLE = 0.35;
  const LEVELS = {
    easy: { w: 16, h: 18, rack: 5, spool: [6, 14] },
    normal: { w: 24, h: 28, rack: 5, spool: [9, 20] },
    hard: { w: 32, h: 36, rack: 4, spool: [12, 26] },
    veryhard: { w: 40, h: 45, rack: 4, spool: [16, 34] },
    // 히든 스테이지. 난이도 단추에는 없고, 쉬움·보통·어려움을 다 이긴 뒤 매우 어려움을
    // 두 번 눌러 연다(main.js).
    // 그림을 키워 선명하게 하는 대신 대기 자리를 늘려 너무 어렵지 않게 했다(사용자가 정함).
    // 다섯으로는 실타래가 169개쯤이라 매우 어려움보다도 어려워 여섯으로 다시 늘렸다.
    hidden: { w: 64, h: 72, rack: 6, spool: [40, 80], grouped: true },
  };
  const LEVEL_NAMES = Object.keys(LEVELS);

  // 작은 그림을 두 배로 키워 큰 난이도에서도 내 보았으나 걷어냈다. 색 수가 그 크기로 그린
  // 그림보다 두세 개 적어(매우 어려움 8.3색, 키운 보통 그림 5.8색) 한 난이도 안에서 판의
  // 무게가 크게 갈렸다.
  function picturesFor(level) {
    const spec = LEVELS[level];
    return P.PICTURES.filter((p) => p.rows.length === spec.h && p.rows[0].length === spec.w);
  }

  // 풀이기가 이만큼 넘게 갈래를 따지면 그 판은 버린다. 판 하나 만드는 데 폰에서
  // 기다리게 하지 않으려는 상한이다.
  const SOLVE_BUDGET = 4000;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function parsePicture(picture) {
    const keys = Object.keys(picture.palette);
    const index = {};
    keys.forEach((k, i) => { index[k] = i; });
    const h = picture.rows.length;
    const w = picture.rows[0].length;
    const cells = [];
    for (const row of picture.rows) {
      for (const ch of row) cells.push(index[ch]);
    }
    return { id: picture.id, w, h, colors: keys.map((k) => picture.palette[k]), cells };
  }

  // 그 색만 계속 뜬다면 몇 코까지 떠지는가.
  function reach(state, color) {
    const copy = R.clone(state);
    let count = 0;
    for (;;) {
      const col = R.pickColumn(copy, color);
      if (col < 0) return count;
      copy.height[col]++;
      count++;
    }
  }

  // grouped면 **어느 것을 먼저 올려도 끝까지 떠지는 실타래끼리 묶어** 잇는다. 한 시점(base)에서
  // 저마다 뜰 수 있는 코 수로 서로 다른 색을 줄 수만큼 끊으면, 남의 색을 먼저 떠도 제 코가
  // 줄지 않으므로 순서가 바뀌어도 된다. 하나씩 이어 뽑기만 하면 앞의 것을 다 떠야 드러나는
  // 코까지 실에 담겨, 뜰 수 있어 보여 올린 실타래가 뜨다 말고 대기 자리를 차지한다.
  function buildSequence(pic, rng, spoolRange, grouped) {
    const [SPOOL_MIN, SPOOL_MAX] = spoolRange;
    const state = R.newState({ w: pic.w, h: pic.h, cells: pic.cells, lanes: [], rack: 1 }, 1);
    const total = pic.w * pic.h;
    const sequence = [];
    let knitted = 0;
    let base = null;
    let used = new Set();
    const reachable = (from, skip) => {
      const options = [];
      for (let color = 0; color < pic.colors.length; color++) {
        const r = skip.has(color) ? 0 : reach(from, color);
        if (r > 0) options.push({ color, r });
      }
      return options;
    };
    while (knitted < total) {
      let options = [];
      if (grouped) {
        if (base && used.size < LANES) options = reachable(base, used);
        if (!options.length) { base = R.clone(state); used = new Set(); options = reachable(base, used); }
      } else options = reachable(state, used);
      // 눈·코처럼 두세 코짜리 색은 어쩔 수 없이 작은 실타래가 되지만, 고를 수 있으면
      // 큰 쪽을 먼저 골라 자잘한 실타래가 쌓이지 않게 한다.
      // 묶어 낼 때는 문턱을 실타래 하나의 크기까지 올려, 색이 넉넉히 모인 뒤에 한 번에 낸다.
      const enough = grouped ? Math.max(4, Math.min(SPOOL_MIN, Math.max(...options.map((o) => o.r)))) : 4;
      const roomy = options.filter((o) => o.r >= enough);
      const pool = roomy.length ? roomy : options;
      const pick = pool[Math.floor(rng() * pool.length)];
      if (grouped) used.add(pick.color);
      let size = Math.min(pick.r, SPOOL_MIN + Math.floor(rng() * (SPOOL_MAX - SPOOL_MIN + 1)));
      // 끊고 남는 것이 두세 코뿐이면 그것까지 한 실타래에 담는다.
      if (pick.r - size < 3) size = pick.r;
      for (let i = 0; i < size; i++) {
        const col = R.pickColumn(state, pick.color);
        state.height[col]++;
      }
      knitted += size;
      sequence.push({ color: pick.color, size });
    }
    return sequence;
  }

  function assignLanes(sequence, rng, shuffle) {
    const lanes = Array.from({ length: LANES }, () => []);
    for (const spool of sequence) {
      const shortest = Math.min(...lanes.map((l) => l.length));
      const open = lanes.filter((l) => l.length <= shortest + 1);
      open[Math.floor(rng() * open.length)].push({ color: spool.color, size: spool.size });
    }
    for (const lane of lanes) {
      for (let i = 0; i + 1 < lane.length; i++) {
        if (rng() < shuffle) {
          [lane[i], lane[i + 1]] = [lane[i + 1], lane[i]];
          i++;
        }
      }
    }
    lanes.forEach((lane, l) => lane.forEach((spool, i) => { spool.id = l * 100 + i; }));
    return lanes;
  }

  // 사람이 "지금 뜨는 것이 다 멈추면 하나 올린다"만 지켜도 풀리는가. 실제 사람은
  // 뜨는 도중에도 올릴 수 있지만, 기다리는 길이 하나라도 있으면 풀 수 있는 판이다.
  // 풀리면 true, 안 풀리면 false, 상한을 넘으면 null. path를 넘기면 풀린 길의
  // 줄 번호를 차례로 담는다(테스트가 그 길을 그대로 따라 둔다).
  function solve(puzzle, rack, budget, path) {
    const seen = new Set();
    let nodes = 0;
    const limit = budget || SOLVE_BUDGET;
    function key(s) {
      return s.pos.join(',') + '|' + s.height.join(',') + '|' +
        s.rack.map((x) => (x ? x.color + ':' + x.left : '-')).join(',');
    }
    function rec(s) {
      R.runToIdle(s);
      if (R.won(s)) return true;
      if (R.freeSlot(s) < 0) return false;
      if (++nodes > limit) throw new Error('budget');
      const k = key(s);
      if (seen.has(k)) return false;
      seen.add(k);
      // 지금 뜰 수 있는 실타래부터 본다. 사람도 그렇게 고르고, 풀리는 길을 먼저 만난다.
      const order = [];
      for (let lane = 0; lane < s.lanes.length; lane++) {
        const spool = R.front(s, lane);
        if (spool) order.push({ lane, ready: R.canKnit(s, spool.color) });
      }
      order.sort((a, b) => b.ready - a.ready);
      for (const { lane } of order) {
        const next = R.clone(s);
        R.take(next, lane);
        if (path) path.push(lane);
        if (rec(next)) return true;
        if (path) path.pop();
      }
      return false;
    }
    try {
      return rec(R.newState(puzzle, rack));
    } catch (e) {
      if (e.message === 'budget') return null;
      throw e;
    }
  }

  // 다음 판의 그림. 아직 안 뜬 그림이 남아 있으면 그 가운데서 고른다 — 그림이 많아도
  // 아무거나 고르면 이미 뜬 것이 자꾸 되돌아와 모음이 좀처럼 차지 않는다. 다 떴으면
  // 아무거나 고르되, 바로 앞 판의 그림은 피한다.
  function nextPicture(level, doneIds, lastIndex, rng) {
    const pictures = picturesFor(level);
    const done = new Set(doneIds || []);
    let pool = pictures.map((_, i) => i).filter((i) => !done.has(pictures[i].id) && i !== lastIndex);
    if (!pool.length) pool = pictures.map((_, i) => i).filter((i) => i !== lastIndex);
    if (!pool.length) pool = [0];
    return pool[Math.floor((rng || Math.random)() * pool.length)];
  }

  // pictureIndex는 그 난이도의 그림 가운데 몇 번째인가.
  function generate(level, seed, pictureIndex) {
    if (!LEVELS[level]) level = 'normal';
    const spec = LEVELS[level];
    const pictures = picturesFor(level);
    const rng = mulberry32(seed == null ? Math.floor(Math.random() * 2 ** 31) : seed);
    const index = pictureIndex == null ? Math.floor(rng() * pictures.length) : pictureIndex;
    const pic = parsePicture(pictures[index]);
    const sequence = buildSequence(pic, rng, spec.spool, spec.grouped);
    let shuffle = SHUFFLE;
    for (let attempt = 0; attempt < 12; attempt++) {
      const lanes = assignLanes(sequence, rng, shuffle);
      const puzzle = { picture: pic.id, pictureIndex: index, level, w: pic.w, h: pic.h, colors: pic.colors, cells: pic.cells, lanes, rack: spec.rack, shuffle };
      // 뒤바꾸지 않은 줄은 순서대로 올리면 언제나 풀리므로 확인할 것이 없다.
      if (shuffle === 0 || solve(puzzle, spec.rack) === true) return puzzle;
      if (attempt % 3 === 2) shuffle = Math.max(0, shuffle - 0.15);
      if (attempt === 10) shuffle = 0;
    }
    return null;
  }

  const api = { LANES, LEVELS, LEVEL_NAMES, picturesFor, nextPicture, parsePicture, buildSequence, assignLanes, solve, generate, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.KnitGenerator = api;
})();
