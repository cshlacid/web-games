'use strict';

// 시간과 싸움의 규칙. 세계는 한 틱씩 흐르고(step), 사람은 제 차례가 왔을 때만 행동한다(move,
// useSkill). 차례가 와도 입력이 없으면 그냥 기다릴 뿐 틱은 계속 흐른다 — 차례를 넘기는 동작이
// 따로 없는 것이 이 게임의 규칙이다.
(function () {

const node = typeof module !== 'undefined' && module.exports;
const D = node ? require('./data.js') : window.TickWorldData;
const W = node ? require('./world.js') : window.TickWorldMap;

// 행동력 10을 기준으로 적어 둔 틱을 그 캐릭터의 행동력에 맞게 줄이거나 늘린다.
function cost(base, spd) { return base <= 0 ? 0 : Math.max(1, Math.round(base * 10 / spd)); }

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

function rand(state) {
  state.seed = (state.seed + 0x6D2B79F5) | 0;
  let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const newChar = () => ({ lv: 1, exp: 0, points: 0, alloc: { hp: 0, str: 0, spd: 0 } });

function stats(state, id) {
  const c = state.chars[id || state.active];
  const cls = D.CLASSES[id || state.active];
  return {
    maxHp: cls.hp + (c.lv - 1) * D.GROWTH.hpPerLevel + c.alloc.hp * D.GROWTH.hpPerPoint,
    str: cls.str + c.alloc.str,
    spd: cls.spd + c.alloc.spd,
    sight: cls.sight,
    def: 0,
  };
}

function villageOf(x, y) {
  return D.VILLAGES.find((v) => x >= v.x0 && x <= v.x1 && y >= v.y0 && y <= v.y1) || null;
}

function create(seed) {
  const v = D.VILLAGES[0];
  const state = {
    tick: 0,
    seed: seed | 0,
    chars: {},
    active: 'warrior',
    home: v.id,
    hero: { id: 0, x: v.respawn.x, y: v.respawn.y, hp: 0, from: 0, ready: 0, cast: null },
    mobs: [],
    nextId: 1,
    spawnCool: {},
    seen: {},
    visible: new Set(),
    events: [],
  };
  for (const id of Object.keys(D.CLASSES)) state.chars[id] = newChar();
  state.hero.hp = stats(state).maxHp;
  return state;
}

function emit(state, e) { state.events.push(e); }

// --- 시야 ---

function markSeen(state, world) {
  for (const id of state.visible) {
    const x = id % world.width, y = Math.floor(id / world.width);
    const k = W.chunkKey(Math.floor(x / world.size), Math.floor(y / world.size));
    if (!state.seen[k]) state.seen[k] = new Uint8Array(world.size * world.size);
    state.seen[k][(y % world.size) * world.size + (x % world.size)] = 1;
  }
}

function refresh(state, world) {
  const h = state.hero;
  state.visible = W.fov(world, h.x, h.y, stats(state).sight);
  markSeen(state, world);
  // 마을 안에 들면 마을 전체를 지도에 올린다. 집에 가려 여관 문도 못 찾으면 쉴 곳이 쉴 곳이 아니다.
  const v = villageOf(h.x, h.y);
  if (v) {
    const all = new Set();
    for (let y = v.y0; y <= v.y1; y++) for (let x = v.x0; x <= v.x1; x++) if (W.loaded(world, x, y)) all.add(W.tileId(world, x, y));
    const keep = state.visible;
    state.visible = all;
    markSeen(state, world);
    state.visible = keep;
  }
}

function wasSeen(state, world, x, y) {
  const s = state.seen[W.chunkKey(Math.floor(x / world.size), Math.floor(y / world.size))];
  return !!s && s[(y % world.size) * world.size + (x % world.size)] === 1;
}

const isVisible = (state, world, x, y) => state.visible.has(W.tileId(world, x, y));

function unitAt(state, x, y) {
  const h = state.hero;
  if (h.x === x && h.y === y) return h;
  return state.mobs.find((m) => m.x === x && m.y === y) || null;
}

const unitById = (state, id) => (id === 0 ? state.hero : state.mobs.find((m) => m.id === id) || null);

// --- 적이 나고 사라짐 ---

// 들고 있는 청크의 적만 산다. 내보낸 청크의 적은 지우고, 다시 들어오면 새로 낸다 — 멀리 있는
// 세계까지 시간을 흘릴 수는 없다.
function syncSpawns(state, world) {
  state.mobs = state.mobs.filter((m) => W.chunkAt(world, m.hx, m.hy) && W.loaded(world, m.x, m.y));
  const alive = new Set(state.mobs.map((m) => m.spawn));
  for (const [key, c] of world.chunks) {
    c.spawns.forEach((s, i) => {
      const sk = `${key}:${i}`;
      if (alive.has(sk)) return;
      if ((state.spawnCool[sk] || 0) > state.tick) return;
      const x = c.cx * world.size + s.x, y = c.cy * world.size + s.y;
      if (isVisible(state, world, x, y) || unitAt(state, x, y)) return;
      const m = D.MOBS[s.k];
      state.mobs.push({
        id: state.nextId++, kind: s.k, x, y, hx: x, hy: y, spawn: sk,
        hp: m.hp, maxHp: m.hp, from: state.tick,
        ready: state.tick + Math.floor(rand(state) * cost(D.MOVE * 2, m.spd)),
        cast: null, aware: false,
      });
    });
  }
}

// --- 행동 ---

function canAct(state) {
  const h = state.hero;
  return h.hp > 0 && !h.cast && h.ready <= state.tick;
}

function spdOf(state, unit) { return unit.id === 0 ? stats(state).spd : D.MOBS[unit.kind].spd; }

function moveOf(state, unit) { return unit.id === 0 ? D.CLASSES[state.active].move : D.MOBS[unit.kind].move; }

// 한 차례에 갈 수 있는 칸. 이동력만큼 8방향으로 넓혀 가고, 다른 유닛은 넘지 못한다. 적은
// 안전지대에 들지 못한다. 칸 번호 → { x, y, steps, prev }이고 제자리는 들지 않는다.
function reachable(state, world, unit) {
  const out = new Map();
  const start = W.tileId(world, unit.x, unit.y);
  const seen = new Set([start]);
  let frontier = [{ x: unit.x, y: unit.y, id: start }];
  for (let s = 1; s <= moveOf(state, unit); s++) {
    const next = [];
    for (const f of frontier) {
      for (const [dx, dy] of W.DIRS) {
        const x = f.x + dx, y = f.y + dy;
        const id = W.tileId(world, x, y);
        if (seen.has(id) || !W.canStep(world, f.x, f.y, dx, dy) || unitAt(state, x, y)) continue;
        if (unit.id !== 0 && W.safe(world, x, y)) continue;
        seen.add(id);
        out.set(id, { x, y, steps: s, prev: f.id });
        next.push({ x, y, id });
      }
    }
    frontier = next;
  }
  return out;
}

function walk(state, world, unit, x, y, reach) {
  const all = reach || reachable(state, world, unit);
  const r = all.get(W.tileId(world, x, y));
  if (!r) return false;
  const path = [];
  for (let c = r; c; c = all.get(c.prev)) path.unshift({ x: c.x, y: c.y });
  unit.x = x; unit.y = y;
  unit.from = state.tick;
  unit.ready = state.tick + cost(D.MOVE, spdOf(state, unit));
  emit(state, { type: 'walk', unit: unit.id, path });
  return true;
}

// 멀리 있는 목표로 가는 길 위에서, 이번 차례에 닿는 가장 먼 칸으로 간다.
function walkToward(state, world, unit, goal, opts) {
  const reach = reachable(state, world, unit);
  const blocked = (x, y) => (x !== goal.x || y !== goal.y) && (!!unitAt(state, x, y) || (unit.id !== 0 && W.safe(world, x, y)));
  const p = W.path(world, unit, goal, { near: opts && opts.near, blocked, limit: 400 });
  if (!p) return false;
  const stop = opts && opts.stop;
  let pick = null;
  for (const q of p) {
    if (!reach.has(W.tileId(world, q.x, q.y))) break;
    pick = q;
    if (stop && stop(q)) break;
  }
  return pick ? walk(state, world, unit, pick.x, pick.y, reach) : false;
}

function startCast(state, world, unit, skillId, target) {
  const sk = D.SKILLS[skillId];
  const spd = spdOf(state, unit);
  const pre = cost(sk.pre, spd), post = cost(sk.post, spd);
  unit.from = state.tick;
  unit.ready = state.tick + pre + post;
  unit.cast = { skill: skillId, target: target ? target.id : null, at: state.tick + pre, from: state.tick };
  emit(state, { type: 'cast', unit: unit.id, skill: skillId });
  if (pre === 0) resolve(state, world, unit);
}

// 기술을 쓸 수 있는 대상. 범위 안이고, 멀리 쏘는 기술은 가리는 것이 없어야 한다.
function inReach(world, unit, target, sk) {
  const d = cheb(unit, target);
  if (d > sk.range) return false;
  return sk.range <= 1 || W.los(world, unit.x, unit.y, target.x, target.y);
}

function targets(state, world, skillId) {
  const sk = D.SKILLS[skillId];
  if (sk.area) return [];
  return state.mobs.filter((m) => isVisible(state, world, m.x, m.y) && inReach(world, state.hero, m, sk));
}

// 이웃 칸으로 가거나, 그 칸에 적이 있으면 기본 공격.
function move(state, world, dx, dy) {
  if (!canAct(state)) return false;
  const h = state.hero;
  const other = unitAt(state, h.x + dx, h.y + dy);
  if (other && other !== h) {
    if (!W.canStep(world, h.x, h.y, dx, dy) && dx && dy) return false;
    startCast(state, world, h, D.CLASSES[state.active].skills[0], other);
    return true;
  }
  return moveTo(state, world, h.x + dx, h.y + dy);
}

function moveTo(state, world, x, y) {
  if (!canAct(state) || !walk(state, world, state.hero, x, y)) return false;
  arrive(state, world);
  return true;
}

function useSkill(state, world, skillId, targetId) {
  if (!canAct(state)) return false;
  if (!D.CLASSES[state.active].skills.includes(skillId)) return false;
  const sk = D.SKILLS[skillId];
  if (sk.area) { startCast(state, world, state.hero, skillId, null); return true; }
  const target = state.mobs.find((m) => m.id === targetId);
  if (!target || !targets(state, world, skillId).includes(target)) return false;
  startCast(state, world, state.hero, skillId, target);
  return true;
}

// 걸어 들어간 자리의 일: 시야를 다시 보고, 마을이면 되살아날 곳으로 삼는다.
function arrive(state, world) {
  refresh(state, world);
  const h = state.hero;
  const v = W.safe(world, h.x, h.y) && villageOf(h.x, h.y);
  if (v && state.home !== v.id) { state.home = v.id; emit(state, { type: 'home', village: v.id }); }
}

function atInn(state) {
  const h = state.hero;
  return D.VILLAGES.some((v) => v.inn.x === h.x && v.inn.y === h.y);
}

function rest(state) {
  if (!atInn(state)) return false;
  state.hero.hp = stats(state).maxHp;
  emit(state, { type: 'rest' });
  return true;
}

// 캐릭터는 여관에서만 바꾼다. 안 쓰는 캐릭터는 여관에 머물고, 바뀐 캐릭터는 쉬고 나온다.
function switchTo(state, world, id) {
  if (!atInn(state) || !D.CLASSES[id] || id === state.active) return false;
  state.active = id;
  const h = state.hero;
  h.hp = stats(state).maxHp;
  h.cast = null;
  h.from = state.tick; h.ready = state.tick;
  refresh(state, world);
  emit(state, { type: 'switch', to: id });
  return true;
}

function allocate(state, stat) {
  const c = state.chars[state.active];
  if (c.points <= 0 || !(stat in c.alloc)) return false;
  c.points--;
  c.alloc[stat]++;
  if (stat === 'hp') state.hero.hp += D.GROWTH.hpPerPoint;
  return true;
}

function gainExp(state, n) {
  const c = state.chars[state.active];
  c.exp += n;
  while (c.exp >= D.GROWTH.need(c.lv)) {
    c.exp -= D.GROWTH.need(c.lv);
    c.lv++;
    c.points += D.GROWTH.pointsPerLevel;
    state.hero.hp = Math.min(stats(state).maxHp, state.hero.hp + D.GROWTH.hpPerLevel);
    emit(state, { type: 'level', lv: c.lv });
  }
}

// --- 맞히기 ---

function strOf(state, unit) { return unit.id === 0 ? stats(state).str : D.MOBS[unit.kind].str; }
function defOf(state, unit) { return unit.id === 0 ? stats(state).def : D.MOBS[unit.kind].def; }

function hit(state, world, attacker, target, sk, skill) {
  const dmg = Math.max(1, Math.round(strOf(state, attacker) * sk.mult) - defOf(state, target));
  target.hp -= dmg;
  emit(state, { type: 'hit', by: attacker.id, skill, target: target.id, x: target.x, y: target.y, dmg });
  if (sk.freeze && target.hp > 0) {
    target.ready = Math.max(target.ready, state.tick) + sk.freeze;
    if (target.cast) target.cast.at += sk.freeze;
    emit(state, { type: 'freeze', target: target.id });
  }
  if (target.id !== 0 && target.hp > 0) target.aware = true;
  if (target.hp > 0) return;
  if (target.id === 0) { die(state, world); return; }
  state.mobs = state.mobs.filter((m) => m !== target);
  state.spawnCool[target.spawn] = state.tick + D.RULES.respawn;
  emit(state, { type: 'kill', target: target.id, kind: target.kind, x: target.x, y: target.y, exp: D.MOBS[target.kind].exp });
  gainExp(state, D.MOBS[target.kind].exp);
}

// 준비가 끝난 순간에 판정한다. 그새 대상이 범위를 벗어났으면 빗나간다 — 준비가 긴 기술의 값이다.
function resolve(state, world, unit) {
  const cast = unit.cast;
  unit.cast = null;
  const sk = D.SKILLS[cast.skill];
  if (sk.area) {
    const foes = unit.id === 0 ? state.mobs.slice() : [state.hero];
    let any = false;
    for (const f of foes) if (cheb(unit, f) <= sk.area && f.hp > 0) { any = true; hit(state, world, unit, f, sk, cast.skill); }
    if (!any) emit(state, { type: 'miss', x: unit.x, y: unit.y, unit: unit.id, skill: cast.skill });
    return;
  }
  const target = unitById(state, cast.target);
  const ok = target && target.hp > 0 && inReach(world, unit, target, sk)
    && !(target.id === 0 && W.safe(world, target.x, target.y));
  if (!ok) { emit(state, { type: 'miss', unit: unit.id, skill: cast.skill, x: target ? target.x : unit.x, y: target ? target.y : unit.y }); return; }
  hit(state, world, unit, target, sk, cast.skill);
}

function die(state, world) {
  const c = state.chars[state.active];
  const lost = Math.floor(c.exp / 2);
  c.exp -= lost;
  const v = D.VILLAGES.find((vv) => vv.id === state.home) || D.VILLAGES[0];
  const h = state.hero;
  h.x = v.respawn.x; h.y = v.respawn.y;
  h.hp = stats(state).maxHp;
  h.cast = null;
  h.from = state.tick; h.ready = state.tick + D.RULES.respawnPause;
  for (const m of state.mobs) { m.aware = false; if (m.cast && m.cast.target === 0) m.cast = null; }
  emit(state, { type: 'death', lost, village: v.id });
  refresh(state, world);
}

// --- 적의 차례 ---

function idle(state, mob) {
  mob.from = state.tick;
  mob.ready = state.tick + cost(D.MOVE, D.MOBS[mob.kind].spd);
}

function mobTurn(state, world, mob) {
  const m = D.MOBS[mob.kind];
  const sk = D.SKILLS[m.skill];
  const h = state.hero;
  const heroSafe = W.safe(world, h.x, h.y);
  const d = cheb(mob, h);
  const far = cheb(mob, { x: mob.hx, y: mob.hy }) > D.RULES.leash;
  const sees = h.hp > 0 && !heroSafe && d <= m.sight && W.los(world, mob.x, mob.y, h.x, h.y);
  if (sees && !far) mob.aware = true;
  else if (mob.aware && (heroSafe || far || d > m.sight + 3)) mob.aware = false;

  if (mob.aware) {
    // 너무 붙었으면 물러서되, 물러선 자리에서도 쏠 수 있는 칸으로.
    if (m.keep && d < m.keep) {
      const reach = reachable(state, world, mob);
      let best = null, score = -Infinity;
      for (const r of reach.values()) {
        const dd = cheb(r, h);
        if (dd < m.keep || dd > sk.range || !W.los(world, r.x, r.y, h.x, h.y)) continue;
        if (dd * 10 - r.steps > score) { score = dd * 10 - r.steps; best = r; }
      }
      if (best && walk(state, world, mob, best.x, best.y, reach)) return;
    }
    if (inReach(world, mob, h, sk)) { startCast(state, world, mob, m.skill, h); return; }
    const stop = sk.range > 1 ? (q) => cheb(q, h) <= sk.range && W.los(world, q.x, q.y, h.x, h.y) : null;
    if (!walkToward(state, world, mob, h, { near: true, stop })) idle(state, mob);
    return;
  }
  if (cheb(mob, { x: mob.hx, y: mob.hy }) > D.RULES.wander) {
    if (!walkToward(state, world, mob, { x: mob.hx, y: mob.hy })) idle(state, mob);
    return;
  }
  if (rand(state) < 0.35) {
    const near = [...reachable(state, world, mob).values()]
      .filter((r) => r.steps <= 2 && cheb(r, { x: mob.hx, y: mob.hy }) <= D.RULES.wander);
    if (near.length) {
      const r = near[Math.floor(rand(state) * near.length)];
      if (walk(state, world, mob, r.x, r.y)) return;
    }
  }
  mob.from = state.tick;
  mob.ready = state.tick + cost(D.MOVE * 2, m.spd);
}

// --- 한 틱 ---

function step(state, world) {
  state.tick++;
  const t = state.tick;
  const h = state.hero;
  // 사람의 기술을 먼저 판정한다. 같은 틱에 서로 치면 사람 쪽이 앞선다.
  if (h.cast && h.cast.at <= t) resolve(state, world, h);
  for (const mob of state.mobs.slice()) {
    if (!state.mobs.includes(mob)) continue;
    if (mob.cast && mob.cast.at <= t) resolve(state, world, mob);
  }
  for (const mob of state.mobs.slice()) {
    if (!state.mobs.includes(mob) || mob.cast || mob.ready > t) continue;
    mobTurn(state, world, mob);
  }
  const max = stats(state).maxHp;
  if (h.hp < max && h.hp > 0) {
    const every = W.safe(world, h.x, h.y) ? D.RULES.regenSafe : D.RULES.regenField;
    if (t % every === 0) h.hp++;
  }
  if (t % D.RULES.regenMob === 0) for (const m of state.mobs) if (!m.aware && m.hp < m.maxHp) m.hp++;
  if (t % 10 === 0) syncSpawns(state, world);
}

// 시야 안의 유닛이 언제 움직이는지. 준비 중인 기술은 그 기술이 터지는 때도 함께 싣는다.
function timeline(state, world, horizon) {
  const out = [];
  const t = state.tick;
  const units = [state.hero, ...state.mobs.filter((m) => isVisible(state, world, m.x, m.y))];
  for (const u of units) {
    if (u.cast && u.cast.at - t <= horizon) out.push({ id: u.id, kind: u.id === 0 ? state.active : u.kind, at: u.cast.at, type: 'cast', skill: u.cast.skill });
    const at = Math.max(u.ready, t);
    if (at - t <= horizon) out.push({ id: u.id, kind: u.id === 0 ? state.active : u.kind, at, type: 'ready' });
  }
  return out.sort((a, b) => a.at - b.at || a.id - b.id);
}

function areaAt(world, x, y) {
  const v = villageOf(x, y);
  if (v && W.safe(world, x, y)) return v.id;
  const c = W.chunkAt(world, x, y);
  return c ? c.area : null;
}

// --- 저장 ---

function bitsToHex(arr) {
  let s = '';
  for (let i = 0; i < arr.length; i += 4) s += (arr[i] | arr[i + 1] << 1 | arr[i + 2] << 2 | arr[i + 3] << 3).toString(16);
  return s;
}

function hexToBits(hex, n) {
  const arr = new Uint8Array(n);
  for (let i = 0; i < hex.length; i++) {
    const v = parseInt(hex[i], 16);
    for (let b = 0; b < 4; b++) arr[i * 4 + b] = (v >> b) & 1;
  }
  return arr;
}

// 적과 진행 중인 틱은 남기지 않는다. 다시 열면 그 자리에서 숨을 고른 채로 시작한다.
function serialize(state) {
  const seen = {};
  for (const k of Object.keys(state.seen)) seen[k] = bitsToHex(state.seen[k]);
  return { v: 1, seed: state.seed, chars: state.chars, active: state.active, home: state.home, x: state.hero.x, y: state.hero.y, hp: state.hero.hp, seen };
}

function adopt(save) {
  if (!save || save.v !== 1 || !save.chars || !D.CLASSES[save.active]) return null;
  const state = create(save.seed);
  for (const id of Object.keys(D.CLASSES)) if (save.chars[id]) state.chars[id] = Object.assign(newChar(), save.chars[id]);
  state.active = save.active;
  state.home = D.VILLAGES.some((v) => v.id === save.home) ? save.home : D.VILLAGES[0].id;
  state.hero.x = save.x; state.hero.y = save.y;
  state.hero.hp = Math.max(1, Math.min(stats(state).maxHp, save.hp | 0));
  const n = D.WORLD.chunkSize * D.WORLD.chunkSize;
  for (const k of Object.keys(save.seen || {})) state.seen[k] = hexToBits(save.seen[k], n);
  return state;
}

const api = {
  cost, cheb, create, stats, refresh, wasSeen, isVisible, unitAt, unitById, syncSpawns, canAct, move, moveTo, reachable, useSkill, targets,
  atInn, rest, switchTo, allocate, gainExp, step, timeline, areaAt, villageOf, serialize, adopt,
};
if (node) module.exports = api;
else window.TickWorldSim = api;

})();
