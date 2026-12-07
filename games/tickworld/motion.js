'use strict';

// 움직임. 시안이 캐릭터마다 한 장뿐이라, 걷기·공격은 그 한 장을 옮기고 기울이고 깜빡여서
// 보인다. 규칙(sim.js)은 칸 단위로 순식간에 옮기고, 여기서 그 사이를 실시간(ms)으로 메운다 —
// 그래서 틱 속도 설정과 상관없이 같은 빠르기로 보인다. DOM을 만지지 않아 node로 검증한다.
(function () {

const STEP_MS = 180;     // 한 칸 옮겨 가는 시간. 가장 빠른 걸음(약 0.3초)보다 짧아야 밀리지 않는다.
const HOP = 0.14;        // 걸을 때 통통 뛰는 높이(칸)
const LUNGE_MS = 200;
const LUNGE = 0.35;
const SPIN_MS = 320;
const SHOT_MS = 170;
const RECOIL = 0.1;
const HURT_MS = 260;
const DIE_MS = 380;
const TREMBLE = 0.03;    // 준비가 긴 기술을 모으는 동안 떨리는 폭

const ease = (p) => 1 - (1 - p) * (1 - p);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

function create(naturalFace) {
  return { units: new Map(), ghosts: [], shots: [], natural: naturalFace || {} };
}

// 규칙이 정한 자리를 받아 바뀐 것만 옮겨 가기 시작한다. 한 칸보다 멀리 뛰었으면(되살아남,
// 순간이동) 옮겨 가는 모습 없이 바로 그 자리에 둔다.
function sync(m, list, now) {
  const alive = new Set();
  for (const u of list) {
    alive.add(u.id);
    let r = m.units.get(u.id);
    if (!r) {
      r = { id: u.id, kind: u.kind, x: u.x, y: u.y, fx: u.x, fy: u.y, t0: -1e9, face: 1, fx0: u.x, fy0: u.y, act: null, hurt: -1e9 };
      m.units.set(u.id, r);
      continue;
    }
    r.kind = u.kind;
    if (u.x === r.x && u.y === r.y) continue;
    const cur = pos(m, u.id, now);
    const far = Math.max(Math.abs(u.x - r.x), Math.abs(u.y - r.y)) > 1;
    if (u.x !== r.x) r.face = u.x > r.x ? 1 : -1;
    r.fx0 = far ? u.x : cur.x; r.fy0 = far ? u.y : cur.y;
    r.x = u.x; r.y = u.y;
    r.t0 = far ? -1e9 : now;
  }
  for (const id of [...m.units.keys()]) if (!alive.has(id)) m.units.delete(id);
}

// 한 차례에 여러 칸을 가면 규칙은 도착한 칸에 바로 세우고, 여기서 지나온 길을 한 칸씩 걷는다.
function walk(m, id, path, now) {
  const r = m.units.get(id);
  if (!r || !path.length) return;
  const cur = pos(m, id, now);
  r.path = [{ x: cur.x, y: cur.y }, ...path];
  r.t0 = now;
  const last = path[path.length - 1];
  r.x = last.x; r.y = last.y;
  const turn = path.find((q) => q.x !== cur.x);
  if (turn) r.face = turn.x > cur.x ? 1 : -1;
}

// 옮겨 가는 중의 자리. 화면은 사람의 이 자리를 따라간다(공격·떨림은 빼고 — 판 전체가 흔들리면 어지럽다).
function pos(m, id, now) {
  const r = m.units.get(id);
  if (!r) return null;
  if (r.path) {
    const segs = r.path.length - 1;
    const q = (now - r.t0) / STEP_MS;
    if (q < segs) {
      const i = Math.floor(Math.max(0, q)), p = Math.max(0, q) - i;
      const a = r.path[i], b = r.path[i + 1];
      return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p, hop: Math.sin(Math.PI * p) * HOP };
    }
    r.path = null;
    r.fx0 = r.x; r.fy0 = r.y; r.t0 = -1e9;
  }
  const p = clamp01((now - r.t0) / STEP_MS);
  const e = ease(p);
  return { x: r.fx0 + (r.x - r.fx0) * e, y: r.fy0 + (r.y - r.fy0) * e, hop: p < 1 ? Math.sin(Math.PI * p) * HOP : 0 };
}

// style: melee(대상 쪽으로 찌름), ranged(살짝 물러서며 쏨 — 탄이 날아감), area(한 바퀴 돎).
function attack(m, id, tx, ty, style, shot, now) {
  const r = m.units.get(id);
  if (!r) return 0;
  if (r.act && r.act.style === style && now - r.act.t0 < 50) return r.act.land;
  const dx = tx - r.x, dy = ty - r.y;
  const len = Math.hypot(dx, dy) || 1;
  if (dx) r.face = dx > 0 ? 1 : -1;
  const land = style === 'ranged' ? SHOT_MS : style === 'area' ? SPIN_MS / 2 : LUNGE_MS / 2;
  r.act = { style, t0: now, ux: dx / len, uy: dy / len, land };
  if (style === 'ranged') m.shots.push({ kind: shot, x0: r.x, y0: r.y, x1: tx, y1: ty, t0: now });
  return land;
}

// 맞은 쪽은 공격이 닿는 순간부터 깜빡인다. delay는 찌르기가 뻗는 시간이나 탄이 날아가는 시간이다.
function hurt(m, id, now, delay) {
  const r = m.units.get(id);
  if (r) r.hurt = now + (delay || 0);
}

function die(m, id, kind, x, y, now, delay) {
  m.ghosts.push({ id, kind, x, y, t0: now + (delay || 0) });
  m.units.delete(id);
}

// 그릴 모습. dx·dy는 칸 단위 자리(옮겨 가기 + 효과), rot는 도, blink는 깜빡일 차례인지.
function pose(m, id, now, charging) {
  const r = m.units.get(id);
  if (!r) return null;
  const p = pos(m, id, now);
  let x = p.x, y = p.y - p.hop, rot = 0;
  const a = r.act;
  if (a) {
    const q = (now - a.t0);
    if (a.style === 'melee' && q < LUNGE_MS) { const k = Math.sin(Math.PI * q / LUNGE_MS) * LUNGE; x += a.ux * k; y += a.uy * k; }
    else if (a.style === 'ranged' && q < LUNGE_MS) { const k = Math.sin(Math.PI * q / LUNGE_MS) * RECOIL; x -= a.ux * k; y -= a.uy * k; }
    else if (a.style === 'area' && q < SPIN_MS) rot = 360 * ease(q / SPIN_MS) * r.face;
    else r.act = null;
  }
  if (charging) x += Math.sin(now / 28) * TREMBLE;
  const h = now - r.hurt;
  let blink = false;
  if (h >= 0 && h < HURT_MS) {
    x += Math.sin(h / 18) * 0.05 * (1 - h / HURT_MS);
    blink = Math.floor(h / 65) % 2 === 0;
  }
  const natural = m.natural[r.kind] || 1;
  return { x, y, rot, blink, flip: r.face !== natural };
}

function ghosts(m, now) {
  m.ghosts = m.ghosts.filter((g) => now - g.t0 < DIE_MS);
  return m.ghosts.map((g) => {
    const p = clamp01((now - g.t0) / DIE_MS);
    return { id: g.id, kind: g.kind, x: g.x, y: g.y + 0.15 * p, alpha: 1 - p, scale: 1 - 0.4 * p };
  });
}

function shots(m, now) {
  m.shots = m.shots.filter((s) => now - s.t0 < SHOT_MS);
  return m.shots.map((s) => {
    const p = clamp01((now - s.t0) / SHOT_MS);
    return { kind: s.kind, x: s.x0 + (s.x1 - s.x0) * p, y: s.y0 + (s.y1 - s.y0) * p, angle: Math.atan2(s.y1 - s.y0, s.x1 - s.x0) * 180 / Math.PI };
  });
}

const api = { create, sync, walk, pos, attack, hurt, die, pose, ghosts, shots, STEP_MS, SHOT_MS, LUNGE_MS, DIE_MS };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else window.TickWorldMotion = api;

})();
