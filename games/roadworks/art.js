'use strict';

// 도시를 그린다. 땅과 길은 길이 바뀔 때만 한 장으로 구워 두고, 차와 막힌 색만 매 프레임 얹는다.
//
// 고가도로만 층이 따로다. 밑으로 지나는 차가 그 아래로 가려져야 만나지 않는 길로 읽힌다.
(function (root) {

const node = typeof module !== 'undefined' && module.exports;
const G = node ? require('./geom.js') : root.Geom;
const Net = node ? require('./network.js') : root.Net;
const Traffic = node ? require('./traffic.js') : root.Traffic;

const DAY = {
  land: '#d5e4bb', patch: '#c6d9a6', tree: '#7fae5c', tree2: '#94c06f', trunk: 'rgba(60,80,40,.22)',
  water: '#74c3e8', shore: '#f3ecd0', wave: 'rgba(255,255,255,.55)',
  road: '#5b6373', curb: '#f6f2e4', dash: '#f7edc9', own: '#ff7f11', ownRoad: '#454d5f', rail: '#ffffff',
  shade: 'rgba(48,62,34,.24)', plate: '#ece5d2', wall: '#c9b999', roof: ['#f4e6cc', '#eed3bd', '#dfe3dd', '#f0dcb0'], pane: 'rgba(70,86,110,.45)',
  lot: '#f1ecdd', gravel: '#c9c1ae', tie: '#8a6a4c', steel: '#eef1f4', ink: '#1f2733', paper: '#ffffff', slate: '#7a8597',
};
const NIGHT = {
  land: '#1f2d2c', patch: '#253734', tree: '#2f5442', tree2: '#386350', trunk: 'rgba(0,0,0,.3)',
  water: '#143f5c', shore: '#2f4a4a', wave: 'rgba(150,205,235,.28)',
  road: '#434b5a', curb: '#6d7786', dash: '#a9a487', own: '#ff8a24', ownRoad: '#363d4b', rail: '#9aa5b5',
  shade: 'rgba(0,0,0,.4)', plate: '#2c3a3d', wall: '#2a3340', roof: ['#46505f', '#514b58', '#414f57', '#54503f'], pane: 'rgba(255,214,120,.85)',
  lot: '#37444a', gravel: '#34383b', tie: '#5b4a3b', steel: '#a9b3bf', ink: '#f2f4f7', paper: '#262e3a', slate: '#93a0b4',
};
const COLS = { red: '#e5443b', blue: '#2b74e4', gold: '#eda90c', hosp: '#17a38b', stadium: '#8b56d6', slate: '#7a8597' };

function rng(seed) { let a = seed; return () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; }; }

function trace(x, pts) {
  x.beginPath();
  pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
}
function box(x, l, t, w, h, r) {
  x.beginPath();
  x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r);
  x.closePath();
}

// 앞으로 살짝 누운 지붕과 앞벽. 위에서 본 지도인데도 집으로 보이게 하는 최소한이다.
function block(x, c, l, t, w, h, high, roof, wall) {
  x.fillStyle = c.shade; box(x, l + 3, t - high + 5, w + 3, h + high, 3); x.fill();
  x.fillStyle = wall || c.wall; box(x, l, t, w, h, 2.5); x.fill();
  x.fillStyle = c.pane;
  for (let i = l + 4; i < l + w - 5; i += 7) for (let j = t + h - high + 3; j < t + h - 3; j += 6) x.fillRect(i, j, 3.4, 3);
  x.fillStyle = roof; box(x, l, t - high, w, h, 2.5); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 1; box(x, l + 2, t - high + 2, w - 4, h - 4, 1.5); x.stroke();
}

function place(x, c, p) {
  const col = COLS[p.col], X = p.x, Y = p.y;
  x.fillStyle = c.shade; box(x, X - 20, Y - 16, 43, 38, 8); x.fill();
  x.fillStyle = c.lot; box(x, X - 21, Y - 18, 42, 37, 8); x.fill();
  if (p.kind === 'home') {
    for (const [dx, dy, s] of [[-10, 3, 1], [8, -3, 1.15]]) {
      const w = 15 * s, h = 10 * s, l = X + dx - w / 2, t = Y + dy;
      x.fillStyle = c.paper; x.fillRect(l, t - 1, w, h);
      x.fillStyle = p.col === 'slate' ? c.slate : col;
      x.beginPath(); x.moveTo(l - 2.5, t); x.lineTo(l + w / 2, t - 10 * s); x.lineTo(l + w + 2.5, t); x.closePath(); x.fill();
      x.fillStyle = c.pane; x.fillRect(l + w / 2 - 2, t + 2.5, 4, h - 3.5);
    }
  } else if (p.kind === 'hospital') {
    block(x, c, X - 15, Y - 4, 30, 18, 12, '#ffffff', '#dfe7ea');
    x.fillStyle = '#e5443b'; x.fillRect(X - 2.5, Y - 14, 5, 14); x.fillRect(X - 7, Y - 9.5, 14, 5);
  } else if (p.kind === 'stadium') {
    x.fillStyle = col; x.beginPath(); x.ellipse(X, Y, 18, 14, 0, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.ellipse(X, Y - 1, 13.5, 9.5, 0, 0, 7); x.fill();
    x.fillStyle = '#66b04e'; x.beginPath(); x.ellipse(X, Y - 1, 10, 6.5, 0, 0, 7); x.fill();
    x.strokeStyle = '#fff'; x.lineWidth = 1; x.beginPath(); x.moveTo(X, Y - 7); x.lineTo(X, Y + 5); x.stroke();
  } else if (p.kind === 'factory') {
    x.fillStyle = c.wall; x.fillRect(X + 7, Y - 21, 6, 16);
    x.fillStyle = col; x.fillRect(X + 7, Y - 21, 6, 4);
    x.fillStyle = col; x.beginPath(); x.moveTo(X - 16, Y + 13);
    x.lineTo(X - 16, Y - 6);
    for (let i = 0; i < 3; i++) { x.lineTo(X - 16 + i * 10.6 + 10.6, Y - 12); x.lineTo(X - 16 + i * 10.6 + 10.6, Y - 5); }
    x.lineTo(X + 16, Y + 13); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 3; i++) x.fillRect(X - 12 + i * 9, Y + 2, 5, 5);
  } else {
    block(x, c, X - 14, Y - 6, 28, 19, 12, col, G ? shadeOf(col) : col);
  }
}
function shadeOf(hex) {
  const n = parseInt(hex.slice(1), 16), k = 0.72;
  return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k)).join(',')})`;
}

function scenery(x, c, stage, net) {
  const r = rng(stage.id.length * 7919 + stage.places[0].x * 31 + stage.places[0].y);
  x.fillStyle = c.patch;
  for (let i = 0; i < 16; i++) { x.beginPath(); x.ellipse(r() * 460 - 50, r() * 760 - 110, 26 + r() * 50, 18 + r() * 34, r() * 3, 0, 7); x.fill(); }
  x.lineCap = 'round'; x.lineJoin = 'round';
  for (const [col, more] of [[c.shore, 8], [c.water, 0]]) {
    x.strokeStyle = col;
    for (const w of stage.water || []) { x.lineWidth = w.w + more; trace(x, w.pts); x.stroke(); }
  }
  x.strokeStyle = c.wave; x.lineWidth = 1.6;
  for (const w of stage.water || []) {
    const ln = G.line(w.pts);
    for (let s = 14; s < ln.len; s += 30) {
      const p = G.at(ln, s), o = (r() - 0.5) * w.w * 0.6, X = p.x - p.dy * o, Y = p.y + p.dx * o;
      x.beginPath(); x.moveTo(X - 6, Y); x.quadraticCurveTo(X - 3, Y - 3, X, Y); x.quadraticCurveTo(X + 3, Y + 3, X + 6, Y); x.stroke();
    }
  }
  for (const w of stage.rails || []) {
    const ln = G.line(w.pts);
    x.lineCap = 'butt';
    x.strokeStyle = c.gravel; x.lineWidth = 17; trace(x, w.pts); x.stroke();
    x.strokeStyle = c.tie; x.lineWidth = 11; x.setLineDash([2.6, 4.4]); trace(x, w.pts); x.stroke(); x.setLineDash([]);
    x.strokeStyle = c.steel; x.lineWidth = 1.5;
    for (const o of [-3.4, 3.4]) { trace(x, G.shift(ln.pts, o)); x.stroke(); }
  }
  const edges = net.edges.filter((e) => !e.dead);
  for (let i = 0; i < 230; i++) {
    const p = { x: r() * 480 - 60, y: r() * 800 - 130 }, s = 4 + r() * 4.5, tone = r() < 0.5;
    if (stage.places.some((q) => Math.abs(q.x - p.x) < 34 && Math.abs(q.y - p.y) < 34)) continue;
    if ((stage.blocks || []).some((b) => G.rectHit(b, p, 14)) || Net.inWater(stage, p)) continue;
    if ((stage.water || []).some((w) => G.nearest(w.line, p).d < w.w / 2 + 11)) continue;
    if ((stage.rails || []).some((w) => G.nearest(G.line(w.pts), p).d < 15)) continue;
    // 길을 놓으면 그 자리의 나무만 사라지고 나머지는 그대로 있어야 같은 도시로 보인다.
    if (edges.some((e) => G.nearest(e.line, p).d < 13 + s)) continue;
    x.fillStyle = c.trunk; x.beginPath(); x.ellipse(p.x + 2, p.y + 3, s, s * 0.8, 0, 0, 7); x.fill();
    x.fillStyle = tone ? c.tree : c.tree2; x.beginPath(); x.arc(p.x, p.y, s, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.arc(p.x - s * 0.3, p.y - s * 0.3, s * 0.45, 0, 7); x.fill();
  }
  for (const b of stage.blocks || []) {
    x.fillStyle = c.plate; box(x, b.x - 3, b.y - 3, b.w + 6, b.h + 6, 5); x.fill();
    const cut = b.w >= b.h, a = 0.42 + r() * 0.16, roofs = c.roof;
    const parts = cut ? [[b.x, b.y, b.w * a - 2, b.h], [b.x + b.w * a + 2, b.y, b.w * (1 - a) - 2, b.h]]
      : [[b.x, b.y, b.w, b.h * a - 2], [b.x, b.y + b.h * a + 2, b.w, b.h * (1 - a) - 2]];
    for (const [l, t, w, h] of parts) { const high = 7 + Math.floor(r() * 3) * 3; block(x, c, l + 1, t + high, w - 2, h - high - 1, high, roofs[Math.floor(r() * roofs.length)]); }
  }
}

function pavement(x, c, net, list, over) {
  x.lineCap = over ? 'butt' : 'round'; x.lineJoin = 'round';
  const pts = list.map((e) => (over ? G.cut(e.line, 12, e.line.len - 12) : e.line.pts));
  if (over) {
    x.save(); x.translate(4, 7); x.strokeStyle = c.shade; x.lineWidth = 19; pts.forEach((p) => { trace(x, p); x.stroke(); }); x.restore();
  }
  // 물 위를 지나는 토막에는 난간을 두른다.
  if (!over) {
    x.lineCap = 'butt';
    for (const e of list) {
      let run = [];
      const flush = () => { if (run.length > 1) { x.strokeStyle = c.shade; x.lineWidth = 26; trace(x, run); x.stroke(); x.strokeStyle = c.rail; x.lineWidth = 22; trace(x, run); x.stroke(); } run = []; };
      for (let s = 0; s <= e.line.len; s += 3) { const p = G.at(e.line, s); if (Net.inWater(net.stage, p)) run.push(p); else flush(); }
      flush();
    }
    x.lineCap = 'round';
  }
  // 내 도로를 먼저 깔고 처음 길로 덮어야, 이어 붙인 끝의 둥근 자락이 옆 길 위로 비어져 나오지 않는다.
  for (const [mine, plain, wide] of [[c.own, c.curb, 4], [c.ownRoad, c.road, 0]]) {
    for (const own of [true, false]) list.forEach((e, i) => {
      if ((e.own >= 0) !== own) return;
      x.strokeStyle = own ? mine : plain; x.lineWidth = Net.HALF * 2 + wide; trace(x, pts[i]); x.stroke();
    });
  }
  if (over) list.forEach((e) => { // 양 끝을 땅의 길 위로 자연스레 내린다
    for (const [a, b] of [[4, 14], [e.line.len - 14, e.line.len - 4]]) { x.strokeStyle = c.ownRoad; x.lineWidth = Net.HALF * 2; trace(x, G.cut(e.line, a, b)); x.stroke(); }
  });
  x.lineCap = 'butt'; x.strokeStyle = c.dash; x.lineWidth = 1.3; x.setLineDash([6, 6]);
  for (const e of list) {
    const trim = (n) => (net.nodes[n].edges.length > 2 ? net.nodes[n].r + 3 : net.nodes[n].place ? 20 : 0);
    const a = trim(e.a), b = e.line.len - trim(e.b);
    if (b - a > 10) { trace(x, G.cut(e.line, a, b)); x.stroke(); }
  }
  x.setLineDash([]);
  if (over) return;
  // 멈춤선. 어느 길이 누구에게 양보하는지는 없고, 먼저 온 차가 먼저 간다.
  x.strokeStyle = c.curb; x.lineWidth = 1.8;
  for (const l of net.lanes) {
    if (net.nodes[l.to].edges.length < 3) continue;
    const p = G.at(l.line, l.line.len - 0.5);
    x.beginPath(); x.moveTo(p.x - p.dy * 3.2, p.y + p.dx * 3.2); x.lineTo(p.x + p.dy * 3.2, p.y - p.dx * 3.2); x.stroke();
  }
}

// 땅 한 장, 고가 한 장
function bake(ground, upper, net, dark, view) {
  const c = dark ? NIGHT : DAY;
  const all = net.edges.filter((e) => !e.dead);
  const set = (cv) => { const x = cv.getContext('2d'); x.setTransform(view.k, 0, 0, view.k, view.ox, view.oy); return x; };
  let x = ground.getContext('2d');
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = c.land; x.fillRect(0, 0, ground.width, ground.height);
  x = set(ground);
  scenery(x, c, net.stage, net);
  pavement(x, c, net, all, false);
  const over = all.filter((e) => e.over);
  if (over.length) {
    x = upper.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, upper.width, upper.height);
    pavement(set(upper), c, net, over, true);
  }
  return { ground, upper: over.length ? upper : null, c, dark, view };
}

function car(x, p, col, dark, amb, t) {
  x.save(); x.translate(p.x, p.y); x.rotate(Math.atan2(p.dy, p.dx));
  const L = Traffic.LEN;
  x.fillStyle = 'rgba(0,0,0,.25)'; box(x, -L + 0.6, -2.2, L, 6, 1.6); x.fill();
  x.fillStyle = amb ? '#ffffff' : col; box(x, -L, -3, L, 6, 1.8); x.fill();
  if (amb) {
    x.fillStyle = '#e5443b'; x.fillRect(-L + 1, -0.8, 4, 1.6);
    x.fillStyle = Math.floor(t * 6) % 2 ? '#ff2a2a' : '#2b74ff'; x.fillRect(-4, -2, 1.8, 4);
    x.strokeStyle = 'rgba(229,68,59,.55)'; x.lineWidth = 1.4; x.beginPath(); x.arc(-L / 2, 0, 8 + (t * 8 % 4), 0, 7); x.stroke();
  } else {
    x.fillStyle = 'rgba(20,28,42,.55)'; x.fillRect(-3.6, -2, 1.7, 4); x.fillRect(-L + 1.2, -1.8, 1.2, 3.6);
  }
  if (dark) { x.fillStyle = 'rgba(255,240,180,.9)'; x.fillRect(-0.6, -2.3, 1, 1.3); x.fillRect(-0.6, 1, 1, 1.3); }
  x.restore();
}

function heat(x, net, sim, over) {
  x.lineCap = 'round';
  net.lanes.forEach((l, i) => {
    if (l.over !== over) return;
    const slow = 1 - sim.v[i] / Traffic.V0;
    if (slow < 0.45) return;
    const k = Math.min(1, (slow - 0.45) / 0.4);
    x.strokeStyle = `rgba(${Math.round(250 - 14 * k)},${Math.round(170 - 125 * k)},${Math.round(40)},${0.35 + 0.5 * k})`;
    x.lineWidth = 7; trace(x, l.line.pts); x.stroke();
  });
}

function draw(x, base, net, sim, ui) {
  const { c, dark, view } = base, W = x.canvas.width, H = x.canvas.height;
  const world = () => x.setTransform(view.k, 0, 0, view.k, view.ox, view.oy);
  x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(base.ground, 0, 0, W, H); world();
  heat(x, net, sim, false);
  const low = [], high = [];
  for (const v of sim.cars) (!v.arc && net.lanes[v.lane].over ? high : low).push(v);
  const colOf = (v) => COLS[net.nodes[v.to].place.col];
  for (const v of low) car(x, Traffic.pose(sim, v), colOf(v), dark, v.amb, sim.t);
  if (base.upper) {
    x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(base.upper, 0, 0, W, H); world();
    heat(x, net, sim, true);
    for (const v of high) car(x, Traffic.pose(sim, v), colOf(v), dark, v.amb, sim.t);
  }
  if (ui.picked >= 0) {
    x.strokeStyle = c.paper; x.lineWidth = 5; x.setLineDash([3, 8]); x.lineDashOffset = -ui.clock * 20; x.lineCap = 'round';
    for (const e of net.edges) if (!e.dead && e.own === ui.picked) { trace(x, e.line.pts); x.stroke(); }
    x.setLineDash([]);
  }
  lights(x, c, net, sim);
  for (const p of net.stage.places) place(x, c, p);
  if (ui.guide) guide(x, c, ui.guide, ui.clock);
  if (ui.draft) draft(x, c, ui.draft, ui);
  // 건물 안에서 못 나오고 있는 차
  for (const n of net.nodes) {
    if (!n.place) continue;
    let k = 0;
    for (const f of sim.flows) if (f.from === n.id) k += f.wait.length;
    if (k > 1) badge(x, n.x + 17, n.y - 21, '+' + k, k > 5 ? '#d92d27' : '#d98200', '#fff', 11);
  }
  for (const b of ui.pops) {
    const k = b.t / 0.7;
    x.globalAlpha = 1 - k; x.strokeStyle = b.col; x.lineWidth = 2.5; x.beginPath(); x.arc(b.x, b.y, 17 + k * 13, 0, 7); x.stroke(); x.globalAlpha = 1;
  }
}

// 멈춤선 옆에 하나씩. 어느 갈래가 녹색인지 차보다 먼저 보여야 켠 보람이 읽힌다.
function lights(x, c, net, sim) {
  for (const n of net.nodes) {
    const g = sim.light[n.id];
    if (!g) continue;
    g.groups.forEach((group, i) => group.forEach((id) => {
      const l = net.lanes[id].line, p = G.at(l, l.len - 1), X = p.x - p.dy * 9.5, Y = p.y + p.dx * 9.5;
      const on = i === g.at, late = on && g.t > g.green - 1;
      x.fillStyle = '#1b2029'; x.beginPath(); x.arc(X, Y, 5.4, 0, 7); x.fill();
      x.strokeStyle = '#ffffff'; x.lineWidth = 1.2; x.stroke();
      x.fillStyle = late ? '#ffc53a' : on ? '#35d07f' : '#ff5247'; x.beginPath(); x.arc(X, Y, 3.4, 0, 7); x.fill();
    }));
  }
}

function badge(x, X, Y, text, bg, ink, size) {
  x.font = `800 ${size}px system-ui, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
  const w = Math.max(size * 1.7, x.measureText(text).width + size * 0.9), h = size * 1.6;
  x.fillStyle = bg; box(x, X - w / 2, Y - h / 2, w, h, h / 2); x.fill();
  x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, X, Y + size * 0.06);
}

function ring(x, p, r, col) {
  x.fillStyle = '#fff'; x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fill();
  x.strokeStyle = col; x.lineWidth = 3.4; x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.stroke();
}

function draft(x, c, d, ui) {
  const col = d.ok || d.soft ? c.own : '#d92d27';
  x.lineCap = 'round'; x.lineJoin = 'round';
  if (d.over && d.ok) { x.save(); x.translate(4, 7); x.strokeStyle = c.shade; x.lineWidth = 18; trace(x, d.pts); x.stroke(); x.restore(); }
  x.strokeStyle = col; x.globalAlpha = d.ok ? 0.95 : 0.6; x.lineWidth = Net.HALF * 2 + 3; trace(x, d.pts); x.stroke(); x.globalAlpha = 1;
  x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 1.8; x.setLineDash([7, 7]); x.lineDashOffset = -ui.clock * 30; trace(x, d.pts); x.stroke(); x.setLineDash([]);
  d.vias.slice(1, -1).forEach((v) => ring(x, v, 5.5, col));
  if (d.from) ring(x, d.from, 7.5, col);
  if (d.to) ring(x, d.to, 7.5, col);
}

// 첫 판의 손짓. 어디서 어디로 끄는지를 말 대신 보여 준다.
function guide(x, c, pts, t) {
  const ln = G.line(pts), k = Math.min(1, (t % 2.6) / 1.5), e = k * k * (3 - 2 * k), p = G.at(ln, ln.len * e);
  x.strokeStyle = c.own; x.lineWidth = 6; x.lineCap = 'round'; x.setLineDash([1, 12]); trace(x, pts); x.stroke(); x.setLineDash([]);
  ring(x, pts[0], 7.5, c.own); ring(x, pts[pts.length - 1], 7.5, c.own);
  x.fillStyle = 'rgba(255,127,17,.35)'; x.beginPath(); x.arc(p.x, p.y, 17, 0, 7); x.fill();
  x.fillStyle = c.own; x.beginPath(); x.arc(p.x, p.y, 8, 0, 7); x.fill();
}

const Art = { bake, draw, COLS, DAY, NIGHT };
if (node) module.exports = Art; else root.Art = Art;
})(typeof window !== 'undefined' ? window : globalThis);
