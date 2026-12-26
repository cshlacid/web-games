'use strict';

// 차. 한 대씩 앞차를 보고 달리고(IDM), 교차로에는 먼저 온 차가 먼저 든다.
//
// 신호등을 켠 교차로만 다르다. 마주 보는 두 갈래가 함께 녹색을 받아 줄지어 지난다.
(function (root) {

const node = typeof module !== 'undefined' && module.exports;
const G = node ? require('./geom.js') : root.Geom;

const LEN = 9, V0 = 55, ACC = 60, DEC = 62, GAP = 3, HEAD = 0.75;
const LOOK = 30;        // 교차로 앞 이만큼에서 순서를 잡는다
const STOP_V = 7;       // 이보다 느리면 서 있는 것으로 본다
const STOP_T = 1.6;     // 교차로에서 한 번 양보하는 것까지 정체로 세지 않게 둔 여유(초)
const QUEUE = 4;        // 건물 안에서 기다리는 차. 끝없이 쌓으면 길을 고쳐도 한참 안 풀린다
const GREEN = 7;        // 녹색 한 번의 길이(초). 무리가 셋을 넘으면 한 바퀴가 길어지지 않게 줄인다
const GREEN_MIN = 1.5;  // 기다리는 차가 없으면 여기서 넘긴다
const LEFT_LAST = 1.2;  // 녹색 끝에 좌회전을 먼저 보내는 시간
const KINDS = 3;        // 길 고르는 취향. 하나뿐이면 모두 한 길로 몰렸다가 함께 옮겨 다닌다
const SLOWEST = 3.5;    // 길을 고를 때 막힌 길을 이보다 느리게 보지 않는다
const DT = 1 / 30;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function create(net, flows, seed) {
  const sim = { t: 0, cars: [], next: 1, rand: rng(seed || 7), arrived: 0, stuck: 0, asked: 0, turned: 0, log: [], done: [] };
  setFlows(sim, net, flows);
  mount(sim, net);
  return sim;
}

function setFlows(sim, net, flows) {
  const placeNode = (id) => net.nodes.find((n) => n.place && n.place.id === id).id;
  const old = sim.flows || [];
  sim.flows = flows.map((f, i) => {
    const was = old[i] && old[i].def === f ? old[i] : null;
    return was || { i, def: f, from: placeNode(f.from), to: placeNode(f.to), acc: sim.rand(), sent: 0, wait: [], last: [], got: 0 };
  });
}

function mount(sim, net) {
  sim.L = net.lanes.map(() => []);
  sim.v = net.lanes.map(() => V0);
  sim.busy = net.nodes.map(() => []);
  sim.gate = net.lanes.map(() => 0);
  // 다른 데를 고쳐도 켜 둔 신호는 하던 차례를 이어 간다.
  const was = sim.net === net ? null : sim.lamps;
  sim.lamps = [];
  sim.light = net.nodes.map((n) => {
    if (!n.light) return null;
    const groups = pair(n), old = was && was.find((o) => Math.hypot(o.x - n.x, o.y - n.y) < 1 && o.g.groups.length === groups.length);
    const g = { groups, green: Math.max(3.5, Math.min(GREEN, GREEN * 2 / groups.length)), at: old ? old.g.at : 0, t: old ? old.g.t : 0 };
    sim.lamps.push({ x: n.x, y: n.y, g });
    return g;
  });
  sim.replan = 0; sim.sense = 0;
  sim.net = net;
}

// 길이 바뀌면 달리던 차를 새 길의 같은 자리에 옮겨 태운다.
function swap(sim, net) {
  const old = sim.net, was = sim.cars, speeds = sim.v, oldLanes = old.lanes;
  const at = was.map((c) => ({ p: pose(sim, c), over: c.arc ? null : oldLanes[c.lane].over }));
  mount(sim, net);
  route(sim);
  sim.cars = [];
  let lost = 0;
  was.forEach((c, i) => {
    const { p, over } = at[i];
    let best = null;
    for (const l of net.lanes) {
      if (over !== null && l.over !== over) continue;
      // 자리만 보고 태우면 교차로를 돌던 차가 남의 건물로 가는 길에 앉는다. 거기서는 되돌아 나올
      // 수도 없어, 그 한 대가 건물 문을 막고 뒤차를 전부 세웠다.
      if (sim.cost[c.to][c.kind][l.id] === Infinity) continue;
      const h = G.nearest(l.line, p);
      // 새 교차로가 난 자리에 서 있던 차는 차로가 그만큼 물러나 있어 조금 멀리서 찾는다.
      if (h.d > (c.arc ? 22 : 14)) continue;
      const q = G.at(l.line, h.s), dot = q.dx * p.dx + q.dy * p.dy;
      if (dot < (c.arc ? 0 : 0.7)) continue;
      const score = h.d + (1 - dot) * 8;
      if (!best || score < best.score) best = { l, s: h.s, score };
    }
    if (!best) { lost++; requeue(sim, c); return; }
    c.lane = best.l.id; c.s = Math.min(best.s, best.l.line.len - 0.5); c.arc = null; c.next = null; c.go = false;
    // 교차로에 닿은 시각(came)은 그대로 둔다. 함께 지우면 마주 보는 차끼리 박자가 맞아, 아무 데나 길을
    // 이었다 지우기만 해도 네거리가 뚫렸다.
    // 교차로 번호는 길을 놓을 때마다 새로 매긴다. 옛 번호를 들고 있으면 길을 지워 번호가 줄었을 때
    // 없는 교차로를 놓아 주려다 터지고, 그 뒤로 모든 차가 그 자리에 선다.
    c.hold = -1; c.held = null; c.pass = null; c.jam = 0;
    sim.cars.push(c); sim.L[c.lane].push(c);
  });
  // 교차로 안에 있던 차와 줄 선 차가 같은 자리에 앉을 수 있다. 뒤로 물려 겹친 채 서 있지 않게 한다.
  for (const list of sim.L) {
    list.sort((a, b) => b.s - a.s);
    for (let i = 1; i < list.length; i++) list[i].s = Math.min(list[i].s, list[i - 1].s - LEN - 1);
    while (list.length && list[list.length - 1].s < 0) { const c = list.pop(); sim.cars.splice(sim.cars.indexOf(c), 1); lost++; requeue(sim, c); }
  }
  // 막힌 길을 다시 재기 전까지 전부 뚫린 줄 알고 몰려가지 않게, 있던 속도를 자리로 이어받는다.
  net.lanes.forEach((l, i) => {
    const m = G.at(l.line, l.line.len / 2);
    let best = null;
    oldLanes.forEach((o, j) => {
      const h = G.nearest(o.line, m);
      if (h.d < 5) { const q = G.at(o.line, h.s); if (q.dx * m.dx + q.dy * m.dy > 0.7 && (!best || h.d < best.d)) best = { d: h.d, v: speeds[j] }; }
    });
    if (best) sim.v[i] = best.v;
  });
  return lost;
}

function requeue(sim, c) {
  const f = sim.flows[c.flow];
  if (f) f.wait.unshift({ born: c.born, at: sim.t });
}

function pose(sim, c) {
  return c.arc ? G.at(c.arc.line, c.s) : G.at(sim.net.lanes[c.lane].line, c.s);
}

// 목적지마다 거꾸로 훑는다. 자리가 교차로가 아니라 차로라야 되돌아 나가는 길을 가릴 수 있다.
function route(sim) {
  const { lanes, nodes } = sim.net;
  if (!sim.taste || sim.taste.length !== KINDS || sim.taste[0].length < lanes.length) {
    const r = rng(99);
    sim.taste = Array.from({ length: KINDS }, () => Array.from({ length: lanes.length + 80 }, () => 0.86 + r() * 0.28));
  }
  // **막혀도 세 배 반까지만 느린 것으로 친다.** 짧은 길에 차 몇 대가 서 있는 것을 곧이곧대로 재면 열 배
  // 넘게 느린 길이 되어, 차가 멀리 돌아 결국 같은 네거리의 다른 쪽 줄에 선다. 보기에도 엉뚱하고 이득도 없다.
  const time = lanes.map((l, i) => l.line.len / Math.max(V0 / SLOWEST, sim.v[i]) + (nodes[l.to].edges.length > 2 ? 1.1 : 0.2));
  sim.cost = {};
  for (const dest of new Set(sim.flows.map((f) => f.to))) {
    sim.cost[dest] = sim.taste.map((taste) => {
      const cost = lanes.map(() => Infinity), open = [], shut = new Uint8Array(lanes.length);
      for (const l of nodes[dest].inn) { cost[l.id] = time[l.id] * taste[l.id]; open.push(l.id); }
      while (open.length) {
        let k = 0;
        for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[k]]) k = i;
        const id = open.splice(k, 1)[0];
        if (shut[id]) continue;
        shut[id] = 1;
        const n = nodes[lanes[id].from];
        // 건물을 뚫고 지나가지는 못한다.
        if (n.place) continue;
        for (const a of n.arcs) {
          if (a.out !== id || shut[a.in]) continue;
          const c = cost[id] + time[a.in] * taste[a.in] + (a.uturn ? 40 : 0);
          if (c < cost[a.in]) { cost[a.in] = c; open.push(a.in); }
        }
      }
      return cost;
    });
  }
}

function pickArc(sim, c) {
  const cost = sim.cost[c.to][c.kind];
  let best = null, bc = Infinity;
  for (const a of sim.net.lanes[c.lane].arcs) {
    const v = cost[a.out] + (a.uturn ? 40 : 0);
    if (v < bc) { bc = v; best = a; }
  }
  return best;
}

function room(sim, a) {
  const list = sim.L[a.out], tail = list[list.length - 1];
  let held = 0;
  for (const c of sim.busy[a.node]) if ((c.arc || c.go) && c.held.out === a.out) held++;
  const free = tail ? tail.s - LEN : sim.net.lanes[a.out].line.len;
  return free - held * (LEN + GAP) > (tail && tail.v > 22 ? -6 : GAP);
}

function release(sim, c, nodeId) {
  const b = sim.busy[nodeId], i = b.indexOf(c);
  if (i >= 0) b.splice(i, 1);
  if (c.hold === nodeId) c.hold = -1;
}

function drop(sim, c) {
  const l = c.arc ? null : sim.L[c.lane];
  if (l) l.splice(l.indexOf(c), 1);
  for (let n = 0; n < sim.busy.length; n++) release(sim, c, n);
  c.gone = true;
}

// 멈췄다 떠나는 차는 부딪힐 자리까지 닿는 데 시간이 걸린다. 앞차가 완전히 빠질 때까지
// 기다리게 하면 한 번 막힌 교차로는 처음보다 훨씬 느려져, 길을 고쳐도 풀리지 않는다.
function passed(o, c) {
  if (c.v > 16) return false;
  if (!o.arc && !o.go) return true;
  return !!o.arc && o.held.out !== c.next.out && o.v > 14 && o.s > o.held.line.len * 0.62;
}

// 마주 보는 갈래끼리 묶는다. 짝이 없는 갈래(세 갈래 길의 줄기)는 혼자 녹색을 받는다.
function pair(n) {
  const way = n.inn.map((l) => { const q = G.at(l.line, l.line.len); return Math.atan2(q.dy, q.dx); });
  const rest = n.inn.map((l, i) => i), groups = [];
  while (rest.length) {
    const a = rest.shift(), group = [n.inn[a].id];
    let best = -1, off = 0.6;
    for (const b of rest) {
      const d = Math.abs(way[a] - way[b]), miss = Math.abs(Math.min(d, Math.PI * 2 - d) - Math.PI);
      if (miss < off) { off = miss; best = b; }
    }
    if (best >= 0) { group.push(n.inn[best].id); rest.splice(rest.indexOf(best), 1); }
    groups.push(group);
  }
  return groups;
}

function turnLight(sim, g) {
  // 나갈 길이 꽉 찬 차에게는 녹색을 줘도 못 간다. 그 사이 옆 갈래가 헛되이 선다.
  const wants = (group) => group.some((id) => {
    const c = sim.L[id].find((o) => !o.go);
    if (!c || sim.net.lanes[id].line.len - c.s > 45) return false;
    const a = pickArc(sim, c);
    return !a || c.jam > 9 || room(sim, a);
  });
  g.t += DT;
  if (g.t < g.green && (g.t < GREEN_MIN || wants(g.groups[g.at]))) return;
  // 기다리는 차가 없는 쪽은 건너뛴다. 아무도 없으면 지금 녹색을 그대로 둔다.
  for (let k = 1; k <= g.groups.length; k++) {
    const next = (g.at + k) % g.groups.length;
    if (wants(g.groups[next])) { g.at = next; g.t = 0; return; }
  }
}

// 함께 녹색인 맞은편과 부딪히면 좌회전이 틈을 기다린다. 줄이 하나라 끝내 못 나가면 뒤차까지 서므로
// 녹색 끝에는 좌회전을 먼저 보낸다. 맨 앞 차만 본다 — 그 뒤는 앞차가 나가야 움직인다.
function yields(sim, g, c) {
  return g.groups[g.at].some((id) => {
    if (id === c.lane) return false;
    const o = sim.L[id].find((q) => !q.go);
    if (!o || sim.net.lanes[id].line.len - o.s > 40) return false;
    const a = pickArc(sim, o);
    if (!a || !a.hit.has(c.next.id)) return false;
    const mine = c.next.cos < 0.5, yours = a.cos < 0.5;
    return mine === yours ? o.id < c.id : g.t > g.green - LEFT_LAST ? yours : mine;
  });
}

function grant(sim, n) {
  const g = sim.light[n.id];
  if (g) turnLight(sim, g);
  const queue = [], busy = sim.busy[n.id];
  for (const l of n.inn) {
    const c = sim.L[l.id][0];
    if (!c || c.go || c.to === n.id) continue;
    if (l.line.len - c.s > LOOK && l.line.len > LOOK) continue;
    if (c.came === null) c.came = c.amb ? sim.t - 100 : sim.t;
    c.next = pickArc(sim, c);
    if (c.next) queue.push(c);
  }
  if (!queue.length) return;
  queue.sort((a, b) => a.came - b.came || a.id - b.id);
  const ahead = [];
  for (const c of queue) {
    if (!room(sim, c.next)) {
      c.jam = (c.jam || 0) + DT;
      // 서로 물려 아무도 못 가는 고리를 푼다. 먼저 다른 길을 보고, 그래도 안 되면 집에서 다시 나선다.
      if (c.jam > 9) {
        const cost = sim.cost[c.to][c.kind];
        const alt = sim.net.lanes[c.lane].arcs.filter((a) => !a.uturn && cost[a.out] < 1e6 && room(sim, a)).sort((a, b) => cost[a.out] - cost[b.out])[0];
        if (alt) c.next = alt; else { if (c.jam > 26) { drop(sim, c); requeue(sim, c); sim.towed = (sim.towed || 0) + 1; } continue; }
      } else continue;
    }
    if (busy.some((o) => o.held.hit.has(c.next.id) && !passed(o, c))) { ahead.push(c); continue; }
    if (g) {
      if (!g.groups[g.at].includes(c.lane) || yields(sim, g, c)) continue;
    } else if (ahead.some((o) => o.next.hit.has(c.next.id))) { ahead.push(c); continue; }
    if (c.hold >= 0) release(sim, c, c.hold);
    c.go = true; c.jam = 0; c.pass = c.held = c.next; c.hold = n.id;
    busy.push(c);
  }
}

function idm(v, v0, gap, vl) {
  const free = 1 - Math.pow(v / v0, 4);
  if (gap === Infinity) return ACC * free;
  const want = GAP + Math.max(0, v * HEAD + v * (v - vl) / (2 * Math.sqrt(ACC * DEC)));
  const g = Math.max(gap, 0.3);
  return ACC * (free - (want / g) * (want / g));
}

function spawn(sim) {
  const { nodes, lanes } = sim.net;
  for (const f of sim.flows) {
    const d = f.def;
    if (d.count && f.sent >= d.count) continue;
    f.acc -= d.rate * DT;
    if (f.acc > 0) continue;
    // 고르게 내보내면 네 방향이 박자를 맞춰 교차로를 빠져나가, 붐벼야 할 판이 뚫린다.
    f.acc += 0.3 + 1.4 * sim.rand();
    if (!d.count) sim.asked++;
    if (!d.count && f.wait.length >= QUEUE) { sim.turned++; continue; }
    f.sent++;
    f.wait.push({ born: sim.t, at: sim.t });
  }
  for (const n of nodes) {
    if (!n.place) continue;
    // 가장 오래 기다린 흐름부터 내보내야 한 색만 줄줄이 나오지 않는다.
    const wait = sim.flows.filter((f) => f.from === n.id && f.wait.length).sort((a, b) => a.wait[0].at - b.wait[0].at);
    for (const f of wait) {
      const kind = Math.floor(sim.rand() * KINDS), cost = sim.cost[f.to][kind];
      const out = n.out.filter((l) => cost[l.id] < Infinity).sort((a, b) => cost[a.id] - cost[b.id])[0];
      if (!out || sim.gate[out.id] > sim.t) continue;
      const list = sim.L[out.id], tail = list[list.length - 1];
      if (tail && tail.s < LEN + 5) continue;
      const w = f.wait.shift();
      const c = { id: sim.next++, flow: f.i, to: f.to, kind, lane: out.id, s: 1, v: 16, arc: null, next: null, go: false, came: null, stop: 0, born: w.born, amb: !!f.def.amb, hold: -1 };
      sim.gate[out.id] = sim.t + 0.55;
      list.push(c); sim.cars.push(c);
    }
  }
}

function step(sim) {
  const { lanes, nodes } = sim.net;
  sim.t += DT;
  if (sim.sense <= 0) {
    sim.sense = 0.5;
    sim.L.forEach((list, i) => {
      const cap = V0;
      let v = cap;
      if (list.length) { v = 0; for (const c of list) v += c.v; v /= list.length; }
      sim.v[i] += (v - sim.v[i]) * 0.14;
    });
  }
  if (sim.replan <= 0) {
    sim.replan = 1.5; route(sim);
    // 갈 길이 없어진 차는 집에서 다시 나선다. 한 대라도 길에 남으면 그 줄이 영영 선다.
    for (const c of sim.cars) if (!c.arc && !c.go && sim.cost[c.to][c.kind][c.lane] === Infinity) { drop(sim, c); requeue(sim, c); }
  }
  sim.sense -= DT; sim.replan -= DT;
  spawn(sim);
  for (const n of nodes) if (n.arcs.length) grant(sim, n);

  for (const c of sim.cars) {
    if (c.gone) continue;
    let gap = Infinity, vl = 0, v0 = V0;
    const see = (g, v) => { if (g < gap) { gap = g; vl = v; } };
    if (c.arc) {
      const a = c.arc, out = sim.L[a.out], tail = out[out.length - 1];
      v0 = a.v;
      for (const o of sim.busy[a.node]) {
        if (o === c || !o.arc || o.arc.in !== a.in || o.s <= c.s) continue;
        if (o.arc === a || o.s < 13) see(o.s - LEN - c.s, o.v);
      }
      if (tail) see(a.line.len - c.s + tail.s - LEN, tail.v);
    } else {
      const l = lanes[c.lane], list = sim.L[c.lane], i = list.indexOf(c), D = l.line.len - c.s;
      if (i > 0) see(list[i - 1].s - LEN - c.s, list[i - 1].v);
      else if (l.to !== c.to) {
        if (c.go) {
          const a = c.pass, out = sim.L[a.out], tail = out[out.length - 1];
          v0 = Math.min(V0, Math.sqrt(a.v * a.v + 2 * DEC * 0.7 * D));
          for (const o of sim.busy[a.node]) if (o !== c && o.arc && o.arc.in === a.in) see(D + o.s - LEN, o.v);
          if (tail) see(D + a.line.len + tail.s - LEN, tail.v);
        } else see(D + 1.5, 0);
      }
    }
    c.a = Math.max(-140, Math.min(ACC, idm(c.v, v0, gap, vl)));
    if (gap < 0.4) c.a = -200;
  }

  let stuck = 0;
  for (const c of sim.cars) {
    if (c.gone) continue;
    c.v = Math.max(0, c.v + c.a * DT);
    c.s += c.v * DT;
    c.stop = c.v < STOP_V ? c.stop + DT : Math.max(0, c.stop - DT * 4);
    if (c.stop > STOP_T) stuck++;
    if (c.arc) {
      if (c.s >= c.arc.line.len) {
        const a = c.arc;
        c.s -= a.line.len; c.arc = null; c.lane = a.out;
        sim.L[a.out].push(c);
      }
    } else {
      const l = lanes[c.lane];
      if (c.hold >= 0 && !c.go && c.s > LEN - 1) release(sim, c, c.hold);
      // 순서를 받지 못한 차는 멈춤선을 넘지 못한다. 길을 막 이은 순간에는 받아 둔 순서가 사라져 달리던 차가
      // 그대로 넘어갔고, 어느 길에도 없는 차가 되어 네거리에 영영 섰다.
      if (c.s >= l.line.len && l.to !== c.to && !c.go) { c.s = l.line.len - 0.01; c.v = 0; }
      if (c.s >= l.line.len) {
        const list = sim.L[c.lane];
        list.splice(list.indexOf(c), 1);
        if (l.to === c.to) {
          c.gone = true;
          if (c.hold >= 0) release(sim, c, c.hold);
          const f = sim.flows[c.flow];
          sim.arrived++; f.got++;
          f.last.push(sim.t - c.born); if (f.last.length > 6) f.last.shift();
          sim.done.push(c);
        } else {
          if (c.hold >= 0 && c.hold !== l.to) release(sim, c, c.hold);
          c.s -= l.line.len; c.arc = c.pass; c.go = false; c.next = null; c.pass = null; c.came = null;
        }
      }
    }
  }
  if (sim.cars.some((c) => c.gone)) sim.cars = sim.cars.filter((c) => !c.gone);
  for (const f of sim.flows) for (const w of f.wait) if (sim.t - w.at > 2.5) stuck++;
  sim.stuck = stuck;
}

function run(sim, sec) { for (let i = 0, n = Math.round(sec / DT); i < n; i++) step(sim); }

const Traffic = { create, step, run, swap, setFlows, pose, DT, LEN, V0 };
if (node) module.exports = Traffic; else root.Traffic = Traffic;
})(typeof window !== 'undefined' ? window : globalThis);
