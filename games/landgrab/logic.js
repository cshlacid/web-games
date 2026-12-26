'use strict';

// 땅따먹기의 규칙. 화면도 손가락도 모른다 — 가려는 방향(`want`)과 흐른 시간만 받는다.
(function (root) {

const W = 48;
const H = 54;
const OPEN = 0;
const LAND = 1;
const TRAIL = 2;

// 오른쪽·아래·왼쪽·위
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

const GOAL = 0.75;
const LIVES = 3;
const SPEEDS = { slow: 12, normal: 16, fast: 21 };
const RADIUS = 1.15;
const STAGES = [
  { foes: 1, speed: 6 },
  { foes: 2, speed: 6 },
  { foes: 3, speed: 7 },
];

function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (x, y) => y * W + x;
const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;

function create({ stage = 0, seed = 1, speed = 'normal' } = {}) {
  const random = rng(seed);
  const grid = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) grid[at(x, y)] = LAND;
    }
  }
  const spec = STAGES[stage];
  const foes = [];
  for (let i = 0; i < spec.foes; i++) {
    // 축에 나란한 각으로 떠나면 같은 길만 오가므로 비스듬한 각에서 고른다.
    const angle = (Math.floor(random() * 4) + 0.25 + random() * 0.5) * Math.PI / 2;
    foes.push({
      x: W * (i + 1) / (spec.foes + 1),
      y: H * (0.3 + random() * 0.25),
      vx: Math.cos(angle) * spec.speed,
      vy: Math.sin(angle) * spec.speed,
    });
  }
  return {
    grid, foes, stage, random,
    total: (W - 2) * (H - 2),
    claimed: 0,
    speed,
    player: { x: W >> 1, y: H - 1, dir: -1, t: 0, back: false },
    want: -1,
    trail: [],
    origin: null,
    lives: LIVES,
    rest: 0,
    over: null,
  };
}

const ratio = (state) => state.claimed / state.total;

function solid(grid, x, y) {
  const cx = Math.round(x);
  const cy = Math.round(y);
  return !inside(cx, cy) || grid[at(cx, cy)] === LAND;
}

function blocked(grid, x, y, r) {
  const k = r * 0.7;
  return solid(grid, x + r, y) || solid(grid, x - r, y) || solid(grid, x, y + r) || solid(grid, x, y - r)
    || solid(grid, x + k, y + k) || solid(grid, x - k, y + k) || solid(grid, x + k, y - k) || solid(grid, x - k, y - k);
}

function moveFoe(state, foe, dt) {
  const { grid } = state;
  // 땅이 바로 옆까지 넓어지면 몸이 땅에 걸친다. 그때는 중심만 따져야 틈에서 빠져나온다.
  const r = blocked(grid, foe.x, foe.y, RADIUS) ? 0 : RADIUS;
  const nx = foe.x + foe.vx * dt;
  if (blocked(grid, nx, foe.y, r)) foe.vx = -foe.vx; else foe.x = nx;
  const ny = foe.y + foe.vy * dt;
  if (blocked(grid, foe.x, ny, r)) foe.vy = -foe.vy; else foe.y = ny;

  // 되튀기만 하면 길을 외우게 되므로 가끔 조금 꺾는다.
  if (state.random() < dt * 0.6) {
    const a = (state.random() - 0.5) * 0.9;
    const c = Math.cos(a);
    const s = Math.sin(a);
    [foe.vx, foe.vy] = [foe.vx * c - foe.vy * s, foe.vx * s + foe.vy * c];
  }
}

// 적이 닿을 수 없는 빈칸은 전부 내 땅이 된다.
function close(state) {
  const { grid, foes } = state;
  for (const i of state.trail) grid[i] = LAND;
  state.trail = [];
  state.origin = null;

  const seen = new Uint8Array(W * H);
  const stack = [];
  for (const foe of foes) {
    const start = nearestOpen(grid, foe);
    if (start >= 0 && !seen[start]) { seen[start] = 1; stack.push(start); }
  }
  while (stack.length) {
    const i = stack.pop();
    const x = i % W;
    const y = (i / W) | 0;
    for (let d = 0; d < 4; d++) {
      const j = at(x + DX[d], y + DY[d]);
      if (grid[j] === OPEN && !seen[j]) { seen[j] = 1; stack.push(j); }
    }
  }
  let open = 0;
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== OPEN) continue;
    if (seen[i]) open++; else grid[i] = LAND;
  }
  const before = state.claimed;
  state.claimed = state.total - open;
  for (const foe of foes) {
    const i = nearestOpen(grid, foe);
    if (i >= 0 && solid(grid, foe.x, foe.y)) { foe.x = i % W; foe.y = (i / W) | 0; }
  }
  return state.claimed - before;
}

function nearestOpen(grid, foe) {
  let best = -1;
  let far = Infinity;
  const cx = Math.round(foe.x);
  const cy = Math.round(foe.y);
  if (inside(cx, cy) && grid[at(cx, cy)] === OPEN) return at(cx, cy);
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== OPEN) continue;
    const d = (i % W - foe.x) ** 2 + (((i / W) | 0) - foe.y) ** 2;
    if (d < far) { far = d; best = i; }
  }
  return best;
}

function hit(state) {
  for (const i of state.trail) state.grid[i] = OPEN;
  const { player, origin } = state;
  player.x = origin % W;
  player.y = (origin / W) | 0;
  player.t = 0;
  player.dir = -1;
  state.trail = [];
  state.origin = null;
  state.want = -1;
  state.lives--;
  state.rest = 0.7;
  if (state.lives <= 0) state.over = 'lost';
}

function depart(state) {
  const { player, grid, trail } = state;
  player.dir = -1;
  const d = state.want;
  if (d < 0) return false;
  const nx = player.x + DX[d];
  const ny = player.y + DY[d];
  if (!inside(nx, ny)) return false;
  const next = at(nx, ny);
  // 온 길로 되돌아가면 선이 감긴다. 막거나 지게 하면 엄지가 조금 튄 것만으로 판이 끊긴다.
  const back = trail.length > 0 && next === (trail.length > 1 ? trail[trail.length - 2] : state.origin);
  if (!back && grid[next] === TRAIL) return false;
  player.dir = d;
  player.back = back;
  return true;
}

function arrive(state, events) {
  const { player, grid, trail } = state;
  const from = at(player.x, player.y);
  player.x += DX[player.dir];
  player.y += DY[player.dir];
  const here = at(player.x, player.y);
  if (player.back) {
    grid[from] = OPEN;
    trail.pop();
    if (!trail.length) state.origin = null;
    return;
  }
  if (grid[here] === OPEN) {
    if (!trail.length) state.origin = from;
    grid[here] = TRAIL;
    trail.push(here);
    return;
  }
  if (trail.length) {
    const gained = close(state);
    events.push({ type: 'claim', gained });
    if (ratio(state) >= GOAL) {
      state.over = 'won';
      events.push({ type: 'won' });
    }
  }
}

function touched(state) {
  if (!state.trail.length) return false;
  const { player } = state;
  const px = player.x + (player.dir < 0 ? 0 : DX[player.dir] * player.t);
  const py = player.y + (player.dir < 0 ? 0 : DY[player.dir] * player.t);
  for (const foe of state.foes) {
    if ((foe.x - px) ** 2 + (foe.y - py) ** 2 < (RADIUS + 0.4) ** 2) return true;
    for (const i of state.trail) {
      if ((foe.x - i % W) ** 2 + (foe.y - ((i / W) | 0)) ** 2 < (RADIUS + 0.2) ** 2) return true;
    }
  }
  return false;
}

function tick(state, dt, events) {
  if (state.rest > 0) { state.rest -= dt; return; }
  const { player } = state;
  let left = SPEEDS[state.speed] * dt;
  while (left > 0 && !state.over) {
    if (player.t === 0 && !depart(state)) break;
    const go = Math.min(left, 1 - player.t);
    player.t += go;
    left -= go;
    if (player.t >= 1 - 1e-9) { arrive(state, events); player.t = 0; }
  }
  if (state.over) return;
  for (const foe of state.foes) moveFoe(state, foe, dt);
  if (touched(state)) {
    hit(state);
    events.push({ type: 'hit' });
    if (state.over) events.push({ type: 'lost' });
  }
}

// 화면이 끊겨 한꺼번에 긴 시간이 들어와도 적이 선을 건너뛰지 않게 잘게 나눈다.
function step(state, dt) {
  const events = [];
  let left = Math.min(dt, 0.1);
  while (left > 1e-6 && !state.over) {
    const part = Math.min(left, 1 / 60);
    tick(state, part, events);
    left -= part;
  }
  return events;
}

const api = { W, H, OPEN, LAND, TRAIL, DX, DY, GOAL, LIVES, SPEEDS, RADIUS, STAGES, create, step, ratio, at };
if (typeof module !== 'undefined') module.exports = api; else root.LandLogic = api;
})(typeof window === 'undefined' ? globalThis : window);
