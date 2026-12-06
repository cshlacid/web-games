'use strict';

// 월드를 청크 파일로 굽는다: node games/tickworld/bake.js
//
// 청크마다 파일 하나(chunks/<cx>_<cy>.js)이고, 화면은 가까워진 것만 <script>로 끼워 넣어 부른다.
// JSON을 fetch하지 않는 것은 받아서 바로 연 페이지(file://)에서 fetch가 막히기 때문이다.
// 같은 씨앗이면 같은 땅이 나온다. 손으로 고친 청크는 다음 굽기에서 덮이므로 고칠 것은 여기서 고친다.

const fs = require('fs');
const path = require('path');
const D = require('./data.js');
const W = require('./world.js');

const SEED = 20261206;
const S = D.WORLD.chunkSize;
const N = S * D.WORLD.cols;
const V = D.VILLAGES[0];
const VC = { x: Math.round((V.x0 + V.x1) / 2), y: Math.round((V.y0 + V.y1) / 2) };

function hash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 2147483647 + SEED) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x, y, scale, salt) {
  const fx = x / scale, fy = y / scale;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const sx = fx - x0, sy = fy - y0;
  const u = sx * sx * (3 - 2 * sx), v = sy * sy * (3 - 2 * sy);
  const a = hash(x0, y0, salt), b = hash(x0 + 1, y0, salt), c = hash(x0, y0 + 1, salt), d = hash(x0 + 1, y0 + 1, salt);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const fbm = (x, y, salt) => 0.65 * noise(x, y, 7, salt) + 0.35 * noise(x, y, 3, salt + 7);
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// 청크 이름과 땅의 결을 맞춘다: 서쪽은 숲이 짙고, 북동쪽은 바위가 많고, 남동쪽에 호수가 있다.
const AREAS = [['nw', 'north', 'ne'], ['west', 'outskirts', 'east'], ['sw', 'south', 'se']];
const LAKES = [{ x: 77, y: 77, r: 8 }, { x: 18, y: 76, r: 4 }, { x: 70, y: 16, r: 3 }];

const grid = Array.from({ length: N }, () => Array(N).fill('.'));
const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) grid[y][x] = c; };

for (let y = 0; y < N; y++) {
  for (let x = 0; x < N; x++) {
    const west = clamp01((52 - x) / 44);
    const ne = clamp01((x - 52) / 40) * clamp01((44 - y) / 40);
    const n = fbm(x, y, 1);
    if (n > 0.63 - 0.08 * west) grid[y][x] = 'T';
    else if (fbm(x, y, 2) > 0.8 - 0.16 * ne) grid[y][x] = '^';
    for (const l of LAKES) {
      const d = Math.hypot(x - l.x, y - l.y);
      if (d < l.r + 2.5 * (noise(x, y, 3, 9) - 0.5)) grid[y][x] = '~';
    }
    if (x < 2 || y < 2 || x >= N - 2 || y >= N - 2) grid[y][x] = 'T';
  }
}

// 마을 둘레는 비워 둔다. 문을 나서자마자 숲에 막히면 갈 곳을 찾지 못한다.
for (let y = V.y0 - 3; y <= V.y1 + 3; y++) for (let x = V.x0 - 3; x <= V.x1 + 3; x++) set(x, y, '.');

// 네 문에서 길을 낸다. 조금씩 휘게 두고, 꺾이는 곳은 두 칸을 함께 깔아 끊기지 않게 한다.
function road(fromX, fromY, dx, dy, len, salt) {
  let off = 0;
  for (let i = 0; i < len; i++) {
    const next = Math.round(1.6 * Math.sin((i + salt) / 6) + 1.2 * (noise(i, salt, 9, 5) - 0.5));
    const along = { x: fromX + dx * i, y: fromY + dy * i };
    for (let o = Math.min(off, next); o <= Math.max(off, next); o++) {
      const px = along.x + (dy ? o : 0), py = along.y + (dx ? o : 0);
      for (let s = -1; s <= 1; s++) {
        const qx = px + (dy ? s : 0), qy = py + (dx ? s : 0);
        if (grid[qy] && grid[qy][qx] && grid[qy][qx] !== '~') set(qx, qy, '.');
      }
      if (grid[py] && grid[py][px] !== undefined) set(px, py, '=');
    }
    off = next;
  }
}
road(VC.x, V.y0 - 1, 0, -1, V.y0 - 3, 1);
road(VC.x, V.y1 + 1, 0, 1, N - 3 - V.y1, 2);
road(V.x0 - 1, VC.y, -1, 0, V.x0 - 3, 3);
road(V.x1 + 1, VC.y, 1, 0, N - 3 - V.x1, 4);

// 길의 첫 칸은 문과 곧게 잇는다. 휘어진 채로 문에 닿으면 문 앞이 막힐 수 있다.
for (let i = 1; i <= 2; i++) {
  set(VC.x, V.y0 - i, '='); set(VC.x, V.y1 + i, '=');
  set(V.x0 - i, VC.y, '='); set(V.x1 + i, VC.y, '=');
}

D.VILLAGE_MAP.forEach((row, y) => [...row].forEach((c, x) => set(V.x0 + x, V.y0 + y, c)));

// 마을에서 닿지 못하는 빈 땅은 숲으로 덮는다. 갇힌 빈터에 적이 나면 영영 못 잡는다.
const reach = new Uint8Array(N * N);
{
  const pass = (x, y) => ({ '.': 1, '=': 1, ',': 1, ';': 1, 'I': 1, 'G': 1 })[grid[y][x]] === 1;
  const stack = [[V.respawn.x, V.respawn.y]];
  reach[V.respawn.y * N + V.respawn.x] = 1;
  while (stack.length) {
    const [x, y] = stack.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= N || ny >= N || reach[ny * N + nx] || !pass(nx, ny)) continue;
      reach[ny * N + nx] = 1;
      stack.push([nx, ny]);
    }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (grid[y][x] === '.' && !reach[y * N + x]) grid[y][x] = 'T';
}

// 적이 나는 자리. 마을에서 멀수록 센 적이 섞인다.
let rs = SEED;
const rand = () => { rs = (rs + 0x6D2B79F5) | 0; let t = Math.imul(rs ^ (rs >>> 15), 1 | rs); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

function kindAt(d) {
  const r = rand();
  if (d < 20) return 'slime';
  if (d < 32) return r < 0.6 ? 'slime' : 'wolf';
  return r < 0.5 ? 'wolf' : 'archer';
}

const spawns = [];
for (let cy = 0; cy < D.WORLD.rows; cy++) {
  for (let cx = 0; cx < D.WORLD.cols; cx++) {
    const want = cx === 1 && cy === 1 ? 4 : 7;
    let placed = 0;
    for (let tries = 0; tries < 400 && placed < want; tries++) {
      const x = cx * S + 2 + Math.floor(rand() * (S - 4));
      const y = cy * S + 2 + Math.floor(rand() * (S - 4));
      if (grid[y][x] !== '.' || !reach[y * N + x]) continue;
      const d = Math.hypot(x - VC.x, y - VC.y);
      if (d < 13) continue;
      if (spawns.some((s) => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) < 7)) continue;
      spawns.push({ x, y, k: kindAt(d) });
      placed++;
    }
  }
}

const out = path.join(__dirname, 'chunks');
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) if (f.endsWith('.js')) fs.unlinkSync(path.join(out, f));

for (let cy = 0; cy < D.WORLD.rows; cy++) {
  for (let cx = 0; cx < D.WORLD.cols; cx++) {
    const rows = [];
    for (let y = 0; y < S; y++) rows.push(grid[cy * S + y].slice(cx * S, cx * S + S).join(''));
    const mine = spawns.filter((s) => Math.floor(s.x / S) === cx && Math.floor(s.y / S) === cy)
      .map((s) => ({ k: s.k, x: s.x - cx * S, y: s.y - cy * S }));
    const chunk = { cx, cy, area: AREAS[cy][cx], rows, spawns: mine };
    const body = [
      '// node games/tickworld/bake.js가 구운 청크다. 손으로 고치지 않는다.',
      `(typeof window !== 'undefined' ? window.TickWorldChunk : function (c) { module.exports = c; })(${JSON.stringify(chunk, null, 0).replace(/","/g, '",\n"').replace('"rows":["', '"rows":[\n"')});`,
      '',
    ].join('\n');
    fs.writeFileSync(path.join(out, `${W.chunkKey(cx, cy)}.js`), body);
  }
}

console.log(`청크 ${D.WORLD.cols * D.WORLD.rows}장, 적 자리 ${spawns.length}곳`);
