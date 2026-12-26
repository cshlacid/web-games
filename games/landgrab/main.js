'use strict';

(function () {

const L = window.LandLogic;
const $ = (id) => document.getElementById(id);
const KEY = 'web-games.landgrab.trial';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const saved = (() => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
})();
// 사진은 뜨개질 퍼즐의 히든 것을 그대로 부른다. 옮겨 담으면 같은 파일이 두 벌이 된다.
const PHOTOS = document.body.dataset.photos;
// 새 적은 처음 나오는 판에서 한 번 알려 준다.
const TIPS = {
  any: '화면 아무 데나 대고 미세요. 땅 끝에서는 멈추고, 그쪽으로 더 밀면 선을 긋습니다.',
  1: '두 적 사이를 가르면 좁은 쪽이 내 땅이 되고, 거기 갇힌 적은 잡힙니다.',
  2: '노란 적은 경계선을 따라 돕니다. 다가오면 빈 땅으로 선을 그어 비키세요.',
  3: '붉은 적은 선을 긋는 동안 쫓아옵니다. 짧게 자르세요.',
};
const settings = {
  speed: L.SPEEDS[saved.speed] ? saved.speed : 'normal',
  stage: L.STAGES[saved.stage] ? saved.stage : 0,
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* 저장이 막혀도 논다 */ } };

const field = $('field');
const board = $('board');
const g = board.getContext('2d');
const picture = document.createElement('canvas');
const haze = document.createElement('canvas');
const cover = document.createElement('canvas');
const thumb = $('thumb');
const reader = window.LandControl.reader();

let state;
let cell = 8;
let size = 1; // 기기 픽셀로 잰 한 칸
let flash = 0;
let pops = [];
let reveal = 0;
let clock = 0;
let finger = null;
let seed = Date.now() | 0;

function begin(n) {
  settings.stage = n;
  save();
  $('stage').value = n;
  $('tip').textContent = TIPS[n] || TIPS.any;
  load(n);
  if (L.STAGES[n + 1]) load(n + 1);
  pops = [];
  reveal = 0;
  state = L.create({ stage: n, seed: seed++, speed: settings.speed });
  reader.cancel();
  finger = null;
  thumb.hidden = true;
  $('end').hidden = true;
  $('tip').hidden = false;
  resize();
  hud();
}

const photos = new Map();
function load(n) {
  if (photos.has(n)) return photos.get(n);
  const image = new Image();
  image.onload = () => { if (state && settings.stage === n) paint(); };
  image.src = `${PHOTOS}hidden${L.STAGES[n].photo}.jpg`;
  photos.set(n, image);
  return image;
}

function paint() {
  const c = picture.getContext('2d');
  const image = load(settings.stage);
  c.fillStyle = '#d9b98f';
  c.fillRect(0, 0, picture.width, picture.height);
  if (image.complete && image.naturalWidth) c.drawImage(image, 0, 0, picture.width, picture.height);
  blur();
}

// 하는 동안 보일 흐린 사진. 캔버스의 filter는 아이폰 사파리에 없는 판이 많아 쓰지 않는다. 반씩 줄였다가
// 다시 두 배씩 키우면 같은 흐림이 나온다 — 한 번에 키우면 네모난 자국이 남는다.
const BLUR = 14;
function blur() {
  let from = picture;
  const sizes = [];
  for (let w = picture.width, h = picture.height; w > BLUR; w = Math.ceil(w / 2), h = Math.ceil(h / 2)) sizes.push([w, h]);
  const path = [...sizes.slice(1), ...sizes.slice(0, -1).reverse()];
  path.forEach(([w, h], i) => {
    const to = i === path.length - 1 ? haze : document.createElement('canvas');
    to.width = w;
    to.height = h;
    const c = to.getContext('2d');
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.drawImage(from, 0, 0, w, h);
    from = to;
  });
}

// 칸을 기기 픽셀 정수로 끊는다. 소수로 두면 칸 사이에 실금이 비친다.
function resize() {
  if (!state) return;
  const ratio = window.devicePixelRatio || 1;
  const room = field.getBoundingClientRect();
  const top = board.offsetTop;
  const wide = Math.min(room.width - 12, 560);
  // 아래에 엄지 자리를 남긴다. 화면이 낮으면 판이 먼저다.
  const tall = Math.max(room.height - top - 110, room.height * 0.6);
  size = Math.max(3, Math.floor(Math.min(wide / (L.W + 2), tall / (L.H + 2)) * ratio));
  cell = size / ratio;
  for (const c of [picture, cover]) { c.width = L.W * size; c.height = L.H * size; }
  // 테두리를 걷는 돌멩이가 잘리지 않게 둘레에 한 칸을 더 둔다.
  board.width = (L.W + 2) * size;
  board.height = (L.H + 2) * size;
  board.style.width = `${(L.W + 2) * cell}px`;
  board.style.height = `${(L.H + 2) * cell}px`;
  paint();
  soil();
}

// 아직 차지하지 못한 흙. 땅이 바뀔 때만 다시 그린다.
function soil() {
  const c = cover.getContext('2d');
  c.clearRect(0, 0, cover.width, cover.height);
  const open = (x, y) => x >= 0 && y >= 0 && x < L.W && y < L.H && state.grid[L.at(x, y)] !== L.LAND;
  for (let y = 0; y < L.H; y++) {
    for (let x = 0; x < L.W; x++) {
      if (!open(x, y)) continue;
      c.fillStyle = ((x * 7 + y * 13 + (x * y) % 5) % 11) < 2 ? '#99683f' : '#a37146';
      c.fillRect(x * size, y * size, size, size);
    }
  }
  c.strokeStyle = '#fff6e4';
  c.lineWidth = Math.max(2, size * 0.26);
  c.lineCap = 'round';
  c.beginPath();
  for (let y = 0; y < L.H; y++) {
    for (let x = 0; x < L.W; x++) {
      if (!open(x, y)) continue;
      const a = x * size;
      const b = y * size;
      if (!open(x, y - 1)) { c.moveTo(a, b); c.lineTo(a + size, b); }
      if (!open(x, y + 1)) { c.moveTo(a, b + size); c.lineTo(a + size, b + size); }
      if (!open(x - 1, y)) { c.moveTo(a, b); c.lineTo(a, b + size); }
      if (!open(x + 1, y)) { c.moveTo(a + size, b); c.lineTo(a + size, b + size); }
    }
  }
  c.stroke();
}

const mid = (v) => (v + 0.5) * size;

function draw() {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, board.width, board.height);
  g.translate(size, size);
  if (reveal >= 1) { g.drawImage(picture, 0, 0); return; }
  g.drawImage(haze, 0, 0);
  g.drawImage(cover, 0, 0);
  if (state.over === 'won') {
    g.globalAlpha = reveal;
    g.drawImage(picture, 0, 0);
    g.globalAlpha = 1;
    return;
  }

  const { player, trail } = state;
  const px = mid(player.x + (player.dir < 0 ? 0 : L.DX[player.dir] * player.t));
  const py = mid(player.y + (player.dir < 0 ? 0 : L.DY[player.dir] * player.t));

  if (trail.length) {
    g.lineJoin = g.lineCap = 'round';
    g.beginPath();
    g.moveTo(mid(state.origin % L.W), mid((state.origin / L.W) | 0));
    const last = trail.length - (player.dir >= 0 && player.back && player.t > 0 ? 1 : 0);
    for (let i = 0; i < last; i++) g.lineTo(mid(trail[i] % L.W), mid((trail[i] / L.W) | 0));
    g.lineTo(px, py);
    g.strokeStyle = '#4a2418';
    g.lineWidth = size * 0.95;
    g.stroke();
    g.strokeStyle = '#fff6e4';
    g.lineWidth = size * 0.55;
    g.stroke();
  }

  for (const foe of state.foes) blob(foe);
  for (const pop of pops) burst(pop);

  // 땅 끝에서 멈췄을 때, 더 밀면 나간다는 표시.
  if (state.edge >= 0 && state.rest <= 0) {
    g.save();
    g.translate(px, py);
    g.rotate(state.edge * Math.PI / 2);
    g.strokeStyle = '#fff6e4';
    g.lineWidth = size * 0.45;
    g.lineCap = g.lineJoin = 'round';
    g.globalAlpha = 0.65 + 0.35 * Math.sin(clock * 9);
    for (const far of [2, 3.1]) {
      g.beginPath();
      g.moveTo(size * far, -size * 0.7);
      g.lineTo(size * (far + 0.7), 0);
      g.lineTo(size * far, size * 0.7);
      g.stroke();
    }
    g.restore();
  }

  // 맞은 뒤 안전한 동안 깜빡인다.
  g.globalAlpha = state.safe > 0 && state.rest <= 0 && Math.sin(clock * 22) > 0 ? 0.35 : 1;
  g.fillStyle = '#19c7b1';
  g.strokeStyle = '#fff6e4';
  g.lineWidth = size * 0.32;
  g.beginPath();
  g.ellipse(px, py, size * 1.05, size * 0.92, 0, 0, 7);
  g.fill();
  g.stroke();
  g.fillStyle = '#0c7f72';
  g.beginPath();
  g.ellipse(px, py + size * 0.35, size * 0.55, size * 0.24, 0, 0, 7);
  g.fill();
  g.globalAlpha = 1;

  if (flash > 0) {
    g.fillStyle = `rgba(255, 90, 60, ${flash * (calm.matches ? 0.25 : 0.5)})`;
    g.fillRect(0, 0, cover.width, cover.height);
  }
}

// 색만으로 가르면 헷갈리는 사람이 있어 몸의 생김새도 다르게 둔다.
const LOOKS = {
  wander: { skin: '#5b2a86', bumps: 5, depth: 0.09 },
  hunter: { skin: '#d22f3a', bumps: 9, depth: 0.2 },
  crawler: { skin: '#f2b21b', bumps: 3, depth: 0.12 },
};

// 잡힌 적은 흩어지며 사라진다. 그냥 없어지면 왜 하나가 줄었는지 알 수 없다.
function burst({ x, y, skin, t }) {
  g.globalAlpha = 1 - t;
  g.fillStyle = skin;
  g.strokeStyle = '#fff6e4';
  g.lineWidth = size * 0.2;
  for (let k = 0; k < 8; k++) {
    const a = k * Math.PI / 4;
    const far = size * (0.6 + 3.2 * Math.sqrt(t));
    g.beginPath();
    g.arc(mid(x) + Math.cos(a) * far, mid(y) + Math.sin(a) * far, size * 0.55 * (1 - t * 0.6), 0, 7);
    g.stroke();
    g.fill();
  }
  g.globalAlpha = 1;
}

function blob(foe) {
  const x = mid(foe.x);
  const y = mid(foe.y);
  const r = L.RADIUS * size * 1.15;
  const look = LOOKS[foe.kind];
  g.fillStyle = look.skin;
  g.strokeStyle = '#fff6e4';
  g.lineWidth = size * 0.2;
  g.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI * 2;
    const k = calm.matches ? 1 : 1 + Math.sin(a * look.bumps + clock * 6) * look.depth;
    g.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
  }
  g.closePath();
  g.stroke();
  g.fill();
  const v = Math.hypot(foe.vx, foe.vy) || 1;
  for (const side of [-1, 1]) {
    const ex = x + side * r * 0.38;
    const ey = y - r * 0.12;
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(ex, ey, r * 0.3, 0, 7); g.fill();
    g.fillStyle = '#1d0c20';
    g.beginPath(); g.arc(ex + foe.vx / v * r * 0.12, ey + foe.vy / v * r * 0.12, r * 0.16, 0, 7); g.fill();
  }
}

function hud() {
  const done = L.ratio(state);
  $('percent').textContent = `${Math.floor(done * 100)}%`;
  $('fill').style.transform = `scaleX(${done})`;
  $('bar').setAttribute('aria-label', `차지한 땅 ${Math.floor(done * 100)}%, 목표 75%`);
  $('lives').innerHTML = Array.from({ length: L.LIVES }, (_, i) => `<i${i < state.lives ? '' : ' class="gone"'}></i>`).join('');
  $('lives').setAttribute('aria-label', `남은 목숨 ${state.lives}`);
}

function finish() {
  const won = state.over === 'won';
  const last = settings.stage === L.STAGES.length - 1;
  $('endTitle').textContent = won ? '사진을 찾았어요' : '목숨을 다 썼어요';
  $('endText').textContent = `땅 ${Math.floor(L.ratio(state) * 100)}% 차지`;
  $('next').textContent = won && last ? '첫 판부터' : '다음 판';
  $('next').hidden = !won;
  $('end').hidden = false;
  $('tip').hidden = true;
  thumb.hidden = true;
}

let before = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - before) / 1000, 0.1);
  before = now;
  if (document.hidden) return;
  clock += dt;
  flash = Math.max(0, flash - dt * 2.5);
  for (const pop of pops) pop.t += dt * 1.6;
  pops = pops.filter((pop) => pop.t < 1);
  if (state.over === 'won') reveal = Math.min(1, reveal + dt / 0.9);
  if (!state.over) {
    if (state.rest <= 0) { state.want = reader.dir; state.push = reader.push; }
    for (const event of L.step(state, dt)) {
      if (event.type === 'claim') {
        soil();
        hud();
        for (const foe of event.caught) pops.push({ x: foe.x, y: foe.y, skin: LOOKS[foe.kind].skin, t: 0 });
      }
      if (event.type === 'hit') { flash = 1; reader.cancel(); finger = null; thumb.hidden = true; hud(); }
      if (event.type === 'won' || event.type === 'lost') finish();
    }
  }
  draw();
}

function nub() {
  const d = reader.dir;
  thumb.firstElementChild.style.transform = d < 0 ? '' : `translate(${L.DX[d] * 17}px, ${L.DY[d] * 17}px)`;
}

field.addEventListener('pointerdown', (event) => {
  if (finger !== null || state.over || event.button > 0) return;
  finger = event.pointerId;
  field.setPointerCapture(finger);
  reader.start(event.clientX, event.clientY);
  const box = field.getBoundingClientRect();
  thumb.style.transform = `translate(${event.clientX - box.left}px, ${event.clientY - box.top}px)`;
  thumb.hidden = false;
  nub();
});
field.addEventListener('pointermove', (event) => {
  if (event.pointerId !== finger) return;
  // 한 프레임에 묶여 온 자리를 하나씩 읽어야 빠른 꺾기가 뭉개지지 않는다.
  const all = event.getCoalescedEvents ? event.getCoalescedEvents() : [];
  for (const e of all.length ? all : [event]) reader.move(e.clientX, e.clientY);
  nub();
});
for (const type of ['pointerup', 'pointercancel']) {
  field.addEventListener(type, (event) => {
    if (event.pointerId !== finger) return;
    finger = null;
    reader.end();
    thumb.hidden = true;
  });
}

const ARROWS = { ArrowRight: [40, 0], ArrowDown: [0, 40], ArrowLeft: [-40, 0], ArrowUp: [0, -40] };
let held = null;
addEventListener('keydown', (event) => {
  if (!ARROWS[event.key] || event.repeat) return;
  event.preventDefault();
  held = event.key;
  reader.cancel();
  reader.start(0, 0);
  reader.move(...ARROWS[event.key]);
});
addEventListener('keyup', (event) => {
  if (event.key !== held) return;
  held = null;
  reader.end();
});

function pick(name, change) {
  const buttons = [...$(name).querySelectorAll('button')];
  const show = () => buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === settings[name]));
  buttons.forEach((b) => b.addEventListener('click', () => {
    settings[name] = b.dataset.v;
    save();
    show();
    change();
  }));
  show();
}
$('stage').innerHTML = L.STAGES.map((_, i) => `<option value="${i}">${i + 1}판</option>`).join('');
$('stage').addEventListener('change', () => begin(+$('stage').value));
pick('speed', () => { state.speed = settings.speed; });
$('again').addEventListener('click', () => begin(settings.stage));
$('next').addEventListener('click', () => begin((settings.stage + 1) % L.STAGES.length));
addEventListener('resize', resize);

const hot = window.claude && window.claude.hot;
const start = () => {
  begin(settings.stage);
  requestAnimationFrame(frame);
};
if (hot && hot.ready) hot.ready(start); else start();

})();
