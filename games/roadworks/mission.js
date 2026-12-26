'use strict';

// 미션. 무엇을 재고, 언제 풀린 것으로 보고, 별을 몇 개 주는가.
//
// 목표는 셋이다. `jam` 멈춰 선 차를 줄이기, `trip` 한 흐름의 걸리는 시간 줄이기,
// `rush` 정해진 시간 안에 몰린 차를 다 보내기. 앞의 둘은 **몇 초 버텨야** 풀린다 —
// 한순간 비는 것은 교차로에서도 흔해서, 닿자마자 풀리면 고친 덕인지 알 수 없다.
//
// **버틴 뒤에는 빨리 감아 확인한다**(PROOF). 새 도로는 차를 담을 자리이기도 해서, 교차로는 그대로인데
// 길만 길어져도 한동안은 빈다. 실제로 네 번째 판이 1분에 48대를 보내던 그대로 통과됐다. 앞부분은
// 버리고 뒤의 60초만 재며, 멈춘 차와 함께 **건물에서 나오지도 못한 차**를 본다. 기다리는 줄은
// 네 대에서 끊기므로 멈춘 차만 세면 넘친 차가 보이지 않는다.
(function (root) {

const PROOF = 120, JUDGE = 60;   // 빨리 감는 시간과 그 끝에서 재는 시간(초)
const SPILL = 0.15;  // 나오려던 차 가운데 이만큼까지는 못 나와도 봐 준다
const WARM = 90;   // 처음부터 막혀 있어야 어디를 고칠지 보인다

function create(stage) {
  const m = { stage, step: 0, state: 'play', hold: 0, time: 0, open: false };
  begin(m);
  return m;
}

function begin(m) {
  const st = m.stage.steps[m.step];
  m.goals = st.goals; m.hold = 0; m.time = 0; m.proof = null;
  m.need = st.hold || 10;
  m.rush = st.goals.find((g) => g.type === 'rush') || null;
  // 몰리는 차는 준비가 끝났다고 할 때 나온다. 길을 긋는 동안 시계가 가면 생각할 틈이 없다.
  m.waiting = !!m.rush;
}

function flowsOf(stage, step) {
  return stage.steps.slice(0, step + 1).reduce((all, s) => all.concat(s.flows), []);
}
function budgetOf(stage, step) {
  return stage.steps.slice(0, step + 1).reduce((all, s) => all + s.budget, 0);
}

function value(g, sim) {
  if (g.type === 'jam') return sim.stuck;
  if (g.type === 'rush') return sim.flows.reduce((n, f) => n + (f.def.count ? f.got : 0), 0);
  const f = sim.flows.find((x) => x.def.id === g.flow);
  if (!f.last.length) return Infinity;
  const mean = f.last.reduce((a, b) => a + b, 0) / f.last.length;
  // 아직 길에 갇힌 차는 도착 기록에 없다. 더 오래 걸리고 있으면 그 시간을 쓴다.
  const out = sim.cars.filter((c) => c.flow === f.i).map((c) => sim.t - c.born).concat(f.wait.map((w) => sim.t - w.born));
  return Math.max(mean, ...out);
}

function met(g, sim) {
  const v = value(g, sim);
  return g.type === 'rush' ? v >= g.count : v <= g.max;
}

function tick(m, sim, dt) {
  if (m.state !== 'play' || m.waiting) return null;
  m.time += dt;
  if (m.rush) {
    if (met(m.rush, sim)) return pass(m);
    if (m.time >= m.rush.time) { m.state = 'lost'; return 'lost'; }
    return null;
  }
  // 잠깐 넘었다고 처음부터 세지 않고 조금씩 깎는다. 차 한 대에 10초가 날아가면 억울하다.
  if (m.proof) return prove(m, sim, dt);
  m.hold = m.goals.every((g) => met(g, sim)) ? m.hold + dt : Math.max(0, m.hold - dt * 1.5);
  if (m.hold >= m.need) m.proof = { t: 0, n: 0, sums: m.goals.map(() => 0), asked: 0, turned: 0 };
  return null;
}

function prove(m, sim, dt) {
  const p = m.proof;
  p.t += dt;
  if (p.t < PROOF - JUDGE) { p.asked = sim.asked; p.turned = sim.turned; return null; }
  p.n++;
  m.goals.forEach((g, i) => { p.sums[i] += value(g, sim); });
  if (p.t < PROOF) return null;
  const asked = sim.asked - p.asked, turned = sim.turned - p.turned;
  const jam = m.goals.some((g) => g.type === 'jam');
  const kept = m.goals.every((g, i) => p.sums[i] / p.n <= g.max), full = jam && turned > asked * SPILL;
  m.report = { asked, out: asked - turned, full, now: m.goals.map((g, i) => p.sums[i] / p.n) };
  if (kept && !full) return pass(m);
  touch(m);
  return 'again';
}

// 길을 고치면 확인을 처음부터 다시 한다.
function touch(m) { m.proof = null; if (!m.rush) m.hold = 0; }

function pass(m) {
  m.proof = null;   // 남겨 두면 푼 뒤에 도시를 볼 때도 계속 빨리 감긴다
  if (m.step + 1 < m.stage.steps.length) { m.step++; begin(m); return 'step'; }
  m.state = 'won';
  return 'won';
}

function stars(stage, cost) {
  return cost <= stage.stars[1] ? 3 : cost <= stage.stars[0] ? 2 : 1;
}

const Mission = { PROOF, touch, create, tick, value, met, stars, flowsOf, budgetOf, WARM };
if (typeof module !== 'undefined' && module.exports) module.exports = Mission; else root.Mission = Mission;
})(typeof window !== 'undefined' ? window : globalThis);
