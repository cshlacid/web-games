'use strict';

// 새 판을 찾는 도구. `node make.js <꼴> <시작 씨앗> <몇 개> <나갈 폴더>`
//
// 뼈대(SHAPES)는 손으로 그린 길이고, 어느 건물끼리 얼마나 오갈지·강과 철길·막아선 건물은 씨앗으로 뽑는다.
// 뽑은 판은 **그대로는 막히고, 이으면 풀리고, 신호등만으로는 안 풀리는 것**만 남긴다. 값(예산과 별)은
// 찾아낸 풀이에서 나온다. 고른 결과는 `more.js`에 자료로 굳혀 두므로 배포에는 이 파일이 쓰이지 않는다.
const fs = require('fs');
const G = require('./geom.js'), Net = require('./network.js'), Mission = require('./mission.js');
const { play, search } = require('./tune.js');

// 길과 그 끝의 건물 자리. mid는 길 옆에 새로 이어야 하는 자리가 아니라 길이 꺾이는 끝이다.
// 나중 길이 먼저 놓인 길에 붙는다. 이음 토막은 양쪽 길을 다 놓은 뒤에 적는다.
const SHAPES = {
  tee: { roads: [[[45, 140], [315, 140]], [[180, 140], [180, 480]]], at: [[45, 140], [315, 140], [180, 480]] },
  hall: { roads: [[[70, 70], [70, 480]], [[290, 70], [290, 480]], [[70, 275], [290, 275]]], at: [[70, 70], [70, 480], [290, 70], [290, 480]] },
  beam: { roads: [[[45, 140], [315, 140]], [[45, 410], [315, 410]], [[180, 140], [180, 410]]], at: [[45, 140], [315, 140], [45, 410], [315, 410]] },
  spur: { roads: [[[130, 65], [130, 485]], [[45, 200], [315, 200]], [[130, 380], [315, 380]]], at: [[130, 65], [130, 485], [45, 200], [315, 200], [315, 380]] },
  comb: { roads: [[[45, 280], [315, 280]], [[110, 70], [110, 280]], [[250, 70], [250, 280]], [[180, 280], [180, 485]]], at: [[45, 280], [315, 280], [110, 70], [250, 70], [180, 485]] },
  ladder: { roads: [[[80, 65], [80, 485]], [[285, 65], [285, 485]], [[80, 190], [285, 190]], [[80, 370], [285, 370]]], at: [[80, 65], [80, 485], [285, 65], [285, 485]] },
  bend: { roads: [[[310, 65], [310, 180], [60, 180], [60, 370], [310, 370], [310, 485]], [[60, 180], [60, 65]], [[60, 370], [60, 485]]], at: [[310, 65], [60, 65], [60, 485], [310, 485]] },
  fork: { roads: [[[55, 70], [55, 480]], [[55, 160], [315, 160]], [[55, 300], [315, 300]], [[55, 420], [315, 420]]], at: [[55, 70], [55, 480], [315, 160], [315, 300], [315, 420]] },
  wye: { roads: [[[60, 75], [180, 220], [180, 485]], [[300, 75], [180, 220]], [[180, 360], [315, 360]]], at: [[60, 75], [300, 75], [180, 485], [315, 360]] },
  ring: { roads: [[[95, 160], [265, 160], [265, 390], [95, 390], [95, 160]], [[95, 160], [95, 60]], [[265, 160], [320, 160]], [[265, 390], [265, 485]], [[95, 390], [40, 390]]], at: [[95, 60], [320, 160], [265, 485], [40, 390]] },
  twin: { roads: [[[45, 170], [315, 170]], [[110, 170], [110, 480]], [[250, 170], [250, 480]], [[180, 60], [180, 170]]], at: [[45, 170], [315, 170], [110, 480], [250, 480], [180, 60]] },
  zig: { roads: [[[45, 90], [200, 90], [200, 250], [80, 250], [80, 400], [315, 400]], [[200, 250], [315, 250]], [[80, 400], [80, 490]], [[200, 90], [315, 90]]], at: [[45, 90], [315, 400], [315, 250], [80, 490], [315, 90]] },
  cross: { roads: [[[50, 80], [310, 470]], [[310, 80], [50, 470]]], at: [[50, 80], [310, 470], [310, 80], [50, 470]] },
  spine: { roads: [[[180, 60], [180, 485]], [[45, 150], [180, 150]], [[180, 230], [315, 230]], [[45, 310], [180, 310]], [[180, 400], [315, 400]]], at: [[180, 60], [180, 485], [45, 150], [315, 230], [45, 310], [315, 400]] },
  town: { roads: [[[100, 60], [100, 485]], [[260, 60], [260, 485]], [[40, 170], [320, 170]], [[100, 330], [320, 330]]], at: [[100, 60], [100, 485], [260, 60], [260, 485], [40, 170], [320, 170], [320, 330]] },
  hook: { roads: [[[50, 80], [50, 400], [300, 400], [300, 485]], [[50, 220], [190, 220], [190, 70]], [[300, 400], [300, 230]]], at: [[50, 80], [300, 485], [190, 70], [300, 230]] },
  gate: { roads: [[[60, 70], [60, 200], [300, 200], [300, 70]], [[60, 480], [60, 340], [300, 340], [300, 480]], [[180, 200], [180, 340]]], at: [[60, 70], [300, 70], [60, 480], [300, 480]] },
  stair: { roads: [[[45, 110], [130, 110], [130, 270], [230, 270], [230, 430], [315, 430]], [[130, 270], [45, 270]], [[230, 270], [315, 270]], [[130, 110], [240, 110]], [[230, 430], [120, 430]]], at: [[45, 110], [315, 430], [45, 270], [315, 270], [240, 110], [120, 430]] },
};
const COLS = ['red', 'blue', 'gold'];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let x = a; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

// 한 판을 뽑는다. want: { feat: 'river'|'rail'|null, goal: 'jam'|'trip'|'rush', steps, over, flows }
function draw(shape, want, seed) {
  const r = rng(seed), pick = (a) => a[Math.floor(r() * a.length)], s = SHAPES[shape];
  const fx = r() < 0.5, fy = r() < 0.5, jig = new Map();
  const tr = ([x, y]) => {
    const k = x + ',' + y;
    // 같은 좌표는 함께 옮겨야 이어진 길이 안 끊긴다. 세로줄과 가로줄째 흔든다.
    const jx = jig.get('x' + x) ?? jig.set('x' + x, Math.round((r() - 0.5) * 24)).get('x' + x), jy = jig.get('y' + y) ?? jig.set('y' + y, Math.round((r() - 0.5) * 34)).get('y' + y);
    const X = Math.max(40, Math.min(320, x + jx)), Y = Math.max(58, Math.min(488, y + jy));
    return [fx ? 360 - X : X, fy ? 546 - Y : Y, k];
  };
  const xy = (p) => { const q = tr(p); return [q[0], q[1]]; };
  const roads = s.roads.map((road) => road.map(xy)), at = s.at.map(xy);
  const order = at.map((p, i) => i).sort(() => r() - 0.5);
  const nWork = want.goal === 'rush' ? 0 : Math.min(3, Math.max(want.steps > 1 ? 3 : 2, at.length > 4 ? 2 + Math.floor(r() * 2) : 2), at.length - 1);
  const places = at.map(([x, y], i) => ({ id: 'abcdefgh'[i], x, y, kind: 'home', col: 'slate' }));
  const flows = [], later = [];
  const rate = () => Math.round((0.2 + r() * 0.35) * 100) / 100;
  if (want.goal === 'rush') {
    const c = places[order[0]]; c.kind = 'stadium'; c.col = 'stadium';
    const outs = order.slice(1, 1 + Math.min(3, at.length - 1)).map((i) => places[i]);
    outs.forEach((p, i) => { p.col = COLS[i]; flows.push({ from: c.id, to: p.id, rate: 0.9, id: 'r' + i, count: 30 }); });
    // 남은 자리에서는 평소 차가 나와 퇴근길을 막는다.
    order.slice(1 + outs.length).slice(0, 2).forEach((i) => flows.push({ from: places[i].id, to: pick(outs).id, rate: 0.25 }));
  } else {
    order.slice(0, nWork).forEach((i, k) => { places[i].kind = 'work'; places[i].col = COLS[k]; });
    const works = order.slice(0, nWork).map((i) => places[i]), homes = order.slice(nWork).map((i) => places[i]);
    if (want.steps > 1) works[nWork - 1].kind = 'factory';
    for (const h of homes) {
      const n = works.length > 1 && r() < 0.75 ? 2 : 1;
      works.slice().sort(() => r() - 0.5).slice(0, n).forEach((w) => (want.steps > 1 && w.kind === 'factory' ? later : flows).push({ from: h.id, to: w.id, rate: rate() }));
    }
    // 회사끼리, 회사에서 집으로도 조금은 다닌다. 한쪽으로만 흐르면 맞은편 차로가 늘 빈다.
    for (let k = 0; k < 1 + Math.floor(r() * 2); k++) { const a = pick(works), b = pick(places); if (a !== b && !(want.steps > 1 && (a.kind === 'factory' || b.kind === 'factory')) && !flows.some((f) => f.from === a.id && f.to === b.id)) flows.push({ from: a.id, to: b.id, rate: rate() * 0.7 }); }
    if (want.goal === 'trip') {
      const h = works[works.length - 1]; h.kind = 'hospital'; h.col = 'hosp';
      for (const f of flows.slice()) if (f.to === h.id) flows.splice(flows.indexOf(f), 1);
      const far = homes.slice().sort((p, q) => Math.hypot(q.x - h.x, q.y - h.y) - Math.hypot(p.x - h.x, p.y - h.y))[0];
      flows.push({ from: far.id, to: h.id, rate: 0.13, id: 'amb', amb: true });
    }
    if (want.steps > 1 && !later.length) for (const h of homes.slice(0, 2)) later.push({ from: h.id, to: works[nWork - 1].id, rate: rate() });
  }
  if (!flows.length) return null;
  const stage = { id: 'x', w: 360, h: 540, over: !!want.over, stars: [1, 1], places, roads, blocks: [], steps: [{ budget: 900, flows, goals: [] }] };
  if (later.length) stage.steps.push({ budget: 500, flows: later, goals: [] });
  const base = () => Net.build(stage, []);
  let net = base();
  const segs = net.edges.filter((e) => !e.dead).map((e) => e.line);
  const nodes = net.nodes.filter((n) => n.place || n.edges.length > 2);
  if (want.feat) {
    const w = want.feat === 'river' ? 44 + Math.round(r() * 8) : 0;
    let ok = null;
    for (let k = 0; k < 40 && !ok; k++) {
      const y0 = 110 + r() * 330, a = y0 + (r() - 0.5) * 70, b = y0 + (r() - 0.5) * 70, m = y0 + (r() - 0.5) * 60;
      const pts = [[-20, a], [110, m], [250, m + (r() - 0.5) * 24], [380, b]].map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) }));
      const ln = G.line(G.fillet(pts, 70, 8)), gap = (want.feat === 'river' ? w / 2 : 0) + 30;
      if (nodes.some((n) => G.nearest(ln, n).d < gap)) continue;
      const cuts = segs.map((e) => G.crossings(ln, e)).filter((c) => c.length);
      if (!cuts.length || cuts.length > 2 || cuts.some((c) => c.length > 1)) continue;
      // 물가를 따라 나란히 달리는 길은 그림이 흐트러진다.
      if (segs.some((e) => { let near = 0; for (let q = 0; q < e.len; q += 6) if (G.nearest(ln, G.at(e, q)).d < w / 2 + 10) near += 6; return near > w + 90; })) continue;
      ok = pts;
    }
    if (!ok) return null;
    if (want.feat === 'river') stage.water = [{ w, pts: ok }]; else stage.rails = [{ pts: ok }];
  }
  // 막아선 건물. 길과 물에 닿지 않는 빈터에만 세운다.
  const full = stage.water ? stage.water.map((w) => ({ ln: G.line(G.fillet(w.pts, 70, 8)), d: w.w / 2 + 8 })) : (stage.rails || []).map((w) => ({ ln: G.line(G.fillet(w.pts, 70, 8)), d: 16 }));
  for (let k = 0, n = 3 + Math.floor(r() * 3); k < 160 && stage.blocks.length < n; k++) {
    const b = { x: Math.round(24 + r() * 250), y: Math.round(40 + r() * 390), w: Math.round(44 + r() * 26), h: Math.round(50 + r() * 36) };
    if (b.x + b.w > 340 || b.y + b.h > 500) continue;
    const ring = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) ring.push({ x: b.x + b.w * i / 4, y: b.y + b.h * j / 4 });
    if (ring.some((p) => segs.some((e) => G.nearest(e, p).d < 18) || places.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 38) || full.some((f) => G.nearest(f.ln, p).d < f.d))) continue;
    if (stage.blocks.some((c) => b.x < c.x + c.w + 16 && c.x < b.x + b.w + 16 && b.y < c.y + c.h + 16 && c.y < b.y + b.h + 16)) continue;
    stage.blocks.push(b);
  }
  return stage;
}

const fix = (st) => { const c = JSON.parse(JSON.stringify(st)); for (const w of [...(c.water || []), ...(c.rails || [])]) w.pts = G.fillet(w.pts, 70, 8); return c; };
const scaled = (st, k) => { const c = JSON.parse(JSON.stringify(st)); for (const s of c.steps) for (const f of s.flows) if (!f.count && !f.amb) f.rate = Math.round(f.rate * k * 100) / 100; return c; };

// 그대로 두었을 때 얼마나 막히나. 못 나온 비율과 멈춘 차.
function jammed(st) {
  const T = require('./traffic.js'), s = T.create(Net.build(st, []), Mission.flowsOf(st, 0), 7);
  T.run(s, 120); const a = s.asked, b = s.turned; let j = 0;
  for (let i = 0; i < 1800; i++) { T.step(s); j += s.stuck; }
  const amb = s.flows.find((f) => f.def.amb);
  return { spill: (s.turned - b) / Math.max(1, s.asked - a), jam: j / 1800, trip: amb && amb.last.length ? amb.last.reduce((x, y) => x + y, 0) / amb.last.length : 0 };
}

// 건물 문 하나가 감당 못 하면 길을 고쳐도 소용없다. 넘치는 건물만 그 몫으로 줄인다.
function ease(st) {
  const all = st.steps.flatMap((s) => s.flows).filter((f) => !f.amb);
  for (const [side, cap] of [['from', 0.95], ['to', 1.1]]) for (const p of st.places) {
    const mine = all.filter((f) => f[side] === p.id), sum = mine.reduce((n, f) => n + f.rate, 0);
    if (sum > cap) for (const f of mine) f.rate = Math.floor(f.rate * cap / sum * 100) / 100;
  }
}

function tune(raw, want, tries, note) {
  let st = null, seen = null;
  if (want.goal === 'rush') {
    st = raw; const base = fix(st);
    // 아무것도 안 했을 때 65초에 다 못 나오는 만큼을 목표로 삼는다.
    const T = require('./traffic.js'), s = T.create(Net.build(base, []), Mission.flowsOf(base, 0), 7);
    let t = 0; while (t < 260 && s.flows.reduce((n, f) => n + (f.def.count ? f.got : 0), 0) < 90) { T.step(s); t += T.DT; }
    if (t < 85) return note('안 막힘 ' + t.toFixed(0));
    const time = Math.round(Math.max(55, Math.min(90, t * 0.62)) / 5) * 5;
    st.steps[0].goals = [{ type: 'rush', count: 90, time }]; seen = { t };
  } else {
    for (const k of [0.75, 0.9, 1.05, 1.2, 1.4, 1.65, 1.9]) {
      const c = scaled(raw, k);
      ease(c);
      const j = jammed(fix(c));
      if (j.spill > 0.22 && j.jam > 9) { st = c; seen = j; break; }
    }
    if (!st) return note('안 막힘');
    const max = st.steps[0].flows.length > 5 ? 6 : 5;
    st.steps.forEach((s) => { s.goals = [{ type: 'jam', max }]; });
    if (want.goal === 'trip') {
      const f = st.steps[0].flows.find((x) => x.amb), a = st.places.find((p) => p.id === f.from), b = st.places.find((p) => p.id === f.to);
      const free = (Math.abs(a.x - b.x) + Math.abs(a.y - b.y)) / 48;
      if (seen.trip < free * 1.5) return note('구급차 안 막힘');
      st.steps[0].goals = [{ type: 'jam', max: max + 3 }, { type: 'trip', flow: 'amb', max: Math.round(free * 1.35 + 2) }];
    }
  }
  const full = fix(st);
  const lights = Net.build(full, []).nodes.filter((n) => !n.place && n.edges.length > 2).map((n) => ({ light: { x: n.x, y: n.y } }));
  for (const set of [lights, ...lights.map((l) => [l])]) if (play(full, set, 60).ok) return note('신호등만으로 풀림');
  const r = search(full, tries);
  if (r.none.ok) return note('그대로 풀림');
  if (!r.wins.length) return note('풀이 없음');
  // 찾는 동안 쌓인 군더더기 획을 하나씩 빼 본다. 남겨 두면 별 셋의 값이 부풀려진다.
  for (const w of r.wins.slice(0, 10)) {
    for (let i = w.put.length - 1; i >= 0 && w.put.length > 1; i--) {
      const less = w.put.filter((p, k) => k !== i), q = play(full, less, 100);
      if (q.ok && play(full, less, 100, 21).ok) { w.put = less; w.cost = q.cost; }
    }
  }
  r.wins.sort((x, y) => x.cost - y.cost);
  const good = [], keys = new Set();
  for (const w of r.wins.slice(0, 14)) {
    const key = Math.round(w.cost / 12);
    if (keys.has(key)) continue;
    keys.add(key);
    let ok = 0; for (const s of [7, 21, 33, 46, 59]) if (play(full, w.put, 100, s).ok) ok++;
    if (ok >= 4) good.push({ cost: w.cost, ok, put: w.put.map((p) => (p.light ? { light: { x: Math.round(p.light.x), y: Math.round(p.light.y) } } : { over: !!p.over, pts: p.pts.map((q) => [+q.x.toFixed(1), +q.y.toFixed(1)]) })) });
    if (good.length >= 2) break;
  }
  if (!good.length) return note('운으로만 풀림');
  if (good[0].cost < 80) return note('너무 쌈 ' + good[0].cost);
  return { st, seen, wins: r.wins.length, solo: r.solo, soloTries: r.soloTries, good, strokes: good[0].put.length };
}

module.exports = { draw, tune, SHAPES, fix };
if (require.main === module) {
  const [, , shape, kind, from, count, dir, tries] = process.argv;
  const [goal, feat, over, steps] = kind.split('-');   // 예: jam-river-o-2
  const want = { goal, feat: feat && feat !== 'x' ? feat : null, over: over === 'o', steps: +steps || 1 };
  for (let s = +from; s < +from + +count; s++) {
    const raw = draw(shape, want, s * 7919 + shape.length * 31);
    let why = '그림 안 됨';
    const got = raw && tune(raw, want, +tries || 160, (m) => { why = m; return null; });
    console.log(shape, kind, s, got ? `좋음 값 ${got.good.map((g) => g.cost)} 획 ${got.strokes} 풀이 ${got.wins} 한 획 ${got.solo}/${got.soloTries}` : why);
    if (got) fs.writeFileSync(`${dir}/${shape}_${kind}_${s}.json`, JSON.stringify(got));
  }
}
