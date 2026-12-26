'use strict';

// 원정 단계의 자료와 열림·별·저장본, 추천 파티.
const D = require('./data.js');
const X = require('./expedition.js');
const O = require('./omens.js');
const P = require('./progress.js');
const Q = require('./quests.js');
const R = require('./roster.js');
const Hire = require('./hire.js');

let pass = 0; let fail = 0;
function check(name, got, want) {
  const a = JSON.stringify(got); const b = JSON.stringify(want);
  if (a === b) { pass++; return; }
  fail++;
  console.log(`실패: ${name}\n  결과 ${a}\n  기대 ${b}`);
}

check('스무 단계', X.STAGES.length, 20);
check('적정 레벨이 뒤로 갈수록 내려가지 않는다',
  X.STAGES.every((s, i) => !i || s.level >= X.STAGES[i - 1].level), true);
for (const stage of X.STAGES) {
  check(`${stage.id}: 적과 수가 자료에 있다`, stage.waves.every((w) => w.length && w.length <= 5 && w.every((id) => D.ENEMIES[id]))
    && stage.omens.every((id) => O.BY_ID[id]), true);
  const boss = stage.waves.some((w) => w.some((id) => D.rankOf(D.ENEMIES[id]).id === 'boss'));
  check(`${stage.id}: 우두머리는 다섯째에만`, boss, stage.boss);
}
check('지역마다 새 수가 하나씩', X.PLAN.map((part) => X.STAGES.find((s) => s.region === part.region).fresh.length), [1, 1, 1, 1]);

// --- 열림과 별 ------------------------------------------------------------
{
  const exp = X.create();
  const [first, second] = X.STAGES;
  check('처음에는 하나만 열려 있다', X.STAGES.filter((s) => X.isOpen(exp, s)).length, 1);
  check('지면 안 열린다', X.record(exp, first, { won: false, downs: 5, landed: 3, answered: 3 }).opened, false);
  check('깨면 다음이 열린다', [X.record(exp, first, { won: true, downs: 2, landed: 5, answered: 1 }).opened, X.isOpen(exp, second)], [true, true]);
  check('별은 하나', X.starsOf(exp, first), 1);
  X.record(exp, first, { won: true, downs: 0, landed: 5, answered: 3 });
  check('다시 깨면 별이 는다', X.starsOf(exp, first), 3);
  X.record(exp, first, { won: true, downs: 1, landed: 5, answered: 0 });
  check('못해도 줄지 않는다', X.starsOf(exp, first), 3);
  check('다시 깨도 더 열리지 않는다', exp.open, 2);
  check('다음 할 단계', X.current(exp).id, second.id);

  const again = X.questOf(first, exp);
  const fresh = X.questOf(first, X.create());
  check('처음 깨는 값이 더 크다', fresh.guildReward.gold > again.guildReward.gold && fresh.guildReward.exp > again.guildReward.exp, true);

  const end = X.create(); end.open = X.STAGES.length;
  check('마지막을 깨면 끝난다', X.record(end, X.STAGES[19], { won: true, downs: 0, landed: 1, answered: 1 }).finished, true);
  check('끝난 것을 안다', X.done(end), true);
}

// --- 저장본 ---------------------------------------------------------------
{
  const store = {};
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const p = P.create();
  p.expedition.open = 7; p.expedition.stars['1-1'] = 2; p.lastParty = ['가온', '시온'];
  P.save(p);
  const back = P.load();
  check('원정이 이어진다', [back.expedition.open, back.expedition.stars, back.lastParty], [7, { '1-1': 2 }, ['가온', '시온']]);

  // **재설계 전의 저장본.** 원정과 보호막이 없다. 버리지 않고 그대로 이어야 한다.
  const old = P.create();
  delete old.expedition; delete old.lastParty;
  old.charLevel = 9; old.gold = 777; old.learned = { touch: 2, quick: 1 }; old.skills = ['touch', 'quick'];
  old.jobs.priest.level = 6;
  P.save(old);
  const kept = P.load();
  check('레벨과 골드가 남는다', [kept.charLevel, kept.gold, kept.learned.touch], [9, 777, 2]);
  check('보호막을 쥐여 준다', [kept.learned.ward, kept.skills], [1, ['touch', 'quick', 'ward']]);
  check('레벨만큼 원정이 열려 있다', kept.expedition.open, X.STAGES.filter((s) => s.level < 9).length);
  check('별은 없다', X.total(kept.expedition), 0);

  old.expedition = { open: 999, stars: { '1-1': 99, 'x': 3, '4-5': -2 } };
  P.save(old);
  check('손댄 값은 자른다', P.load().expedition, { open: 20, stars: { '1-1': 3 } });
  delete global.localStorage;
}

// --- 추천 파티 -------------------------------------------------------------
for (let seed = 1; seed <= 40; seed++) {
  const quest = X.questOf(X.STAGES[0], X.create());
  const pool = Q.companionsFor(quest, R.create(seed), seed);
  const deals = Hire.contractsFor(pool, quest, { rep: 0, method: 'job' });
  const opts = { quest, gold: 0, jobOf: R.jobOf, powerOf: R.powerOf };
  const team = Hire.suggest(pool, deals, opts);
  const front = !pool.some((m) => R.jobOf(m) === 'tank') || team.some((m) => R.jobOf(m) === 'tank');
  const pay = Hire.canAfford(0, quest, team.map((m) => deals.find((d) => d.name === m.name)), {}).ok;
  if (!front || !pay || team.length < 3 || new Set(team).size !== team.length) {
    check(`씨앗 ${seed}: 빈손으로도 앞줄이 선 파티가 나온다`, [front, pay, team.length], [true, true, 4]);
  } else pass++;
  const last = pool.slice(-2).map((m) => m.name);
  const kept = Hire.suggest(pool, deals, Object.assign({ last }, opts, { gold: 9999 }));
  if (!last.every((name) => kept.some((m) => m.name === name))) check(`씨앗 ${seed}: 지난번 동료가 먼저`, false, true);
  else pass++;
}

console.log(`${pass}개 통과, ${fail}개 실패`);
process.exit(fail ? 1 : 0);
