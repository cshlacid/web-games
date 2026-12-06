'use strict';

// 실행: node games/tickworld/world.test.js
const fs = require('fs');
const path = require('path');
const D = require('./data.js');
const W = require('./world.js');

let passed = 0;
let failed = 0;

function check(name, ok) {
  if (ok) passed++;
  else { failed++; console.log(`실패: ${name}`); }
}

const chunkFile = (k) => require(path.join(__dirname, 'chunks', `${k}.js`));

function full() {
  const world = W.create(D.WORLD);
  for (let cy = 0; cy < D.WORLD.rows; cy++) for (let cx = 0; cx < D.WORLD.cols; cx++) W.add(world, chunkFile(W.chunkKey(cx, cy)));
  return world;
}

{
  // 구운 청크: 크기, 문자, 이름이 맞는지. bake.js를 고친 뒤 다시 굽지 않으면 여기서 걸린다.
  const files = fs.readdirSync(path.join(__dirname, 'chunks')).filter((f) => f.endsWith('.js'));
  check('청크 수', files.length === D.WORLD.cols * D.WORLD.rows);
  let shape = true;
  for (const f of files) {
    const c = require(path.join(__dirname, 'chunks', f));
    if (f !== `${W.chunkKey(c.cx, c.cy)}.js` || c.rows.length !== D.WORLD.chunkSize) shape = false;
    for (const r of c.rows) if (r.length !== D.WORLD.chunkSize || /[^.=,;IGTH#^~]/.test(r)) shape = false;
    for (const s of c.spawns) if (!D.MOBS[s.k]) shape = false;
    if (!c.area) shape = false;
  }
  check('청크 모양', shape);
}
{
  const world = full();
  const v = D.VILLAGES[0];
  check('여관 문', W.tile(world, v.inn.x, v.inn.y) === 'I');
  check('되살아나는 자리는 안전한 땅', W.passable(world, v.respawn.x, v.respawn.y) && W.safe(world, v.respawn.x, v.respawn.y));
  check('울타리는 안전지대가 아님', !W.safe(world, v.x0, v.y0) && !W.passable(world, v.x0, v.y0));

  // 모든 적 자리는 마을에서 걸어서 닿는다(적이 들어갈 수 없는 안전지대는 빼고).
  const seen = new Set([W.tileId(world, v.respawn.x, v.respawn.y)]);
  const stack = [v.respawn];
  while (stack.length) {
    const p = stack.pop();
    for (const [dx, dy] of W.DIRS) {
      if (!W.canStep(world, p.x, p.y, dx, dy)) continue;
      const id = W.tileId(world, p.x + dx, p.y + dy);
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push({ x: p.x + dx, y: p.y + dy });
    }
  }
  let ok = true;
  for (const c of world.chunks.values()) {
    for (const s of c.spawns) {
      const x = c.cx * world.size + s.x, y = c.cy * world.size + s.y;
      if (!W.passable(world, x, y) || W.safe(world, x, y) || !seen.has(W.tileId(world, x, y))) ok = false;
    }
  }
  check('적 자리는 닿는 땅', ok);
}
{
  // 들이기와 내보내기.
  const world = W.create(D.WORLD);
  const want = W.wanted(world, 44, 46, 20);
  check('가까운 청크부터', want[0].key === '1_1' && want[0].d === 0);
  check('멀면 덜 부름', W.wanted(world, 48, 48, 6).length === 1);
  check('안 받은 칸', W.tile(world, 44, 46) === null && !W.passable(world, 44, 46) && W.opaque(world, 44, 46));
  check('세계 밖은 바위', W.tile(world, -1, 5) === '^');
  for (const w of want) W.add(world, chunkFile(w.key));
  const removed = W.prune(world, 10, 10, 8);
  check('멀어진 청크를 내보냄', removed.length === want.length - 1 && world.chunks.has('0_0'));
}
{
  // 시야와 길: 작은 세계를 손으로 만든다.
  const world = W.create({ chunkSize: 7, cols: 1, rows: 1 });
  W.add(world, { cx: 0, cy: 0, area: 'x', spawns: [], rows: [
    '.......',
    '...T...',
    '.......',
    '.~~~~~.',
    '.......',
    '.TTTTT.',
    '.......',
  ] });
  check('나무 뒤는 안 보임', !W.los(world, 3, 0, 3, 2) && W.los(world, 3, 0, 3, 1));
  check('물 너머는 보임', W.los(world, 3, 2, 3, 4));
  const f = W.fov(world, 3, 2, 3);
  check('시야', f.has(W.tileId(world, 3, 4)) && !f.has(W.tileId(world, 3, 0)) && f.has(W.tileId(world, 3, 1)));
  const p = W.path(world, { x: 3, y: 2 }, { x: 3, y: 6 });
  check('물을 돌아감', p && p.length > 4 && p[p.length - 1].x === 3 && p[p.length - 1].y === 6
    && p.every((q) => W.passable(world, q.x, q.y)));
  const near = W.path(world, { x: 0, y: 0 }, { x: 3, y: 0 }, { near: true });
  check('옆에서 멈춤', near.length === 2 && near[1].x === 2);
  check('대각선 모서리는 못 비집음', !W.canStep(world, 2, 1, 1, -1) && W.canStep(world, 2, 0, -1, 1));
}

console.log(`${passed}개 통과, ${failed}개 실패`);
process.exit(failed ? 1 : 0);
