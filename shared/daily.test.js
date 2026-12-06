'use strict';

// 실행: node shared/daily.test.js
const D = require('./daily.js');

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    passed++;
  } else {
    failed++;
    console.log(`실패: ${name}\n  결과 ${a}\n  기대 ${e}`);
  }
}

// --- 날짜 ---

check('날짜 열쇠', D.dateKey(new Date(2026, 0, 5)), '2026-01-05');
check('해 넘김', D.shiftKey('2026-12-31', 1), '2027-01-01');
check('윤년', D.shiftKey('2028-03-01', -1), '2028-02-29');
check('달 넘김 거꾸로', D.shiftKey('2026-10-01', -1), '2026-09-30');

// --- 미션 표 ---

const games = [...new Set(D.MISSIONS.map((m) => m.game))];
check('게임 수가 하루 미션 수 이상', games.length >= D.PER_DAY, true);
// 어려움 자리부터 채우므로, tier마다 그 자리를 받을 게임이 하루 미션 수만큼은 있어야
// 어느 날에도 셋이 다른 게임으로 찬다.
for (let tier = 1; tier <= D.PER_DAY; tier++) {
  const live = new Set(D.MISSIONS.filter((m) => !m.retired && m.tier === tier).map((m) => m.game));
  check(`tier ${tier}을 든 게임 수`, live.size >= D.PER_DAY, true);
}
{
  // 사전을 브라우저 없이 읽는다. 없는 문구 열쇠나 빈 틀 값이 있으면 화면에 열쇠가 그대로 나온다.
  global.localStorage = { getItem: () => null, setItem() {} };
  global.document = { documentElement: {}, querySelectorAll: () => [], dispatchEvent() {} };
  global.CustomEvent = class {};
  global.window = global;
  require('./i18n.js');
  require('./strings.js');
  // 빠진 언어는 영어로 내려 보이므로, 영어가 아닌데 영어와 같으면 빠진 것으로 본다.
  const english = {};
  SharedI18n.set('en');
  for (const m of D.MISSIONS) english[m.id] = SharedI18n.t('daily.' + (m.text || m.id), m.vars);
  for (const { code } of SharedI18n.LANGS) {
    SharedI18n.set(code);
    for (const m of D.MISSIONS) {
      const text = SharedI18n.t('daily.' + (m.text || m.id), m.vars);
      check(`${code} ${m.id} 문구`, typeof text === 'string' && !/\{\w+\}/.test(text)
        && (code === 'en' || text !== english[m.id]), true);
    }
  }
}
check('id 중복 없음', new Set(D.MISSIONS.map((m) => m.id)).size, D.MISSIONS.length);

// --- 고르기 ---

check('같은 날은 같은 셋', D.pick('2026-09-23'), D.pick('2026-09-23'));
let key = '2026-01-01';
let differ = 0;
let prev = null;
for (let i = 0; i < 365; i++) {
  const q = D.pick(key);
  const ms = q.map(D.mission);
  if (ms.some((m) => !m)) check(`${key} 없는 미션`, q, 'ok');
  check(`${key} 게임이 서로 다름`, new Set(ms.map((m) => m.game)).size, D.PER_DAY);
  check(`${key} tier 1·2·3`, ms.map((m) => m.tier), [1, 2, 3]);
  check(`${key} 은퇴한 미션 없음`, ms.some((m) => m.retired), false);
  if (prev && JSON.stringify(prev) !== JSON.stringify(q)) differ++;
  prev = q;
  key = D.shiftKey(key, 1);
}
check('날마다 대체로 바뀐다', differ > 300, true);

// --- 달성 ---

{
  const state = D.create();
  const today = '2026-09-23';
  const entry = D.day(state, today);
  // 셋을 사람 손으로 박아 판정만 본다.
  entry.q = ['sudoku.hard', 'queens.clean', 'nonogram.any'];

  check('다른 게임은 무시', D.report(state, today, 'tango', { size: 8, time: 10, hints: 0 }), []);
  check('조건 미달', D.report(state, today, 'sudoku', { level: 'medium', time: 100 }), []);
  check('달성', D.report(state, today, 'sudoku', { level: 'hard', time: 900 }), ['sudoku.hard']);
  check('두 번 세지 않음', D.report(state, today, 'sudoku', { level: 'hard', time: 900 }), []);
  check('힌트 쓰면 미달', D.report(state, today, 'queens', { size: 9, time: 50, hints: 1 }), []);
  check('5×5는 안 침', D.report(state, today, 'nonogram', { size: 5, time: 10, hints: 0 }), []);
  check('아직 미완', D.isComplete(state.days[today]), false);
  D.report(state, today, 'queens', { size: 7, time: 300, hints: 0 });
  D.report(state, today, 'nonogram', { size: 10, time: 300, hints: 1 });
  check('셋 다 완료', D.isComplete(state.days[today]), true);
}

check('처음 본 날의 셋을 지킨다', (() => {
  const state = D.create();
  state.days['2026-09-23'] = { q: ['a', 'b', 'c'], done: [] };
  return D.day(state, '2026-09-23').q;
})(), ['a', 'b', 'c']);

// --- 연속 기록 ---

function full(q = ['x', 'y', 'z']) {
  return { q, done: q.slice() };
}

{
  const state = D.create();
  state.days['2026-09-20'] = full();
  state.days['2026-09-21'] = full();
  state.days['2026-09-22'] = full();
  state.days['2026-09-23'] = { q: ['x', 'y', 'z'], done: ['x'] };
  check('오늘 미완이어도 어제까지 이어진다', D.streak(state, '2026-09-23'), 3);
  state.days['2026-09-23'] = full();
  check('오늘 완료면 오늘까지', D.streak(state, '2026-09-23'), 4);
  check('하루 비면 끊긴다', D.streak(state, '2026-09-25'), 0);
  state.days['2026-09-10'] = full();
  state.days['2026-09-11'] = full();
  check('최고 연속', D.bestStreak(state), 4);
  check('달을 넘어 이어진다', (() => {
    const s = D.create();
    s.days['2026-08-31'] = full();
    s.days['2026-09-01'] = full();
    return D.streak(s, '2026-09-01');
  })(), 2);
}

console.log(`통과 ${passed}, 실패 ${failed}`);
if (failed) process.exit(1);
