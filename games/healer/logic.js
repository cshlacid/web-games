'use strict';

// 전투 규칙. DOM을 만지지 않으므로 node로 그대로 돌려 볼 수 있다.
//
// 다른 게임의 로직과 달리 상태를 새로 만들지 않고 제자리에서 고친다. 실시간
// 전투라 초당 30번 돌고, 그때마다 유닛·장판·도트를 통째로 복사하면 얻는 것 없이
// 쓰레기만 만든다. 대신 난수를 씨앗으로 고정해 두어 재현성은 지켰다 — 같은 씨앗과
// 같은 조작이면 같은 전투가 나오고, 테스트가 그것에 기댄다.
(function (root) {

const node = typeof module !== 'undefined' && module.exports;
const D = node ? require('./data.js') : root.HealerData;
const AI = node ? require('./ai.js') : root.HealerAI;
const Omens = node ? require('./omens.js') : root.HealerOmens;
// 전리품을 쓰러뜨린 적에게서 굴리므로 여기서도 아이템을 만든다.
const Items = node ? require('./items.js') : root.HealerItems;

const dist = AI.dist;
const alive = AI.alive;
const byUid = AI.byUid;

const HERO_UID = 'hero';
const TICK = 1 / 30;          // 시뮬레이션 한 걸음
const WAVE_GAP = 3.2;         // 웨이브 사이 간격(초)
// 무리와 무리 사이에 배경이 흘러가는 속도(전장 격자/초). 그 사이 아군은 대열을
// 다시 짜고, 화면은 배경을 왼쪽으로 흘려 "걸어서 다음 무리를 만나러 간다"로 읽힌다.
const MARCH_SPEED = 26;
// 무리 하나를 넘길 때마다 걸어가는 동안 최대치의 이만큼을 되찾는다. 다음 무리는
// 앞 무리가 남긴 상처와 빈 마나 위로 오는데, 그것을 물약과 힐로만 메우게 하면
// 뒤쪽 무리는 사람이 무엇을 하든 이기기 어려운 판이 된다. 쓰러진 동료는 일어나지
// 않는다 — 걸어서 회복하는 것은 살아 있는 몸이 쉬는 것이지 부활이 아니다.
const MARCH_RECOVER = 0.25;
// 마나는 체력보다 덜 돌려준다. 같은 값으로 두었을 때에는 무리가 여럿인 의뢰가
// "짧은 의뢰 여러 개"가 되어, 마나를 아껴 쓸 이유가 무리 안에서만 있었다.
const MARCH_RECOVER_MP = 0.20;
// 초당 되찾는 마나 = **지능 × 이만큼**. 최대 마나의 비율로 두었을 때와 값은
// 비슷해 보이지만(최대 마나가 지능 ×8이라) 뜻이 다르다 — 지능이 마나를 쓰는
// 능력치이므로, 되찾는 속도도 거기서 나와야 장비로 최대 마나만 올린 캐릭터가
// 회복까지 덤으로 얻지 않는다. **예전(최대 마나의 0.4% = 지능 ×0.032)보다 낮다.**
//
// 이것이 없을 때에는 전투가 3분인데 마나가 1분 만에 말라, 남은 시간에는 힐도
// 도발도 나가지 않고 파티가 서서히 깎이기만 했다. 아군과 적이 같은 규칙을
// 쓰므로 여기서도 편을 가르지 않는다.
// **수치는 `data.js`에 있다**(`D.MANA_REGEN_PER_INT`). 전투력 계산이 같은 값을
// 봐야 해서 옮겼다 — 두 곳에 적으면 한쪽만 고치는 일이 난다.
const MANA_REGEN_PER_INT = D.MANA_REGEN_PER_INT;
const EVENT_CAP = 400;        // 화면이 안 가져가도 무한히 쌓이지 않게

function createRng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function emit(state, event) {
  state.events.push(event);
  if (state.events.length > EVENT_CAP) state.events.splice(0, state.events.length - EVENT_CAP);
}

function drainEvents(state) {
  const events = state.events;
  state.events = [];
  return events;
}

// --- 유닛 만들기 -------------------------------------------------------

// 레벨은 수치를 곱하는 것으로만 표현한다. 레벨마다 다른 유닛을 적어 두면 자료가
// 레벨 수만큼 불어나고, 레벨 하나를 고칠 때마다 다른 레벨과 어긋난다.
// **수치는 능력치에서 나온다**(data.js의 attrsAt/derive). 레벨은 능력치를 올리고,
// 능력치가 체력·마나·공격력·회복량·회피를 만든다.
//
// override는 주인공처럼 능력치가 밖에서 정해지는 경우(나눠 준 점수까지 반영해
// progress.js가 계산한다), bonus는 장비 몫이다. 장비는 능력치가 아니라 결과
// 수치에 더한다 — 장비까지 레벨로 곱하면 높은 레벨에서 장비가 전부를 결정한다.
// hand는 그 캐릭터가 실제로 든 손이다: 바꾼 계열(`spec`)과 다른 계열에서 배워 온
// 것(`learned`). 정의에 적힌 계열을 그대로 보면 계열을 바꾼 동료가 전장에서만
// 옛 계열의 스킬을 든다.
function makeUnit(def, side, uid, x, y, level, override, bonus, potions, name, hand) {
  // 장비가 올린 능력치는 derive 앞에 얹는다 — 그래야 체력 옵션이 최대 체력을,
  // 지능 옵션이 최대 마나와 회복량을 함께 올린다.
  const attrs = (override && override.attrs)
    || D.attrsWithGear(D.attrsAt(def, level, null), bonus);
  const base = D.derive(def, attrs);
  // **주인공은 캐릭터 창이 계산해 둔 최종 수치를 그대로 받는다.** 여기서 다시
  // 계산하던 동안에는 창에 적힌 장비 몫이 전투에 들어가지 않아, 같은 캐릭터가
  // 두 화면에서 다른 체력을 가졌다. 동료와 적은 장비를 여기서 얹는다.
  const stats = override && override.hp != null
    ? override
    : D.withGear(base, bonus, def.armor);
  const spec = D.specAt((hand && hand.spec) || def.spec, level);

  return {
    uid, defId: def.id, name: name || def.name, job: def.job,
    // **계열을 바꾼 동료만 그림이 따라간다** — 궁수가 마법사가 되면 손에 든 것이
    // 바뀐다. 그 밖에는 정의에 적힌 그림을 그대로 쓴다: 적의 계열 이름과 그림
    // 이름이 같지 않고(잡졸은 고블린, 우두머리는 boss), 주인공은 아예 그림
    // 파일이라, 계열에서 그림을 지어내면 고블린이 전사로 그려진다.
    sprite: hand && hand.spec ? D.spriteFor(spec) : def.sprite, side, level,
    x, y, attrs,
    hp: stats.hp, maxHp: stats.hp,
    mp: stats.mp, maxMp: stats.mp,
    atk: stats.atk,
    // 레벨에 따른 공격력 배수. 도트와 장판의 초당 피해가 정액이라 이것을 곱해
    // 준다 — 곱하지 않으면 높은 레벨의 저주가 1레벨 저주와 같은 값을 넣는다.
    // 장비 몫을 빼고 능력치만 보는 것은, 무기가 저주의 초당 피해까지 올리면
    // 도트가 무기에 두 번 곱해지기 때문이다.
    power: base.atk / (def.atk || 1),
    armor: stats.armor,
    healPower: stats.heal,
    spellPower: stats.spell,
    // 회피·치명타는 능력치와 장비 옵션에서 온다. 상한은 D.withGear가 건다.
    dodge: stats.dodge,
    crit: stats.crit,
    critDamage: stats.critDamage,
    // 직업에 따라 자동으로 들고 들어간다. 마나를 다 쓴 사제가 남은 전투 내내
    // 서 있는 것을 막는 것이 이것의 목적이다.
    potions: Object.assign({}, potions),
    potionReadyAt: 0,
    range: def.range, speed: def.speed,
    scale: def.scale || 1,
    // 보호막. 체력보다 먼저 깎이고 시간이 지나면 사라진다.
    ward: null,
    attackCd: def.attackCd, nextAttackAt: 0,
    // 시전 중인 스킬. 서서 외우는 동안 여기 들어 있고, 움직이면 지워진다.
    cast: null,
    // 기절이 풀리는 시각. 이 시각까지는 판단도 이동도 기본 공격도 없다.
    stunUntil: 0,
    // 혼란이 풀리는 시각. 그때까지는 제 편을 적으로 본다(`ai.foesOf`).
    confusedUntil: 0,
    // 갈래별로 얼마나 더 아픈가(`D.weakOf`). 종족이 정하므로 유닛을 만들 때
    // 한 번만 보고, 매 타격마다 표를 다시 뒤지지 않는다.
    weak: D.weakOf(def),
    // 회복을 맞으면 얼마나 아픈가(`D.healHarmOf`). 위와 같은 이유로 여기서 한 번만 본다.
    healHarm: D.healHarmOf(def),
    exp: Math.round((def.exp || 0) * (1 + 0.25 * (level - 1))),
    // 계열의 목록 중 레벨이 되는 것을 앞에서부터 넷. 편성 화면이 보여 준 것과
    // 전투에서 실제로 쓰는 것이 같아야 하므로 같은 함수를 쓴다.
    // **캐릭터마다 다른 넷을 든다.** 아군은 이름이 씨앗이라 편성 화면에서 본 것과
    // 같고, 적은 이름에 uid를 섞어 같은 무리의 고블린 셋이 서로 다른 것을 들게
    // 한다 — uid는 무리와 자리에서 나오므로 같은 씨앗의 전투는 그대로 재현된다.
    // **레벨이 오르면 계열이 한 번 올라간다**(`specAt`). 정의에 적힌 계열을 그대로
    // 보면 12레벨 동료가 상위 스킬을 못 들고 오고, 편성 화면에 적힌 계열과
    // 전투에서 쓰는 것이 갈린다.
    spec,
    skills: D.skillsFor(spec, level,
      D.skillSeed(side === 'ally' ? (name || def.name) : `${def.id}:${uid}`),
      def.always, hand && hand.learned)
      .map((id) => ({ id, readyAt: 0 })),
    targetUid: null, tauntUid: null, tauntUntil: 0,
    // 걸려 있는 강화·약화. 스킬 하나당 하나라, 다시 걸면 시간이 겹치지 않고
    // 새로 시작한다 — 겹쳐 쌓게 두면 음유시인 둘이 붙은 파티가 전혀 다른 게임이 된다.
    auras: [],
    // 전투가 끝난 뒤 캐릭터별로 무엇을 했는지 보여 주기 위한 집계. 이벤트를
    // 모아 두었다가 세지 않는 것은, 이벤트가 화면을 위해 지워지기 때문이다.
    tally: { dealt: 0, taken: 0, healed: 0, overheal: 0 },
    dead: false,
  };
}

// 아군 배치. 직업에 따라 앞뒤를 나눠 세운다 — 다들 같은 자리에서 출발하면
// 첫 몇 초 동안 힐러가 최전선에 서 있게 된다.
//
// **여기는 출발선이고, 버티는 선은 그보다 앞이다**(`ai.LINE_PUSH`). 무리가
// 바뀔 때마다 아군이 이 자리로 대열을 다시 짜므로(`march`), 이 값이 곧 "무리
// 사이 이동이 끝났을 때 아군이 서 있는 자리"다. 전장 왼쪽 4분의 1에 둔다 —
// 여기를 가운데로 밀었더니 다음 무리가 적 코앞에서 시작해, 걸어가서 만나는
// 장면이 사라졌다.
//
// **싸움이 벌어지는 자리는 이 값이 아니라 버티는 선이 정한다.** 예전에는 이 값이
// 곧 싸움터라 전투 위치의 중앙값이 x 25였고(전투 시간의 절반이 전장 왼쪽 3할),
// 대열을 앞으로 밀어도 x 34에서 더 나아가지 않았다 — 뒤로 흘러내리는 길이 따로
// 있었기 때문이다(`ai.holdLine`).
const ALLY_LANE = { tank: 40, dealer: 30, healer: 20 };

// 줄 세우기. 위아래로 FIELD.top~bottom 안에서만 세운다 — 그 밖은 유닛의 몸통이
// 화면을 벗어나는 자리다.
function laneY(index, count) {
  const top = D.FIELD.top;
  const span = D.FIELD.bottom - top;
  return count <= 1 ? top + span / 2 : top + (index * span) / (count - 1);
}

function placeAllies(state, members) {
  members.forEach((member, i) => {
    const def = member.def;
    const hero = def.id === D.HERO.id;
    const unit = makeUnit(def, 'ally', hero ? HERO_UID : `a${i}`,
      hero ? 15 : ALLY_LANE[def.job], laneY(i, members.length),
      member.level, member.stats, member.bonus, member.potions, member.name,
      { spec: member.spec, learned: member.learned });
    // 웨이브 사이에 되돌아갈 자리. 다음 무리를 만나러 갈 때 대열을 다시 짠다.
    unit.homeX = unit.x;
    unit.homeY = unit.y;
    // 버티는 선은 출발선보다 앞이다(`ai.holdLine`). 여기서 한 번 계산해 들려
    // 보내는 것은, 어디에 세울지는 배치의 일이기 때문이다.
    unit.lineX = unit.x + AI.LINE_PUSH;
    state.units.push(unit);
  });
}

function spawnWave(state, index) {
  const wave = state.quest.waves[index];
  state.waveIndex = index;
  wave.forEach((defId, i) => {
    const def = D.ENEMIES[defId];
    const x = D.FIELD.w - 10 - (i % 2) * 9;
    const y = laneY(i, wave.length);
    // 물약은 인간형만 마신다. 지금 적은 전부 비인간형이라 빈손으로 오는데,
    // 그 대신 마나를 쓰는 계열은 마나를 되찾는 스킬을 1레벨부터 들고 온다.
    const unit = makeUnit(def, 'enemy', `e${index}_${i}`, x, y, state.quest.level || 1,
      null, null, D.potionsFor(def));
    // 주인공보다 높은 의뢰는 레벨 차만큼 더 세다(`D.gapMul`). 격노 변형은 공격력을 더 올린다.
    const up = D.gapMul(def, state.quest.level || 1, state.heroLevel);
    const mod = D.QUEST_MODS[state.quest.mod];
    if (mod && mod.atk) up.atk *= mod.atk;
    if (state.omens) {
      const tune = D.foeTune(state.quest.level || 1);
      up.hp *= tune.hp;
      up.atk *= tune.atk;
      // 예고는 판의 시계가 낸다(`omens.js`). 제 쿨타임으로도 쓰면 둘이 겹쳐 떨어진다.
      unit.skills = unit.skills.filter((slot) => !D.UNIT_SKILLS[slot.id].telegraph);
    }
    unit.maxHp = Math.round(unit.maxHp * up.hp);
    unit.hp = unit.maxHp;
    unit.atk *= up.atk;
    unit.power *= up.atk;
    // 적에게도 대열의 기준선을 준다. `ai.holdLine`이 편을 가리지 않고 이 값을
    // 보므로, 없으면 아군만 밀리지 않는 규칙이 된다. 무리 사이의 이동(`march`)은
    // 아군만 돌아가므로 여기에 걸리지 않는다.
    unit.homeX = unit.x;
    unit.homeY = unit.y;
    unit.lineX = unit.x - AI.LINE_PUSH;
    state.units.push(unit);
  });
  Omens.wave(state);
  emit(state, { type: 'wave', index, total: state.quest.waves.length,
    code: 'hl.log.wave', vars: { index: index + 1, total: state.quest.waves.length } });
}

// party는 편성 화면이 고른 동료다: [{ defId, level }]. 주인공의 수치는 성장
// 상태에서 계산해 넘어온다(progress.stats) — 전투가 레벨·장비 규칙을 다시 알
// 필요가 없고, 캐릭터 창에 적힌 수치가 곧 전투에서 쓰이는 수치가 된다.
function createBattle(config) {
  const quest = config.quest;
  const heroStats = config.heroStats
    || { attrs: D.attrsAt(D.HERO, config.heroLevel || 1, null), armor: D.HERO.armor };
  const party = (config.party || [])
    .map((entry) => ({
      def: D.COMPANIONS[entry.defId],
      level: entry.level || 1,
      bonus: entry.bonus,
      potions: entry.potions || D.potionsFor(D.COMPANIONS[entry.defId]),
      name: entry.name,
      spec: entry.spec,
      learned: entry.learned,
    }))
    .filter((entry) => entry.def);
  const skills = (config.skills || []).filter((id) => D.PLAYER_SKILLS[id]).slice(0, D.SKILL_MAX);
  // 스킬 레벨은 전투가 시작할 때 굳는다. 전투 중에 올릴 수 있는 것이 아니고,
  // 진행 상태를 전투가 들여다보지 않게 하려는 것이기도 하다.
  const levels = config.skillLevels || {};

  const state = {
    quest, rng: createRng(config.seed == null ? 1 : config.seed),
    t: 0, waveIndex: -1, nextWaveAt: 0,
    // 레벨 차 배수의 기준(`D.gapMul`). 주지 않으면 의뢰 레벨로 보아 배수가 없다.
    heroLevel: config.heroLevel || quest.level || 1,
    // 결과 화면이 패배의 까닭을 적는 데 쓰는 순간들(`lossCauses`).
    story: { manaOut: null, heroDown: null, firstDown: null },
    units: [], zones: [], dots: [],
    omens: Omens.create(quest),
    // 미리 눌러 둔 스킬 하나(`order`).
    queued: null,
    // 배경이 지금까지 흘러간 거리. 무리 사이에만 늘고, 화면이 이 값으로 배경을 민다.
    scroll: 0, marching: false,
    skills: skills.map((id) => ({ id, level: D.skillLevelOf(levels[id] || 1), readyAt: 0 })),
    // 주인공이 들고 온 물약. 상점에서 사서 채운 것이 그대로 들어온다.
    potions: Object.assign({ mana: 0, health: 0 }, config.potions),
    potionReadyAt: 0,
    status: 'fighting', events: [], nextZoneId: 1,
    stats: { healed: 0, overheal: 0, damage: 0, casts: 0, deaths: 0, soaked: 0 },
  };

  placeAllies(state, [
    { def: D.HERO, level: config.heroLevel || 1, stats: heroStats },
    ...party.slice(0, D.PARTY_MAX - 1),
  ]);
  // **주인공이 설 거리는 들고 온 공격 스킬이 정한다.** 정의의 사거리(30)는 사제의 것이라,
  // 성기사·성전사가 근접 스킬(심판 14, 방패 강타 16)을 들고 와도 늘 그만큼 떨어져 서서
  // 싸우는 시간의 3분의 1 가까이 닿지 않았다. 가장 짧은 적 대상 스킬까지 다가가게 한다 —
  // 회복 스킬은 대상이 아군이라 서는 거리를 정하지 않는다(`ai.wantedMove`가 따로 본다).
  const reach = skills.map((id) => D.PLAYER_SKILLS[id])
    .filter((def) => def && (def.targeting === 'enemy' || def.targeting === 'area-enemy') && def.range > 0)
    .map((def) => def.range);
  if (reach.length) hero(state).range = Math.min(hero(state).range, Math.min(...reach));
  spawnWave(state, 0);
  return state;
}

const hero = (state) => byUid(state, HERO_UID);

// 마법 피해 배수. 회복량과 같은 지능에서 오지만 몫이 작다 — 힐러의 성장이
// 딜러 노릇을 잘하게 만드는 쪽으로 흐르면 이 게임이 아니게 된다.
const magicPowerOf = (unit) => unit.spellPower;

// --- 피해와 회복 -------------------------------------------------------

// 치명타. 확률은 때리는 쪽의 민첩이, 추가 피해는 그쪽의 힘이 정한다.
//
// **막는 쪽의 회피가 두 번 끼어든다**: 터진 치명타를 그냥 맞는 것으로 무르고
// (critAvoid), 그래도 터지면 추가 피해를 깎는다(critCut). 회피가 상한일 때
// 추가 피해가 절반이 되도록 잡았다.
//
// 회복에는 막는 쪽이 없다 — 아군에게 가는 것이라 피할 이유가 없다. 그때는
// defender 없이 부르면 시전자의 확률과 배수가 그대로 걸린다.
function rollCrit(state, source, defender) {
  if (!source || !(source.crit > 0)) return 1;

  let chance = source.crit;
  if (defender) chance *= Math.max(0, 1 - defender.dodge * D.ATTR.critAvoid);
  if (state.rng() >= chance) return 1;

  let bonus = source.critDamage - 1;
  if (defender) {
    const cut = Math.min(D.ATTR.critCut, (defender.dodge / D.ATTR.dodgeCap) * D.ATTR.critCut);
    bonus *= 1 - cut;
  }
  return 1 + bonus;
}

// 회피는 때리는 것에만 걸린다. 장판과 도트까지 피할 수 있으면 민첩 하나로
// 모든 것을 무르는 능력치가 되고, 어디에 장판을 깔지 고르는 뜻도 사라진다.
// 다만 **치명타는 무엇으로 맞든 회피가 끼어든다** — 그쪽은 피하는 것이 아니라
// 급소를 내주지 않는 것이라 장판이든 도트든 같이 걸린다.
// **강화·약화는 곱으로만 걸린다.** 같은 스킬이 두 번 걸리지 않으므로 곱은
// 서로 다른 스킬 수만큼만 겹친다. 만료를 여기서도 보는 것은, 쓸어 내기 전에
// 계산이 먼저 도는 틱이 있기 때문이다.
function auraMul(state, unit, stat) {
  if (!unit || !unit.auras || !unit.auras.length) return 1;
  let mul = 1;
  for (const aura of unit.auras) {
    if (aura.stat === stat && aura.endsAt > state.t) mul *= aura.mul;
  }
  return mul;
}

// 같은 스킬은 덮어쓴다. 남은 시간이 긴 쪽을 남기지 않는 것은, 강화는 기절과
// 달리 다시 거는 것이 곧 연장이기 때문이다.
function addAura(state, source, target, def) {
  if (!target || target.dead) return;
  const found = target.auras.find((aura) => aura.skillId === def.id);
  const aura = found || { skillId: def.id, stat: def.stat, mul: def.mul };
  aura.stat = def.stat;
  aura.mul = def.mul;
  aura.endsAt = state.t + def.duration;
  aura.sourceUid = source ? source.uid : null;
  aura.buff = def.kind === 'buff' || def.kind === 'buff-area';
  if (!found) target.auras.push(aura);
  emit(state, { type: 'aura', uid: target.uid, skillId: def.id, icon: def.icon,
    buff: aura.buff, endsAt: aura.endsAt,
    text: `${target.name}: ${def.name}` });
}

// 끝난 것을 치운다. 화면이 이 목록을 그대로 그리므로 남겨 두면 끝난 표시가
// 초상화에 붙어 있는다.
function updateAuras(state) {
  for (const unit of state.units) {
    if (unit.ward && unit.ward.endsAt <= state.t) unit.ward = null;
    if (!unit.auras.length) continue;
    unit.auras = unit.auras.filter((aura) => aura.endsAt > state.t);
  }
}

// 초상화 오른쪽 위에 붙는 표시. **적이든 아군이든 지금 걸려 있는 것을 규칙 쪽에서
// 모아 준다** — 도트는 `state.dots`에, 기절·혼란·도발은 유닛의 시각 필드에,
// 강화·약화는 `auras`에 흩어져 있어 화면이 네 군데를 뒤져야 했다. 상태를 하나 더할 때
// 고칠 자리를 하나로 두려는 것이다.
//
// **장판은 여기 없다.** 서 있는 자리에 따라 붙었다 떨어졌다 하는 것이라 초상화에
// 띄우면 걸어가는 동안 깜빡이고, 어차피 전장 바닥에 그려져 있다.
const STATUS_KINDS = {
  stun:       { icon: 'stunned',  css: 'stun', name: 'hl.st.stun' },
  confuse:    { icon: 'confused', css: 'daze', name: 'hl.st.confuse' },
  taunt:      { icon: 'taunted',  css: 'pull', name: 'hl.st.taunt' },
  dot:        { icon: 'dotHarm',  css: 'bane', name: 'hl.st.dot' },
  'heal-dot': { icon: 'dotMend',  css: 'mend', name: 'hl.st.hot' },
  ward:       { icon: 'ward', css: 'boon', name: 'hl.st.ward' },
  buff:       { icon: 'boonUp',   css: 'boon', name: 'hl.st.buff' },
  debuff:     { icon: 'wiltDown', css: 'wilt', name: 'hl.st.debuff' },
};

// 같은 종류가 여럿이면 하나로 묶고 남은 시간이 긴 쪽을 남긴다. 저주 셋이 걸린
// 유닛의 초상화가 같은 아이콘 셋으로 덮이면 이름과 막대가 가려진다.
function statusesOf(state, unit) {
  if (!unit || unit.dead) return [];
  const found = new Map();
  const add = (kind, endsAt) => {
    const prev = found.get(kind);
    if (prev) {
      prev.endsAt = Math.max(prev.endsAt, endsAt);
      prev.count += 1;
      return;
    }
    found.set(kind, Object.assign({ kind, endsAt, count: 1 }, STATUS_KINDS[kind]));
  };

  if (stunned(state, unit)) add('stun', unit.stunUntil);
  if (confused(state, unit)) add('confuse', unit.confusedUntil);
  if (unit.tauntUid && state.t < (unit.tauntUntil || 0)) add('taunt', unit.tauntUntil);
  if (unit.ward) add('ward', unit.ward.endsAt);
  for (const dot of state.dots) {
    if (dot.targetUid !== unit.uid || dot.endsAt <= state.t) continue;
    add(dot.kind === 'heal' ? 'heal-dot' : 'dot', dot.endsAt);
  }
  for (const aura of unit.auras || []) {
    if (aura.endsAt <= state.t) continue;
    add(aura.buff ? 'buff' : 'debuff', aura.endsAt);
  }

  // 순서는 `STATUS_KINDS`에 적힌 대로 고정한다. 걸린 차례대로 늘어놓으면 하나가
  // 풀릴 때마다 남은 것들이 자리를 옮겨, 무엇이 사라졌는지 읽히지 않는다.
  return Object.keys(STATUS_KINDS).filter((kind) => found.has(kind)).map((kind) => found.get(kind));
}

// `school`은 피해의 갈래다(지금은 신성 하나). 적지 않으면 아무 배수도 타지
// 않으므로 대부분의 호출은 그대로다 — **곱하는 자리를 여기 하나로 둔 것**은
// 강화·약화와 같은 이유다: 기본 공격·스킬·도트·장판이 같은 규칙을 타야 한다.
// `sure`는 예고된 수다. 치명타를 굴리지 않는다 — 막을 만큼을 재고 대비하는 자리인데 크기가
// 흔들리면 맞게 대응하고도 쓰러진다.
function applyDamage(state, source, target, raw, dodgeable, school, sure) {
  if (target.dead) return 0;

  if (dodgeable && target.dodge > 0 && state.rng() < target.dodge) {
    emit(state, { type: 'dodge', uid: target.uid });
    return 0;
  }

  const crit = sure ? 1 : rollCrit(state, source, target);
  // 때리는 쪽의 공격력 강화·약화와 맞는 쪽의 피해 강화·약화가 여기서 함께 걸린다.
  // 스킬마다 곱하지 않고 이 한 곳에 둔 것은, 기본 공격과 도트와 장판까지 같은
  // 규칙을 타야 하기 때문이다.
  const boost = auraMul(state, source, 'atk') * auraMul(state, target, 'armor');
  const weak = D.schoolMul(target.weak, school);
  const amount = Math.max(1, Math.round(raw * boost * crit * target.armor * weak));
  const soak = soakWard(state, target, amount);
  target.hp = Math.max(0, target.hp - (amount - soak));
  state.stats.damage += source && source.side === 'ally' ? amount : 0;
  if (source) source.tally.dealt += amount;
  target.tally.taken += amount;
  emit(state, { type: 'damage', uid: target.uid, amount: amount - soak, soak, crit: crit > 1 });
  if (target.hp === 0) kill(state, target);
  return amount;
}

// 보호막이 대신 맞은 몫. 건 사람의 회복으로 센다 — 깎이기 전에 채운 것이라, 안 세면
// 보호막을 잘 쓴 판이 결과 화면과 경험치에서 손해로 보인다.
function soakWard(state, target, amount) {
  const ward = target.ward;
  if (!ward || ward.endsAt <= state.t) return 0;
  const soak = Math.round(Math.min(ward.left, amount));
  ward.left -= soak;
  if (ward.left <= 0) target.ward = null;
  const source = byUid(state, ward.sourceUid);
  if (source) source.tally.healed += soak;
  if (ward.sourceUid === HERO_UID) { state.stats.healed += soak; state.stats.soaked += soak; }
  return soak;
}

function applyHeal(state, source, target, raw) {
  if (target.dead) return 0;
  // **언데드에게는 회복이 통하지 않는다**(`D.HEAL_HARM`). 생명의 힘을 받는 몸이
  // 아니라는 것이 이 종족의 정의이고, 그래서 반경으로 퍼지는 회복은 이들에게
  // 피해가 된다(`healSpread`). **막는 자리를 여기 하나로 둔다** — 회복이
  // 지나가는 길이 지목·범위·장판·지속 넷이라, 자리마다 적으면 하나를 잊는다.
  // 물약은 이 함수를 안 거치므로 `drink`에서 따로 막는다.
  if (target.healHarm) return 0;
  // 회복도 터진다. 다만 받는 쪽이 아군이라 회피가 끼어들지 않는다.
  const crit = rollCrit(state, source, null);
  const healed = Math.round(raw * auraMul(state, source, 'heal') * crit);
  // **화면에 뜨는 숫자는 정수여야 한다.** 체력은 자연 회복과 무리 사이 회복
  // 때문에 소수를 갖는데, 남은 자리를 그대로 회복량으로 삼으면 그 소수가
  // "+106.99999999999864"처럼 그대로 새어 나온다.
  const amount = Math.round(Math.min(healed, target.maxHp - target.hp));
  target.hp = Math.min(target.maxHp, target.hp + amount);
  if (source && source.uid === HERO_UID) {
    state.stats.healed += amount;
    state.stats.overheal += healed - amount;
  }
  if (source) {
    source.tally.healed += amount;
    source.tally.overheal += healed - amount;
  }
  emit(state, { type: 'heal', uid: target.uid, amount, over: healed - amount, crit: crit > 1 });
  return amount;
}

function kill(state, unit) {
  unit.dead = true;
  unit.ward = null;
  if (unit.side === 'ally') Omens.fell(state, unit.uid);
  state.stats.deaths += unit.side === 'ally' ? 1 : 0;
  // 진 판의 결과 화면이 "왜 졌는가"를 적는 재료. 누가 언제 쓰러졌는지는 이벤트로만
  // 흘러가 끝난 뒤에는 남지 않는다.
  if (unit.side === 'ally') {
    const mark = { name: unit.name, t: state.t, wave: state.waveIndex };
    if (unit.uid === HERO_UID) state.story.heroDown = mark;
    else if (!state.story.firstDown) state.story.firstDown = mark;
  }
  // 죽은 유닛에게 걸린 장판·도트는 남겨 두면 부활 없는 이 게임에서 영원히 헛돈다.
  state.dots = state.dots.filter((dot) => dot.targetUid !== unit.uid);
  emit(state, { type: 'death', uid: unit.uid, side: unit.side, code: 'hl.log.down', vars: { name: unit.name } });
}

// **반경으로 퍼지는 회복.** 시전자 편에게는 회복이지만, 반경 안에 회복이 해가
// 되는 적이 서 있으면 그쪽에는 신성 피해가 된다(`D.HEAL_HARM`). 넷으로 흩어져
// 있던 "반경 안의 아군을 훑는다"를 여기로 모은 것은, 적을 함께 훑는 자리가
// 한 곳이어야 새 회복 스킬이 저절로 같은 규칙을 타기 때문이다.
//
// **회복량은 아군이 실제로 받은 값이 아니라 걸린 값이다.** 아군이 만피라
// 회복이 0이 되어도 언데드는 그만큼 맞는다 — 한쪽의 남은 체력이 다른 쪽의
// 피해를 정하면 화면에서 읽히지 않는다.
function healSpread(state, source, side, point, radius, amount) {
  // **편을 나누는 것은 회복뿐이다.** 반경 안의 언데드는 어느 편이든 맞는다 —
  // 회복이 해가 되는 것은 그 몸의 성질이지 적이라서가 아니고, 편으로 갈라 두면
  // 언젠가 언데드를 아군으로 들일 때 그쪽만 규칙 밖에 남는다.
  for (const unit of state.units) {
    if (unit.dead || dist(unit, point) > radius) continue;
    if (unit.healHarm) applyDamage(state, source, unit, amount * unit.healHarm, false, 'holy');
    else if (unit.side === side) applyHeal(state, source, unit, amount);
  }
}

// 같은 스킬을 다시 걸면 쌓지 않고 새로 고친다. 쌓기로 하면 도트 하나로
// 무한히 강해지는데, 기획서에 중첩 규칙이 없으므로 약한 쪽을 택했다.
function addDot(state, source, target, def, kind, amount) {
  const key = `${def.id}:${target.uid}`;
  const existing = state.dots.find((dot) => dot.key === key);
  const dot = existing || { key, targetUid: target.uid };
  dot.sourceUid = source ? source.uid : null;
  dot.kind = kind;
  dot.amount = amount == null ? def.tick : amount;
  dot.interval = def.interval;
  dot.school = def.school;
  dot.sure = Boolean(def.omen);
  dot.omen = def.omen || null;
  dot.endsAt = state.t + def.duration;
  dot.nextAt = state.t + def.interval;
  if (!existing) state.dots.push(dot);
}

// **누구에게 걸리는 장판인지를 여기서 정해 둔다.** 예전에는 회복이면 아군,
// 아니면 적이라고 봤는데, 그것은 장판을 까는 것이 주인공뿐이던 때의 이야기다.
// 적 궁수가 깐 독 구름은 아군에게 걸려야 한다.
function addZone(state, source, def, x, y, kind, amount) {
  const own = source ? source.side : 'ally';
  state.zones.push({
    id: state.nextZoneId++, sourceUid: source ? source.uid : null, kind,
    side: kind === 'heal' ? own : AI.opposite(own),
    x, y, radius: def.radius, amount: amount == null ? def.tick : amount,
    interval: def.interval,
    endsAt: state.t + def.duration, nextAt: state.t + def.interval,
    bornAt: state.t, scrollAt: state.scroll, skillId: def.id, school: def.school,
  });
}

function updateDots(state) {
  for (const dot of state.dots) {
    const target = byUid(state, dot.targetUid);
    if (!target || target.dead) continue;
    while (dot.nextAt <= state.t && dot.nextAt <= dot.endsAt + 1e-6) {
      const source = dot.sourceUid ? byUid(state, dot.sourceUid) : null;
      if (dot.kind === 'heal') applyHeal(state, source, target, dot.amount);
      else applyDamage(state, source, target, dot.amount, false, dot.school, dot.sure);
      dot.nextAt += dot.interval;
    }
  }
  state.dots = state.dots.filter((dot) => dot.nextAt <= dot.endsAt + 1e-6);
}

// **장판은 바닥에 놓인 것이라 바닥과 함께 흐른다.** 무리 사이를 걸어가는 동안
// 움직이는 것은 배경뿐이고 유닛 좌표는 그대로라, 깔아 둔 자리를 그냥 두면 장판이
// 파티를 따라오는 것으로 보였다. 깔릴 때의 `scroll`을 적어 두고 그 뒤로 흘러간
// 만큼 왼쪽으로 민다 — 걷는 동안 판 위를 지나가는 것이지, 판이 따라오는 것이
// 아니다. 싸우는 동안에는 `scroll`이 멈춰 있으므로 아무것도 달라지지 않는다.
function zoneX(state, zone) {
  return zone.x - (state.scroll - (zone.scrollAt || 0));
}

function updateZones(state) {
  for (const zone of state.zones) {
    const spot = { x: zoneX(state, zone), y: zone.y };
    while (zone.nextAt <= state.t && zone.nextAt <= zone.endsAt + 1e-6) {
      const source = zone.sourceUid ? byUid(state, zone.sourceUid) : null;
      if (zone.kind === 'heal') healSpread(state, source, zone.side, spot, zone.radius, zone.amount);
      else {
        for (const unit of alive(state, zone.side)) {
          if (dist(unit, spot) <= zone.radius) applyDamage(state, source, unit, zone.amount, false, zone.school);
        }
      }
      zone.nextAt += zone.interval;
    }
  }
  // 화면 왼쪽으로 완전히 빠져나간 것은 시간이 남았어도 치운다. 남겨 두면 보이지
  // 않는 자리에서 계속 도는데, 되감기는 배경과 달리 장판은 돌아오지 않는다.
  state.zones = state.zones.filter((zone) => zone.nextAt <= zone.endsAt + 1e-6
    && zoneX(state, zone) + zone.radius > 0);
}

// --- 동료·적 행동 실행 -------------------------------------------------

// 스킬이 실제로 터지는 자리. 쿨타임과 마나는 여기가 아니라 시전을 **시작할 때**
// 낸다(startCast) — 캐스팅이 취소되어도 자원이 돌아오지 않아야 캐스팅 스킬을
// 고르는 것이 판단이 된다.
function runUnitSkill(state, unit, choice) {
  const def = D.UNIT_SKILLS[choice.id];
  const target = byUid(state, choice.targetUid);
  if (!def || !target || target.dead) return;

  const kind = D.skillKind(def);
  emit(state, { type: 'cast', uid: unit.uid, name: def.name,
    icon: def.icon, css: kind.css,
    text: `${unit.name}: ${def.name}` });

  // 넉백은 종류가 아니라 얹는 값이라 여기서 한 번에 본다(`knock`). 종류로 두면
  // 밀치기가 기절도 걸고 피해도 넣는 것을 표현할 수 없다.
  if (def.knock) knockback(state, unit, target, def.knock);

  if (def.kind === 'taunt' || def.kind === 'taunt-area') {
    // 광역 도발은 반경 안의 적을 한꺼번에 끌어온다. 탱커 하나가 여러 적의
    // 어그로를 다 붙들지 못해 후방이 무너지던 것을 푸는 스킬이라, 대상 하나만
    // 다르고 나머지 처리는 같다.
    const pulled = def.kind === 'taunt-area'
      ? alive(state, AI.opposite(unit.side)).filter((foe) => dist(foe, unit) <= def.radius)
      : [target];
    for (const foe of pulled) {
      foe.tauntUid = unit.uid;
      foe.tauntUntil = state.t + def.duration;
      foe.targetUid = unit.uid;
    }
    return;
  }
  // 도트와 장판의 초당 피해는 정액이라 레벨 배수를 곱해 준다. 곱하지 않으면
  // 9레벨 저주가 1레벨 저주와 같은 값을 넣는다.
  const over = (base) => base * unit.power;

  // 회복은 회복력 배수를 탄다 — 주인공 스킬(`heal`)과 같은 규칙이다. 빠져 있던 동안
  // 동료 사제의 치유술은 1레벨이나 30레벨이나 같은 값이었고, 전투력은 배수가 먹힌다고
  // 보고 셌다.
  const mend = (base) => Math.round(base * unit.healPower);
  if (def.kind === 'heal') { applyHeal(state, unit, target, mend(def.heal)); return; }
  if (def.kind === 'heal-dot') { addDot(state, unit, target, def, 'heal', mend(def.tick)); return; }
  if (def.kind === 'heal-area') {
    healSpread(state, unit, unit.side, target, def.radius, mend(def.heal));
    return;
  }
  // 자기 마나를 되찾는다. 마나를 다 쓴 시전자가 남은 전투 내내 기본 공격만
  // 하는 것을 막는 것이 이 종류의 목적이다.
  if (def.kind === 'mana') { unit.mp = Math.min(unit.maxMp, unit.mp + def.mana); return; }
  // 남의 마나를 채운다(음유시인). 자기 것만 채우는 위와 달리 파티 전체의 마나
  // 총량이 늘어나는 유일한 수단이라, 마나가 마른 탱커와 힐러를 밖에서 도울 수
  // 있는 것도 이것뿐이다.
  // 기절. **거는 순간 외우던 것이 끊긴다** — 끊지 않으면 기절이 걸린 시전자가
  // 그대로 스킬을 마쳐, 화면에서는 기절이 아무 일도 하지 않은 것으로 보인다.
  if (def.kind === 'stun') {
    stun(state, unit, target, def.duration);
    return;
  }
  // 혼란. **거는 순간 외우던 것을 끊지 않는다** — 기절과 달리 굳는 것이 아니라
  // 편이 뒤집히는 것이라, 외우던 스킬은 그대로 제 편에게 나간다.
  if (def.kind === 'confuse') {
    const on = def.radius
      ? alive(state, AI.opposite(unit.side)).filter((foe) => dist(foe, target) <= def.radius)
      : [target];
    for (const foe of on) confuse(state, unit, foe, def.duration);
    return;
  }
  // 강화와 약화. 거는 쪽만 다르고 나머지는 같아, 대상 목록을 고르는 데서 갈린다.
  if (def.kind === 'buff' || def.kind === 'buff-area') {
    // 사거리 0은 자기에게 거는 것이다(전사의 굳히기). 대상 고르기를 따로 두지
    // 않으려고 AI가 자기 uid를 넘긴다.
    const on = def.kind === 'buff-area'
      ? alive(state, unit.side).filter((mate) => dist(mate, target) <= def.radius)
      : [target];
    for (const mate of on) addAura(state, unit, mate, def);
    return;
  }
  if (def.kind === 'debuff' || def.kind === 'debuff-area') {
    const on = def.kind === 'debuff-area'
      ? alive(state, AI.opposite(unit.side)).filter((foe) => dist(foe, target) <= def.radius)
      : [target];
    for (const foe of on) {
      addAura(state, unit, foe, def);
      // 도트도 넉백과 같이 **종류가 아니라 얹는 값이다**(`tick`). 궁수의 발목
      // 쏘기는 늦추면서 피도 흘리는데, 종류로 두면 그 조합을 적을 수 없다.
      if (def.tick) addDot(state, unit, foe, def, 'damage', over(def.tick));
    }
    return;
  }
  if (def.kind === 'mana-ally') { giveMana(state, unit, target, def.mana); return; }
  if (def.kind === 'mana-area') {
    for (const mate of alive(state, unit.side)) {
      if (dist(mate, target) <= def.radius) giveMana(state, unit, mate, def.mana);
    }
    return;
  }
  if (def.kind === 'dot') { addDot(state, unit, target, def, 'damage', over(def.tick)); return; }
  if (def.kind === 'zone') {
    addZone(state, unit, def, target.x, target.y, 'damage', over(def.tick));
    return;
  }
  // `pct`는 대상 최대 체력에 대한 비율이다(예고기). 공격력 배수로 두면 탱커의 방어에 막혀
  // 최대 체력의 8%에 그쳐 대비할 까닭이 없었다. 방어는 거르고(나눠 두면 applyDamage가 다시
  // 곱한다) 강화·약화는 그대로 타게 해, 보호막을 미리 거는 것도 대응이 되게 했다.
  if (def.kind === 'damage') {
    const raw = def.pct ? (target.maxHp * def.pct) / target.armor : unit.atk * def.mul;
    applyDamage(state, unit, target, raw, !def.pct, def.school);
    return;
  }
  if (def.kind === 'damage-area') {
    for (const foe of alive(state, AI.opposite(unit.side))) {
      if (dist(foe, target) <= def.radius) applyDamage(state, unit, foe, unit.atk * def.mul, false, def.school);
    }
  }
}

// 기절시킨다. 이미 걸려 있으면 남은 시간이 긴 쪽을 남긴다 — 짧은 것으로 덮으면
// 두 번째 기절이 오히려 상대를 풀어 준다.
function stun(state, caster, target, duration) {
  if (!target || target.dead) return 0;
  const until = state.t + duration;
  if (until <= target.stunUntil) return 0;
  target.stunUntil = until;
  if (target.cast) cancelCast(state, target);
  emit(state, { type: 'stun', uid: target.uid, until,
    code: 'hl.log.stun', vars: { from: caster.name, to: target.name } });
  return duration;
}

const stunned = (state, unit) => state.t < (unit.stunUntil || 0);

// 혼란시킨다. 기절과 같은 꼴이라 남은 시간이 긴 쪽을 남긴다 — 짧은 것으로 덮으면
// 두 번째가 오히려 상대를 제정신으로 돌려놓는다.
//
// **대상이 지금 노리던 것을 지운다.** 안 지우면 다음 판단까지 제 편이 아니라
// 원래 표적을 계속 때려, 걸린 순간에는 아무 일도 하지 않은 것으로 보인다.
function confuse(state, caster, target, duration) {
  if (!target || target.dead) return 0;
  const until = state.t + duration;
  if (until <= target.confusedUntil) return 0;
  target.confusedUntil = until;
  target.targetUid = null;
  emit(state, { type: 'confuse', uid: target.uid, until,
    code: 'hl.log.confuse', vars: { from: caster.name, to: target.name } });
  return duration;
}

const confused = (state, unit) => state.t < (unit.confusedUntil || 0);

// 마나를 채우고 화면에 알린다. 회복과 달리 넘치는 몫을 따로 세지 않는 것은,
// 마나에는 "흘린 힐"에 해당하는 판단(EFFICIENT)이 시전 전에 이미 걸리기 때문이다.
function giveMana(state, caster, target, amount) {
  if (!target || target.dead || !target.maxMp) return 0;
  const before = target.mp;
  target.mp = Math.min(target.maxMp, target.mp + amount);
  const gained = Math.round(target.mp - before);
  if (gained > 0) {
    emit(state, { type: 'mana', uid: target.uid, amount: gained,
      code: 'hl.log.mana', vars: { from: caster.name, to: target.name, n: D.num(gained) } });
  }
  return gained;
}

// --- 시전 -------------------------------------------------------------

// 모든 스킬은 즉시 시전이거나 캐스팅이다(data.js의 cast). 캐스팅은 그 시간 동안
// 서서 외우고, 그 사이에 스스로 움직이면 취소된다.
//
// **자원은 시작할 때 낸다.** 끝날 때 내면 취소가 아무 손해도 아니게 되어,
// 캐스팅 스킬과 즉시 시전 스킬을 가르는 뜻이 사라진다.
function startCast(state, unit, choice) {
  const def = D.UNIT_SKILLS[choice.id];
  const slot = unit.skills.find((s) => s.id === choice.id);
  if (!def || !slot) return;

  slot.readyAt = state.t + def.cd;
  unit.mp -= def.mp;

  if (!def.cast) { runUnitSkill(state, unit, choice); return; }
  unit.cast = { skillId: def.id, name: def.name, targetUid: choice.targetUid,
    startedAt: state.t, endsAt: state.t + def.cast, player: false, telegraph: Boolean(def.telegraph) };
  // 예고기는 모으기 시작한 순간을 알린다. 누구에게 떨어지는지 알아야 미리 채운다.
  if (def.telegraph) {
    const target = byUid(state, choice.targetUid);
    emit(state, { type: 'telegraph', uid: unit.uid, targetUid: choice.targetUid,
      code: 'hl.log.telegraph', vars: { from: unit.name, skill: def.name, to: target ? target.name : '' } });
  }
}

// 예고된 수를 모으기 시작한다. 마나도 쿨타임도 없다 — 박자는 판의 시계가 쥐고 있다.
function startOmen(state, plan) {
  const { unit, def, targetUid } = plan;
  const target = targetUid ? byUid(state, targetUid) : null;
  unit.cast = { skillId: def.id, name: def.name, targetUid, startedAt: state.t,
    endsAt: state.t + def.cast, player: false, telegraph: true, omen: def.omen };
  emit(state, { type: 'telegraph', uid: unit.uid, targetUid, omen: def.omen,
    code: target ? 'hl.log.telegraph' : 'hl.log.omenAll',
    vars: { from: unit.name, skill: def.name, to: target ? target.name : '' } });
}

function landOmen(state, unit, cast) {
  const def = D.UNIT_SKILLS[cast.skillId];
  const target = cast.targetUid ? byUid(state, cast.targetUid) : null;
  const share = (mate) => (mate.maxHp * def.pct) / mate.armor;
  const on = target ? [target] : alive(state, 'ally');
  const guarded = target && (target.ward || heroAura(state, target, 'armor'));
  emit(state, { type: 'omen', omen: def.omen, uid: unit.uid, uids: on.map((u) => u.uid) });
  Omens.landed(state, def.omen, on.map((u) => u.uid));
  if (def.omen === 'smash' && guarded) answered(state, 'smash', target.uid);
  if (def.omen === 'bane') { addDot(state, unit, target, def, 'damage', share(target)); return; }
  if (def.omen === 'hunt') {
    for (const foe of alive(state, 'enemy')) {
      foe.tauntUid = target.uid;
      foe.tauntUntil = state.t + def.duration;
      foe.targetUid = target.uid;
    }
    addAura(state, unit, target, def);
    if (guarded || mending(state, target)) answered(state, 'hunt', target.uid);
    return;
  }
  for (const mate of on) applyDamage(state, unit, mate, share(mate), false, null, true);
}

// 주인공이 걸어 둔 방어 강화와 지속 회복. 보호막이 없는 계열은 이것이 답이다.
const heroAura = (state, unit, stat) =>
  unit.auras.some((a) => a.buff && a.stat === stat && a.sourceUid === HERO_UID && a.endsAt > state.t);
const mending = (state, unit) =>
  state.dots.some((dot) => dot.targetUid === unit.uid && dot.kind === 'heal' && dot.sourceUid === HERO_UID);

// 수에 맞는 답을 냈다. **마나를 돌려받는 것이 답의 값이다** — 답을 내는 것이 손해만
// 아니라면 아껴 두는 쪽이 늘 낫고, 그러면 다시 손길 하나로 돌아간다.
const ANSWER_MANA = 0.08;
function answered(state, id, uid) {
  if (!Omens.answer(state, id, uid)) return;
  const caster = hero(state);
  if (!caster || caster.dead) return;
  const gain = Math.round(caster.maxMp * ANSWER_MANA);
  caster.mp = Math.min(caster.maxMp, caster.mp + gain);
  emit(state, { type: 'answer', omen: id, uid: uid || caster.uid, mana: gain });
}

function cancelCast(state, unit) {
  if (!unit.cast) return;
  emit(state, { type: 'castCancel', uid: unit.uid, name: unit.cast.name });
  unit.cast = null;
}

// 시전 중인 유닛의 한 틱. 대상이 쓰러지면 거기서 끝난다 — 죽은 것을 계속
// 외우고 있으면 그 시간만큼 아무것도 안 한 것이 된다.
function tickCast(state, unit) {
  const cast = unit.cast;
  const target = cast.targetUid ? byUid(state, cast.targetUid) : null;
  if (cast.targetUid && (!target || target.dead)) { cancelCast(state, unit); return; }
  if (state.t < cast.endsAt) return;

  unit.cast = null;
  if (cast.omen) { landOmen(state, unit, cast); return; }
  if (cast.player) resolvePlayerSkill(state, playerSkill(state, cast.skillId), cast);
  else runUnitSkill(state, unit, { id: cast.skillId, targetUid: cast.targetUid });
}

// **스스로 움직이면 시전이 취소된다.** 넉백으로 밀려나는 것은 여기를 거치지
// 않으므로 취소가 아니다 — 남이 옮긴 자리까지 취소로 치면, 시전 중에는 아무도
// 나를 건드리지 못한다는 규칙이 하나 더 생긴다.
function moveToward(state, unit, point, dt) {
  const dx = point.x - unit.x;
  const dy = point.y - unit.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d < 0.4) return;
  cancelCast(state, unit);
  // **둔화가 걸리는 자리가 여기 하나다**(`speed` 오라). 걸음을 계산하는 곳이
  // 여기뿐이라, 대열을 다시 짜는 무리 사이 이동에도 그대로 걸린다.
  const step = Math.min(d, unit.speed * auraMul(state, unit, 'speed') * dt);
  unit.x += (dx / d) * step;
  unit.y += (dy / d) * step;
}

// **아무도 남을 밀지 않는다.** 예전에는 매 틱 같은 편끼리 밀어내 대열을 벌렸는데,
// 그러면 유닛이 제 발로 간 적 없는 자리에 서 있게 된다 — 붙으려는 근접 유닛과
// 미는 힘이 매 틱 싸워 사거리 밖에서 떨었고, 굳은 유닛도 슬금슬금 흘러갔다.
// 겹치지 않게 하는 일은 이제 `ai.stepAside`가 맡는다: 겹친 쪽이 스스로 비켜선다.
// 남의 좌표를 옮기는 것은 넉백 스킬(`def.knock`)뿐이다.
function holdInField(state) {
  for (const unit of state.units) {
    if (unit.dead) continue;
    unit.x = Math.min(D.FIELD.w - 4, Math.max(4, unit.x));
    unit.y = Math.min(D.FIELD.bottom, Math.max(D.FIELD.top, unit.y));
  }
}

// 넉백. **남의 좌표를 옮기는 유일한 길이다.** 미는 방향은 시전자에서 대상으로
// 가는 직선이고, 정확히 겹쳐 서 있으면 방향이 없으므로 시전자가 보는 앞쪽으로 민다.
//
// **밀리는 것은 스스로 움직이는 것이 아니라 시전을 끊지 않는다.** 끊고 싶으면
// 기절을 함께 건다 — 방패 밀치기가 그렇다.
function knockback(state, caster, target, distance) {
  if (!target || target.dead || !distance) return;
  const dx = target.x - caster.x;
  const dy = target.y - caster.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  const ux = d === 0 ? (caster.side === 'ally' ? 1 : -1) : dx / d;
  const uy = d === 0 ? 0 : dy / d;
  target.x += ux * distance;
  target.y += uy * distance;
  holdInField(state);
}

// --- 플레이어 조작 -----------------------------------------------------

function skillSlot(state, skillId) {
  return state.skills.find((s) => s.id === skillId) || null;
}

function resolveTarget(state, def, target) {
  if (def.targeting === 'self') return { unit: hero(state), x: hero(state).x, y: hero(state).y };

  if (target && target.uid) {
    const unit = byUid(state, target.uid);
    if (!unit || unit.dead) return null;
    const wantSide = def.targeting === 'enemy' || def.targeting === 'area-enemy' ? 'enemy' : 'ally';
    if (unit.side !== wantSide) return null;
    return { unit, x: unit.x, y: unit.y };
  }

  // 위치 지정은 범위·장판만 받는다. 개별 대상 스킬은 기준점이 아니라 대상이 필요하다.
  if (def.targeting === 'area-ally' || def.targeting === 'area-enemy') {
    if (typeof target?.x !== 'number' || typeof target?.y !== 'number') return null;
    return { unit: null, x: target.x, y: target.y };
  }
  return null;
}

// **정화는 회복하면서 약화를 걷어낸다.** 걸린 목록에서 강화가 아닌 것만 뺀다 — 강화까지
// 지우면 아군의 노래가 정화에 끊긴다. 피 흘리기·저주 같은 지속 피해도 걷어낸다. 약화만 걷던
// 때는 적이 거는 것 대부분이 도트라 정화를 들고 갈 까닭이 없었다. 지속 회복은 남긴다.
function cleanse(state, unit) {
  if (!unit) return;
  if (unit.auras) unit.auras = unit.auras.filter((aura) => aura.buff);
  if (state.dots.some((dot) => dot.targetUid === unit.uid && dot.omen === 'bane')) answered(state, 'bane', unit.uid);
  state.dots = state.dots.filter((dot) => dot.targetUid !== unit.uid || dot.kind !== 'damage');
}

// 여럿을 함께 채운다. 셋 넘게 닿으면 파동에 답한 것이다.
function healAround(state, caster, point, def, amount) {
  const reached = alive(state, 'ally').filter((u) => dist(u, point) <= def.radius && u.hp < u.maxHp).length;
  healSpread(state, caster, 'ally', point, def.radius, amount);
  if (reached >= 3) answered(state, 'shock');
}

// 시전이 끝났을 때(즉시 시전이면 곧바로) 실제로 터지는 자리.
//
// 대상은 여기서 다시 찾는다 — 캐스팅하는 동안 대상이 움직였을 수 있다. 장판은
// 고를 때 찍은 자리에 그대로 깔리고, 대상 지정 스킬은 그 사람을 따라간다.
function resolvePlayerSkill(state, def, spot) {
  const caster = hero(state);
  if (!def || !caster || caster.dead) return;

  const unit = spot.targetUid ? byUid(state, spot.targetUid) : null;
  if (spot.targetUid && (!unit || unit.dead)) return;
  const point = { x: unit ? unit.x : spot.x, y: unit ? unit.y : spot.y };

  emit(state, { type: 'cast', uid: caster.uid, skillId: def.id, name: def.name,
    icon: def.icon, css: D.skillKind(def).css,
    x: point.x, y: point.y, radius: def.radius || 0, text: `${def.name}` });

  // 회복량은 회복력 배수를, 피해는 마법 공격력 배수를 탄다. 지능이 둘 다
  // 올리지만 계수가 달라서, 지능을 올린다고 딜러 노릇이 힐러 노릇을 앞지르지는
  // 않는다 — 회복 쪽 계수가 더 크다.
  const heal = (base) => Math.round(base * caster.healPower);
  const harm = (base) => Math.round(base * magicPowerOf(caster));

  // 넉백은 종류가 아니라 얹는 값이다(`knock`) — 동료 스킬과 같은 규칙이다.
  if (def.knock && unit) knockback(state, caster, unit, def.knock);

  // 걷어내기와 함께 채우기는 본 효과에 얹힌다. 노래가 회복을, 방패가 정화를 겸한다.
  if (def.cleanse) cleanse(state, unit);
  if (def.heal && def.targeting === 'area-ally') healAround(state, caster, point, def, heal(def.heal));

  // **강화·약화와 마나 나눔은 종류를 보고 가른다.** 나머지가 대상(`targeting`)으로
  // 갈리는 것과 다른 것은, 같은 "아군 하나"에도 회복·마나·강화가 함께 있기
  // 때문이다 — 대상만 보면 셋을 구별할 수 없다. 동료 스킬과 같은 함수를 부르므로
  // 규칙도 하나다(같은 스킬은 겹쳐 쌓이지 않고, 곱하는 자리는 두 곳뿐이다).
  if (def.stat) {
    const on = def.kind === 'buff-area' ? alive(state, 'ally').filter((a) => dist(a, point) <= def.radius)
      : def.kind === 'debuff-area' ? alive(state, 'enemy').filter((e) => dist(e, point) <= def.radius)
        : [unit];
    for (const target of on) addAura(state, caster, target, def);
    return;
  }
  // **도발은 성기사만 들고 온다.** 주인공이 어그로를 옮기는 유일한 수단이라,
  // 동료 탱커의 도발과 같은 자리를 건드린다 — 규칙이 둘이 되면 한쪽만 고치게 된다.
  if (def.kind === 'taunt' || def.kind === 'taunt-area') {
    // 광역 도발은 기준점 주변을 한꺼번에 끌어온다. 대상 목록만 다르고 나머지는
    // 같아, 동료 탱커의 도발과 같은 모양으로 둔다.
    const pulled = def.kind === 'taunt-area'
      ? alive(state, 'enemy').filter((foe) => dist(foe, point) <= def.radius)
      : [unit];
    for (const foe of pulled) {
      foe.tauntUid = caster.uid;
      foe.tauntUntil = state.t + def.duration;
      foe.targetUid = caster.uid;
    }
    return;
  }
  // 기절은 때리면서 굳힌다. 피해를 먼저 넣는 것은, 기절이 외우던 것을 끊으므로
  // 순서를 뒤집으면 같은 틱에 죽은 적에게 기절이 걸린 것으로 남기 때문이다.
  if (def.kind === 'stun') {
    if (def.damage) applyDamage(state, caster, unit, harm(def.damage), false, def.school);
    stun(state, caster, unit, def.duration);
    return;
  }
  // 혼란도 동료 쪽과 같은 함수를 부른다. 규칙이 둘이 되면 한쪽만 고치게 된다.
  if (def.kind === 'confuse') {
    const on = def.radius
      ? alive(state, 'enemy').filter((foe) => dist(foe, point) <= def.radius)
      : [unit];
    for (const foe of on) confuse(state, caster, foe, def.duration);
    return;
  }
  if (def.kind === 'mana-ally') { giveMana(state, caster, unit, def.mana); return; }
  if (def.kind === 'mana-area') {
    for (const mate of alive(state, 'ally')) {
      if (dist(mate, point) <= def.radius) giveMana(state, caster, mate, def.mana);
    }
    return;
  }

  if (def.absorb) {
    // 다시 걸면 새로 고친다. 쌓이게 두면 싸우기 전에 겹겹이 두르는 것이 최선이 된다.
    unit.ward = { left: heal(def.absorb), endsAt: state.t + def.duration, sourceUid: caster.uid };
    emit(state, { type: 'aura', uid: unit.uid, skillId: def.id, icon: def.icon, buff: true, endsAt: unit.ward.endsAt });
    answered(state, 'hunt', unit.uid);
    return;
  }
  if (def.mana) caster.mp = Math.min(caster.maxMp, caster.mp + def.mana);
  else if (def.damage && def.targeting === 'area-enemy') {
    for (const foe of alive(state, 'enemy')) {
      if (dist(foe, point) <= def.radius) applyDamage(state, caster, foe, harm(def.damage), false, def.school);
    }
  } else if (def.damage) applyDamage(state, caster, unit, harm(def.damage), false, def.school);
  else if (def.targeting === 'ally' && def.heal) {
    applyHeal(state, caster, unit, heal(def.heal));
  }
  else if (def.targeting === 'ally') {
    addDot(state, caster, unit, def, 'heal', heal(def.tick));
    answered(state, 'hunt', unit.uid);
  }
  else if (def.targeting === 'enemy') addDot(state, caster, unit, def, 'damage', harm(def.tick));
  else if (def.targeting === 'area-ally' && !def.heal) {
    addZone(state, caster, def, point.x, point.y, 'heal', heal(def.tick));
  } else if (def.targeting === 'area-enemy') {
    addZone(state, caster, def, point.x, point.y, 'damage', harm(def.tick));
  }
}

// 등록한 스킬의 지금 레벨 정의. 전투 안에서 스킬 수치를 보는 곳은 전부 이걸
// 거친다 — 정의를 직접 보면 레벨 1의 값이 나온다.
function playerSkill(state, skillId) {
  const slot = skillSlot(state, skillId);
  return slot ? D.skillAt(D.PLAYER_SKILLS[skillId], slot.level) : null;
}

function castSkill(state, skillId, target) {
  if (state.status !== 'fighting') return { ok: false, reason: 'hl.why.over' };
  const slot = skillSlot(state, skillId);
  const def = playerSkill(state, skillId);
  if (!def || !slot) return { ok: false, reason: 'hl.why.notEquipped' };

  const caster = hero(state);
  if (caster.dead) return { ok: false, reason: 'hl.why.down' };
  if (stunned(state, caster)) return { ok: false, reason: 'hl.st.stun' };
  // 시전 중인 것이 쿨타임보다 먼저다. 외우는 중에 다른 것을 누르면 화면에
  // 뜨는 이유가 "쿨타임"이면 무엇이 막고 있는지 알 수 없다.
  if (caster.cast) return { ok: false, reason: 'hl.why.casting' };
  if (state.t < slot.readyAt) return { ok: false, reason: 'hl.why.cooldown' };
  if (caster.mp < def.mp) return { ok: false, reason: 'hl.why.noMana' };

  const spot = resolveTarget(state, def, target);
  if (!spot) return { ok: false, reason: 'hl.why.badTarget' };
  // 주인공의 스킬도 사거리가 있다. 닿지 않으면 쓸 수 없고, 대신 주인공이
  // 저절로 앞줄 쪽으로 붙으므로 잠시 뒤에는 닿는다.
  if (dist(caster, spot) > def.range) return { ok: false, reason: 'hl.why.outOfRange' };

  slot.readyAt = state.t + def.cd;
  caster.mp -= def.mp;
  state.stats.casts++;

  const cast = { skillId, name: def.name, targetUid: spot.unit ? spot.unit.uid : null,
    x: spot.x, y: spot.y, startedAt: state.t, endsAt: state.t + def.cast, player: true };
  if (!def.cast) { resolvePlayerSkill(state, def, cast); return { ok: true }; }
  caster.cast = cast;
  return { ok: true, casting: def.cast };
}

// 화면이 부르는 자리. **지금 못 쓰면 한 번은 맡아 둔다** — 외우는 1초와 짧은 쿨타임마다
// 누른 것이 버려져, 바쁠수록 손가락이 두 번 세 번 다시 눌러야 했다. 새로 누르면 앞의 것을
// 갈아 끼운다. 오래 기다려야 하는 것은 맡지 않고 까닭을 돌려준다.
const HOLD = { cooldown: 1.6, keep: 3 };
function order(state, skillId, target) {
  const res = castSkill(state, skillId, target);
  if (res.ok) { state.queued = null; return res; }
  const slot = skillSlot(state, skillId);
  const soon = res.reason === 'hl.why.casting' || res.reason === 'hl.why.outOfRange' || res.reason === 'hl.st.stun'
    || (res.reason === 'hl.why.cooldown' && slot.readyAt - state.t <= HOLD.cooldown);
  if (!soon) return res;
  if (slot.readyAt - state.t > HOLD.keep) return { ok: false, reason: 'hl.why.cooldown' };
  if (hero(state).mp < playerSkill(state, skillId).mp) return { ok: false, reason: 'hl.why.noMana' };
  state.queued = { skillId, target, until: state.t + HOLD.keep, far: false };
  return { ok: true, queued: true };
}

function flushQueue(state) {
  const q = state.queued;
  if (!q) return;
  if (state.t > q.until || hero(state).dead) { state.queued = null; return; }
  const res = castSkill(state, q.skillId, q.target);
  if (res.ok) { state.queued = null; emit(state, { type: 'queued', skillId: q.skillId }); return; }
  q.far = res.reason === 'hl.why.outOfRange';
  if (['hl.why.badTarget', 'hl.why.noMana', 'hl.why.down'].includes(res.reason)) state.queued = null;
}

// 물약은 마시는 순간 회복된다. 마나 물약과 체력 물약이 쿨타임을 함께 쓰는 것은,
// 둘을 번갈아 마시는 것이 최선이 되면 물약 관리가 아니라 손가락 싸움이 되기 때문이다.
function drink(state, unit, potionId) {
  const potion = D.POTIONS[potionId];
  const carried = unit === hero(state) ? state.potions : unit.potions;
  if (!potion || !carried || carried[potionId] <= 0) return { ok: false, reason: 'hl.why.noPotion' };

  const readyAt = unit === hero(state) ? state.potionReadyAt : unit.potionReadyAt;
  if (state.t < readyAt) return { ok: false, reason: 'hl.why.cooldown' };
  if (unit.dead) return { ok: false, reason: 'hl.why.down' };
  // 언데드에게는 회복이 통하지 않는다(위 `applyHeal`). 물약은 체력을 직접 더하는
  // 자리라 그 규칙을 따로 한 번 더 적는다. **마나 물약은 막지 않는다** — 통하지
  // 않는 것은 생명의 힘이지 마력이 아니다. **물약을 쓰기 전에 막는다**: 뒤에
  // 두면 회복이 0인 채로 물약만 사라진다.
  if (potion.restore === 'hp' && unit.healHarm) return { ok: false, reason: 'hl.why.noHeal' };

  carried[potionId]--;
  if (unit === hero(state)) state.potionReadyAt = state.t + potion.cd;
  else unit.potionReadyAt = state.t + potion.cd;

  const before = unit[potion.restore];
  const cap = potion.restore === 'hp' ? unit.maxHp : unit.maxMp;
  unit[potion.restore] = Math.min(cap, before + cap * potion.ratio);
  const gained = unit[potion.restore] - before;

  emit(state, { type: 'potion', uid: unit.uid, potionId, amount: gained,
    text: `${unit.name}: ${potion.name}` });
  if (potion.restore === 'hp' && gained > 0) {
    emit(state, { type: 'heal', uid: unit.uid, amount: Math.round(gained), over: 0 });
  }
  return { ok: true, amount: gained };
}

function usePotion(state, potionId) {
  if (state.status !== 'fighting') return { ok: false, reason: 'hl.why.over' };
  return drink(state, hero(state), potionId || 'mana');
}

// --- 진행 --------------------------------------------------------------

function checkEnd(state) {
  // **주인공이 쓰러져도 전투는 이어진다.** 예전에는 그 자리에서 졌는데, 조작할
  // 것이 없어졌다는 이유로 끝내면 남은 넷이 이길 수 있는 판까지 함께 사라진다.
  // 힐러가 빠진 파티가 버티는지를 보는 것도 이 게임의 한 장면이다.
  if (!alive(state, 'ally').length) {
    state.status = 'lost';
    emit(state, { type: 'end', result: 'lost', text: 'hl.why.wipe' });
    return;
  }
  if (alive(state, 'enemy').length) return;
  Omens.settle(state, true);

  if (state.waveIndex + 1 < state.quest.waves.length) {
    if (!state.nextWaveAt) {
      state.nextWaveAt = state.t + WAVE_GAP;
      state.marching = true;
      // 깔아 둔 장판은 지우지 않는다 — 바닥에 붙어 있어 걸어가는 동안 저절로
      // 뒤로 흘러가고, 화면 밖으로 나가면 사라진다(`zoneX`). 이동 중에 새로 까는
      // 것도 같은 규칙을 타므로 여기에 예외가 없다. 도트는 몸에 붙은 것이라
      // 따라가는 것이 맞으므로 건드리지 않는다.
      emit(state, { type: 'march', text: 'hl.log.nextPack' });
    } else if (state.t >= state.nextWaveAt) {
      state.nextWaveAt = 0;
      state.marching = false;
      spawnWave(state, state.waveIndex + 1);
    }
    return;
  }
  state.status = 'won';
  emit(state, { type: 'end', result: 'won', text: 'hl.log.questDone' });
}

// 무리와 무리 사이. 싸울 상대가 없으므로 판단을 돌리지 않고, 아군은 처음 섰던
// 자리로 대열을 다시 짜며 배경이 흘러간다. 적을 새로 깔아 놓고 아군을 그 앞에
// 세우는 것보다, 걸어가서 만나는 편이 무엇이 일어났는지 보인다.
function march(state, dt) {
  state.scroll += MARCH_SPEED * dt;
  for (const unit of alive(state, 'ally')) {
    // 걸어가는 시간에 나눠 담는다. 한꺼번에 채우면 막대가 순간이동하는데, 무리
    // 사이는 사람이 힐을 넣는 자리라 회복이 차오르는 것이 보여야 한다. 외우는
    // 중이어도 몸은 쉬므로 아래 continue보다 앞에 둔다.
    const share = dt / WAVE_GAP;
    // 언데드는 쉬어도 몸이 낫지 않는다(위 `applyHeal`). 마나는 그대로 찬다.
    if (!unit.healHarm) unit.hp = Math.min(unit.maxHp, unit.hp + unit.maxHp * MARCH_RECOVER * share);
    unit.mp = Math.min(unit.maxMp, unit.mp + unit.maxMp * MARCH_RECOVER_MP * share);
    // **외우는 중이면 걸음을 멈춘다.** 대열을 다시 짜자고 끌고 가면 그 순간
    // 시전이 취소되는데, 무리 사이는 사람이 힐을 넣는 자리라 누른 스킬이
    // 그냥 사라지는 것으로 보인다. 늦게 출발해도 다음 무리 전에 따라잡는다.
    if (unit.cast) { tickCast(state, unit); continue; }
    if (!unit.speed) continue;
    moveToward(state, unit, { x: unit.homeX, y: unit.homeY }, dt);
  }
}

// 마나는 싸우는 동안에도 아주 느리게 돌아온다. 무리 사이의 회복과 달리 여기는
// 전투 중이라, 이것이 없으면 긴 무리 하나 안에서 마나가 말라 버린다.
function regenMana(state, dt) {
  // 메마름 변형은 주인공의 자연 회복만 줄인다 — 마나를 아껴 쓰는 판이다.
  const mod = D.QUEST_MODS[state.quest.mod];
  for (const unit of state.units) {
    if (unit.dead || !unit.maxMp) continue;
    const int = (unit.attrs && unit.attrs.int) || 0;
    const rate = mod && mod.heroRegen && unit.uid === HERO_UID ? mod.heroRegen : 1;
    unit.mp = Math.min(unit.maxMp, unit.mp + int * MANA_REGEN_PER_INT * dt * rate);
  }
}

function step(state, dt) {
  state.t += dt;
  updateZones(state);
  updateDots(state);
  updateAuras(state);
  regenMana(state, dt);
  noteManaOut(state);
  flushQueue(state);

  if (state.marching) {
    march(state, dt);
    holdInField(state);
    checkEnd(state);
    return;
  }

  if (state.omens) {
    Omens.settle(state);
    if (Omens.rage(state)) emit(state, { type: 'rage', code: 'hl.log.rage', vars: {} });
    const plan = Omens.next(state);
    if (plan) startOmen(state, plan);
  }

  for (const unit of state.units) {
    if (unit.dead) continue;
    // 기절한 동안에는 아무것도 하지 않는다. 넉백은 그대로 받는다 — 그것은 스스로
    // 움직이는 것이 아니라 남이 옮기는 것이다.
    if (stunned(state, unit)) continue;

    // 시전 중이면 그 틱은 외우는 데만 쓴다. 다시 판단하지 않는 것은, 매 틱 새로
    // 고르면 이동이 걸려 캐스팅이 시작하자마자 취소되기 때문이다.
    if (unit.cast) { tickCast(state, unit); continue; }

    const decision = AI.decide(unit, state);
    unit.targetUid = decision.targetUid;

    // 주인공이 **손으로** 하는 것은 여전히 스킬뿐이다. 이동과 기본 공격은 다른
    // 힐러와 같은 규칙에 맡긴다 — 스킬에 사거리가 생긴 이상 제자리에 서 있으면
    // 힐이 앞줄에 닿지 않고, 마나가 바닥나면 아무것도 안 하는 캐릭터가 된다.
    if (unit.uid === HERO_UID) {
      // 닿지 않는 동료를 눌러 두었으면 그쪽으로 걸어간다.
      const far = state.queued && state.queued.far && state.queued.target;
      const goal = far && (far.uid ? byUid(state, far.uid) : far);
      if (goal) moveToward(state, unit, goal, dt);
      else if (decision.move) moveToward(state, unit, decision.move, dt);
    } else if (decision.potion) drink(state, unit, decision.potion);
    else if (decision.skill) startCast(state, unit, decision.skill);
    else if (decision.move) moveToward(state, unit, decision.move, dt);

    if (decision.attack && state.t >= unit.nextAttackAt && isFinite(unit.attackCd)) {
      const target = byUid(state, decision.attack);
      if (target && !target.dead) {
        unit.nextAttackAt = state.t + unit.attackCd;
        // 피해에 ±10%를 준다. 같은 적을 같은 순서로 때려도 죽는 시점이 조금씩
        // 달라야 힐 타이밍이 외워지지 않는다.
        applyDamage(state, unit, target, unit.atk * (0.9 + state.rng() * 0.2), true);
      }
    }
  }

  holdInField(state);
  checkEnd(state);
}

// 화면은 프레임 간격이 들쭉날쭉하지만 전투는 일정한 간격으로 굴러야 한다.
// 남는 시간을 모아 두었다가 고정 간격으로만 진행한다.
function advance(state, elapsed) {
  if (state.status !== 'fighting') return;
  state.lag = (state.lag || 0) + Math.min(elapsed, 0.25);
  while (state.lag >= TICK && state.status === 'fighting') {
    state.lag -= TICK;
    step(state, TICK);
  }
}

// 전투가 끝나고 무엇을 얻었는지. 화면 두 곳에서 따로 계산하면 결과 화면에 뜬
// 숫자와 실제로 오른 경험치가 어긋난다.
//
// 실패해도 길드 몫의 절반은 준다. 아무것도 없이 끝나면 어려운 퀘스트를 시도할
// 이유가 사라진다.
// **전리품은 쓰러뜨린 적에게서 나온다.** 의뢰에 미리 붙여 두었을 때에는 어떤
// 적을 몇이나 잡았는지가 결과에 아무 영향이 없었고, 게시판에서 목록을 미리
// 읽을 수 있어 "확률로 얻는다"가 말뿐이었다.
//
// 등급과 확률은 적의 등급(`rank`)과 의뢰의 적정 레벨이 함께 정한다 — 잡졸을
// 아무리 베어도 신화가 나오면 우두머리를 잡을 이유가 없다.
function dropsOf(state) {
  const region = D.REGIONS[state.quest.region] || D.REGIONS.mine;
  const level = state.quest.level || 1;
  const drops = [];

  for (const unit of state.units) {
    if (unit.side !== 'enemy' || !unit.dead) continue;
    const rank = D.rankOf(D.ENEMIES[unit.defId]);
    if (state.rng() >= rank.drop) continue;

    const defId = region.drops[(state.rng() * region.drops.length) | 0];
    // 재료는 등급이 값에만 걸리므로 장비보다 한 칸 낮게 나와도 상관없다.
    const tier = D.tierRoll(rank.id, level, state.rng);
    drops.push(Items.make(defId, D.GEAR[defId] ? tier : Math.max(0, tier - 1),
      (state.rng() * 1e9) | 0));
  }
  return drops;
}

// 그만둔다. 진 판과 같게 친다 — 불리해지면 물러나 아무것도 안 잃는 길이 있으면 지는 판이
// 사라진다.
function giveUp(state) {
  if (state.status !== 'fighting') return;
  state.status = 'lost';
  state.gaveUp = true;
  emit(state, { type: 'end', result: 'lost', text: 'hl.log.gaveUp' });
}

// 남은 전투를 한 번에 돌린다. 주인공이 쓰러진 뒤에는 조작할 것이 없는데 1분 넘게 지켜봐야
// 했다. 결과는 끝까지 지켜본 것과 같다 — 같은 걸음으로 돌리고 화면만 건너뛴다.
// 끝나지 않는 판을 막으려 몇 분에서 끊는다.
function finish(state, limit = 600) {
  const until = state.t + limit;
  while (state.status === 'fighting' && state.t < until) {
    // 지나가는 걸음의 이벤트는 버리고 마지막 걸음 것만 남긴다 — 끝을 알리는 이벤트(소리)는
    // 화면이 받아야 한다.
    state.events.length = 0;
    step(state, TICK);
  }
  return state.status;
}

// 가장 싼 등록 스킬도 못 쓰게 된 첫 순간. 물약을 마셔 다시 차도 처음 바닥난 때를 남긴다 —
// 까닭으로 읽을 것은 "언제부터 손이 묶였나"다.
function noteManaOut(state) {
  if (state.story.manaOut || state.status !== 'fighting') return;
  const caster = hero(state);
  if (!caster || caster.dead) return;
  const costs = state.skills.map((slot) => playerSkill(state, slot.id)).filter((def) => def && def.mp > 0)
    .map((def) => def.mp);
  if (costs.length && caster.mp < Math.min(...costs)) {
    state.story.manaOut = { t: state.t, wave: state.waveIndex, potions: state.potions.mana || 0 };
  }
}

// 진 판의 까닭과 다음에 해 볼 것. 결과 화면이 숫자 표만 보여 주면 무엇을 바꿔야 하는지
// 알 수 없다. 문장은 화면이 엮는다(`{ code, vars }`).
function lossCauses(state) {
  if (state.status !== 'lost' || state.gaveUp) return [];
  const { manaOut, heroDown, firstDown } = state.story;
  const waves = state.quest.waves.length;
  const at = (mark) => ({ t: Math.round(mark.t), wave: mark.wave + 1, waves });
  const out = [];
  if (manaOut) out.push({ code: 'hl.cause.manaOut', vars: at(manaOut) });
  if (heroDown) out.push({ code: 'hl.cause.heroDown', vars: at(heroDown) });
  if (firstDown && (!heroDown || firstDown.t < heroDown.t)) {
    out.push({ code: 'hl.cause.firstDown', vars: Object.assign({ name: firstDown.name }, at(firstDown)) });
  }
  // 답을 못 낸 수가 많으면 그것이 가장 큰 까닭이다.
  const om = state.omens;
  if (om && om.stats.landed) {
    out.unshift({ code: 'hl.cause.omens', vars: { n: om.stats.answered, total: om.stats.landed } });
  }
  // 다음에 해 볼 것. 먼저 무너진 쪽을 본다.
  const tips = [];
  if (om) {
    const defs = state.skills.map((slot) => D.PLAYER_SKILLS[slot.id]);
    const miss = om.list.find((id) => !defs.some((def) => Omens.answers(id, def)));
    if (miss) tips.push(`hl.tip.omen.${miss}`);
  }
  if (manaOut && (!heroDown || manaOut.t < heroDown.t)) {
    tips.push(manaOut.potions > 0 ? 'hl.tip.drinkMana' : 'hl.tip.buyMana');
  }
  if (heroDown) tips.push('hl.tip.selfCare');
  if (!state.units.some((u) => u.side === 'ally' && u.job === 'tank')) tips.push('hl.tip.bringTank');
  for (const code of tips.slice(0, 2)) out.push({ code, tip: true });
  return out;
}

function rewardOf(state) {
  const won = state.status === 'won';
  const kills = state.units
    .filter((unit) => unit.side === 'enemy' && unit.dead)
    .reduce((sum, unit) => sum + unit.exp, 0);
  const guild = Math.round((state.quest.guildReward.exp || 0) * (won ? 1 : 0.5));
  const healExp = D.LEVEL.healExp(state.stats.healed);

  // **골드는 여기서 나누지 않는다.** 동료가 모집할 때 부른 보수가 정해져 있고
  // (hire.js), 그것을 내고 남는 것이 주인공 몫이다 — 전투가 인원수로 나누던
  // 규칙을 여기 남겨 두면 같은 일을 하는 규칙이 둘이 된다.
  return {
    won, kills, guild, healExp,
    charExp: kills + guild,
    // 힐러의 직업 경험치는 벤 것보다 살린 것에서 더 나온다. 힐만 하다 전투가
    // 끝나도 남는 것이 있어야 이 직업을 하는 뜻이 산다.
    jobExp: Math.round(kills * 0.5) + guild + healExp,
  };
}

// 캐릭터별 전투 리포트. 전투 중에는 누가 얼마나 맞고 있는지가 체력 막대로만
// 보이고 끝나면 그것마저 사라진다 — 편성을 다시 짤 근거가 남지 않는다.
//
// 적은 빼고 아군만 본다. 무리마다 새로 솟는 적은 이름이 겹쳐 줄이 늘기만 한다.
function battleReport(state) {
  return state.units
    .filter((unit) => unit.side === 'ally')
    .map((unit) => ({
      uid: unit.uid, name: unit.name, job: unit.job, level: unit.level, dead: unit.dead,
      dealt: Math.round(unit.tally.dealt),
      taken: Math.round(unit.tally.taken),
      healed: Math.round(unit.tally.healed),
      overheal: Math.round(unit.tally.overheal),
    }));
}

const api = {
  HERO_UID, TICK, WAVE_GAP, lossCauses, finish, giveUp, MARCH_SPEED, MARCH_RECOVER, MARCH_RECOVER_MP, MANA_REGEN_PER_INT,
  rewardOf, dropsOf, battleReport,
  createRng, createBattle, advance, step, drainEvents,
  castSkill, order, playerSkill, startOmen, ANSWER_MANA, usePotion, drink, magicPowerOf, rollCrit, applyDamage, applyHeal, addDot, addZone, addAura,
  hero, skillSlot, resolveTarget, moveToward, giveMana, zoneX, knockback,
  startCast, tickCast, cancelCast, runUnitSkill, resolvePlayerSkill, stun, stunned, confuse, confused,
  STATUS_KINDS, statusesOf,
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.HealerLogic = api;

})(typeof window !== 'undefined' ? window : globalThis);
