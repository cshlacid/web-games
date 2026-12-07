'use strict';

// 화면과 조작, 그리고 청크를 받아 오는 일. 규칙은 sim.js, 땅을 읽는 법은 world.js에 있고
// 여기서는 시간을 흘리고(requestAnimationFrame), 그리고, 입력을 sim에 넘긴다.
(function () {

const D = window.TickWorldData;
const W = window.TickWorldMap;
const S = window.TickWorldSim;
const Art = window.TickWorldArt;
const Sound = window.TickWorldSound;
const M = window.TickWorldMotion;
const SVG = 'http://www.w3.org/2000/svg';
const t = SharedI18n.t;

const SAVE_KEY = 'web-games.tickworld.save';
const SPEED_KEY = 'web-games.tickworld.speed';

// 화면에 보이는 칸. 사람은 가운데에 선다.
const VW = 11, VH = 13, CX = 5, CY = 6;
// 이만큼 가까워지면 청크를 받고, 이보다 멀어지면 내보낸다. 걷는 속도로는 받기가 늘 앞선다.
const LOAD_MARGIN = 20, DROP_MARGIN = 28;
const HORIZON = 60;
const SAVE_EVERY = 50;

const $ = (id) => document.getElementById(id);
const el = {
  where: $('where'), lv: $('lv'), hpFill: $('hp-fill'), hpText: $('hp-text'), expFill: $('exp-fill'),
  timeline: $('timeline'), track: $('tl-track'),
  board: $('board'), world: $('world'), tiles: $('layer-tiles'), marks: $('layer-marks'), units: $('layer-units'),
  ghosts: $('layer-ghosts'), shots: $('layer-shots'), fx: $('layer-fx'),
  toast: $('toast'), turn: document.querySelector('.turn'), turnFill: $('turn-fill'), turnText: $('turn-text'),
  skills: $('skills'), statsOpen: $('stats-open'), pointsDot: $('points-dot'), innOpen: $('inn-open'),
  help: $('help'), helpOpen: $('help-open'), helpClose: $('help-close'),
  stats: $('stats'), statsClose: $('stats-close'), statsTitle: $('stats-title'), statsExp: $('stats-exp'), statList: $('stat-list'), statsPoints: $('stats-points'),
  inn: $('inn'), innClose: $('inn-close'), rest: $('rest'), charList: $('char-list'),
  toggleBgm: $('toggle-bgm'), toggleSfx: $('toggle-sfx'),
};

el.board.setAttribute('viewBox', `0 0 ${VW} ${VH}`);
el.board.insertAdjacentHTML('afterbegin', `<defs>${Art.defs()}</defs>`);
// 누르는 자리는 갈아 끼우지 않는 판 하나로 받는다. 유닛 그림은 틱마다 새로 그리므로
// 손가락 밑에서 사라져 click이 엉뚱한 곳에 떨어진다.
const hit = document.createElementNS(SVG, 'rect');
hit.setAttribute('width', VW); hit.setAttribute('height', VH); hit.setAttribute('fill', 'transparent');
el.board.append(hit);

let world = W.create(D.WORLD);
let state = null;
let speed = 'normal';
let plan = null;      // { type: 'go', x, y } | { type: 'chase', id }
let aiming = null;    // 대상을 고르는 중인 기술
let paused = 0;       // 열린 시트 수. 시트가 판을 가리는 동안은 시간을 멈춘다.
let dirtyTiles = true;
let lastPainted = -1;
let knownMobs = new Set();
let wasReady = false;
let toastTimer = null;
let skillKey = '';
let reach = new Map();  // 지금 자리에서 한 차례에 갈 수 있는 칸
let cursor = null;      // 키보드로 고르는 칸
const motion = M.create(window.TickWorldSprites.face);

try { const s = localStorage.getItem(SPEED_KEY); if (D.SPEEDS[s]) speed = s; } catch { /* 무시 */ }

function toast(text) {
  el.toast.textContent = text;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2600);
}

const className = (id) => t(`tw.class.${id}`);
const skillName = (id) => t(`tw.skill.${id}`);
const areaName = (id) => (id ? t(`tw.area.${id}`) : t('tw.area.loading'));

// --- 저장 ---

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S.serialize(state))); } catch { /* 무시 */ }
}

// --- 청크 ---

const pending = new Set();

window.TickWorldChunk = (chunk) => {
  pending.delete(W.chunkKey(chunk.cx, chunk.cy));
  W.add(world, chunk);
  S.refresh(state, world);
  S.syncSpawns(state, world);
  dirtyTiles = true;
};

function load(key) {
  pending.add(key);
  const s = document.createElement('script');
  s.src = `chunks/${key}.js`;
  s.onload = () => s.remove();
  // 받지 못하면 잠시 뒤 다시 청한다. 그동안 그 땅은 지나갈 수 없는 어둠으로 남는다.
  s.onerror = () => { s.remove(); pending.delete(key); setTimeout(ensureChunks, 2000); };
  document.head.append(s);
}

function ensureChunks() {
  const h = state.hero;
  for (const w of W.wanted(world, h.x, h.y, LOAD_MARGIN)) {
    if (!world.chunks.has(w.key) && !pending.has(w.key)) load(w.key);
  }
  if (W.prune(world, h.x, h.y, DROP_MARGIN).length) S.syncSpawns(state, world);
}

// --- 시간 ---

function tickOnce() {
  const before = { x: state.hero.x, y: state.hero.y };
  S.step(state, world);
  drive();
  handleEvents();
  if (state.hero.x !== before.x || state.hero.y !== before.y) moved();
  watchMobs();
  const ready = S.canAct(state);
  if (ready && !wasReady && !plan) Sound.play('ready');
  if (!ready) aiming = null;
  wasReady = ready;
  if (state.tick % SAVE_EVERY === 0) save();
}

function moved() {
  ensureChunks();
  dirtyTiles = true;
}

// 걷기와 쫓기는 차례가 올 때마다 한 걸음씩 이어 간다. 계획을 세운 것이지 행동을 미리 걸어 둔
// 것이 아니라서, 새 적이 보이면 걷기는 멈춘다.
// 이번 차례에 닿는 칸 가운데, 목표로 가는 길 위의 가장 먼 칸.
function toward(goal, near) {
  const h = state.hero;
  const reach = S.reachable(state, world, h);
  const p = W.path(world, h, goal, { near, blocked: (x, y) => (x !== goal.x || y !== goal.y) && !!S.unitAt(state, x, y) });
  if (!p) return null;
  let pick = null;
  for (const q of p) { if (!reach.has(W.tileId(world, q.x, q.y))) break; pick = q; }
  return pick;
}

// 범위 밖을 고르면 차례가 올 때마다 그쪽으로 한 번씩 간다. 계획을 세운 것이지 행동을 미리 걸어
// 둔 것이 아니라서, 새 적이 보이면 걷기는 멈춘다.
function drive() {
  if (!plan || !S.canAct(state)) return;
  const h = state.hero;
  if (plan.type === 'chase') {
    const m = S.unitById(state, plan.id);
    if (!m || !S.isVisible(state, world, m.x, m.y)) { plan = null; return; }
    if (S.cheb(h, m) <= 1) { if (!S.move(state, world, m.x - h.x, m.y - h.y)) plan = null; return; }
    const q = toward(m, true);
    if (!q || !S.moveTo(state, world, q.x, q.y)) plan = null;
    return;
  }
  if (h.x === plan.x && h.y === plan.y) { plan = null; return; }
  const q = toward(plan, false);
  if (!q || !S.moveTo(state, world, q.x, q.y)) plan = null;
  else if (h.x === plan.x && h.y === plan.y) plan = null;
}

function watchMobs() {
  const now = new Set();
  let spotted = null;
  for (const m of state.mobs) {
    if (!S.isVisible(state, world, m.x, m.y)) continue;
    now.add(m.id);
    if (!knownMobs.has(m.id)) spotted = m;
  }
  if (spotted) {
    if (plan && plan.type === 'go') plan = null;
    toast(t('tw.toast.spotted', { mob: t(`tw.mob.${spotted.kind}`) }));
    Sound.play('spotted');
  }
  knownMobs = now;
}

const floats = [];

function float(x, y, text, cls, delay) {
  const at = performance.now() + (delay || 0);
  floats.push({ x, y, text, cls, at, until: at + 800, node: null });
}

const styleOf = (skill) => { const sk = D.SKILLS[skill]; return sk.area ? 'area' : sk.range > 1 ? 'ranged' : 'melee'; };

// 맞는 순간은 찌르기가 뻗거나 탄이 닿을 때다. 숫자와 깜빡임, 쓰러짐을 그때에 맞춘다.
function handleEvents() {
  const now = performance.now();
  const land = new Map();
  for (const e of state.events) {
    if (e.type === 'walk') {
      M.walk(motion, e.unit, e.path, now);
      if (e.unit === 0) Sound.play('step');
    }
    else if (e.type === 'cast') {
      if (e.unit === 0) Sound.play(D.SKILLS[e.skill].pre >= 9 ? 'charge' : 'cast');
    } else if (e.type === 'hit') {
      const d = M.attack(motion, e.by, e.x, e.y, styleOf(e.skill), e.skill, now);
      land.set(e.target, d);
      M.hurt(motion, e.target, now, d);
      float(e.x, e.y, String(e.dmg), e.target === 0 ? 'foe' : '', d);
      Sound.play(e.target === 0 ? 'hurt' : 'hit');
    } else if (e.type === 'miss') {
      const d = M.attack(motion, e.unit, e.x, e.y, styleOf(e.skill), e.skill, now);
      float(e.x, e.y, t('tw.miss'), 'miss', d);
      Sound.play('miss');
    } else if (e.type === 'kill') {
      M.die(motion, e.target, e.kind, e.x, e.y, now, land.get(e.target) || 0);
      float(e.x, e.y, `+${e.exp}`, '', (land.get(e.target) || 0) + 250);
      Sound.play('kill');
      if (plan && plan.type === 'chase' && plan.id === e.target) plan = null;
    } else if (e.type === 'level') {
      toast(t('tw.toast.level', { lv: e.lv }));
      Sound.play('level');
      paintSkills(true);
      save();
    } else if (e.type === 'death') {
      plan = null; aiming = null;
      toast(t('tw.toast.death', { village: areaName(e.village), lost: e.lost }));
      Sound.play('death');
      moved();
      save();
    } else if (e.type === 'home') {
      toast(t('tw.toast.home', { village: areaName(e.village) }));
      save();
    }
  }
  state.events = [];
}

let last = performance.now();
let acc = 0;

function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (!paused) {
    acc += dt * D.SPEEDS[speed];
    let n = 0;
    while (acc >= 1 && n < 8) { acc -= 1; n++; tickOnce(); }
    if (n === 8) acc = 0;
  }
  paint();
  requestAnimationFrame(frame);
}

// --- 그리기 ---

function camera() { return { x: state.hero.x - CX, y: state.hero.y - CY }; }

function inWorld(x, y) { return x >= 0 && y >= 0 && x < world.width && y < world.size * world.rows; }

function paintTiles() {
  const cam = camera();
  let s = '', mem = '';
  // 한 칸씩 넉넉히 그린다. 걸어가는 동안 판이 반 칸쯤 밀려 있어 가장자리가 비지 않게.
  for (let vy = -1; vy <= VH; vy++) {
    for (let vx = -1; vx <= VW; vx++) {
      const wx = cam.x + vx, wy = cam.y + vy;
      const ch = inWorld(wx, wy) ? W.tile(world, wx, wy) : null;
      const vis = ch !== null && S.isVisible(state, world, wx, wy);
      if (ch === null || (!vis && !S.wasSeen(state, world, wx, wy))) { s += Art.tile('', 0, 0, vx, vy); continue; }
      s += Art.tile(ch, wx, wy, vx, vy);
      if (!vis) mem += `<rect class="t-mem" x="${vx}" y="${vy}" width="1.02" height="1.02"/>`;
    }
  }
  el.tiles.innerHTML = s + mem;
  dirtyTiles = false;
}

// 준비 중인 기술이 노리는 자리와 고를 수 있는 대상. 칸에 붙는 표시라 틱마다만 다시 그린다.
function paintMarks() {
  const cam = camera();
  let marks = '';
  const list = [state.hero, ...state.mobs.filter((m) => S.isVisible(state, world, m.x, m.y))];
  const picks = aiming ? new Set(S.targets(state, world, aiming).map((m) => m.id)) : null;
  // 내 차례면 갈 수 있는 칸을 칠한다. 차례 전에도 흐리게 보여 미리 어디로 갈지 정해 둘 수 있게 한다.
  reach = S.reachable(state, world, state.hero);
  const ready = S.canAct(state);
  if (!aiming) for (const r of reach.values()) marks += `<rect class="reach${ready ? ' ready' : ''}" x="${r.x - cam.x}" y="${r.y - cam.y}" width="1" height="1"/>`;
  if (cursor) marks += `<rect class="cursor" x="${cursor.x - cam.x + 0.06}" y="${cursor.y - cam.y + 0.06}" width="0.88" height="0.88" rx="0.12"/>`;
  for (const u of list) {
    const vx = u.x - cam.x, vy = u.y - cam.y;
    const side = u.id === 0 ? 'hero' : 'foe';
    if (picks && picks.has(u.id)) marks += `<rect class="pick" x="${vx + 0.04}" y="${vy + 0.04}" width="0.92" height="0.92" rx="0.15"/>`;
    // 붉은 칸이 보이면 비켜설 때다.
    if (!u.cast) continue;
    const sk = D.SKILLS[u.cast.skill];
    if (sk.area) {
      for (let dy = -sk.area; dy <= sk.area; dy++) for (let dx = -sk.area; dx <= sk.area; dx++) {
        if (dx || dy) marks += `<rect class="aim ${side}" x="${vx + dx + 0.05}" y="${vy + dy + 0.05}" width="0.9" height="0.9" rx="0.1"/>`;
      }
    } else {
      const tg = S.unitById(state, u.cast.target);
      if (tg) marks += `<rect class="aim ${side}" x="${tg.x - cam.x + 0.05}" y="${tg.y - cam.y + 0.05}" width="0.9" height="0.9" rx="0.1"/>`;
    }
  }
  if (plan && plan.type === 'go') marks += `<rect class="dest" x="${plan.x - cam.x + 0.12}" y="${plan.y - cam.y + 0.12}" width="0.76" height="0.76" rx="0.38"/>`;
  el.marks.innerHTML = marks;
}

// 유닛은 노드를 하나씩 들고 있다가 매 프레임 속성만 고친다. 프레임마다 갈아 끼우면 그림이
// 깜빡이고 일도 많다.
const nodes = new Map();

function svg(tag, attrs, parent) {
  const n = document.createElementNS(SVG, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.append(n);
  return n;
}

function unitNode(id, kind, side) {
  let n = nodes.get(id);
  if (n && n.kind === kind) return n;
  if (n) n.g.remove();
  const g = svg('g', { class: side });
  const body = svg('g', {}, g);
  body.innerHTML = Art.unit(kind);
  const hp = svg('g', {}, g);
  svg('rect', { class: 'hpbar-bg', x: -0.4, y: -0.84, width: 0.8, height: 0.1 }, hp);
  const fill = svg('rect', { class: 'hpbar', x: -0.4, y: -0.84, width: 0.8, height: 0.1 }, hp);
  const ring = svg('circle', { class: 'cast-ring', r: 0.46, pathLength: 1, transform: 'rotate(-90)' }, g);
  el.units.append(g);
  n = { g, body, hp, fill, ring, kind };
  nodes.set(id, n);
  return n;
}

function drawUnits(now) {
  const h = state.hero;
  const list = [h, ...state.mobs.filter((m) => S.isVisible(state, world, m.x, m.y))];
  M.sync(motion, list.map((u) => ({ id: u.id, kind: u.id === 0 ? state.active : u.kind, x: u.x, y: u.y })), now);

  // 판은 사람이 옮겨 가는 자리를 따라간다. 칸 그림은 사람이 도착한 칸을 기준으로 그려 두었으니
  // 아직 덜 온 만큼만 판 전체를 밀어 둔다.
  const hp = M.pos(motion, 0, now);
  shift.x = hp.x - h.x; shift.y = hp.y - h.y;
  el.world.setAttribute('transform', `translate(${(-shift.x).toFixed(3)} ${(-shift.y).toFixed(3)})`);

  const cam = camera();
  const seen = new Set();
  for (const u of list) {
    const hero = u.id === 0;
    const kind = hero ? state.active : u.kind;
    const pose = M.pose(motion, u.id, now, !!u.cast && D.SKILLS[u.cast.skill].pre >= 9);
    if (!pose) continue;
    const vx = pose.x - cam.x, vy = pose.y - cam.y;
    if (vx < -2 || vy < -2 || vx > VW + 1 || vy > VH + 1) continue;
    seen.add(u.id);
    const n = unitNode(u.id, kind, hero ? 'hero' : 'foe');
    n.g.setAttribute('transform', `translate(${(vx + 0.5).toFixed(3)} ${(vy + 0.5).toFixed(3)})`);
    n.body.setAttribute('transform', `rotate(${pose.rot.toFixed(1)}) scale(${pose.flip ? -1 : 1} 1)`);
    n.body.setAttribute('opacity', pose.blink ? 0.25 : 1);
    const max = hero ? S.stats(state).maxHp : u.maxHp;
    const showHp = !hero && u.hp < max;
    n.hp.setAttribute('visibility', showHp ? 'visible' : 'hidden');
    if (showHp) n.fill.setAttribute('width', (0.8 * Math.max(0, u.hp) / max).toFixed(3));
    if (u.cast) {
      const p = Math.min(1, (state.tick - u.cast.from) / Math.max(1, u.cast.at - u.cast.from));
      n.ring.setAttribute('stroke-dasharray', `${p.toFixed(3)} 1`);
      n.ring.setAttribute('visibility', 'visible');
    } else n.ring.setAttribute('visibility', 'hidden');
  }
  for (const [id, n] of nodes) if (!seen.has(id)) { n.g.remove(); nodes.delete(id); }

  let gs = '';
  for (const g of M.ghosts(motion, now)) {
    gs += `<g transform="translate(${(g.x - cam.x + 0.5).toFixed(3)} ${(g.y - cam.y + 0.5).toFixed(3)}) scale(${g.scale.toFixed(3)})" opacity="${g.alpha.toFixed(3)}">${Art.unit(g.kind)}</g>`;
  }
  el.ghosts.innerHTML = gs;
  el.shots.innerHTML = M.shots(motion, now).map((s) => Art.shot(s.kind, s.x - cam.x + 0.5, s.y - cam.y + 0.5, s.angle)).join('');
}

const shift = { x: 0, y: 0 };

function paintFloats(now) {
  const cam = camera();
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i];
    if (now > f.until) { if (f.node) f.node.remove(); floats.splice(i, 1); continue; }
    if (now < f.at) continue;
    if (!f.node) {
      f.node = svg('text', { class: `float ${f.cls}` }, el.fx);
      f.node.textContent = f.text;
    }
    f.node.setAttribute('x', f.x - cam.x + 0.5);
    f.node.setAttribute('y', f.y - cam.y + 0.3);
  }
}

function paintTimeline() {
  const items = S.timeline(state, world, HORIZON);
  let s = '';
  for (const it of items) {
    const side = it.id === 0 ? 'hero' : 'foe';
    const pct = ((it.at - state.tick) / HORIZON) * 100;
    const now = it.type === 'ready' && it.at <= state.tick && it.id === 0 ? ' now' : '';
    s += `<span class="tl-mark ${side}${it.type === 'cast' ? ' cast' : ''}${now}" style="left:calc(9px + (100% - 18px) * ${(pct / 100).toFixed(4)})"></span>`;
  }
  el.track.innerHTML = s;
  el.timeline.classList.toggle('paused', paused > 0);
}

function paintStatus() {
  const st = S.stats(state);
  const c = state.chars[state.active];
  const h = state.hero;
  el.where.textContent = `${areaName(S.areaAt(world, h.x, h.y))} · ${className(state.active)}`;
  el.lv.textContent = t('tw.lv', { lv: c.lv });
  el.hpFill.style.width = `${(100 * Math.max(0, h.hp) / st.maxHp).toFixed(1)}%`;
  el.hpText.textContent = t('tw.hp', { hp: Math.max(0, h.hp), max: st.maxHp });
  el.expFill.style.width = `${(100 * c.exp / D.GROWTH.need(c.lv)).toFixed(1)}%`;
  el.pointsDot.hidden = c.points <= 0;
  el.innOpen.hidden = !S.atInn(state);
}

function paintTurn() {
  const h = state.hero;
  const ready = S.canAct(state);
  el.turn.classList.toggle('ready', ready);
  let frac = 1, text = t('tw.ready');
  if (paused) text = t('tw.paused');
  if (!ready) {
    if (h.cast) {
      frac = (state.tick - h.cast.from) / Math.max(1, h.cast.at - h.cast.from);
      text = t('tw.casting', { skill: skillName(h.cast.skill) });
    } else {
      frac = (state.tick - h.from) / Math.max(1, h.ready - h.from);
      text = t('tw.recover');
    }
  }
  el.turnFill.style.width = `${(100 * Math.max(0, Math.min(1, frac))).toFixed(1)}%`;
  el.turnText.textContent = text;
}

// 단추는 캐릭터나 행동력이 바뀔 때만 다시 만든다. 틱마다 갈아 끼우면 누르는 손가락 밑에서 사라진다.
function paintSkills(force) {
  const st = S.stats(state);
  const key = `${state.active}:${st.spd}`;
  if (force || key !== skillKey) {
    skillKey = key;
    el.skills.innerHTML = D.CLASSES[state.active].skills.map((id, i) => {
      const sk = D.SKILLS[id];
      return `<button class="skill" type="button" data-skill="${id}"><span class="name">${i + 1}. ${skillName(id)}</span>`
        + `<span class="timing">${t('tw.timing', { pre: S.cost(sk.pre, st.spd), post: S.cost(sk.post, st.spd) })}</span></button>`;
    }).join('');
  }
  const ready = S.canAct(state);
  for (const b of el.skills.children) {
    b.disabled = !ready;
    b.setAttribute('aria-pressed', String(aiming === b.dataset.skill));
  }
}

function paint() {
  if (!state) return;
  if (dirtyTiles) paintTiles();
  if (state.tick !== lastPainted || dirtyTiles) {
    paintMarks();
    paintTimeline();
    paintStatus();
    paintTurn();
    paintSkills(false);
    lastPainted = state.tick;
  }
  const now = performance.now();
  drawUnits(now);
  paintFloats(now);
}

function repaint() { lastPainted = -1; }

// --- 입력 ---

function act(ok) {
  if (!ok) { Sound.play('nope'); return; }
  aiming = null;
  repaint();
}

function pressSkill(id) {
  if (!S.canAct(state)) return;
  const sk = D.SKILLS[id];
  plan = null;
  if (sk.area) { act(S.useSkill(state, world, id)); return; }
  const list = S.targets(state, world, id);
  if (!list.length) { aiming = null; toast(t('tw.toast.noTarget')); Sound.play('nope'); repaint(); return; }
  // 한 번 더 누르거나 대상이 하나뿐이면 가장 가까운 것을 친다. 판단을 빨리 끝내야 하는 게임이라
  // 고르는 단계를 줄일 수 있는 곳은 줄인다.
  if (aiming === id || list.length === 1) {
    const h = state.hero;
    list.sort((a, b) => S.cheb(h, a) - S.cheb(h, b));
    act(S.useSkill(state, world, id, list[0].id));
    return;
  }
  aiming = id;
  toast(t('tw.toast.pick'));
  repaint();
}

el.skills.addEventListener('click', (e) => {
  const b = e.target.closest('.skill');
  if (b) pressSkill(b.dataset.skill);
});

el.board.addEventListener('click', (e) => {
  const r = el.board.getBoundingClientRect();
  const cam = camera();
  const x = cam.x + Math.floor(((e.clientX - r.left) / r.width) * VW + shift.x);
  const y = cam.y + Math.floor(((e.clientY - r.top) / r.height) * VH + shift.y);
  const u = S.unitAt(state, x, y);
  if (aiming) {
    const target = S.targets(state, world, aiming).find((m) => m.id === (u && u.id));
    if (target) act(S.useSkill(state, world, aiming, target.id));
    else { aiming = null; repaint(); }
    return;
  }
  if (u && u.id === 0) { if (S.atInn(state)) el.innOpen.click(); return; }
  choose(x, y);
});

// 칸 하나를 골랐을 때. 붙은 적이면 치고, 이번 차례에 닿는 칸이면 가고, 더 멀면 차례마다 그쪽으로 간다.
//
// 차례 전에 누르면 그 칸을 짚어 두기만 한다(커서). 저절로 나가게 하면 행동 예약이 되는데, 예약은
// 보류했다 — 차례가 오면 다시 눌러야 한다.
function choose(x, y) {
  const h = state.hero;
  const u = S.unitAt(state, x, y);
  if (!S.canAct(state)) { cursor = { x, y }; repaint(); return; }
  cursor = null;
  if (u && u.id !== 0 && S.isVisible(state, world, x, y)) {
    if (S.cheb(h, u) <= 1 && S.canAct(state)) { attemptMove(() => S.move(state, world, x - h.x, y - h.y)); return; }
    plan = { type: 'chase', id: u.id };
  } else if (reach.has(W.tileId(world, x, y)) && S.canAct(state)) {
    plan = null;
    attemptMove(() => S.moveTo(state, world, x, y));
    return;
  } else if (inWorld(x, y) && (S.isVisible(state, world, x, y) || S.wasSeen(state, world, x, y)) && W.passable(world, x, y)) {
    plan = { type: 'go', x, y };
  } else { Sound.play('nope'); return; }
  attemptMove(drive);
}

function attemptMove(fn) {
  const before = { x: state.hero.x, y: state.hero.y };
  const ok = fn();
  if (ok === false) Sound.play('nope');
  handleEvents();
  if (state.hero.x !== before.x || state.hero.y !== before.y) moved();
  aiming = null;
  repaint();
}

const KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0], q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
};

window.addEventListener('keydown', (e) => {
  if (paused || e.ctrlKey || e.metaKey || e.altKey) return;
  const dir = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
  // 방향키는 칸을 고르는 커서를 옮기고, 엔터·스페이스로 그 칸을 고른다. 차례 전에도 커서는
  // 움직이므로 미리 갈 곳을 짚어 두고 차례가 오면 누르기만 하면 된다.
  if (dir) {
    e.preventDefault();
    aiming = null;
    const h = state.hero;
    const c = cursor || { x: h.x, y: h.y };
    const nx = Math.max(h.x - CX, Math.min(h.x + CX, c.x + dir[0]));
    const ny = Math.max(h.y - CY, Math.min(h.y + CY, c.y + dir[1]));
    cursor = { x: nx, y: ny };
    repaint();
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && cursor) {
    e.preventDefault();
    if (cursor.x === state.hero.x && cursor.y === state.hero.y) { cursor = null; repaint(); return; }
    if (!S.canAct(state)) { Sound.play('nope'); return; }
    choose(cursor.x, cursor.y);
    return;
  }
  const digit = /^Digit([1-3])$/.exec(e.code);
  if (digit) {
    e.preventDefault();
    const id = D.CLASSES[state.active].skills[Number(digit[1]) - 1];
    if (id) pressSkill(id);
    return;
  }
  if (e.key === 'Escape' && (aiming || cursor)) { aiming = null; cursor = null; repaint(); }
});

// --- 시간 속도 ---

function paintSpeed() {
  for (const b of document.querySelectorAll('[data-speed]')) b.setAttribute('aria-pressed', String(b.dataset.speed === speed));
}

for (const b of document.querySelectorAll('[data-speed]')) {
  b.addEventListener('click', () => {
    speed = b.dataset.speed;
    try { localStorage.setItem(SPEED_KEY, speed); } catch { /* 무시 */ }
    Sound.play('click');
    paintSpeed();
  });
}

// --- 시트 ---

const pause = () => { paused++; repaint(); };
const resume = () => { paused = Math.max(0, paused - 1); last = performance.now(); repaint(); };

function paintStats() {
  const st = S.stats(state);
  const c = state.chars[state.active];
  el.statsTitle.textContent = `${className(state.active)} · ${t('tw.lv', { lv: c.lv })}`;
  el.statsExp.textContent = t('tw.exp', { exp: c.exp, need: D.GROWTH.need(c.lv) });
  const rows = [['hp', st.maxHp], ['str', st.str], ['spd', st.spd], ['sight', st.sight]];
  el.statList.innerHTML = rows.map(([k, v]) => `<li><span>${t(`tw.stat.${k}`)}</span><span class="val">${v}</span>`
    + (k === 'sight' ? '<span class="plus"></span>' : `<button class="btn plus" type="button" data-stat="${k}"${c.points > 0 ? '' : ' disabled'}>+</button>`) + '</li>').join('');
  el.statsPoints.textContent = t('tw.points', { n: c.points });
}

el.statList.addEventListener('click', (e) => {
  const b = e.target.closest('[data-stat]');
  if (!b || !S.allocate(state, b.dataset.stat)) return;
  Sound.play('click');
  paintStats();
  paintSkills(true);
  save();
  repaint();
});

function paintInn() {
  el.charList.innerHTML = Object.keys(D.CLASSES).map((id) => {
    const line = t('tw.charLine', { name: className(id), lv: state.chars[id].lv });
    const right = id === state.active ? `<span class="here">${t('tw.active')}</span>`
      : `<button class="btn" type="button" data-char="${id}">${t('tw.switch', { name: className(id) })}</button>`;
    return `<li><span>${line}</span>${right}</li>`;
  }).join('');
}

el.rest.addEventListener('click', () => {
  if (!S.rest(state)) return;
  state.events = [];
  Sound.play('rest');
  toast(t('tw.toast.rested'));
  save();
  repaint();
});

el.charList.addEventListener('click', (e) => {
  const b = e.target.closest('[data-char]');
  if (!b || !S.switchTo(state, world, b.dataset.char)) return;
  state.events = [];
  Sound.play('rest');
  plan = null; aiming = null;
  dirtyTiles = true;
  paintInn();
  paintSkills(true);
  save();
  repaint();
});

window.SharedSheet.bind({ sheet: el.help, opener: el.helpOpen, closer: el.helpClose, onOpen: pause, onClose: resume });
window.SharedSheet.bind({ sheet: el.stats, opener: el.statsOpen, closer: el.statsClose, onOpen: () => { paintStats(); pause(); }, onClose: resume });
window.SharedSheet.bind({ sheet: el.inn, opener: el.innOpen, closer: el.innClose, onOpen: () => { paintInn(); pause(); }, onClose: resume });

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

window.addEventListener('pagehide', () => { if (state) save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && state) save(); });

// --- 시작 ---

let saved = null;
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch { /* 무시 */ }
state = S.adopt(saved) || S.create((Math.random() * 2 ** 32) | 0);
paintSpeed();
paintSkills(true);
ensureChunks();
requestAnimationFrame(frame);

window.TickWorldDebug = { state: () => state, world: () => world, save };

})();
