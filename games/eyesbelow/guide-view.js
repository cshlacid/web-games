'use strict';

// 안내를 그린다. 처음 시작할 때의 연습(startTour)과, 새것이 나올 때 올라오는 시트(show) 둘이다.
// 판은 만지지 않는다 — 연습 판을 깔고 두던 판을 되돌리는 것은 main.js가 한다.
(function () {

const Guide = window.EyesBelowGuide;
const Art = window.EyesBelowArt;
const t = SharedI18n.t;
const $ = (id) => document.getElementById(id);

const KEY = 'web-games.minedungeon.guide';

// --- 본 것 ---
//
// 판의 저장과 따로 둔다. 규칙을 고쳐 두던 판을 버려도 안내를 처음부터 다시 보게 되지 않는다.

let seen = null; // null이면 아직 한 번도 적지 않은 기기

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && Array.isArray(saved.seen)) seen = new Set(saved.seen);
  } catch { /* 무시 */ }
  return seen;
}

function remember(ids) {
  seen = new Set([...(seen || []), ...ids]);
  try { localStorage.setItem(KEY, JSON.stringify({ seen: [...seen] })); } catch { /* 무시 */ }
}

// --- 그림 ---

const level = (id) => Number(id.slice(3));
const isFoe = (id) => id.startsWith('foe');

function board(id) {
  const { w, h, cells, values, levels } = Guide.example(id);
  const html = cells.map((cell) => {
    if (cell.wall) return '<span class="ex ex-wall"></span>';
    if (cell.open) {
      return `<span class="ex ex-open k-${cell.kind}">${Art.kind(cell.kind)}<b>${cell.value === null ? '?' : cell.value}</b></span>`;
    }
    return `<span class="ex${cell.counted ? ' ex-counted' : ' ex-far'}">${cell.level ? Art.foe(cell.level) : ''}</span>`;
  }).join('');
  const list = levels.join(['max', 'min', 'top2'].includes(id) ? ', ' : ' + ');
  return `<div class="ex-board${h > 5 ? ' ex-small' : ''}" style="--cols: ${w}">${html}</div>`
    + `<p class="ex-say">${t(`md.ex.${id}`, { list, value: values[0], other: values[1] })}</p>`;
}

// 맞닿은 두 마리와 그래도 되는지
const pair = (a, b, ok) => `<span class="ex-pair${ok ? '' : ' no'}"><span class="ex-board" style="--cols: 2"><span class="ex">${Art.foe(a)}</span><span class="ex">${Art.foe(b)}</span></span>`
  + `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ok ? 'M2.5 8.5 L6.5 12.5 L13.5 4' : 'M3.5 3.5 L12.5 12.5 M12.5 3.5 L3.5 12.5'}"/></svg></span>`;

const PICTURES = {
  apart: () => `<div class="ex-pairs">${pair(2, 3, true)}${pair(2, 2, false)}</div>`,
  untold: () => `<div class="ex-mode">${[1, 2, 3].map((lv) => `<span class="mode"><b>${lv}</b><span class="left">${Art.foe(lv)}<i>?</i></span></span>`).join('')}</div>`,
  bossHidden: () => `<div class="ex-foe">${Art.foe(8)}</div>`,
  bossSeal: () => `<div class="ex-boss" data-left="3">${Art.boss('seal')}</div>`,
  bossPhase: () => `<div class="ex-boss" data-hits="0">${Art.boss('phase')}</div>`,
  herb: () => `<div class="ex-foe">${Art.herb()}</div>`,
  tall: () => `<div class="ex-tall"><div class="ex-board" style="--cols: 6">${'<span class="ex ex-counted"></span>'.repeat(12)}</div>`
    + `<p class="more-demo">${Art.chevron(false)}<span>${t('md.more.down', { n: 5 })}</span>${Art.chevron(false)}</p></div>`,
  gate: () => `<div class="ex-gate"><span class="ex-steps">${[1, 1, 1, 0, 0].map((on) => `<i${on ? ' class="on"' : ''}></i>`).join('')}</span>`
    + `<svg viewBox="0 0 24 12" aria-hidden="true"><path d="M2 6 H20 M15 1.5 L20.5 6 L15 10.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`
    + '<span class="ex-steps next"><i></i><i></i><i></i><i></i><i></i></span></div>',
  range: () => `<div class="ex-range">${['0~3', '0 2', '5'].map((mark, k) => `<span><span class="ex ex-note">${mark}</span>${t(`md.ex.range${k}`)}</span>`).join('')}</div>`,
};

function picture(id) {
  if (isFoe(id)) return `<div class="ex-foe">${Art.foe(level(id))}</div>`;
  return PICTURES[id] ? PICTURES[id]() : board(id);
}

const values = (id) => ({ n: isFoe(id) ? level(id) : 0, hp: isFoe(id) ? level(id) + 1 : 0 });
const titleOf = (id) => t(`md.guide.${isFoe(id) ? 'foe' : id}`, values(id));
const bodyOf = (id) => t(`md.guide.${isFoe(id) ? 'foe' : id}.body`, values(id));

// --- 새것이 나올 때의 시트 ---

let pages = [];
let page = 0;

const sheet = window.SharedSheet.bind({ sheet: $('guide'), closer: null });

// 실제로 보인 장만 본 것으로 친다. 중간에 닫으면 나머지는 다음에 다시 나온다.
function turn(k) {
  page = k;
  const id = pages[k];
  const last = k === pages.length - 1;
  $('guide-title').textContent = titleOf(id);
  $('guide-picture').innerHTML = picture(id);
  $('guide-body').innerHTML = bodyOf(id);
  $('guide-next').textContent = last ? t('md.guide.ok') : t('md.guide.more', { now: k + 1, all: pages.length });
  remember([id]);
}

function show(ids) {
  if (!ids.length) return;
  pages = ids;
  turn(0);
  sheet.open();
}

$('guide-next').addEventListener('click', () => {
  if (page + 1 < pages.length) turn(page + 1); else sheet.close();
});

// 도움말에서 다시 보는 목록
function paintIndex(node, onPick) {
  node.innerHTML = '';
  for (const id of Guide.ITEMS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guide-pick';
    const floor = Guide.firstFloor.get(id);
    button.innerHTML = `<span>${titleOf(id)}</span>${floor === undefined ? '' : `<i>${t('md.floor', { n: floor + 1 })}</i>`}`;
    button.addEventListener('click', () => { onPick(); show([id]); });
    node.append(button);
  }
}

// --- 연습 ---
//
// 한 걸음에 한 곳만 빛내고, 그 밖을 누른 것은 받지 않는다. 말은 판과 단추 사이의 자리에 두어
// 무엇도 가리지 않는다 — 떠 있는 말풍선은 작은 폰에서 짚는 곳을 덮는다.

let tour = null; // { app, read, onEnd, step }

const AREAS = ['.status', '.board-wrap', '.dock'];

function spots(at) {
  const { app } = tour;
  if (at === 'modes') return app.querySelector('#modes');
  if (at === 'gauges') return app.querySelector('.gauges');
  if (at === 'level') return app.querySelector('#level-up');
  if (at === 'hint') return app.querySelector('#hint');
  if (at === 'zone') return app.querySelector('#zone');
  if ('cell' in at) return app.querySelector(`#board .cell[data-i="${at.cell}"]`);
  return app.querySelector(`#modes [data-mode="${at.mode}"]`);
}

function clear() {
  for (const node of tour.app.querySelectorAll('.guide-ring')) node.classList.remove('guide-ring');
  for (const node of tour.app.querySelectorAll('.guide-dim')) node.classList.remove('guide-dim');
}

// 단추 하나를 크게 그리고 무엇이 무엇인지 옆에 적는다.
const buttonPicture = () => `<div class="ex-mode"><span class="mode"><b>2</b><span class="left">${Art.foe(2)}<i>3</i></span></span>`
  + `<ul>${['level', 'foe', 'left'].map((part) => `<li>${t(`md.tour.notes.${part}`)}</li>`).join('')}</ul></div>`;

function step(k) {
  clear();
  tour.step = k;
  const { id, at, met } = Guide.STEPS[k];
  const nodes = at.map(spots);
  for (const node of nodes) node.classList.add('guide-ring');
  for (const area of AREAS) {
    const node = tour.app.querySelector(area);
    node.classList.toggle('guide-dim', !nodes.some((spot) => node.contains(spot)));
  }
  $('coach-count').textContent = `${k + 1}/${Guide.STEPS.length}`;
  $('coach-say').innerHTML = (id === 'notes' ? buttonPicture() : '') + `<p>${t(`md.tour.${id}`)}</p>`;
  $('coach-next').hidden = Boolean(met);
  $('coach-next').textContent = t(k === Guide.STEPS.length - 1 ? tour.endLabel : 'md.tour.next');
  $('coach-do').hidden = !met;
  $('coach-skip').hidden = k === Guide.STEPS.length - 1;
  // 작은 폰에서는 말과 짚는 곳이 한 화면에 다 들지 않을 수 있다. 짚는 곳이 먼저다.
  $('coach').scrollIntoView({ block: 'nearest' });
  nodes[0].scrollIntoView({ block: 'nearest' });
}

function startTour(options) {
  tour = { ...options, step: 0 };
  tour.app.classList.add('touring');
  $('coach').hidden = false;
  step(0);
}

function stopTour() {
  if (!tour) return;
  const { app, onEnd } = tour;
  clear();
  app.classList.remove('touring');
  $('coach').hidden = true;
  tour = null;
  // 연습에서 해 본 것은 다시 말하지 않는다. 건너뛴 사람에게도 바로 또 띄우지 않는다.
  remember(['sum']);
  onEnd();
}

$('coach-next').addEventListener('click', () => {
  if (tour.step + 1 < Guide.STEPS.length) step(tour.step + 1); else stopTour();
});
$('coach-skip').addEventListener('click', stopTour);

function bindTour(app) {
  app.addEventListener('click', (event) => {
    if (!tour || !event.target.closest(AREAS.join())) return;
    const { met } = Guide.STEPS[tour.step];
    if (met && event.target.closest('.guide-ring')) return;
    event.preventDefault();
    event.stopPropagation();
  }, true);
  // 누른 것이 실제로 되었을 때만 넘어간다. 판이 미끄러지는 동안의 두드림은 받지 않기 때문이다.
  app.addEventListener('click', () => {
    if (!tour) return;
    const { met } = Guide.STEPS[tour.step];
    if (met && met(tour.read())) step(tour.step + 1);
  });
}

window.EyesBelowGuideView = {
  load, remember, show, paintIndex, startTour, bindTour,
  seen: () => seen || new Set(),
  isOpen: () => sheet.isOpen(),
  close: () => sheet.close(),
};

})();
