'use strict';

// 화면과 조작. 규칙은 rules.js, 풀이와 힌트는 solver.js, 판은 generator.js가 들고 있고
// 여기서는 그것들을 부르고 그린다.
(function () {

const R = window.EyesBelowRules;
const S = window.EyesBelowSolver;
const G = window.EyesBelowGenerator;
const Art = window.EyesBelowArt;
const Sound = window.EyesBelowSound;
const t = SharedI18n.t;
const NS = 'http://www.w3.org/2000/svg';

const SAVE_KEY = 'web-games.minedungeon';
// 규칙이나 체력 값을 고치면 올린다. 옛 규칙으로 두던 판을 새 규칙으로 다시 두면 여는 순간
// 져 있을 수 있다. 두던 판만 버리고 지난 층 기록은 그대로 읽는다.
const RULES = 4;
const { GAP } = window.EyesBelowLayout;
const Floors = window.EyesBelowFloors;
const Guide = window.EyesBelowGuide;
const GuideView = window.EyesBelowGuideView;
const { ZONE_SIZE } = Floors;
const OPEN = 'open';

const $ = (id) => document.getElementById(id);
const el = {
  app: document.querySelector('.app'),
  head: document.querySelector('.head'), floors: $('floors'), status: document.querySelector('.status'),
  dock: document.querySelector('.dock'),
  hp: $('hp'), xp: $('xp'), hpPips: $('hp-pips'), xpPips: $('xp-pips'), levelUp: $('level-up'),
  moreUp: $('more-up'), moreDown: $('more-down'),
  wrap: $('board-wrap'), board: $('board'), chamber: $('chamber'), zone: $('zone'), zoneName: $('zone-name'), toast: $('toast'), modes: $('modes'),
  hint: $('hint'), same: $('same'), newGame: $('new-game'),
  result: $('result'), resultTitle: $('result-title'), resultNote: $('result-note'), resultActions: $('result-actions'), resultScene: $('result-scene'),
};

let game = null;   // { floor, plan, practice, seed, board, state, marks, log, hints, ups }
let cells = [];    // 칸마다 { node, foe, num, mark }
let floorNodes = [];
const zoneRows = []; // 구역마다 { row, gate }
let boss = null;    // 처음부터 보이는 보스 { node, power }. 없는 층에서는 null이다
let lights = null; // 판 위에 얹는 빛 { layer, halo, lamp }
let mode = OPEN;
let risky = -1;    // 한 번 더 누르면 여는 칸

// --- 저장 ---
//
// 둔 수(log)는 연 칸의 번호이고, 레벨업은 -1, 약초를 먹은 것은 -2에서 칸 번호를 뺀 값,
// 보이는 보스를 친 것은 STRIKE다.
//
// 두던 판은 씨앗이 아니라 판째 적는다. 씨앗만 적으면 층의 자료나 생성기를 고친 배포 뒤에 다른
// 판이 나와 적어 둔 수가 어긋난다. 상태는 적지 않고 둔 수(log)를 처음부터 다시 둔다.

const STRIKE = -1000;

function load() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch { return {}; }
}

const saved = load();
const done = new Set(Array.isArray(saved.done) ? saved.done : []);

function save() {
  // 연습은 적지 않는다. 연습하다 창을 닫아도 두던 판이 그대로 있다.
  if (game.practice) return;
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
    if (step === STRIKE) R.strike(game.state);
    else if (step < -1) R.eat(game.state, -step - 2);
    else if (step < 0) { if (R.levelUp(game.state)) game.ups += 1; } else R.openCell(game.state, step);
    game.log.push(step);
  }
}

// --- 말 ---

// 말할 것이 없을 때는 같은 자리에 이 층의 숫자가 무슨 뜻인지를 둔다. 줄을 따로 두면 그만큼
// 판이 밀려 내려간다.
function toast(html) {
  el.toast.innerHTML = html ? `<span>${html}</span>` : legend({ ...game.plan, clues: cluesNow() });
}

// 지금 숫자들의 뜻. 페이즈 보스를 치면 바뀐다.
const cluesNow = () => {
  const { sets } = game.board.boss || {};
  return sets ? sets[Math.min(game.state.hits, sets.length - 1)] : game.plan.clues;
};

// 단서처럼 이름과 뜻이 있지만 칸이 아니라 층에 걸린 것
const meaning = (name) => `<span>${Art.kind(name)}<span><b>${t(`md.clue.${name}`)}</b>${t(`md.mean.${name}`)}</span></span>`;

// 뜻이 둘까지는 풀어 적고, 셋부터는 이름만 늘어놓는다. 두 줄을 넘기면 판이 밀린다. 이름을 누르면
// 그림 설명이 다시 나온다 — 층에 걸린 규칙은 눌러 볼 칸이 없어 여기 말고는 다시 볼 자리가 없다.
function legend(floor) {
  const names = floor.clues.concat(floor.blur ? ['blur'] : [], Guide.traitsOf(floor));
  if (names.length < 3) return `<span class="legend">${names.map(meaning).join('')}</span>`;
  const short = names.map((name) => `<button type="button" data-item="${name}">${Art.kind(name)}<b>${t(`md.clue.${name}`)}</b></button>`).join('');
  return `<span class="legend"><span class="short">${short}</span><span>${t('md.tapMean')}</span></span>`;
}

const join = (parts) => parts.join(t('md.gap'));

// 후보를 짧게 적는다. 셋 넘게 이어지는 토막은 0~3처럼 줄이고, 그래도 토막이 넷을 넘으면 옆 칸을
// 덮으므로 두 줄로 접는다.
function markText(mask) {
  const runs = [];
  for (let lv = 0; lv <= R.LIMIT; lv++) {
    if (!(mask & S.bit(lv))) continue;
    const last = runs[runs.length - 1];
    if (last && last[1] === lv - 1) last[1] = lv; else runs.push([lv, lv]);
  }
  const parts = runs.flatMap(([a, b]) => (b - a > 1 ? [`${a}~${b}`] : a === b ? [a] : [a, b]));
  if (parts.length < 5) return parts.join(' ');
  return `${parts.slice(0, 3).join(' ')}\n${parts.slice(3).join(' ')}`;
}

// --- 판 만들기 ---

// 너비는 판을 감싼 .board-wrap에서 잰다. 그 안의 돌벽(.chamber)은 판의 크기를 따라가므로 거기서
// 재면 처음의 작은 크기가 그대로 굳는다 — 실제로 그래서 칸이 20px쯤으로 나간 적이 있다.
function measure({ w, h }) {
  const pad = getComputedStyle(document.body);
  const cell = window.EyesBelowLayout.cellSize({
    room: el.wrap.clientWidth,
    width: window.innerWidth,
    height: window.innerHeight,
    chrome: el.app.offsetHeight - el.board.offsetHeight + parseFloat(pad.paddingTop) + parseFloat(pad.paddingBottom),
    w, h,
  });
  // 연습에서는 말이 들어갈 자리를 남긴다. 380은 판을 뺀 줄들과 말 한 자리를 더한 어림이다.
  return game.practice ? Math.min(cell, Math.max(40, Math.floor((window.innerHeight - 380) / h) - GAP)) : cell;
}

// 칸마다 돌 모양을 고르는 수. 판을 다시 그려도 같은 칸은 같은 돌이어야 한다.
const chip = (i) => ((Math.imul(i + 1, 2654435761) ^ game.seed) >>> 9);

function build() {
  const { board } = game;
  el.board.textContent = '';
  el.board.style.gridTemplateColumns = `repeat(${board.w}, auto)`;
  cells = board.levels.map((_, i) => {
    const node = document.createElement('button');
    node.type = 'button';
    const kindName = board.kinds[i];
    const isWall = R.solid(kindName);
    node.className = isWall ? `cell wall${kindName === R.LAIR ? ' lair' : ''}` : 'cell';
    node.disabled = isWall;
    node.dataset.i = i;
    const foe = document.createElementNS(NS, 'svg');
    foe.setAttribute('class', 'foe');
    foe.setAttribute('viewBox', '0 0 48 48');
    const kind = document.createElement('span');
    kind.className = 'kind';
    if (kindName === 'herb') foe.innerHTML = Art.herbCell();
    const num = document.createElement('span');
    num.className = 'num';
    const mark = document.createElement('span');
    mark.className = 'mark';
    const rock = document.createElement('span');
    rock.className = 'rock';
    const pick = chip(i);
    node.style.setProperty('--slab', `var(--slab-${pick % Art.SLABS})`);
    node.style.setProperty('--ground', `var(--ground-${pick % Art.GROUNDS})`);
    if (pick % 5 === 0) node.style.setProperty('--prop', `var(--prop-${(pick >> 4) % Art.PROPS})`);
    node.append(foe, kind, num, mark, rock);
    el.board.append(node);
    return { node, foe, num, mark, kind };
  });
  dressClues();
  boss = board.boss && board.boss.at ? seat(board) : null;
  const layer = document.createElement('div');
  layer.className = 'lights';
  const halo = document.createElement('div');
  halo.className = 'halo';
  layer.append(halo);
  const lamp = document.createElement('div');
  lamp.className = 'lamp';
  lamp.innerHTML = Art.lamp();
  el.board.append(layer, lamp);
  lights = { layer, halo, lamp };
  fitBoard();
}

// 칸마다 지금 보여 줄 단서의 색과 표시를 입힌다.
function dressClues() {
  const { kinds } = game.state.board;
  el.board.classList.toggle('mixed', cluesNow().length > 1);
  cells.forEach(({ node, kind }, i) => {
    if (R.solid(kinds[i]) || node.dataset.kind === kinds[i]) return;
    node.classList.remove(`k-${node.dataset.kind}`);
    node.classList.add(`k-${kinds[i]}`);
    node.dataset.kind = kinds[i];
    kind.innerHTML = Art.kind(kinds[i]);
  });
}

// 네 칸을 깔고 앉은 보스. 칸이 아니라 판 위에 얹는 단추 하나다.
function seat(board) {
  const { at, kind, powers = [] } = board.boss;
  const node = document.createElement('button');
  node.type = 'button';
  node.className = 'boss';
  node.dataset.kind = kind;
  node.style.setProperty('--x', String(at[0] % board.w));
  node.style.setProperty('--y', String(Math.floor(at[0] / board.w)));
  node.innerHTML = `${Art.boss(kind)}<b class="boss-power"></b>${powers.length ? `<span class="boss-hits">${'<i></i>'.repeat(powers.length)}</span>` : ''}`;
  el.board.append(node);
  return { node, power: node.querySelector('.boss-power') };
}

// 등불을 지금 서 있는 칸(마지막에 연 칸)으로 옮긴다.
function moveLamp() {
  const { w } = game.board;
  const step = parseFloat(el.board.style.getPropertyValue('--cell')) + GAP;
  const x = (game.at % w) * step;
  const y = Math.floor(game.at / w) * step;
  for (const node of [lights.halo, lights.lamp]) node.style.transform = `translate(${x}px, ${y}px)`;
  el.board.style.setProperty('--at-x', `${x + step / 2}px`);
  el.board.style.setProperty('--at-y', `${y + step / 2}px`);
  // 강해질수록 멀리 비춘다.
  el.board.style.setProperty('--reach-cells', String(2.2 + (game.state.max - game.board.hp) * 0.2));
}

// 닫힌 칸이 밝힌 자리에서 얼마나 떨어졌나. 1이면 바로 옆이다.
function depths() {
  const { w, h, kinds } = game.board;
  const depth = Array.from(game.state.open, (open, i) => (open && !R.solid(kinds[i]) ? 0 : -1));
  let edge = depth.flatMap((d, i) => (d ? [] : [i]));
  for (let d = 1; edge.length; d++) {
    const next = [];
    for (const i of edge) {
      const x = i % w;
      const y = Math.floor(i / w);
      for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) {
        for (let a = Math.max(0, x - 1); a <= Math.min(w - 1, x + 1); a++) {
          const j = b * w + a;
          if (depth[j] < 0) { depth[j] = d; next.push(j); }
        }
      }
    }
    edge = next;
  }
  return depth;
}

// 판이 화면보다 길면(.tall) 위아래에 붙은 줄이 "몇 줄 더"를 적을 자리를 한 줄씩 늘 비워 둔다. 밀 때마다
// 생겼다 없어지면 판이 흔들린다. 사파리는 미는 동안 주소창이 접혀 높이가 바뀌므로, 같은 너비에서는
// 한번 정한 것을 도로 물리지 않는다.
let fittedWidth = 0;
function fitBoard(anew) {
  if (anew || window.innerWidth !== fittedWidth) el.app.classList.remove('tall');
  fittedWidth = window.innerWidth;
  el.board.style.setProperty('--cell', `${measure(game.board)}px`);
  if (!game.practice && el.app.offsetHeight > window.innerHeight) el.app.classList.add('tall');
  SharedSnap.snap(el.board);
  moveLamp();
  paintMore();
}

// 화면 밖에 줄이 남은 쪽에만 화살표와 줄 수를 띄운다. 판을 덮지 않고 붙은 줄 안에 적는다.
function paintMore() {
  const { above, below } = window.EyesBelowLayout.offscreen({
    top: el.board.getBoundingClientRect().top,
    cell: cells[0].node.offsetWidth,
    h: game.board.h,
    from: el.status.getBoundingClientRect().bottom,
    to: el.dock.getBoundingClientRect().top,
  });
  for (const [node, bar, n, way] of [[el.moreUp, el.status, above, 'up'], [el.moreDown, el.dock, below, 'down']]) {
    bar.classList.toggle('more-on', n > 0);
    const arrow = Art.chevron(way === 'up');
    if (n && node.dataset.n !== String(n)) node.innerHTML = `${arrow}<span>${t(`md.more.${way}`, { n })}</span>${arrow}`;
    node.dataset.n = String(n);
  }
}

let moreAsked = false;
function askMore() {
  if (moreAsked) return;
  moreAsked = true;
  requestAnimationFrame(() => { moreAsked = false; if (game) paintMore(); });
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
  const depth = depths();
  cells.forEach(({ node, foe, num, mark }, i) => {
    if (board.kinds[i] === R.LAIR) { node.setAttribute('aria-hidden', 'true'); return; }
    if (board.kinds[i] === R.WALL) {
      node.setAttribute('aria-label', t('md.cell.wall', { r: Math.floor(i / board.w) + 1, c: (i % board.w) + 1 }));
      return;
    }
    const open = Boolean(state.open[i]);
    const level = board.levels[i];
    const clue = open ? R.clue(state, i) : 0;
    const killer = game.killer === i;
    const herb = board.kinds[i] === 'herb';
    node.classList.toggle('open', open);
    node.classList.toggle('slain', open && level > 0 && !killer);
    node.classList.toggle('killer', killer);
    node.classList.toggle('has-num', clue > 0);
    node.classList.toggle('bare', open && clue === 0 && !level);
    node.classList.toggle('blurred', open && clue === null && !herb);
    node.classList.toggle('grown', open && herb);
    node.classList.toggle('used', state.used[i] === 1);
    node.classList.toggle('fog-1', depth[i] === 2);
    node.classList.toggle('fog-2', depth[i] > 2);
    if (open && level && !foe.childNodes.length) {
      foe.innerHTML = `<g class="alive">${Art.figure(level)}</g><g class="dead">${Art.remains(level)}</g>`;
    }
    num.textContent = clue === null ? (herb ? '' : '?') : clue ? String(clue) : '';
    const text = open ? '' : markText(marks[i]);
    mark.textContent = text;
    mark.classList.toggle('many', text.length > 3);
    const at = { r: Math.floor(i / board.w) + 1, c: (i % board.w) + 1, level, clue, marks: text };
    node.setAttribute('aria-label', t(killer ? 'md.cell.shown'
      : open ? (herb ? (state.used[i] ? 'md.cell.herbUsed' : 'md.cell.herb') : clue === null ? 'md.cell.blur' : level ? 'md.cell.foe' : 'md.cell.open')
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
  el.board.classList.toggle('dark', game.killer >= 0);
  moveLamp();

  const foe = R.lair(state);
  if (boss) {
    boss.node.dataset.left = String(foe.seals);
    boss.node.dataset.hits = String(Math.min(state.hits, 2));
    boss.node.classList.toggle('ready', R.canStrike(state));
    boss.node.classList.toggle('beaten', state.won);
    boss.power.textContent = String(foe.power);
    boss.node.querySelectorAll('.boss-hits i').forEach((dot, k) => dot.classList.toggle('on', k < state.hits));
    boss.node.setAttribute('aria-label', t(foe.seals ? 'md.cell.bossSealed' : 'md.cell.boss', { power: foe.power, n: foe.seals }));
  }

  // 후보 단추가 남은 마릿수도 들고 있다. 줄을 따로 두면 그만큼 칸이 작아진다.
  const rest = R.tally(state);
  for (const node of el.modes.children) {
    const level = Number(node.dataset.mode);
    if (!level) continue;
    node.querySelector('i').textContent = board.untold ? '?' : String(rest[level]);
    node.classList.toggle('gone', !board.untold && !rest[level]);
    node.setAttribute('aria-label', t(board.untold ? 'md.mode.mark' : 'md.mode.markLeft', { level, count: rest[level] }));
  }
}

function paintFloors() {
  const open = Floors.openZones([...done]);
  floorNodes.forEach((node, k) => {
    const locked = Math.floor(k / ZONE_SIZE) >= open;
    node.setAttribute('aria-pressed', String(k === game.floor));
    node.classList.toggle('done', done.has(k));
    node.disabled = locked;
    const label = t(locked ? 'md.floorLocked' : done.has(k) ? 'md.floorDone' : 'md.floor', { n: k + 1 });
    const { boss: chief } = G.FLOORS[k];
    node.setAttribute('aria-label', chief ? `${label}, ${t(`md.clue.${Guide.BOSSES[chief.kind]}`)}` : label);
  });
  // 여는 조건은 바로 다음 구역에만 적는다. 잠긴 줄마다 적으면 같은 말이 열아홉 번 나온다.
  zoneRows.forEach(({ row, gate }, z) => {
    row.classList.toggle('locked', z >= open);
    gate.hidden = z !== open;
    if (z !== open) return;
    const now = Floors.cleared([...done], z - 1);
    gate.textContent = t('md.gate', { name: t(`md.zone.${Art.ZONES[z - 1].name}`), left: Floors.GATE - now, now, all: Floors.GATE });
  });
}

function paintModes() {
  for (const node of el.modes.children) node.setAttribute('aria-pressed', String(node.dataset.mode === String(mode)));
}

function clearGlow() {
  for (const { node } of cells) node.classList.remove('reach', 'lit', 'source');
  if (boss) boss.node.classList.remove('lit');
}

function glow(list, name) {
  for (const i of list) cells[i].node.classList.add(name);
}

// --- 움직임 ---
//
// 클래스를 붙였다 떼기만 하고 그림은 CSS가 움직인다. 움직임을 줄인 기기에서는 그 규칙이
// 통째로 꺼지므로 여기서 따로 가리지 않는다.
function play(node, name, ms) {
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
  setTimeout(() => node.classList.remove(name), ms);
}

// 덮고 있던 돌이 부서진다. 한꺼번에 열릴 때는 연 칸에서 가까운 것부터 차례로 무너진다.
function crumble(list, from) {
  const { w } = game.board;
  for (const i of list) {
    if (game.board.levels[i]) continue;
    const far = Math.max(Math.abs((i % w) - (from % w)), Math.abs(Math.floor(i / w) - Math.floor(from / w)));
    cells[i].node.style.setProperty('--wait', `${far * 0.045}s`);
    play(cells[i].node, 'crumble', 360 + far * 45);
  }
}

function strike(i, level) {
  if (i >= 0) play(cells[i].node, 'fight', 800);
  play(el.status, 'hurt', 300);
  // 센 놈과 싸울 때만 방이 흔들린다. 늘 흔들리면 어지럽고 센 놈이 센 줄 모른다.
  if (level > 3) play(el.chamber, 'hurt', 300);
  const num = document.createElement('span');
  num.className = 'hit-num';
  num.textContent = `-${level}`;
  num.setAttribute('aria-hidden', 'true');
  num.style.transform = lights.lamp.style.transform;
  el.board.append(num);
  setTimeout(() => num.remove(), 820);
}

// --- 층과 판 ---

// 구역의 빛깔과 돌 그림을 CSS 변수로 내려보낸다.
function dressZone() {
  const zone = Art.zoneOf(game.floor);
  const page = document.documentElement.style;
  page.setProperty('--wall', zone.wall);
  page.setProperty('--joint', zone.joint);
  page.setProperty('--edge', zone.light);
  page.setProperty('--stone', zone.stone);
  page.setProperty('--floor', zone.floor);
  page.setProperty('--bricks', Art.wall(zone));
  for (let k = 0; k < Art.SLABS; k++) page.setProperty(`--slab-${k}`, Art.slab(zone, k));
  for (let k = 0; k < Art.GROUNDS; k++) page.setProperty(`--ground-${k}`, Art.ground(zone, k));
  page.setProperty('--block', Art.block(zone));
  for (let k = 0; k < Art.PROPS; k++) page.setProperty(`--prop-${k}`, Art.prop(zone, k));
  el.zoneName.textContent = game.practice ? t('md.practice') : t('md.zone', { n: game.floor + 1, name: t(`md.zone.${zone.name}`) });
}

function dressFloor() {
  const floor = game.plan;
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
  const { boss: chief } = game.board;
  const levels = floor.counts.map((_, k) => k + 1);
  if (chief && chief.kind === 'hidden') levels.push(chief.level);
  for (const level of levels) {
    add(level, `<b>${level}</b><span class="left">${Art.foe(level)}<i></i></span>`, '');
    if (chief && level === chief.keeper) el.modes.lastChild.classList.add('keeper');
  }
}

function setMode(value) {
  mode = value;
  risky = -1;
  paintModes();
}

// 두던 판을 다시 열 때는 그 판에 있는 것을 따른다. 보스가 없던 배포에서 두던 판에는 보스도, 그 층의
// 지금 마릿수도 없다.
function planOf(floor, board) {
  const { levels, boss: chief = null } = board;
  const hides = chief && chief.kind === 'hidden' ? chief.level : 0;
  const most = Math.max(...levels.filter((lv) => lv !== hides));
  const counts = Array.from({ length: most }, (_, k) => levels.filter((lv) => lv === k + 1).length);
  return { ...G.FLOORS[floor], boss: chief, counts };
}

function begin(floor, made, now, practice = false) {
  game = {
    floor, practice, plan: practice ? Guide.PRACTICE : planOf(floor, made.board), seed: made.seed, board: made.board,
    state: R.start(made.board),
    marks: now ? now.marks : new Array(made.board.levels.length).fill(0),
    log: [], hints: now ? now.hints : 0, ups: 0, killer: -1, at: made.board.start,
  };
  if (now) replay(game, now.log);
  const last = game.log.filter((step) => step >= 0).pop();
  if (last !== undefined) game.at = last;
  el.result.hidden = true;
  dressZone();
  dressFloor();
  setMode(OPEN);
  build();
  paint();
  paintFloors();
  toast('');
  // 말이 들어간 뒤에야 판 둘레의 높이가 정해진다.
  fitBoard(true);
  play(el.chamber, 'descend', 520);
  settleScroll();
  save();
  if (!practice) announce();
}

// 이 층에서 처음 만나는 것을 알린다. 방이 다 올라온 뒤에 띄워 무엇이 달라졌는지 먼저 보이게 한다.
function announce() {
  const { state, board } = game;
  if (state.won || state.lost) return;
  const room = window.innerHeight - el.status.offsetHeight - el.dock.offsetHeight;
  // 한 줄도 다 가려지지 않을 만큼만 넘치는 판은 굳이 알리지 않는다.
  const cell = cells[0].node.offsetHeight;
  const tall = board.h * (cell + GAP) > room + cell / 2;
  const items = Guide.due(game.floor, GuideView.seen(), { done: [...done], tall }).filter((id) => board.boss || !id.startsWith('boss'));
  const at = game;
  if (items.length) setTimeout(() => { if (game === at) GuideView.show(items); }, 560);
}

// 연습 판을 깔고, 끝나면 두던 판을 둔 수 그대로 되돌린다.
let kept = null;
function practise() {
  if (!game || !game.practice) kept = game;
  const back = kept && !kept.state.won && !kept.state.lost ? kept : null;
  begin(0, { seed: 1, board: Guide.practiceBoard() }, null, true);
  GuideView.startTour({
    app: el.app,
    endLabel: back ? 'md.tour.resume' : 'md.tour.start',
    read: () => ({ state: game.state, marks: game.marks, mode }),
    onEnd: () => {
      if (back) begin(back.floor, back, { marks: back.marks, log: back.log, hints: back.hints });
      else fresh(kept ? kept.floor : 0);
      kept = null;
    },
  });
}

// 판이 화면보다 길면 머리줄을 밀어 올려 체력 줄부터 보이게 하고, 등불이 선 자리까지 내려간다.
// 처음 여는 순간에는 머리줄을 그대로 둔다.
let opened = false;
function settleScroll() {
  if (opened && el.app.offsetHeight > window.innerHeight) window.scrollTo(0, el.head.offsetHeight + 4);
  opened = true;
  reveal([game.at]);
}

// 위아래에 붙은 줄 사이로 칸들이 보이게 민다. 긴 판에서는 힌트가 짚은 칸이 화면 밖일 수 있다.
// 이미 보이면 움직이지 않고, 둘레 한 줄까지 함께 보이게 한다.
function reveal(list, smooth) {
  if (!list.length) return;
  const boxes = list.map((i) => cells[i].node.getBoundingClientRect());
  const around = boxes[0].height + GAP;
  const above = Math.min(...boxes.map((box) => box.top)) - el.status.offsetHeight;
  const below = Math.max(...boxes.map((box) => box.bottom)) - (window.innerHeight - el.dock.offsetHeight);
  // 다 들지 않으면 둘레 한 줄을 먼저 포기하고, 그래도 넘치면 위쪽을 보인다.
  const by = above < around ? Math.min(0, Math.max(above - around, below))
    : below > -around ? Math.max(0, Math.min(below + around, above)) : 0;
  if (!by) return;
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollBy({ top: by, behavior: smooth && !still ? 'smooth' : 'auto' });
}

const fresh = (floor) => begin(floor, G.make(floor, Math.floor(Math.random() * 2 ** 31)));
const again = () => begin(game.floor, { seed: game.seed, board: game.board });

// --- 두기 ---

function openCell(i) {
  const { state } = game;
  // 다 잡아 없는 레벨은 적은 뒤에 사라졌어도 후보에 남아 있다. 걷어 내지 않으면 안전한 칸에서 막아선다.
  // 남은 수를 숨긴 층에서는 걷어 내지 않는다. 막아서지 않는 것으로 숨긴 것이 새어 나간다.
  const mask = game.board.untold ? game.marks[i] : R.tally(state).reduce((m, count, lv) => (count ? m : m & ~S.bit(lv)), game.marks[i]);
  if (mask && !R.bears(state, S.top(mask)) && risky !== i) {
    risky = i;
    clearGlow();
    glow([i], 'lit');
    toast(t('md.say.risky'));
    return;
  }
  risky = -1;
  const before = state.hp;
  const seals = boss ? R.lair(state).seals : 0;
  const seen = R.openCell(state, i);
  if (!seen) return;
  game.log.push(i);
  game.at = i;
  for (const j of seen.opened) game.marks[j] = 0;
  clearGlow();
  if (seen.died) game.killer = i;
  paint();
  crumble(seen.opened, i);
  if (seen.level) {
    Sound.play('hit', seen.level);
    if (!seen.died) strike(i, seen.level);
    const left = boss ? R.lair(state).seals : 0;
    const say = left < seals ? [left ? t('md.say.sealBroken', { n: left }) : t('md.say.sealsGone')] : [];
    if (left < seals) play(boss.node, 'cracked', 500);
    if (R.canLevel(state)) say.push(`<b>${t('md.say.canLevel')}</b>`);
    toast(join(say));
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
  play(el.board, 'flare', 720);
  play(el.status, 'up', 420);
  toast(t('md.say.levelUp', { max: game.state.max }));
  save();
  // 올려도 남은 괴물을 못 버티면 여기서 막힌다.
  if (game.state.lost) lose({ died: false }, game.state.hp);
}

function eatHerb(i) {
  const { state } = game;
  clearGlow();
  const gain = Math.min(R.HEAL, state.max - state.hp);
  if (state.used[i] || !gain) { risky = -1; toast(t(state.used[i] ? 'md.say.herbUsed' : 'md.say.herbFull')); return; }
  if (gain < R.HEAL && risky !== i) {
    risky = i;
    glow([i], 'lit');
    toast(t('md.say.herbWaste', { n: gain }));
    return;
  }
  risky = -1;
  if (!R.eat(state, i)) return;
  game.log.push(-i - 2);
  paint();
  Sound.play('eat');
  play(el.status, 'up', 420);
  toast(t('md.say.herb', { n: gain }));
  save();
  if (state.lost) lose({ died: false }, state.hp);
}

function hitBoss() {
  const { state } = game;
  if (state.won || state.lost) return;
  clearGlow();
  risky = -1;
  const foe = R.lair(state);
  if (foe.seals) { toast(t('md.say.sealed', { n: foe.seals, level: game.board.boss.keeper })); return; }
  if (!R.canStrike(state)) { toast(t('md.say.tooWeak', { power: foe.power })); return; }
  const seen = R.strike(state);
  game.log.push(STRIKE);
  for (const j of seen.opened) game.marks[j] = 0;
  dressClues();
  paint();
  Sound.play('hit', seen.power);
  strike(-1, seen.power);
  play(boss.node, 'struck', 500);
  crumble(seen.opened, game.board.boss.at[0]);
  toast(state.won ? '' : t('md.say.phase', { list: cluesNow().map((name) => t(`md.clue.${name}`)).join(', ') }));
  save();
  if (state.won) win();
  else if (state.lost) lose({ died: false }, state.hp);
  // 층을 건너뛰며 온 사람은 바뀐 단서를 여기서 처음 만날 수 있다.
  else {
    const news = cluesNow().filter((name) => !GuideView.seen().has(name));
    if (news.length) setTimeout(() => GuideView.show(news), 560);
  }
}

function tap(i) {
  const { state } = game;
  if (state.open[i] && game.board.kinds[i] === 'herb' && !state.won && !state.lost) { eatHerb(i); return; }
  // 끝난 판에서도 열린 숫자가 무엇을 세는지는 볼 수 있다.
  if (state.open[i]) {
    clearGlow();
    risky = -1;
    const clue = R.clue(state, i);
    if (clue) glow(R.scope(state.board, i).filter((j) => !state.open[j]), 'reach');
    if (clue !== 0) toast(`<span class="legend">${meaning(state.board.kinds[i])}</span>`);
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

function showResult(scene, title, note, actions) {
  el.resultScene.innerHTML = scene;
  el.resultTitle.textContent = title;
  el.resultNote.innerHTML = note;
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
  if (game.practice) return;
  const { floor, state } = game;
  const last = floor === G.FLOORS.length - 1;
  SharedDailyUI.report('eyesbelow', { floor: floor + 1, hints: game.hints });
  const before = Floors.openZones([...done]);
  done.add(floor);
  const open = Floors.openZones([...done]);
  save();
  paintFloors();
  Sound.play('win');
  toast('');
  const note = [t('md.winNote', { ups: game.ups, hp: state.hp, max: state.max })];
  if (game.hints) note.push(t('md.winHints', { count: game.hints }));
  const more = [t('ui.again'), () => fresh(floor)];
  const to = Floors.nextFloor(floor, [...done]);
  if (open > before) note.push(t('md.winOpen', { name: t(`md.zone.${Art.ZONES[open - 1].name}`) }));
  else if (!last && to !== floor + 1) note.push(t('md.winGate', { left: Floors.GATE - Floors.cleared([...done], Math.floor(floor / ZONE_SIZE)) }));
  const next = Art.zoneOf(last ? floor : to);
  showResult(last ? Art.treasure(next) : Art.stairs(next), t(last ? 'md.winLast' : game.board.boss ? 'md.winBoss' : 'md.win', { n: floor + 1 }), join(note),
    last ? [more] : [[to === floor + 1 ? t('md.nextFloor') : t('md.goFloor', { n: to + 1 }), () => fresh(to)], more]);
}

function lose(seen, before) {
  Sound.play('lose');
  toast('');
  showResult(seen.died ? Art.darkness() : Art.rubble(Art.zoneOf(game.floor)), t(seen.died ? 'md.lose' : 'md.stuck'),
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
  } else if (step.kind === 'eat') {
    glow([step.cell], 'lit');
    risky = step.cell; // 먹으라고 해 놓고 넘친다고 막아서지 않는다
    toast(t('md.hint.eat'));
  } else if (step.kind === 'strike') {
    boss.node.classList.add('lit');
    toast(t('md.hint.strike', { power: R.lair(state).power }));
    reveal(game.board.boss.at, true);
  } else toast(t(step.kind === 'levelUp' ? 'md.hint.levelUp' : 'md.hint.dead'));
  reveal(cells.flatMap(({ node }, i) => (node.matches('.lit, .source') ? [i] : [])), true);
  save();
  // 힌트가 적은 노란 숫자를 처음 볼 때 한 번
  if (step.kind === 'marks' && !GuideView.seen().has('range')) GuideView.show(['range']);
}

// --- 묶기 ---

// 판이 미끄러지는 동안의 두드림은 멈추려는 것이거나, 누르려던 칸이 이미 지나간 것이다. 열면
// 되돌릴 수 없으므로 받지 않는다.
let slid = -Infinity;
window.addEventListener('scroll', () => { slid = performance.now(); askMore(); }, { passive: true });

el.board.addEventListener('click', (event) => {
  const node = event.target.closest('.cell, .boss');
  // 자판으로 누른 것(detail이 0)은 자리를 잘못 짚을 일이 없다.
  if (!node || (event.detail && performance.now() - slid <= 120)) return;
  if (node.matches('.boss')) hitBoss(); else tap(Number(node.dataset.i));
});
el.toast.addEventListener('click', (event) => {
  const node = event.target.closest('[data-item]');
  if (node) GuideView.show([node.dataset.item]);
});
el.levelUp.addEventListener('click', levelUp);
el.hint.addEventListener('click', hint);
el.same.addEventListener('click', () => { Sound.play('click'); floorSheet.close(); again(); });
el.newGame.addEventListener('click', () => { Sound.play('click'); floorSheet.close(); fresh(game.floor); });

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || !game || game.practice) return;
  const at = cells.findIndex(({ node }) => node === document.activeElement);
  const { w } = game.board;
  const move = { ArrowUp: -w, ArrowDown: w, ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (move && at >= 0) {
    // 벽은 건너뛴다.
    let next = at + move;
    while (cells[next] && cells[next].node.disabled) next += move;
    const wraps = Math.abs(move) === 1 && Math.floor(next / w) !== Math.floor(at / w);
    if (cells[next] && !wraps) cells[next].node.focus();
    event.preventDefault();
  } else if (/^[0-7]$/.test(event.key) && Number(event.key) <= game.plan.counts.length) setMode(Number(event.key));
  else if (event.key === 'Escape') setMode(OPEN);
  else if (event.key === 'l' || event.key === 'L') levelUp();
});

// 구역마다 한 줄, 그 안에서 다섯 층이 한 단씩 내려간다.
Art.ZONES.forEach((zone, z) => {
  const row = document.createElement('div');
  row.className = 'zone-row';
  row.style.setProperty('--step', zone.stone);
  row.style.setProperty('--step-edge', zone.light);
  const name = document.createElement('span');
  name.className = 'zone-label';
  name.textContent = t(`md.zone.${zone.name}`);
  name.insertAdjacentHTML('afterbegin', Art.lock());
  const gate = document.createElement('p');
  gate.className = 'zone-gate';
  row.append(gate, name);
  zoneRows.push({ row, gate });
  for (let k = z * ZONE_SIZE; k < (z + 1) * ZONE_SIZE; k++) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'floor';
    node.style.setProperty('--drop', `${(k % ZONE_SIZE) * 3}px`);
    node.textContent = String(k + 1);
    node.addEventListener('click', () => {
      // 지금 층을 다시 누른 것은 대개 실수다. 두던 판을 날리지 않는다.
      if (k === game.floor) return;
      Sound.play('click');
      floorSheet.close();
      fresh(k);
    });
    if (G.FLOORS[k].boss) node.insertAdjacentHTML('beforeend', Art.kind(Guide.BOSSES[G.FLOORS[k].boss.kind]));
    floorNodes.push(node);
    row.append(node);
  }
  el.floors.append(row);
});

$('help-clues').innerHTML = [...Object.keys(R.CLUES), 'apart', 'untold', ...Object.values(Guide.BOSSES)].map(meaning).join('');

// 방이 올라오는 동안에는 판의 자리가 어긋나 있다. 다 올라온 뒤에 남은 줄을 다시 센다.
el.chamber.addEventListener('animationend', askMore);

let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (game) fitBoard(); }, 150);
});

const floorSheet = window.SharedSheet.bind({ sheet: $('floor-sheet'), opener: el.zone, closer: $('floor-close'),
  onOpen: () => floorNodes[game.floor].scrollIntoView({ block: 'center' }) });
const helpSheet = window.SharedSheet.bind({ sheet: $('help'), opener: $('help-open'), closer: $('help-close') });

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
for (const slot of el.zone.querySelectorAll('.torch-slot')) slot.innerHTML = Art.torch();

// 두던 판은 잠긴 층이어도 이어 한다. 새로 시작할 때만 열린 구역으로 돌린다.
GuideView.bindTour(el.app);
GuideView.paintIndex($('guide-index'), () => helpSheet.close());
$('tour-again').addEventListener('click', () => { Sound.play('click'); helpSheet.close(); practise(); });

// 안내가 생기기 전부터 하던 사람에게는 연습을 들이밀지 않고, 이미 만난 것도 새것으로 치지 않는다.
const begun = saved.now && Array.isArray(saved.now.log) && saved.now.log.length > 0;
const isNew = !GuideView.load() && !done.size && !begun;
if (!GuideView.seen().size && !isNew) {
  const played = [...done, ...(begun ? [saved.floor] : [])].filter((floor) => G.FLOORS[floor]);
  GuideView.remember(['sum', ...Guide.known(played, { done: [...done], hints: begun ? saved.now.hints : 0 })]);
}

const floorAt = G.FLOORS[saved.floor] ? saved.floor : 0;
if (isNew) practise();
else if (saved.now && saved.now.board && saved.now.rules === RULES) begin(floorAt, saved.now, saved.now);
else fresh(Math.floor(floorAt / ZONE_SIZE) < Floors.openZones([...done]) ? floorAt : 0);

window.EyesBelowDebug = { game: () => game, practise, tap, hint, levelUp, fresh };

})();
