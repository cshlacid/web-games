'use strict';

(function () {

const L = window.LandLogic;
const $ = (id) => document.getElementById(id);
const KEY = 'web-games.landgrab.trial';
const TIPS = {
  hold: '화면 아무 데나 대고 미세요. 떼면 멈춥니다. 온 길로 되돌아가면 선이 감깁니다.',
  swipe: '가고 싶은 쪽으로 톡 미세요. 두드리면 멈춥니다. 온 길로 되돌아가면 선이 감깁니다.',
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const saved = (() => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
})();
const settings = {
  mode: TIPS[saved.mode] ? saved.mode : 'hold',
  speed: L.SPEEDS[saved.speed] ? saved.speed : 'normal',
};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* 저장이 막혀도 논다 */ } };

const field = $('field');
const board = $('board');
const g = board.getContext('2d');
const picture = document.createElement('canvas');
const cover = document.createElement('canvas');
const thumb = $('thumb');
const reader = window.LandControl.reader(settings.mode);

let state;
let cell = 8;
let size = 1; // 기기 픽셀로 잰 한 칸
let stage = 0;
let flash = 0;
let clock = 0;
let finger = null;
let seed = Date.now() | 0;

function begin(n) {
  stage = n;
  state = L.create({ stage, seed: seed++, speed: settings.speed });
  reader.cancel();
  finger = null;
  thumb.hidden = true;
  $('end').hidden = true;
  $('tip').hidden = false;
  resize();
  hud();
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
  window.LandScene.paint(picture.getContext('2d'), picture.width, picture.height, stage);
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
  g.drawImage(picture, 0, 0);
  if (state.over === 'won') return;
  g.drawImage(cover, 0, 0);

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

  if (flash > 0) {
    g.fillStyle = `rgba(255, 90, 60, ${flash * (calm.matches ? 0.25 : 0.5)})`;
    g.fillRect(0, 0, cover.width, cover.height);
  }
}

function blob(foe) {
  const x = mid(foe.x);
  const y = mid(foe.y);
  const r = L.RADIUS * size * 1.15;
  g.fillStyle = '#2b1230';
  g.beginPath();
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI * 2;
    const k = calm.matches ? 1 : 1 + Math.sin(a * 5 + clock * 6 + foe.y * 0.02) * 0.09;
    g.lineTo(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k);
  }
  g.fill();
  const v = Math.hypot(foe.vx, foe.vy) || 1;
  for (const side of [-1, 1]) {
    const ex = x + side * r * 0.38;
    const ey = y - r * 0.12;
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(ex, ey, r * 0.3, 0, 7); g.fill();
    g.fillStyle = '#e5322d';
    g.beginPath(); g.arc(ex + foe.vx / v * r * 0.12, ey + foe.vy / v * r * 0.12, r * 0.16, 0, 7); g.fill();
  }
}

function hud() {
  const done = L.ratio(state);
  $('stage').textContent = `${stage + 1}판`;
  $('percent').textContent = `${Math.floor(done * 100)}%`;
  $('fill').style.transform = `scaleX(${done})`;
  $('bar').setAttribute('aria-label', `차지한 땅 ${Math.floor(done * 100)}%, 목표 75%`);
  $('lives').innerHTML = Array.from({ length: L.LIVES }, (_, i) => `<i${i < state.lives ? '' : ' class="gone"'}></i>`).join('');
  $('lives').setAttribute('aria-label', `남은 목숨 ${state.lives}`);
}

function finish() {
  const won = state.over === 'won';
  const last = stage === L.STAGES.length - 1;
  $('endTitle').textContent = won ? '그림을 찾았어요' : '목숨을 다 썼어요';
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
  if (!state.over) {
    if (state.rest <= 0) state.want = reader.dir;
    for (const event of L.step(state, dt)) {
      if (event.type === 'claim') { soil(); hud(); }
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
pick('mode', () => { reader.setMode(settings.mode); $('tip').textContent = TIPS[settings.mode]; });
pick('speed', () => { state.speed = settings.speed; });
$('tip').textContent = TIPS[settings.mode];
$('again').addEventListener('click', () => begin(stage));
$('next').addEventListener('click', () => begin((stage + 1) % L.STAGES.length));
addEventListener('resize', resize);

const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => ({ stage }));
const start = (data) => {
  begin(L.STAGES[data && data.stage] ? data.stage : 0);
  requestAnimationFrame(frame);
};
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);

})();
