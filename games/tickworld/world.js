'use strict';

// 땅을 읽는 법. 청크를 들이고 내보내며, 칸·시야·길을 묻는다. 청크를 실제로 받아 오는 것은
// 화면(main.js)의 일이고 여기는 받은 것만 다룬다 — 그래야 node로 같은 규칙을 검증한다.
(function () {

// 칸 문자의 뜻은 bake.js와 함께 고친다.
const PASS = { '.': 1, '=': 1, ',': 1, ';': 1, 'I': 1, 'G': 1 };
const OPAQUE = { 'T': 1, '^': 1, '#': 1, 'H': 1 };
const SAFE = { ',': 1, ';': 1, 'I': 1, 'G': 1 };

const chunkKey = (cx, cy) => `${cx}_${cy}`;

function create(spec) {
  return { size: spec.chunkSize, cols: spec.cols, rows: spec.rows, width: spec.chunkSize * spec.cols, chunks: new Map() };
}

function add(world, chunk) { world.chunks.set(chunkKey(chunk.cx, chunk.cy), chunk); }

function inside(world, x, y) { return x >= 0 && y >= 0 && x < world.width && y < world.size * world.rows; }

function chunkAt(world, x, y) {
  if (!inside(world, x, y)) return null;
  return world.chunks.get(chunkKey(Math.floor(x / world.size), Math.floor(y / world.size))) || null;
}

// 세계 밖은 바위로 친다. 아직 안 받은 칸은 null — 지나갈 수도, 볼 수도 없다.
function tile(world, x, y) {
  if (!inside(world, x, y)) return '^';
  const c = chunkAt(world, x, y);
  if (!c) return null;
  return c.rows[y - c.cy * world.size][x - c.cx * world.size];
}

const passable = (world, x, y) => PASS[tile(world, x, y)] === 1;
const safe = (world, x, y) => SAFE[tile(world, x, y)] === 1;
const opaque = (world, x, y) => { const t = tile(world, x, y); return t === null || OPAQUE[t] === 1; };
const loaded = (world, x, y) => tile(world, x, y) !== null;

// (x, y) 둘레 margin칸에 걸치는 청크. 가까운 것부터 받도록 거리순으로 준다.
function wanted(world, x, y, margin) {
  const s = world.size;
  const out = [];
  for (let cy = Math.max(0, Math.floor((y - margin) / s)); cy <= Math.min(world.rows - 1, Math.floor((y + margin) / s)); cy++) {
    for (let cx = Math.max(0, Math.floor((x - margin) / s)); cx <= Math.min(world.cols - 1, Math.floor((x + margin) / s)); cx++) {
      const dx = Math.max(cx * s - x, 0, x - (cx * s + s - 1));
      const dy = Math.max(cy * s - y, 0, y - (cy * s + s - 1));
      out.push({ key: chunkKey(cx, cy), cx, cy, d: Math.max(dx, dy) });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

// 들이는 거리보다 넓게 잡아 내보낸다. 경계에서 서성일 때 같은 청크를 받았다 버렸다 하지 않게.
function prune(world, x, y, margin) {
  const keep = new Set(wanted(world, x, y, margin).map((w) => w.key));
  const removed = [];
  for (const k of world.chunks.keys()) if (!keep.has(k)) { world.chunks.delete(k); removed.push(k); }
  return removed;
}

// 두 칸 사이 직선의 중간 칸이 하나라도 가리면 안 보인다. 끝 칸 자체(나무, 벽)는 보인다.
function los(world, x0, y0, x1, y1) {
  let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) {
    if (x === x1 && y === y1) return true;
    if ((x !== x0 || y !== y0) && opaque(world, x, y)) return false;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

const tileId = (world, x, y) => y * world.width + x;

function fov(world, x, y, r) {
  const seen = new Set();
  const r2 = (r + 0.5) * (r + 0.5);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const tx = x + dx, ty = y + dy;
      if (!inside(world, tx, ty) || !loaded(world, tx, ty)) continue;
      if (los(world, x, y, tx, ty)) seen.add(tileId(world, tx, ty));
    }
  }
  return seen;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// 대각선은 양옆 두 칸이 다 땅일 때만 지난다. 나무 모서리를 비집고 지나가면 어색하다.
function canStep(world, x, y, dx, dy) {
  if (!passable(world, x + dx, y + dy)) return false;
  if (dx && dy) return passable(world, x + dx, y) && passable(world, x, y + dy);
  return true;
}

// 8방향 A*. near가 참이면 목표 옆 칸에서 멈춘다(적을 쫓을 때). blocked는 다른 유닛 자리.
function path(world, from, to, opts) {
  const near = opts && opts.near;
  const blocked = (opts && opts.blocked) || (() => false);
  const limit = (opts && opts.limit) || 800;
  const W = world.width;
  const h = (x, y) => Math.max(Math.abs(x - to.x), Math.abs(y - to.y));
  const done = (x, y) => (near ? h(x, y) <= 1 : h(x, y) === 0);
  if (done(from.x, from.y)) return [];
  const startId = from.y * W + from.x;
  const g = new Map([[startId, 0]]);
  const prev = new Map();
  const open = [{ x: from.x, y: from.y, f: h(from.x, from.y) }];
  let expanded = 0;
  while (open.length && expanded < limit) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
    const cur = open[bi];
    open[bi] = open[open.length - 1]; open.pop();
    expanded++;
    if (done(cur.x, cur.y)) {
      const out = [];
      let id = cur.y * W + cur.x;
      while (id !== startId) { out.push({ x: id % W, y: Math.floor(id / W) }); id = prev.get(id); }
      return out.reverse();
    }
    const gc = g.get(cur.y * W + cur.x);
    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!canStep(world, cur.x, cur.y, dx, dy)) continue;
      if (blocked(nx, ny) && !(nx === to.x && ny === to.y && !near)) continue;
      const id = ny * W + nx;
      const ng = gc + (dx && dy ? 1.001 : 1);
      if (g.has(id) && g.get(id) <= ng) continue;
      g.set(id, ng); prev.set(id, cur.y * W + cur.x);
      open.push({ x: nx, y: ny, f: ng + h(nx, ny) });
    }
  }
  return null;
}

const api = { create, add, chunkKey, chunkAt, tile, passable, safe, opaque, loaded, wanted, prune, los, fov, tileId, canStep, path, DIRS };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else window.TickWorldMap = api;

})();
