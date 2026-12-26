'use strict';

(function () {

const Art = window.RoomArt;
const Tags = window.RoomTags;
const Scene = window.RoomScene;
const Rules = window.RoomRules;
const G = window.RoomGenerator;
const Solver = window.RoomSolver;
const Sound = window.RoomSound;
const t = SharedI18n.t;
const $ = (id) => document.getElementById(id);

const LEVEL_KEY = 'web-games.roomsort.level';
const GAME_KEY = 'web-games.roomsort.game';
const ROOM_KEY = 'web-games.roomsort.room';
const MODE_KEY = 'web-games.roomsort.mode';
// 상자에 물건 이름을 적는 방식(kind)과 분류를 적는 방식(tags).
const MODES = ['kind', 'tags'];
const FIRST_MODE = 'kind';
const LEVEL_LABEL = { easy: 'ui.easy', normal: 'ui.medium', hard: 'ui.hard' };
// 두던 판은 씨앗과 누른 순서만 남기고 다시 만들어 이어 간다. 그림이나 생성기가 바뀌면 같은
// 씨앗에서 다른 방이 나오므로, 그때는 이 숫자를 올려 옛 판을 버린다.
const SAVE_VERSION = 3;

// 이만큼 누르고 있으면 집지 않고 이름을 보인다.
const HOLD_MS = 380;
// 손가락이 이만큼 움직이면 누른 것이 아니라 민 것으로 친다.
const MOVE_PX = 9;
const MAX_ZOOM = 3;
const FLY_MS = 300;
const PACK_MS = 420;
const TOAST_MS = 3600;

const el = {
  levels: $('levels'), mode: $('mode'), tagList: $('tag-list'), nextBox: $('next'), hint: $('hint'), restart: $('restart'), newGame: $('new-game'),
  boxes: [...document.querySelectorAll('.box')], next: [...document.querySelectorAll('.next-item')],
  rack: $('rack'), wrap: $('wrap'), room: $('room'), defs: $('room-defs'), scene: $('scene'),
  items: $('items'), marks: $('marks'), tag: $('name-tag'), unzoom: $('unzoom'), toast: $('toast'),
  result: $('result'), resultTitle: $('result-title'), resultNote: $('result-note'),
  retry: $('retry'), again: $('again'), help: $('help'), helpOpen: $('help-open'), helpClose: $('help-close'),
  toggleBgm: $('toggle-bgm'), toggleSfx: $('toggle-sfx'),
};

const calm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

const load = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, value); } catch { /* 무시 */ } };

const game = {
  level: G.LEVELS[load(LEVEL_KEY)] ? load(LEVEL_KEY) : 'easy',
  mode: MODES.includes(load(MODE_KEY)) ? load(MODE_KEY) : FIRST_MODE,
  puzzle: null,
  state: null,
  taps: [],
  hints: 0,
  // 들어갈 상자가 둘이라 고르기를 기다리는 물건과, 힌트가 짚어 준 물건과 상자.
  ask: null,
  tip: null,
  nodes: [],
  // 규칙은 누르는 순간 다 끝나 있고, 화면은 물건이 날아가 닿는 것을 기다려 뒤따라간다. 화면이
  // 어디까지 보였는지를 따로 든다.
  view: null,
  round: 0,
};

const icon = (kind, variant) => `<svg viewBox="-3 -3 70 70" aria-hidden="true"><use href="#${Art.symbolId(kind, variant)}" x="-3" y="-3" width="70" height="70"/></svg>`;
const badge = (tag) => `<svg class="badge" viewBox="0 0 32 32" aria-hidden="true"><use href="#${Tags.symbolId(tag)}"/></svg>`;
const byTag = () => game.mode === 'tags';
// 상자의 이름. 방식에 따라 물건 이름이거나 분류 이름이다.
const boxName = (kind) => t(byTag() ? `roomsort.tag.${kind}` : `roomsort.kind.${kind}`);
const nameOf = (kind) => t(`roomsort.kind.${kind}`);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// --- 판 열기 ---

function open(level, seed, room, taps, hints) {
  game.level = level;
  if (game.room !== room) { game.room = room; el.scene.innerHTML = Scene.markup(room); }
  save(LEVEL_KEY, level);
  const made = `${game.mode}/${level}/${seed}`;
  if (game.made !== made) { game.puzzle = G.build(level, seed, game.mode); game.made = made; }
  game.state = Rules.create(game.puzzle);
  game.taps = [];
  game.hints = hints || 0;
  game.round++;
  for (const tap of taps || []) {
    const [i, slot] = Array.isArray(tap) ? tap : [tap];
    if (Rules.take(game.state, i, slot).ok) game.taps.push(tap);
  }
  const { state } = game;
  game.view = {
    opened: state.next,
    rack: state.rack.slice(),
    coming: 0,
    slots: Rules.OPEN,
    lines: el.boxes.map(() => Promise.resolve()),
  };
  el.result.hidden = true;
  el.rack.style.setProperty('--slots', game.puzzle.rack);
  resetZoom();
  buildLevels();
  document.body.dataset.mode = game.mode;
  el.mode.setAttribute('aria-pressed', String(byTag()));
  drawRoom();
  state.open.forEach((box, slot) => drawBox(slot, box));
  drawNext();
  drawRack();
  clearMarks();
  say('');
  keep();
  if (state.status !== 'play') finish();
}

const newSeed = () => Math.floor(Math.random() * 0x7fffffff);

function newGame(level) {
  const { NAMES } = Scene;
  open(level || game.level, newSeed(), NAMES[(NAMES.indexOf(game.room || load(ROOM_KEY)) + 1) % NAMES.length]);
  save(ROOM_KEY, game.room);
}

function keep() {
  save(GAME_KEY, JSON.stringify({ v: SAVE_VERSION, mode: game.mode, level: game.level, seed: game.puzzle.seed, room: game.room, taps: game.taps, hints: game.hints }));
}

function resume() {
  try {
    const old = JSON.parse(load(GAME_KEY) || 'null');
    if (old && old.v === SAVE_VERSION && G.LEVELS[old.level] && Array.isArray(old.taps)) {
      if (MODES.includes(old.mode)) game.mode = old.mode;
      open(old.level, old.seed, old.room || Scene.NAMES[0], old.taps, old.hints);
      if (game.state.status === 'play') return;
    }
  } catch { /* 저장된 판을 못 읽으면 새 판으로 간다 */ }
  newGame();
}

function buildLevels() {
  el.levels.replaceChildren(...G.LEVEL_NAMES.map((level) => {
    const button = document.createElement('button');
    button.className = 'pick';
    button.type = 'button';
    button.textContent = t(LEVEL_LABEL[level]);
    button.setAttribute('aria-pressed', String(level === game.level));
    button.addEventListener('click', () => {
      if (level === game.level) return;
      Sound.play('click');
      newGame(level);
    });
    return button;
  }));
}

// --- 그리기 ---

function drawRoom() {
  const { items } = game.puzzle;
  el.items.innerHTML = items.map((item, i) => (game.state.gone[i] ? '' : `<g class="item" data-i="${i}" transform="translate(${item.x} ${item.y}) rotate(${item.angle}) scale(${item.scale.toFixed(4)})"><g class="art"><use href="#${Art.symbolId(item.kind, item.variant)}" x="-35" y="-35" width="70" height="70"/></g></g>`)).join('');
  game.nodes = new Array(items.length).fill(null);
  for (const node of el.items.children) game.nodes[Number(node.dataset.i)] = node;
}

function replay(node, name) {
  node.classList.remove(name);
  void node.getBoundingClientRect();
  node.classList.add(name);
}

function drawBox(slot, box, fresh) {
  const node = el.boxes[slot];
  node.className = box ? 'box' : 'box empty';
  node.innerHTML = box
    ? `${byTag() ? badge(box.kind) : icon(box.kind, 0)}<span class="box-text"><span class="box-name">${boxName(box.kind)}</span><span class="box-count">${box.have}/${box.need}</span></span>`
    : '';
  if (fresh && box) replay(node, 'fresh');
  if (game.ask && game.ask.slots.includes(slot)) node.classList.add('want');
}

function drawNext() {
  const list = game.puzzle.boxes.slice(game.view.opened, game.view.opened + Rules.PREVIEW);
  el.next.forEach((node, i) => {
    node.innerHTML = list[i] ? (byTag() ? badge(list[i].kind) : icon(list[i].kind, 0)) : '';
    if (list[i]) { node.setAttribute('role', 'img'); node.setAttribute('aria-label', boxName(list[i].kind)); }
    else { node.removeAttribute('role'); node.removeAttribute('aria-label'); }
  });
}

function drawRack() {
  const { rack } = game.view;
  const slots = [];
  for (let i = 0; i < game.puzzle.rack; i++) {
    const item = game.puzzle.items[rack[i]];
    slots.push(`<span class="slot">${item ? icon(item.kind, item.variant) : ''}${item && item.tags ? `<span class="badges">${item.tags.map(badge).join('')}</span>` : ''}</span>`);
  }
  el.rack.innerHTML = slots.join('');
  el.rack.classList.toggle('tight', game.state.status === 'play' && game.state.rack.length >= game.puzzle.rack - 1);
}

const boxesLeft = (state) => state.puzzle.boxes.length - state.next + state.open.filter(Boolean).length;

let toastTimer = null;
function say(text) {
  clearTimeout(toastTimer);
  const { state } = game;
  el.toast.textContent = text || (byTag()
    ? t('roomsort.leftBoxes', { count: boxesLeft(state) })
    : t('roomsort.left', { count: state.left }));
  if (text) toastTimer = setTimeout(() => say(''), TOAST_MS);
}

// --- 물건 옮기기 ---

function rectOf(i) {
  const node = game.nodes[i];
  const box = el.room.getBoundingClientRect();
  const item = game.puzzle.items[i];
  const k = box.width / (G.ROOM.w / zoom.s);
  const size = 70 * item.scale * k;
  return node ? {
    x: box.left + (item.x - zoom.x) * k - size / 2, y: box.top + (item.y - zoom.y) * k - size / 2, size, angle: item.angle,
  } : null;
}

const centerOf = (node, size) => {
  const box = node.getBoundingClientRect();
  return { x: box.left + box.width / 2 - size / 2, y: box.top + box.height / 2 - size / 2, size, angle: 0 };
};

function fly(i, from, to) {
  if (!from || calm.matches || !el.room.animate) return wait(0);
  const item = game.puzzle.items[i];
  const node = document.createElement('div');
  node.className = 'flyer';
  node.innerHTML = icon(item.kind, item.variant);
  node.style.width = node.style.height = `${from.size}px`;
  document.body.appendChild(node);
  const at = (p, k) => `translate(${p.x + (p.size - from.size) / 2}px, ${p.y + (p.size - from.size) / 2}px) rotate(${p.angle}deg) scale(${k})`;
  // 들어 올렸다가 던져 넣는다. 곧장 줄이면 물건이 사라진 것처럼 보인다.
  const motion = node.animate([
    { transform: at(from, 1) },
    { transform: at(from, 1.25), offset: 0.25 },
    { transform: at(to, to.size / from.size) },
  ], { duration: FLY_MS, easing: 'cubic-bezier(.4,0,.5,1)' });
  return new Promise((done) => {
    const end = () => { node.remove(); done(); };
    motion.onfinish = end;
    motion.oncancel = end;
  });
}

// 상자마다 줄을 세워 앞의 일이 끝나야 다음 것을 보인다. 빠르게 두드리면 닫히는 상자와 새로
// 열리는 상자의 일이 겹치기 때문이다. 판이 바뀌었으면 남은 일은 버린다.
function queue(slot, work) {
  const { round, view } = game;
  view.lines[slot] = view.lines[slot].then(() => (round === game.round ? work() : null));
}

function show(events, from) {
  const { round, view } = game;
  for (const e of events) {
    if (e.type === 'rack') {
      const spot = el.rack.children[Math.min(view.rack.length + view.coming, game.puzzle.rack - 1)];
      view.coming++;
      fly(e.item, from, centerOf(spot, 34)).then(() => {
        if (round !== game.round) return;
        view.coming--;
        view.rack.push(e.item);
        Sound.play('shelve');
        drawRack();
      });
    } else if (e.type === 'box') {
      const flight = fly(e.item, from, centerOf(el.boxes[e.slot], 30));
      queue(e.slot, () => flight.then(() => land(e, round)));
    } else if (e.type === 'pull') {
      queue(e.slot, () => {
        const at = view.rack.indexOf(e.item);
        const spot = el.rack.children[Math.max(0, at)];
        const start = spot ? centerOf(spot, 34) : null;
        if (at >= 0) view.rack.splice(at, 1);
        drawRack();
        return fly(e.item, start, centerOf(el.boxes[e.slot], 30)).then(() => land(e, round));
      });
    } else if (e.type === 'pack') {
      queue(e.slot, () => {
        Sound.play('pack');
        el.boxes[e.slot].classList.add('packed');
        return wait(calm.matches ? 60 : PACK_MS);
      });
    } else if (e.type === 'open') {
      queue(e.slot, () => {
        if (e.box) view.opened++;
        drawBox(e.slot, e.box, true);
        drawNext();
      });
    }
  }
}

function land(e, round) {
  if (round !== game.round) return;
  const count = el.boxes[e.slot].querySelector('.box-count');
  if (count) count.textContent = count.textContent.replace(/^\d+/, e.have);
  replay(el.boxes[e.slot], 'bump');
  Sound.play('drop');
}

function takeItem(i, want) {
  const { state, puzzle } = game;
  const from = rectOf(i);
  const { tip } = game;
  const res = Rules.take(state, i, want ?? (tip && tip.item === i ? tip.slot : undefined));
  clearMarks();
  if (!res.ok) {
    if (res.why === 'over') return;
    if (res.why === 'choose') { askBox(i, res.slots); return; }
    Sound.play('no');
    if (game.nodes[i]) replay(game.nodes[i], 'shake');
    if (res.why === 'covered') {
      for (const j of res.by) if (game.nodes[j]) replay(game.nodes[j], 'over');
      // 여러 개가 덮고 있으면 지금 바로 치울 수 있는 것을 말해 준다.
      const over = res.by.find((j) => Rules.free(state, j)) ?? res.by[res.by.length - 1];
      say(t('roomsort.covered', { over: nameOf(puzzle.items[over].kind) }));
    } else {
      replay(el.rack, 'shake');
      say(t('roomsort.full'));
    }
    return;
  }
  Sound.play('pick');
  game.taps.push(byTag() ? [i, res.events[0].slot ?? -1] : i);
  keep();
  if (game.nodes[i]) { game.nodes[i].remove(); game.nodes[i] = null; }
  show(res.events, from);
  const room = puzzle.rack - state.rack.length;
  const stored = res.events[0].type === 'rack';
  const { saved } = res.events[0];
  if (saved && state.status === 'play') { say(t('roomsort.saved', { item: nameOf(puzzle.items[i].kind), tag: boxName(saved) })); return; }
  say(state.status !== 'play' || !stored ? '' : room === 1 ? t('roomsort.tight') : room === 0 ? t('roomsort.last') : '');
  if (state.status !== 'play') finish();
}

// 두 상자에 다 맞는 물건은 어디에 넣을지 물어본다. 방의 다른 곳을 누르면 없던 일이 된다.
function askBox(i, slots) {
  game.ask = { item: i, slots };
  Sound.play('click');
  light(i);
  for (const slot of slots) el.boxes[slot].classList.add('want');
  say(t('roomsort.choose', { item: nameOf(game.puzzle.items[i].kind) }));
}

function light(i) {
  const item = game.puzzle.items[i];
  game.nodes[i].classList.add('lit');
  const r = 36 * item.scale;
  el.marks.innerHTML = ['halo-edge', 'halo'].map((c) => `<circle class="${c}" cx="${item.x}" cy="${item.y}" r="${r}"/>`).join('');
}

// 마지막 물건이 상자에 들어가고 상자가 닫히는 것까지 보고 나서 안내를 덮는다.
function finish() {
  const { round, state, puzzle } = game;
  Promise.all(game.view.lines).then(() => wait(state.status === 'win' ? 500 : FLY_MS + 250)).then(() => {
    if (round !== game.round) return;
    const win = state.status === 'win';
    Sound.play(win ? 'win' : 'lose');
    el.resultTitle.textContent = t(win ? 'roomsort.winTitle' : 'roomsort.loseTitle');
    const count = { items: puzzle.items.length, boxes: puzzle.boxes.length, hints: game.hints, left: state.left };
    if (byTag()) {
      el.resultNote.textContent = win
        ? t(game.hints ? 'roomsort.winTagsHints' : 'roomsort.winTags', count)
        : t('roomsort.loseTags', { left: boxesLeft(state) });
    } else el.resultNote.textContent = win
      ? t(game.hints ? 'roomsort.winHints' : 'roomsort.winNote', count)
      : t('roomsort.loseNote', { left: state.left });
    el.result.hidden = false;
  });
}

// --- 힌트 ---

function clearMarks() {
  game.ask = null;
  game.tip = null;
  el.marks.replaceChildren();
  for (const node of el.items.querySelectorAll('.lit')) node.classList.remove('lit');
  for (const box of el.boxes) box.classList.remove('want');
}

function showHint() {
  const { state, puzzle } = game;
  if (state.status !== 'play') return;
  clearMarks();
  const found = Solver.hint(state);
  if (!found) return;
  game.hints++;
  keep();
  Sound.play('hint');
  if (found.code === 'dead') { say(t('roomsort.hintDead')); return; }
  const item = puzzle.items[found.item];
  const name = nameOf(item.kind);
  // 키워 둔 화면 밖을 짚으면 보이지 않는다.
  resetZoom();
  light(found.item);
  if (found.code === 'fit') {
    const slot = found.slot ?? state.open.findIndex((box) => box && box.kind === item.kind);
    el.boxes[slot].classList.add('want');
    if (byTag()) {
      game.tip = { item: found.item, slot };
      say(t('roomsort.hintTag', { item: name, tag: boxName(state.open[slot].kind) }));
    } else say(t('roomsort.hintFit', { item: name }));
  } else if (found.target != null) {
    say(t('roomsort.hintDig', { target: nameOf(puzzle.items[found.target].kind), over: name }));
  } else {
    say(t('roomsort.hintDigAny', { over: name }));
  }
}

// --- 방 키우기 ---

const zoom = { s: 1, x: 0, y: 0 };

function setZoom(s, x, y) {
  zoom.s = Math.max(1, Math.min(MAX_ZOOM, s));
  if (zoom.s < 1.03) zoom.s = 1;
  const w = G.ROOM.w / zoom.s, h = G.ROOM.h / zoom.s;
  zoom.x = Math.max(0, Math.min(G.ROOM.w - w, x));
  zoom.y = Math.max(0, Math.min(G.ROOM.h - h, y));
  el.room.setAttribute('viewBox', `${zoom.x.toFixed(2)} ${zoom.y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);
  el.unzoom.hidden = zoom.s === 1;
}
const resetZoom = () => setZoom(1, 0, 0);

function toRoom(px, py) {
  const box = el.room.getBoundingClientRect();
  const k = G.ROOM.w / zoom.s / box.width;
  return { x: zoom.x + (px - box.left) * k, y: zoom.y + (py - box.top) * k, k };
}

// 화면의 한 점을 방의 한 점에 붙들어 둔 채 배율을 바꾼다.
function zoomAt(s, anchor, px, py) {
  const box = el.room.getBoundingClientRect();
  const next = Math.max(1, Math.min(MAX_ZOOM, s));
  const k = G.ROOM.w / next / box.width;
  setZoom(next, anchor.x - (px - box.left) * k, anchor.y - (py - box.top) * k);
}

// --- 조작 ---

// 손가락 자리의 맨 위 물건. 빈 곳이면 조금 둘레까지 본다 — 연필이나 안경다리처럼 가는 물건은
// 손가락으로 정확히 겨누기 어렵다.
function itemAt(px, py) {
  const { x, y, k } = toRoom(px, py);
  const { items } = game.puzzle;
  const top = (qx, qy) => {
    for (let i = items.length - 1; i >= 0; i--) if (!game.state.gone[i] && G.hits(items[i], qx, qy)) return i;
    return -1;
  };
  const direct = top(x, y);
  if (direct >= 0) return direct;
  for (const reach of [7, 13]) {
    for (let a = 0; a < 8; a++) {
      const i = top(x + Math.cos(a * Math.PI / 4) * reach * k, y + Math.sin(a * Math.PI / 4) * reach * k);
      if (i >= 0) return i;
    }
  }
  return -1;
}

const fingers = new Map();
let press = null;
let pinch = null;

function dropPress() {
  if (!press) return;
  clearTimeout(press.timer);
  press = null;
  el.tag.hidden = true;
}

function showName(i, px, py) {
  const box = el.wrap.getBoundingClientRect();
  const item = game.puzzle.items[i];
  el.tag.innerHTML = `<span>${nameOf(item.kind)}</span>${(item.tags || []).map((tag) => `<span class="tag-line">${badge(tag)}${boxName(tag)}</span>`).join('')}`;
  el.tag.style.left = `${Math.max(50, Math.min(box.width - 50, px - box.left))}px`;
  el.tag.style.top = `${Math.max(item.tags ? 82 : 34, py - box.top - 34)}px`;
  el.tag.hidden = false;
}

// 방은 `touch-action: none`이라 click이 나지 않는다(shared/base.js). 포인터로 짠다. 짧게 누르면
// 집고, 길게 누르면 이름을 보이고, 밀면 키운 방을 옮기므로 어느 것인지는 뗄 때 정해진다.
el.room.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (e.button) return;
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (el.room.setPointerCapture) { try { el.room.setPointerCapture(e.pointerId); } catch { /* 무시 */ } }
  if (fingers.size === 2) {
    dropPress();
    const [a, b] = [...fingers.values()];
    pinch = {
      gap: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: zoom.s,
      anchor: toRoom((a.x + b.x) / 2, (a.y + b.y) / 2),
    };
    return;
  }
  if (fingers.size > 2) return;
  const i = itemAt(e.clientX, e.clientY);
  press = { id: e.pointerId, x: e.clientX, y: e.clientY, item: i, held: false, moved: false, from: { x: zoom.x, y: zoom.y } };
  if (i >= 0) {
    press.timer = setTimeout(() => {
      if (!press) return;
      press.held = true;
      showName(i, press.x, press.y);
    }, HOLD_MS);
  }
});

el.room.addEventListener('pointermove', (e) => {
  const finger = fingers.get(e.pointerId);
  if (!finger) return;
  finger.x = e.clientX;
  finger.y = e.clientY;
  if (pinch && fingers.size === 2) {
    const [a, b] = [...fingers.values()];
    zoomAt(pinch.s * Math.hypot(a.x - b.x, a.y - b.y) / pinch.gap, pinch.anchor, (a.x + b.x) / 2, (a.y + b.y) / 2);
    return;
  }
  if (!press || press.id !== e.pointerId || press.held) return;
  const dx = e.clientX - press.x, dy = e.clientY - press.y;
  if (!press.moved && Math.hypot(dx, dy) < MOVE_PX) return;
  press.moved = true;
  clearTimeout(press.timer);
  const k = G.ROOM.w / zoom.s / el.room.getBoundingClientRect().width;
  setZoom(zoom.s, press.from.x - dx * k, press.from.y - dy * k);
});

function lift(e, cancelled) {
  if (!fingers.delete(e.pointerId)) return;
  // 집던 두 손가락 중 하나만 떨어지면 남은 것으로 이어 밀지 않는다. 이어 가면 방이 확 튄다.
  if (fingers.size < 2) pinch = null;
  if (!press || press.id !== e.pointerId) return;
  const { item, held, moved } = press;
  dropPress();
  if (cancelled || held || moved) return;
  if (item >= 0) takeItem(item);
  else if (game.ask) { clearMarks(); say(''); }
}
el.room.addEventListener('pointerup', (e) => lift(e, false));
el.room.addEventListener('pointercancel', (e) => lift(e, true));
el.room.addEventListener('contextmenu', (e) => e.preventDefault());

el.room.addEventListener('wheel', (e) => {
  e.preventDefault();
  const step = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
  zoomAt(zoom.s * Math.exp(-step / 400), toRoom(e.clientX, e.clientY), e.clientX, e.clientY);
}, { passive: false });

el.unzoom.addEventListener('click', () => { Sound.play('click'); resetZoom(); });

// --- 배선 ---

el.hint.addEventListener('click', showHint);
el.mode.addEventListener('click', () => {
  game.mode = byTag() ? 'kind' : 'tags';
  save(MODE_KEY, game.mode);
  Sound.play('click');
  newGame();
});
// click이 아니라 누르는 순간에 받는다. 물건을 누르고 바로 상자를 누르면 shared/base.js가 두 번째
// 두드림을 더블 탭으로 보고 click을 없앤다.
el.boxes.forEach((box, slot) => box.addEventListener('pointerdown', () => {
  if (game.ask && game.ask.slots.includes(slot)) takeItem(game.ask.item, slot);
}));
el.nextBox.addEventListener('click', () => {
  if (!byTag()) return;
  const list = game.puzzle.boxes.slice(game.view.opened, game.view.opened + Rules.PREVIEW);
  if (list.length) say(t('roomsort.nextTags', { list: list.map((box) => boxName(box.kind)).join(', ') }));
});
const again = () => { Sound.play('click'); open(game.level, game.puzzle.seed, game.room); };
const fresh = () => { Sound.play('click'); newGame(); };
el.restart.addEventListener('click', again);
el.retry.addEventListener('click', again);
el.newGame.addEventListener('click', fresh);
el.again.addEventListener('click', fresh);

window.SharedSheet.bind({ sheet: el.help, opener: el.helpOpen, closer: el.helpClose });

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
el.defs.innerHTML = Art.symbols() + Tags.symbols();
el.tagList.innerHTML = Tags.NAMES.map((tag) => `<li>${badge(tag)}<span><b>${t(`roomsort.tag.${tag}`)}</b> ${Tags.kindsOf(tag).map(nameOf).join(', ')}</span></li>`).join('');
resume();

})();
