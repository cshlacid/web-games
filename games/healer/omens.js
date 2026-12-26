'use strict';

// 적의 수(예고). 무엇이 언제 누구에게 오는지만 정하고, 떨어졌을 때 무슨 일이 나는지는
// `logic.js`가 한다. 수치는 `data.js`의 `omen*` 스킬에 있다.
//
// **유닛의 AI에 맡기지 않는다.** 쿨타임마다 저마다 쓰게 두면 예고가 겹치거나 한참 비어서,
// 화면을 보고 답을 고를 박자가 생기지 않는다. 판마다 하나의 시계가 차례로 낸다.
(function (root) {

const node = typeof module !== 'undefined' && module.exports;
const D = node ? require('./data.js') : root.HealerData;
const AI = node ? require('./ai.js') : root.HealerAI;

const BY_ID = {};
for (const def of Object.values(D.UNIT_SKILLS)) if (def.omen) BY_ID[def.omen] = def;

// 무리를 만나고 첫 수까지, 그 뒤로 수와 수 사이(초). 레벨이 오르면 사이가 좁아진다.
const FIRST = 5;
const gapAt = (level) => Math.max(7.5, 9.5 - level * 0.2);
// 우두머리의 체력이 절반 아래면 더 자주 온다. 마지막 고비가 앞부분과 같은 박자면
// 우두머리는 오래 걸리는 적일 뿐이다.
const RAGE = { at: 0.5, gap: 0.68 };
// 한 수가 떨어진 뒤 이만큼 지켜본다. 파동은 뒤이은 평타에 쓰러지기 쉬워 조금 더 본다. 이 안에 표적이 쓰러지면 못 버틴 것이다.
const WATCH = { smash: 0.6, shock: 4, bane: BY_ID.bane.duration, hunt: BY_ID.hunt.duration };

function create(quest) {
  const list = (quest.omens || []).filter((id) => BY_ID[id]);
  if (!list.length) return null;
  return { list, turn: 0, nextAt: 0, lastUid: null, raged: false,
    watch: [], stats: { landed: 0, held: 0, answered: 0 } };
}

// 무리가 새로 나올 때마다 시계를 다시 맞춘다.
function wave(state) {
  if (state.omens) state.omens.nextAt = state.t + FIRST;
}

const pick = (rng, list) => list[(rng() * list.length) | 0];

function caster(state) {
  const order = Object.keys(D.RANKS);
  const free = AI.alive(state, 'enemy').filter((u) => !u.cast
    && state.t >= (u.stunUntil || 0) && state.t >= (u.confusedUntil || 0));
  const rank = (u) => order.indexOf(D.rankOf(D.ENEMIES[u.defId]).id);
  return free.sort((a, b) => rank(b) - rank(a) || b.hp - a.hp)[0] || null;
}

// 같은 사람에게 이어서 가지 않는다. 표적은 후열에게 간다 — 탱커에게 몰리는 것은 원래
// 하던 일이라 아무 일도 일어나지 않은 것으로 보인다.
function target(state, id) {
  let pool = AI.alive(state, 'ally');
  const other = pool.filter((u) => u.uid !== state.omens.lastUid);
  if (other.length) pool = other;
  if (id === 'hunt') {
    const back = pool.filter((u) => u.job !== 'tank');
    if (back.length) pool = back;
  }
  return pool.length ? pick(state.rng, pool) : null;
}

// 이번 걸음에 낼 수가 있으면 { unit, def, targetUid }를 돌려준다.
function next(state) {
  const om = state.omens;
  if (!om || state.t < om.nextAt) return null;
  const unit = caster(state);
  if (!unit) { om.nextAt = state.t + 0.5; return null; }
  const id = om.list[om.turn % om.list.length];
  const def = BY_ID[id];
  const mark = target(state, id);
  if (!mark) return null;
  om.turn++;
  om.lastUid = id === 'shock' ? null : mark.uid;
  om.nextAt = state.t + def.cast + gapAt(state.quest.level || 1) * (om.raged ? RAGE.gap : 1);
  return { unit, def, targetUid: id === 'shock' ? null : mark.uid };
}

// 우두머리가 성났는지. 켜지는 순간에만 참을 돌려준다.
function rage(state) {
  const om = state.omens;
  if (!om || om.raged) return false;
  const boss = AI.alive(state, 'enemy').find((u) => D.ENEMIES[u.defId].rank === 'boss');
  if (!boss || boss.hp / boss.maxHp > RAGE.at) return false;
  om.raged = true;
  om.nextAt = Math.min(om.nextAt, state.t + 2);
  return true;
}

function landed(state, id, uids) {
  const om = state.omens;
  om.stats.landed++;
  om.watch.push({ id, uids, until: state.t + WATCH[id], answered: false });
}

// 표적이 쓰러지면 그 수는 못 버틴 것이다.
function fell(state, uid) {
  if (state.omens) state.omens.watch = state.omens.watch.filter((w) => !w.uids.includes(uid));
}

function answer(state, id, uid) {
  const om = state.omens;
  const found = om && om.watch.find((w) => w.id === id && !w.answered && (!uid || w.uids.includes(uid)));
  if (!found) return false;
  found.answered = true;
  om.stats.answered++;
  return true;
}

function settle(state, all) {
  const om = state.omens;
  if (!om) return;
  const done = om.watch.filter((w) => all || state.t >= w.until);
  om.stats.held += done.length;
  if (done.length) om.watch = om.watch.filter((w) => !done.includes(w));
}

// 이 스킬이 그 수의 답인가. 화면이 스킬 단추를 밝히고, 편성 화면이 무엇을 챙길지 적는 데 쓴다.
function answers(id, def) {
  if (!def || !def.targeting) return false;
  const ally = def.targeting === 'ally' || def.targeting === 'area-ally';
  if (!ally) return false;
  const guard = Boolean(def.absorb) || def.stat === 'armor';
  if (id === 'smash') return guard;
  if (id === 'shock') return def.targeting === 'area-ally' && Boolean(def.heal);
  if (id === 'bane') return Boolean(def.cleanse);
  if (id === 'hunt') return guard || def.kind === 'heal-dot';
  return false;
}

const api = { BY_ID, answers, FIRST, RAGE, WATCH, gapAt, create, wave, next, rage, landed, fell, answer, settle };

if (node) module.exports = api;
root.HealerOmens = api;

})(typeof window !== 'undefined' ? window : globalThis);
