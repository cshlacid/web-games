'use strict';

const assert = require('assert');
const L = require('./logic.js');
const C = require('./control.js');

let count = 0;
function test(name, run) { run(); count++; console.log('ok', name); }

function still(options) {
  const s = L.create(options);
  for (const f of s.foes) { if (f.kind !== 'crawler') { f.vx = 0; f.vy = 0; f.x = 5; f.y = 5; } }
  s.random = () => 1;
  return s;
}
function go(s, dir, cells) {
  const events = [];
  const { x, y } = s.player;
  s.want = dir;
  for (let i = 0; i < 2000; i++) {
    events.push(...L.step(s, 1 / 120));
    if (Math.abs(s.player.x - x) + Math.abs(s.player.y - y) >= cells || s.over) break;
  }
  s.want = -1;
  L.step(s, 1 / 120);
  return events;
}

test('테두리에서 테두리로 자르면 적이 없는 쪽이 내 땅이 된다', () => {
  const s = still();
  const events = go(s, 3, L.H - 1);
  assert.deepStrictEqual(events.map((e) => e.type), ['claim']);
  assert.strictEqual(s.grid[L.at(L.W - 5, 10)], L.LAND);
  assert.strictEqual(s.grid[L.at(5, 10)], L.OPEN);
  assert.strictEqual(s.claimed, s.total - (L.W / 2 - 1) * (L.H - 2));
});

test('두 적 사이를 가르면 좁은 쪽이 땅이 되고 거기 갇힌 적은 잡힌다', () => {
  const s = still({ stage: 1 });
  s.foes[1].x = 40;
  s.foes[1].y = 30;
  s.player.x = 30;
  const claim = go(s, 3, L.H).find((e) => e.type === 'claim');
  assert.strictEqual(claim.caught.length, 1);
  assert.strictEqual(claim.caught[0].x, 40);
  assert.strictEqual(s.foes.length, 1);
  assert.strictEqual(s.grid[L.at(40, 30)], L.LAND);
  assert.strictEqual(s.grid[L.at(5, 5)], L.OPEN);
  assert.strictEqual(s.claimed, (L.W - 1 - 30) * (L.H - 2));
});

test('적은 땅이 넓어지고 하나를 잡을수록, 그리고 빠르기 설정을 따라 빨라진다', () => {
  const s = still({ stage: 1 });
  assert.strictEqual(L.pace(s), 1);
  s.claimed = s.total * L.GOAL / 2;
  const half = L.pace(s);
  s.caught = 1;
  assert.ok(half > 1 && L.pace(s) > half);
  const fast = L.create({ speed: 'fast' });
  assert.strictEqual(L.pace(fast), L.SPEEDS.fast / L.SPEEDS.normal);
});

test('자르고 나면 빈 땅은 언제나 한 덩어리다', () => {
  let cuts = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const s = L.create({ stage: seed % 2 ? 5 : 9, seed });
    s.lives = 99;
    const roll = L.create({ seed: seed + 100 }).random;
    for (let n = 0; n < 4000 && !s.over; n++) {
      if (n % 15 === 0) s.want = Math.floor(roll() * 4);
      if (!L.step(s, 1 / 30).some((e) => e.type === 'claim') || s.over) continue;
      cuts++;
      const left = new Set();
      s.grid.forEach((v, i) => { if (v === L.OPEN) left.add(i); });
      assert.strictEqual(left.size, s.total - s.claimed);
      const stack = [left.values().next().value];
      left.delete(stack[0]);
      while (stack.length) {
        const i = stack.pop();
        for (const j of [i + 1, i - 1, i + L.W, i - L.W]) if (left.delete(j)) stack.push(j);
      }
      assert.strictEqual(left.size, 0);
      for (const f of s.foes) if (f.kind !== 'crawler') assert.strictEqual(s.grid[L.at(Math.round(f.x), Math.round(f.y))], L.OPEN);
    }
  }
  assert.ok(cuts > 200, `자른 횟수 ${cuts}`);
});

test('온 길로 되돌아가면 선이 감긴다', () => {
  const s = still();
  go(s, 3, 6);
  assert.strictEqual(s.trail.length, 6);
  go(s, 1, 6);
  assert.strictEqual(s.trail.length, 0);
  assert.strictEqual(s.claimed, 0);
  assert.ok(!s.grid.includes(L.TRAIL));
});

test('제 선은 가로지르지 못하고 멈춘다', () => {
  const s = still();
  go(s, 3, 6); go(s, 0, 4); go(s, 1, 3);
  s.want = 2;
  for (let i = 0; i < 200; i++) L.step(s, 1 / 60);
  assert.strictEqual(s.lives, L.LIVES);
  assert.strictEqual(s.player.x, (L.W >> 1) + 1);
});

test('적이 선에 닿으면 선과 목숨 하나만 잃는다', () => {
  const s = still();
  go(s, 3, 8);
  s.foes[0].x = s.player.x; s.foes[0].y = s.player.y + 4;
  const events = L.step(s, 1 / 60);
  assert.strictEqual(events[0].type, 'hit');
  assert.strictEqual(s.lives, L.LIVES - 1);
  assert.strictEqual(s.player.y, L.H - 1);
  assert.ok(!s.grid.includes(L.TRAIL));
});

test('내 땅 위에서는 적에게 맞지 않는다', () => {
  const s = still();
  s.foes[0].x = s.player.x; s.foes[0].y = L.H - 2;
  for (let i = 0; i < 60; i++) L.step(s, 1 / 60);
  assert.strictEqual(s.lives, L.LIVES);
});

test('목표만큼 차지하면 이긴다', () => {
  const s = still();
  go(s, 2, (L.W >> 1) - 10);
  const events = go(s, 3, L.H - 1);
  assert.strictEqual(s.over, 'won');
  assert.ok(events.some((e) => e.type === 'won'));
});

test('오래 돌려도 적은 늘 빈칸에 있다', () => {
  for (let stage = 0; stage < L.STAGES.length; stage++) {
    const s = L.create({ stage, seed: stage + 1 });
    for (let i = 0; i < 60 * 60; i++) {
      if (i % 45 === 0) s.want = Math.floor(s.random() * 4);
      if (s.lives < 3) s.lives = 3;
      L.step(s, 1 / 60);
      if (s.over) break;
      for (const f of s.foes) {
        const on = s.grid[L.at(Math.round(f.x), Math.round(f.y))] === L.LAND;
        assert.strictEqual(on, f.kind === 'crawler', `${stage + 1}판 ${f.kind}`);
      }
      assert.strictEqual(s.trail.length, s.grid.reduce((n, c) => n + (c === L.TRAIL), 0));
    }
  }
});

test('가장자리를 도는 적은 땅이 넓어지면 새 가장자리로 걸어가 한 바퀴를 돈다', () => {
  const s = still({ stage: 2 });
  s.lives = 99;
  go(s, 3, L.H - 1);
  const c = s.foes.find((f) => f.kind === 'crawler');
  s.player.x = L.W - 1;
  for (let i = 0; i < 60 * 12; i++) L.step(s, 1 / 60);
  const seen = new Set();
  for (let i = 0; i < 60 * 40; i++) {
    L.step(s, 1 / 60);
    seen.add(L.at(c.cx, c.cy));
    assert.strictEqual(s.way[L.at(c.cx, c.cy)], 0);
  }
  assert.strictEqual(seen.size, s.way.filter((v) => v === 0).length);
});

test('가장자리를 도는 적은 땅 위에서도 맞히고, 맞은 뒤에는 잠깐 안전하다', () => {
  const s = still({ stage: 2 });
  const c = s.foes.find((f) => f.kind === 'crawler');
  c.cx = c.x = s.player.x; c.cy = c.y = s.player.y;
  assert.strictEqual(L.step(s, 1 / 60)[0].type, 'hit');
  for (let i = 0; i < 60; i++) L.step(s, 1 / 60);
  assert.strictEqual(s.lives, L.LIVES - 1);
});

test('쫓는 적은 선을 긋는 동안만 내 쪽으로 튼다', () => {
  const s = L.create({ stage: 3 });
  const f = s.foes[0];
  s.random = () => 1;
  const aim = () => {
    f.x = 24; f.y = 20; f.vx = 0; f.vy = -6;
    for (let i = 0; i < 30; i++) L.step(s, 1 / 60);
    return f.vx;
  };
  assert.ok(Math.abs(aim()) < 1e-9);
  go(s, 0, 15); go(s, 3, 5);
  assert.ok(aim() > 1);
});

test('판마다 빈 땅에 사는 적이 있고 사진이 겹치지 않는다', () => {
  assert.strictEqual(L.STAGES.length, 20);
  for (const { foes } of L.STAGES) assert.ok(foes.some(([kind]) => kind !== 'crawler'));
  assert.strictEqual(new Set(L.STAGES.map((s) => s.photo)).size, 20);
  const photos = require('path').join(__dirname, '../knit/photos');
  for (const { photo } of L.STAGES) assert.ok(require('fs').existsSync(`${photos}/hidden${photo}.jpg`), photo);
});

test('비스듬히 밀어도 가던 축을 지킨다', () => {
  const r = C.reader();
  r.start(100, 100);
  for (let i = 1; i <= 40; i++) r.move(100 + i * 3, 100);
  assert.strictEqual(r.dir, 0);
  for (let i = 1; i <= 40; i++) r.move(220 + i * 3, 100 + i * 3.2);
  assert.strictEqual(r.dir, 0);
});

test('오래 민 뒤에도 조금만 꺾으면 방향이 바뀐다', () => {
  const r = C.reader();
  r.start(0, 0);
  for (let i = 1; i <= 100; i++) r.move(i * 3, 0);
  let need = 0;
  while (r.dir === 0 && need < 100) r.move(300, ++need);
  assert.strictEqual(r.dir, 1);
  assert.ok(need <= 24, `${need}px`);
});

// 엄지로 땅 위를 걷는다. 실제 화면처럼 읽은 방향과 민 거리를 프레임마다 넘긴다.
function walk(s, r, path) {
  for (const [x, y] of path) {
    r.move(x, y);
    s.want = r.dir;
    s.push = r.push;
    L.step(s, 1 / 60);
  }
}

test('땅이 끝나면 멈추고, 그쪽으로 더 밀어야 선이 시작된다', () => {
  const s = still();
  for (let y = 40; y < L.H; y++) for (let x = 0; x < 16; x++) s.grid[L.at(x, y)] = L.LAND;
  s.way = L.border(s.grid);
  s.player.x = 6;
  s.player.y = 40;
  const r = C.reader();
  r.start(0, 0);
  walk(s, r, Array.from({ length: 90 }, (_, i) => [Math.min(60, i * 4), 0]));
  assert.strictEqual(s.player.x, 15);
  assert.strictEqual(s.trail.length, 0);
  assert.strictEqual(s.edge, 0);
  walk(s, r, Array.from({ length: 24 }, (_, i) => [60 + i, 0]));
  assert.ok(s.trail.length > 0);
});

test('땅 위를 걷다 엄지가 조금 휘어도 가던 길을 가고, 제대로 꺾으면 선이 시작된다', () => {
  const s = still();
  s.player.x = 4;
  const r = C.reader();
  r.start(0, 0);
  walk(s, r, Array.from({ length: 20 }, (_, i) => [i * 3, 0]));
  let up = 0;
  while (r.dir === 0) r.move(57, -(++up));
  const { x } = s.player;
  walk(s, r, Array.from({ length: 20 }, () => [57, -up - 5]));
  assert.strictEqual(r.dir, 3);
  assert.strictEqual(s.trail.length, 0);
  assert.ok(s.player.x > x);
  walk(s, r, Array.from({ length: 20 }, (_, i) => [57, -up - 5 - Math.min(i, 10) * 2]));
  assert.ok(s.trail.length > 0);
});

test('땅 안쪽으로는 걷지 못하고, 작은 계단은 알아서 돌아간다', () => {
  const s = still();
  for (let y = 40; y < L.H; y++) for (let x = 0; x < 30; x++) if (x < 16 || y >= 43) s.grid[L.at(x, y)] = L.LAND;
  s.way = L.border(s.grid);
  s.player.x = 6;
  s.player.y = 40;
  s.want = 1;
  for (let i = 0; i < 60; i++) L.step(s, 1 / 60);
  assert.deepStrictEqual([s.player.x, s.player.y], [6, 40]);
  s.player.x = 25;
  s.player.y = 43;
  go(s, 2, 10);
  s.want = 2;
  for (let i = 0; i < 60; i++) L.step(s, 1 / 60);
  assert.strictEqual(s.player.y, 40);
  assert.ok(s.player.x < 15);
  assert.strictEqual(s.trail.length, 0);
});

test('어디를 어떻게 다녀도 선을 긋지 않을 때는 가장자리에 있다', () => {
  let inner = 0;
  let steps = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = L.create({ stage: 5, seed });
    s.lives = 99;
    const roll = L.create({ seed: seed + 300 }).random;
    let stay = 0;
    for (let n = 0; n < 5000 && !s.over; n++) {
      if (n % 12 === 0) s.want = Math.floor(roll() * 4);
      L.step(s, 1 / 60);
      if (s.trail.length || s.rest > 0) { stay = 0; continue; }
      steps++;
      if (s.way[L.at(s.player.x, s.player.y)] === 0) { stay = 0; continue; }
      inner++;
      // 막 차지하고 안쪽에 남았을 때만 잠깐 지나간다.
      assert.ok(++stay < 60 * 4, `안쪽에 ${stay}프레임`);
    }
  }
  assert.ok(inner < steps * 0.05, `안쪽 ${inner}/${steps}`);
});

test('떼면 멈추고, 다시 대면 밀기 전까지 가만히 있는다', () => {
  const r = C.reader();
  r.start(0, 0); r.move(20, 0);
  assert.strictEqual(r.dir, 0);
  assert.strictEqual(r.end(), -1);
  r.start(50, 50); r.move(53, 50);
  assert.strictEqual(r.dir, -1);
});

console.log(`${count}개 통과`);
