'use strict';

const assert = require('assert');
const L = require('./logic.js');
const C = require('./control.js');

let count = 0;
function test(name, run) { run(); count++; console.log('ok', name); }

function still(options) {
  const s = L.create(options);
  for (const f of s.foes) { f.vx = 0; f.vy = 0; f.x = 5; f.y = 5; }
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
  for (let seed = 1; seed <= 6; seed++) {
    const s = L.create({ stage: 2, seed });
    for (let i = 0; i < 60 * 60; i++) {
      if (i % 45 === 0) s.want = Math.floor(s.random() * 4);
      if (s.lives < 3) s.lives = 3;
      L.step(s, 1 / 60);
      if (s.over) break;
      for (const f of s.foes) assert.notStrictEqual(s.grid[L.at(Math.round(f.x), Math.round(f.y))], L.LAND);
      assert.strictEqual(s.trail.length, s.grid.reduce((n, c) => n + (c === L.TRAIL), 0));
    }
  }
});

test('비스듬히 밀어도 가던 축을 지킨다', () => {
  const r = C.reader('hold');
  r.start(100, 100);
  for (let i = 1; i <= 40; i++) r.move(100 + i * 3, 100);
  assert.strictEqual(r.dir, 0);
  for (let i = 1; i <= 40; i++) r.move(220 + i * 3, 100 + i * 3.2);
  assert.strictEqual(r.dir, 0);
});

test('오래 민 뒤에도 조금만 꺾으면 방향이 바뀐다', () => {
  const r = C.reader('hold');
  r.start(0, 0);
  for (let i = 1; i <= 100; i++) r.move(i * 3, 0);
  let need = 0;
  while (r.dir === 0 && need < 100) r.move(300, ++need);
  assert.strictEqual(r.dir, 1);
  assert.ok(need <= 24, `${need}px`);
});

test('떼면 멈추는 방식과 밀면 계속 가는 방식', () => {
  const a = C.reader('hold');
  a.start(0, 0); a.move(20, 0);
  assert.strictEqual(a.end(), -1);
  const b = C.reader('swipe');
  b.start(0, 0); b.move(20, 0);
  assert.strictEqual(b.end(), 0);
  b.start(50, 50);
  assert.strictEqual(b.dir, 0);
  assert.strictEqual(b.end(), -1);
});

console.log(`${count}개 통과`);
