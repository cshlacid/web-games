'use strict';

// 판을 재는 도구. `node tune.js [판 id] [시도 수]`
//
// 아무것도 안 했을 때 정말 안 풀리는지, 무작위로 이은 길 가운데 얼마가 푸는지, 가장 싼 풀이가
// 얼마인지 잰다. 예산과 별 문턱은 이 값에서 나왔다. 배포에는 쓰이지 않는다.
const Net = require('./network.js'), Traffic = require('./traffic.js'), Mission = require('./mission.js'), G = require('./geom.js');
const Stages = require('./stages.js');

// 획(strokes)을 놓고 끝까지 돌린다. 획은 단계별로 나눠 줄 수도 있다. { light: 자리 }는 신호등이다.
const lay = (stage, put) => Net.build(stage, put.filter((p) => !p.light), put.filter((p) => p.light).map((p) => p.light));
function play(stage, strokes, limit, seed) {
  const m = Mission.create(stage);
  let net = Net.build(stage, []);
  const sim = Traffic.create(net, Mission.flowsOf(stage, 0), seed || 7);
  if (!m.rush) Traffic.run(sim, Mission.WARM);
  const jam0 = sim.stuck;
  const strips = Array.isArray(strokes[0]) ? strokes : [strokes];
  let put = strips[0] || [];
  net = lay(stage, put);
  if (net.lost.length) return { ok: false, lost: true };
  Traffic.swap(sim, net);
  m.waiting = false;
  let t = 0, sum = 0, n = 0;
  while (t < (limit || 90)) {
    Traffic.step(sim); if (!m.proof) t += Traffic.DT; n++; sum += sim.stuck;
    const r = Mission.tick(m, sim, Traffic.DT);
    // 빨리 감아 다시 막히면 못 푼 것으로 친다. 다시 버티게 두면 언젠가 운으로 지나간다.
    if (r === 'won' || r === 'lost' || r === 'again') break;
    if (r === 'step') {
      Traffic.setFlows(sim, net, Mission.flowsOf(stage, m.step));
      sim.replan = 0;
      if (strips[m.step]) { put = put.concat(strips[m.step]); net = lay(stage, put); Traffic.swap(sim, net); }
    }
  }
  return { ok: m.state === 'won', t, jam0, jam: sim.stuck, mean: sum / n, cost: net.cost, step: m.step, got: sim.arrived, towed: sim.towed || 0, over: net.cost > Mission.budgetOf(stage, m.step),
    trip: m.goals.filter((g) => g.type === 'trip').map((g) => Mission.value(g, sim)) };
}

function spots(net) {
  const out = [];
  for (const n of net.nodes) if (n.place) out.push({ x: n.x, y: n.y });
  for (const e of net.edges) if (!e.dead) for (let s = 12; s < e.line.len; s += 22) { const p = G.at(e.line, s); out.push({ x: p.x, y: p.y }); }
  return out;
}

function randomStroke(stage, net, rnd, budget) {
  const pts = spots(net);
  for (let k = 0; k < 60; k++) {
    const a = pts[Math.floor(rnd() * pts.length)], b = pts[Math.floor(rnd() * pts.length)];
    const raw = [a];
    if (rnd() < 0.5) { const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, o = (rnd() - 0.5) * d * 0.9; raw.push({ x: (a.x + b.x) / 2 - (b.y - a.y) / d * o, y: (a.y + b.y) / 2 + (b.x - a.x) / d * o }); }
    raw.push(b);
    const over = !!stage.over && rnd() < 0.35;
    const p = Net.plan(net, raw, { over });
    if (p.ok && p.cost <= budget) return { pts: p.pts, over, cost: p.cost };
  }
  return null;
}

function search(stage, tries) {
  let s = 12345; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  const budget = Mission.budgetOf(stage, 9), wins = [], pool = [];
  const none = play(stage, []);
  let solo = 0;
  for (let i = 0; i < tries; i++) {
    // 절반은 한 획을 새로, 절반은 지금까지 나은 것에 하나를 더한다.
    const base = i > tries * 0.3 && pool.length ? pool[Math.floor(rnd() * Math.min(12, pool.length))].put : [];
    const put = base.slice();
    let left = budget - put.reduce((a, b) => a + b.cost, 0);
    const now = lay(stage, put), spots = now.nodes.filter((n) => !n.place && n.edges.length > 2 && !n.light);
    const spot = rnd() < 0.25 && left >= Net.LIGHT_COST && spots[Math.floor(rnd() * spots.length)];
    const st = spot ? { light: { x: spot.x, y: spot.y }, cost: Net.LIGHT_COST } : randomStroke(stage, now, rnd, left);
    if (!st) continue;
    put.push(st);
    const r = play(stage, put, 100);
    if (r.lost) continue;
    if (r.ok && play(stage, put, 100, 21).ok) { wins.push({ put, cost: r.cost, t: r.t }); if (put.length === 1) solo++; } else { pool.push({ put, jam: r.mean - r.step * 50 - (stage.steps[0].goals[0].type === 'rush' ? r.got : 0) + (r.trip[0] < 1e3 ? r.trip[0] : 0) }); pool.sort((x, y) => x.jam - y.jam); pool.length = Math.min(pool.length, 40); }
  }
  wins.sort((x, y) => x.cost - y.cost);
  return { none, wins, solo, soloTries: Math.round(tries * 0.3) };
}

module.exports = { play, search };
if (require.main === module) {
  const [, , id, n] = process.argv;
  for (const st of Stages) {
    if (id && id !== 'all' && st.id !== id) continue;
    const r = search(st, +n || 200), w = r.wins, q = (k) => (w.length ? w[Math.floor((w.length - 1) * k)].cost : '-');
    console.log(`${st.id.padEnd(8)} 그대로: ${r.none.ok ? '풀림!' : '안 풀림'} (처음 ${r.none.jam0}, 평균 ${r.none.mean.toFixed(0)}, 도착 ${r.none.got}, ${r.none.trip.map((v) => v.toFixed(0))}) | 한 획 ${r.solo}/${r.soloTries} | 풀이 ${w.length} 값 ${q(0)} / ${q(0.25)} / ${q(0.5)} / ${q(1)}`);
    for (const x of w.slice(0, 2)) console.log('   ', x.cost, x.t.toFixed(0) + '초', x.put.map((p) => p.light ? `신호등 ${p.light.x.toFixed(0)},${p.light.y.toFixed(0)}` : (p.over ? '고가 ' : '') + [p.pts[0], p.pts[p.pts.length >> 1], p.pts[p.pts.length - 1]].map((v) => `${v.x.toFixed(0)},${v.y.toFixed(0)}`).join('→')).join(' | '));
  }
}
