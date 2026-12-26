'use strict';

// 길의 짜임. 처음 길과 사람이 이은 길이 한 그래프가 되고, 잇는 자리마다 교차로가 난다.
//
// 길을 지우면 그래프를 되돌리지 않고 **처음 길부터 남은 획을 차례로 다시 놓는다**(`build`).
// 가른 자리를 도로 붙이는 코드가 없어도 되고, 순서와 상관없이 언제나 같은 그래프가 나온다.
(function (root) {

const G = typeof module !== 'undefined' && module.exports ? require('./geom.js') : root.Geom;
const hyp = Math.hypot;

const OFF = 3.8;      // 중심선에서 차로 가운데까지
const HALF = 8;       // 길 폭의 절반
const SNAP = 24;      // 손가락이 길을 짚는 거리
const NEAR = 30;      // 교차로에서 이만큼 안이면 새 점을 내지 않고 그 교차로에 붙인다
const MIN_PIECE = 36; // 이보다 짧은 토막은 양 끝 교차로에 먹혀 차가 설 자리가 없다
const MIN_TURN = 0.5; // 붙는 각. 이보다 비스듬하면 두 길이 한참 겹쳐 달린다
const WATER_COST = 3;
const OVER_COST = 1.5;
const LIGHT_COST = 40;  // 신호등 하나. 끄면 돌려받는다

function create(stage) {
  const net = { stage, nodes: [], edges: [], lanes: [], cost: 0 };
  for (const p of stage.places) net.nodes.push({ id: net.nodes.length, x: p.x, y: p.y, place: p, edges: [] });
  return net;
}

function addNode(net, x, y) {
  const n = { id: net.nodes.length, x, y, place: null, edges: [] };
  net.nodes.push(n);
  return n;
}

function addEdge(net, a, b, pts, own, over) {
  const e = { id: net.edges.length, a: a.id, b: b.id, line: G.line(G.clean(pts)), own, over: !!over, dead: false };
  net.edges.push(e);
  a.edges.push(e.id); b.edges.push(e.id);
  return e;
}

function splitEdge(net, e, s) {
  const p = G.at(e.line, s), n = addNode(net, p.x, p.y);
  const a = net.nodes[e.a], b = net.nodes[e.b];
  e.dead = true;
  a.edges.splice(a.edges.indexOf(e.id), 1); b.edges.splice(b.edges.indexOf(e.id), 1);
  addEdge(net, a, n, G.cut(e.line, 0, s), e.own, e.over);
  addEdge(net, n, b, G.cut(e.line, s, e.line.len), e.own, e.over);
  return n;
}

function live(net) { return net.edges.filter((e) => !e.dead); }

// 길 위의 자리를 { node } 아니면 { edge, s }로. 끝에 가까우면 그 교차로로 끌어당긴다.
function settle(net, e, s) {
  const near = Math.min(NEAR, e.line.len * 0.45);
  if (s < near) return nodeVia(net.nodes[e.a]);
  if (s > e.line.len - near) return nodeVia(net.nodes[e.b]);
  if (e.line.len < 2 * MIN_PIECE) return nodeVia(net.nodes[s < e.line.len / 2 ? e.a : e.b]);
  const p = G.at(e.line, s);
  return { edge: e, s, x: p.x, y: p.y };
}
function nodeVia(n) { return { node: n, x: n.x, y: n.y }; }

function snap(net, p, reach) {
  let best = null;
  const R = reach || SNAP;
  for (const n of net.nodes) {
    // 건물은 그림이 커서 길보다 넉넉히 짚인다.
    const d = hyp(n.x - p.x, n.y - p.y) - (n.place ? 6 : 0);
    if (n.edges.length + (n.place ? 1 : 0) && d < R && (!best || d < best.d)) best = { d, via: nodeVia(n) };
  }
  for (const e of net.edges) {
    if (e.dead) continue;
    const h = G.nearest(e.line, p);
    if (h.d < R && (!best || h.d < best.d - 0.01)) best = { d: h.d, via: settle(net, e, h.s) };
  }
  return best && best.via;
}

const same = (a, b) => (a.node && a.node === b.node) || (a.edge && a.edge === b.edge && Math.abs(a.s - b.s) < NEAR);

function inWater(stage, p) {
  return (stage.water || []).some((w) => {
    if (!w.line) w.line = G.line(w.pts);
    return G.nearest(w.line, p).d < w.w / 2;
  });
}

function priceOf(stage, ln, over) {
  let wet = 0;
  const n = Math.max(1, Math.round(ln.len / 3));
  for (let i = 0; i < n; i++) if (inWater(stage, G.at(ln, (i + 0.5) * ln.len / n))) wet += ln.len / n;
  return { cost: (ln.len + wet * (WATER_COST - 1)) * (over ? OVER_COST : 1), wet };
}

// 붙는 자리에서 이미 나가 있는 방향들
function headings(net, via) {
  if (via.edge) {
    const p = G.at(via.edge.line, via.s);
    return [[p.dx, p.dy], [-p.dx, -p.dy]];
  }
  if (via.node.place) return [];
  return via.node.edges.map((id) => {
    const e = net.edges[id], from = e.a === via.node.id;
    const p = G.at(e.line, from ? Math.min(20, e.line.len / 2) : Math.max(e.line.len - 20, e.line.len / 2));
    const d = hyp(p.x - via.x, p.y - via.y) || 1;
    return [(p.x - via.x) / d, (p.y - via.y) / d];
  });
}

// 놓기 전에 재는 것. 그리는 쪽과 놓는 쪽이 이 결과 하나를 함께 쓴다.
// 실패해도 그릴 모양(pts)은 돌려준다 — 손가락 밑에서 길이 사라지면 왜 안 되는지 볼 수 없다.
function plan(net, raw, opt) {
  const o = opt || {}, stage = net.stage;
  const first = raw[0], last = raw[raw.length - 1];
  const reach = o.base ? 18 : o.exact ? 6 : SNAP;
  const a = snap(net, first, reach), b = snap(net, last, reach);
  const from = a || first, to = b || last;
  let pts;
  if (o.exact) pts = [{ x: from.x, y: from.y }, ...raw.slice(1, -1), { x: to.x, y: to.y }];
  else {
    // 출발점 언저리의 떨림을 걷어 내야 길이 곧게 떠난다.
    const mid = raw.filter((p) => hyp(p.x - from.x, p.y - from.y) > 22 && hyp(p.x - to.x, p.y - to.y) > 22);
    pts = G.fillet(G.simplify([{ x: from.x, y: from.y }, ...mid, { x: to.x, y: to.y }], 7), 60, 6);
  }
  const res = { ok: false, pts, over: !!o.over, from: a, to: b, cost: 0, wet: 0, vias: [], pieces: [] };
  const no = (why) => { res.why = why; return res; };
  let ln = G.line(G.clean(pts));
  if (!ln.len) return no('short');
  const pr = priceOf(stage, ln, o.over);
  res.cost = Math.round(pr.cost); res.wet = pr.wet;
  if (!a) return no('start');
  if (!b) return no('open');
  if (same(a, b)) return no('short');

  const marks = [];
  if (!o.over) {
    for (const e of live(net)) {
      if (e.over) continue;
      for (const c of G.crossings(ln, e.line)) {
        const v = settle(net, e, c.o);
        if (v.edge) { v.x = c.x; v.y = c.y; }
        // 붙인 자리에서 저절로 맞닿는 것은 가로지른 것이 아니다.
        if ((c.s < 4 && (same(v, a) || touches(a, e))) || (c.s > ln.len - 4 && (same(v, b) || touches(b, e)))) continue;
        marks.push({ s: c.s, via: v });
      }
    }
    marks.sort((m, n) => m.s - n.s);
  }
  const seq = [{ s: 0, via: a }];
  for (const m of marks) {
    const p = seq[seq.length - 1];
    if (same(p.via, m.via)) continue;
    seq.push(m);
  }
  if (seq.length > 1 && same(seq[seq.length - 1].via, b)) seq.pop();
  seq.push({ s: ln.len, via: b });
  if (seq.length < 2) return no('short');
  res.vias = seq.map((m) => m.via);
  for (let i = 0; i < seq.length; i++) for (let j = i + 1; j < seq.length; j++) if (same(seq[i].via, seq[j].via)) return no('loop');

  for (let i = 0; i + 1 < seq.length; i++) {
    const u = seq[i].via, v = seq[i + 1].via;
    let part = G.cut(ln, seq[i].s, seq[i + 1].s).slice(1, -1);
    if (u.node && i) part = part.filter((p) => hyp(p.x - u.x, p.y - u.y) > 20);
    if (v.node && i + 2 < seq.length) part = part.filter((p) => hyp(p.x - v.x, p.y - v.y) > 20);
    res.pieces.push(G.clean([{ x: u.x, y: u.y }, ...part, { x: v.x, y: v.y }], 1.5));
  }
  res.pts = res.pieces.reduce((all, p, i) => all.concat(i ? p.slice(1) : p), []);
  ln = G.line(res.pts);
  const again = priceOf(stage, ln, o.over);
  res.cost = Math.round(again.cost); res.wet = again.wet;

  if (res.pts.some((p) => p.x < 4 || p.y < 4 || p.x > stage.w - 4 || p.y > stage.h - 4)) return no('out');
  if (!o.base) {
    for (const r of stage.blocks || []) {
      for (let s = 0; s <= ln.len; s += 3) if (G.rectHit(r, G.at(ln, s), 6)) return no('block');
    }
    // 철길은 새 건널목을 내지 못한다. 고가도로를 꼭 써야 하는 자리가 이것 하나다.
    if (!o.over) for (const r of stage.rails || []) if (G.crossings(ln, G.line(r.pts)).length) return no('rail');
    for (const n of net.nodes) {
      if (!n.place || (a.node === n) || (b.node === n)) continue;
      if (G.nearest(ln, n).d < 24) return no('block');
    }
  }
  if (G.crossings(ln, ln).some((c) => Math.abs(c.s - c.o) > 1)) return no('loop');
  for (let i = 0; i < res.pieces.length; i++) {
    const p = G.line(res.pieces[i]);
    if (p.len < MIN_PIECE && !o.base) return no('tight');
    if (!o.base) {
      for (const [via, s] of [[res.vias[i], Math.min(20, p.len / 2)], [res.vias[i + 1], Math.max(p.len - 20, p.len / 2)]]) {
        const q = G.at(p, s), d = hyp(q.x - via.x, q.y - via.y) || 1;
        for (const h of headings(net, via)) {
          const cos = ((q.x - via.x) * h[0] + (q.y - via.y) * h[1]) / d;
          if (cos > Math.cos(MIN_TURN)) return no('angle');
        }
      }
    }
    for (const e of live(net)) {
      if (e.over !== res.over && !o.base) {
        if (e.over || res.over) continue;
      }
      if (o.base) continue;
      for (let s = 34; s < p.len - 34; s += 6) {
        if (G.nearest(e.line, G.at(p, s)).d < 14) {
          // 고가끼리는 엇갈려 지나가도 된다. 나란히 겹치는 것만 막는다.
          if (res.over && G.nearest(e.line, G.at(p, Math.min(p.len, s + 24))).d > 14) continue;
          return no('close');
        }
      }
    }
  }
  res.ok = true;
  return res;
}

function touches(via, e) { return via.edge === e || (via.node && via.node.edges.includes(e.id)); }

function commit(net, pl, own) {
  const nodes = pl.vias.map((v) => {
    if (v.node) return v.node;
    // 같은 길을 앞의 점이 이미 갈랐을 수 있어 자리로 다시 찾는다.
    let best = null;
    for (const e of net.edges) {
      if (e.dead || e.own !== v.edge.own || e.over !== v.edge.over) continue;
      const h = G.nearest(e.line, v);
      if (!best || h.d < best.h.d) best = { e, h };
    }
    return splitEdge(net, best.e, best.h.s);
  });
  pl.pieces.forEach((pts, i) => {
    const p = pts.slice();
    p[0] = { x: nodes[i].x, y: nodes[i].y }; p[p.length - 1] = { x: nodes[i + 1].x, y: nodes[i + 1].y };
    addEdge(net, nodes[i], nodes[i + 1], p, own, pl.over);
  });
  if (own >= 0) net.cost += pl.cost;
}

// 처음 길과 획을 차례로 놓는다. 붙어 있던 길이 사라져 놓을 수 없게 된 획은 `lost`로 알린다.
// 신호등은 자리로 적어 둔다. 교차로 번호는 길을 놓을 때마다 바뀐다.
function build(stage, strokes, lights) {
  const net = create(stage), kept = [], lost = [];
  for (const r of stage.roads) {
    const pl = plan(net, G.fillet(r.map((p) => ({ x: p[0], y: p[1] })), 30, 6), { exact: true, base: true });
    if (pl.why && pl.why !== 'open' && pl.why !== 'start') throw new Error(stage.id + ' 처음 길: ' + pl.why);
    if (pl.ok) commit(net, pl, -1); else loose(net, pl);
  }
  strokes.forEach((st) => {
    const pl = plan(net, st.pts, { exact: true, over: st.over });
    if (!pl.ok) { lost.push(st); return; }
    commit(net, pl, kept.length);
    kept.push({ pts: pl.pts, over: st.over, cost: pl.cost, n: st.n });
  });
  finish(net);
  net.lights = [];
  for (const p of lights || []) {
    const n = crossingAt(net, p, 14);
    if (!n || n.light) continue;
    n.light = true; net.lights.push({ x: n.x, y: n.y, n: p.n });
    net.cost += LIGHT_COST;
  }
  net.strokes = kept; net.lost = lost;
  return net;
}

// 신호등을 세울 수 있는 자리: 길이 셋 이상 만나는 곳
function crossingAt(net, p, reach) {
  let best = null;
  for (const n of net.nodes) {
    if (n.place || n.edges.length < 3) continue;
    const d = hyp(n.x - p.x, n.y - p.y);
    if (d < reach && (!best || d < best.d)) best = { d, n };
  }
  return best && best.n;
}

// 처음 길은 아무 데도 붙지 않은 끝을 가질 수 있다(맨 첫 길이 그렇다).
function loose(net, pl) {
  const p0 = pl.pts[0], p1 = pl.pts[pl.pts.length - 1];
  const one = pl.from || nodeVia(addNode(net, p0.x, p0.y));
  // 고리는 떠난 자리로 돌아온다. 점을 따로 내면 그림으로는 이어져 있는데 차는 그 모퉁이를 돌지 못한다.
  const ring = hyp(p0.x - p1.x, p0.y - p1.y) < 1;
  const ends = [one, ring ? one : pl.to || nodeVia(addNode(net, p1.x, p1.y))];
  const ln = G.line(pl.pts), marks = [{ s: 0, via: ends[0] }];
  for (const e of live(net)) for (const c of G.crossings(ln, e.line)) {
    const v = settle(net, e, c.o);
    if (!ends.some((q) => same(q, v)) && c.s > 4 && c.s < ln.len - 4) marks.push({ s: c.s, via: v });
  }
  marks.push({ s: ln.len, via: ends[1] });
  marks.sort((m, n) => m.s - n.s);
  const seq = marks.filter((m, i) => !i || (ring && i === marks.length - 1) || !same(m.via, marks[i - 1].via));
  const pieces = [];
  for (let i = 0; i + 1 < seq.length; i++) {
    const p = G.cut(ln, seq[i].s, seq[i + 1].s);
    p[0] = { x: seq[i].via.x, y: seq[i].via.y }; p[p.length - 1] = { x: seq[i + 1].via.x, y: seq[i + 1].via.y };
    pieces.push(p);
  }
  commit(net, { vias: seq.map((m) => m.via), pieces, over: false, cost: 0 }, -1);
}

// 교차로 크기, 차로, 교차로 안의 이음 곡선, 서로 부딪히는 짝을 한 번에 잰다.
function finish(net) {
  net.lanes = [];
  const trim = new Map();   // 'edge:끝' → 정지선까지의 거리
  for (const n of net.nodes) {
    n.edges = n.edges.filter((id) => !net.edges[id].dead);
    const dirs = n.edges.map((id) => {
      const e = net.edges[id], p = G.at(e.line, e.a === n.id ? Math.min(14, e.line.len / 2) : Math.max(e.line.len - 14, e.line.len / 2));
      return Math.atan2(p.y - n.y, p.x - n.x);
    });
    n.r = 0;
    n.edges.forEach((id, i) => {
      const e = net.edges[id];
      let r = n.place ? 0 : n.edges.length > 2 ? 11 : 4;
      if (!n.place) dirs.forEach((d, j) => {
        if (i === j) return;
        let g = Math.abs(d - dirs[i]) % (Math.PI * 2);
        if (g > Math.PI) g = Math.PI * 2 - g;
        // 비스듬히 붙을수록 두 길이 갈라지는 자리가 멀다. 거기까지가 교차로다.
        r = Math.max(r, Math.min(26, (HALF - 0.5) / Math.tan(Math.max(0.2, g / 2)) + (n.edges.length > 2 ? 2 : 0)));
      });
      r = Math.min(r, e.line.len * 0.36);
      n.r = Math.max(n.r, r);
      trim.set(id + ':' + n.id, r);
    });
    n.arcs = []; n.inn = []; n.out = [];
  }
  for (const e of net.edges) {
    e.lanes = null;
    if (e.dead) continue;
    const ra = trim.get(e.id + ':' + e.a), rb = trim.get(e.id + ':' + e.b);
    const mid = G.cut(e.line, ra, e.line.len - rb);
    e.lanes = [[mid, e.a, e.b], [mid.slice().reverse(), e.b, e.a]].map(([pts, from, to]) => {
      const lane = { id: net.lanes.length, e: e.id, from, to, over: e.over, own: e.own, line: G.line(G.shift(pts, OFF)), arcs: [] };
      net.lanes.push(lane);
      net.nodes[from].out.push(lane); net.nodes[to].inn.push(lane);
      return lane;
    });
    e.lanes[0].twin = e.lanes[1].id; e.lanes[1].twin = e.lanes[0].id;
  }
  for (const n of net.nodes) {
    if (n.place && n.edges.length < 2) continue;
    for (const i of n.inn) for (const o of n.out) {
      const p = G.at(i.line, i.line.len), q = G.at(o.line, 0);
      const d = hyp(q.x - p.x, q.y - p.y), uturn = i.twin === o.id;
      const k = uturn ? 9 : d * 0.4, cos = p.dx * q.dx + p.dy * q.dy, pts = [];
      for (let t = 0; t <= 8; t++) {
        const u = t / 8, v = 1 - u, b0 = v * v * v, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u;
        pts.push({ x: b0 * p.x + b1 * (p.x + p.dx * k) + b2 * (q.x - q.dx * k) + b3 * q.x,
          y: b0 * p.y + b1 * (p.y + p.dy * k) + b2 * (q.y - q.dy * k) + b3 * q.y });
      }
      const arc = { id: n.arcs.length, node: n.id, in: i.id, out: o.id, uturn, cos, line: G.line(G.clean(pts, 0.01)),
        v: uturn ? 14 : cos > 0.8 ? 55 : cos > 0.2 ? 36 : 26, hit: new Set() };
      n.arcs.push(arc); i.arcs.push(arc);
    }
    // 자리를 함께 쓰는 곡선끼리는 동시에 들지 못한다.
    for (const a of n.arcs) for (const b of n.arcs) {
      if (a.id >= b.id || a.in === b.in) continue;
      let close = a.out === b.out;
      for (const p of a.line.pts) { if (close) break; for (const q of b.line.pts) if (hyp(p.x - q.x, p.y - q.y) < 6.4) { close = true; break; } }
      if (close) { a.hit.add(b.id); b.hit.add(a.id); }
    }
  }
}

const Net = { build, plan, commit, snap, finish, inWater, crossingAt, HALF, OFF, SNAP, WATER_COST, OVER_COST, LIGHT_COST };
if (typeof module !== 'undefined' && module.exports) module.exports = Net;
else root.Net = Net;
})(typeof window !== 'undefined' ? window : globalThis);
