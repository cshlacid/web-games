'use strict';

// 화면. 판은 캔버스 한 장이고, 규칙은 traffic.js·network.js·mapgen.js가 들고 있다.
//
// **여기만 캔버스다.** 저장소의 다른 게임은 인라인 SVG로 그리는데, 그 규칙은 저장소에
// 바이너리 애셋을 들이지 않으려는 것이고 캔버스도 그 점에서는 같다(그림을 코드로
// 그린다). 차 이백 대가 매 프레임 움직이는 화면에서 SVG는 요소 이백 개의 transform을
// 프레임마다 갈아 끼우게 되고, 곡선 도로의 가장자리·차선·정지선까지 요소로 두면
// 수백 개가 더 붙는다. 캔버스는 한 번의 그리기로 끝난다.
(function () {

const Geom = window.RoadGeom;
const Net = window.RoadNet;
const Gen = window.RoadMapGen;
const Traffic = window.RoadTraffic;
const Land = window.RoadTerrain;
const Mission = window.RoadMission;
const Grow = window.RoadGrow;
const Sound = window.RoadSound;
const t = (key, vars) => window.SharedI18n.t(key, vars);

const el = {
  canvas: document.getElementById('board'),
  app: document.querySelector('.app'),
  hudTop: document.querySelector('.hud-top'),
  pad: document.querySelector('.pad'),
  count: document.getElementById('stat-count'),
  speed: document.getElementById('stat-speed'),
  gone: document.getElementById('stat-gone'),
  money: document.getElementById('stat-money'),
  play: document.getElementById('play'),
  rates: document.getElementById('rates'),
  fresh: document.getElementById('fresh'),
  help: document.getElementById('help'),
  helpOpen: document.getElementById('help-open'),
  helpClose: document.getElementById('help-close'),
  toggleBgm: document.getElementById('toggle-bgm'),
  toggleSfx: document.getElementById('toggle-sfx'),
  panel: document.getElementById('panel'),
  panelBody: document.getElementById('panel-body'),
  mission: document.getElementById('mission'),
  missionTime: document.getElementById('mission-time'),
  missionWhat: document.getElementById('mission-what'),
  missionFind: document.getElementById('mission-find'),
  result: document.getElementById('result'),
  resultTitle: document.getElementById('result-title'),
  resultNote: document.getElementById('result-note'),
  resultAgain: document.getElementById('result-again'),
};

const ctx = el.canvas.getContext('2d');

// 화면 색. 어두운 테마에서 갈리는 값만 둘로 둔다.
const SKIN = {
  light: {
    ground: '#e9ecef', outside: '#dbdfe4', asphalt: '#7d8794', kerb: '#69737f',
    build: '#c4ccd5', buildTop: '#d6dce3', hill: '#a3b29e', hillTop: '#b7c4b1',
    water: '#a8c6d8', shore: '#93b5cb',
    dash: '#e8ecf1', middle: '#e7c94f', gate: '#59636f',
    island: '#9fbf96', stop: '#eef1f4',
    red: '#d4483b', amber: '#e0a52c', green: '#49a55f',
    mark: '#e8ecf1', zebra: '#eef1f4', walker: '#3c4650', pick: '#3b6ea5', quest: '#c8452f',
    body: ['#d05b4e', '#4a7fc1', '#e4e7ea', '#59636f', '#5aa06a', '#b8722e'],
    taxi: '#eeb92a', bus: '#3f8f86', truck: '#cfd4da', moto: '#3c4650',
  },
  dark: {
    ground: '#171a1e', outside: '#0d0f11', asphalt: '#3b434c', kerb: '#2a3138',
    build: '#242a31', buildTop: '#2e353d', hill: '#28352a', hillTop: '#334035',
    water: '#1c2f3c', shore: '#20323f',
    dash: '#7c8794', middle: '#a98f31', gate: '#8b96a2',
    island: '#41603f', stop: '#aeb7c0',
    red: '#c04336', amber: '#c9932a', green: '#3f9153',
    mark: '#8994a1', zebra: '#aeb7c0', walker: '#cfd7de', pick: '#79a7d8', quest: '#e0705a',
    body: ['#b8544a', '#4a76ad', '#c9ced4', '#6b7682', '#4f8d60', '#a3672c'],
    taxi: '#d8a726', bus: '#3a807a', truck: '#9aa2ab', moto: '#2b3138',
  },
};

let skin = SKIN.light;
let net = null;
let world = null;
let deco = new Map();      // 구간 id → 차선·가장자리 꺾은선
// **시야.** `z`는 맵 한 단위가 화면에서 몇 CSS 픽셀인가이고, `(x, y)`는 판 왼쪽 위에
// 놓인 맵 좌표다. 맵이 화면보다 훨씬 커졌으므로 판은 맵 전체가 아니라 그 일부를 비추는
// 창이다.
let view = { z: 1, x: 0, y: 0 };
let box = { w: 0, h: 0, top: 0, bottom: 0 };   // 판의 CSS 크기와 겹에 가린 띠
const ZOOM_MAX = 2.4;       // 이보다 키우면 차 한 대가 화면을 채운다
const VIEW_PAD = 40;        // 맵 가장자리 바깥으로 이만큼은 밀어 둘 수 있다
let running = true;
let rate = 1;
let last = 0;
let seed = 1;
let picked = null;   // 고른 교차로나 길
let draft = null;    // 놓기를 기다리는 새 길
let drag = null;     // 지금 끌고 있는 것
let game = null;     // 미션과 이기고 지는 것
let grow = null;     // 자라는 통행량과 건물

// --- 판 만들기 ---

function fresh(nextSeed) {
  seed = nextSeed == null ? Math.floor(Math.random() * 1e9) : nextSeed;
  net = Gen.city({ seed });
  grow = Grow.create();
  world = Traffic.create(net, { spawnRate: grow.rate });
  picked = null;
  draft = null;
  drag = null;
  game = Mission.create();
  follow = false;
  el.result.hidden = true;
  buildDeco();
  layout();
  lookAtCity();
  paintPanel();
  window.__net = net;
  window.__world = world;
  // 빈 도시에서 시작하면 한참을 기다려야 차가 보인다. 몇 초치를 미리 돌려 둔다.
  for (let i = 0; i < 60 * 16; i++) Traffic.tick(world, 1 / 60);
}

// 도로를 그리는 데 쓰는 선들. 차로가 바뀔 때만 다시 만든다 — 프레임마다 오프셋을
// 다시 재면 곡선 백 개를 매번 훑게 된다.
// **버리기만 한다. 다시 만드는 것은 그릴 때다.** 미리 다 만들어 두던 때가 있었는데,
// 길을 늘리는 자리가 늘면서 한 군데서 이것을 부르는 것을 잊으면 그 구간을 그릴 때
// 터졌다. 없으면 그 자리에서 만들게 두면 잊을 자리가 없다.
function buildDeco() {
  deco = new Map();
}

// **끝에서 이웃에 맞춰 좁아지는가.** 폭이 다른 두 길이 맞닿으면 넓은 쪽이 좁은 쪽에
// 맞춰 줄어든다(차로가 하나 없어지는 실제 도로의 모양이다). 좁아지는 길이가
// `reach`인 것은 우연이 아니다 — 차를 옆 차로로 옮기는 잇는 곡선이 시작되는 자리가
// 거기라, 길이 좁아지는 동안 차도 안쪽으로 들어온다.
//
// **교차로에서는 좁히지 않는다.** 거기는 원이 덮으므로 좁히면 교차로 앞에서 길이
// 잘록해 보이기만 한다.
//
// **`cap`은 이음매를 덮는 겹이다.** 두 길이 꺾여 만나면 각자 제 방향에 직각으로
// 끝나 바깥쪽에 쐐기 모양의 틈이 남는다. 폭이 같아도 난다. 꺾인 각 θ에 대해 그
// 틈의 깊이가 `h·tan(θ/2)`이므로 그만큼 이음매 너머로 더 그려 서로 덮게 한다 —
// 같은 색이라 겹치는 것은 보이지 않는다.
function jointAt(seg, node, isA) {
  if (!node || node.kind === 'gate' || Net.canControl(node)) return null;
  if (node.segs.length !== 2) return null;
  const otherId = node.segs[0] === seg.id ? node.segs[1] : node.segs[0];
  const other = Net.segment(net, otherId);
  if (!other) return null;
  const half = Math.min(seg.width, other.width) / 2;
  const u = outDir(seg, isA);
  const v = outDir(other, other.a === node.id);
  const dot = Math.max(-1, Math.min(1, -(u.x * v.x + u.y * v.y)));
  const turn = Math.acos(dot);
  return {
    half,
    len: Math.min(Math.max(12, Net.reach(node)), seg.length * 0.45),
    cap: (seg.width / 2) * Math.tan(Math.min(turn, 1) / 2) + 0.5,
  };
}

// 이음매에서 길이 뻗어 나가는 쪽의 단위 방향.
function outDir(seg, isA) {
  const dir = seg.center.dir;
  if (isA) return dir[0];
  const d = dir[dir.length - 1];
  return { x: -d.x, y: -d.y };
}

// 그 자리에서의 반폭.
//
// **곧게 줄이지 않고 S자로 줄인다.** 없어지는 차로의 차는 이음매의 연결 곡선을 타고
// 들어오는데 그것이 3차 곡선이라, 좁아지는 구간의 바깥 절반에서는 아직 원래 차로
// 가까이에 있다. 폭을 곧게 줄이면 그 구간에서 차가 아스팔트 밖으로 삐져나간다 —
// 같은 모양(smoothstep)으로 줄이면 폭이 차를 따라간다.
function halfAt(item, s) {
  let h = item.half;
  const a = item.endA;
  const b = item.endB;
  if (a && s < a.len) h = Math.min(h, a.half + (item.half - a.half) * ease(s / a.len));
  if (b) {
    const left = item.total - s;
    if (left < b.len) h = Math.min(h, b.half + (item.half - b.half) * ease(left / b.len));
  }
  return h;
}

function ease(t) {
  return t * t * (3 - 2 * t);
}

// ease의 역. 선이 아스팔트 안으로 들어오는 자리를 폭이 아니라 거리로 되돌린다.
function unease(r) {
  return 0.5 - Math.sin(Math.asin(1 - 2 * r) / 3);
}

// 아스팔트가 덮는 자리. 폭이 끝에서 달라질 수 있으므로 선이 아니라 다각형이다.
function bandOf(item, path, pad) {
  const left = [];
  const right = [];
  const push = (p, n, h) => {
    left.push({ x: p.x - n.x * h, y: p.y - n.y * h });
    right.push({ x: p.x + n.x * h, y: p.y + n.y * h });
  };
  const last = path.points.length - 1;
  if (item.endA) {
    const p = path.points[0];
    const d = path.dir[0];
    const c = item.endA.cap;
    push({ x: p.x - d.x * c, y: p.y - d.y * c }, Geom.right(d), halfAt(item, 0) + pad);
  }
  for (let i = 0; i <= last; i++) {
    push(path.points[i], Geom.right(path.dir[i]), halfAt(item, path.cum[i]) + pad);
  }
  if (item.endB) {
    const p = path.points[last];
    const d = path.dir[last];
    const c = item.endB.cap;
    push({ x: p.x + d.x * c, y: p.y + d.y * c }, Geom.right(d), halfAt(item, item.total) + pad);
  }
  right.reverse();
  return left.concat(right);
}

function decoOf(seg) {
  let item = deco.get(seg.id);
  if (item) return item;
  item = {
    half: seg.width / 2,
    total: seg.center.total,
    endA: jointAt(seg, Net.node(net, seg.a), true),
    endB: jointAt(seg, Net.node(net, seg.b), false),
    lines: [],
  };
  item.road = bandOf(item, seg.center, 0);
  item.kerb = bandOf(item, seg.center, 1.25);
  for (const line of Net.boundaries(seg)) {
    item.lines.push({
      path: Geom.offsetPath(seg.center, line.offset),
      off: Math.abs(line.offset),
      kind: line.kind,
    });
  }
  deco.set(seg.id, item);
  return item;
}

// --- 배치 ---

// **판이 화면 전체다.** 예전에는 맵의 비율대로 판을 잘라 맵 전체가 언제나
// 들어왔고, 그 뒤에는 글상자 폭에 맞춘 상자였다. 맵이 커진 지금은 둘 다 도시를
// 좁은 띠에 가두기만 한다.
//
// **대신 위아래 겹에 가린 띠를 재어 둔다**(`top`, `bottom`). 판은 화면 전체지만
// 실제로 보이는 것은 그 사이뿐이라, 맵을 맞춰 넣는 계산은 이 띠를 빼고 해야 한다.
function layout() {
  const w = el.app.clientWidth;
  const h = el.app.clientHeight;
  const dpr = window.devicePixelRatio || 1;

  el.canvas.width = Math.round(w * dpr);
  el.canvas.height = Math.round(h * dpr);
  el.canvas.style.width = `${w}px`;
  el.canvas.style.height = `${h}px`;
  // 겹의 높이는 내용이 정하므로(계기가 줄바꿈하면 머리글이 길어진다) 잰다.
  // **패널은 세지 않는다** — 길을 고를 때마다 나타났다 사라져, 세면 그때마다
  // 보던 자리가 움직인다.
  box = {
    w,
    h,
    top: el.hudTop ? el.hudTop.offsetHeight : 0,
    bottom: el.pad ? el.pad.getBoundingClientRect().height + 20 : 0,
  };
  clampView();
  window.SharedSnap.snap(el.canvas);
}

// 겹에 가리지 않고 남는 높이.
function clearH() {
  return Math.max(120, box.h - box.top - box.bottom);
}

// 맵 전체가 들어오는 배율. 이보다 작게는 줄이지 않는다 — 더 줄이면 바탕만 늘어난다.
// **겹에 가린 띠를 뺀 자리에 맞춘다** — 화면 전체에 맞추면 가장 줄였을 때 도시의
// 위아래가 머리글과 조작줄 밑에 깔린다.
function fitZoom() {
  return Math.min(box.w / net.world.w, clearH() / net.world.h);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// **보는 자리를 맵 안에 붙들어 둔다.** 끌다가 맵을 놓치면 빈 바탕만 보이는 자리에서
// 어느 쪽으로 돌아가야 하는지 알 수 없다. 맵이 화면보다 작은 쪽은 가운데에 둔다.
function clampView() {
  view.z = clamp(view.z, fitZoom(), ZOOM_MAX);
  const vw = box.w / view.z;
  const vh = box.h / view.z;
  view.x = vw >= net.world.w ? (net.world.w - vw) / 2
    : clamp(view.x, -VIEW_PAD, net.world.w - vw + VIEW_PAD);
  // 세로는 겹을 셈에 넣는다. 맵이 남는 자리보다 작으면 **화면 한가운데가 아니라
  // 겹 사이 한가운데**에 두고, 끌 수 있는 범위도 그만큼 넓힌다 — 그러지 않으면
  // 맵의 위아래 끝이 겹 밑에서 나오지 않는다.
  view.y = clearH() / view.z >= net.world.h
    ? net.world.h / 2 - (box.h + box.top - box.bottom) / (2 * view.z)
    : clamp(view.y, -VIEW_PAD - box.top / view.z,
      net.world.h - vh + VIEW_PAD + box.bottom / view.z);
}

// **집은 자리의 땅을 손가락 밑에 붙들어 둔 채 배율만 바꾼다.** 가운데를 기준으로
// 키우면 키울 때마다 보던 곳이 화면 밖으로 밀려나, 확대하고 다시 끌어 찾는 일을
// 되풀이하게 된다.
function zoomAt(next, cx, cy, hold) {
  const rect = el.canvas.getBoundingClientRect();
  const px = cx - rect.left;
  const py = cy - rect.top;
  const at = hold || { x: view.x + px / view.z, y: view.y + py / view.z };
  view.z = clamp(next, fitZoom(), ZOOM_MAX);
  view.x = at.x - px / view.z;
  view.y = at.y - py / view.z;
  clampView();
}

// **새 도시는 통째로 보여 주고 시작한다.** 도시가 화면보다 훨씬 크니, 가운데를
// 확대해 놓고 시작하면 첫 화면이 대개 빈 땅이다 — 길이 어디 있는지부터 보여야
// 어디를 손볼지 고를 수 있다.
function lookAtCity() {
  view.z = fitZoom();
  view.x = net.world.w / 2 - box.w / view.z / 2;
  view.y = net.world.h / 2 - (box.h + box.top - box.bottom) / (2 * view.z);
  clampView();
}

function readSkin() {
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  skin = dark ? SKIN.dark : SKIN.light;
}

// --- 그리기 ---

function trace(path) {
  ctx.beginPath();
  ctx.moveTo(path.points[0].x, path.points[0].y);
  for (let i = 1; i < path.points.length; i++) ctx.lineTo(path.points[i].x, path.points[i].y);
}

// 물. 강과 호수다. 길보다 아래에 그리므로 그 위를 지나는 길은 다리로 보인다.
function drawWater() {
  const land = net.land;
  if (!land) return;
  for (const item of land.water) {
    ctx.fillStyle = skin.water;
    ctx.strokeStyle = skin.shore;
    if (item.kind === 'river') {
      trace(item.path);
      ctx.lineWidth = item.w;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = skin.water;
      ctx.stroke();
      continue;
    }
    ctx.beginPath();
    ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// 건물. 길이 지날 수 없는 자리다. **윗면을 조금 밝게 두어** 바닥에 그린 무늬가 아니라
// 서 있는 것으로 보이게 한다.
function drawBuildings() {
  const land = net.land;
  if (!land) return;
  for (const item of land.buildings) {
    ctx.fillStyle = skin.build;
    ctx.fillRect(item.x, item.y, item.w, item.h);
    ctx.fillStyle = skin.buildTop;
    ctx.fillRect(item.x, item.y, item.w, Math.min(4, item.h * 0.3));
  }
}

function drawHills() {
  const land = net.land;
  if (!land) return;
  for (const item of land.hills) {
    ctx.beginPath();
    ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
    ctx.fillStyle = skin.hill;
    ctx.fill();
    // 꼭대기. 어느 쪽이 높은지 보이면 원이 아니라 산으로 읽힌다.
    ctx.beginPath();
    ctx.arc(item.x - item.r * 0.18, item.y - item.r * 0.22, item.r * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = skin.hillTop;
    ctx.fill();
  }
}

function drawRoads() {
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  // 아스팔트와 갓길. 구간을 먼저 다 깔고 교차로를 덮어야 이음매가 메워진다.
  //
  // **선이 아니라 다각형이다.** 굵은 선으로 긋던 때는 폭이 다른 두 길이 맞닿는 자리에
  // 턱이 졌고, 굽은 이음매에서는 두 선의 끝이 서로 다른 쪽을 보고 잘려 **아스팔트에
  // 쐐기 모양 구멍**까지 났다. 다각형으로 두면 끝의 반폭을 이웃과 맞출 수 있다.
  for (const seg of net.segs) fillBand(decoOf(seg).kerb, skin.kerb);
  for (const seg of net.segs) fillBand(decoOf(seg).road, skin.asphalt);

  // 교차로. 맞닿은 길 중 가장 넓은 것에 맞춰 원으로 덮는다. 회전교차로는 섬을
  // 두를 자리가 있어야 하므로 더 넓다.
  //
  // **갈림이 없는 이음매에는 그리지 않는다.** 길이 그저 꺾이기만 하는 자리까지
  // 원으로 덮으면 없는 교차로가 길가에 불룩하게 튀어나와, 신호를 놓을 수 있는 자리와
  // 그럴 수 없는 자리가 화면에서 구별되지 않는다. 거기는 두 구간의 접선이 이어져
  // 있어 덮지 않아도 이음매가 보이지 않는다.
  for (const node of net.nodes) {
    if (!Net.canControl(node)) continue;
    const radius = node.control === 'circle' ? Net.reach(node) + 3 : node.radius;
    ctx.beginPath();
    ctx.arc(node.x, node.y, radius + 1.2, 0, Math.PI * 2);
    ctx.fillStyle = skin.kerb;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(node.x, node.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = skin.asphalt;
    ctx.fill();
  }

  // 차선과 중앙선. 교차로 안에서는 끊어야 하므로 그쪽 끝을 조금 잘라 그린다.
  // **갈림이 없는 이음매에서는 자르지 않는다** — 덮을 교차로가 없어 선만 끊긴다.
  for (const seg of net.segs) {
    const item = decoOf(seg);
    const cut = seg.width / 2 + 3;
    const head = trimAt(Net.node(net, seg.a), seg) ? cut : 0;
    const tail = trimAt(Net.node(net, seg.b), seg) ? cut : 0;
    for (const line of item.lines) {
      // **좁아지는 자리에서는 그 선도 함께 끊는다.** 바깥 차선을 끝까지 그으면
      // 좁아진 아스팔트 밖으로 삐져나가 길가에 선만 떠 있다.
      const style = line.kind === 'dash'
        ? { color: skin.dash, width: 0.9, dash: [7, 9], alpha: 0.75 }
        : { color: skin.middle, width: 1.4, alpha: 0.9 };
      strokeTrimmed(line.path,
        Math.max(head, fits(item.endA, item, line.off)),
        Math.max(tail, fits(item.endB, item, line.off)), style);
    }
  }
}

// 그 선이 보이기 시작하는 자리까지의 거리. 좁아지는 구간 안에서 반폭이 선의 오프셋을
// 넘어서는 지점이다.
function fits(end, item, off) {
  // 여유 3은 선 굵기가 아니라 토막을 없애려는 값이다. 딱 맞게 끊으면 좁아지는
  // 끝자락에 점선 한 조각이 남아 길가에 떠 있는 것처럼 보인다.
  if (!end || off + 3 <= end.half) return 0;
  const span = item.half - end.half;
  if (span <= 0) return 0;
  return end.len * unease(Math.min(1, (off + 3 - end.half) / span));
}

function fillBand(points, color) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

// 이 끝에서 선을 끊는가. 교차로에서는 끊는다 — 원 안까지 차선을 그으면 교차로가
// 격자무늬가 된다. **엇갈림이 없는 자리에서도 좁은 길이 넓은 길에 닿을 때는
// 끊는다**: 구간은 상대의 한가운데까지 그어져 있어, 끊지 않으면 곁길의 중앙선이
// 큰길의 차로를 가로질러 큰길 한복판까지 올라온다. 폭이 같은 자리(이음매)는
// 끊을 것이 없다.
function trimAt(node, seg) {
  if (!node) return false;
  if (Net.canControl(node)) return true;
  return node.radius > seg.width / 2 + 0.5;
}

// 양 끝을 잘라 그린다.
function strokeTrimmed(path, headTrim, tailTrim, style) {
  const from = Math.min(headTrim, path.total / 2 - 1);
  const to = path.total - Math.min(tailTrim, path.total / 2 - 1);
  if (to <= from) return;
  ctx.beginPath();
  const steps = Math.max(2, Math.ceil((to - from) / 4));
  for (let i = 0; i <= steps; i++) {
    const p = Geom.at(path, from + ((to - from) * i) / steps);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.save();
  ctx.globalAlpha = style.alpha == null ? 1 : style.alpha;
  ctx.strokeStyle = style.color;
  ctx.lineWidth = style.width;
  if (style.dash) ctx.setLineDash(style.dash);
  ctx.stroke();
  ctx.restore();
}

// 차로가 허락하는 이동을 도로 바닥에 그린다. 교차로에 닿기 조금 전, 차가 차로를
// 고르고 나서 볼 자리에 둔다.
function drawLaneMarks() {
  for (const seg of net.segs) {
    for (const lane of seg.lanes) {
      const node = Net.node(net, lane.to);
      // **엇갈림이 아니라 갈림을 본다.** 가로지르는 짝이 없어 교차로를 두지 않는
      // 자리에서도 갈 길이 여럿이면 어디로 갈 수 있는지는 적어 주어야 한다.
      if (!node || node.kind === 'gate' || node.segs.length < 3) continue;
      const back = Net.reach(node) + 16;
      if (lane.path.total < back + 22) continue;
      const at = Geom.at(lane.path, lane.path.total - back);
      const angle = Math.atan2(at.dy, at.dx);
      drawLaneGlyph(at.x, at.y, Math.atan2(at.dy, at.dx), lane.allow);
    }
  }
}

// 바닥 화살표. **한 차로에 하나의 자루에서 갈래를 뻗는다** — 허락하는 이동마다 화살표를
// 따로 그려 나란히 놓아 보았더니 폭 10짜리 차로에 셋이 겹쳐 긁힌 자국처럼 보였다.
// 실제 노면 표시도 자루 하나에 촉을 여럿 단다. 진행 방향이 +x가 되도록 돌려 놓고 그린다.
function drawLaneGlyph(x, y, angle, moves) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = skin.mark;
  ctx.fillStyle = skin.mark;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha = 0.9;

  const tip = (tx, ty, dir) => {
    const w = 2.6;
    ctx.beginPath();
    ctx.moveTo(tx + Math.cos(dir) * 4.2, ty + Math.sin(dir) * 4.2);
    ctx.lineTo(tx + Math.cos(dir + 2.4) * w, ty + Math.sin(dir + 2.4) * w);
    ctx.lineTo(tx + Math.cos(dir - 2.4) * w, ty + Math.sin(dir - 2.4) * w);
    ctx.closePath();
    ctx.fill();
  };

  // 자루. 갈래는 모두 이 끝에서 뻗는다.
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(0, 0);
  ctx.stroke();

  for (const move of moves) {
    if (move === 'through') {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(4, 0);
      ctx.stroke();
      tip(4, 0, 0);
    } else if (move === 'right' || move === 'left') {
      const s = move === 'right' ? 1 : -1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(3.4, 0, 3.4, s * 4.2);
      ctx.stroke();
      tip(3.4, s * 4.2, s * Math.PI / 2);
    } else {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(5, 0, 5, -3);
      ctx.quadraticCurveTo(5, -5.6, 1.6, -5.6);
      ctx.stroke();
      tip(1.6, -5.6, Math.PI);
    }
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

// 횡단보도. 길을 가로지르는 줄무늬다.
function drawCrossings() {
  for (const node of net.nodes) {
    if (!node.crossing) continue;
    for (const id of node.segs) {
      const seg = Net.segment(net, id);
      const line = Traffic.crossLine(net, node, seg);
      const along = { x: line.at.dx, y: line.at.dy };
      const side = Geom.right(along);
      const half = seg.width / 2;
      ctx.fillStyle = skin.zebra;
      ctx.globalAlpha = 0.85;
      for (let u = -half + 1.2; u < half - 1; u += 4.4) {
        const cx = line.at.x + side.x * u;
        const cy = line.at.y + side.y * u;
        ctx.beginPath();
        ctx.moveTo(cx - along.x * 3 - side.x * 1.1, cy - along.y * 3 - side.y * 1.1);
        ctx.lineTo(cx + along.x * 3 - side.x * 1.1, cy + along.y * 3 - side.y * 1.1);
        ctx.lineTo(cx + along.x * 3 + side.x * 1.1, cy + along.y * 3 + side.y * 1.1);
        ctx.lineTo(cx - along.x * 3 + side.x * 1.1, cy - along.y * 3 + side.y * 1.1);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }
}

function drawWalkers() {
  ctx.fillStyle = skin.walker;
  for (const walker of world.walkers) {
    const at = Traffic.walkerSpot(net, walker);
    ctx.beginPath();
    ctx.arc(at.x, at.y, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

// 고른 교차로나 길을 짚어 준다.
// **우리가 판 위에 얹는 표시는 배율을 거스른다.** 도로와 차는 맵의 일부라 줄이면
// 같이 줄어드는 것이 맞지만, 무엇을 골랐는지 짚어 주는 선까지 같이 줄면 멀리서 볼 때
// 사라진다. 화면에서 늘 같은 굵기로 남기려면 배율로 나눠 둔다.
const overlay = (px) => px / view.z;

function drawPick() {
  if (!picked) return;
  ctx.strokeStyle = skin.pick;
  ctx.lineWidth = overlay(2);
  ctx.setLineDash([overlay(4), overlay(3)]);
  if (picked.kind === 'node') {
    ctx.beginPath();
    ctx.arc(picked.node.x, picked.node.y, Net.reach(picked.node) + overlay(7), 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // **고른 차로를 짚는다.** 가운데선에 그어 두었더니 "이 도로"만 말하고 어느
    // 차로인지는 말하지 않아, 패널의 칩과 판이 이어지지 않았다. 차로 폭만큼 덮고
    // 그 위에 점선을 그으면 칩을 누를 때마다 판에서 불이 옮겨 붙는다.
    const lane = picked.seg.lanes[picked.lane] || picked.seg.lanes[0];
    ctx.save();
    ctx.globalAlpha = 0.28;
    trace(lane.path);
    ctx.lineWidth = Net.LANE_W;
    ctx.lineCap = 'butt';
    ctx.stroke();
    ctx.restore();
    trace(lane.path);
    ctx.lineWidth = overlay(2.2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

// 놓기를 기다리는 길과, 지금 끌고 있는 선. **차 위에 그린다** — 이것은 판 위의
// 길이 아니라 손이 그리는 중인 선이라, 차에 가려지면 어디로 긋고 있는지 보이지 않는다.
function drawDraft() {
  if (drag && drag.kind === 'line' && drag.moved && drag.from) {
    ctx.strokeStyle = skin.pick;
    ctx.lineWidth = overlay(2);
    ctx.setLineDash([overlay(6), overlay(5)]);
    ctx.beginPath();
    ctx.moveTo(drag.from.x, drag.from.y);
    ctx.lineTo(drag.cur.x, drag.cur.y);
    ctx.stroke();
    ctx.setLineDash([]);
    dot(drag.from.x, drag.from.y, overlay(4));
    if (drag.to) dot(drag.to.x, drag.to.y, overlay(5));
  }

  if (!draft || !draft.path) return;
  const ok = draft.able.ok;
  // 놓이면 어떤 폭인지 그대로 보여 준다. 실선으로 그으면 이미 놓인 길처럼 보인다.
  ctx.save();
  ctx.globalAlpha = 0.35;
  trace(draft.path);
  ctx.strokeStyle = ok ? skin.asphalt : skin.red;
  ctx.lineWidth = Net.LANE_W;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  trace(draft.path);
  ctx.strokeStyle = ok ? skin.pick : skin.red;
  ctx.lineWidth = overlay(1.8);
  ctx.setLineDash([overlay(6), overlay(5)]);
  ctx.stroke();
  ctx.setLineDash([]);

  // 1차로는 한 방향뿐이다. 어느 쪽으로 가는 길인지 촉으로 보인다.
  const tipAt = Geom.at(draft.path, Math.max(0, draft.path.total - overlay(6)));
  const tip = overlay(1);
  ctx.save();
  ctx.translate(tipAt.x, tipAt.y);
  ctx.rotate(Math.atan2(tipAt.dy, tipAt.dx));
  ctx.scale(tip, tip);
  ctx.fillStyle = ok ? skin.pick : skin.red;
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-3, 3.4);
  ctx.lineTo(-3, -3.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = ok ? skin.pick : skin.red;
  dot(draft.from.x, draft.from.y, overlay(4));
  dot(draft.to.x, draft.to.y, overlay(4));

  // 손잡이. **잡을 것이 있다는 게 보여야 굽힐 생각을 한다.**
  ctx.beginPath();
  ctx.arc(draft.handle.x, draft.handle.y, overlay(7), 0, Math.PI * 2);
  ctx.fillStyle = skin.ground;
  ctx.fill();
  ctx.strokeStyle = ok ? skin.pick : skin.red;
  ctx.lineWidth = overlay(2.4);
  ctx.stroke();
}

function dot(x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = skin.pick;
  ctx.fill();
}

// 교차로에 놓인 것. 회전교차로는 섬으로, 신호등은 갈래마다의 등으로 보인다.
function drawControls() {
  for (const node of net.nodes) {
    if (node.control === 'circle') drawIsland(node);
    else if (node.control === 'signal') drawSignal(node);
  }
}

function drawIsland(node) {
  const r = Net.islandRadius(node);
  ctx.beginPath();
  ctx.arc(node.x, node.y, r + 1.4, 0, Math.PI * 2);
  ctx.fillStyle = skin.kerb;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
  ctx.fillStyle = skin.island;
  ctx.fill();
}

function drawSignal(node) {
  const sig = world.signals.get(node.id);
  const phase = sig ? sig.phase : 0;
  const amber = sig ? sig.amber : false;
  const seen = new Set();
  for (const lane of node.in) {
    if (seen.has(lane.seg)) continue;
    seen.add(lane.seg);
    // 갈래마다 오른쪽 끝 차로 옆에 등을 하나 세운다. 실제로도 등은 오른쪽에 있다.
    const edge = node.in.filter((l) => l.seg === lane.seg)
      .reduce((best, l) => (l.rank < best.rank ? l : best));
    const at = Geom.at(edge.path, Math.max(0, edge.path.total - Net.reach(node) - 2));
    const side = Geom.right({ x: at.dx, y: at.dy });
    const mine = Net.phaseOf(node, edge);
    const lit = mine !== phase ? skin.red : (amber ? skin.amber : skin.green);

    // 정지선은 **그 갈래의 차로들만** 가로지른다. 길 전체를 그으면 마주 오는 차로까지
    // 덮어 어느 쪽이 서는 선인지 알 수 없다.
    const seg = Net.segment(net, lane.seg);
    const group = seg.lanes.filter((l) => l.to === node.id).length;
    const half = Net.LANE_W / 2;
    const span = group * Net.LANE_W - half;
    ctx.beginPath();
    ctx.moveTo(at.x + side.x * half, at.y + side.y * half);
    ctx.lineTo(at.x - side.x * span, at.y - side.y * span);
    ctx.strokeStyle = skin.stop;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.8;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 등은 길 밖 갓길에 세운다. 오른쪽 끝 차로에서 길 가장자리까지의 거리에 조금 더.
    const out = seg.width / 2 - Math.abs(edge.offset) + 4;
    ctx.beginPath();
    ctx.arc(at.x + side.x * out, at.y + side.y * out, 2.8, 0, Math.PI * 2);
    ctx.fillStyle = lit;
    ctx.fill();
  }
}

// 관문. 도시 밖으로 이어지는 입구라 길을 가로지르는 턱으로 표시한다.
function drawGates() {
  for (const node of net.nodes) {
    if (node.kind !== 'gate') continue;
    const seg = Net.segment(net, node.segs[0]);
    if (!seg) continue;
    const towardEnd = seg.b === node.id;
    const p = Geom.at(seg.center, towardEnd ? seg.center.total : 0);
    const n = Geom.right({ x: p.dx, y: p.dy });
    const half = seg.width / 2 + 2;
    ctx.beginPath();
    ctx.moveTo(p.x - n.x * half, p.y - n.y * half);
    ctx.lineTo(p.x + n.x * half, p.y + n.y * half);
    ctx.strokeStyle = skin.gate;
    ctx.lineWidth = 3;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function bodyColor(v) {
  if (v.kind.id === 'taxi') return skin.taxi;
  if (v.kind.id === 'bus') return skin.bus;
  if (v.kind.id === 'truck') return skin.truck;
  if (v.kind.id === 'moto') return skin.moto;
  return skin.body[v.id % skin.body.length];
}

function roundRect(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawVehicles() {
  for (const v of world.vehicles) {
    const at = Traffic.place(v);
    const len = v.kind.len;
    const wide = v.kind.w;
    ctx.save();
    ctx.translate(at.x, at.y);
    ctx.rotate(Math.atan2(at.dy, at.dx));

    // 자리는 앞머리다. 몸통은 그 뒤로 그린다.
    ctx.fillStyle = bodyColor(v);
    roundRect(-len, -wide / 2, len, wide, v.kind.id === 'moto' ? 1.4 : 2);
    ctx.fill();

    // 앞 유리. 어느 쪽이 앞인지 보이면 차가 도는 모습이 읽힌다.
    if (v.kind.id !== 'moto') {
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = skin.ground;
      const cabin = v.kind.id === 'bus' || v.kind.id === 'truck' ? len * 0.2 : len * 0.26;
      roundRect(-cabin - 1, -wide / 2 + 0.9, cabin, wide - 1.8, 1);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}

// 멀리서 볼 때는 바닥 화살표와 횡단보도 줄무늬를 그리지 않는다. 한 칸이 몇 픽셀인
// 배율에서 그것들은 읽히는 그림이 아니라 지저분한 점이 된다.
const DETAIL_ZOOM = 0.5;

function draw() {
  const dpr = window.devicePixelRatio || 1;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // **도시 바깥은 바탕색이다.** 판이 맵보다 클 수 있으므로 땅을 맵 크기만큼만 칠해
  // 어디까지가 도시인지 보이게 한다.
  ctx.fillStyle = skin.outside;
  ctx.fillRect(0, 0, el.canvas.width, el.canvas.height);

  const k = view.z * dpr;
  ctx.setTransform(k, 0, 0, k, -view.x * k, -view.y * k);
  ctx.fillStyle = skin.ground;
  ctx.fillRect(0, 0, net.world.w, net.world.h);

  // **땅에 놓인 것은 도시 안으로 잘라 그린다.** 강은 가장자리에서 끊긴 것처럼 보이지
  // 않게 판 밖으로 조금 내밀어 두는데, 자르지 않으면 그 자락이 도시 바깥 바탕 위에
  // 뜬다.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, net.world.w, net.world.h);
  ctx.clip();
  drawWater();
  drawBuildings();
  ctx.restore();

  drawRoads();
  if (view.z >= DETAIL_ZOOM) {
    drawLaneMarks();
    drawCrossings();
  }
  drawControls();
  drawGates();
  drawVehicles();
  drawWalkers();
  // **산은 길과 차 위에 그린다.** 산을 지나는 길은 터널이고, 터널에 든 차는 보이지
  // 않는 것이 맞다 — 따로 가리는 처리를 두지 않아도 산이 덮어 주면 그대로 터널이다.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, net.world.w, net.world.h);
  ctx.clip();
  drawHills();
  ctx.restore();

  drawQuest();
  drawPick();
  drawDraft();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// 미션. **큰 판에서 차 한 대를 찾는 일이라 표시가 절반이다.** 차에 테두리를 두르고,
// 닿아야 할 관문에 고리를 그리고, 차가 화면 밖이면 가장자리에서 그쪽을 가리킨다.
function drawQuest() {
  const m = game && game.active;
  if (!m) return;
  ctx.strokeStyle = skin.quest;

  // 닿아야 할 관문.
  const goal = Net.node(net, m.to);
  if (goal) {
    const beat = 1 + Math.sin(game.clock * 4) * 0.12;
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, overlay(13) * beat, 0, Math.PI * 2);
    ctx.lineWidth = overlay(2.4);
    ctx.stroke();
  }

  const at = Traffic.place(m.car);
  // 차. 몸통 뒤까지 감싸야 어느 것인지 보인다.
  ctx.beginPath();
  ctx.arc(at.x - at.dx * m.car.kind.len / 2, at.y - at.dy * m.car.kind.len / 2,
    m.car.kind.len * 0.7 + overlay(4), 0, Math.PI * 2);
  ctx.lineWidth = overlay(2.4);
  ctx.stroke();

  // 화면 밖이면 가장자리에서 가리킨다.
  const px = (at.x - view.x) * view.z;
  const py = (at.y - view.y) * view.z;
  // 겹에 가린 띠 안쪽으로 붙인다. 화면 끝에 붙이면 화살표가 머리글 밑에 깔린다.
  const pad = 18;
  const top = pad + box.top;
  const bottom = box.h - pad - box.bottom;
  if (px >= pad && px <= box.w - pad && py >= top && py <= bottom) return;
  const cx = Math.max(pad, Math.min(box.w - pad, px));
  const cy = Math.max(top, Math.min(bottom, py));
  const angle = Math.atan2(py - cy, px - cx);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const dpr = window.devicePixelRatio || 1;
  ctx.translate(cx * dpr, cy * dpr);
  ctx.rotate(angle);
  ctx.scale(dpr, dpr);
  ctx.fillStyle = skin.quest;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-5, 6);
  ctx.lineTo(-5, -6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// --- 시계 ---

let follow = false;   // 미션 차를 화면 가운데에 붙들고 다니는가

function frame(now) {
  const dt = last ? Math.min(0.25, (now - last) / 1000) : 0;
  last = now;
  // 도움말이 판을 가리는 동안은 멈춘다. 배달이 늦으면 게임이 끝나므로 읽는 사이에 질 수 있다.
  if (running && !helpSheet.isOpen() && dt > 0 && !game.over) {
    const span = dt * rate;
    // **도시가 먼저 자라고 그다음에 차가 움직인다.** 자라는 쪽이 통행량을 정하므로
    // 순서가 바뀌면 한 걸음 묵은 값으로 차를 넣게 된다.
    Grow.step(world, grow, span);
    Traffic.step(world, span);
    const was = game.over;
    Mission.step(world, game, span);
    if (game.over && !was) endGame();
  }
  if (follow && game.active) lookAt(game.active.car);
  draw();
  paintStats();
  paintMission();
  requestAnimationFrame(frame);
}

// 미션 차를 화면 가운데에 둔다.
function lookAt(car) {
  const at = Traffic.place(car);
  view.x = at.x - box.w / view.z / 2;
  view.y = at.y - (box.h + box.top - box.bottom) / (2 * view.z);
  clampView();
}

function endGame() {
  Sound.play('clear');
  el.resultTitle.textContent = t('road.overTitle');
  el.resultNote.textContent = t('road.overNote', {
    n: game.over.done, money: Math.round(world.money),
  });
  el.result.hidden = false;
}

const clock = (secs) => {
  const s = Math.max(0, Math.ceil(secs));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function paintMission() {
  const m = game.active;
  // 미션 줄이 들고 나면 위쪽 겹의 높이가 바뀐다. **바뀐 순간에만 다시 잰다** —
  // 프레임마다 재면 배치가 프레임마다 흔들린다.
  const show = !!(m || game.last);
  if (el.mission.hidden === show) { el.mission.hidden = !show; layout(); }
  if (!show) return;
  if (m) {
    el.missionTime.textContent = clock(m.left);
    el.missionWhat.textContent = t('road.missionOn');
    el.missionFind.hidden = false;
    // 남은 시간이 얼마 없으면 붉게. 숫자만으로는 눈에 들어오지 않는다.
    el.mission.classList.toggle('hurry', m.left < m.limit * 0.25);
    el.mission.classList.remove('good');
    return;
  }
  el.missionFind.hidden = true;
  el.mission.classList.remove('hurry');
  el.mission.classList.toggle('good', game.last.kind === 'done');
  if (game.last.kind === 'done') {
    el.missionTime.textContent = `+${game.last.reward}`;
    el.missionWhat.textContent = t('road.missionDone');
  } else {
    el.missionTime.textContent = '';
    el.missionWhat.textContent = t('road.missionLost');
  }
}

function paintStats() {
  const s = Traffic.stats(world);
  el.count.textContent = String(s.total);
  el.speed.textContent = String(Math.round(s.speed));
  el.gone.textContent = String(s.arrived);
  el.money.textContent = String(s.money);
  // 돈은 차가 빠져나갈 때마다 늘어난다. 패널을 열어 둔 채로 값이 찰 수 있으므로
  // 공사 단추의 열고 닫힘만 프레임마다 맞춰 준다.
  if (picked && picked.kind === 'seg') {
    const add = el.panel.querySelector('[data-add]');
    if (add) add.disabled = !canAdd(picked.seg);
  }
  // **초안을 프레임마다 다시 재지 않는다.** 값을 매기려면 길이 지나는 땅을 훑어야
  // 하는데, 바뀌는 것은 돈뿐이므로 살 수 있는지만 본다.
  if (draft && draft.able.why === 'money' && world.money >= draft.able.cost) refreshDraft();
}

// --- 고르기와 패널 ---

// 판 위의 자리를 맵 좌표로 옮긴다. 캔버스는 기기 픽셀로 그리지만 손가락은 CSS
// 픽셀로 온다.
function spotOf(event) {
  const rect = el.canvas.getBoundingClientRect();
  return {
    x: view.x + (event.clientX - rect.left) / view.z,
    y: view.y + (event.clientY - rect.top) / view.z,
  };
}

// 손가락 굵기만큼의 여유. **화면의 픽셀로 재서 맵 단위로 바꾼다** — 맵 단위로 고정해
// 두면 줄여 놓았을 때 손가락 밑의 몇 픽셀이 맵에서는 백 단위가 되어 온 도시를 집는다.
const GRAB_PX = 14;
const grab = () => GRAB_PX / view.z;

function junctionAt(spot) {
  let best = null;
  for (const node of net.nodes) {
    if (!Net.canControl(node)) continue;
    const d = Math.hypot(node.x - spot.x, node.y - spot.y);
    if (d > Net.reach(node) + grab()) continue;
    if (!best || d < best.d) best = { node, d };
  }
  return best && best.node;
}

// 꺾은선 위에서 점에 가장 가까운 자리. **거리만이 아니라 "그 길의 어디쯤"까지**
// 돌려준다 — 새 길은 아무 데서나 뻗어 나가므로 누른 자리를 길 위의 거리로 알아야
// 그 자리에서 길을 가를 수 있다.
function nearestOn(path, spot) {
  let best = { d: Infinity, s: 0 };
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1];
    const b = path.points[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    let t = len2 ? ((spot.x - a.x) * dx + (spot.y - a.y) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(spot.x - (a.x + dx * t), spot.y - (a.y + dy * t));
    if (d < best.d) best = { d, s: path.cum[i - 1] + Math.sqrt(len2) * t };
  }
  return best;
}

function roadAt(spot) {
  let best = null;
  for (const seg of net.segs) {
    const hit = nearestOn(seg.center, spot);
    if (hit.d > seg.width / 2 + grab() * 0.7) continue;
    if (!best || hit.d < best.d) best = { seg, d: hit.d, s: hit.s };
  }
  return best;
}

// 누른 자리가 무엇인가. 고르는 것도 길을 뻗는 것도 이 하나를 쓴다 — 짚어 주는 자리와
// 길이 붙는 자리가 갈리면 손가락이 짚은 곳과 다른 데서 길이 나간다.
// 판 가장자리. **여기에 길을 대면 도시 밖으로 빠지는 관문이 새로 난다.** 고르기에는
// 쓰지 않고 길을 놓는 끌기에서만 본다 — 빈 땅을 끄는 것은 둘러보기이기 때문이다.
function edgeAt(spot) {
  const at = Net.edgeSpot(net, spot.x, spot.y);
  return at && { kind: 'edge', edge: { x: spot.x, y: spot.y }, x: at.x, y: at.y };
}

function anchorAt(spot) {
  const hit = roadAt(spot);
  const node = junctionAt(spot);

  // **길의 가운데를 짚었으면 교차로가 아니라 길이다.** 교차로를 손가락 굵기만큼
  // 넉넉히 잡다 보니 **짧은 구간은 통째로 교차로에 먹혀 고를 수가 없었다** — 길을
  // 가르면 그런 토막이 생기고, 처음 판에도 길이 66짜리 구간이 그랬다. 교차로에 닿는
  // 구간은 그 자리의 비율이 0이나 1 언저리이므로, **가운데 절반을 짚은 것은 언제나
  // 길이다.** 반지름을 줄이는 길도 있지만 그러면 폰에서 교차로를 짚기 어려워진다.
  const middle = hit && hit.s > hit.seg.length * 0.25 && hit.s < hit.seg.length * 0.75;
  if (node && !middle) return { kind: 'node', node, x: node.x, y: node.y };
  if (!hit) return node ? { kind: 'node', node, x: node.x, y: node.y } : null;
  const at = Geom.at(hit.seg.center, hit.s);
  return { kind: 'seg', seg: hit.seg, s: hit.s, lane: 0, x: at.x, y: at.y };
}

// traffic에 넘기는 말. 화면은 구간 객체를 들고 있지만 규칙 쪽은 id로 받는다.
function spotArg(a) {
  if (a.kind === 'edge') return { edge: a.edge };
  return a.kind === 'node' ? { node: a.node.id } : { seg: a.seg.id, s: a.s };
}

// --- 손가락 ---

// **click을 쓰지 않는다.** 판은 끌어서 길을 놓는 자리라 `touch-action: none`이고,
// 그 자리에서는 `shared/base.js`가 touchend를 취소해 click이 나지 않는다.
// 고르기는 "거의 움직이지 않은 손가락"으로 가른다.
const DRAG_SLOP = 7;   // 화면 픽셀. 이보다 덜 움직였으면 끈 것이 아니라 누른 것이다

// 판 위에 올라와 있는 손가락들. **둘이 되는 순간 집기로 넘어간다** — 한 손가락으로
// 하던 것은 그 자리에서 놓아 준다. 손가락 좌표를 우리가 읽는 것이라 브라우저의
// 확대와는 상관이 없고, `shared/base.js`가 막아 둔 것도 그대로다.
const pointers = new Map();
let pinch = null;

function pinchPair() {
  const [a, b] = [...pointers.values()];
  if (!a || !b) return null;
  const d = Math.hypot(a.x - b.x, a.y - b.y);
  return d > 0 ? { d, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
}

el.canvas.addEventListener('pointerdown', (event) => {
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size >= 2) {
    const at = pinchPair();
    drag = null;
    if (at) pinch = { d0: at.d, z0: view.z, hold: spotOf({ clientX: at.x, clientY: at.y }) };
    return;
  }
  if (pinch) return;

  const spot = spotOf(event);
  el.canvas.setPointerCapture(event.pointerId);

  // 놓기를 기다리는 길이 있으면 손잡이만 받는다. 그래야 굽히다가 딴 데를 눌러
  // 하던 것이 날아가지 않는다. 나머지 자리는 둘러보기다.
  if (draft) {
    const near = Math.hypot(draft.handle.x - spot.x, draft.handle.y - spot.y);
    drag = near < grab() * 1.3 ? { kind: 'handle' } : panDrag(event);
    return;
  }

  // **길을 짚었으면 길을 놓는 끌기, 빈 땅을 짚었으면 둘러보는 끌기다.** 맵이 화면보다
  // 크니 옮겨 보는 일이 잦은데, 길 위에서만 끌 수 있게 하면 빈 곳이 대부분인 이
  // 판에서 옮길 방법이 없다.
  const from = anchorAt(spot);
  drag = from
    ? { kind: 'line', from, start: spot, cur: spot, moved: false }
    : panDrag(event);
});

function panDrag(event) {
  return { kind: 'pan', sx: event.clientX, sy: event.clientY, vx: view.x, vy: view.y };
}

el.canvas.addEventListener('pointermove', (event) => {
  if (pointers.has(event.pointerId)) {
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  // 집는 동안에는 **처음 잡은 땅이 두 손가락 가운데에 붙어 다닌다.** 그래서 벌리고
  // 오므리는 것만이 아니라 두 손가락을 함께 옮기는 것으로도 판이 따라온다.
  if (pinch) {
    const at = pinchPair();
    if (at) zoomAt(pinch.z0 * (at.d / pinch.d0), at.x, at.y, pinch.hold);
    return;
  }
  if (!drag) return;

  if (drag.kind === 'pan') {
    // 손으로 판을 옮기면 따라가기를 놓는다. 끌자마자 도로 끌려가면 옮길 수가 없다.
    follow = false;
    el.missionFind.setAttribute('aria-pressed', 'false');
    view.x = drag.vx - (event.clientX - drag.sx) / view.z;
    view.y = drag.vy - (event.clientY - drag.sy) / view.z;
    clampView();
    return;
  }

  const spot = spotOf(event);
  if (drag.kind === 'handle') {
    draft.handle = spot;
    refreshDraft();
    return;
  }
  drag.cur = spot;
  const moved = Math.hypot(spot.x - drag.start.x, spot.y - drag.start.y) * view.z;
  if (moved > DRAG_SLOP) drag.moved = true;
  if (drag.moved) drag.to = anchorAt(spot) || edgeAt(spot);
});

function endPointer(event) {
  pointers.delete(event.pointerId);
  // 집기가 끝나면 남은 손가락으로 무엇을 고르지 않는다. 벌리던 손을 하나씩 떼는
  // 것뿐인데 그것이 고르기가 되면 판이 손 밑에서 바뀐다.
  if (pinch) {
    if (pointers.size < 2) pinch = null;
    drag = null;
    return null;
  }
  const it = drag;
  drag = null;
  return it;
}

el.canvas.addEventListener('pointerup', (event) => {
  const it = endPointer(event);
  if (!it) return;
  if (it.kind === 'pan') return;
  if (it.kind === 'handle') { Sound.play('place'); return; }

  // 거의 움직이지 않았으면 고르기다.
  if (!it.moved) {
    picked = it.from;
    Sound.play(picked ? 'pick' : 'clear');
    paintPanel();
    return;
  }
  const to = it.to || edgeAt(spotOf(event));
  if (!it.from || !to) { Sound.play('clear'); return; }
  startDraft(it.from, to);
});

el.canvas.addEventListener('pointercancel', endPointer);

// 휠·트랙패드. **지수로 먹인다** — 배율은 곱으로 움직여야 같은 손짓이 어느 배율에서나
// 같은 만큼 바꾼다. deltaMode는 기기마다 픽셀·줄·쪽으로 달라 픽셀로 맞춘 뒤 넣는다.
const WHEEL_RATE = 0.0016;

el.canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  const step = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
  zoomAt(view.z * Math.exp(-event.deltaY * step * WHEEL_RATE), event.clientX, event.clientY);
}, { passive: false });

// --- 새 길 ---

function startDraft(from, to) {
  const handle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
  const able = Traffic.canBuild(world, spotArg(from), spotArg(to), handle);
  // 같은 길의 두 자리나 같은 점끼리는 굽혀도 놓을 수 없다. 값을 보여 줄 것도 없다.
  if (!able.ok && (able.why === 'same' || able.why === 'spot' || able.why === 'gate')) {
    Sound.play('clear');
    return;
  }
  picked = null;
  draft = { from, to, handle };
  refreshDraft();
  Sound.play('pick');
}

// 손잡이를 옮길 때마다 곡선과 값을 다시 잰다. **그리는 쪽과 값을 매기는 쪽이 같은
// 곡선을 본다** — `Net.draftPath`가 그 하나다.
function refreshDraft() {
  draft.able = Traffic.canBuild(world, spotArg(draft.from), spotArg(draft.to), draft.handle);
  draft.path = Net.draftPath(net, spotArg(draft.from), spotArg(draft.to), draft.handle);
  paintPanel();
}

// --- 패널 ---

function chip(attr, value, label, on, extra) {
  return `<button class="chip${extra || ''}" type="button" ${attr}="${value}"`
    + ` aria-pressed="${on}">${label}</button>`;
}

function junctionPanel(node) {
  const rows = [];
  rows.push(`<p class="panel-title">${t('road.junction')}</p>`);
  rows.push('<div class="chips">'
    + Net.CONTROLS.map((mode) => chip('data-control', mode, t(CONTROL_KEY[mode]), node.control === mode)).join('')
    + '</div>');

  if (node.control === 'signal') {
    rows.push('<div class="chips">'
      + chip('data-plan', 'paired', t('road.phase2'), node.plan === 'paired')
      + chip('data-plan', 'split', t('road.phaseN', { n: node.segs.length }), node.plan === 'split')
      + '</div>');
  }

  rows.push(`<div class="chips">${chip('data-cross', 'toggle', t('road.crosswalk'), node.crossing)}</div>`);
  return rows.join('');
}

function roadPanel(seg, index) {
  const lane = seg.lanes[index] || seg.lanes[0];
  const rows = [];
  rows.push(`<p class="panel-title">${t('road.lanesOf', { n: seg.lanes.length })}</p>`);

  rows.push(laneStrip(seg, lane));

  rows.push('<div class="chips">' + Net.MOVES.map((move) => chip(
    'data-move', move, `<span data-road-icon="${move}"></span>`,
    lane.allow.indexOf(move) >= 0, ' icon',
  )).join('') + '</div>');

  // 방향 바꾸기는 선만 다시 긋는 일이라 값이 없고, 차로를 늘리는 것은 공사라 값이 있다.
  const cost = Traffic.laneCost(seg);
  rows.push('<div class="chips">'
    + `<button class="chip" type="button" data-flip="1">${t('road.flip')}</button>`
    + `<button class="chip" type="button" data-add="1"${canAdd(seg) ? '' : ' disabled'}>`
    + `${t('road.addLane')}<b class="cost">${cost}</b></button>`
    + '</div>');

  // **왜 못 늘리는지 적는다.** 흐려진 단추만으로는 차로가 다 찬 것인지 돈이 모자란
  // 것인지 알 수 없어, 고장 난 것처럼 보인다.
  if (!canAdd(seg)) {
    const full = seg.lanes.length >= Net.MAX_LANES;
    const why = full ? t('road.laneFull', { n: Net.MAX_LANES }) : t('road.tooDear');
    rows.push(`<p class="panel-note dim">${why}</p>`);
  }
  return rows.join('');
}

// 방금 늘어나거나 방금 넘어온 차로. **차로는 손볼 때마다 다시 정렬되므로 번호를
// 그대로 두면 다음에 누를 때 엉뚱한 방향이 넓어진다** — 넷씩 마주 보던 길을 네 번
// 넓혔더니 한쪽만 여섯이 되었다. 그 차로는 제 방향 무리에서 순위가 가장 높은
// 것이다(`network.js`의 `reshape`에서 짝이 없어 기본값을 받는 자리가 거기다).
function freshLane(seg, dir) {
  const group = seg.lanes.filter((l) => l.dir === dir);
  if (!group.length) return 0;
  return seg.lanes.indexOf(group.reduce((best, l) => (l.rank > best.rank ? l : best)));
}

// **차로 고르개는 도로의 단면이다.** 버튼 넷을 나란히 늘어놓던 때는 어느 칩이 어느
// 차로인지 알 길이 없었다 — 생김새가 같고, 판과 이어 주는 단서가 없고, 도로가 세로로
// 뻗어 있으면 "왼쪽 칩이 왼쪽 차로"라는 짐작조차 통하지 않았다.
//
// 그래서 셋을 한꺼번에 고쳤다.
// - **붙여서 한 덩어리로 두고 사이에 선을 긋는다.** 마주 보는 무리 사이에는 중앙선,
//   같은 방향 사이에는 차선이다. 판에 그려진 것과 같은 그림이라 2:2인지 3:1인지가
//   한눈에 읽힌다(선의 종류는 `Net.boundaries`가 정한다 — 화면이 정할 일이 아니다).
// - **줄의 방향을 화면 속 도로에 맞춘다.** 단면은 길의 폭을 가로지르는 것이므로,
//   세로로 뻗은 길은 칩이 가로로 눕고 가로로 뻗은 길은 세로로 쌓인다.
// - **차례도 화면에 맞춘다.** 왼쪽 칩이 화면에서 왼쪽 차로여야 한다.
function laneStrip(seg, picked) {
  const a = Net.node(net, seg.a);
  const b = Net.node(net, seg.b);
  const d = { x: b.x - a.x, y: b.y - a.y };
  // 길이 세로로 뻗으면 폭은 가로다 — 그때 칩이 가로로 눕는다.
  const across = Math.abs(d.y) > Math.abs(d.x);
  // 차로는 오프셋이 커질수록 진행 방향의 오른쪽에 있다. 그 오른쪽이 화면에서
  // 어느 쪽인지가 차례를 정한다(화면 좌표에서 (dx,dy)의 오른쪽은 (-dy,dx)).
  const step = across ? -d.y : d.x;
  const flip = step < 0;

  const cells = seg.lanes.map((lane, i) => {
    // 화살표는 그 차로가 화면에서 가는 쪽을 가리킨다. 아이콘은 위를 향해 그려져
    // 있으므로 진행 방향의 각에 90도를 더한다.
    // **화살표 하나하나를 돌린다. 묶음째 돌리지 않는다.** 묶음을 돌리면 나란히 놓인
    // 화살표 셋이 세로로 서서, 칸이 낮은 줄(가로로 뻗은 길)에서는 칸 밖으로 삐져
    // 나간다. 하나씩 돌리면 놓인 자리는 그대로고 가리키는 쪽만 바뀐다.
    const turn = Math.round((Math.atan2(d.y * lane.dir, d.x * lane.dir) * 180) / Math.PI + 90);
    const arrows = lane.allow
      .map((m) => `<span data-road-icon="${m}" style="transform:rotate(${turn}deg)"></span>`)
      .join('');
    return `<button class="lane-cell" type="button" data-lane="${i}"`
      + ` aria-pressed="${lane === picked}"><span class="lane-arrows">${arrows}</span></button>`;
  });
  const lines = Net.boundaries(seg).map((line) => `<i class="lane-line ${line.kind}"></i>`);

  const out = [];
  for (let i = 0; i < cells.length; i++) {
    if (i) out.push(lines[i - 1]);
    out.push(cells[i]);
  }
  if (flip) out.reverse();
  return `<div class="strip ${across ? 'across' : 'down'}">${out.join('')}</div>`;
}

function canAdd(seg) {
  return seg.lanes.length < Net.MAX_LANES && world.money >= Traffic.laneCost(seg);
}

// 놓기를 기다리는 길. **값을 보여 주고 확정할지 물어본다** — 돈이 드는 일이라
// 손가락을 떼는 순간 지어 버리면 잘못 그은 선을 되돌릴 길이 없다.
const DRAFT_WHY = {
  short: 'road.tooShort', money: 'road.tooDear', building: 'road.onBuilding',
};

function draftPanel() {
  const able = draft.able;
  const rows = [`<p class="panel-title">${t('road.newRoad')}</p>`];
  const hint = draft.to.kind === 'edge' || draft.from.kind === 'edge' ? 'road.toEdge' : 'road.draftHint';
  rows.push(`<p class="panel-note">${t(able.ok ? hint : (DRAFT_WHY[able.why] || 'road.tooDear'))}</p>`);

  // **값이 왜 비싼지 적어 준다.** 산을 돌아갈지 뚫을지를 고르려면 뚫는 값이 얼마나
  // 얹혔는지 보여야 한다.
  const span = able.span;
  if (span && (span.tunnel > 1 || span.bridge > 1)) {
    const parts = [];
    if (span.tunnel > 1) {
      parts.push(t('road.tunnelBit', { n: Math.round(span.tunnel * Traffic.TUNNEL_COST) }));
    }
    if (span.bridge > 1) {
      parts.push(t('road.bridgeBit', { n: Math.round(span.bridge * Traffic.BRIDGE_COST) }));
    }
    rows.push(`<p class="panel-note dim">${parts.join(t('road.join'))}</p>`);
  }
  rows.push('<div class="chips">'
    + `<button class="chip go" type="button" data-build="1"${able.ok ? '' : ' disabled'}>`
    + `${t('road.build')}<b class="cost">${able.cost}</b></button>`
    + `<button class="chip" type="button" data-cancel="1">${t('road.cancel')}</button>`
    + '</div>');
  return rows.join('');
}

function paintPanel() {
  if (!draft && !picked) {
    el.panel.hidden = true;
    return;
  }
  el.panel.hidden = false;
  if (draft) el.panelBody.innerHTML = draftPanel();
  else {
    el.panelBody.innerHTML = picked.kind === 'node'
      ? junctionPanel(picked.node)
      : roadPanel(picked.seg, picked.lane);
  }
  window.RoadIcons.paint(el.panelBody);
}

const CONTROL_KEY = { none: 'road.ctrlNone', signal: 'road.ctrlSignal', circle: 'road.ctrlCircle' };

el.panel.addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const d = button.dataset;

  if (draft) {
    if (d.build) {
      const made = Traffic.buildRoad(world, spotArg(draft.from), spotArg(draft.to), draft.handle);
      // 굽히다 보면 양 끝이 같은 점으로 접히는 자리가 있다. 그때는 아무것도 짓지
      // 않고 그리던 것을 남겨 둔다 — 여기서 지우면 다시 그어야 한다.
      if (!made.ok) { Sound.play('clear'); return; }
      draft = null;
      buildDeco();
      // 놓자마자 그 길을 고른 상태로 둔다. 1차로라 차로부터 늘리게 되는 일이 많다.
      picked = { kind: 'seg', seg: made.seg, lane: 0 };
    } else if (d.cancel || d.close != null) {
      draft = null;
    } else return;
    Sound.play(d.build ? 'place' : 'clear');
    paintPanel();
    return;
  }

  if (!picked) return;

  if (d.control) Net.setControl(net, picked.node.id, d.control);
  else if (d.plan) Net.setPlan(net, picked.node.id, d.plan);
  else if (d.cross) Net.setCrossing(net, picked.node.id, !picked.node.crossing);
  else if (d.lane) picked.lane = Number(d.lane);
  else if (d.flip) {
    const dir = picked.seg.lanes[picked.lane].dir;
    Traffic.flipLane(world, picked.seg, picked.lane);
    buildDeco();
    picked.lane = freshLane(picked.seg, -dir);
  } else if (d.add) {
    const dir = picked.seg.lanes[picked.lane].dir;
    if (!Traffic.buyLane(world, picked.seg, dir).ok) return;
    buildDeco();
    picked.lane = freshLane(picked.seg, dir);
  }
  else if (d.move) {
    const lane = picked.seg.lanes[picked.lane];
    const next = lane.allow.indexOf(d.move) >= 0
      ? lane.allow.filter((m) => m !== d.move)
      : lane.allow.concat([d.move]);
    Net.setAllow(lane, next, net);
  } else if (d.close != null) {
    picked = null;
  }


  Sound.play('place');
  paintPanel();
});

// --- 배선 ---

el.play.addEventListener('click', () => {
  running = !running;
  el.play.setAttribute('aria-pressed', String(running));
  el.play.querySelector('.play-label').textContent = t(running ? 'road.pause' : 'road.play');
  Sound.play('click');
});

el.rates.addEventListener('click', (event) => {
  const button = event.target.closest('[data-rate]');
  if (!button) return;
  rate = Number(button.dataset.rate);
  for (const other of el.rates.querySelectorAll('[data-rate]')) {
    other.setAttribute('aria-pressed', String(Number(other.dataset.rate) === rate));
  }
  Sound.play('click');
});

// **보기는 따라가기다.** 한 번 눌러 찾아 놓아도 차가 곧 화면 밖으로 나가므로,
// 다시 누를 때까지 붙들고 다닌다. **처음 누를 때는 배율도 끌어올린다** — 도시 전체를
// 보고 있으면 차가 이미 화면 안에 있어 가운데로 옮겨도 아무 일도 일어나지 않는다.
const FOLLOW_ZOOM = 0.85;

el.missionFind.addEventListener('click', () => {
  follow = !follow;
  el.missionFind.setAttribute('aria-pressed', String(follow));
  if (follow && game.active) {
    view.z = Math.max(view.z, clamp(FOLLOW_ZOOM, fitZoom(), ZOOM_MAX));
    lookAt(game.active.car);
  }
  Sound.play('click');
});

el.resultAgain.addEventListener('click', () => {
  Sound.play('click');
  fresh();
});

el.fresh.addEventListener('click', () => {
  Sound.play('click');
  fresh();
});

const helpSheet = window.SharedSheet.bind({ sheet: el.help, opener: el.helpOpen, closer: el.helpClose });

function bindSoundToggle(node, key, apply) {
  node.setAttribute('aria-pressed', String(Sound.prefs[key]));
  node.addEventListener('click', () => {
    const on = !Sound.prefs[key];
    node.setAttribute('aria-pressed', String(on));
    apply(on);
    Sound.play('click');
  });
}

bindSoundToggle(el.toggleBgm, 'bgm', (on) => Sound.setBgm(on));
bindSoundToggle(el.toggleSfx, 'sfx', (on) => Sound.setSfx(on));

window.addEventListener('resize', layout);
if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', readSkin);

// 화면 밖에서 판을 들여다볼 수 있게 한 줄 열어 둔다. 헤드리스 브라우저로 눌러 보고
// 재 보는 데 쓴다.
// 브라우저에서 확인할 때 판 안을 들여다보는 통로. node 테스트가 닿지 않는 것은
// 손가락 조작뿐이라, 헤드리스 브라우저에서 이것으로 상태를 읽는다.
window.__draft = () => draft;
window.__picked = () => picked;
window.__view = () => view;
window.__game = () => game;
window.__grow = () => grow;
window.__redeco = buildDeco;
window.__net = null;

readSkin();
fresh();
requestAnimationFrame(frame);

})();
