'use strict';

// 적의 수(예고)와 그 답, 예약, 그리고 "무엇을 골랐는가가 승패를 가르는가".
const D = require('./data.js');
const L = require('./logic.js');
const O = require('./omens.js');
const AI = require('./ai.js');
const Q = require('./quests.js');
const R = require('./roster.js');

let pass = 0; let fail = 0;
function check(name, got, want) {
  const a = JSON.stringify(got); const b = JSON.stringify(want);
  if (a === b) { pass++; return; }
  fail++;
  console.log(`실패: ${name}\n  결과 ${a}\n  기대 ${b}`);
}

const PARTY = [{ defId: 'guard' }, { defId: 'priest' }].filter((m) => D.COMPANIONS[m.defId]);
const party = PARTY.length ? PARTY : Object.keys(D.COMPANIONS).slice(0, 3).map((defId) => ({ defId, level: 5 }));
const make = (omens, over) => L.createBattle(Object.assign({
  quest: { id: 't', level: 5, region: 'mine', omens, waves: [['orc', 'scout']], guildReward: { gold: 1, exp: 1 } },
  party, skills: ['touch', 'ward', 'ripple', 'dispel', 'regen'], heroLevel: 5, seed: 7,
}, over));
// 수 하나를 바로 떨어뜨린다. 적은 치워 평타가 섞이지 않게 한다.
function land(state, id, target) {
  const unit = state.units.find((u) => u.side === 'enemy');
  L.startOmen(state, { unit, def: O.BY_ID[id], targetUid: target ? target.uid : null });
  unit.cast.endsAt = state.t;
  L.tickCast(state, unit);
}
const mateOf = (state) => AI.alive(state, 'ally').find((u) => u.uid !== L.HERO_UID);
const near = (state) => { for (const u of AI.alive(state, 'ally')) { u.x = 30; u.y = 30; u.dodge = 0; } };

// --- 자료 ---------------------------------------------------------------
for (const [id, region] of Object.entries(D.REGIONS)) {
  check(`${id}: 오는 수가 있다`, region.omens.length > 0 && region.omens.every((o) => O.BY_ID[o]), true);
}
for (const id of Object.keys(O.BY_ID)) {
  const mine = D.heroSkillsOf('priest').filter((def) => O.answers(id, def));
  check(`${id}: 사제에게 답이 있다`, mine.length > 0, true);
}
// 상위 계열은 아래 계열을 거쳐야 앉으므로 그때 배운 것까지 제 손으로 친다. 보호막은 누구나 안다.
for (const job of Object.keys(D.HERO_JOBS)) {
  const line = [job, ...Object.keys((D.HERO_JOBS[job].need || {}).jobLevel || {})];
  for (const id of Object.keys(O.BY_ID)) {
    const mine = line.flatMap((one) => D.heroSkillsOf(one)).concat(D.PLAYER_SKILLS.ward);
    check(`${job}: ${id}의 답이 있다`, mine.some((def) => O.answers(id, def)), true);
  }
}
check('손길은 어느 수의 답도 아니다',
  Object.keys(O.BY_ID).some((id) => O.answers(id, D.PLAYER_SKILLS.touch)), false);

// --- 수가 없는 판 --------------------------------------------------------
check('수를 적지 않은 판은 시계가 없다', make(undefined).omens, null);

// --- 일격과 보호막 -------------------------------------------------------
{
  const state = make(['smash']); near(state);
  const mate = mateOf(state);
  const before = mate.hp;
  land(state, 'smash', mate);
  check('일격은 최대 체력의 비율로 친다', Math.abs((before - mate.hp) - mate.maxHp * O.BY_ID.smash.pct) <= 1, true);

  const safe = make(['smash']); near(safe);
  const kept = mateOf(safe);
  L.hero(safe).mp = 200;
  const mp = 200;
  check('보호막을 건다', L.castSkill(safe, 'ward', { uid: kept.uid }).ok, true);
  const shield = kept.ward.left;
  const spent = mp - L.hero(safe).mp;
  land(safe, 'smash', kept);
  check('보호막이 먼저 깎인다', Math.abs((kept.maxHp - kept.hp) - (kept.maxHp * O.BY_ID.smash.pct - shield)) <= 1, true);
  check('막은 몫은 회복으로 센다', safe.stats.healed, shield);
  check('맞는 답으로 친다', safe.omens.stats.answered, 1);
  check('마나를 돌려받는다', L.hero(safe).mp, mp - spent + Math.round(L.hero(safe).maxMp * L.ANSWER_MANA));
  check('다 쓴 보호막은 사라진다', kept.ward, null);
}

// --- 파동 ----------------------------------------------------------------
{
  const state = make(['shock']); near(state);
  land(state, 'shock', null);
  check('모두가 맞는다', AI.alive(state, 'ally').every((u) => u.hp < u.maxHp), true);
  L.castSkill(state, 'touch', { uid: mateOf(state).uid });
  L.hero(state).cast = null;
  check('한 명만 채우는 것은 답이 아니다', state.omens.stats.answered, 0);
  L.castSkill(state, 'ripple', { uid: L.HERO_UID });
  const hero = L.hero(state); hero.cast.endsAt = state.t;
  L.tickCast(state, hero);
  check('여럿을 함께 채우면 답이다', state.omens.stats.answered, 1);
}

// --- 맹독 ----------------------------------------------------------------
{
  const state = make(['bane']); near(state);
  const mate = mateOf(state);
  land(state, 'bane', mate);
  check('맹독이 붙는다', state.dots.some((dot) => dot.omen === 'bane' && dot.targetUid === mate.uid), true);
  L.castSkill(state, 'dispel', { uid: mate.uid });
  check('해독이 걷어낸다', state.dots.some((dot) => dot.omen === 'bane'), false);
  check('걷어낸 것이 답이다', state.omens.stats.answered, 1);
}

// --- 표적 ----------------------------------------------------------------
{
  const state = make(['hunt']); near(state);
  const mate = mateOf(state);
  land(state, 'hunt', mate);
  check('적 전부가 한 명을 본다', AI.alive(state, 'enemy').every((u) => u.tauntUid === mate.uid), true);
  L.castSkill(state, 'regen', { uid: mate.uid });
  check('지속 회복이 답이다', state.omens.stats.answered, 1);
}

// --- 얹힌 답 --------------------------------------------------------------
for (const id of ['refrain', 'holyShield', 'blessing', 'dispel', 'purify']) {
  const state = make(['bane'], { skills: [id] }); near(state);
  const mate = mateOf(state);
  land(state, 'bane', mate);
  L.castSkill(state, id, { uid: mate.uid });
  const cast = L.hero(state).cast;
  if (cast) { cast.endsAt = state.t; L.tickCast(state, L.hero(state)); }
  check(`${id}: 맹독을 걷어낸다`, [state.dots.some((dot) => dot.omen === 'bane'), state.omens.stats.answered], [false, 1]);
}

// --- 못 버틴 수 ----------------------------------------------------------
{
  const state = make(['smash']); near(state);
  const mate = mateOf(state);
  mate.hp = 10;
  land(state, 'smash', mate);
  O.settle(state, true);
  check('쓰러지면 버틴 것이 아니다', [mate.dead, state.omens.stats.landed, state.omens.stats.held], [true, 1, 0]);
}

// --- 예약 ----------------------------------------------------------------
{
  const state = make(undefined); near(state);
  const mate = mateOf(state);
  mate.hp = 100;
  check('외우기 시작한다', L.order(state, 'touch', { uid: mate.uid }).casting > 0, true);
  const next = L.order(state, 'ward', { uid: mate.uid });
  check('외우는 중에 누른 것은 맡아 둔다', [next.ok, next.queued, state.queued.skillId], [true, true, 'ward']);
  L.hero(state).cast.endsAt = state.t;
  for (let i = 0; i < 3; i++) L.step(state, L.TICK);
  check('끝나면 이어서 나간다', [Boolean(mate.ward), state.queued], [true, null]);
  const far = L.order(state, 'ward', { uid: mate.uid });
  check('쿨타임이 한참 남았으면 맡지 않는다', [far.ok, far.reason], [false, 'hl.why.cooldown']);
}

// --- 그만두기 ------------------------------------------------------------
{
  const state = make(['smash']);
  L.giveUp(state);
  check('그만두면 진 판이다', [state.status, L.lossCauses(state)], ['lost', []]);
}

// --- 고른 것이 승패를 가른다 ----------------------------------------------
//
// **이 파일이 지키는 것은 여기다.** 재설계 전에는 치유의 손길 하나만 가장 다친 동료에게
// 눌러도 다섯 스킬을 다 쓴 자동 힐러와 승률이 같았다(Lv 8 50%·55%, Lv 10 45%·45%). 스킬을
// 늘려도 판단이 늘지 않았다는 뜻이라, 두 손의 차이가 다시 붙으면 여기서 걸린다.
{
  const heroAt = (level) => {
    const each = Math.floor((level - 1) * D.ATTR.pointsPerLevel / 4);
    return { attrs: D.attrsAt(D.HERO, level, { str: each, agi: each, int: each, vit: each }), armor: D.HERO.armor };
  };
  const act = (state, wise) => {
    const hero = L.hero(state);
    if (hero.dead) return;
    if (hero.hp / hero.maxHp <= 0.4 && state.potions.health > 0) L.usePotion(state, 'health');
    if (hero.mp < 30 && state.potions.mana > 0) L.usePotion(state, 'mana');
    if (hero.cast) return;
    const go = (id, u) => L.castSkill(state, id, { uid: u.uid }).ok;
    const allies = AI.alive(state, 'ally');
    if (wise) {
      const foe = state.units.find((u) => !u.dead && u.cast && u.cast.omen);
      const at = foe && state.t - foe.cast.startedAt >= 0.7 && AI.byUid(state, foe.cast.targetUid);
      if (at && ['smash', 'hunt'].includes(foe.cast.omen) && !at.ward && go('ward', at)) return;
      for (const dot of state.dots) if (dot.omen === 'bane' && go('dispel', AI.byUid(state, dot.targetUid))) return;
      const low = allies.filter((u) => u.hp / u.maxHp < 0.75).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      if (low.length >= 3 && go('ripple', low[0])) return;
    }
    const worst = allies.filter((u) => u.maxHp - u.hp >= 60).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (worst) go('touch', worst);
  };
  const play = (level, seed, hand) => {
    const quest = Q.generate(level, seed).sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level))[0];
    const roster = R.create(seed);
    const pool = Q.companionsFor(quest, roster, seed);
    const team = [];
    for (const job of ['tank', 'healer', 'dealer', 'dealer']) {
      const found = pool.find((m) => R.jobOf(m) === job && !team.includes(m));
      if (found) team.push(found);
    }
    for (const m of team) m.level = level;
    const state = L.createBattle({ quest, party: team.map(R.toParty), skills: ['touch', 'ward', 'ripple', 'dispel', 'regen'],
      heroStats: heroAt(level), heroLevel: level, potions: { mana: 3, health: 1 }, seed });
    for (let i = 1; state.status === 'fighting' && state.t < 300; i++) {
      L.step(state, L.TICK);
      if (hand && i % 6 === 0) act(state, hand === 'wise');
      L.drainEvents(state);
    }
    return state.status === 'won';
  };
  const seeds = Array.from({ length: 24 }, (_, i) => (i + 1) * 11);
  const rate = (level, hand) => seeds.filter((seed) => play(level, seed, hand)).length / seeds.length;
  for (const level of [2, 3]) check(`Lv${level}: 손을 놓으면 거의 못 깬다`, rate(level, null) <= 0.35, true);
  for (const level of [5, 10]) {
    const [none, one, wise] = [rate(level, null), rate(level, 'one'), rate(level, 'wise')];
    console.log(`  Lv${level} 손 놓기 ${Math.round(none * 100)}% · 손길 하나 ${Math.round(one * 100)}% · 답 고르기 ${Math.round(wise * 100)}%`);
    check(`Lv${level}: 손을 놓으면 거의 못 깬다`, none <= 0.25, true);
    check(`Lv${level}: 답을 고르면 대체로 깬다`, wise >= 0.55, true);
    check(`Lv${level}: 손길 하나보다 뚜렷이 낫다`, wise - one >= 0.12, true);
  }
}

console.log(`${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
