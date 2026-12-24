'use strict';

(function () {

const R = window.KnitRules;
const G = window.KnitGenerator;
const Sound = window.KnitSound;
const t = SharedI18n.t;
const SVG_NS = 'http://www.w3.org/2000/svg';

const LEVEL_KEY = 'web-games.knit.level';
const WINS_KEY = 'web-games.knit.wins';
// 뜬 그림의 id. 난이도마다 나누지 않는 것은 id가 그림 전체에서 하나뿐이라서다.
const DONE_KEY = 'web-games.knit.done';
const LEVEL_LABEL = { easy: 'ui.easy', normal: 'ui.medium', hard: 'ui.hard', veryhard: 'knit.veryHard', hidden: 'knit.hidden' };
// 매우 어려움을 이 간격 안에 두 번 누르면 히든 스테이지가 열린다.
const DOUBLE_TAP_MS = 350;
// 실타래를 이만큼 누르고 있으면 올리는 대신 그 색의 코를 그림에서 짚어 준다. 더 짧으면
// 천천히 두드린 것까지 짚기로 읽혀 실타래가 안 올라가고, 더 길면 기다리는 티가 난다.
const HOLD_MS = 300;

// 판 하나를 한 SVG에 그린다(그림·대기 자리·실타래 줄). 실이 실타래에서 그림의 코까지
// 이어지는데, 셋을 따로 두면 그 선을 긋는 데 화면 좌표를 서로 옮겨 적어야 한다.
// 판의 폭은 그림 크기와 상관없이 160으로 두고 코 한 칸의 크기를 바꾼다. 그래서 대기
// 자리와 실타래 줄의 높이는 그림 높이를 따라 판을 그릴 때 정한다(layout).
const SLOT_W = 160 / 6;
let CELL = 10;
let RACK_Y = 196;
let TRAY_Y = 240;
let VIEW_H = TRAY_Y + 46;

function layout(p) {
  CELL = 160 / p.w;
  RACK_Y = p.h * CELL + 16;
  TRAY_Y = RACK_Y + 44;
  VIEW_H = TRAY_Y + 46;
}
// 한 박에 대기 자리의 실타래가 코 하나씩 뜬다. 더 빠르면 어느 실이 어디를 뜨는지
// 눈으로 못 따라가고, 더 느리면 다 뜰 때까지 기다리는 시간이 길어진다.
const TICK_MS = 55;

const el = {
  levels: document.getElementById('levels'),
  albumOpen: document.getElementById('album-open'),
  album: document.getElementById('album'),
  albumLevels: document.getElementById('album-levels'),
  albumNote: document.getElementById('album-note'),
  albumGrid: document.getElementById('album-grid'),
  albumClose: document.getElementById('album-close'),
  albumPhoto: document.getElementById('album-photo'),
  albumPhotoImg: document.getElementById('album-photo-img'),
  albumBack: document.getElementById('album-back'),
  albumAgain: document.getElementById('album-again'),
  board: document.getElementById('board'),
  toast: document.getElementById('toast'),
  restart: document.getElementById('restart'),
  newGame: document.getElementById('new-game'),
  result: document.getElementById('result'),
  resultTitle: document.getElementById('result-title'),
  resultNote: document.getElementById('result-note'),
  retry: document.getElementById('retry'),
  photoView: document.getElementById('photo-view'),
  again: document.getElementById('again'),
  help: document.getElementById('help'),
  helpOpen: document.getElementById('help-open'),
  helpClose: document.getElementById('help-close'),
  toggleBgm: document.getElementById('toggle-bgm'),
  toggleSfx: document.getElementById('toggle-sfx'),
};

// 지금 누르고 있는 손가락들. pointerId → { lane, color, peeking, timer }
const presses = new Map();

const game = {
  level: loadLevel(),
  puzzle: null,
  state: null,
  active: false,
  lastPicture: '',
  ticks: 0,
  layers: null,
  cells: [],
  slots: [],
  threads: [],
  lanes: [],
  toastTimer: 0,
};

function loadLevel() {
  try {
    const saved = localStorage.getItem(LEVEL_KEY);
    if (saved === 'hidden' && !hiddenUnlocked()) return 'normal';
    if (G.LEVEL_NAMES.includes(saved)) return saved;
  } catch { /* 저장된 값이 없거나 접근 불가 */ }
  return 'normal';
}

function loadWins() {
  try {
    const wins = JSON.parse(localStorage.getItem(WINS_KEY) || '{}');
    // 12×14 쉬움을 없애며 난이도를 하나씩 내렸다. 이름은 그대로라 센 판 수도 그림 크기를
    // 따라 한 칸씩 옮긴다. 매우 어려움은 40×45로 새로 시작한다.
    if (!wins.v3) {
      if (wins.v2) return { v3: true, easy: wins.easy || 0, normal: wins.normal || 0, hard: (wins.hard || 0) + (wins.veryhard || 0), veryhard: 0 };
      return { v3: true, easy: wins.normal || 0, normal: wins.hard || 0, hard: wins.veryhard || 0, veryhard: 0 };
    }
    return wins;
  } catch { return {}; }
}

function hiddenUnlocked() {
  const wins = loadWins();
  return wins.easy > 0 && wins.normal > 0 && wins.hard > 0;
}

function saveWins(wins) {
  try { localStorage.setItem(WINS_KEY, JSON.stringify(wins)); } catch { /* 무시 */ }
}

function loadDone() {
  try {
    const list = JSON.parse(localStorage.getItem(DONE_KEY) || '[]');
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

function saveDone(id) {
  const list = loadDone();
  if (list.includes(id)) return;
  list.push(id);
  try { localStorage.setItem(DONE_KEY, JSON.stringify(list)); } catch { /* 무시 */ }
}

function albumCount(level) {
  const done = new Set(loadDone());
  const pictures = G.picturesFor(level);
  return { done: pictures.filter((p) => done.has(p.id)).length, total: pictures.length };
}

function showWins() {
  el.albumOpen.textContent = t('knit.album', albumCount(game.level));
}

function toast(text) {
  el.toast.textContent = text;
  clearTimeout(game.toastTimer);
  if (text) game.toastTimer = setTimeout(() => { el.toast.textContent = ''; }, 1800);
}

// 뜬 코 사이로 비치는 그늘. 코와 같은 색을 어둡게 눕혀야 털실 결이 산다 —
// 검은 그늘을 두면 밝은 그림이 망사처럼 보인다.
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + amount))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function svg(tag, attrs, parent) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  if (parent) parent.appendChild(node);
  return node;
}

// --- 그리기 ---

function slotX(slot) {
  const k = game.state.rack.length;
  return (160 - k * SLOT_W) / 2 + slot * SLOT_W + SLOT_W / 2;
}

function laneX(lane) {
  return lane * SLOT_W + SLOT_W / 2;
}

// 남은 코 수는 몸통 위에 적는다. 줄에 서 있을 때도 대기 자리에 있을 때도 같은 자리라
// 눈이 숫자를 찾아 옮겨 다니지 않는다. 처음에는 대기 자리에만 실타래 아래로 적었는데,
// 올리기 전에 얼마나 오래 자리를 차지할지 알 수 없어 고르는 근거가 비었다.
function drawSpool(parent, color, cx, cy, count) {
  const g = svg('g', { class: 'spool' }, parent);
  svg('rect', { class: 'flange', x: cx - 9, y: cy - 12, width: 18, height: 3.4, rx: 1.4 }, g);
  svg('rect', { x: cx - 7.2, y: cy - 8.8, width: 14.4, height: 17.6, fill: color }, g);
  const wrap = shade(color, -0.3);
  for (let i = 0; i < 4; i++) {
    const y = cy - 6.6 + i * 4.2;
    svg('path', { d: `M${cx - 7.2} ${y} L${cx + 7.2} ${y + 1.6}`, stroke: wrap, 'stroke-width': 0.7, opacity: 0.7 }, g);
  }
  svg('rect', { x: cx - 5.2, y: cy - 8.8, width: 2, height: 17.6, fill: '#fff', opacity: 0.22 }, g);
  svg('rect', { class: 'flange', x: cx - 9, y: cy + 8.6, width: 18, height: 3.4, rx: 1.4 }, g);
  if (count != null) {
    // 흰 실에서도 읽히도록 실 색을 어둡게 눕힌 테두리를 두른다.
    const text = svg('text', { class: 'count', x: cx, y: cy + 2.8, stroke: shade(color, -0.55) }, g);
    text.textContent = count;
  }
  return g;
}

function buildBoard() {
  const p = game.puzzle;
  const board = el.board;
  board.replaceChildren();
  layout(p);
  board.setAttribute('viewBox', `-4 -4 168 ${VIEW_H + 8}`);
  board.style.aspectRatio = `168 / ${VIEW_H + 8}`;
  board.style.setProperty('--ratio', String(168 / (VIEW_H + 8)));

  const defs = svg('defs', {}, board);
  // 코 하나는 V자로 기운 잎 두 장이다. 위로 조금 넘치게 두어 윗줄 코와 겹쳐야
  // 칸이 아니라 뜨개 천으로 보인다.
  svg('path', {
    id: 'knit-stitch',
    d: 'M5 9.6 C2 8.8 0.3 5 0.8 -0.6 C3.4 0.6 5.1 4.2 5 9.6 Z M5 9.6 C8 8.8 9.7 5 9.2 -0.6 C6.6 0.6 4.9 4.2 5 9.6 Z',
  }, defs);

  const pic = svg('g', { class: 'picture' }, board);
  svg('rect', { class: 'frame', x: -3, y: -3, width: p.w * CELL + 6, height: p.h * CELL + 6, rx: 3 }, pic);
  svg('rect', { class: 'paper', x: 0, y: 0, width: p.w * CELL, height: p.h * CELL }, pic);
  // 코 모양(#knit-stitch)은 10×10 칸에 맞춰 그렸으므로 코는 그 단위로 놓고 묶음째 줄인다.
  const stitches = svg('g', { transform: `scale(${CELL / 10})` }, pic);
  game.cells = [];
  for (let row = 0; row < p.h; row++) {
    for (let col = 0; col < p.w; col++) {
      const color = p.colors[p.cells[row * p.w + col]];
      const x = col * 10;
      const y = row * 10;
      const base = svg('rect', { x, y, width: 10, height: 10, fill: color, class: 'ghost' }, stitches);
      const stitch = svg('use', { href: '#knit-stitch', x, y, fill: color, class: 'stitch' }, stitches);
      game.cells.push({ base, stitch, color, knit: false });
    }
  }

  const peek = svg('g', { class: 'peek-layer', transform: `scale(${CELL})` }, pic);

  const threads = svg('g', { class: 'threads' }, board);
  const rack = svg('g', { class: 'rack' }, board);
  const tray = svg('g', { class: 'tray' }, board);
  const fx = svg('g', { class: 'fx' }, board);
  game.layers = { peek, threads, rack, tray, fx };
  clearPresses();

  game.threads = game.state.rack.map(() => svg('path', { class: 'thread', d: '' }, threads));
  game.slots = game.state.rack.map((_, slot) => {
    const x = slotX(slot);
    svg('rect', { class: 'slot', 'data-slot': slot, x: x - SLOT_W / 2 + 1.5, y: RACK_Y, width: SLOT_W - 3, height: 30, rx: 4 }, rack);
    return svg('g', { class: 'slot-spool', 'data-slot': slot }, rack);
  });

  game.lanes = p.lanes.map((_, lane) => {
    const g = svg('g', { class: 'lane', 'data-lane': lane }, tray);
    return g;
  });

  for (let col = 0; col < p.w; col++) paintColumn(col);
  game.state.rack.forEach((_, slot) => renderSlot(slot));
  p.lanes.forEach((_, lane) => renderLane(lane));
}

function paintColumn(col) {
  const s = game.state;
  const front = R.nextRow(s, col);
  for (let row = 0; row < s.h; row++) {
    const cell = game.cells[row * s.w + col];
    const knit = row > front;
    if (knit !== cell.knit) {
      cell.knit = knit;
      cell.base.setAttribute('fill', knit ? shade(cell.color, -0.24) : cell.color);
      cell.stitch.classList.toggle('on', knit);
    }
    cell.base.setAttribute('class', knit ? 'knit' : row === front ? 'ghost front' : 'ghost');
  }
}

function renderSlot(slot, fromLane) {
  const g = game.slots[slot];
  g.replaceChildren();
  g.style.transition = '';
  g.style.transform = '';
  const spool = game.state.rack[slot];
  if (!spool) return;
  const cx = slotX(slot);
  drawSpool(g, game.puzzle.colors[spool.color], cx, RACK_Y + 15, spool.left);
  if (fromLane != null) {
    // 실타래 줄에서 대기 자리로 날아오르게 한다. 어느 줄의 것이 어느 자리로
    // 갔는지 눈으로 이어 주지 않으면, 여섯 자리 가운데 새 것을 찾아야 한다.
    const dx = laneX(fromLane) - cx;
    const dy = TRAY_Y + 14 - (RACK_Y + 15);
    g.style.transform = `translate(${dx}px, ${dy}px)`;
    g.getBoundingClientRect();
    g.style.transition = 'transform 0.2s ease-out';
    g.style.transform = 'translate(0px, 0px)';
  }
}

function updateCount(slot) {
  const spool = game.state.rack[slot];
  const text = game.slots[slot].querySelector('.count');
  if (spool && text) text.textContent = spool.left;
}

function renderLane(lane) {
  const g = game.lanes[lane];
  g.replaceChildren();
  const cx = laneX(lane);
  // 누르는 자리는 실타래 그림보다 넓게 잡는다. 실타래 하나가 손가락보다 작다.
  svg('rect', { class: 'hit', x: cx - SLOT_W / 2, y: TRAY_Y - 4, width: SLOT_W, height: 50 }, g);
  const s = game.state;
  const list = s.lanes[lane];
  const pos = s.pos[lane];
  if (pos >= list.length) return;
  drawSpool(g, game.puzzle.colors[list[pos].color], cx, TRAY_Y + 14, list[pos].size);
  const rest = list.slice(pos + 1);
  rest.slice(0, 3).forEach((spool, i) => {
    svg('circle', { class: 'peek', cx: cx - 7 + i * 7, cy: TRAY_Y + 33, r: 2.6, fill: game.puzzle.colors[spool.color] }, g);
  });
  if (rest.length > 3) {
    const more = svg('text', { class: 'more', x: cx, y: TRAY_Y + 43 }, g);
    more.textContent = `+${rest.length - 3}`;
  }
}

function setThread(slot, event) {
  const path = game.threads[slot];
  if (!event) { path.setAttribute('d', ''); return; }
  const x0 = slotX(slot);
  const y0 = RACK_Y + 2;
  const x1 = event.col * CELL + CELL / 2;
  const y1 = event.row * CELL + CELL / 2;
  path.setAttribute('d', `M${x0} ${y0} Q${x0} ${(y0 + y1) / 2 + 8} ${x1} ${y1}`);
  path.setAttribute('stroke', game.puzzle.colors[event.color]);
}

function leaveEffect(slot, color) {
  const g = svg('g', { class: 'leaving' }, game.layers.fx);
  drawSpool(g, game.puzzle.colors[color], slotX(slot), RACK_Y + 15);
  setTimeout(() => g.remove(), 360);
}

// 비슷한 색끼리는 실타래와 코를 눈으로 맞춰 보기 어렵다. 나머지를 어둡게 덮고 그 색의
// 남은 코만 깜빡인다. 코가 사천 개를 넘는 그림이 있어 코마다 손대지 않고 한 겹을 덧그린다.
function renderPeek() {
  const layer = game.layers.peek;
  layer.replaceChildren();
  const press = [...presses.values()].find((p) => p.peeking);
  if (!press) return;
  const s = game.state;
  const has = (row, col) => col >= 0 && col < s.w && row >= 0 && row <= R.nextRow(s, col)
    && s.cells[row * s.w + col] === press.color;
  let fill = '';
  let front = '';
  let edge = '';
  for (let col = 0; col < s.w; col++) {
    const last = R.nextRow(s, col);
    for (let row = 0; row <= last; row++) {
      if (!has(row, col)) continue;
      const box = `M${col} ${row}h1v1h-1z`;
      if (row === last) front += box; else fill += box;
      if (!has(row - 1, col)) edge += `M${col} ${row}h1`;
      if (!has(row + 1, col)) edge += `M${col} ${row + 1}h1`;
      if (!has(row, col - 1)) edge += `M${col} ${row}v1`;
      if (!has(row, col + 1)) edge += `M${col + 1} ${row}v1`;
    }
  }
  const color = game.puzzle.colors[press.color];
  // 덮개는 짚는 색과 밝기가 반대인 쪽으로 고른다. 한쪽으로 두면 검은 실이나 흰 실 가운데
  // 하나는 덮개에 묻힌다.
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  layer.classList.toggle('light', r * 0.3 + g * 0.59 + b * 0.11 < 120);
  svg('rect', { class: 'peek-veil', x: 0, y: 0, width: s.w, height: s.h }, layer);
  // 지금 뜰 수 있는 코는 깜빡이지 않고 켜 둔다. 올리면 바로 뜨는지가 여기서 갈린다.
  svg('path', { class: 'peek-rest', d: fill, fill: color }, layer);
  svg('path', { d: front, fill: color }, layer);
  svg('path', { class: 'peek-edge', d: edge }, layer);
}

// --- 진행 ---

function tick() {
  if (!game.active) return;
  const s = game.state;
  const events = R.step(s);
  const knitting = new Set();
  for (const e of events) {
    paintColumn(e.col);
    knitting.add(e.slot);
    if (e.finished) {
      renderSlot(e.slot);
      leaveEffect(e.slot, e.color);
      setThread(e.slot, null);
      Sound.play('done');
    } else {
      updateCount(e.slot);
      setThread(e.slot, e);
    }
  }
  for (let slot = 0; slot < s.rack.length; slot++) {
    if (!knitting.has(slot)) setThread(slot, null);
  }
  if (events.length) renderPeek();
  if (events.length && ++game.ticks % 2 === 0) Sound.play('knit');

  if (R.won(s)) finish(true);
  else if (!events.length && R.stuck(s)) finish(false);
}

// 사진이 딸린 그림(히든)은 다 뜬 그림 위에 원본을 겹친다. 사진은 그림과 같은 자리로 잘라 두어
// 그림 영역에 그대로 맞는다. 이긴 때에야 불러오므로 판을 여는 속도에는 영향이 없다.
function showPhoto() {
  const p = game.puzzle;
  const photo = G.picturesFor(p.level)[p.pictureIndex].photo;
  if (!photo) return false;
  const image = svg('image', { href: photo, x: 0, y: 0, width: p.w * CELL, height: p.h * CELL, preserveAspectRatio: 'xMidYMid slice', class: 'photo' }, game.layers.fx);
  image.addEventListener('load', () => image.classList.add('on'));
  // 사진은 미리 받아 두지 않아 오프라인이면 못 받는다. 그때는 다 뜬 그림이 그대로 남는다.
  image.addEventListener('error', () => { image.remove(); el.photoView.hidden = true; });
  return true;
}

function finish(won) {
  game.active = false;
  game.threads.forEach((_, slot) => setThread(slot, null));
  const name = t(`knit.pic.${game.puzzle.picture}`);
  const photo = won && showPhoto();
  el.photoView.hidden = !photo;
  if (won) {
    const wins = loadWins();
    wins[game.level] = (wins[game.level] || 0) + 1;
    saveWins(wins);
    saveDone(game.puzzle.picture);
    showWins();
    Sound.play('win');
    el.resultTitle.textContent = t('knit.winTitle', { name });
    el.resultNote.textContent = t('knit.winNote', { count: wins[game.level] });
    el.retry.hidden = true;
    // 히든 스테이지는 오늘의 도전에 넣지 않는다(사용자가 정함).
    if (game.level !== 'hidden') SharedDailyUI.report('knit', { level: game.level });
  } else {
    Sound.play('jam');
    el.resultTitle.textContent = t('knit.jamTitle');
    el.resultNote.textContent = t('knit.jamNote');
    el.retry.hidden = false;
  }
  // 다 뜬 그림을 한 번 보고 나서 안내가 덮이게 한다. 사진은 떠오를 때까지 더 기다린다.
  setTimeout(() => { el.result.hidden = false; }, photo ? 2200 : won ? 700 : 300);
}

function start(puzzle) {
  el.result.hidden = true;
  toast('');
  game.puzzle = puzzle;
  game.state = R.newState(puzzle);
  game.ticks = 0;
  buildBoard();
  game.active = true;
}

function newGame(chosen) {
  const last = game.puzzle && game.puzzle.level === game.level ? game.puzzle.pictureIndex : null;
  const index = chosen != null ? chosen : G.nextPicture(game.level, loadDone(), last);
  const puzzle = G.generate(game.level, null, index) || G.generate(game.level, null, index);
  start(puzzle);
}

function takeLane(lane) {
  if (!game.active) return;
  const result = R.take(game.state, lane);
  if (result.error === 'full') {
    toast(t('knit.full'));
    Sound.play('full');
    return;
  }
  if (result.error) return;
  renderSlot(result.slot, lane);
  renderLane(lane);
  Sound.play('pick');
}

function selectLevel(level) {
  game.level = level;
  try { localStorage.setItem(LEVEL_KEY, level); } catch { /* 무시 */ }
  buildLevelPicker();
  showWins();
}

let lastVeryHardTap = 0;

// 히든 단추는 그 판을 하는 동안에만 보인다. 다른 난이도로 옮기면 사라지고, 다시 들어가려면
// 매우 어려움을 또 두 번 누른다.
function buildLevelPicker() {
  el.levels.replaceChildren();
  for (const level of G.LEVEL_NAMES) {
    if (level === 'hidden' && game.level !== 'hidden') continue;
    const button = document.createElement('button');
    button.className = 'pick';
    button.type = 'button';
    button.textContent = t(LEVEL_LABEL[level]);
    button.setAttribute('aria-pressed', String(level === game.level));
    button.dataset.level = level;
    button.addEventListener('click', () => {
      if (level === 'veryhard') {
        const now = Date.now();
        const double = now - lastVeryHardTap < DOUBLE_TAP_MS;
        lastVeryHardTap = double ? 0 : now;
        if (double && hiddenUnlocked()) {
          selectLevel('hidden');
          Sound.play('win');
          newGame();
          toast(t('knit.hiddenOpen'));
          return;
        }
      }
      if (level === game.level) return;
      selectLevel(level);
      Sound.play('click');
      newGame();
    });
    el.levels.appendChild(button);
  }
}

// --- 조작 ---

// 판은 `touch-action: none`이라 그 안에서는 click이 나지 않는다(`shared/base.js`가
// touchend를 취소한다). 포인터 이벤트로 짠다.
//
// 짧게 누르면 올리고 길게 누르면 색을 짚는다. 어느 쪽인지는 뗄 때에야 갈리므로 실타래는
// 떼는 순간에 올라간다. 두 손가락으로 번갈아 누르는 사람이 있어 손가락마다 따로 센다.
function spoolAt(node) {
  const hit = node && node.closest ? node.closest('[data-lane], [data-slot]') : null;
  if (!hit || !game.active) return null;
  if (hit.dataset.lane != null) {
    const lane = Number(hit.dataset.lane);
    const spool = R.front(game.state, lane);
    return spool ? { lane, color: spool.color } : null;
  }
  const spool = game.state.rack[Number(hit.dataset.slot)];
  return spool ? { lane: null, color: spool.color } : null;
}

function clearPresses() {
  for (const press of presses.values()) clearTimeout(press.timer);
  presses.clear();
  if (game.layers) renderPeek();
}

el.board.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const press = spoolAt(e.target);
  if (!press) return;
  press.peeking = false;
  press.timer = setTimeout(() => { press.peeking = true; renderPeek(); }, HOLD_MS);
  presses.set(e.pointerId, press);
});

document.addEventListener('pointerup', (e) => {
  const press = presses.get(e.pointerId);
  if (!press) return;
  clearTimeout(press.timer);
  presses.delete(e.pointerId);
  if (press.peeking) { renderPeek(); return; }
  if (press.lane == null) return;
  // 누른 채 다른 곳으로 밀어 떼면 물린 것으로 친다.
  const node = document.elementFromPoint(e.clientX, e.clientY);
  const lane = node && node.closest ? node.closest('[data-lane]') : null;
  if (lane && Number(lane.dataset.lane) === press.lane) takeLane(press.lane);
});

document.addEventListener('pointercancel', (e) => {
  const press = presses.get(e.pointerId);
  if (!press) return;
  clearTimeout(press.timer);
  presses.delete(e.pointerId);
  renderPeek();
});

// 길게 누르면 안드로이드가 메뉴를 띄우려 든다.
el.board.addEventListener('contextmenu', (e) => e.preventDefault());

document.addEventListener('keydown', (e) => {
  const n = Number(e.key);
  if (n >= 1 && n <= G.LANES) takeLane(n - 1);
});

// --- 배선 ---

el.restart.addEventListener('click', () => { Sound.play('click'); start(game.puzzle); });
el.retry.addEventListener('click', () => { Sound.play('click'); start(game.puzzle); });
// 안내를 걷어 사진만 남긴다. 다음 판은 아래의 새 판 단추로 연다.
el.photoView.addEventListener('click', () => { Sound.play('click'); el.result.hidden = true; });
el.newGame.addEventListener('click', () => { Sound.play('click'); newGame(); });
el.again.addEventListener('click', () => { Sound.play('click'); newGame(); });

window.SharedSheet.bind({ sheet: el.help, opener: el.helpOpen, closer: el.helpClose });

// --- 모음 ---

// 모음에서 보는 난이도. 판의 난이도와 따로 두어, 모음을 둘러봐도 지금 판이 바뀌지 않게 한다.
let albumLevel = game.level;

// 같은 색이 이어지는 코를 한 사각형으로 묶는다. 큰 그림이 백 장 넘게 있어 코마다
// 하나씩 그리면 한 번 여는 데 요소가 십만 개를 넘는다.
function thumb(picture) {
  const h = picture.rows.length;
  const w = picture.rows[0].length;
  const node = svg('svg', { class: 'album-thumb', viewBox: `0 0 ${w} ${h}`, 'aria-hidden': 'true', 'shape-rendering': 'crispEdges' });
  picture.rows.forEach((row, y) => {
    let x = 0;
    while (x < w) {
      let end = x + 1;
      while (end < w && row[end] === row[x]) end++;
      svg('rect', { x, y, width: end - x, height: 1, fill: picture.palette[row[x]] }, node);
      x = end;
    }
  });
  return node;
}

function blank(picture) {
  return svg('svg', { class: 'album-thumb', viewBox: `0 0 ${picture.rows[0].length} ${picture.rows.length}`, 'aria-hidden': 'true' });
}

function renderAlbum() {
  for (const button of el.albumLevels.children) {
    button.setAttribute('aria-pressed', String(button.dataset.level === albumLevel));
    if (button.dataset.level === 'hidden') button.hidden = !hiddenUnlocked();
  }
  const photos = G.picturesFor(albumLevel).some((p) => p.photo);
  el.albumNote.textContent = t(photos ? 'knit.albumNotePhoto' : 'knit.albumNote', albumCount(albumLevel));
  const done = new Set(loadDone());
  el.albumGrid.replaceChildren();
  G.picturesFor(albumLevel).forEach((picture, index) => {
    const known = done.has(picture.id);
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'album-item';
    item.disabled = !known;
    item.appendChild(known ? thumb(picture) : blank(picture));
    const label = document.createElement('span');
    label.className = 'album-name';
    // 안 뜬 그림은 이름도 감춘다. 무엇이 나올지 모르는 것이 한 판을 여는 재미다.
    label.textContent = known ? t(`knit.pic.${picture.id}`) : '?';
    if (!known) item.setAttribute('aria-label', t('knit.albumLocked'));
    item.appendChild(label);
    if (known) {
      item.addEventListener('click', () => {
        Sound.play('click');
        if (picture.photo) showAlbumPhoto(picture, index);
        else knitFromAlbum(index);
      });
    }
    el.albumGrid.appendChild(item);
  });
}

for (const level of G.LEVEL_NAMES) {
  const button = document.createElement('button');
  button.className = 'pick';
  button.type = 'button';
  button.dataset.level = level;
  button.textContent = t(LEVEL_LABEL[level]);
  button.addEventListener('click', () => {
    if (level === albumLevel) return;
    albumLevel = level;
    Sound.play('click');
    renderAlbum();
  });
  el.albumLevels.appendChild(button);
}

function knitFromAlbum(index) {
  albumSheet.close();
  if (albumLevel !== game.level) selectLevel(albumLevel);
  newGame(index);
}

// 원본 사진을 보는 동안에는 목록과 난이도 단추를 감추고, 단추를 돌아가기·다시 뜨기로 바꾼다.
let albumPick = null;

function setAlbumPhoto(open) {
  el.albumPhoto.hidden = !open;
  el.albumGrid.hidden = open;
  el.albumLevels.hidden = open;
  el.albumNote.hidden = open;
  el.albumBack.hidden = !open;
  el.albumAgain.hidden = !open;
  el.albumClose.hidden = open;
}

function showAlbumPhoto(picture, index) {
  albumPick = index;
  const old = el.albumPhoto.querySelector('svg');
  if (old) old.remove();
  el.albumPhotoImg.hidden = false;
  // 오프라인에서 받은 적 없는 사진이면 뜬 그림을 대신 크게 보여준다.
  el.albumPhotoImg.onerror = () => {
    el.albumPhotoImg.hidden = true;
    if (albumPick === index && !el.albumPhoto.querySelector('svg')) el.albumPhoto.appendChild(thumb(picture));
  };
  el.albumPhotoImg.src = picture.photo;
  el.albumPhotoImg.alt = t(`knit.pic.${picture.id}`);
  setAlbumPhoto(true);
}

el.albumBack.addEventListener('click', () => { Sound.play('click'); setAlbumPhoto(false); });
el.albumAgain.addEventListener('click', () => { Sound.play('click'); knitFromAlbum(albumPick); });

const albumSheet = window.SharedSheet.bind({
  sheet: el.album,
  opener: el.albumOpen,
  closer: el.albumClose,
  onOpen: () => { albumLevel = game.level; setAlbumPhoto(false); renderAlbum(); },
});

function bindSoundToggle(node, key, apply) {
  node.setAttribute('aria-pressed', String(Sound.prefs[key]));
  node.addEventListener('click', () => {
    const on = !Sound.prefs[key];
    apply(on);
    node.setAttribute('aria-pressed', String(on));
    Sound.play('click');
  });
}

bindSoundToggle(el.toggleBgm, 'bgm', (on) => Sound.setBgm(on));
bindSoundToggle(el.toggleSfx, 'sfx', (on) => Sound.setSfx(on));

window.SharedIcons.paint();
buildLevelPicker();
showWins();
newGame();
setInterval(tick, TICK_MS);

})();
