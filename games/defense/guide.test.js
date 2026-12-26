'use strict';

// 실행: node games/defense/guide.test.js
const D = require('./data.js');
const R = require('./rules.js');
const T = require('./meta.js');
const Guide = require('./guide.js');

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) passed++;
  else { failed++; console.log(`실패: ${name}\n  결과 ${a}\n  기대 ${e}`); }
}

const first = () => {
  const save = T.blank();
  return R.createRun(1, { mods: T.modsOf(save), roster: T.rosterOf(save) });
};
const hire = (run) => {
  const at = Guide.spot(run, D.STARTER);
  R.place(run, D.STARTER, at.x, at.y);
};

const run = first();
check('처음에는 세우라고 한다', Guide.stepOf(run), 'place');
check('세울 때까지 시간을 멈춘다', Guide.holds('place'), true);
const at = Guide.spot(run, D.STARTER);
check('짚은 칸에는 세울 수 있다', R.canPlace(run, D.STARTER, at.x, at.y), null);
hire(run);
check('골드가 남으면 더 세우라고 한다', Guide.stepOf(run), 'more');
hire(run);
check('더 못 세우면 보내라고 한다', Guide.stepOf(run), 'send');
check('보낼 때까지 시간을 멈춘다', Guide.holds('send'), true);
R.startWave(run);
check('보낸 뒤에는 시간이 흐른다', Guide.holds(Guide.stepOf(run)), false);
run.gold = 0;
check('올릴 골드가 없으면 지켜보게 한다', Guide.stepOf(run), 'watch');
run.gold = 999;
check('올릴 수 있으면 올리라고 한다', Guide.stepOf(run), 'raise');
run.stats.upgrades = 1;
check('한 번 올리면 끝난다', Guide.stepOf(run), null);

const broke = first();
broke.gold = 0;
check('아무도 없고 골드도 없으면 갇히지 않고 보내게 한다', Guide.stepOf(broke), 'send');

const late = first();
late.wave = Guide.LAST_WAVE + 1;
check('끝내 안 올려도 안내는 끝난다', Guide.stepOf(late), null);

// 안내를 그대로 따른 사람이 첫 판에서 지면 안내가 틀린 것이다.
const told = first();
while (Guide.holds(Guide.stepOf(told)) && Guide.stepOf(told) !== 'send') hire(told);
R.startWave(told);
for (let i = 0; i < 60 * 600 && !told.over; i++) {
  R.step(told, 1 / 60);
  const up = told.units.find((u) => Guide.canRaise(told, u));
  if (up) R.upgrade(told, up.id);
}
check('안내대로 세우고 올리면 첫 판을 깬다', told.over, 'won');
console.log(`  첫 판: 목숨 ${told.lives}, ${Math.round(told.time)}초`);

check('새로 온 사람은 안내를 받는다', T.blank().guided, false);
check('안내가 생기기 전부터 하던 사람은 받지 않는다', T.patch({ best: 0, gems: 5 }).guided, true);
check('안내 도중에 나갔다 오면 다시 받는다', T.patch({ guided: false }).guided, false);

console.log(`${passed}개 통과, ${failed}개 실패`);
if (failed) process.exit(1);
