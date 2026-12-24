'use strict';

// 화면과 조작. 규칙은 rules.js, 풀이와 힌트는 solver.js, 판은 generator.js가 들고 있고
// 여기서는 그것들을 부르고 그린다.
(function () {

const R = window.MineDungeonRules;
const S = window.MineDungeonSolver;
const G = window.MineDungeonGenerator;
const Art = window.MineDungeonArt;
const Sound = window.MineDungeonSound;
const t = SharedI18n.t;
const NS = 'http://www.w3.org/2000/svg';

const SAVE_KEY = 'web-games.minedungeon';
// 규칙이나 체력 값을 고치면 올린다. 옛 규칙으로 두던 판을 새 규칙으로 다시 두면 여는 순간
// 져 있을 수 있다. 두던 판만 버리고 지난 층 기록은 그대로 읽는다.
const RULES = 2;
const GAP = 2;
// 높이에 맞추느라 칸을 이보다 줄이지는 않는다. 모자라면 아래 도구줄이 밀려나 스크롤된다 —
// 칸을 잘못 누르면 판이 끝나는 게임이라 한 화면에 다 넣는 것보다 칸 크기가 먼저다.
const MIN_CELL = 38;
const MAX_CELL = 58;
const OPEN = 'open';

const $ = (id) => document.getElementById(id);
const el = {
  app: document.querySelector('.app'),
  floors: $('floors'), legend: $('legend'), status: document.querySelector('.status'),
  hp: $('hp'), xp: $('xp'), hpPips: $('hp-pips'), xpPips: $('xp-pips'), levelUp: $('level-up'),
  board: $('board'), toast: $('toast'), modes: $('modes'),
  hint: $('hint'), same: $('same'), newGame: $('new-game'),
  result: $('result'), resultTitle: $('result-title'), resultNote: $('result-note'), resultActions: $('result-actions'),
};

let game = null;   // { floor, seed, board, state, marks, log, hints, ups }
let cells = [];    // 칸마다 { node, foe, num, mark }
let mode = OPEN;
let risky = -1;    // 한 번 더 누르면 여는 칸

// --- 저장 ---
//
// 두던 판은 씨앗이 아니라 판째 적는다. 씨앗만 적으면 층의 자료나 생성기를 고친 배포 뒤에 다른
// 판이 나와 적어 둔 수가 어긋난다. 상태는 적지 않고 둔 수(log)를 처음부터 다시 둔다.

function load() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch { return {}; }
}

const saved = load();
const done = new Set(Array.isArray(saved.done) ? saved.done : []);

function save() {
  const over = game.state.won || game.state.lost;
  const now = over ? null : {
    rules: RULES, seed: game.seed, board: game.board, log: game.log, marks: game.marks, hints: game.hints,
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ floor: game.floor, done: [...done], now }));
  } catch { /* 무시 */ }
}

function replay(game, log) {
  for (const step of log) {
    if (step < 0) { if (R.levelUp(game.state)) game.ups += 1; } else R.openCell(game.state, step);
    game.log.push(step);
  }
}

// --- 말 ---

function toast(html) { el.toast.innerHTML = `<span>${html}</span>`; }

const join = (parts) => parts.filter(Boolean).join(' ');

// 후보를 짧게 적는다. 셋 넘게 이어지면 0~3처럼 줄인다.
function markText(mask) {
  const list = [];
  for (let lv = 0; lv <= R.TOP; lv++) if (mask & S.bit(lv)) list.push(lv);
  if (list.length > 2 && list[list.length - 1] - list[0] === list.length - 1) {
    return `${list[0]}~${list[list.length - 1]}`;
  }
  return list.join(' ');
}

// --- 판 만들기 ---

function measure({ w, h }) {
  const room = el.board.parentElement.clientWidth;
  const pad = getComputedStyle(document.body);
  const rest = el.app.offsetHeight - el.board.offsetHeight
    + parseFloat(pad.paddingTop) + parseFloat(pad.paddingBottom);
  const wide = Math.floor((room - GAP * (w - 1)) / w);
  const tall = Math.floor((window.innerHeight - rest - GAP * (h - 1)) / h);
  return Math.min(MAX_CELL, wide, Math.max(MIN_CELL, tall));
}

function build() {
  const { board } = game;
  el.board.textContent = '';
  el.board.style.gridTemplateColumns = `repeat(${board.w}, auto)`;
  el.board.classList.toggle('mixed', new Set(board.kinds).size > 1);
  cells = board.levels.map((_, i) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = `cell k-${board.kinds[i]}`;
    node.dataset.i = i;
    const foe = document.createElementNS(NS, 'svg');
    foe.setAttribute('class', 'foe');
    foe.setAttribute('viewBox', '0 0 48 48');
    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.innerHTML = Art.kind(board.kinds[i]);
    const num = document.createElement('span');
    num.className = 'num';
    const mark = document.createElement('span');
    mark.className = 'mark';
    node.append(foe, kind, num, mark);
    el.board.append(node);
    return { node, foe, num, mark };
  });
  fitBoard();
}

function fitBoard() {
  el.board.style.setProperty('--cell', `${measure(game.board)}px`);
  SharedSnap.snap(el.board);
}

// --- 그리기 ---

function pips(node, on, all) {
  while (node.children.length < all) {
    const pip = document.createElement('span');
    pip.className = 'pip';
    node.append(pip);
  }
  while (node.children.length > all) node.lastChild.remove();
  Array.from(node.children).forEach((pip, k) => pip.classList.toggle('on', k < on));
}

function paint() {
  const { state, board, marks } = game;
  const over = state.won || state.lost;
  cells.forEach(({ node, foe, num, mark }, i) => {
    const open = Boolean(state.open[i]);
    const level = board.levels[i];
    const clue = open ? R.clue(state, i) : 0;
    const killer = game.killer === i;
    node.classList.toggle('open', open);
    node.classList.toggle('slain', open && level > 0 && !killer);
    node.classList.toggle('killer', killer);
    node.classList.toggle('has-num', clue > 0);
    if (open && level && !foe.childNodes.length) foe.innerHTML = Art.figure(level);
    num.textContent = clue ? String(clue) : '';
    const text = open ? '' : markText(marks[i]);
    mark.textContent = text;
    mark.classList.toggle('many', text.length > 3);
    const at = { r: Math.floor(i / board.w) + 1, c: (i % board.w) + 1, level, clue, marks: text };
    node.setAttribute('aria-label', t(killer ? 'md.cell.shown'
      : open ? (level ? 'md.cell.foe' : 'md.cell.open')
        : text ? 'md.cell.marked' : 'md.cell.hidden', at));
  });

  const need = R.need(state);
  el.hp.textContent = t('md.of', { now: state.hp, all: state.max });
  el.xp.textContent = t('md.of', { now: state.xp, all: need });
  pips(el.hpPips, state.hp, state.max);
  pips(el.xpPips, state.xp, need);
  el.levelUp.disabled = !R.canLevel(state);
  el.hint.disabled = over;
  el.board.classList.toggle('over', over);

  // 후보 단추가 남은 마릿수도 들고 있다. 줄을 따로 두면 그만큼 칸이 작아진다.
  const rest = R.tally(state);
  for (const node of el.modes.children) {
    const level = Number(node.dataset.mode);
    if (!level) continue;
    node.querySelector('i').textContent = String(rest[level]);
    node.classList.toggle('gone', !rest[level]);
    node.setAttribute('aria-label', t('md.mode.markLeft', { level, count: rest[level] }));
  }
}

function paintFloors() {
  Array.from(el.floors.children).forEach((node, k) => {
    node.setAttribute('aria-pressed', String(k === game.floor));
    node.classList.toggle('done', done.has(k));
    node.setAttribute('aria-label', t(done.has(k) ? 'md.floorDone' : 'md.floor', { n: k + 1 }));
  });
}

function paintModes() {
  for (const node of el.modes.children) node.setAttribute('aria-pressed', String(node.dataset.mode === String(mode)));
}

function clearGlow() {
  for (const { node } of cells) node.classList.remove('reach', 'lit', 'source');
}

function glow(list, name) {
  for (const i of list) cells[i].node.classList.add(name);
}

function pop(list) {
  for (const i of list) {
    const { node } = cells[i];
    node.classList.add('pop');
    setTimeout(() => node.classList.remove('pop'), 220);
  }
}

// --- 층과 판 ---

function dressFloor() {
  const floor = G.FLOORS[game.floor];
  el.legend.innerHTML = floor.clues
    .map((name) => `<p class="k-${name}">${Art.kind(name)}<span>${t(`md.clue.${name}`)}</span></p>`).join('');
  el.modes.textContent = '';
  const add = (value, html, label) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = value === OPEN ? 'mode open-mode' : 'mode';
    node.dataset.mode = value;
    node.innerHTML = html;
    node.setAttribute('aria-label', label);
    node.addEventListener('click', () => { setMode(value); Sound.play('click'); });
    el.modes.append(node);
  };
  add(OPEN, `${Art.lantern()}<span>${t('md.mode.open')}</span>`, t('md.mode.open'));
  add(0, '<b>0</b>', t('md.mode.empty'));
  floor.counts.forEach((_, k) => add(k + 1, `<b>${k + 1}</b><span class="left">${Art.foe(k + 1)}<i></i></span>`, ''));
}

function setMode(value) {
  mode = value;
  risky = -1;
  paintModes();
}

function begin(floor, made, now) {
  game = {
    floor, seed: made.seed, board: made.board,
    state: R.start(made.board),
    marks: now ? now.marks : new Array(made.board.levels.length).fill(0),
    log: [], hints: now ? now.hints : 0, ups: 0, killer: -1,
  };
  if (now) replay(game, now.log);
  el.result.hidden = true;
  dressFloor();
  setMode(OPEN);
  build();
  paint();
  paintFloors();
  toast(t('md.say.start'));
  // 말이 들어간 뒤에야 판 둘레의 높이가 정해진다.
  fitBoard();
  save();
}

const fresh = (floor) => begin(floor, G.make(floor, Math.floor(Math.random() * 2 ** 31)));
const again = () => begin(game.floor, { seed: game.seed, board: game.board });

// --- 두기 ---

function openCell(i) {
  const { state } = game;
  const mask = game.marks[i];
  if (mask && !R.bears(state, S.top(mask)) && risky !== i) {
    risky = i;
    clearGlow();
    glow([i], 'lit');
    toast(t('md.say.risky'));
    return;
  }
  risky = -1;
  const before = state.hp;
  const seen = R.openCell(state, i);
  if (!seen) return;
  game.log.push(i);
  for (const j of seen.opened) game.marks[j] = 0;
  clearGlow();
  if (seen.died) game.killer = i;
  paint();
  pop(seen.opened);
  if (seen.level) {
    Sound.play('hit', seen.level);
    el.status.classList.remove('hurt');
    void el.status.offsetWidth;
    el.status.classList.add('hurt');
    toast(join([
      seen.died ? '' : t('md.say.fight', { level: seen.level }),
      R.canLevel(state) ? `<b>${t('md.say.canLevel')}</b>` : '',
    ]));
  } else {
    Sound.play('open');
    toast('');
  }
  save();
  if (state.won) win();
  else if (state.lost) lose(seen, before);
}

function levelUp() {
  if (!R.levelUp(game.state)) return;
  game.log.push(-1);
  game.ups += 1;
  clearGlow();
  paint();
  Sound.play('levelUp');
  toast(t('md.say.levelUp', { max: game.state.max }));
  save();
  // 올려도 남은 괴물을 못 버티면 여기서 막힌다.
  if (game.state.lost) lose({ died: false }, game.state.hp);
}

function tap(i) {
  const { state } = game;
  // 끝난 판에서도 열린 숫자가 무엇을 세는지는 볼 수 있다.
  if (state.open[i]) {
    clearGlow();
    risky = -1;
    if (R.clue(state, i)) glow(R.scope(game.board, i).filter((j) => !state.open[j]), 'reach');
    return;
  }
  if (state.won || state.lost) return;
  if (mode === OPEN) { openCell(i); return; }
  clearGlow();
  risky = -1;
  game.marks[i] ^= S.bit(Number(mode));
  Sound.play('mark');
  paint();
  save();
}

// --- 끝 ---

function showResult(title, note, actions) {
  el.resultTitle.textContent = title;
  el.resultNote.textContent = note;
  el.resultActions.textContent = '';
  actions.forEach(([label, run], k) => {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = k ? 'btn ghost' : 'btn';
    node.textContent = label;
    node.addEventListener('click', () => { Sound.play('click'); run(); });
    el.resultActions.append(node);
  });
  el.result.hidden = false;
}

function win() {
  const { floor, state } = game;
  const last = floor === G.FLOORS.length - 1;
  done.add(floor);
  save();
  paintFloors();
  Sound.play('win');
  toast('');
  const note = [t('md.winNote', { ups: game.ups, hp: state.hp, max: state.max })];
  if (game.hints) note.push(t('md.winHints', { count: game.hints }));
  const more = [t('ui.again'), () => fresh(floor)];
  showResult(t(last ? 'md.winLast' : 'md.win', { n: floor + 1 }), note.join(' '),
    last ? [more] : [[t('md.nextFloor'), () => fresh(floor + 1)], more]);
}

function lose(seen, before) {
  Sound.play('lose');
  toast('');
  showResult(t(seen.died ? 'md.lose' : 'md.stuck'),
    seen.died ? t('md.loseNote', { level: seen.level, hp: before }) : t('md.stuckNote', { hp: game.state.hp }),
    [[t('md.sameBoard'), again], [t('ui.newBoard'), () => fresh(game.floor)]]);
}

// --- 힌트 ---

function hint() {
  const { state, marks } = game;
  if (state.won || state.lost) return;
  const step = S.hint(state, marks);
  game.hints += 1;
  clearGlow();
  risky = -1;
  Sound.play('hint');
  if (step.kind === 'wrong') {
    for (const i of step.cells) marks[i] = 0;
    paint();
    glow(step.cells, 'lit');
    toast(t('md.hint.wrong'));
  } else if (step.kind === 'marks') {
    for (const [i, mask] of step.cells) marks[i] = mask;
    paint();
    glow(step.why.at, 'source');
    glow(step.cells.map(([i]) => i), 'lit');
    const masks = new Set(step.cells.map(([, mask]) => mask));
    const [mask] = masks;
    const got = masks.size === 1 && mask === 1 ? t('md.hint.gotEmpty')
      : masks.size === 1 && S.low(mask) === S.top(mask) ? t('md.hint.gotExact', { level: S.top(mask) })
        : t('md.hint.gotRange');
    toast(join([t(`md.why.${step.why.code}`, { value: step.why.value }), got]));
  } else if (step.kind === 'open') {
    glow([step.cell], 'lit');
    toast(step.worst ? t('md.hint.fight', { worst: step.worst }) : t('md.hint.free'));
  } else toast(t(step.kind === 'levelUp' ? 'md.hint.levelUp' : 'md.hint.dead'));
  save();
}

// --- 묶기 ---

el.board.addEventListener('click', (event) => {
  const node = event.target.closest('.cell');
  if (node) tap(Number(node.dataset.i));
});
el.levelUp.addEventListener('click', levelUp);
el.hint.addEventListener('click', hint);
el.same.addEventListener('click', () => { Sound.play('click'); again(); });
el.newGame.addEventListener('click', () => { Sound.play('click'); fresh(game.floor); });

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || !game) return;
  const at = cells.findIndex(({ node }) => node === document.activeElement);
  const { w } = game.board;
  const move = { ArrowUp: -w, ArrowDown: w, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (move && at >= 0) {
    const next = at + move;
    const wraps = Math.abs(move) === 1 && Math.floor(next / w) !== Math.floor(at / w);
    if (cells[next] && !wraps) cells[next].node.focus();
    event.preventDefault();
  } else if (/^[0-7]$/.test(event.key) && Number(event.key) <= G.FLOORS[game.floor].counts.length) setMode(Number(event.key));
  else if (event.key === 'Escape') setMode(OPEN);
  else if (event.key === 'l' || event.key === 'L') levelUp();
});

G.FLOORS.forEach((_, k) => {
  const node = document.createElement('button');
  node.type = 'button';
  node.className = 'floor';
  node.textContent = String(k + 1);
  node.addEventListener('click', () => {
    // 지금 층을 다시 누른 것은 대개 실수다. 두던 판을 날리지 않는다.
    if (k === game.floor) return;
    Sound.play('click');
    fresh(k);
  });
  el.floors.append(node);
});

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (game) fitBoard(); }, 150);
});

window.SharedSheet.bind({ sheet: $('help'), opener: $('help-open'), closer: $('help-close') });

function bindSoundToggle(node, key, apply) {
  node.setAttribute('aria-pressed', String(Sound.prefs[key]));
  node.addEventListener('click', () => {
    const on = !Sound.prefs[key];
    node.setAttribute('aria-pressed', String(on));
    apply(on);
    Sound.play('click');
  });
}

bindSoundToggle($('toggle-bgm'), 'bgm', (on) => Sound.setBgm(on));
bindSoundToggle($('toggle-sfx'), 'sfx', (on) => Sound.setSfx(on));

window.SharedIcons.paint();

const floorAt = G.FLOORS[saved.floor] ? saved.floor : 0;
if (saved.now && saved.now.board && saved.now.rules === RULES) begin(floorAt, saved.now, saved.now); else fresh(floorAt);

window.MineDungeonDebug = { game: () => game, tap, hint, levelUp, fresh };

})();
