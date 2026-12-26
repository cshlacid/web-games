'use strict';

// node games/eyesbelow/guide.test.js
const assert = require('assert');
const R = require('./rules.js');
const S = require('./solver.js');
const G = require('./guide.js');
const { FLOORS } = require('./floors.js');

// 처음 나오는 층. 층을 고쳐 차례가 바뀌면 여기서 드러난다.
const first = Object.fromEntries([...G.firstFloor].map(([id, k]) => [id, k + 1]));
assert.deepStrictEqual(first, {
  sum: 1, foe3: 3, foe4: 5, max: 6, mix: 9, bossHidden: 10, wall: 11, foe5: 13, cross: 16,
  count: 21, foe6: 24, diag: 26, blur: 31, foe7: 35, min: 36, many: 41, bossSeal: 50,
  row: 51, col: 56, apart: 61, top2: 66, knight: 71, untold: 76, herb: 81, about: 86, bossPhase: 100,
});

// 차례로 내려가면 저마다 한 번씩만, 한 층에 셋을 넘지 않게 나온다.
const seen = new Set(['sum']);
const shown = [];
for (let k = 0; k < FLOORS.length; k++) {
  const items = G.due(k, seen, { done: Array.from({ length: k }, (_, i) => i), tall: k >= 7 });
  assert.ok(items.length <= 3, `${k + 1}층에 한꺼번에 ${items}`);
  for (const id of items) { assert.ok(!seen.has(id)); seen.add(id); shown.push(id); }
}
assert.deepStrictEqual(new Set([...shown, 'sum', 'range']), new Set(G.ITEMS), '빠진 것이 없다');
assert.deepStrictEqual(G.due(0, seen, {}), []);

// 하던 사람: 지난 층에서 만난 것만 안다.
assert.deepStrictEqual(G.known([]), new Set());
const old = G.known([0, 1, 2, 5, 6, 7], { done: [0, 1, 2, 5, 6, 7], hints: 2 });
for (const id of ['sum', 'foe3', 'max', 'tall', 'gate', 'range']) assert.ok(old.has(id), id);
for (const id of ['mix', 'wall', 'foe5']) assert.ok(!old.has(id), id);
// 보스는 나중에 들어왔다. 그 층을 이미 지난 사람에게도 처음 한 번은 알린다.
const past = G.known([9, 49], { done: [9, 49] });
assert.ok(!past.has('bossHidden') && !past.has('bossSeal') && past.has('max'));
assert.ok(G.due(9, past, { done: [9, 49] }).includes('bossHidden'));

// 보기 그림의 숫자
const read = (id) => { const { values, levels } = G.example(id); return [values, levels]; };
assert.deepStrictEqual(read('sum'), [[3], [1, 2]]);
assert.deepStrictEqual(read('max'), [[3], [1, 3]]);
assert.deepStrictEqual(read('min')[0], [2]);
assert.deepStrictEqual(read('count')[0], [2]);
assert.strictEqual(G.example('cross').values[0], 3, '비스듬한 레벨 4는 세지 않는다');
assert.strictEqual(G.example('diag').values[0], 4, '바로 옆 레벨 4는 세지 않는다');
assert.deepStrictEqual(read('wall'), [[3], [2, 1]]);
assert.deepStrictEqual(read('blur')[0], [2, null]);
assert.deepStrictEqual(read('mix')[0], [5, 3]);
assert.deepStrictEqual(read('row'), [[3], [2, 1]]);
assert.deepStrictEqual(read('col'), [[3], [2, 1]]);
assert.deepStrictEqual(read('top2'), [[7], [1, 3, 4]]);
assert.strictEqual(G.example('knight').values[0], 5, '맞닿은 레벨 4는 세지 않는다');
assert.ok(Math.abs(read('about')[0][0] - 4) === 1);
assert.ok(read('many')[0].every((v) => v > 0));

// 연습 판: 적힌 차례대로 해 보면 끝나고, 말과 숫자가 맞는다.
const now = { state: R.start(G.practiceBoard()), marks: new Array(28).fill(0), mode: G.OPEN };
const { state } = now;
const clue = (i) => R.clue(state, i);
assert.deepStrictEqual([clue(8), R.hidden(state)], [1, [0, 6, 24]]);
const act = {
  pick: () => { now.mode = 1; }, write: () => { now.marks[0] ^= S.bit(1); }, back: () => { now.mode = G.OPEN; },
  fight: () => { R.openCell(state, 0); assert.deepStrictEqual([state.hp, state.xp], [4, 1]); },
  second: () => { R.openCell(state, 6); assert.deepStrictEqual([state.hp, state.xp, R.need(state)], [2, 3, 3]); assert.ok(!R.bears(state, 3)); },
  level: () => { R.levelUp(state); assert.deepStrictEqual([state.hp, state.max, state.xp], [6, 6, 0]); },
  last: () => R.openCell(state, 24),
};
for (const step of G.STEPS) {
  if (!step.met) { assert.ok(!act[step.id]); continue; }
  assert.ok(!step.met(now), `${step.id}: 하기 전에 넘어간다`);
  act[step.id]();
  assert.ok(step.met(now), `${step.id}: 해도 넘어가지 않는다`);
}
assert.ok(state.won);

// 문구가 빠짐없이 있다.
let dict = null;
globalThis.SharedI18n = { add: (all) => { dict = all; } };
require('./strings.js');
const words = dict.ko;
const slots = (text) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort().join();
assert.strictEqual(Object.keys(dict).length, 6);
for (const lang of Object.keys(dict)) {
  assert.deepStrictEqual(Object.keys(dict[lang]).sort(), Object.keys(words).sort(), lang);
  for (const key of Object.keys(words)) assert.strictEqual(slots(dict[lang][key]), slots(words[key]), `${lang} ${key}`);
}
for (const { id } of G.STEPS) assert.ok(words[`md.tour.${id}`], id);
for (const id of G.ITEMS) {
  const key = `md.guide.${id.startsWith('foe') ? 'foe' : id}`;
  assert.ok(words[key] && words[`${key}.body`], id);
  if (G.EXAMPLES[id]) assert.ok(words[`md.ex.${id}`], id);
}

console.log('guide: ok');
