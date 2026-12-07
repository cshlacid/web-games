'use strict';

// 실행: node games/tickworld/motion.test.js
const M = require('./motion.js');

let passed = 0;
let failed = 0;

function check(name, ok) {
  if (ok) passed++;
  else { failed++; console.log(`실패: ${name}`); }
}

const near = (a, b) => Math.abs(a - b) < 1e-6;

{
  // 걷기: 한 칸은 STEP_MS 동안 옮겨 가며 그사이 위로 뛴다. 끝나면 칸 위에 선다.
  const m = M.create({ wolf: -1 });
  M.sync(m, [{ id: 1, kind: 'warrior', x: 5, y: 5 }], 0);
  M.sync(m, [{ id: 1, kind: 'warrior', x: 6, y: 5 }], 1000);
  const mid = M.pose(m, 1, 1000 + M.STEP_MS / 2);
  check('옮겨 가는 중', mid.x > 5 && mid.x < 6 && mid.y < 5);
  const end = M.pose(m, 1, 1000 + M.STEP_MS);
  check('도착', near(end.x, 6) && near(end.y, 5));
  M.sync(m, [{ id: 1, kind: 'warrior', x: 5, y: 5 }], 2000);
  check('왼쪽으로 가면 뒤집음', M.pose(m, 1, 2001).flip);
  // 늑대 그림은 왼쪽을 본다.
  M.sync(m, [{ id: 1, kind: 'warrior', x: 5, y: 5 }, { id: 2, kind: 'wolf', x: 1, y: 1 }], 3000);
  M.sync(m, [{ id: 1, kind: 'warrior', x: 5, y: 5 }, { id: 2, kind: 'wolf', x: 2, y: 1 }], 3000);
  check('늑대는 오른쪽으로 갈 때 뒤집음', M.pose(m, 2, 3010).flip);
}
{
  // 멀리 뛰면(되살아남) 옮겨 가지 않고 바로 선다.
  const m = M.create();
  M.sync(m, [{ id: 0, kind: 'mage', x: 50, y: 70 }], 0);
  M.sync(m, [{ id: 0, kind: 'mage', x: 44, y: 46 }], 100);
  const p = M.pos(m, 0, 101);
  check('순간이동', near(p.x, 44) && near(p.y, 46) && p.hop === 0);
}
{
  // 걷다가 또 걸으면 지금 보이는 자리에서 이어 간다(뒤로 튀지 않음).
  const m = M.create();
  M.sync(m, [{ id: 1, kind: 'slime', x: 0, y: 0 }], 0);
  M.sync(m, [{ id: 1, kind: 'slime', x: 1, y: 0 }], 100);
  const before = M.pos(m, 1, 150).x;
  M.sync(m, [{ id: 1, kind: 'slime', x: 2, y: 0 }], 150);
  check('이어 걷기', near(M.pos(m, 1, 150).x, before));
}
{
  // 여러 칸 이동은 지나온 길을 한 칸씩 걷는다. 규칙은 이미 도착해 있어도 sync가 끊지 않는다.
  const m = M.create();
  M.sync(m, [{ id: 0, kind: 'warrior', x: 0, y: 0 }], 0);
  M.walk(m, 0, [{ x: 1, y: 0 }, { x: 2, y: 1 }, { x: 3, y: 1 }], 100);
  M.sync(m, [{ id: 0, kind: 'warrior', x: 3, y: 1 }], 101);
  const a = M.pos(m, 0, 100 + M.STEP_MS * 1.5);
  check('길을 따라감', near(a.x, 1.5) && near(a.y, 0.5) && a.hop > 0);
  const b = M.pos(m, 0, 100 + M.STEP_MS * 3 + 1);
  check('도착', near(b.x, 3) && near(b.y, 1) && b.hop === 0);
}
{
  // 찌르기는 대상 쪽으로 뻗었다 돌아온다. 맞은 쪽은 닿는 순간부터 깜빡인다.
  const m = M.create();
  M.sync(m, [{ id: 0, kind: 'warrior', x: 5, y: 5 }, { id: 3, kind: 'slime', x: 6, y: 5 }], 0);
  const land = M.attack(m, 0, 6, 5, 'melee', 'slash', 1000);
  M.hurt(m, 3, 1000, land);
  check('뻗음', M.pose(m, 0, 1000 + land).x > 5.2);
  check('돌아옴', near(M.pose(m, 0, 1000 + M.LUNGE_MS + 5).x, 5));
  check('닿기 전엔 안 깜빡임', !M.pose(m, 3, 1000 + land - 10).blink && M.pose(m, 3, 1000 + land + 1).blink);
}
{
  // 원거리는 탄이 날아가고, 회오리는 한 번만 돈다(맞은 적이 여럿이어도).
  const m = M.create();
  M.sync(m, [{ id: 0, kind: 'mage', x: 0, y: 0 }], 0);
  const land = M.attack(m, 0, 4, 0, 'ranged', 'fireball', 100);
  check('탄 도착 시간', land === M.SHOT_MS);
  const s = M.shots(m, 100 + M.SHOT_MS / 2);
  check('탄이 가운데쯤', s.length === 1 && s[0].x > 1 && s[0].x < 3);
  check('탄이 사라짐', M.shots(m, 100 + M.SHOT_MS + 1).length === 0);
  M.sync(m, [{ id: 0, kind: 'warrior', x: 0, y: 0 }], 1000);
  const a = M.attack(m, 0, 1, 0, 'area', 'whirl', 1000);
  const b = M.attack(m, 0, -1, 0, 'area', 'whirl', 1001);
  check('회오리는 한 번', a === b && M.pose(m, 0, 1100).rot !== 0);
}
{
  // 쓰러진 적은 잠시 남아 흐려진다.
  const m = M.create();
  M.sync(m, [{ id: 7, kind: 'wolf', x: 3, y: 3 }], 0);
  M.die(m, 7, 'wolf', 3, 3, 100, 50);
  check('맞기 전엔 그대로', M.ghosts(m, 120)[0].alpha === 1);
  const g = M.ghosts(m, 150 + M.DIE_MS / 2);
  check('흐려짐', g.length === 1 && g[0].alpha < 1 && g[0].alpha > 0);
  check('사라짐', M.ghosts(m, 150 + M.DIE_MS + 1).length === 0 && !M.pose(m, 7, 200));
}

console.log(`${passed}개 통과, ${failed}개 실패`);
process.exit(failed ? 1 : 0);
