'use strict';

// 실행: node games/tickworld/sim.test.js
const path = require('path');
const D = require('./data.js');
const W = require('./world.js');
const S = require('./sim.js');

let passed = 0;
let failed = 0;

function check(name, ok) {
  if (ok) passed++;
  else { failed++; console.log(`실패: ${name}`); }
}

const chunkFile = (k) => require(path.join(__dirname, 'chunks', `${k}.js`));

// 적 자리를 비운 세계. 싸움 규칙을 볼 때는 저절로 나는 적이 끼어들지 않게 한다.
function quiet() {
  const world = W.create(D.WORLD);
  for (let cy = 0; cy < D.WORLD.rows; cy++) {
    for (let cx = 0; cx < D.WORLD.cols; cx++) W.add(world, Object.assign({}, chunkFile(W.chunkKey(cx, cy)), { spawns: [] }));
  }
  return world;
}

// 둘레 3칸이 모두 풀밭인 자리.
function field(world) {
  for (let y = 60; y < 90; y++) {
    for (let x = 10; x < 90; x++) {
      let ok = true;
      for (let dy = -3; dy <= 3 && ok; dy++) for (let dx = -3; dx <= 3 && ok; dx++) if (W.tile(world, x + dx, y + dy) !== '.') ok = false;
      if (ok) return { x, y };
    }
  }
  throw new Error('풀밭 없음');
}

function setup() {
  const world = quiet();
  const state = S.create(1);
  const f = field(world);
  state.hero.x = f.x; state.hero.y = f.y;
  S.refresh(state, world);
  return { world, state, f };
}

function addMob(state, kind, x, y) {
  const m = { id: state.nextId++, kind, x, y, hx: x, hy: y, spawn: `t:${kind}`, hp: D.MOBS[kind].hp, maxHp: D.MOBS[kind].hp, from: state.tick, ready: state.tick + 999, cast: null, aware: true };
  state.mobs.push(m);
  return m;
}

const run = (state, world, n) => { for (let i = 0; i < n; i++) S.step(state, world); };
const types = (state) => state.events.map((e) => e.type);

{
  check('행동력 비례', S.cost(10, 10) === 10 && S.cost(10, 20) === 5 && S.cost(10, 5) === 20 && S.cost(0, 7) === 0 && S.cost(1, 40) === 1);
}
{
  // 걷기: 한 칸 가면 회복 시간이 지나야 다음 차례. 그사이 입력은 먹지 않는다.
  const { world, state, f } = setup();
  check('첫 차례', S.canAct(state) && S.move(state, world, 1, 0));
  check('한 칸', state.hero.x === f.x + 1 && state.hero.ready === state.tick + 10);
  check('차례 전에는 못 움직임', !S.move(state, world, 1, 0) && state.hero.x === f.x + 1);
  run(state, world, 10);
  check('차례가 다시 옴', S.canAct(state));
  state.chars.warrior.alloc.spd = 10;
  S.move(state, world, 1, 0);
  check('행동력을 올리면 빨라짐', state.hero.ready === state.tick + 5);
}
{
  // SRPG 이동: 이동력만큼의 칸 어디로든 한 번에 가고, 그것으로 차례를 쓴다.
  const { world, state, f } = setup();
  const reach = S.reachable(state, world, state.hero);
  const far = Math.max(...[...reach.values()].map((r) => r.steps));
  check('이동력만큼', far === D.CLASSES.warrior.move && reach.has(W.tileId(world, f.x + 3, f.y + 3)) && !reach.has(W.tileId(world, f.x + 5, f.y)));
  check('제자리는 안 듦', !reach.has(W.tileId(world, f.x, f.y)));
  addMob(state, 'slime', f.x + 1, f.y);
  check('유닛 자리는 못 감', !S.reachable(state, world, state.hero).has(W.tileId(world, f.x + 1, f.y)));
  check('여러 칸을 한 번에', S.moveTo(state, world, f.x - 3, f.y + 2) && state.hero.x === f.x - 3 && state.hero.y === f.y + 2);
  check('이동이 차례를 씀', state.hero.ready === state.tick + D.MOVE && !S.moveTo(state, world, f.x - 3, f.y + 3));
  const walkEv = state.events.find((e) => e.type === 'walk');
  check('지나간 길', walkEv && walkEv.path.length === 3 && walkEv.path[2].x === f.x - 3);
  run(state, world, D.MOVE);
  check('범위 밖은 못 감', !S.moveTo(state, world, f.x + 4, f.y + 2));
}
{
  // 적도 한 차례에 여러 칸 다가온다.
  const { world, state, f } = setup();
  const wolf = addMob(state, 'wolf', f.x, f.y + 3);
  wolf.ready = state.tick;
  run(state, world, 1);
  check('한 번에 붙음', S.cheb(wolf, state.hero) === 1 && state.events.some((e) => e.type === 'walk' && e.unit === wolf.id));
}
{
  // 준비가 긴 공격은 그새 비켜나면 빗나간다. 적의 공격도 마찬가지다.
  const { world, state, f } = setup();
  const slime = addMob(state, 'slime', f.x + 1, f.y);
  slime.ready = state.tick;
  run(state, world, 1);
  check('적이 준비를 시작', slime.cast && slime.cast.skill === 'bite' && slime.cast.at > state.tick);
  S.move(state, world, -1, 0);
  state.events = [];
  run(state, world, slime.cast.at - state.tick);
  check('비켜나면 빗나감', types(state).includes('miss') && state.hero.hp === S.stats(state).maxHp);

  // 이번에는 가만히 맞는다.
  const { world: w2, state: s2, f: f2 } = setup();
  const m2 = addMob(s2, 'slime', f2.x + 1, f2.y);
  m2.ready = s2.tick;
  run(s2, w2, 1 + S.cost(D.SKILLS.bite.pre, D.MOBS.slime.spd));
  check('가만히 있으면 맞음', s2.hero.hp === S.stats(s2).maxHp - D.MOBS.slime.str);
}
{
  // 부딪히면 기본 공격. 잡으면 경험치.
  const { world, state, f } = setup();
  const slime = addMob(state, 'slime', f.x + 1, f.y);
  check('부딪혀 공격', S.move(state, world, 1, 0) && state.hero.cast && state.hero.x === f.x);
  let guard = 0;
  while (state.mobs.includes(slime) && guard++ < 200) {
    run(state, world, 1);
    if (S.canAct(state)) S.move(state, world, 1, 0);
  }
  check('잡음', !state.mobs.includes(slime) && state.chars.warrior.exp === D.MOBS.slime.exp && types(state).includes('kill'));
  check('같은 자리에 다시 나기까지', state.spawnCool[slime.spawn] === state.tick + D.RULES.respawn || state.spawnCool[slime.spawn] > state.tick);
}
{
  // 마법은 준비가 길고 회복이 짧다.
  const { world, state, f } = setup();
  state.active = 'mage';
  state.hero.hp = S.stats(state).maxHp;
  S.refresh(state, world);
  const wolf = addMob(state, 'wolf', f.x + 3, f.y);
  const t0 = state.tick;
  check('범위 안 대상', S.targets(state, world, 'fireball').includes(wolf) && !S.targets(state, world, 'staff').includes(wolf));
  check('화염구', S.useSkill(state, world, 'fireball', wolf.id));
  const spd = D.CLASSES.mage.spd;
  check('준비와 회복', state.hero.cast.at === t0 + S.cost(16, spd) && state.hero.ready === t0 + S.cost(16, spd) + S.cost(5, spd));
  check('남의 기술은 못 씀', !S.useSkill(state, world, 'smash', wolf.id));
  run(state, world, S.cost(16, spd));
  check('맞음', wolf.hp === D.MOBS.wolf.hp - (Math.round(D.CLASSES.mage.str * 2.6) - D.MOBS.wolf.def));
  // 얼리기는 대상의 다음 차례를 미룬다.
  run(state, world, 20);
  wolf.ready = state.tick + 3; wolf.cast = null;
  const before = wolf.ready;
  S.useSkill(state, world, 'frost', wolf.id);
  run(state, world, S.cost(9, spd));
  check('얼리기', !state.mobs.includes(wolf) || wolf.ready >= before + D.SKILLS.frost.freeze);
}
{
  // 회오리는 둘레를 모두 친다.
  const { world, state, f } = setup();
  const a = addMob(state, 'slime', f.x + 1, f.y + 1);
  const b = addMob(state, 'slime', f.x - 1, f.y);
  const c = addMob(state, 'slime', f.x + 2, f.y);
  S.useSkill(state, world, 'whirl');
  run(state, world, S.cost(6, 10));
  check('둘레만', a.hp < a.maxHp && b.hp < b.maxHp && c.hp === c.maxHp);
}
{
  // 안전지대: 적은 들어오지 못하고, 그 안의 사람을 치지 못한다.
  const world = quiet();
  const state = S.create(1);
  const v = D.VILLAGES[0];
  const gate = { x: Math.round((v.x0 + v.x1) / 2), y: v.y1 };
  check('문은 안전지대', W.safe(world, gate.x, gate.y));
  state.hero.x = gate.x; state.hero.y = gate.y - 1;
  S.refresh(state, world);
  const wolf = addMob(state, 'wolf', gate.x, gate.y + 1);
  wolf.ready = state.tick;
  run(state, world, 30);
  check('안 들어옴', !W.safe(world, wolf.x, wolf.y));
  check('안에서는 안 맞음', state.hero.hp === S.stats(state).maxHp);
}
{
  // 쓰러지면 마지막 마을에서 깨어나고 경험치를 반 잃는다.
  const { world, state, f } = setup();
  state.chars.warrior.exp = 9;
  state.hero.hp = 1;
  const wolf = addMob(state, 'wolf', f.x + 1, f.y);
  wolf.ready = state.tick;
  run(state, world, 1 + S.cost(D.SKILLS.fang.pre, D.MOBS.wolf.spd));
  const v = D.VILLAGES[0];
  check('되살아남', state.hero.x === v.respawn.x && state.hero.y === v.respawn.y && state.hero.hp === S.stats(state).maxHp);
  check('경험치를 잃음', state.chars.warrior.exp === 5 && state.events.some((e) => e.type === 'death' && e.lost === 4));
  check('적이 잊음', !wolf.aware);
}
{
  // 오르면 능력치 점수. 체력에 쓰면 그만큼 늘어난다.
  const state = S.create(1);
  S.gainExp(state, D.GROWTH.need(1) + 1);
  const c = state.chars.warrior;
  check('레벨', c.lv === 2 && c.exp === 1 && c.points === D.GROWTH.pointsPerLevel);
  const max = S.stats(state).maxHp;
  check('점수 쓰기', S.allocate(state, 'hp') && S.stats(state).maxHp === max + D.GROWTH.hpPerPoint && c.points === D.GROWTH.pointsPerLevel - 1);
  check('없는 능력치', !S.allocate(state, 'luck'));
}
{
  // 타임라인에는 시야 안의 것만 오른다.
  const { world, state, f } = setup();
  const near = addMob(state, 'slime', f.x + 2, f.y);
  const far = addMob(state, 'slime', f.x + 30, f.y);
  near.ready = state.tick + 4; far.ready = state.tick + 3;
  near.cast = { skill: 'bite', target: 0, at: state.tick + 2, from: state.tick };
  const tl = S.timeline(state, world, 60);
  check('보이는 적만', tl.some((e) => e.id === near.id) && !tl.some((e) => e.id === far.id));
  check('준비 중인 기술', tl.some((e) => e.id === near.id && e.type === 'cast' && e.at === state.tick + 2));
  check('내 차례', tl.some((e) => e.id === 0 && e.type === 'ready'));
}
{
  // 여관: 쉬기와 캐릭터 바꾸기는 여관 문에서만.
  const world = quiet();
  const state = S.create(1);
  const v = D.VILLAGES[0];
  check('문 밖에서는 못 바꿈', !S.switchTo(state, world, 'mage') && !S.rest(state));
  state.hero.x = v.inn.x; state.hero.y = v.inn.y;
  state.hero.hp = 3;
  check('쉬기', S.rest(state) && state.hero.hp === S.stats(state).maxHp);
  check('바꾸기', S.switchTo(state, world, 'mage') && state.active === 'mage' && state.hero.hp === D.CLASSES.mage.hp);
  check('시야도 바뀜', S.stats(state).sight === D.CLASSES.mage.sight);
}
{
  // 적은 들고 있는 청크에서만 산다.
  const world = W.create(D.WORLD);
  const state = S.create(3);
  W.add(world, chunkFile('0_0'));
  S.syncSpawns(state, world);
  const n = chunkFile('0_0').spawns.length;
  check('청크의 적', state.mobs.length === n && state.mobs.every((m) => m.spawn.startsWith('0_0:')));
  W.add(world, chunkFile('1_0'));
  S.syncSpawns(state, world);
  check('청크를 더 받음', state.mobs.length === n + chunkFile('1_0').spawns.length);
  W.prune(world, 50, 5, 3);
  S.syncSpawns(state, world);
  check('내보내면 사라짐', state.mobs.every((m) => m.spawn.startsWith('1_0:')));
}
{
  // 저장: 캐릭터, 자리, 가 본 곳.
  const { world, state, f } = setup();
  S.gainExp(state, 20);
  const back = S.adopt(JSON.parse(JSON.stringify(S.serialize(state))));
  check('되읽기', back.chars.warrior.lv === state.chars.warrior.lv && back.hero.x === f.x && back.hero.y === f.y);
  check('가 본 곳', S.wasSeen(back, world, f.x + 1, f.y) && !S.wasSeen(back, world, 3, 3));
  check('망가진 저장본', S.adopt(null) === null && S.adopt({ v: 1, chars: {}, active: 'nope' }) === null);
}
{
  // 오래 돌려도 깨지지 않는다: 실제 적 자리로 마을 밖에 세워 두고 흘린다.
  const world = W.create(D.WORLD);
  for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) W.add(world, chunkFile(W.chunkKey(cx, cy)));
  const state = S.create(9);
  S.refresh(state, world);
  S.syncSpawns(state, world);
  const t0 = Date.now();
  let safeHits = 0;
  for (let i = 0; i < 3000; i++) {
    S.step(state, world);
    for (const m of state.mobs) if (W.safe(world, m.x, m.y)) safeHits++;
    state.events = [];
  }
  check('적은 마을에 안 들어옴', safeHits === 0);
  check('3000틱이 빠름', Date.now() - t0 < 2000);
}

console.log(`${passed}개 통과, ${failed}개 실패`);
process.exit(failed ? 1 : 0);
