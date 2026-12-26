'use strict';

// 원정. 순서대로 여는 스무 단계이고, 네 지역의 다섯째마다 우두머리가 선다.
//
// **게시판만 있을 때는 목적지가 없었다.** 의뢰가 끝없이 새로 걸려서 무엇을 향해 가는지,
// 어디까지 왔는지가 화면에 없었다. 게시판은 그대로 두고(모자란 레벨과 골드를 채우는 자리)
// 큰길을 하나 낸다.
//
// 지역마다 새 수가 하나씩 들어온다. 앞의 넷에서 그 수를 익히고 다섯째에서 쓴다.
(function (root) {

const node = typeof module !== 'undefined' && module.exports;
const D = node ? require('./data.js') : root.HealerData;
const Q = node ? require('./quests.js') : root.HealerQuests;

const s = 'scout', h = 'shaman', o = 'orc', x = 'hexer', z = 'zombie', g = 'ogre';
// [적정 레벨, 수, 무리들]. 무리는 손으로 짠다 — 씨앗으로 뽑으면 "여기서 이것을 배운다"를
// 적을 자리가 없다.
const PLAN = [
  { region: 'mine', stages: [
    [1, ['smash'], [[s, s], [s, s, s]]],
    [1, ['smash'], [[s, s, s, s], [s, s, s, s, h]]],
    [2, ['smash'], [[s, s, s, h], [s, s, s, s, h]]],
    [3, ['smash'], [[s, s, s, h], [s, s, s, s, h], [s, s, s, s]]],
    [4, ['smash'], [[s, s, s, s, h], ['goblinKing', s, s, s, h]]],
  ] },
  { region: 'outpost', stages: [
    [4, ['shock'], [[s, s, s, h], [o, s, s, h]]],
    [5, ['shock'], [[o, s, s, h], [o, s, s, s]]],
    [6, ['shock', 'smash'], [[s, s, s, s, h], [o, o, s, h]]],
    [6, ['shock', 'smash'], [[o, s, s], [o, s, s, h], [o, o, s]]],
    [7, ['shock', 'smash'], [[o, o, h], ['captain', o, s, h]]],
  ] },
  { region: 'crypt', stages: [
    [7, ['bane'], [[z, z, z, z], [z, z, z, z]]],
    [8, ['bane'], [[z, z, z, z], [z, z, z, z, z]]],
    [9, ['bane', 'shock'], [[z, z, z, z], [z, z, z, z, z]]],
    [9, ['bane', 'smash'], [[z, z, z], [z, z, z, z], [z, z, z, z]]],
    [10, ['bane', 'shock', 'smash'], [[z, z, z, z], ['gravelord', z, z, z]]],
  ] },
  { region: 'camp', stages: [
    [11, ['hunt'], [[o, s, s, x], [o, o, s, x]]],
    [11, ['hunt', 'smash'], [[o, o, x], [g, o, s, s]]],
    [12, ['hunt', 'shock'], [[o, s, s, x], [g, x, s], [g, o, s]]],
    [13, ['hunt', 'bane', 'smash'], [[g, x, s, s], [o, o, x], [g, g, s]]],
    [14, ['smash', 'shock', 'bane', 'hunt'], [[o, g, x], ['chief', o, s, s]]],
  ] },
];

const STARS = 3;
// 셋째 별의 선. 떨어진 수 가운데 이만큼에 맞는 답을 냈다. 흘린 힐로 재 보니 손길 하나만
// 눌러도 별 셋이 나왔다 — 이 게임이 묻는 것은 무엇을 골랐는가다.
const ANSWERED = 0.6;

const STAGES = [];
PLAN.forEach((part, r) => part.stages.forEach(([level, omens, waves], i) => {
  STAGES.push({ id: `${r + 1}-${i + 1}`, index: STAGES.length, region: part.region, level, omens, waves,
    boss: i === part.stages.length - 1,
    // 이 단계에서 처음 만나는 수. 편성 화면이 무엇이고 어떻게 받는지 알려 준다.
    fresh: omens.filter((id) => !STAGES.some((prev) => prev.omens.includes(id))) });
}));

const byId = (id) => STAGES.find((stage) => stage.id === id) || null;
const create = () => ({ open: 1, stars: {} });

// 앞 단계를 깨야 다음이 열린다.
const isOpen = (exp, stage) => stage.index < exp.open;
const starsOf = (exp, stage) => exp.stars[stage.id] | 0;
const total = (exp) => STAGES.reduce((sum, stage) => sum + starsOf(exp, stage), 0);
const done = (exp) => starsOf(exp, STAGES[STAGES.length - 1]) > 0;
// 지금 할 단계. 다 깼으면 없다.
const current = (exp) => STAGES.find((stage) => isOpen(exp, stage) && !starsOf(exp, stage)) || null;

// 처음 깨는 판은 값을 더 준다. 원정만 이어서 깨도 다음 단계의 적정 레벨에 닿게 맞췄다.
const FIRST_BONUS = 1.6;
function questOf(stage, exp) {
  const region = D.REGIONS[stage.region];
  const quest = Q.price({
    id: `x${stage.id}`, stage: stage.id, region: region.id, scene: region.scene, level: stage.level,
    name: { code: 'hl.x.stage', vars: { id: stage.id, name: `hl.x.${stage.id}` } },
    desc: { code: 'hl.quest.note', vars: { level: stage.level, waves: stage.waves.length } },
    waves: stage.waves, omens: stage.omens,
  });
  if (!exp || !starsOf(exp, stage)) {
    quest.first = true;
    quest.guildReward.gold = Math.round(quest.guildReward.gold * FIRST_BONUS);
    quest.guildReward.exp = Math.round(quest.guildReward.exp * FIRST_BONUS);
  }
  return quest;
}

// 별 셋: 깼다, 아무도 안 쓰러졌다, 떨어진 수에 답을 냈다.
function judge(result) {
  if (!result.won) return [false, false, false];
  return [true, result.downs === 0, result.answered >= Math.ceil(result.landed * ANSWERED)];
}

function record(exp, stage, result) {
  const stars = judge(result).filter(Boolean).length;
  const before = starsOf(exp, stage);
  if (stars > before) exp.stars[stage.id] = stars;
  const opened = stars > 0 && exp.open < STAGES.length && stage.index === exp.open - 1;
  if (opened) exp.open++;
  return { stars, before, best: Math.max(stars, before), opened, finished: stars > 0 && !before && stage.index === STAGES.length - 1 };
}

// 저장본에서 읽을 때. **원정이 생기기 전의 저장본은 레벨만큼 열어 준다** — 열두 레벨을
// 키운 사람을 1레벨 단계부터 세우면 스무 판이 전부 심심하다.
function adopt(saved, charLevel) {
  const exp = create();
  if (!saved || typeof saved !== 'object') {
    exp.open = Math.max(1, STAGES.filter((stage) => stage.level < charLevel).length);
    return exp;
  }
  exp.open = Math.max(1, Math.min(STAGES.length, saved.open | 0));
  for (const stage of STAGES) {
    const n = Math.max(0, Math.min(STARS, (saved.stars || {})[stage.id] | 0));
    if (n && isOpen(exp, stage)) exp.stars[stage.id] = n;
  }
  return exp;
}

const api = { PLAN, STAGES, STARS, ANSWERED, FIRST_BONUS, byId, create, isOpen, starsOf, total, done, current,
  questOf, judge, record, adopt };

if (node) module.exports = api;
root.HealerExpedition = api;

})(typeof window !== 'undefined' ? window : globalThis);
