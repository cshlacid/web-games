'use strict';

// 화면과 손가락. 규칙은 network·traffic·mission이 들고 있고 여기서는 잇고 보여 주기만 한다.
(function () {
const t = SharedI18n.t;
const $ = (id) => document.getElementById(id);
const el = {};
for (const id of ['field', 'board', 'label', 'tip', 'goals', 'fill', 'hold', 'money', 'stage-no', 'stage-name', 'undo', 'over', 'pause', 'pause-text', 'fast',
  'go', 'remove', 'result', 'result-stars', 'result-title', 'result-note', 'result-stay', 'result-next', 'cards', 'total', 'sound', 'music']) el[id.replace(/-(\w)/g, (m, c) => c.toUpperCase())] = $(id);

const STORE = 'web-games.roadworks.missions';
// 비공개 시험판만 처음부터 다 연다.
const OPEN_ALL = false;
// 확인은 3초에 끝낸다. 8배로 15초를 보였더니 길다는 말이 바로 나왔다(사용자가 지적함).
const FAST = 3, SLOW = 0.2, PROOF = 40;
const TOP = 18, FIT_H = 504;   // 위아래 빈 땅을 조금 잘라 도시를 키운다

let save = {};
try { save = JSON.parse(localStorage.getItem(STORE)) || {}; } catch { /* 저장을 못 읽으면 처음부터 */ }
const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(save)); } catch { /* 저장이 막힌 브라우저 */ } };

const dark = window.matchMedia('(prefers-color-scheme: dark)');
const ui = { picked: -1, clock: 0, pops: [], guide: null, draft: null };
const sheetsOfCity = [document.createElement('canvas'), document.createElement('canvas')];
let index = 0, stage, net, sim, mission, base, view;
let paused = false, fast = false, over = false, sheets = 0, acc = 0, last = 0;
let turn = 0;   // 잇고 켠 차례. 되돌리기가 마지막 것을 찾는다
let raw = null, pointer = null, finger = null, fresh = false, tipTimer = 0;

RoadIcons.paint(document);
SharedIcons.paint(document);

// ---- 판 ----

// 못 푼 미션 셋까지는 앞으로 나갈 수 있다. 하나에 막히면 나머지를 못 보는 것보다 낫다.
const AHEAD = 3;
const opened = (i) => OPEN_ALL || save[Stages[i].id] > 0 || Stages.slice(0, i).filter((s) => !save[s.id]).length < AHEAD;
const left = () => Mission.budgetOf(stage, mission.step) - net.cost;

function traffic() {
  sim = Traffic.create(net, Mission.flowsOf(stage, 0), 7);
  mission = Mission.create(stage);
  if (!mission.rush) Traffic.run(sim, Mission.WARM);
}

function open(i) {
  index = i; stage = Stages[i];
  net = Net.build(stage, []);
  over = false; paused = false; acc = 0;
  ui.picked = -1; ui.pops = []; ui.draft = null; raw = null; pointer = null;
  ui.guide = stage.guide ? stage.guide.map(([x, y]) => ({ x, y })) : null;
  traffic();
  el.result.hidden = true;
  el.over.hidden = !stage.over;
  save.at = stage.id; keep();
  el.stageNo.textContent = String(i + 1);
  el.stageName.textContent = t('road.s.' + stage.id);
  goals(); bake(); buttons();
  // 지도 아래쪽 건물을 덮는 자리라 읽을 만큼만 띄운다. 도움말을 열면 다시 볼 수 있다.
  const hint = t(stage.kind ? 'road.k.' + stage.kind : 'road.t.' + stage.id);
  tip(hint, 9000);
  $('help-now').textContent = hint;
}

function relay(strokes, lights) {
  const next = Net.build(stage, strokes, lights || net.lights);
  net = next;
  Traffic.swap(sim, net); Mission.touch(mission);
  ui.picked = -1;
  bake(); buttons();
  return next.lost.length;
}

// ---- 그림 ----

function size() {
  const w = el.field.clientWidth, h = el.field.clientHeight, dpr = Math.min(2.5, window.devicePixelRatio || 1);
  if (!w || !h) return;
  const k = Math.min(w / 356, h / FIT_H);
  el.board.width = Math.round(w * dpr); el.board.height = Math.round(h * dpr);
  view = { k: k * dpr, ox: (w - 360 * k) / 2 * dpr, oy: ((h - FIT_H * k) / 2 - TOP * k) * dpr, dpr };
}

function bake() {
  if (!view) size();
  if (!view) return;
  // 길을 놓을 때마다 새 캔버스를 만들면 아이폰에서 캔버스 메모리가 먼저 바닥난다. 둘을 돌려 쓴다.
  for (const c of sheetsOfCity) if (c.width !== el.board.width || c.height !== el.board.height) { c.width = el.board.width; c.height = el.board.height; }
  base = Art.bake(sheetsOfCity[0], sheetsOfCity[1], net, dark.matches, view);
}

function goals() {
  el.goals.replaceChildren(...mission.goals.map((g) => {
    const li = document.createElement('li'), name = document.createElement('span'), now = document.createElement('b');
    name.textContent = t('road.goal.' + g.type, g);
    li.append(name, now);
    return li;
  }));
}

let hudAt = 0;
function hud(now) {
  if (now - hudAt < 120) return;
  hudAt = now;
  mission.goals.forEach((g, i) => {
    const li = el.goals.children[i], v = Mission.value(g, sim), ok = Mission.met(g, sim);
    const text = g.type === 'rush' ? t('road.now.rush', { v, count: g.count }) : v === Infinity ? t('road.now.none') : t('road.now.' + g.type, { v: Math.round(v) });
    if (li.lastChild.textContent !== text) li.lastChild.textContent = text;
    li.className = ok ? 'ok' : '';
  });
  let share, words;
  if (mission.state === 'won') {
    share = 1; words = t('road.won');
  } else if (mission.rush) {
    share = 1 - mission.time / mission.rush.time;
    words = mission.waiting ? t('road.ready') : t('road.left', { n: Math.max(0, Math.ceil(mission.rush.time - mission.time)) });
  } else if (mission.proof) {
    share = mission.proof.t / Mission.PROOF;
    words = t('road.proof');
  } else {
    share = mission.hold / mission.need;
    words = t('road.hold', { n: Math.max(0, Math.ceil(mission.need - mission.hold)) });
  }
  el.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, share))})`;
  if (el.hold.textContent !== words) el.hold.textContent = words;
}

function buttons() {
  const n = left();
  el.money.textContent = String(n);
  el.money.parentNode.classList.toggle('low', n < 60);
  el.undo.disabled = !net.strokes.length && !net.lights.length;
  el.over.setAttribute('aria-pressed', String(over));
  el.fast.setAttribute('aria-pressed', String(fast));
  el.pause.setAttribute('aria-pressed', String(paused));
  el.pauseText.textContent = t(paused ? 'road.play' : 'road.pause');
  const icon = paused ? 'play' : 'pause', slot = el.pause.firstElementChild;
  if (slot.dataset.roadIcon !== icon) { slot.dataset.roadIcon = icon; slot.innerHTML = RoadIcons.svg(icon); }
  el.remove.hidden = ui.picked < 0;
  if (ui.picked >= 0) el.remove.textContent = t('road.remove', { n: net.strokes[ui.picked].cost });
  const done = mission.state === 'won' && el.result.hidden;
  el.go.hidden = ui.picked >= 0 || !(mission.waiting || done);
  el.go.textContent = done ? t(index + 1 < Stages.length ? 'road.next' : 'road.list') : t('road.go');
}

function tip(text, ms) {
  clearTimeout(tipTimer);
  el.tip.textContent = text; el.tip.classList.remove('off');
  if (ms) tipTimer = setTimeout(() => el.tip.classList.add('off'), ms);
}

// ---- 손가락 ----

const toCity = (e) => {
  const r = el.board.getBoundingClientRect();
  return { x: ((e.clientX - r.left) * view.dpr - view.ox) / view.k, y: ((e.clientY - r.top) * view.dpr - view.oy) / view.k, px: e.clientX - r.left, py: e.clientY - r.top };
};
const why = (d) => (d.why === 'money' ? t('road.why.money', { n: d.cost - left() }) : t('road.why.' + d.why));

function think() {
  const d = Net.plan(net, raw, { over });
  if (d.ok && d.cost > left()) { d.ok = false; d.why = 'money'; }
  // 아직 긋는 중이라 끝이 안 닿은 것은 잘못이 아니다.
  d.soft = d.why === 'open' || d.why === 'short';
  ui.draft = d;
  const L = el.label;
  L.hidden = false;
  L.className = d.ok || d.soft ? '' : 'bad';
  L.textContent = d.ok || d.soft ? t('road.cost', { n: d.cost }) : why(d);
  const w = L.offsetWidth, W = el.field.clientWidth, y = finger.py < 96 ? finger.py + 40 : finger.py - 82;
  L.style.transform = `translate(${Math.max(6, Math.min(W - w - 6, finger.px - w / 2))}px, ${y}px)`;
}

el.board.addEventListener('pointerdown', (e) => {
  if (pointer !== null || e.button > 0 || !el.result.hidden) return;
  const p = toCity(e);
  pointer = e.pointerId; finger = p; raw = null;
  try { el.board.setPointerCapture(pointer); } catch { /* 합성 이벤트에는 잡을 포인터가 없다 */ }
  const from = Net.snap(net, p, 30);
  if (!from) { pointer = null; if (ui.picked >= 0) { ui.picked = -1; buttons(); } else tip(t('road.why.start'), 1800); return; }
  raw = [{ x: from.x, y: from.y }];
  raw.tap = p;
  el.tip.classList.add('off');
});
el.board.addEventListener('pointermove', (e) => {
  if (e.pointerId !== pointer || !raw) return;
  const p = toCity(e), b = raw[raw.length - 1];
  finger = p;
  if (raw.length === 1 && Math.hypot(p.x - raw.tap.x, p.y - raw.tap.y) < 9) return;
  if (raw.length === 1) { ui.picked = -1; ui.guide = null; buttons(); RoadSound.play('grab'); }
  if (Math.hypot(p.x - b.x, p.y - b.y) > 2.5) { raw.push({ x: p.x, y: p.y }); fresh = true; }
});
function lift(e, cancelled) {
  if (e.pointerId !== pointer) return;
  const pts = raw, tap = raw && raw.length === 1 ? raw.tap : null;
  pointer = null;
  if (!cancelled && pts && !tap) { think(); finish(); } else if (tap && !cancelled) pick(tap);
  raw = null; fresh = false; ui.draft = null; el.label.hidden = true;
}
el.board.addEventListener('pointerup', (e) => lift(e, false));
el.board.addEventListener('pointercancel', (e) => lift(e, true));

function finish() {
  const d = ui.draft;
  if (!d.ok) { tip(why(d), 2200); RoadSound.play('bad'); return; }
  relay(net.strokes.concat({ pts: d.pts, over: d.over, n: ++turn }));
  RoadSound.play('place');
  if (over) { over = false; buttons(); }
  for (const v of d.vias) pop(v, Art.DAY.own);
}

// 켜고 끄기가 한 번 누르기다. 고르고 다시 단추를 누르게 하면 견주어 보기가 번거롭다.
function toggle(c) {
  const on = c.light;
  if (!on && left() < Net.LIGHT_COST) { tip(t('road.why.money', { n: Net.LIGHT_COST - left() }), 2200); RoadSound.play('bad'); return; }
  relay(net.strokes, on ? net.lights.filter((l) => Math.hypot(l.x - c.x, l.y - c.y) > 1) : net.lights.concat({ x: c.x, y: c.y, n: ++turn }));
  RoadSound.play(on ? 'remove' : 'light');
  tip(t(on ? 'road.lightOff' : 'road.lightOn', { n: Net.LIGHT_COST }), 2000);
  pop(c, Art.DAY.own);
}

function pick(p) {
  const c = Net.crossingAt(net, p, 19);
  if (c) { toggle(c); return; }
  let best = null;
  for (const e of net.edges) {
    if (e.dead || e.own < 0) continue;
    const h = Geom.nearest(e.line, p);
    if (h.d < 18 && (!best || h.d < best.d)) best = { d: h.d, own: e.own };
  }
  ui.picked = best && best.own !== ui.picked ? best.own : -1;
  buttons();
}

function erase(i) {
  const was = net.cost, n = relay(net.strokes.filter((s, j) => j !== i));
  RoadSound.play('remove');
  tip(t(n ? 'road.removedMore' : 'road.removed', { n: was - net.cost, k: n }), 2400);
}

const pop = (p, col) => { if (ui.pops.length < 40) ui.pops.push({ x: p.x, y: p.y, col, t: 0 }); };

// ---- 결과 ----

function end(kind) {
  const won = kind === 'won', stars = won ? Mission.stars(stage, net.cost) : 0;
  if (won) { save[stage.id] = Math.max(save[stage.id] || 0, stars); keep(); }
  RoadSound.play(won ? 'win' : 'lose');
  ui.picked = -1; raw = null; pointer = null; ui.draft = null; el.label.hidden = true; el.tip.classList.add('off');
  el.resultStars.hidden = !won;
  el.resultStars.innerHTML = row(stars);
  el.resultStars.setAttribute('aria-label', t('road.stars', { n: stars, all: 3 }));
  el.resultTitle.textContent = t(won ? 'road.won' : 'road.lost');
  el.resultNote.textContent = !won ? t('road.lostNote', { count: mission.rush.count, v: Mission.value(mission.rush, sim) })
    : stars === 3 ? t('road.wonNote', { cost: net.cost })
      : t('road.wonMore', { cost: net.cost, next: stage.stars[stars - 1], n: stars + 1 });
  el.resultStay.textContent = t(won ? 'road.stay' : 'road.again');
  el.resultNext.textContent = t(!won ? 'road.fix' : index + 1 < Stages.length ? 'road.next' : 'road.list');
  el.result.hidden = false;
  buttons();
}
const row = (n) => [1, 2, 3].map((i) => `<span${i > n ? ' class="none"' : ''}>${RoadIcons.svg('star')}</span>`).join('');

function onward() { if (index + 1 < Stages.length) open(index + 1); else { el.result.hidden = true; buttons(); $('list-open').click(); } }
el.resultNext.addEventListener('click', () => {
  if (mission.state === 'won') { onward(); return; }
  // 몰린 차만 처음으로 돌리고 이은 도로는 그대로 둔다.
  el.result.hidden = true; traffic(); goals(); buttons();
});
el.resultStay.addEventListener('click', () => { if (mission.state === 'won') { el.result.hidden = true; buttons(); } else open(index); });

// ---- 단추 ----

el.undo.addEventListener('click', () => {
  const s = net.strokes[net.strokes.length - 1], l = net.lights[net.lights.length - 1];
  if (l && (!s || l.n > s.n)) toggle(Net.crossingAt(net, l, 5)); else erase(net.strokes.length - 1);
});
el.remove.addEventListener('click', () => erase(ui.picked));
el.over.addEventListener('click', () => { over = !over; buttons(); });
el.pause.addEventListener('click', () => { paused = !paused; buttons(); });
el.fast.addEventListener('click', () => { fast = !fast; buttons(); });
el.go.addEventListener('click', () => {
  if (mission.state === 'won') { onward(); return; }
  mission.waiting = false; paused = false; el.tip.classList.add('off'); RoadSound.play('go'); buttons();
});
const speaker = () => { el.sound.setAttribute('aria-pressed', String(RoadSound.prefs.sfx)); el.music.setAttribute('aria-pressed', String(RoadSound.prefs.bgm)); };
el.sound.addEventListener('click', () => { RoadSound.setSfx(!RoadSound.prefs.sfx); speaker(); });
el.music.addEventListener('click', () => { RoadSound.setBgm(!RoadSound.prefs.bgm); speaker(); });
speaker();

function cards() {
  let sum = 0, now = null;
  const boxes = Stages.map((s, i) => {
    const b = document.createElement('button'), got = save[s.id] || 0, ok = opened(i);
    sum += got;
    b.type = 'button'; b.disabled = !ok;
    if (i === index) { b.setAttribute('aria-current', 'true'); now = b; }
    const paths = s.roads.map((r) => `<path d="M${r.map((p) => p.join(' ')).join('L')}"/>`).join('');
    const water = (s.water || []).map((w) => `<path stroke="#74c3e8" stroke-width="${w.w}" d="M${w.pts.map((p) => `${p.x.toFixed(0)} ${p.y.toFixed(0)}`).join('L')}"/>`).join('');
    const dots = s.places.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="24" fill="${Art.COLS[p.col]}" stroke="none"/>`).join('');
    b.innerHTML = `<svg class="map" viewBox="0 0 360 540" aria-hidden="true">${water}${paths}${dots}</svg><span><strong></strong><span class="stars" role="img"></span></span>`;
    b.querySelector('strong').textContent = `${i + 1}. ${t('road.s.' + s.id)}`;
    const st = b.querySelector('.stars');
    st.innerHTML = ok ? row(got) : RoadIcons.svg('lock');
    st.setAttribute('aria-label', ok ? t('road.stars', { n: got, all: 3 }) : t('road.locked'));
    b.addEventListener('click', () => { list.close(); open(i); });
    return b;
  });
  el.cards.replaceChildren(...Stages.chapters.map((c, k) => {
    const part = document.createElement('section'), head = document.createElement('h3'), name = document.createElement('span'), got = document.createElement('small'), grid = document.createElement('div');
    const mine = Stages.map((s, i) => i).filter((i) => Stages[i].chapter === k);
    name.textContent = t('road.c.' + c);
    got.textContent = t('road.stars', { n: mine.reduce((n, i) => n + (save[Stages[i].id] || 0), 0), all: mine.length * 3 });
    head.append(name, got);
    grid.className = 'cards'; grid.append(...mine.map((i) => boxes[i]));
    part.append(head, grid);
    return part;
  }));
  // 쉰 장을 처음부터 넘기지 않게 지금 미션이 보이는 데서 연다.
  if (now) requestAnimationFrame(() => now.scrollIntoView && now.scrollIntoView({ block: 'center' }));
  el.total.textContent = t('road.stars', { n: sum, all: Stages.length * 3 });
}
const hush = (fn) => ({ onOpen: () => { sheets++; if (fn) fn(); }, onClose: () => { sheets--; } });
const list = SharedSheet.bind({ sheet: $('list'), opener: $('list-open'), ...hush(cards) });
SharedSheet.bind({ sheet: $('help'), opener: $('help-open'), ...hush() });

// ---- 시계 ----

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (!view || !base) return;
  ui.clock += dt;
  if (fresh) { fresh = false; think(); }
  const still = paused || sheets > 0 || document.hidden || mission.waiting || !el.result.hidden;
  if (!still) {
    acc += dt * (raw && raw.length > 1 ? SLOW : mission.proof ? PROOF : fast ? FAST : 1);
    while (acc >= Traffic.DT) {
      acc -= Traffic.DT;
      Traffic.step(sim);
      const r = Mission.tick(mission, sim, Traffic.DT);
      if (r === 'step') {
        Traffic.setFlows(sim, net, Mission.flowsOf(stage, mission.step)); sim.replan = 0;
        acc = 0; goals(); buttons(); RoadSound.play('step');
        tip(t('road.step', { n: stage.steps[mission.step].budget }), 5000);
      } else if (r === 'again') {
        const p = mission.report;
        acc = 0;
        tip(p.full ? t('road.againFull', { all: Math.round(p.asked), out: Math.round(p.out) }) : t('road.again'), 6000); RoadSound.play('bad');
      } else if (r) { hudAt = 0; hud(now); end(r); acc = 0; break; }
    }
  }
  // 빨리 감는 동안에는 도착 물결이 한꺼번에 쏟아져 건물을 가린다.
  if (!mission.proof) for (const c of sim.done) { const p = net.nodes[c.to]; pop(p, Art.COLS[p.place.col]); }
  sim.done.length = 0;
  for (const p of ui.pops) p.t += dt;
  ui.pops = ui.pops.filter((p) => p.t < 0.7);
  Art.draw(el.board.getContext('2d'), base, net, sim, ui);
  hud(now);
}

const refit = () => { size(); if (net) bake(); };
new ResizeObserver(refit).observe(el.field);
dark.addEventListener('change', refit);

size();
const at = Stages.findIndex((s) => s.id === save.at);
open(at > 0 && opened(at) ? at : 0);
requestAnimationFrame(frame);
})();
