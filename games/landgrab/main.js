'use strict';

(function () {

const L = window.LandLogic;
const Sound = window.LandSound;
const $ = (id) => document.getElementById(id);
const KEY = 'web-games.landgrab';
const t = (key, vars) => window.SharedI18n.t(`landgrab.${key}`, vars);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const saved = (() => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
})();
// 사진은 뜨개질 퍼즐의 히든 것을 그대로 부른다. 옮겨 담으면 같은 파일이 두 벌이 된다.
const PHOTOS = document.body.dataset.photos;
// 새 적은 처음 나오는 판에서 한 번 알려 준다.
const tip = (n) => t(n < 4 ? `tip${n}` : 'start');
const settings = {
  speed: L.SPEEDS[saved.speed] ? saved.speed : 'normal',
  stage: L.STAGES[saved.stage] ? saved.stage : 0,
  // 찾은 사진마다 가장 많이 남긴 목숨. 판 번호로 적으면 판의 차례를 바꿀 때 기록이 남의 사진에 붙는다.
  found: saved.found && typeof saved.found === 'object' ? saved.found : {},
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
let notes = [];
let reveal = 0;
let shake = 0;
let time = 0;
let after = 0; // 판이 끝나고 흐른 시간
const heard = { trail: 0, edge: -1, danger: 0 }; // 같은 소리를 거듭 내지 않게 기억해 둔 것
// ready는 첫 밀기를, pause는 멈춤 창이 닫히기를 기다린다. over는 판이 끝난 뒤다.
let mode = 'ready';
let clock = 0;
let finger = null;
let held = null; // 누르고 있는 화살표 키
let seed = Date.now() | 0;

function begin(n) {
  settings.stage = n;
  save();
  $('stageName').textContent = t('stage', { n: n + 1 });
  load(n);
  if (L.STAGES[n + 1]) load(n + 1);
  pops = [];
  notes = [];
  reveal = shake = time = after = 0;
  state = L.create({ stage: n, seed: seed++, speed: settings.speed });
  $('end').hidden = true;
  wait(tip(n));
  resize();
  hud();
}

// 판을 세워 두고 첫 밀기를 기다린다. 바로 움직이면 엄지를 대기도 전에 적이 다가와 있다.
function wait(text) {
  mode = 'ready';
  reader.cancel();
  finger = null;
  held = null;
  $('tip').textContent = text;
  $('tip').style.visibility = '';
  // 처음 온 사람에게만 어디를 어떻게 미는지 손가락 자국으로 보여 준다.
  const first = settings.stage === 0 && !Object.keys(settings.found).length;
  thumb.hidden = !first;
  thumb.classList.toggle('guide', first);
  const room = field.getBoundingClientRect();
  thumb.style.transform = `translate(${room.width / 2}px, ${room.height - 46}px)`;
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
  const tall = Math.max(room.height - top - 130, room.height * 0.6);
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
    // 적이 선에 가까우면 붉어진다. 눈은 돌멩이를 따라가서 뒤쪽 선에 붙는 적을 놓치기 쉽다.
    g.strokeStyle = threat() < 5 ? '#ff7a4d' : '#fff6e4';
    g.lineWidth = size * 0.55;
    g.stroke();
  }

  for (const foe of state.foes) blob(foe);
  for (const pop of pops) burst(pop);
  for (const note of notes) shout(note);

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

const stones = (n) => Array.from({ length: L.LIVES }, (_, i) => `<i${i < n ? '' : ' class="gone"'}></i>`).join('');

function hud() {
  const done = L.ratio(state);
  $('percent').textContent = `${Math.floor(done * 100)}%`;
  $('fill').style.transform = `scaleX(${Math.min(1, done / L.GOAL)})`;
  $('bar').setAttribute('aria-label', t('share', { n: Math.floor(done * 100) }));
  // 통째로 갈아 끼우면 목숨이 사라지는 움직임이 나오지 않는다.
  if (!$('lives').children.length) $('lives').innerHTML = stones(L.LIVES);
  [...$('lives').children].forEach((el, i) => el.classList.toggle('gone', i >= state.lives));
  $('lives').setAttribute('aria-label', t('lives', { n: state.lives }));
}

function finish() {
  const won = state.over === 'won';
  const { photo } = L.STAGES[settings.stage];
  if (won) {
    settings.found[photo] = Math.max(settings.found[photo] || 0, state.lives);
    save();
  }
  mode = 'over';
  finger = null;
  reader.cancel();
  thumb.hidden = true;
}

function report() {
  const won = state.over === 'won';
  const all = Object.keys(settings.found).length >= L.STAGES.length;
  $('endTitle').textContent = !won ? t('lost') : all ? t('all', { n: L.STAGES.length }) : t('won');
  const spent = Math.round(time);
  const clocked = t(spent >= 60 ? 'minutes' : 'seconds', { m: Math.floor(spent / 60), s: spent % 60 });
  $('endText').innerHTML = won
    ? `<span class="stones" role="img" aria-label="${t('lives', { n: state.lives })}">${stones(state.lives)}</span>${clocked}`
    : t('left', { n: Math.ceil((L.GOAL - L.ratio(state)) * 100) });
  $('again').textContent = t('retry');
  $('again').className = won ? '' : 'main';
  $('next').textContent = won && settings.stage < L.STAGES.length - 1 ? t('next') : t('pick');
  $('next').className = won ? 'main' : '';
  $('end').hidden = false;
}

let before = 0;
// 얼마나 얻었는지 자른 자리에서 바로 보여 준다. 위쪽 막대는 판을 보는 눈에 잘 안 들어온다.
function cheer({ gained, caught }) {
  const share = Math.round(gained / state.total * 100);
  Sound.play('claim', { share, done: L.ratio(state) });
  if (caught.length) Sound.play('caught');
  if (share < 1 && !caught.length) return;
  const x = Math.max(7, Math.min(L.W - 7, state.player.x));
  const y = Math.max(7, Math.min(L.H - 4, state.player.y));
  notes.push({ x, y, text: `+${share}%`, big: Math.min(1, share / 25), t: 0 });
  if (caught.length) notes.push({ x, y: y + 4.5, text: caught.length > 1 ? t('caughtMany', { n: caught.length }) : t('caught'), big: 0.2, t: 0 });
}

function shout({ x, y, text, big, t }) {
  g.globalAlpha = Math.min(1, (1 - t) * 2.5);
  g.font = `800 ${size * (3 + big * 2.2)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = size * 0.9;
  g.strokeStyle = '#341710';
  g.fillStyle = '#fff6e4';
  const at = mid(y) - size * 3 * (1 - (1 - t) ** 3);
  g.strokeText(text, mid(x), at);
  g.fillText(text, mid(x), at);
  g.globalAlpha = 1;
}

// 움직임이 이어지는 동안 나는 소리. 한 칸마다 내면 1초에 스무 번이라 두 칸에 한 번만 낸다.
function listen(dt) {
  const { length } = state.trail;
  if (Math.abs(length - heard.trail) >= 2 || (length === 1 && !heard.trail)) {
    if (length) Sound.play(length > heard.trail ? 'draw' : 'rewind', length);
    heard.trail = length;
  }
  if (!length) heard.trail = 0;
  if (state.edge >= 0 && state.edge !== heard.edge) Sound.play('edge');
  heard.edge = state.edge;

  heard.danger -= dt;
  if (heard.danger > 0 || state.rest > 0 || state.safe > 0) return;
  const { x, y } = state.player;
  const near = length ? threat() < 5
    : state.foes.some((foe) => foe.kind === 'crawler' && Math.hypot(foe.x - x, foe.y - y) < 8);
  if (near) { Sound.play('danger'); heard.danger = 0.55; }
}

// 떠도는 적이 긋는 선에 얼마나 가까운지(칸).
function threat() {
  let near = Infinity;
  for (const foe of state.foes) {
    if (foe.kind === 'crawler') continue;
    for (const i of state.trail) near = Math.min(near, Math.hypot(foe.x - i % L.W, foe.y - ((i / L.W) | 0)));
  }
  return near;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - before) / 1000, 0.1);
  before = now;
  if (document.hidden) return;
  clock += dt;
  flash = Math.max(0, flash - dt * 2.5);
  for (const pop of pops) pop.t += dt * 1.6;
  pops = pops.filter((pop) => pop.t < 1);
  for (const note of notes) note.t += dt / 1.1;
  notes = notes.filter((note) => note.t < 1);
  if (shake > 0) {
    shake = Math.max(0, shake - dt * 3);
    board.style.transform = shake > 0 && !calm.matches ? `translateX(${Math.sin(clock * 70) * shake * 7}px)` : '';
  }
  if (state.over === 'won') reveal = Math.min(1, reveal + dt / 0.9);
  if (mode === 'over' && after < 1) {
    // 바로 띄우면 밀던 엄지가 단추를 누른다.
    after += dt;
    if (after >= 1) report();
  }
  if (mode === 'ready' && reader.dir >= 0) {
    mode = 'play';
    if (finger === null) thumb.hidden = true;
    $('tip').style.visibility = 'hidden';
  }
  if (mode === 'play') {
    time += dt;
    if (state.rest <= 0) { state.want = reader.dir; state.push = reader.push; }
    for (const event of L.step(state, dt)) {
      if (event.type === 'claim') {
        soil();
        hud();
        cheer(event);
        for (const foe of event.caught) pops.push({ x: foe.x, y: foe.y, skin: LOOKS[foe.kind].skin, t: 0 });
      }
      if (event.type === 'hit') Sound.play('hit');
      if (event.type === 'won') Sound.play('win');
      if (event.type === 'lost') Sound.play('lose');
      if (event.type === 'hit') { flash = shake = 1; reader.cancel(); finger = null; thumb.hidden = true; hud(); }
      if (event.type === 'won' || event.type === 'lost') finish();
    }
    if (mode === 'play') listen(dt);
  }
  draw();
}

function nub() {
  const d = reader.dir;
  thumb.firstElementChild.style.transform = d < 0 ? '' : `translate(${L.DX[d] * 17}px, ${L.DY[d] * 17}px)`;
}

field.addEventListener('pointerdown', (event) => {
  if (finger !== null || mode === 'over' || mode === 'pause' || event.button > 0) return;
  // 다른 앱에 다녀오면 아이폰이 소리를 닫아 두어, 손을 댈 때마다 다시 연다.
  Sound.unlock();
  finger = event.pointerId;
  field.setPointerCapture(finger);
  reader.start(event.clientX, event.clientY);
  const box = field.getBoundingClientRect();
  thumb.style.transform = `translate(${event.clientX - box.left}px, ${event.clientY - box.top}px)`;
  thumb.classList.remove('guide');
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
addEventListener('keydown', (event) => {
  if (!ARROWS[event.key] || event.repeat || mode === 'over' || mode === 'pause') return;
  event.preventDefault();
  held = event.key;
  reader.cancel();
  reader.start(0, 0);
  // 한 번은 방향, 한 번은 일부러 민 몫이다. 한 번에 다 밀면 땅 끝에서 선이 시작되지 않는다.
  const [x, y] = ARROWS[event.key];
  reader.move(x / 2, y / 2);
  reader.move(x, y);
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
pick('speed', () => { state.speed = settings.speed; });

const menu = window.SharedSheet.bind({
  sheet: $('menu'),
  onOpen() {
    if (mode !== 'over') mode = 'pause';
    reader.cancel();
    finger = null;
    thumb.hidden = true;
    $('resume').hidden = mode === 'over';
    album();
  },
  onClose() { if (mode === 'pause') wait(time > 0 ? t('again') : tip(settings.stage)); },
});

function album() {
  const count = L.STAGES.filter(({ photo }) => settings.found[photo]).length;
  $('found').textContent = t('found', { n: count, all: L.STAGES.length });
  $('stages').innerHTML = L.STAGES.map(({ photo }, i) => {
    const best = settings.found[photo];
    const now = i === settings.stage ? ' aria-current="true"' : '';
    if (!best) return `<button type="button" data-n="${i}"${now} aria-label="${t('cardNew', { n: i + 1 })}">${i + 1}</button>`;
    return `<button type="button" data-n="${i}"${now} class="won" style="background-image:url(${PHOTOS}hidden${photo}.jpg)" aria-label="${t('cardWon', { n: i + 1, best })}"><span>${i + 1}</span><b class="stones">${stones(best)}</b></button>`;
  }).join('');
}

const mute = () => $('sound').setAttribute('aria-pressed', Sound.prefs.sfx);
$('sound').addEventListener('click', () => { Sound.setSfx(!Sound.prefs.sfx); mute(); });
mute();
document.addEventListener('click', (event) => { if (event.target.closest('button')) Sound.play('click'); });

const go = (n) => { begin(n); menu.close(); };
$('pause').addEventListener('click', menu.open);
$('resume').addEventListener('click', menu.close);
$('restart').addEventListener('click', () => go(settings.stage));
$('stages').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button) go(+button.dataset.n);
});
$('again').addEventListener('click', () => begin(settings.stage));
$('next').addEventListener('click', () => {
  if (state.over === 'won' && settings.stage < L.STAGES.length - 1) begin(settings.stage + 1);
  else menu.open();
});
// 전화가 오거나 다른 앱에 다녀오면 멈춰 둔다.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'play') wait(t('again'));
});
addEventListener('resize', resize);

begin(settings.stage);
requestAnimationFrame(frame);

})();
