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
const SAFE = 1.5;
const REACH = 1.35;
const TURN = 1.2;
const HEAT = 0.5;
const ANGER = 0.2;
const PUSH = 10;
const HOP = 5;
const CHASE = 0.9;

// 적은 셋이다. wander는 빈 땅을 떠돌고, hunter는 선을 긋는 동안 내 쪽으로 몸을 틀고,
// crawler는 내 땅의 가장자리를 돈다. crawler는 빈 땅에 없어 땅을 가르는 데는 끼지 않으므로
// 판마다 나머지 둘 가운데 하나는 있어야 한다 — 없으면 선 하나로 판이 끝난다.
const STAGES = [
  { photo: 'baker', foes: [['wander', 6]] },
  { photo: 'gardener', foes: [['wander', 6], ['wander', 6]] },
  { photo: 'harbor', foes: [['wander', 7], ['crawler', 11]] },
  { photo: 'explorer', foes: [['hunter', 5]] },
  { photo: 'farmer', foes: [['wander', 7], ['wander', 6], ['crawler', 11]] },
  { photo: 'painter', foes: [['wander', 7], ['wander', 6], ['wander', 5]] },
  { photo: 'tea', foes: [['hunter', 6]] },
  { photo: 'hanbok', foes: [['hunter', 5], ['wander', 7]] },
  { photo: 'potter', foes: [['wander', 8], ['crawler', 11], ['crawler', 11]] },
  { photo: 'winter', foes: [['wander', 8], ['wander', 7], ['crawler', 11]] },
  { photo: 'detective', foes: [['hunter', 6], ['wander', 7]] },
  { photo: 'conductor', foes: [['hunter', 6], ['hunter', 5]] },
  { photo: 'drummer', foes: [['hunter', 6], ['wander', 7], ['crawler', 11]] },
  { photo: 'camper', foes: [['hunter', 5], ['crawler', 11], ['crawler', 11]] },
  { photo: 'scientist', foes: [['wander', 8], ['wander', 7], ['wander', 6], ['crawler', 11]] },
  { photo: 'beekeeper', foes: [['hunter', 6], ['hunter', 6]] },
  { photo: 'skier', foes: [['wander', 8], ['wander', 7], ['crawler', 12], ['crawler', 12]] },
  { photo: 'pilot', foes: [['hunter', 6], ['hunter', 6], ['wander', 7]] },
  { photo: 'firefighter', foes: [['hunter', 6], ['wander', 8], ['wander', 7], ['crawler', 12]] },
  { photo: 'astronaut', foes: [['hunter', 6], ['hunter', 6], ['wander', 8], ['crawler', 12], ['crawler', 12]] },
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
  const roam = spec.foes.filter(([kind]) => kind !== 'crawler').length;
  let nth = 0;
  let side = 0;
  const foes = spec.foes.map(([kind, pace]) => {
    if (kind === 'crawler') {
      // 돌멩이의 맞은편인 위쪽 가운데에서 서로 반대로 떠난다.
      const dir = side++ % 2 ? 2 : 0;
      return { kind, pace, cx: W >> 1, cy: 0, dir, t: 0, x: W >> 1, y: 0, vx: 0, vy: 0 };
    }
    // 축에 나란한 각으로 떠나면 같은 길만 오가므로 비스듬한 각에서 고른다.
    const angle = (Math.floor(random() * 4) + 0.25 + random() * 0.5) * Math.PI / 2;
    return {
      kind,
      x: W * ++nth / (roam + 1),
      y: H * (0.3 + random() * 0.25),
      vx: Math.cos(angle) * pace,
      vy: Math.sin(angle) * pace,
    };
  });
  return {
    grid, foes, stage, random,
    way: border(grid),
    total: (W - 2) * (H - 2),
    claimed: 0,
    caught: 0,
    speed,
    player: { x: W >> 1, y: H - 1, dir: -1, t: 0, back: false },
    want: -1,
    // 손가락이 want 쪽으로 민 거리(px). null이면 언제나 일부러 민 것으로 친다.
    push: null,
    mark: 0,
    held: -1,
    edge: -1,
    trail: [],
    origin: null,
    lives: LIVES,
    rest: 0,
    safe: 0,
    over: null,
  };
}

// 칸마다 "빈 땅과 맞닿은 내 땅"까지의 걸음 수. 0이면 가장자리이고, 땅이 아니면 -1이다.
// 땅을 차지하면 가장자리가 멀어지는데, crawler가 거기까지 걸어가야 해서 거리로 들고 있는다.
function border(grid) {
  const way = new Int16Array(W * H).fill(-1);
  const queue = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (grid[at(x, y)] !== LAND) continue;
      let near = false;
      for (let b = -1; b <= 1 && !near; b++) {
        for (let a = -1; a <= 1 && !near; a++) near = inside(x + a, y + b) && grid[at(x + a, y + b)] !== LAND;
      }
      if (near) { way[at(x, y)] = 0; queue.push(at(x, y)); }
    }
  }
  for (let k = 0; k < queue.length; k++) {
    const x = queue[k] % W;
    const y = (queue[k] / W) | 0;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      if (!inside(nx, ny) || grid[at(nx, ny)] !== LAND || way[at(nx, ny)] >= 0) continue;
      way[at(nx, ny)] = way[queue[k]] + 1;
      queue.push(at(nx, ny));
    }
  }
  return way;
}

function turn(state, foe) {
  const here = state.way[at(foe.cx, foe.cy)];
  // 곧장, 왼쪽, 오른쪽, 뒤 차례로 본다.
  for (const k of [0, 3, 1, 2]) {
    const d = (foe.dir + k) % 4;
    const nx = foe.cx + DX[d];
    const ny = foe.cy + DY[d];
    if (!inside(nx, ny)) continue;
    const there = state.way[at(nx, ny)];
    if (there >= 0 && (here > 0 ? there < here : there === 0)) { foe.dir = d; return true; }
  }
  return false;
}

function crawl(state, foe, dt) {
  // 같은 길을 걸으므로 나보다 빠르면 달아날 수가 없다.
  let left = Math.min(foe.pace * pace(state), SPEEDS[state.speed] * CHASE) * dt;
  while (left > 1e-9) {
    if (foe.t === 0 && !turn(state, foe)) break;
    const go = Math.min(left, 1 - foe.t);
    foe.t += go;
    left -= go;
    if (foe.t >= 1 - 1e-9) { foe.cx += DX[foe.dir]; foe.cy += DY[foe.dir]; foe.t = 0; }
  }
  foe.x = foe.cx + DX[foe.dir] * foe.t;
  foe.y = foe.cy + DY[foe.dir] * foe.t;
  foe.vx = DX[foe.dir];
  foe.vy = DY[foe.dir];
}

function chase(state, foe, dt) {
  const { player } = state;
  const pace = Math.hypot(foe.vx, foe.vy);
  const now = Math.atan2(foe.vy, foe.vx);
  let gap = Math.atan2(player.y - foe.y, player.x - foe.x) - now;
  gap = Math.atan2(Math.sin(gap), Math.cos(gap));
  // 한 번에 돌아서면 피할 길이 없다. 도는 데 시간이 걸려야 달아날 틈이 난다.
  const next = now + Math.max(-TURN * dt, Math.min(TURN * dt, gap));
  foe.vx = Math.cos(next) * pace;
  foe.vy = Math.sin(next) * pace;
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

// 적이 움직이는 배속. 땅이 넓어질수록, 하나를 잡을 때마다 빨라진다 — 그대로 두면 적은 줄고 도망칠
// 땅은 늘어 판의 뒤쪽이 앞쪽보다 쉬워진다. 빠르기 설정도 함께 탄다: 나만 빨라지면 빠름이 쉬움이 된다.
function pace(state) {
  return SPEEDS[state.speed] / SPEEDS.normal * (1 + HEAT * Math.min(1, ratio(state) / GOAL) + ANGER * state.caught);
}

function moveFoe(state, foe, dt) {
  if (foe.kind === 'crawler') { crawl(state, foe, dt); return; }
  dt *= pace(state);
  if (foe.kind === 'hunter' && state.trail.length) chase(state, foe, dt);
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

// 적이 없는 조각은 전부 내 땅이 된다. 적이 갈라져 여러 조각에 있으면 가장 넓은 조각만 남기고,
// 나머지는 그 안의 적까지 잡는다 — 둘 다 남기면 판을 반으로 갈라도 선 한 줄만 땅이 된다.
function close(state) {
  const { grid } = state;
  for (const i of state.trail) grid[i] = LAND;
  state.trail = [];
  state.origin = null;

  const part = new Int16Array(W * H).fill(-1);
  const sizes = [];
  const homes = new Map();
  for (const foe of state.foes) {
    if (foe.kind === 'crawler') continue;
    const start = nearestOpen(grid, foe);
    if (start < 0) continue;
    if (part[start] < 0) sizes.push(flood(grid, part, start, sizes.length));
    homes.set(foe, part[start]);
  }
  const keep = sizes.indexOf(Math.max(...sizes));
  for (let i = 0; i < grid.length; i++) if (grid[i] === OPEN && part[i] !== keep) grid[i] = LAND;

  const caught = [];
  state.foes = state.foes.filter((foe) => {
    if (!homes.has(foe) || homes.get(foe) === keep) return true;
    caught.push(foe);
    return false;
  });
  state.caught += caught.length;
  const before = state.claimed;
  state.claimed = state.total - (sizes[keep] || 0);
  for (const foe of homes.keys()) {
    const i = nearestOpen(grid, foe);
    if (i >= 0 && solid(grid, foe.x, foe.y) && !caught.includes(foe)) { foe.x = i % W; foe.y = (i / W) | 0; }
  }
  state.way = border(grid);
  return { gained: state.claimed - before, caught };
}

function flood(grid, part, start, id) {
  const stack = [start];
  part[start] = id;
  let size = 0;
  while (stack.length) {
    const i = stack.pop();
    size++;
    for (let d = 0; d < 4; d++) {
      const j = at(i % W + DX[d], ((i / W) | 0) + DY[d]);
      if (grid[j] === OPEN && part[j] < 0) { part[j] = id; stack.push(j); }
    }
  }
  return size;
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
  // 땅 위에서 맞았으면 그 자리에 선다.
  if (origin !== null) {
    player.x = origin % W;
    player.y = (origin / W) | 0;
  }
  player.t = 0;
  player.dir = -1;
  state.trail = [];
  state.origin = null;
  state.want = -1;
  state.lives--;
  state.rest = 0.7;
  state.safe = SAFE;
  if (state.lives <= 0) state.over = 'lost';
}

// 땅 위를 걷다가 엄지가 휘거나 땅이 끝났다고 선이 시작되면 안 된다. 땅 끝에 닿은 뒤로 그쪽을
// 조금 더 밀어야 일부러 나간 것으로 친다.
function meant(state) {
  return state.push === null || state.push - state.mark >= PUSH;
}

// 막힌 쪽으로 엄지가 휘어도 가던 길에 땅이 이어지면 멈추지 않고 그대로 간다.
function glide(state, was, d) {
  const { player } = state;
  if (was < 0 || (was - d) % 2 === 0) return false;
  const nx = player.x + DX[was];
  const ny = player.y + DY[was];
  if (!inside(nx, ny) || state.way[at(nx, ny)] !== 0) return false;
  player.dir = was;
  player.back = false;
  return true;
}

// 가장자리의 작은 계단은 알아서 돈다. 여러 번 자르고 나면 계단이 많아져, 칸마다 꺾게 하면 걷기가 일이 된다.
function hop(state, d) {
  const { player, way } = state;
  const edge = (x, y) => inside(x, y) && way[at(x, y)] === 0;
  for (let far = 1; far <= HOP; far++) {
    for (const p of [(d + 1) % 4, (d + 3) % 4]) {
      const x = player.x + DX[p] * far;
      const y = player.y + DY[p] * far;
      if (!edge(x + DX[d], y + DY[d])) continue;
      let open = true;
      for (let k = 1; k <= far; k++) if (!edge(player.x + DX[p] * k, player.y + DY[p] * k)) open = false;
      if (!open) continue;
      player.dir = p;
      player.back = false;
      return true;
    }
  }
  return false;
}

// 땅을 차지하고 나면 선 자리가 안쪽이 될 때가 있다. 그때는 손을 대지 않아도 새 가장자리까지 간다.
function home(state) {
  const { player, way } = state;
  const here = way[at(player.x, player.y)];
  for (const d of [state.want, 0, 1, 2, 3]) {
    if (d < 0) continue;
    const nx = player.x + DX[d];
    const ny = player.y + DY[d];
    if (!inside(nx, ny) || way[at(nx, ny)] < 0 || way[at(nx, ny)] >= here) continue;
    player.dir = d;
    player.back = false;
    return true;
  }
  return false;
}

function depart(state) {
  const { player, grid, trail } = state;
  const was = player.dir;
  player.dir = -1;
  if (!trail.length && state.way[at(player.x, player.y)] > 0) return home(state);
  const d = state.want;
  if (d < 0) return false;
  const nx = player.x + DX[d];
  const ny = player.y + DY[d];
  const next = at(nx, ny);
  // 땅 안쪽으로는 걷지 못한다. 안쪽에 서 있을 수 있으면 가장자리를 도는 적이 닿지 않는다.
  const shut = !inside(nx, ny) || (grid[next] === OPEN ? !meant(state) : state.way[next] !== 0);
  if (!trail.length && shut) {
    if (inside(nx, ny) && grid[next] === OPEN) { state.edge = d; return glide(state, was, d); }
    return glide(state, was, d) || hop(state, d);
  }
  if (!inside(nx, ny)) return false;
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
  const straight = player.dir === state.want;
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
  // 걸어온 만큼은 땅 위를 가려고 민 것이라 셈에서 뺀다.
  if (straight) state.mark = state.push;
  if (trail.length) {
    events.push({ type: 'claim', ...close(state) });
    if (ratio(state) >= GOAL) {
      state.over = 'won';
      events.push({ type: 'won' });
    }
  }
}

function touched(state) {
  if (state.safe > 0) return false;
  const { player } = state;
  const px = player.x + (player.dir < 0 ? 0 : DX[player.dir] * player.t);
  const py = player.y + (player.dir < 0 ? 0 : DY[player.dir] * player.t);
  for (const foe of state.foes) {
    if (foe.kind === 'crawler') {
      if ((foe.x - px) ** 2 + (foe.y - py) ** 2 < REACH ** 2) return true;
      continue;
    }
    if (!state.trail.length) continue;
    if ((foe.x - px) ** 2 + (foe.y - py) ** 2 < (RADIUS + 0.4) ** 2) return true;
    for (const i of state.trail) {
      if ((foe.x - i % W) ** 2 + (foe.y - ((i / W) | 0)) ** 2 < (RADIUS + 0.2) ** 2) return true;
    }
  }
  return false;
}

function tick(state, dt, events) {
  if (state.rest > 0) { state.rest -= dt; return; }
  state.safe = Math.max(0, state.safe - dt);
  if (state.want !== state.held) { state.held = state.want; state.mark = 0; }
  state.mark = Math.min(state.mark, state.push);
  state.edge = -1;
  const { player } = state;
  let left = SPEEDS[state.speed] * dt;
  while (left > 1e-9 && !state.over) {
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

const api = { W, H, OPEN, LAND, TRAIL, DX, DY, GOAL, LIVES, SPEEDS, RADIUS, PUSH, STAGES, create, step, ratio, pace, border, at };
if (typeof module !== 'undefined') module.exports = api; else root.LandLogic = api;
})(typeof window === 'undefined' ? globalThis : window);
