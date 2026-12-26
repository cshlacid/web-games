'use strict';

// node games/roadworks/roadworks.test.js
const assert = require('assert');
const G = require('./geom.js'), Net = require('./network.js'), Traffic = require('./traffic.js'), Mission = require('./mission.js');
const Stages = require('./stages.js'), { play } = require('./tune.js');

let n = 0;
const test = (name, fn) => { fn(); n++; console.log('통과', name); };
const by = (id) => Stages.find((s) => s.id === id);

// 손가락이 지나간 것처럼 촘촘한 점으로 편다. 'o'로 시작하면 고가도로다.
function stroke(text) {
  const over = text[0] === 'o', p = text.replace(/^o/, '').trim().split(/\s+/).map((q) => q.split(',').map(Number)), raw = [];
  for (let i = 0; i + 1 < p.length; i++) for (let k = 0; k < 12; k++) raw.push({ x: p[i][0] + (p[i + 1][0] - p[i][0]) * k / 12, y: p[i][1] + (p[i + 1][1] - p[i][1]) * k / 12 });
  raw.push({ x: p[p.length - 1][0], y: p[p.length - 1][1] });
  return { raw, over };
}
function put(stage, texts) {
  const done = [];
  for (const text of texts) {
    if (text[0] === 'L') { const [x, y] = text.slice(1).split(',').map(Number); done.push({ light: { x, y }, cost: Net.LIGHT_COST }); continue; }
    const s = stroke(text), pl = Net.plan(Net.build(stage, done.filter((d) => !d.light)), s.raw, { over: s.over });
    assert(pl.ok, `${stage.id} ${text}: ${pl.why}`);
    done.push({ pts: pl.pts, over: s.over, cost: pl.cost });
  }
  return done;
}
const live = (net) => net.edges.filter((e) => !e.dead);

test('길 자르기는 길이를 지킨다', () => {
  const ln = G.line(G.fillet([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }], 40, 5));
  const a = G.line(G.cut(ln, 0, 70)), b = G.line(G.cut(ln, 70, ln.len));
  assert(Math.abs(a.len + b.len - ln.len) < 0.5);
});

test('처음 길은 판마다 한 덩어리로 이어져 있다', () => {
  for (const st of Stages) {
    const net = Net.build(st, []), seen = new Set([net.nodes.findIndex((v) => v.place && v.edges.length)]), todo = [...seen];
    while (todo.length) for (const id of net.nodes[todo.pop()].edges) for (const k of [net.edges[id].a, net.edges[id].b]) if (!seen.has(k)) { seen.add(k); todo.push(k); }
    // 첫 판의 아래 동네만 일부러 끊어 두었다.
    const cut = net.nodes.filter((v) => v.place && !seen.has(v.id)).map((v) => v.place.id);
    assert.deepStrictEqual(cut, st.id === 'first' ? ['n'] : [], st.id);
  }
});

test('길 한가운데에 이으면 그 자리에 교차로가 난다', () => {
  const st = by('corner'), before = Net.build(st, []), after = Net.build(st, put(st, ['100,280 180,190']));
  assert.strictEqual(after.nodes.filter((v) => v.edges.length > 2).length, before.nodes.filter((v) => v.edges.length > 2).length + 2);
});

test('가로지르는 길에도 교차로가 나고, 고가도로는 만나지 않는다', () => {
  const st = by('final');
  const flat = Net.build(st, put(st, ['136,400 121,298 106,190'])), high = Net.build(st, put(st, ['o 136,400 121,298 106,190']));
  const cross = (net) => net.nodes.filter((v) => v.edges.length > 3).length;
  assert.strictEqual(cross(flat), cross(high) + 1);
  assert(high.cost > flat.cost * 1.4);
});

test('놓을 수 없는 길은 까닭을 댄다', () => {
  const why = (id, text) => { const s = stroke(text); return Net.plan(Net.build(by(id), []), s.raw, { over: s.over }).why; };
  assert.strictEqual(why('corner', '100,280 100,400'), 'open');
  assert.strictEqual(why('grid', '120,215 240,215'), 'block');
  assert.strictEqual(why('rail', '270,150 270,400'), 'rail');
  assert.strictEqual(why('corner', '80,280 90,281 100,280'), 'short');
});

test('물 위는 세 배다', () => {
  const st = by('river'), s = stroke('300,180 300,370'), pl = Net.plan(Net.build(st, []), s.raw);
  assert(pl.ok && pl.wet > 40);
  assert(Math.abs(pl.cost - (G.line(pl.pts).len + pl.wet * 2)) < 2);
});

test('지우면 처음과 똑같은 길로 돌아온다', () => {
  const st = by('grid'), both = put(st, ['80,150 120,215', '120,268 240,268']);
  const shape = (net) => live(net).map((e) => e.line.len.toFixed(2)).sort().join();
  assert.strictEqual(shape(Net.build(st, [])), shape(Net.build(st, Net.build(st, both).strokes.slice(0, 0))));
  assert.strictEqual(shape(Net.build(st, both.slice(1))), shape(Net.build(st, Net.build(st, both).strokes.slice(1))));
});

test('붙어 있던 길을 지우면 매달린 길도 함께 사라진다', () => {
  const st = by('corner'), two = put(st, ['40,280 110,150 180,120', '112,146 125,90 180,70']);
  const net = Net.build(st, two.slice(1));
  assert.strictEqual(net.lost.length, 1);
  assert.strictEqual(net.cost, 0);
});

test('차가 서로 겹치지 않는다', () => {
  for (const id of ['corner', 'grid', 'final']) {
    const st = by(id), net = Net.build(st, []), sim = Traffic.create(net, Mission.flowsOf(st, 0));
    let bad = 0;
    for (let i = 0; i < 1800; i++) {
      Traffic.step(sim);
      if (i % 6) continue;
      const p = sim.cars.map((c) => { const q = Traffic.pose(sim, c); return [q.x - q.dx * 4.5, q.y - q.dy * 4.5]; });
      for (let a = 0; a < p.length; a++) for (let b = a + 1; b < p.length; b++) if (Math.hypot(p[a][0] - p[b][0], p[a][1] - p[b][1]) < 4.2) bad++;
    }
    assert(bad <= 3, `${id} 겹침 ${bad}`);
  }
});

test('길을 이어도 달리던 차는 그 자리에 남는다', () => {
  const st = by('corner'), sim = Traffic.create(Net.build(st, []), Mission.flowsOf(st, 0));
  Traffic.run(sim, 60);
  const was = new Map(sim.cars.map((c) => [c.id, Traffic.pose(sim, c)]));
  const lost = Traffic.swap(sim, Net.build(st, put(st, ['100,280 180,190'])));
  assert(lost <= 1, `사라진 차 ${lost}`);
  for (const c of sim.cars) { const p = Traffic.pose(sim, c), q = was.get(c.id); assert(Math.hypot(p.x - q.x, p.y - q.y) < 21); }
});

test('달리는 중에 길을 이어도 남의 건물 문을 막는 차가 없다', () => {
  let tried = 0;
  for (const st of Stages) for (let k = 0; k < 40; k++) {
    let net = Net.build(st, []);
    const sim = Traffic.create(net, Mission.flowsOf(st, 0), k + 1), pts = [];
    Traffic.run(sim, 30 + k * 0.37);
    for (const e of live(net)) for (let i = 2; i < e.line.pts.length; i += 4) pts.push(e.line.pts[i]);
    let pl = null;
    for (let j = 0; j < 200 && !(pl && pl.ok); j++) pl = Net.plan(net, [pts[(k * 31 + j * 17) % pts.length], pts[(k * 13 + j * 29) % pts.length]], { over: !!st.over && k % 3 === 0 });
    if (!pl.ok) continue;
    tried++;
    net = Net.build(st, [{ pts: pl.pts, over: pl.over }]);
    Traffic.swap(sim, net); Traffic.run(sim, 8);
    for (const c of sim.cars) { const to = c.arc ? null : net.lanes[c.lane].to; assert(to === null || !net.nodes[to].place || to === c.to, `${st.id} ${k}`); }
  }
  assert(tried > 300);
});

test('잇고 지우기를 되풀이해도 차가 끝까지 달려 건물로 들어간다', () => {
  for (const st of Stages) for (let k = 0; k < 6; k++) {
    let r = k * 7919 + 1;
    const rnd = () => { r = (r * 1103515245 + 12345) % 2147483648; return r / 2147483648; };
    let net = Net.build(st, []);
    const sim = Traffic.create(net, Mission.flowsOf(st, 0), 7);
    Traffic.run(sim, 60);
    for (let act = 0; act < 8; act++) {
      if (net.strokes.length && rnd() < 0.45) net = Net.build(st, net.strokes.filter((s, i) => i !== Math.floor(rnd() * net.strokes.length)));
      else {
        const pts = net.nodes.filter((v) => v.place), pick = () => pts[Math.floor(rnd() * pts.length)];
        for (const e of live(net)) for (let i = 1; i < e.line.pts.length; i += 2) pts.push(e.line.pts[i]);
        let pl = null;
        for (let j = 0; j < 80 && !(pl && pl.ok); j++) pl = Net.plan(net, [pick(), pick()], { over: !!st.over && rnd() < 0.3 });
        if (pl.ok) net = Net.build(st, net.strokes.concat({ pts: pl.pts, over: pl.over }));
      }
      Traffic.swap(sim, net);
      for (let i = 0; i < 360; i++) Traffic.step(sim);
      net.lanes.forEach((l, i) => { const c = sim.L[i][0]; if (c && net.nodes[l.to].place) assert(c.v > 0.5 || c.stop < 3, `${st.id} ${k}: 건물 문 앞에서 선 차`); });
    }
  }
});

test('길을 이은 순간 달리던 차도 저마다 제 길 위에 있다', () => {
  for (const [id, text] of [['corner', '92,280 104,266 180,190'], ['river', '300,180 300,370'], ['grid', '80,150 120,215']]) {
    const st = by(id), before = Net.build(st, []), after = Net.build(st, put(st, [text]));
    for (let k = 0; k < 40; k++) {
      const sim = Traffic.create(before, Mission.flowsOf(st, 0), 7);
      Traffic.run(sim, 60 + k * 0.37); Traffic.swap(sim, after);
      for (let i = 0; i < 90; i++) {
        Traffic.step(sim);
        for (const c of sim.cars) assert(c.arc ? sim.busy[c.arc.node].includes(c) : sim.L[c.lane].includes(c), `${id} ${k}: 길에 없는 차`);
        assert.strictEqual(sim.cars.filter((c) => !c.arc).length, sim.L.reduce((m, l) => m + l.length, 0));
      }
    }
  }
});

test('막혔다고 같은 네거리로 되돌아오는 먼 길로 돌지 않는다', () => {
  // 왼쪽 집에서 오른쪽 파란 건물로 가는 차는 위쪽 빗길을 탈 까닭이 없다.
  const st = by('corner'), before = Net.build(st, []), after = Net.build(st, put(st, ['88,280 100,268 180,182'])), seen = new Set(), far = new Set();
  for (let k = 0; k < 4; k++) {
    const sim = Traffic.create(before, Mission.flowsOf(st, 0), 7 + k);
    Traffic.run(sim, 90); Traffic.swap(sim, after);
    for (let i = 0; i < 2700; i++) {
      Traffic.step(sim);
      for (const c of sim.cars) if (!c.arc && after.nodes[c.to].place.id === 'd') { seen.add(k + ':' + c.id); if (after.lanes[c.lane].own >= 0) far.add(k + ':' + c.id); }
    }
  }
  assert(seen.size > 60 && far.size <= seen.size * 0.02, `${far.size}/${seen.size}`);
});

test('신호등은 교차로에만 서고, 길을 지워 교차로가 사라지면 함께 거둔다', () => {
  const st = by('corner'), road = put(st, ['92,280 104,266 180,190']), net = Net.build(st, road, [{ x: 180, y: 280 }, { x: 180, y: 190 }, { x: 180, y: 400 }]);
  assert.strictEqual(net.lights.length, 2);
  assert.strictEqual(net.cost, net.strokes[0].cost + 2 * Net.LIGHT_COST);
  const back = Net.build(st, [], net.lights);
  assert.strictEqual(back.lights.length, 1);
  assert.strictEqual(back.cost, Net.LIGHT_COST);
});

test('신호등이 켜진 교차로에서는 한 무리만 들어서고, 어느 갈래도 굶지 않는다', () => {
  const st = by('light'), net = Net.build(st, [], [{ x: 186, y: 288 }]), sim = Traffic.create(net, Mission.flowsOf(st, 0), 7), id = net.nodes.findIndex((n) => n.light);
  Traffic.run(sim, 30);
  for (let i = 0; i < 3600; i++) {
    const was = new Set(sim.busy[id]);
    Traffic.step(sim);
    const g = sim.light[id];
    for (const c of sim.busy[id]) if (!was.has(c)) assert(g.groups[g.at].includes(c.held.in), '빨간불에 든 차');
    for (const c of sim.cars) assert(c.stop < 40, '굶은 차');
  }
});

test('아무 데나 이었다 지우는 것만으로는 체증이 풀리지 않는다', () => {
  const st = by('light'), net = Net.build(st, []);
  for (const seed of [7, 20, 33]) {
    const sim = Traffic.create(net, Mission.flowsOf(st, 0), seed);
    Traffic.run(sim, 90);
    const jam = sim.stuck;
    Traffic.swap(sim, Net.build(st, [])); Traffic.run(sim, 40);
    assert(sim.stuck > jam * 0.7, `${jam} → ${sim.stuck}`);
  }
});

test('길만 길어져 잠깐 빈 것은 풀린 것이 아니다', () => {
  const st = by('merge');
  for (const way of ['70,200 180,300', '144,200 160,208 180,220']) for (const seed of [7, 21, 99]) assert(!play(st, put(st, [way]), 90, seed).ok, way);
});

test('그림으로 이어진 길은 차에게도 이어져 있다', () => {
  for (const st of Stages) {
    const net = Net.build(st, []);
    for (const n of net.nodes) for (const e of net.edges) {
      if (e.dead || n.edges.includes(e.id)) continue;
      assert(G.nearest(e.line, n).d > 12, `${st.id}: 점 ${n.id}가 길 ${e.id}에 닿기만 하고 이어지지 않았다`);
    }
  }
});

test('풀고 나면 빨리 감기가 끝난다', () => {
  const st = by('first'), net = Net.build(st, put(st, ['250,420 250,250'])), sim = Traffic.create(net, Mission.flowsOf(st, 0), 7), m = Mission.create(st);
  let fast = false;
  for (let i = 0; i < 9000 && m.state === 'play'; i++) { Traffic.step(sim); Mission.tick(m, sim, Traffic.DT); fast = fast || !!m.proof; }
  assert(fast && m.state === 'won' && !m.proof);
});

test('확인하는 동안 길을 고치면 처음부터 다시 버틴다', () => {
  const m = Mission.create(by('first'));
  m.hold = 6; m.proof = { t: 5 };
  Mission.touch(m);
  assert(!m.proof && m.hold === 0);
});

// 판마다 사람이 떠올릴 만한 풀이. 예산 안이고, 차가 달리 나와도(씨앗 셋) 셋 중 둘 넘게 풀려야 한다.
const WAYS = {
  first: [['250,420 250,250']], corner: [['118,280 144,247 180,226']], light: [['L186,288']], merge: [['110,60 280,180 250,340']], river: [['300,180 300,370']],
  rail: [['o 310,150 335,270 310,400']], siren: [['310,380 310,170', '50,380 50,170']], stadium: [['180,270 212,215 240,160', '180,300 140,340 100,380']],
  factory: [['50,80 310,80'], ['180,490 310,400']], island: [['o 310,150 310,400']], grid: [['80,150 120,215', '120,268 240,268']], final: [['136,400 121,298 106,190'], ['310,190 310,300 300,400']],
};
// 판이 쉰이라 나눠 돌릴 수 있다: `node roadworks.test.js 0 4`는 넷으로 나눈 첫째 몫이다.
const part = +process.argv[2] || 0, parts = +process.argv[3] || 1;
const FOUND = require('./ways.test.js');
Stages.forEach((st, no) => {
  if (no % parts !== part) return;
  test(`미션 ${st.id}: 그대로는 안 풀리고 길을 이으면 풀린다`, () => {
    for (const seed of [7, 21, 99]) assert(!play(st, [], 90, seed).ok, '그대로 풀림 ' + seed);
    // 손으로 짠 판의 풀이는 손가락으로 그은 획이고, 뽑은 판의 풀이는 이미 놓인 모양이다.
    const mine = WAYS[st.id], all = mine ? put(st, mine.flat()) : FOUND[st.id].map((p) => (p.light ? { light: p.light, cost: Net.LIGHT_COST } : { over: p.over, pts: p.pts.map(([x, y]) => ({ x, y })) }));
    const steps = mine ? mine.map((g, i, a) => { const from = a.slice(0, i).flat().length; return all.slice(from, from + g.length); }) : [all];
    const got = [7, 21, 99].map((seed) => play(st, steps, 120, seed));
    assert(got.filter((r) => r.ok).length >= 2, got.map((r) => `${r.ok}/${r.jam}`).join(' '));
    assert(got[0].cost <= Mission.budgetOf(st, steps.length - 1), '예산 넘음');
    if (!mine) assert(got[0].cost <= st.stars[1], '별 셋이 안 되는 풀이 ' + got[0].cost);
    assert(st.stars[1] < st.stars[0] && st.stars[0] < Mission.budgetOf(st, 9));
  });
});

test('장마다 열 판이고 이름이 겹치지 않는다', () => {
  assert.strictEqual(Stages.length, 50);
  assert.strictEqual(new Set(Stages.map((s) => s.id)).size, 50);
  Stages.chapters.forEach((c, k) => assert.strictEqual(Stages.filter((s) => s.chapter === k).length, 10, c));
});

console.log(`${n}개 통과`);
