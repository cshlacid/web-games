'use strict';

// 화면과 입력. 규칙은 다른 파일에 있다 — 전투는 logic.js, 동료 판단은 ai.js,
// 성장과 장비는 progress.js, 의뢰 생성은 quests.js, 분배는 loot.js.
// 여기서는 그리기와 누르기만 한다.
(function () {

const D = window.HealerData;
const L = window.HealerLogic;
const AI = window.HealerAI;
const Loot = window.HealerLoot;
const Ach = window.HealerAchievements;
const P = window.HealerProgress;
const Q = window.HealerQuests;
const Items = window.HealerItems;
const X = window.HealerExpedition;
const O = window.HealerOmens;

const t = SharedI18n.t;

// 로직은 사유와 기록을 { code, vars }로 돌려준다. 문장으로 엮는 것은 여기 한 곳이다.
// data.js는 스킬 효과를 조각으로만 돌려준다. 문장으로 엮는 것은 여기다.
function effectText(def) {
  const e = D.skillEffect(def);
  if (!e) return '';
  return mainEffectText(e) + (e.alsoHeal ? t('hl.eff.alsoHeal', { heal: e.alsoHeal }) : '')
    + (e.alsoCleanse ? t('hl.eff.cleanse') : '');
}

function mainEffectText(e) {
  if (e.code === 'hl.eff.ward') return t('hl.eff.ward', e);
  if (e.code === 'hl.eff.aura') {
    return t('hl.eff.aura', {
      where: e.radius ? t('hl.eff.where', { radius: e.radius }) : '',
      stat: t('healer.aura.' + e.stat) || e.stat,
      mul: e.mul, duration: e.duration,
      bleed: e.tick ? t('hl.eff.bleed', { tick: e.tick }) : '',
    });
  }
  if (e.code === 'hl.eff.confuse') {
    return t('hl.eff.confuse', {
      where: e.radius ? t('hl.eff.confuseWhere', { radius: e.radius }) : '',
      duration: e.duration,
    });
  }
  if (e.code === 'hl.eff.damage') {
    return e.radius ? t('hl.eff.damageArea', e) : t('hl.eff.damage', e);
  }
  if (e.code === 'hl.eff.heal') {
    const vars = { ...e, cleanse: e.cleanse ? t('hl.eff.cleanse') : '' };
    return e.radius ? t('hl.eff.healArea', vars) : t('hl.eff.heal', vars);
  }
  if (e.code === 'hl.eff.tick') {
    return t('hl.eff.tick', {
      where: e.radius ? t('hl.eff.tickWhere', { radius: e.radius }) : '',
      tick: e.tick, duration: e.duration, total: e.total,
      kind: t(e.harm ? 'hl.wordDamage' : 'hl.wordHeal'),
    });
  }
  return t(e.code, e);
}

const msg = (v) => {
  // 로직의 까닭은 열쇠 하나(`'hl.why.noGold'`)이거나 열쇠와 조각(`{ code, vars }`)이다.
  // 열쇠를 그대로 돌려주면 화면에 열쇠가 찍힌다.
  if (typeof v === 'string') return /^(hl|healer)\./.test(v) ? t(v) : v;
  // 열쇠 없이 글자만 든 이벤트(동료의 시전, 무리 이동)는 그 글자를 쓴다. 이벤트를 통째로
  // 돌려주면 로그에 `[object Object]`가 찍혔다.
  if (v && typeof v === 'object' && !v.code && v.text != null) return msg(v.text);
  if (!v || typeof v !== 'object' || !v.code) return v;
  // 조각이 또 열쇠인 자리가 있다(퀘스트 이름) — 값이 'hl.' 꼴이면 한 번 더 푼다.
  const vars = {};
  for (const [key, value] of Object.entries(v.vars || {})) {
    vars[key] = typeof value === 'string' && /^(hl|healer)\./.test(value) ? t(value) : value;
  }
  return t(v.code, vars);
};

const Roster = window.HealerRoster;
const Rep = window.HealerRep;
const Hire = window.HealerHire;
const Shop = window.HealerShop;
const Sprites = window.HealerSprites;
const Icons = window.HealerIcons;
const Scenes = window.HealerScenes;
const sound = window.HealerSound;

const $ = (id) => document.getElementById(id);
// **화면에 나오는 숫자는 전부 여기를 거친다**(천 단위 쉼표). 규칙은 `data.js`에
// 있다 — 아이템 옵션 글자(`STATS`의 `fmt`)와 전투가 내보내는 글자도 같은 것을
// 쓰므로, 화면마다 다른 모양의 숫자가 생기지 않는다.
const num = D.num;
const el = (tag, cls) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  return node;
};
const text = (tag, cls, value) => {
  const node = el(tag, cls);
  node.textContent = value;
  return node;
};
// 아이콘은 글자가 아니라 그림이다. `currentColor`로 그리므로 놓인 자리의 색을
// 그대로 입는다 — 스킬 종류 색이 아이콘에 걸리는 것이 그 때문이다.
const icon = (name, cls) => {
  const node = el('span', `ico-box${cls ? ` ${cls}` : ''}`);
  node.innerHTML = Icons.svg(name);
  return node;
};

const app = {
  screen: 'home',
  tab: 'quest',
  // 캐릭터 화면 안의 갈래. 저장본에 남기지 않는다 — 어디를 보고 있었는지는
  // 다음에 켰을 때 이어 갈 것이 아니다.
  charPage: 'stats',
  // 퀘스트 탭의 갈래. 원정이 큰길이라 먼저 선다.
  road: 'trail',
  progress: P.load(),
  quests: [],
  quest: null,
  candidates: [],
  party: [],
  skills: [],
  lootMethod: Loot.DEFAULT,
  // 이번 편성의 계약. 후보 전원에 대해 한 번에 내고(이름 → 계약), 데려간
  // 동료의 것만 전투 뒤 정산에 쓴다. 전투가 시작할 때 굳는다 — 결과 화면에서
  // 다시 계산하면 부른 값과 준 값이 갈린다.
  wages: new Map(),
  // 부른 값에 얹어 주기로 한 몫(이름 → 골드). 기획서 14장의 만족도가 여기서 온다.
  tips: {},
  // 마지막으로 재련한 결과 한 줄. 저장본에 남기지 않는다 — 다음에 켰을 때 이어
  // 볼 것이 아니고, 화면이 다시 그려지는 동안만 필요하다.
  reforged: '',
  contracts: [],
  battle: null,
  halted: false,
  aiming: null,
  paused: false,
  // 주인공 위험 경고를 이미 울렸는지. 매 프레임 다시 울리지 않게 한다.
  danger: false,
  // 상세를 열어 둔 동료. 열어 둔 채로 데려가기를 눌렀을 때 단추 글씨를 고친다.
  member: null,
  result: null,
};

function persist() {
  P.save(app.progress);
}

// --- 화면 전환 ---------------------------------------------------------

const SCREENS = {
  home: { node: 'screen-home', name: t('hl.step.guild'), note: '', back: null, tabs: true },
  party: { node: 'screen-party', name: t('hl.step.party'), note: t('hl.step.partyNote'), back: 'home' },
  battle: { node: 'screen-battle', name: t('hl.step.battle'), note: '', back: null },
  result: { node: 'screen-result', name: t('hl.step.result'), note: '', back: null },
};

function show(name, note) {
  app.screen = name;
  // 곡은 화면을 따라간다. 결과 화면을 길드 쪽에 붙인 것은, 전투가 끝났는데도
  // 몰아치는 곡이 계속 도는 것이 이긴 판에서든 진 판에서든 어색하기 때문이다.
  sound.setTrack(name === 'battle' ? 'battle' : 'lobby');
  // 동료 상세는 편성 화면의 것이다. 화면을 옮기면서 닫지 않으면 전투 위에 떠 있다.
  if (name !== 'party') closeMember();
  for (const [key, screen] of Object.entries(SCREENS)) $(screen.node).hidden = key !== name;
  const screen = SCREENS[name];
  $('step-name').textContent = screen.name;
  $('step-note').textContent = note == null ? screen.note : note;
  $('step-back').hidden = !screen.back;
  $('tabbar').hidden = !screen.tabs;
}

$('step-back').addEventListener('click', () => {
  sound.play('click');
  openHome();
});

// 캐릭터 화면의 갈래 고르기. **점수가 남아 있으면 그 갈래에 표시를 단다** —
// 갈래로 나누면서 생긴 값이 "다른 화면에 있는 것을 못 본다"라, 레벨이 올랐는데
// 점수를 안 쓰고 지나가는 일이 그대로 늘어난다.
function openCharPage(page) {
  if (page) app.charPage = page;
  const left = {
    stats: P.freePoints(app.progress),
    skill: P.freeSkillPoints(app.progress),
    gear: 0,
  };
  for (const button of $('char-tabs').children) {
    const name = button.dataset.page;
    button.setAttribute('aria-pressed', String(name === app.charPage));
    button.classList.toggle('has-point', left[name] > 0);
    $(`char-page-${name}`).hidden = name !== app.charPage;
  }
}

for (const button of $('char-tabs').children) {
  button.addEventListener('click', () => {
    sound.play('click');
    openCharPage(button.dataset.page);
    window.scrollTo(0, 0);
  });
}

function renderAchievements() {
  const list = $('achievements');
  list.textContent = '';
  const got = app.progress.achieved || {};
  $('ach-count').textContent = `${Ach.count(app.progress)} / ${Ach.LIST.length}`;
  for (const a of Ach.LIST) {
    const row = el('li', got[a.id] ? 'done' : '');
    row.append(icon(got[a.id] ? 'check' : 'lock'));
    const body = el('div', 'pick-body');
    body.append(text('b', null, t(`hl.ach.${a.id}.name`)));
    body.append(text('div', 'pick-sub', t(`hl.ach.${a.id}.desc`)));
    row.append(body);
    list.append(row);
  }
}

// 아래 탭의 캐릭터에 쓰지 않은 점수 표시.
function markPoints() {
  const left = P.freePoints(app.progress) + P.freeSkillPoints(app.progress);
  const button = $('tabbar').querySelector('[data-tab="character"]');
  if (button) button.classList.toggle('has-point', left > 0);
}

function openHome(tab) {
  if (tab) app.tab = tab;
  $('tab-quest').hidden = app.tab !== 'quest';
  $('tab-character').hidden = app.tab !== 'character';
  for (const button of $('tabbar').children) {
    button.setAttribute('aria-pressed', String(button.dataset.tab === app.tab));
  }
  markPoints();
  $('tab-shop').hidden = app.tab !== 'shop';
  if (app.tab === 'quest') openRoad();
  else if (app.tab === 'shop') renderShop();
  else renderCharacter();

  const notes = {
    quest: app.road === 'trail' ? t('hl.x.title') : t('hl.board'),
    character: t('hl.charLv', { n: app.progress.charLevel }),
    shop: t('hl.gold', { n: num(app.progress.gold) }),
  };
  show('home', notes[app.tab]);
}

for (const button of $('tabbar').children) {
  button.addEventListener('click', () => {
    sound.play('click');
    openHome(button.dataset.tab);
  });
}

// 탭 아이콘은 HTML에 이름만 적어 두고 여기서 그린다. 경로를 HTML에도 적으면
// 같은 그림이 두 곳에 생겨 한쪽만 고치는 일이 난다.
for (const slot of document.querySelectorAll('[data-icon]')) {
  slot.innerHTML = Icons.svg(slot.dataset.icon);
}

// --- 원정 ---------------------------------------------------------------

function openRoad(road) {
  if (road) app.road = road;
  for (const button of $('road-tabs').children) {
    button.setAttribute('aria-pressed', String(button.dataset.road === app.road));
  }
  $('road-trail').hidden = app.road !== 'trail';
  $('road-board').hidden = app.road !== 'board';
  if (app.road === 'trail') renderTrail();
  else renderQuests();
}

for (const button of $('road-tabs').children) {
  button.addEventListener('click', () => {
    sound.play('click');
    openHome('quest');
    openRoad(button.dataset.road);
  });
}

const starRow = (got) => {
  const row = el('span', 'star-row');
  for (let i = 0; i < X.STARS; i++) row.append(icon('star', i < got ? 'on' : ''));
  return row;
};

// 이 판에 오는 수. 아이콘과 이름만 두고, 어떻게 받는지는 편성 화면이 적는다.
function omenTags(ids) {
  const row = el('span', 'omen-tags');
  for (const id of ids) {
    const def = O.BY_ID[id];
    const tag = el('span', `tag omen-tag ${id}`);
    tag.append(icon(def.icon));
    tag.append(document.createTextNode(def.name));
    row.append(tag);
  }
  return row;
}

function openStage(stage) {
  sound.play('click');
  openParty(X.questOf(stage, app.progress.expedition));
}

function renderTrail() {
  const exp = app.progress.expedition;
  const now = X.current(exp);
  const box = $('next-stage');
  box.textContent = '';

  const head = el('div', 'panel-head');
  head.append(text('h2', null, now ? t('hl.x.now') : t('hl.x.done')));
  const stars = el('span', 'count star-total');
  stars.append(icon('star', 'on'));
  stars.append(document.createTextNode(`${X.total(exp)} / ${X.STAGES.length * X.STARS}`));
  head.append(stars);
  box.append(head);
  if (now) {
    const banner = el('div', 'stage-scene');
    banner.innerHTML = Scenes.svg(D.REGIONS[now.region].scene, 977 + now.level);
    const lead = now.waves[now.waves.length - 1][0];
    const foe = avatar(D.ENEMIES[lead].sprite, 'list');
    foe.classList.add('stage-foe');
    banner.append(foe);
    const over = el('div', 'stage-over');
    over.append(text('b', null, `${now.id} ${t('hl.x.' + now.id)}`));
    const gap = now.level - app.progress.charLevel;
    over.append(text('span', null, t('hl.x.level', { n: now.level, mine: app.progress.charLevel })));
    banner.append(over);
    box.append(banner);
    box.append(omenTags(now.omens));
    // 두 레벨 넘게 모자라면 샛길을 알려 준다. 막지는 않는다.
    if (gap >= 2) box.append(text('p', 'panel-note', t('hl.x.under')));
    const go = text('button', 'btn primary', t('hl.x.go'));
    go.type = 'button';
    go.addEventListener('click', () => openStage(now));
    box.append(go);
  } else {
    box.append(text('p', 'panel-note', t('hl.x.doneNote')));
  }

  const list = $('trail');
  list.textContent = '';
  for (const part of X.PLAN) {
    const stages = X.STAGES.filter((stage) => stage.region === part.region);
    const panel = el('div', 'panel trail-region');
    const top = el('div', 'panel-head');
    top.append(text('h2', null, D.REGIONS[part.region].name));
    top.append(omenTags(D.REGIONS[part.region].omens.slice(0, 1)));
    panel.append(top);
    const row = el('div', 'nodes');
    for (const stage of stages) {
      const open = X.isOpen(exp, stage);
      const button = el('button', `node${stage.boss ? ' boss' : ''}${stage === now ? ' now' : ''}`);
      button.type = 'button';
      button.disabled = !open;
      button.setAttribute('aria-label', `${stage.id} ${t('hl.x.' + stage.id)}`);
      if (stage.boss) button.append(avatar(D.ENEMIES[stage.waves[stage.waves.length - 1][0]].sprite, 'head'));
      else button.append(open ? text('b', null, String(stages.indexOf(stage) + 1)) : icon('lock'));
      button.append(starRow(X.starsOf(exp, stage)));
      button.append(text('small', null, `Lv ${stage.level}`));
      button.addEventListener('click', () => openStage(stage));
      row.append(button);
    }
    panel.append(row);
    list.append(panel);
  }
}

// --- 퀘스트 게시판 -----------------------------------------------------

function refreshQuests() {
  // **게시판의 상한을 평판이 정한다.** 무명인 힐러에게 길드가 영웅급 의뢰를
  // 내주지 않는다는 것이 기획서의 뜻이고, 이 게임에서 "상위 콘텐츠"라고 부를 수
  // 있는 것은 의뢰의 난이도뿐이다.
  app.quests = Q.generate(app.progress.charLevel, app.progress.questSeed,
    Rep.questGap(Rep.repValue(app.progress)));
}

// 평판 한 줄. **막대까지 그리는 것은** 숫자만 두면 지금이 어디쯤인지가 단계
// 표를 외운 사람에게만 보이기 때문이다. 다음 단계에서 무엇이 열리는지도 함께
// 적는다 — 평판을 올릴 이유가 화면에 없으면 그냥 지나가는 숫자가 된다.
function renderRep(box, rep) {
  box.textContent = '';
  const at = Rep.repProgress(rep);

  const head = el('div', 'rep-head');
  head.append(icon('crest'));
  head.append(text('b', null, at.stage.name));
  head.append(text('span', 'why', num(rep)));
  box.append(head);

  const bar = el('div', 'rep-bar');
  const fill = el('span');
  // 마지막 단계에는 다음이 없다. 나눌 것이 없으므로 가득 채운다.
  fill.style.width = `${at.need ? Math.round((at.have / at.need) * 100) : 100}%`;
  bar.append(fill);
  box.append(bar);

  box.append(text('p', 'rep-note', at.next
    ? t('hl.repNext', { name: at.next.name, n: num(at.need - at.have), gap: at.stage.questGap })
    : t('hl.repMax', { gap: at.stage.questGap })));
}

function enemyCounts(quest) {
  const counts = {};
  for (const wave of quest.waves) {
    for (const id of wave) counts[id] = (counts[id] || 0) + 1;
  }
  return Object.entries(counts).map(([id, n]) => `${D.ENEMIES[id].name} ×${n}`);
}

// 적정 레벨과 내 레벨의 차이. 숫자만 보여 주면 그것이 쉬운지 어려운지를 매번
// 머리로 빼야 한다.
function difficultyOf(quest) {
  const gap = quest.level - app.progress.charLevel;
  if (gap <= -2) return { cls: 'easy', label: t('hl.feel.easy') };
  if (gap <= 1) return { cls: 'fair', label: t('hl.feel.fit') };
  if (gap <= 3) return { cls: 'hard', label: t('hl.feel.hard') };
  return { cls: 'deadly', label: t('hl.feel.deadly') };
}

function renderQuests() {
  if (!app.quests.length) refreshQuests();
  renderRep($('rep'), Rep.repValue(app.progress));
  const list = $('quests');
  list.textContent = '';

  for (const quest of app.quests) {
    const mood = difficultyOf(quest);
    const button = el('button', 'quest');
    button.type = 'button';

    const title = el('div', 'quest-title');
    title.append(text('b', null, msg(quest.name)));
    title.append(text('span', `level ${mood.cls}`, `Lv ${quest.level} · ${mood.label}`));
    button.append(title);

    button.append(text('p', 'quest-desc', msg(quest.desc)));

    const meta = el('div', 'quest-meta');
    meta.append(text('span', 'tag place', t('hl.scene.' + quest.scene)));
    for (const label of enemyCounts(quest)) meta.append(text('span', 'tag', label));
    // **적힌 골드는 파티가 나눌 몫이다.** 그냥 숫자만 두면 그만큼이 지갑에
    // 들어오는 것으로 읽힌다.
    meta.append(text('span', 'tag gold',
      t('hl.questReward', { gold: num(quest.guildReward.gold), exp: num(quest.guildReward.exp) })));
    // 전리품 목록은 미리 알 수 없다 — 쓰러뜨린 적에게서 굴려진다. 게시판이
    // 말할 수 있는 것은 어떤 적이 나오는가까지다.
    meta.append(text('span', `tag rank-${quest.rank}`, t('hl.rankAppears', { rank: D.RANKS[quest.rank].name })));
    if (quest.mod) meta.prepend(modTag(quest.mod));
    button.append(meta);
    button.append(omenTags(quest.omens));

    button.addEventListener('click', () => {
      sound.play('click');
      openParty(quest);
    });

    const item = el('li');
    item.append(button);
    list.append(item);
  }
}

$('refresh').addEventListener('click', () => {
  sound.play('click');
  app.progress.questSeed = (Math.random() * 1e9) | 0;
  persist();
  refreshQuests();
  renderQuests();
});

// --- 캐릭터 -----------------------------------------------------------

function levelRow(label, level, exp, toNext) {
  const row = el('li', 'level-row');
  row.append(text('b', null, label));
  row.append(text('span', 'lv', `Lv ${level}`));
  const bar = el('div', 'bar exp');
  const fill = el('span');
  fill.style.width = `${toNext ? Math.min(100, (exp / toNext) * 100) : 100}%`;
  bar.append(fill);
  row.append(bar);
  row.append(text('small', null, toNext ? `${num(exp)} / ${num(toNext)}` : t('hl.max')));
  return row;
}

// 어느 능력치가 올리는지를 이름 옆에 적는다. 물리와 마법을 한 줄로 묶어 두었을
// 때에는 지능을 올린 것이 무엇을 올렸는지가 화면에 없었다.
//
// **회복력과 마법 공격력은 둘 다 지능에서 나오고 계수가 다르다**(회복 쪽이
// 가파르다). 한 줄로 적으면 그 차이가 보이지 않는다.
const STAT_LABELS = {
  hp: t('hl.statHp'),
  mp: t('hl.statMp'),
  // 주인공도 마나가 떨어지면 기본 공격을 한다. 쓰지 않는 수치가 아니므로 적는다.
  atk: t('hl.statPhys'),
  spell: t('hl.statMagic'),
  heal: t('hl.statHeal'),
  crit: t('hl.statCrit'),
  critDamage: t('hl.statCritDmg'),
  dodge: t('hl.statDodge'),
  armor: t('hl.statArmor'),
};

function statText(key, value) {
  if (key === 'heal' || key === 'armor' || key === 'critDamage' || key === 'spell') {
    return `×${value.toFixed(2)}`;
  }
  if (key === 'dodge' || key === 'crit') return `${(value * 100).toFixed(1)}%`;
  return num(Math.round(value));
}

// 능력치 한 줄. 남은 점수가 있으면 오른쪽에 넣는 단추가 붙는다.
function renderAttrs() {
  const progress = app.progress;
  const own = P.attrs(progress);
  // 장비가 얹어 준 몫은 따로 센다. 합쳐 놓으면 점수를 어디에 넣었는지도, 장비를
  // 벗으면 얼마가 빠지는지도 알 수 없다.
  const gear = P.gearAttrs(progress);
  const left = P.freePoints(progress);
  $('attr-points').textContent = left ? t('hl.pointsLeft', { n: num(left) }) : t('hl.noPoints');

  const list = $('char-attrs');
  list.textContent = '';
  for (const attr of Object.values(D.ATTRS)) {
    const row = el('li', 'attr-row');
    const body = el('div', 'pick-body');
    const name = el('div', 'pick-name');
    name.append(document.createTextNode(attr.name));
    // 자동으로 오른 몫과 내가 넣은 몫을 나눠 보여 준다. 합쳐서 보여 주면
    // 점수를 어디에 넣었는지 알 수 없다.
    const put = progress.spent[attr.id] || 0;
    if (put) name.append(text('span', 'job', t('hl.invested', { n: num(put) })));
    const worn = Math.round(gear[attr.id] || 0);
    if (worn) name.append(text('span', 'job gear', t('hl.fromGear', { n: num(worn) })));
    body.append(name);
    body.append(text('div', 'pick-sub', attr.effect));
    row.append(body);
    row.append(text('b', 'attr-value', num(own[attr.id] + worn)));

    const add = el('button', 'attr-add');
    add.type = 'button';
    add.append(icon('plus'));
    add.disabled = left <= 0;
    add.setAttribute('aria-label', t('hl.raiseAttr', { name: attr.name }));
    add.addEventListener('click', () => {
      const spent = P.spendPoint(progress, attr.id);
      sound.play(spent.ok ? 'click' : 'deny');
      if (!spent.ok) return;
      persist();
      renderCharacter();
    });
    row.append(add);
    list.append(row);
  }
}

function renderCharacter() {
  markPoints();
  const progress = app.progress;
  // 판 밖에서 채워지는 이정표(강화, 친구, 상위 계열)도 여기서 본다.
  if (Ach.check(progress, null).length) persist();
  renderAchievements();
  const stats = P.stats(progress);
  const max = progress.charLevel >= D.LEVEL.maxLevel;

  const job = D.heroJob(progress.job);
  const jobSlot = $('char-job');
  jobSlot.textContent = '';
  jobSlot.append(jobTag('healer', job.spec, D.HERO.race));

  $('char-gold').textContent = t('hl.gold', { n: num(progress.gold) });

  const levels = $('char-levels');
  levels.textContent = '';
  levels.append(levelRow(t('hl.charTab'), progress.charLevel, progress.charExp,
    max ? 0 : D.LEVEL.charExpTo(progress.charLevel)));
  // 직업 레벨은 계열마다 따로 쌓이고 상한도 계열이 정한다. 이름을 '힐러'로
  // 두면 계열을 바꿔도 같은 줄로 보인다.
  const jobLv = P.jobLevel(progress);
  const jobMax = D.jobMaxLevel(progress.job);
  levels.append(levelRow(`${job.name} (${jobLv}/${jobMax})`, jobLv, P.jobExpOf(progress),
    jobLv >= jobMax ? 0 : D.LEVEL.jobExpTo(jobLv)));

  const statList = $('char-stats');
  statList.textContent = '';
  // **전투력이 맨 위다.** 아래 아홉 줄을 머리로 접은 값이라, 아래에 두면 다 읽고
  // 나서야 나온다. 역할 안에서 읽는 값이므로 역할 이름을 옆에 적는다 — 그것이
  // 없으면 동료의 숫자와 그냥 견주게 된다.
  const powerRow = el('li', 'power-row');
  powerRow.append(text('span', null, t('hl.power', { role: D.JOBS[D.HERO.job].name })));
  powerRow.append(text('b', 'stat-value', num(P.power(progress))));
  statList.append(powerRow);
  for (const [key, label] of Object.entries(STAT_LABELS)) {
    const row = el('li');
    row.append(text('span', null, label));
    row.append(text('b', 'stat-value', statText(key, stats[key])));
    statList.append(row);
  }

  const slots = $('char-slots');
  slots.textContent = '';
  for (const slot of Object.values(D.SLOTS)) {
    const item = progress.equipped[slot.id];
    const button = el('button', 'slot-row');
    button.type = 'button';
    button.disabled = !item;
    button.append(text('span', 'slot-name', slot.name));
    if (item) {
      button.append(icon(D.GEAR[item.defId].icon, 'icon'));
      button.append(itemName(item, 'item-name'));
      button.append(text('span', 'why', Items.summary(item)));
    } else {
      button.append(text('span', 'item-name empty', t('hl.empty')));
    }
    button.addEventListener('click', () => {
      sound.play('click');
      P.unequip(progress, slot.id);
      persist();
      renderCharacter();
    });
    const row = el('li');
    row.append(button);
    slots.append(row);
  }

  renderAttrs();
  renderPotions();
  renderInventory();

  renderJobs();

  const skills = $('char-skills');
  skills.textContent = '';
  const open = new Set(P.unlockedSkills(progress).map((def) => def.id));
  const points = P.freeSkillPoints(progress);
  for (const base of D.heroSkillsOf(progress.job)) {
    const isOpen = open.has(base.id);
    const level = P.skillLevel(progress, base.id);
    const known = level > 0;
    const def = P.skillDef(progress, base.id);

    const row = el('li', isOpen ? 'skill-row' : 'skill-row locked');
    row.append(icon(isOpen ? base.icon : 'lock', 'icon'));
    const body = el('div', 'pick-body');
    const name = el('div', 'pick-name');
    name.append(document.createTextNode(base.name));
    name.append(text('span', 'job', base.type));
    // 레벨을 이름 옆에 적는다. 효과 줄에만 두면 어느 스킬에 점수를 넣었는지
    // 목록을 훑어서는 알 수 없다. **아직 안 배운 것은 레벨이 아니라 그렇게 적는다.**
    if (known) name.append(text('span', 'job', `Lv ${level} / ${D.SKILL.max}`));
    else if (isOpen) name.append(text('span', 'job', t('hl.notLearned')));
    body.append(name);
    body.append(text('div', 'pick-sub',
      isOpen ? base.desc : t('hl.unlockAt', { job: job.name, n: base.unlock })));
    if (isOpen) {
      // 지금 레벨에서 실제로 얼마를 하는지. 정의에 적힌 문장만으로는 점수를
      // 넣은 것이 화면에 보이지 않는다.
      body.append(text('div', 'pick-sub', t('hl.effectMana', { effect: effectText(def), mp: def.mp || 0 })));
      // 시전 시간과 사거리는 등록 화면에서 고르는 근거다. 캐스팅 스킬은 외우는
      // 동안 아무것도 못 하고 움직이면 취소되므로, 회복량만 보고 고르면 안 된다.
      body.append(text('div', 'pick-sub dim', castLine(base)));
    }
    row.append(body);

    if (isOpen) {
      // **배우는 것과 올리는 것이 같은 점수를 쓴다.** 단추를 하나로 두면 처음
      // 누르는 것이 무슨 일인지 알 수 없어, 아직 안 배운 스킬에는 이름을 적는다.
      const add = el('button', known ? 'attr-add' : 'attr-add learn');
      add.type = 'button';
      if (known) add.append(icon('plus'));
      else add.textContent = t('hl.learn');
      add.disabled = points <= 0 || level >= D.SKILL.max;
      add.setAttribute('aria-label', known ? t('hl.raiseSkill', { name: base.name }) : t('hl.learnSkill', { name: base.name }));
      add.addEventListener('click', () => {
        const spent = known ? P.raiseSkill(progress, base.id) : P.learnSkill(progress, base.id);
        sound.play(spent.ok ? 'click' : 'deny');
        if (!spent.ok) return;
        // 새로 배운 것이 등록 칸에 들어갔다(`P.learnSkill`). 화면이 들고 있는 것도 맞춘다.
        if (!known) app.skills = progress.skills.slice();
        persist();
        renderCharacter();
      });
      row.append(add);
    }
    skills.append(row);
  }
  // **다른 계열에서 배운 것도 전투에 들고 갈 수 있다.** 여기에 적지 않으면 편성
  // 화면에만 나타나, 무엇을 들고 갈 수 있는지 캐릭터 창에서는 알 수 없다.
  // 올리는 단추는 없다 — 점수는 그 계열 것이라 지금 계열에서는 쓸 수 없다.
  const others = P.learnedSkills(progress).filter((def) => def.job !== progress.job);
  const kept = $('char-kept');
  kept.textContent = '';
  kept.hidden = !others.length;
  for (const base of others) {
    const row = el('li', 'skill-row');
    row.append(icon(base.icon, 'icon'));
    const body = el('div', 'pick-body');
    const name = el('div', 'pick-name');
    name.append(document.createTextNode(base.name));
    name.append(text('span', 'job', D.heroJob(base.job).name));
    name.append(text('span', 'job', `Lv ${P.skillLevel(progress, base.id)}`));
    body.append(name);
    body.append(text('div', 'pick-sub', effectText(P.skillDef(progress, base.id))));
    row.append(body);
    kept.append(row);
  }

  $('skill-points').textContent = points ? t('hl.pointsLeft', { n: num(points) }) : t('hl.noPoints');
  $('skill-open').textContent = `${P.learnedSkills(progress).length} / ${D.heroSkillsOf(progress.job).length}`;

  // 갈래와 그 위의 점수 표시는 화면을 다시 그릴 때마다 함께 맞춘다. 점수를 쓰는
  // 단추가 전부 renderCharacter를 다시 부르므로 여기 한 곳이면 된다.
  openCharPage();
}



// 고를 수 있는 계열. **회복 계열만 있다** — 자료에 그것만 적혀 있고, 화면은
// 표를 그대로 그린다.
//
// 지금 계열도 목록에 남긴다. 빠지면 무엇을 맡고 있는지가 이 자리에서 사라지고,
// 계열마다 따로 쌓인 레벨을 견줄 수도 없다.
function renderJobs() {
  const progress = app.progress;
  const box = $('char-jobs');
  box.textContent = '';
  for (const job of Object.values(D.HERO_JOBS)) {
    const now = progress.job === job.id;
    const can = P.canChangeJob(progress, job.id);
    const level = (progress.jobs || {})[job.id];
    const button = el('button', 'job-card');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(now));
    button.disabled = now || !can.ok;

    const head = el('div', 'pick-name');
    head.append(document.createTextNode(job.name));
    // 겪어 본 계열만 레벨을 적는다. 안 겪은 계열에 "Lv 1"을 적으면 이미 맡아 본
    // 것으로 보인다.
    if (level) head.append(text('span', 'job', `Lv ${level.level} / ${job.maxLevel}`));
    button.append(head);
    button.append(text('div', 'pick-sub', job.desc));
    button.append(text('div', 'pick-sub dim',
      now ? t('hl.nowJob') : can.ok ? t('hl.canChange') : msg(can.reason)));

    button.addEventListener('click', () => {
      const moved = P.changeJob(progress, job.id);
      sound.play(moved.ok ? 'click' : 'deny');
      if (!moved.ok) return;
      // 등록해 둔 다섯이 앞 계열의 것이라 걸러졌다. 화면이 들고 있는 것도 맞춘다.
      app.skills = progress.skills.slice();
      persist();
      renderCharacter();
    });
    box.append(button);
  }
}

// 스킬 하나의 시전 시간과 사거리. 아군·적 스킬과 주인공 스킬이 같은 형태로
// 적혀 있어 한 함수로 쓴다.
function castLine(def) {
  const cast = def.cast ? t('hl.castTime', { n: def.cast }) : t('hl.instant');
  return def.range ? t('hl.castRange', { cast, range: def.range }) : cast;
}

// 지금 낀 것과 견준 차이. 이걸 보여 주지 않으면 갈아 끼울지 말지를 매번 머리로
// 계산해야 하고, 결국 아무도 계산하지 않는다.
// 지금 낀 것과의 차이. 화살표로 좋고 나쁨을 적어 봤더니 "받는 피해 ▲3%"가
// 피해가 늘어난 것처럼 읽혔다. 부호를 그대로 적는 편이 모든 스탯에서 헷갈리지
// 않는다 — 받는 피해가 −3%인 것은 그 자체로 좋다는 뜻이다.
function diffSummary(compare) {
  if (!compare.current) return t('hl.emptySlot');
  const parts = Object.entries(compare.diff).map(([key, value]) => {
    const size = key === 'hp' || key === 'mp'
      ? num(Math.round(Math.abs(value)))
      : `${num(Math.round(Math.abs(value) * 100))}%`;
    return `${D.STATS[key].name} ${value > 0 ? '+' : '−'}${size}`;
  });
  return parts.length ? t('hl.vsWorn', { parts: parts.join(' · ') }) : t('hl.noDiff');
}

// **전투력 증감이 옵션 줄의 결론이다.** "최대 체력 +33 · 회피 +2%"가 나은 것인지
// 매번 머리로 계산해야 했는데, 그 계산이 곧 전투력이다. 옵션 줄을 없애지 않는
// 것은 왜 그렇게 되는지가 거기 있기 때문이다.
function powerSummary(compare) {
  const d = compare.powerDiff;
  if (!d) return null;
  return t('hl.powerDelta', { sign: d > 0 ? '+' : '−', n: num(Math.abs(d)) });
}

// 인벤토리·상점·결과 화면이 같은 줄 모양을 쓴다. action은 오른쪽에 붙는 글자와
// 눌렀을 때 할 일이다 — 장착이든 구매든 판매든 줄 생김새는 같아야 한다.
function itemButton(item, action) {
  const def = D.GEAR[item.defId];
  const compare = P.compare(app.progress, item);

  const button = el('button', `item ${compare.upgrade ? 'better' : ''}`);
  button.type = 'button';
  button.append(icon(def.icon, 'icon'));

  const body = el('div', 'pick-body');
  const name = el('div', 'pick-name');
  name.append(itemName(item));
  name.append(text('span', 'job', D.SLOTS[def.slot].name));
  body.append(name);
  body.append(text('div', 'pick-sub', Items.summary(item)));
  // 지금 낀 것과의 차이. 이걸 보여 주지 않으면 갈아 끼울지를 매번 머리로
  // 계산해야 하고, 결국 아무도 계산하지 않는다.
  const power = powerSummary(compare);
  if (power) body.append(text('div', `pick-sub power-diff ${compare.powerDiff > 0 ? 'up' : 'down'}`, power));
  body.append(text('div', 'pick-sub diff', diffSummary(compare)));
  button.append(body);

  button.append(text('span', 'pick-cost', action.label));
  button.addEventListener('click', action.run);
  return button;
}

function renderPotions() {
  const list = $('char-potions');
  list.textContent = '';
  for (const potion of Object.values(D.POTIONS)) {
    const row = el('li');
    const label = el('span', 'with-ico');
    label.append(icon(potion.icon));
    label.append(document.createTextNode(potion.name));
    row.append(label);
    row.append(text('b', 'stat-value', `${app.progress.potions[potion.id] || 0} / ${D.POTION_MAX}`));
    list.append(row);
  }
}

function renderInventory() {
  const list = $('inventory');
  list.textContent = '';
  $('inv-count').textContent = String(app.progress.inventory.length);

  if (!app.progress.inventory.length) {
    list.append(text('li', 'empty-note', t('hl.bagEmpty')));
    return;
  }

  for (const item of app.progress.inventory) {
    const row = el('li');
    row.append(itemButton(item, {
      label: t('hl.equip'),
      run: () => {
        sound.play('click');
        P.equip(app.progress, item.uid);
        persist();
        renderCharacter();
      },
    }));
    list.append(row);
  }
}

// --- 상점 --------------------------------------------------------------

// 진열대는 화면이 들고 있는다. 씨앗에서 다시 만들 수 있으므로 저장할 필요가
// 없고, 산 물건을 목록에서 빼는 일도 여기서 하면 된다 — 저장 상태에 "산 것"
// 목록을 따로 들고 있는 것보다 낫다.
function shopStock() {
  const key = `${app.progress.charLevel}:${app.progress.shopSeed}`;
  if (!app.stock || app.stock.key !== key) {
    app.stock = Object.assign({ key }, Shop.stock(app.progress.charLevel, app.progress.shopSeed));
  }
  return app.stock;
}

function renderShop() {
  const progress = app.progress;
  const stock = shopStock();
  $('shop-gold').textContent = t('hl.gold', { n: num(progress.gold) });
  $('shop-refresh').textContent = t('hl.refreshStock', { n: num(stock.refreshCost) });
  $('shop-refresh').disabled = progress.gold < stock.refreshCost;

  const potions = $('shop-potions');
  potions.textContent = '';
  for (const entry of stock.potions) {
    const potion = D.POTIONS[entry.id];
    const held = progress.potions[entry.id] || 0;
    const full = held >= D.POTION_MAX;

    const button = el('button', 'item');
    button.type = 'button';
    button.disabled = full || progress.gold < entry.price;
    button.append(icon(potion.icon, 'icon'));
    const body = el('div', 'pick-body');
    const name = el('div', 'pick-name');
    name.append(document.createTextNode(potion.name));
    name.append(text('span', 'job', `${held} / ${D.POTION_MAX}`));
    body.append(name);
    body.append(text('div', 'pick-sub',
      t('hl.potionRestore', {
        stat: D.STATS[potion.restore === 'hp' ? 'hp' : 'mp'].name,
        pct: Math.round(potion.ratio * 100),
      }) + t('hl.potionCd', { n: potion.cd })));
    button.append(body);
    button.append(text('span', 'pick-cost', full ? t('hl.full') : t('hl.priceGold', { n: num(entry.price) })));
    button.addEventListener('click', () => {
      const bought = P.buyPotion(progress, entry.id);
      sound.play(bought.ok ? 'click' : 'deny');
      if (bought.ok) { persist(); renderShop(); }
    });
    const row = el('li');
    row.append(button);
    potions.append(row);
  }

  const gear = $('shop-gear');
  gear.textContent = '';
  if (!stock.gear.length) {
    gear.append(text('li', 'empty-note', t('hl.stockEmpty')));
  }
  for (const item of stock.gear) {
    const price = Items.price(item);
    const row = el('li');
    const button = itemButton(item, {
      label: t('hl.priceGold', { n: num(price) }),
      run: () => {
        const bought = P.buyGear(progress, item);
        sound.play(bought.ok ? 'click' : 'deny');
        if (!bought.ok) return;
        // 산 물건은 진열대에서 빠진다. 남아 있으면 같은 물건을 두 번 사고도
        // 진열대가 그대로라 무엇을 샀는지 알 수 없다.
        stock.gear = stock.gear.filter((entry) => entry !== item);
        persist();
        renderShop();
      },
    });
    button.classList.toggle('afford', progress.gold >= price);
    row.append(button);
    gear.append(row);
  }

  // **재련은 가진 물건 전부에 걸린다** — 장착 중인 것까지. 지금 끼고 있는 것을
  // 손보는 것이 이 자리를 쓰는 첫 번째 이유라, 팔기처럼 인벤토리만 세우면
  // 정작 굴리고 싶은 물건이 목록에 없다.
  const owned = P.equippedItems(progress).concat(progress.inventory)
    .filter((item) => Items.isGear(item));
  const reforgeList = $('shop-reforge');
  reforgeList.textContent = '';
  // 무엇이 바뀌었는지 적는다. 목록만 다시 그리면 굴린 것이 어느 물건이었는지
  // 눈으로 좇아야 한다. **전투 화면의 로그(`note`)는 여기서 보이지 않는다.**
  const rolledNote = $('reforge-note');
  rolledNote.textContent = app.reforged || '';
  rolledNote.hidden = !app.reforged;
  $('reforge-count').textContent = String(owned.length);
  if (!owned.length) {
    reforgeList.append(text('li', 'empty-note', t('hl.noReforge')));
  }
  for (const item of owned) {
    const cost = Items.reforgePrice(item);
    const row = el('li');
    const button = itemButton(item, {
      label: t('hl.reforgeFor', { n: num(cost) }),
      run: () => {
        const before = Items.summary(item);
        const rolled = P.reforge(progress, item.uid);
        sound.play(rolled.ok ? 'click' : 'deny');
        if (!rolled.ok) return;
        app.reforged = `${Items.name(item)} · ${before} → ${Items.summary(item)}`;
        persist();
        renderShop();
      },
    });
    button.disabled = progress.gold < cost;
    row.append(button);
    reforgeList.append(row);
  }

  const enhanceList = $('shop-enhance');
  enhanceList.textContent = '';
  const worn = P.equippedItems(progress).filter((item) => Items.isGear(item));
  if (!worn.length) enhanceList.append(text('li', 'empty-note', t('hl.noEnhance')));
  for (const item of worn) {
    const maxed = Items.plusOf(item) >= Items.PLUS_MAX;
    const cost = Items.enhancePrice(item);
    const row = el('li');
    const button = itemButton(item, {
      label: maxed ? t('hl.max') : t('hl.enhanceFor', { n: num(cost) }),
      run: () => {
        const done = P.enhance(progress, item.uid);
        sound.play(done.ok ? 'click' : 'deny');
        if (!done.ok) return;
        persist();
        renderShop();
      },
    });
    button.disabled = maxed || progress.gold < cost;
    row.append(button);
    enhanceList.append(row);
  }

  // 쓰지 않을 것을 한 번에. 다른 직업의 장비는 선물로 남긴다(`P.junk`).
  const junk = P.junk(progress);
  const junkGold = junk.reduce((sum, item) => sum + Items.sellPrice(item), 0);
  $('sell-junk').hidden = junk.length < 2;
  $('sell-junk').textContent = t('hl.sellJunk', { n: junk.length, gold: num(junkGold) });

  const sellList = $('shop-sell');
  sellList.textContent = '';
  $('sell-count').textContent = String(progress.inventory.length);
  if (!progress.inventory.length) {
    sellList.append(text('li', 'empty-note', t('hl.noSell')));
  }
  for (const item of progress.inventory) {
    const row = el('li');
    row.append(itemButton(item, {
      label: t('hl.sellFor', { n: num(Items.sellPrice(item)) }),
      run: () => {
        sound.play('click');
        P.sell(progress, item.uid);
        persist();
        renderShop();
      },
    }));
    sellList.append(row);
  }
}

$('sell-junk').addEventListener('click', () => {
  sound.play('click');
  P.sellJunk(app.progress);
  persist();
  renderShop();
});

$('shop-refresh').addEventListener('click', () => {
  const paid = P.spend(app.progress, Shop.refreshCost(app.progress.charLevel));
  sound.play(paid.ok ? 'click' : 'deny');
  if (!paid.ok) return;
  app.progress.shopSeed = (Math.random() * 1e9) | 0;
  persist();
  renderShop();
});

// --- 편성 --------------------------------------------------------------

// 그림 파일로 그리는 유닛(주인공)의 몸통. 시트를 통째로 넣고 상자로 잘라
// 보여 준다 — `background-position`을 %로 잡으면 요소 크기에 따라 계산이
// 달라지지만, 이렇게 하면 칸 하나가 늘 정확히 들어맞는다.
function sheetBody(kind, cls, cropName) {
  const info = Sprites.sheet(kind);
  // 클래스 이름이 `sheet`이면 동료 상세 시트(`position: fixed`)와 부딪힌다.
  const crop = cropOf(info, cropName);
  const wrap = el('span', `${cls} filmstrip`);
  wrap.dataset.kind = kind;
  wrap.dataset.crop = cropName || 'full';
  // 상자의 가로세로비는 **잘라 낸 자리**의 비율이다. 칸 전체로 두면 머리만
  // 보여 줄 때 얼굴이 납작해진다.
  wrap.style.aspectRatio = `${info.cell.w * crop.w} / ${info.cell.h * crop.h}`;
  const img = el('img');
  img.src = info.src;
  img.alt = '';
  img.style.width = `${(info.cols * 100) / crop.w}%`;
  img.style.height = `${(info.rows * 100) / crop.h}%`;
  wrap.append(img);
  wrap.dataset.clip = '';
  setFrame(wrap, 0, 0);
  return wrap;
}

const FULL_CROP = { x: 0, y: 0, w: 1, h: 1 };
const cropOf = (info, name) => (info.crops && info.crops[name]) || FULL_CROP;

// 시트의 (열, 줄)에서 잘라 낼 자리를 고른다. 이미지를 상자의 cols/w × rows/h 배로
// 두었으므로, 제 크기의 (col + x)/cols 만큼 밀면 그 자리가 상자에 딱 들어온다.
function setFrame(wrap, col, row) {
  const info = Sprites.sheet(wrap.dataset.kind);
  const crop = cropOf(info, wrap.dataset.crop);
  const img = wrap.firstElementChild;
  if (!img) return;
  const x = (-100 * (col + crop.x)) / info.cols;
  const y = (-100 * (row + crop.y)) / info.rows;
  img.style.transform = `translate(${x}%, ${y}%)`;
}

// crop은 칸의 어디를 보여 줄지다. 전투 초상화는 머리만('head'), 편성 화면은
// 서 있기 그림에 맞춰 좁힌 전신('list')이다.
function avatar(kind, crop) {
  return sheetBody(kind, 'avatar', crop || 'list');
}

// 역할과 계열을 함께 적는다. 역할만 적으면 궁수와 마법사가 같은 줄로 보이고,
// 계열만 적으면 누가 앞에 서는지 알 수 없다 — 둘 다 있어야 편성이 고민이 된다.
// 아이템 이름 한 줄. **등급이 색으로 먼저 읽혀야 한다** — 목록에서 이름을
// 하나하나 읽어 등급을 가리게 하면 색을 나눈 뜻이 없다.
function itemName(item, cls) {
  const node = text('span', `iname tier-${Items.tier(item).css}${cls ? ` ${cls}` : ''}`,
    Items.name(item));
  node.title = D.tierName(item.tier);
  return node;
}

function jobTag(job, spec, race) {
  const parts = [D.JOBS[job].name];
  if (spec) parts.push(t('healer.spec.' + spec));
  // 종족은 능력치와 물약 사용 여부를 함께 정하므로 편성할 때 보여야 한다.
  if (race) parts.push(D.RACES[race].name);
  // 계열마다 색이 다르다. 역할 색만으로는 궁수와 마법사가 같은 줄로 보인다.
  return text('span', `job ${job}${spec ? ` spec-${spec}` : ''}`, parts.join(' · '));
}

// **동료 카드에는 계열만 적는다.** 역할까지 적으면 좁은 칸에서 "딜러 · 음유시인"이
// 잘렸고, 잘린 계열 이름은 역할보다 잃는 것이 크다 — 무엇을 들고 오는지는 계열이
// 정하고, 역할은 카드 순서(탱커 → 딜러 → 힐러)와 상세에 있다.
//
// **레벨을 함께 받는다.** 계열은 레벨이 오르면 한 번 올라가므로(`D.specAt`),
// 정의에 적힌 것을 그대로 적으면 12레벨 동료가 카드에서는 수호자인데 전장에서는
// 철벽의 스킬을 쓴다.
function specTag(member) {
  const spec = Roster.specOf(member);
  return text('span', `job ${Roster.jobOf(member)} spec-${spec}`, t('healer.spec.' + spec));
}

function renderBrief() {
  const quest = app.quest;
  const brief = $('quest-brief');
  brief.textContent = '';
  const head = el('div', 'panel-head');
  head.append(text('h2', null, msg(quest.name)));
  head.append(text('span', `count level ${difficultyOf(quest).cls}`, `Lv ${quest.level}`));
  brief.append(head);
  brief.append(text('p', 'panel-note',
    t('hl.questLine', { scene: t('hl.scene.' + quest.scene), n: quest.waves.length })
    + t('hl.questPayout', { exp: num(quest.guildReward.exp), gold: num(quest.guildReward.gold) })));
  const meta = el('div', 'quest-meta');
  if (quest.mod) meta.append(modTag(quest.mod));
  for (const label of enemyCounts(quest)) meta.append(text('span', 'tag', label));
  brief.append(meta);
  if (quest.mod) brief.append(text('p', 'panel-note', t(`hl.mod.${quest.mod}.desc`)));
  renderOmenPlan(brief);
}

// 자리가 없으면 이 판의 수와 상관없는 것 하나를 뺀다. 기본 치유는 남긴다.
function equipAnswer(id) {
  if (app.skills.includes(id)) return;
  if (app.skills.length >= D.SKILL_MAX) {
    const spare = app.skills.slice().reverse().find((sid) => sid !== basicSkill()
      && !(app.quest.omens || []).some((o) => O.answers(o, D.PLAYER_SKILLS[sid])));
    app.skills = app.skills.filter((sid) => sid !== spare);
  }
  if (app.skills.length < D.SKILL_MAX) app.skills.push(id);
}

// 이 판에 오는 수와 내가 챙긴 답. **무엇이 오는지를 알고 스킬을 고르는 것이 편성의 판단이라**
// 답이 없으면 그 자리에서 배우거나 등록하러 갈 수 있게 한다.
function renderOmenPlan(brief) {
  const list = el('ul', 'omen-plan');
  for (const id of app.quest.omens || []) {
    const def = O.BY_ID[id];
    const row = el('li', id);
    row.append(icon(def.icon));
    const body = el('div', 'pick-body');
    body.append(text('b', null, def.name));
    body.append(text('div', 'pick-sub', t(`hl.omen.${id}`)));
    row.append(body);
    const mine = app.skills.map((sid) => heroSkill(sid)).filter((skill) => O.answers(id, skill));
    const known = P.learnedSkills(app.progress).find((skill) => O.answers(id, skill));
    const soon = Object.values(D.PLAYER_SKILLS).find((skill) => skill.job === app.progress.job
      && O.answers(id, skill) && !P.skillLevel(app.progress, skill.id));
    if (mine.length) {
      const chip = el('span', 'answer-chip');
      chip.append(icon(mine[0].icon));
      chip.append(document.createTextNode(mine[0].name));
      row.append(chip);
    } else if (known) {
      const add = text('button', 'mini', t('hl.omenEquip', { name: known.name }));
      add.type = 'button';
      add.addEventListener('click', () => {
        sound.play('click');
        equipAnswer(known.id);
        rememberSkills();
        renderSkillPicks();
        renderBrief();
      });
      row.append(add);
    } else if (soon && soon.unlock <= P.jobLevel(app.progress) && P.freeSkillPoints(app.progress) > 0) {
      const learn = text('button', 'mini', t('hl.omenLearn', { name: soon.name }));
      learn.type = 'button';
      learn.addEventListener('click', () => {
        sound.play('click');
        P.learnSkill(app.progress, soon.id);
        app.skills = P.validSkills(app.progress, app.progress.skills);
        persist();
        renderSkillPicks();
        renderBrief();
      });
      row.append(learn);
    } else {
      row.append(text('span', 'pick-sub answer-none', soon
        ? t('hl.omenLater', { name: soon.name, n: soon.unlock }) : t('hl.omenNone')));
    }
    list.append(row);
  }
  if (list.children.length) brief.append(list);
}

const specName = (member) => t(`healer.spec.${Roster.specOf(member)}`) || D.SPECS[Roster.specOf(member)] || '';

// 데려갈 다섯. 눌러서 상세를 연다.
function renderPartyLine() {
  const list = $('party-line');
  list.textContent = '';
  const add = (sprite, name, sub, onTap) => {
    const item = el('li');
    const button = el('button', `party-slot${onTap ? '' : ' is-hero'}`);
    button.type = 'button';
    if (sprite) button.append(avatar(sprite, 'list'));
    else button.append(icon('plus', 'party-empty'));
    button.append(text('b', null, name));
    button.append(text('small', null, sub));
    if (onTap) button.addEventListener('click', onTap); else button.disabled = true;
    item.append(button);
    list.append(item);
  };
  add('hero', t('hl.hero'), `Lv ${app.progress.charLevel}`);
  for (const member of app.party) {
    add(Roster.spriteOf(member), member.name, `Lv ${member.level} ${specName(member)}`, () => {
      sound.play('click');
      openMember(member);
    });
  }
  for (let i = app.party.length; i < D.PARTY_MAX - 1; i++) {
    add(null, t('hl.partyEmpty'), t('hl.partyPick'), () => {
      sound.play('click');
      $('fold-roster').open = true;
      $('fold-roster').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }
  $('fold-roster-note').textContent = t('hl.rosterCount', { n: app.candidates.length });
}

function autoParty(last) {
  app.party = Hire.suggest(app.candidates, [...app.wages.values()], {
    last, quest: app.quest, gold: app.progress.gold, jobOf: Roster.jobOf, powerOf: Roster.powerOf,
  });
}

$('party-auto').addEventListener('click', () => {
  sound.play('click');
  autoParty([]);
  renderRoster();
  updateStart();
});

// 변형 딱지. 이름만으로는 무엇이 달라지는지 모르므로 설명을 곁에 둔다(게시판은 title, 편성은 한 줄).
function modTag(id) {
  const tag = text('span', 'tag mod', t(`hl.mod.${id}.name`));
  tag.title = t(`hl.mod.${id}.desc`);
  return tag;
}

// --- 보수와 계약 ----------------------------------------------------------

// 후보 전원의 계약을 한 번에 낸다. **하나씩 부르지 않는 것은** 분배 방식을
// 바꿨을 때 일부만 갱신되는 일을 막기 위해서다 — 방식이 보수를 흔든다.
function refreshWages() {
  const ctx = { rep: Rep.repValue(app.progress), method: app.lootMethod };
  app.wages = new Map(Hire.contractsFor(app.candidates, app.quest, ctx)
    .map((contract) => [contract.name, contract]));
  // 응하지 않는 동료는 파티에서 빠진다. 방식을 바꾸다 거부로 넘어가는 일은
  // 없지만, 명부가 자라며 신뢰도가 바뀐 뒤 같은 화면을 다시 열 수 있다.
  app.party = app.party.filter((member) => (app.wages.get(member.name) || {}).ok);
}

const wageOf = (member) => app.wages.get(member.name) || null;

// 데려간 동료의 계약만. 정산과 합계가 같은 목록을 봐야 화면의 숫자와 지갑이 맞다.
const partyContracts = () => app.party.map((member) => wageOf(member)).filter(Boolean);

const tipFor = (name) => Math.max(0, Math.round(app.tips[name] || 0));

// 얹어 주는 단위. 부른 값의 비율로 두는 것은, 고정 금액이면 초반에는 큰돈이고
// 후반에는 있으나 마나가 되기 때문이다.
const TIP_STEP = 0.1;

function renderDeal() {
  const list = $('deal');
  list.textContent = '';
  const contracts = partyContracts();
  const tips = {};
  for (const contract of contracts) tips[contract.name] = tipFor(contract.name);
  const deal = Hire.settle(app.quest, contracts, true, tips);

  for (const row of deal.paid) {
    const line = el('li');
    line.append(text('span', 'rname', row.name));
    const value = text('b', 'stat-value', num(row.gold));
    // 얹어 준 몫은 따로 적는다. 합쳐 두면 부른 값이 얼마였는지 사라진다.
    if (row.tip) value.append(text('small', 'why', ` +${num(row.tip)}`));
    line.append(value);
    list.append(line);
  }
  if (!contracts.length) {
    const none = el('li');
    none.append(text('span', 'rname', t('hl.alone')));
    none.append(text('b', 'stat-value', '0'));
    list.append(none);
  }

  // **주인공 몫은 음수가 될 수 있다**(기획서 확정). 그때는 제 돈을 보태는 것이라
  // 지갑에서 빠지고, 가진 돈으로도 못 메우면 전투를 시작할 수 없다.
  const afford = Hire.canAfford(app.progress.gold, app.quest, contracts, tips);
  const head = $('deal-hero');
  head.textContent = t('hl.myCut', { n: num(deal.hero) });
  head.className = `count${deal.hero < 0 ? ' short' : ''}`;

  const note = $('deal-panel').querySelector('.panel-note');
  // 조사를 붙이지 않고 값만 늘어놓는다 — 숫자 뒤의 을/를은 끝자리마다 갈려,
  // 붙이려면 숫자를 읽는 규칙이 화면 코드에 하나 더 생긴다.
  note.textContent = afford.ok
    ? (deal.hero < 0
      ? t('hl.short', { purse: num(deal.purse), n: num(-deal.hero) })
      : t('hl.purseSpent', { purse: num(deal.purse), spent: num(deal.spent) }))
    : t('hl.cannotAfford', { n: num(afford.short) });
  return afford;
}

function memberSummary(member) {
  const def = Roster.defOf(member);
  const gear = Roster.gearOf(member);
  // **카드의 금빛 숫자가 무엇인지는 여기서 밝힌다.** 카드에는 이름을 적을 자리가
  // 없어 숫자만 서 있다.
  const parts = [t('hl.powerOf', { n: num(Roster.powerOf(member)) }), def.note];
  if (gear.length) parts.push(t('hl.gearCount', { n: gear.length }));
  // **떠날 만큼 쉰 동료는 그 사실을 적는다.** 결과 화면이 떠난 뒤에 알려 주는
  // 것만으로는 늦다 — 미리 보이지 않으면 규칙이 아니라 사고로 읽힌다.
  if (Roster.leaveChance(member) > 0) parts.push(t('hl.idle', { n: member.idle }));
  return parts.join(' · ');
}

// **목록에는 그림·이름·직업만 둔다.** 스킬과 장비까지 한 줄에 늘어놓았을 때에는
// 한 줄이 네 줄 높이가 되어 여섯 명이 화면을 다 먹었고, 그래서 여섯만 보여 줄 수
// 있었다. 지금은 한 명이 한 칸이라 명부 대부분을 한 화면에서 훑는다 — 무엇을
// 들고 오는지는 눌러서 본다(openMember).
//
// **누르는 곳을 둘로 나눈다.** 카드는 상세를 열고, 오른쪽 체크 단추가 데려간다.
// 카드를 누르는 것이 곧 선택이면 상세를 볼 방법이 없고, 반대로 하면 넷을 고르는
// 데 매번 상세를 거쳐야 한다.
function renderRoster() {
  const list = $('roster');
  list.textContent = '';

  // 주인공은 빼거나 바꿀 수 없으므로 고정된 줄로 먼저 보여 준다. 한 줄을 통째로
  // 쓰는 것은, 격자 안에 끼워 두면 고를 수 있는 것처럼 보이기 때문이다.
  const heroRow = el('div', 'pick locked');
  heroRow.append(avatar('hero'));
  const heroBody = el('div', 'pick-body');
  const heroName = el('div', 'pick-name');
  heroName.append(document.createTextNode(t('hl.heroLv', { n: app.progress.charLevel })));
  heroName.append(jobTag('healer', D.heroJob(app.progress.job).spec, D.HERO.race));
  heroBody.append(heroName);
  const stats = P.stats(app.progress);
  heroBody.append(text('div', 'pick-sub',
    t('hl.heroStats', { hp: num(stats.hp), mp: num(stats.mp), heal: stats.heal.toFixed(2) })));
  heroRow.append(heroBody);
  const heroItem = el('li', 'wide');
  heroItem.append(heroRow);
  list.append(heroItem);

  // **친구는 따로 묶어 위에 세운다.** 뽑기와 상관없이 늘 서는 자리라, 같은 격자에
  // 섞어 두면 이번에 운 좋게 걸린 것인지 늘 있는 것인지 구별되지 않는다.
  const friends = app.candidates.filter(Rep.isFriend);
  const drawn = app.candidates.filter((member) => !Rep.isFriend(member));
  let group = null;

  for (const member of friends.concat(drawn)) {
    const def = Roster.defOf(member);
    const picked = app.party.includes(member);
    const full = app.party.length >= D.PARTY_MAX - 1;

    // 묶음이 바뀌는 자리에 이름표를 한 줄 끼운다. 친구가 없으면 이름표도 없다 —
    // 빈 묶음 제목만 남으면 무엇이 없는 것인지 화면이 설명해야 한다.
    const here = friends.includes(member) ? 'friend' : 'drawn';
    if (friends.length && here !== group) {
      const label = el('li', 'wide group');
      label.append(text('span', 'group-name', here === 'friend' ? t('hl.friends') : t('hl.applicants')));
      label.append(text('span', 'group-note', here === 'friend'
        ? t('hl.alwaysCome') : t('hl.redrawn')));
      list.append(label);
      group = here;
    }

    const row = el('div', 'pick card');
    const open = el('button', 'pick-open');
    open.type = 'button';
    open.setAttribute('aria-pressed', String(picked));

    // **레벨은 그림 아래에 둔다.** 직업 앞에 붙여 두었더니 좁은 칸에서 직업·계열이
    // 두 줄로 감겼다. 여기로 옮기면 글자 줄은 이름과 직업 둘뿐이다.
    const face = el('span', 'pick-face');
    face.append(avatar(Roster.spriteOf(member)));
    face.append(text('span', 'lv', `Lv ${member.level}`));
    // **전투력은 레벨 아래에 둔다.** 신뢰도·보수 줄에 끼우면 320px에서 그 줄이
    // 세 칸으로 늘어 접히는데, 이 칸은 폭이 고정이라 이름·계열과 자리를 다투지
    // 않는다. 무엇을 재는 값인지는 상세와 도움말에 있다.
    face.append(text('span', 'power', num(Roster.powerOf(member))));
    open.append(face);

    const body = el('div', 'pick-body');
    body.append(text('div', 'pick-name', member.name));
    // 카드에는 종족을 적지 않는다. 셋을 다 적으면 좁은 칸에서 줄이 늘어난다.
    const tags = el('div', 'pick-tags');
    tags.append(specTag(member));
    body.append(tags);
    // **보수와 신뢰도는 카드에 있어야 한다.** 상세를 열어야만 보이면 열 명의
    // 값을 견주는 데 열 번을 열어야 한다. 왜 그 값인지는 상세에서 본다.
    const contract = wageOf(member);
    // **제 레벨에 맞는 일이라고 보는 동료에게만 표를 단다.** 난이도를 어떻게
    // 보는지는 그때까지 상세에만 있어서, 열 명을 견주려면 열 번을 열어야 했다.
    // 다섯 갈래를 다 적지 않는 것은 후보의 대부분이 벅차다·위험하다라, 전부
    // 적으면 줄마다 글자가 하나 더 붙을 뿐 고르는 데는 도움이 되지 않기
    // 때문이다(재 보니 알맞다 16% · 벅차다 41% · 위험하다 32%).
    // **아랫줄이 아니라 계열 옆에 두는 것은** 신뢰도와 보수가 모든 카드에 있어
    // 세로로 줄이 맞는데, 거기에 끼우면 그 줄이 밀려 카드 폭을 넘기 때문이다.
    if (contract && contract.feel.id === 'fit') {
      tags.append(text('span', 'feel-tag', contract.feel.name));
    }
    if (contract) {
      const deal = el('div', 'pick-deal');
      const stage = Rep.trustStage(contract.trust);
      deal.append(text('span', `trust-tag t-${stage.id}`, `${contract.trust > 0 ? '+' : ''}${contract.trust}`));
      if (contract.ok) {
        // **동전과 금액은 한 덩어리로 묶는다.** 따로 두었더니 좁은 화면에서 줄이
        // 접힐 때 동전만 윗줄에, 숫자만 아랫줄에 남았다.
        const paid = el('span', 'wage-box');
        paid.append(icon('coin'));
        paid.append(text('span', 'wage', num(contract.gold)));
        deal.append(paid);
      } else {
        deal.append(text('span', 'wage no', t('hl.refuse')));
      }
      body.append(deal);
    }
    open.append(body);
    open.addEventListener('click', () => openMember(member));
    row.append(open);

    const take = el('button', 'pick-take');
    take.type = 'button';
    take.setAttribute('aria-pressed', String(picked));
    take.setAttribute('aria-label', t('hl.takeDrop', { name: member.name, what: t(picked ? 'hl.drop' : 'hl.take') }));
    take.disabled = !picked && (full || !(contract && contract.ok));
    take.append(icon('check'));
    take.addEventListener('click', () => toggleMember(member));
    row.append(take);

    const item = el('li');
    item.append(row);
    list.append(item);
  }
  $('party-count').textContent = `${app.party.length + 1} / ${D.PARTY_MAX}`;
  // 값을 단추에 적는다. 눌러 보고 나서야 골드가 모자란 것을 알면 고장 난 것으로
  // 보인다 — 진열대 바꾸기와 같은 규칙이다.
  const redraw = Roster.redrawCost(app.progress.charLevel);
  $('roster-refresh').textContent = t('hl.redrawCost', { n: num(redraw) });
  $('roster-refresh').disabled = app.progress.gold < redraw;
}

// **새로 고치면 길드에 새 얼굴이 들어와 있을 수 있다.** 다시 뽑기만 하면 명부
// 아홉을 섞는 것뿐이라, 몇 번 누르면 볼 것이 없어진다. 들어오는 규칙은 의뢰를
// 깼을 때와 같은 것을 쓴다(`maybeJoin`) — 규칙이 둘이 되면 한쪽만 고치게 된다.
$('roster-refresh').addEventListener('click', () => {
  // **값을 낸다.** 공짜였을 때에는 마음에 드는 목록이 나올 때까지 누르는 것이
  // 아무 대가 없는 일이라, 뽑기가 사실상 없는 것과 같았다.
  const paid = P.spend(app.progress, Roster.redrawCost(app.progress.charLevel));
  sound.play(paid.ok ? 'click' : 'deny');
  if (!paid.ok) return;
  app.rosterSeed = (Math.random() * 1e9) | 0;
  const joined = Roster.maybeJoin(app.progress.roster,
    (Math.random() * 1e9) | 0, Roster.REDRAW_JOIN_CHANCE);
  // 골드가 나갔으므로 새 얼굴이 없어도 저장한다.
  persist();
  drawCandidates();
  // 새로 뽑은 뒤에는 계약도 다시 낸다 — 목록과 보수가 같은 후보를 봐야 한다.
  refreshWages();
  renderRoster();
  updateStart();
  const said = $('roster-note');
  said.textContent = joined ? t('hl.joined', { name: joined.name }) : '';
  said.hidden = !joined;
});

// 편성 화면의 알림. `note`는 전투 화면의 로그에 적어 여기서는 보이지 않는다 — 동료를
// 누르면 거절 소리만 나고 까닭이 안 보였다. 동료 시트가 열려 있으면 시트에, 아니면
// 목록 위에 적는다.
function partyNote(label) {
  const said = $('member-sheet').hidden ? $('roster-note') : $('member-note');
  said.textContent = label || '';
  said.hidden = !label;
}

function toggleMember(member) {
  const picked = app.party.includes(member);
  const contract = wageOf(member);
  if (!picked && app.party.length >= D.PARTY_MAX - 1) { sound.play('deny'); return; }
  // 응하지 않는 동료는 얼마를 준다 해도 따라나서지 않는다. 이유를 알리지 않으면
  // 단추가 고장 난 것으로 보인다.
  if (!picked && contract && !contract.ok) { sound.play('deny'); partyNote(msg(contract.line)); return; }
  sound.play('click');
  if (picked) app.party = app.party.filter((entry) => entry !== member);
  else app.party.push(member);
  renderRoster();
  updateStart();
  // 상세를 열어 둔 채로 눌렀을 수도 있다. 열려 있으면 단추 글씨가 따라가야 한다.
  if (app.member === member) openMember(member);
}

// 동료 하나의 상세. 같은 동료라도 레벨에 따라 들고 오는 스킬이 다르므로, 이것을
// 보지 않으면 편성이 이름 고르기가 된다. 물약과 장비도 함께 보여야 이 동료가
// 마나가 떨어진 뒤에도 버티는지 알 수 있다.
function openMember(member) {
  // 다른 동료를 열면 앞 동료의 알림을 지운다. 같은 동료를 다시 그릴 때(선물 뒤)는
  // 부른 쪽이 곧바로 새 알림을 적는다.
  if (app.member !== member) { $('member-note').textContent = ''; $('member-note').hidden = true; }
  app.member = member;
  const def = Roster.defOf(member);
  const sheet = $('member-sheet');

  const head = $('member-head');
  head.textContent = '';
  head.append(avatar(Roster.spriteOf(member)));
  const body = el('div', 'pick-body');
  body.append(text('div', 'pick-name', `${member.name} Lv ${member.level}`));
  const tag = el('div', 'pick-sub');
  tag.append(jobTag(def.job, Roster.specOf(member), def.race));
  body.append(tag);
  body.append(text('div', 'pick-sub', memberSummary(member)));
  head.append(body);

  // **칩은 누를 수 있다.** 이름과 숫자만으로는 그 스킬이 무엇을 하는지, 그 장비에
  // 무슨 옵션이 붙었는지 알 수 없었고, `title`은 손가락으로는 볼 방법이 없다.
  const chips = $('member-chips');
  chips.textContent = '';
  for (const id of Roster.skillsOf(member)) {
    const skill = D.UNIT_SKILLS[id];
    const kind = D.skillKind(skill);
    // 아이콘이 "어떤 스킬인가"를, 색이 "무엇을 하는가"를 알린다. 이름만
    // 늘어놓았을 때에는 넷을 훑는 데 넷을 다 읽어야 했다.
    const chip = chipButton(`chip skill ${kind.css}`, skill.icon, `${skill.name} ${num(skill.mp)}`,
      // 종류 이름이 스킬 이름과 같으면(도발) 두 번 적지 않는다.
      () => showChip(chip, skill.name === kind.name ? skill.name : `${skill.name} · ${kind.name}`,
        skillLines(skill), skill.desc));
    chips.append(chip);
  }
  for (const [id, count] of Object.entries(Roster.potionsOf(member))) {
    if (count > 0) {
      const potion = D.POTIONS[id];
      const chip = chipButton('chip dim', potion.icon, String(count),
        () => showChip(chip, `${potion.name} ×${count}`, potionLines(potion),
          t('hl.potionAuto')));
      chips.append(chip);
    }
  }
  for (const item of Roster.gearOf(member)) {
    const gear = D.GEAR[item.defId];
    const chip = chipButton(`chip gear tier-${Items.tier(item).css}`, gear.icon, Items.name(item),
      () => showChip(chip, `${Items.name(item)} · ${D.SLOTS[gear.slot].name}`, gearLines(item),
        t('hl.gearStays')));
    chips.append(chip);
  }
  if (!chips.children.length) chips.append(text('span', 'pick-sub', t('hl.bringsNothing')));
  hideChip();

  renderTrust(member);
  renderSpecSwap(member);
  renderFavor(member);

  const picked = app.party.includes(member);
  const contract = wageOf(member);
  const take = $('member-take');
  take.textContent = picked ? t('hl.removeFromParty') : t('hl.take');
  take.disabled = !picked
    && (app.party.length >= D.PARTY_MAX - 1 || !(contract && contract.ok));
  sheet.hidden = false;
}

// **계열을 바꾸면 손이 바뀐다.** 역할은 그대로라 고를 수 있는 것은 그 역할의
// 계열뿐이고, 그때까지 들고 다니던 넷은 배운 것으로 남는다 — 바꾸는 것이 곧
// 잃는 일이면 아무도 바꾸지 않는다.
function renderSpecSwap(member) {
  const box = $('member-specs');
  box.textContent = '';
  const choices = Roster.specChoices(member);
  box.hidden = choices.length < 2;
  if (box.hidden) return;

  const now = Roster.baseSpecOf(member);
  const ready = member.level >= D.SPEC_CHANGE_LEVEL;
  box.append(text('div', 'pick-sub dim', ready
    ? t('hl.changeSpec')
    : t('hl.specFrom', { n: D.SPEC_CHANGE_LEVEL })));

  const row = el('div', 'spec-row');
  for (const spec of choices) {
    const button = el('button', `chip spec-pick spec-${spec}`);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(spec === now));
    button.disabled = spec === now || !ready;
    button.append(document.createTextNode(t('healer.spec.' + spec)));
    button.addEventListener('click', () => {
      const moved = Roster.changeSpec(member, spec);
      sound.play(moved.ok ? 'click' : 'deny');
      if (!moved.ok) { partyNote(msg(moved.reason)); return; }
      persist();
      renderRoster();
      openMember(member);
    });
    row.append(button);
  }
  box.append(row);

  // 다른 계열에서 배워 온 것. 지금 넷에 들어 있지 않아도 손에는 남아 있다.
  const list = D.SPEC_SKILLS[Roster.specOf(member)] || [];
  const borrowed = (member.learned || []).filter((id) => !list.includes(id));
  if (borrowed.length) {
    box.append(text('div', 'pick-sub dim',
      t('hl.borrowed', { list: borrowed.map((id) => D.UNIT_SKILLS[id].name).join(', ') })));
  }
}

// 신뢰도와 이번 의뢰의 보수. **카드에는 숫자만 있고 이유는 여기에만 있다** —
// 열 명의 카드에 이유를 다 적으면 카드가 다시 네 줄이 된다.
function renderTrust(member) {
  const box = $('member-trust');
  box.textContent = '';
  const contract = wageOf(member);
  const trust = Rep.trustOf(member);
  const stage = Rep.trustStage(trust);
  const trait = Rep.traitOf(member);

  const head = el('div', 'trust-head');
  head.append(icon('trust'));
  head.append(text('b', null, stage.name));
  head.append(text('span', `trust-tag t-${stage.id}`, `${trust > 0 ? '+' : ''}${trust}`));
  box.append(head);
  // 단계마다의 한 마디. 숫자만으로는 -40과 -60이 어떻게 다른지 읽히지 않는다.
  box.append(text('p', 'trust-line', stage.line));
  box.append(text('p', 'pick-sub dim', `${trait.name} · ${trait.note}`));

  if (!contract) return;
  if (!contract.ok) {
    box.append(text('p', 'trust-line no', t('hl.wontJoin')));
    return;
  }

  // **값을 이룬 배수를 그대로 보여 준다.** 왜 이 동료가 비싼지 알 수 없으면
  // 신뢰도를 관리할 이유가 화면에 없다. 1에서 멀리 있는 것부터 적는다.
  const why = contract.scales
    .filter((scale) => Math.abs(scale.mul - 1) > 0.001)
    .sort((a, b) => Math.abs(b.mul - 1) - Math.abs(a.mul - 1))
    .map((scale) => `${scaleWhy(scale.why)} ${scale.mul > 1 ? '+' : '−'}${Math.round(Math.abs(scale.mul - 1) * 100)}%`);

  const wage = el('div', 'trust-wage');
  wage.append(icon('coin'));
  wage.append(text('b', null, t('hl.contractGold', { n: num(contract.gold) })));
  wage.append(text('span', 'why', t('hl.contractBase', { n: num(contract.base) })));
  box.append(wage);
  box.append(text('p', 'pick-sub dim', why.length ? why.join(' · ') : t('hl.asBase')));
  // 이 동료가 이번 의뢰를 어떻게 보는가. 게시판의 난이도는 주인공 기준이라
  // 여기 값과 갈린다 — 그래서 적정 레벨을 함께 적는다.
  box.append(text('p', 'pick-sub dim',
    t('hl.feelNote', { feel: contract.feel.name, level: Rep.tasteOf(member) })));
}

// 보수 배수의 까닭. 로직은 이름이 이미 번역된 것(성향·신뢰도 단계)은 글자로, 평판과
// 분배 방식은 `{ code, vars }`로 돌려준다 — 둘은 id만 들고 있어 여기서 이름을 찾는다.
// 그대로 글자로 이으면 `[object Object] +2%`가 된다.
function scaleWhy(why) {
  if (!why || typeof why !== 'object') return why;
  if (why.code === 'hl.hire.rep') {
    const stage = D.REPUTATION.stages.find((s) => s.id === why.vars.stage);
    return t(why.code, { stage: stage ? stage.name : why.vars.stage });
  }
  if (why.code === 'hl.hire.split') {
    const method = Loot.METHODS[why.vars.method];
    return t(why.code, { method: method ? method.name : why.vars.method });
  }
  return t(why.code, why.vars);
}

// 얹어 주기와 선물. **둘 다 신뢰도를 사는 수단이라 한자리에 둔다** — 갈라 두면
// 관계를 고치는 방법이 화면 두 곳에 흩어진다.
function renderFavor(member) {
  const box = $('member-favor');
  box.textContent = '';
  const contract = wageOf(member);
  box.hidden = !contract || !contract.ok;
  if (box.hidden) return;

  const tip = tipFor(member.name);
  const row = el('div', 'favor-row');
  row.append(text('span', 'pick-sub', t('hl.tipUp', { n: num(tip) })));
  const step = Math.max(1, Math.round(contract.gold * TIP_STEP));
  row.append(chipButton('chip', 'coin', `+${step}`, () => {
    app.tips[member.name] = tip + step;
    renderFavor(member);
    renderRoster();
    updateStart();
  }));
  if (tip > 0) {
    row.append(chipButton('chip dim', 'restart', t('hl.undo'), () => {
      delete app.tips[member.name];
      renderFavor(member);
      renderRoster();
      updateStart();
    }));
  }
  box.append(row);
  box.append(text('p', 'pick-sub dim',
    t('hl.tipNote')));

  // 선물. **인벤토리의 물건을 그대로 준다** — 선물용 물건을 따로 두면 상점에
  // 줄이 하나 더 늘고, 쓸모없는 장비를 처분할 자리도 사라진다.
  const job = Roster.jobOf(member);
  const gifts = app.progress.inventory.slice();
  const list = el('div', 'favor-row');
  list.append(text('span', 'pick-sub', t('hl.gift')));
  if (!gifts.length) {
    list.append(text('span', 'pick-sub dim', t('hl.noGift')));
  }
  for (const item of gifts.slice(0, 8)) {
    const value = Rep.giftValue(member, item, job);
    const chip = chipButton(`chip gear tier-${Items.tier(item).css}`, D.GEAR[item.defId].icon,
      `${Items.name(item)} +${num(value.trust)}`, () => giveGift(member, item));
    // 쓸 수 있는 물건이면 더 기뻐한다. 표시가 없으면 왜 값이 다른지 알 수 없다.
    if (value.liked) chip.classList.add('liked');
    list.append(chip);
  }
  box.append(list);
  if (gifts.length > 8) {
    box.append(text('p', 'pick-sub dim', t('hl.giftLimit', { n: gifts.length })));
  }
}

// 선물을 준다. **바로 신뢰도가 오르고 보수가 다시 매겨진다** — 값이 그대로면
// 선물이 이번 편성에 아무것도 하지 않는 것으로 보인다.
function giveGift(member, item) {
  const index = P.findItem(app.progress, item.uid);
  if (index < 0) { sound.play('deny'); return; }
  const value = Rep.giftValue(member, item, Roster.jobOf(member));
  app.progress.inventory.splice(index, 1);
  const moved = Rep.addTrust(member, value.trust);
  sound.play('click');
  persist();
  refreshWages();
  renderRoster();
  updateStart();
  openMember(member);
  partyNote(t('hl.trustMoved', { name: member.name, sign: moved.delta > 0 ? '+' : '', delta: moved.delta, after: moved.after }));
}

function chipButton(cls, iconName, label, run) {
  const chip = el('button', cls);
  chip.type = 'button';
  chip.setAttribute('aria-pressed', 'false');
  chip.append(icon(iconName));
  chip.append(document.createTextNode(label));
  chip.addEventListener('click', () => { sound.play('click'); run(); });
  return chip;
}

// 누른 칩 하나의 설명. 칩 아래 한 자리에만 띄우는 것은, 칩마다 설명을 펼치면
// 목록이 다시 길어져 칩으로 접어 둔 뜻이 사라지기 때문이다.
function showChip(chip, title, lines, note) {
  const panel = $('member-detail');
  const open = chip.getAttribute('aria-pressed') === 'true';
  for (const other of $('member-chips').children) {
    if (other.setAttribute) other.setAttribute('aria-pressed', 'false');
  }
  if (open) { hideChip(); return; }

  chip.setAttribute('aria-pressed', 'true');
  panel.textContent = '';
  panel.append(text('p', 'detail-title', title));
  for (const line of lines) panel.append(text('p', 'detail-line', line));
  if (note) panel.append(text('p', 'detail-note', note));
  panel.hidden = false;
}

function hideChip() {
  const panel = $('member-detail');
  panel.textContent = '';
  panel.hidden = true;
}

// 스킬의 수치. 종류마다 보여야 하는 것이 다르다 — 회복 스킬에 "피해 배수"를
// 적을 수 없고, 도트에 한 번의 값을 적으면 실제로 들어가는 양이 가려진다.
function skillLines(def) {
  const lines = [];
  if (def.heal) lines.push(t('hl.healOnce', { n: num(def.heal) }));
  if (def.mul) lines.push(t('hl.mulAtk', { n: def.mul }));
  if (def.tick) {
    const total = Math.round(def.tick * (def.duration / (def.interval || 1)));
    const what = def.kind === 'heal-dot' ? t('hl.wordHeal') : t('hl.wordDamage');
    lines.push(t('hl.tickLine', { interval: def.interval || 1, tick: num(def.tick), what, duration: def.duration, total: num(total) }));
  }
  if (def.mana) lines.push(t(def.kind === 'mana' ? 'hl.selfMana' : 'hl.allyMana', { n: num(def.mana) }));
  if (def.kind === 'stun') lines.push(t('hl.stunLine', { n: def.duration }));
  if (def.kind === 'taunt' || def.kind === 'taunt-area') lines.push(t('hl.tauntLine', { n: def.duration }));
  if (def.radius) lines.push(t('hl.radiusLine', { n: def.radius }));
  lines.push(t('hl.manaCd', { mp: num(def.mp), cd: def.cd, cast: castLine(def) }));
  return lines;
}

function potionLines(potion) {
  return [t('hl.potionFill', {
    stat: D.STATS[potion.restore === 'hp' ? 'hp' : 'mp'].name,
    pct: Math.round(potion.ratio * 100),
  }), t('hl.potionCdLine', { n: potion.cd })];
}

// 등급은 이름에 이미 붙어 있고 색으로도 읽히므로 다시 적지 않는다.
function gearLines(item) {
  const options = Items.summary(item);
  return [options || t('hl.noAffix')];
}

function closeMember() {
  app.member = null;
  $('member-sheet').hidden = true;
}

function renderSkillPicks() {
  const list = $('skill-picks');
  list.textContent = '';

  for (const base of P.learnedSkills(app.progress)) {
    // 등록 화면에도 지금 레벨의 수치가 떠야 한다. 정의를 그대로 보면 레벨을
    // 올린 스킬이 1레벨의 마나를 먹는 것으로 보인다.
    const def = P.skillDef(app.progress, base.id);
    const level = P.skillLevel(app.progress, base.id);
    const picked = app.skills.includes(def.id);
    const full = app.skills.length >= D.SKILL_MAX;

    const button = el('button', 'pick');
    button.type = 'button';
    button.setAttribute('aria-pressed', String(picked));
    button.disabled = !picked && full;
    button.append(icon(def.icon, 'icon'));

    const body = el('div', 'pick-body');
    const name = el('div', 'pick-name');
    name.append(document.createTextNode(def.name));
    name.append(text('span', 'job', def.type));
    if (level > 1) name.append(text('span', 'job', `Lv ${level}`));
    // **다른 계열에서 배운 것도 들고 갈 수 있다.** 어디서 온 것인지 안 적으면
    // 지금 계열의 목록에 없는 스킬이 왜 여기 있는지 알 수 없다.
    if (base.job !== app.progress.job) {
      name.append(text('span', 'job dim', D.heroJob(base.job).name));
    }
    body.append(name);
    body.append(text('div', 'pick-sub', effectText(def)));
    body.append(text('div', 'pick-sub dim', def.desc));
    button.append(body);

    const cost = text('span', 'pick-cost', `${def.mp ? t('hl.manaCost', { n: num(def.mp) }) : t('hl.noManaCost')}\n${t('hl.cdShort', { n: def.cd })}`);
    cost.style.whiteSpace = 'pre-line';
    button.append(cost);

    button.addEventListener('click', () => {
      sound.play('click');
      if (picked) app.skills = app.skills.filter((id) => id !== def.id);
      else if (!full) app.skills.push(def.id);
      rememberSkills();
      renderSkillPicks();
      renderBrief();
      updateStart();
    });

    const item = el('li');
    item.append(button);
    list.append(item);
  }
  // **배운 것이 하나도 없을 수 있다** — 막 전직한 직후가 그렇다. 빈 목록만 두면
  // "전투 시작"이 꺼져 있는 이유가 화면에 없다.
  if (!list.children.length) {
    const empty = el('li');
    empty.append(text('div', 'pick-sub',
      t('hl.noSkills')));
    list.append(empty);
  }
  $('skill-count').textContent = `${app.skills.length} / ${D.SKILL_MAX}`;
  const line = $('skill-line');
  line.textContent = '';
  for (const id of app.skills) line.append(icon(heroSkill(id).icon));
}

// 분배 방식은 전투 전에 정한다. 결과를 보고 고르게 두면 유리한 쪽으로만 고르게 되고,
// 파티가 미리 합의한다는 이 시스템의 뜻이 사라진다.
function renderMethods() {
  const box = $('methods');
  box.textContent = '';
  $('split-now').textContent = Loot.METHODS[app.lootMethod].name;
  for (const method of Object.values(Loot.METHODS)) {
    const button = el('button', 'method');
    button.type = 'button';
    button.dataset.method = method.id;
    button.setAttribute('aria-pressed', String(app.lootMethod === method.id));
    button.append(text('b', null, method.name));
    button.append(text('small', null, method.desc));
    button.addEventListener('click', () => {
      sound.play('click');
      app.lootMethod = method.id;
      // 스킬 등록과 같다 — 고르는 순간 저장한다.
      app.progress.lootMethod = method.id;
      persist();
      // **방식이 보수를 흔든다**(기획서 15.1). 값을 다시 내지 않으면 편성 화면의
      // 숫자가 실제 계약과 갈린다.
      refreshWages();
      renderMethods();
      renderRoster();
      updateStart();
    });
    box.append(button);
  }
}

// 등록해 둔 스킬을 저장본에 남긴다. 전투가 끝나야 저장하던 때에는 편성만 하고
// 나가면 다음에 다시 골라야 했다.
function rememberSkills() {
  app.progress.skills = app.skills.slice();
  persist();
}

function updateStart() {
  // 보수를 감당할 수 있는지도 여기서 본다. 계약을 확정하는 단추가 이것 하나라,
  // 다른 곳에서 막으면 눌러 놓고 전투 화면에서 튕기는 일이 난다.
  const afford = renderDeal();
  renderPartyLine();
  $('start').disabled = app.skills.length === 0 || !afford.ok;
}

// 편성 목록을 다시 뽑는다. **친구와 이미 고른 동료는 자리를 지킨다** — 새로
// 고칠 때마다 고른 것이 흩어지면 넷을 고르는 일을 처음부터 다시 하게 되고,
// 친구는 애초에 뽑기와 상관없이 서는 자리다.
function drawCandidates() {
  const keep = app.progress.roster.filter(Rep.isFriend);
  for (const member of app.party) if (!keep.includes(member)) keep.push(member);
  // 지난번에 데려간 동료도 자리를 지킨다. 판마다 흩어지면 정든 파티로 이어서 갈 수 없다.
  for (const name of app.progress.lastParty || []) {
    const member = app.progress.roster.find((entry) => entry.name === name);
    if (member && !keep.includes(member)) keep.push(member);
  }
  app.candidates = Q.companionsFor(app.quest, app.progress.roster, app.rosterSeed, keep);
}

function openParty(quest) {
  app.quest = quest;
  app.rosterSeed = app.progress.questSeed + quest.level;
  app.party = [];
  drawCandidates();
  // 얹어 주기는 이번 편성에만 남는다. 다음 의뢰까지 끌고 가면 값이 다른 판의
  // 것이 되어, 부른 값과 얹은 값의 비가 뜻을 잃는다.
  app.tips = {};
  // 지난번에 등록해 둔 것이 저장본에 남아 있다. 처음이면 열린 것을 앞에서부터
  // 채워 준다 — 빈 채로 두면 "전투 시작"이 꺼져 있는 이유를 알 수 없다.
  app.lootMethod = Loot.METHODS[app.progress.lootMethod] ? app.progress.lootMethod : Loot.DEFAULT;
  const remembered = app.skills.length ? app.skills : app.progress.skills;
  app.skills = P.validSkills(app.progress, remembered.length
    ? remembered
    : P.learnedSkills(app.progress).map((def) => def.id));
  // **배워 둔 답은 알아서 챙긴다.** 두 번 누르면 시작되는 화면이라, 등록 칸이 꽉 찬 뒤에
  // 배운 해독을 안 넣은 채 납골당에 들어가기 쉽다. 빼고 싶으면 접힌 칸에서 뺀다.
  for (const omen of app.quest.omens || []) {
    if (app.skills.some((id) => O.answers(omen, heroSkill(id)))) continue;
    const answer = P.learnedSkills(app.progress).find((def) => O.answers(omen, def));
    if (answer) equipAnswer(answer.id);
  }
  rememberSkills();

  // 보수가 먼저다 — 목록도 요약도 계약을 보고 그린다.
  refreshWages();
  autoParty(app.progress.lastParty || []);
  for (const fold of document.querySelectorAll('#screen-party .fold')) fold.open = false;
  renderBrief();
  renderRoster();
  renderSkillPicks();
  renderMethods();
  updateStart();
  show('party', msg(quest.name));
  window.scrollTo(0, 0);
}

$('start').addEventListener('click', () => {
  sound.play('click');
  startBattle();
});

// --- 전투 그리기 -------------------------------------------------------

const field = $('field');
const unitNodes = new Map();
const zoneNodes = new Map();

// 16칸짜리 그림(테두리 포함 18)이 전장 폭에서 차지할 비율. 여기만 고치면
// 아홉 그림의 크기가 서로의 비율을 지키며 같이 커지고 작아진다.
const UNIT_WIDTH = 11;

const pctX = (x) => (x / D.FIELD.w) * 100;
const pctY = (y) => (y / D.FIELD.h) * 100;

function makeUnitNode(unit) {
  const node = el('div', `unit ${unit.side}`);
  if (unit.uid === L.HERO_UID) node.classList.add('is-hero');
  node.dataset.uid = unit.uid;

  // 도트 그림이 제 색을 가지므로 파랑·빨강으로 물들여 편을 가를 수 없다.
  // 발밑에 색 있는 발판을 깔아 그 일을 대신한다 — 그림자 노릇도 같이 한다.
  node.append(el('div', 'mark'));
  node.append(sheetBody(unit.sprite, 'sprite'));
  node.style.width = `${(UNIT_WIDTH * Sprites.size(unit.sprite).w * (unit.scale || 1)) / 18}%`;

  const bar = el('div', 'hpbar');
  bar.append(el('span'));
  node.append(bar);

  // 시전 막대. 누가 무엇을 외우고 있는지 보이지 않으면 캐스팅과 즉시 시전을
  // 나눈 것이 화면에서는 그냥 "가끔 늦게 나가는 스킬"로만 보인다.
  const cast = el('div', 'castbar');
  cast.append(el('span'));
  node.append(cast);

  field.append(node);
  unitNodes.set(unit.uid, node);
  return node;
}

// 그림 파일 유닛의 프레임 고르기. **로직에 새 이벤트를 만들지 않았다** —
// 걷는지는 좌표가 움직였는지로, 때리는지는 다음 공격 시각이 밀렸는지로 안다.
// 전투 규칙은 화면이 몇 프레임짜리 그림을 쓰는지 알 필요가 없다.
// 걷는다고 볼 속도(격자/초)와 그 뒤로 걷기를 이어 두는 시간. 이어 두지 않으면
// 걸음을 멈추는 자리마다 한두 프레임씩 서는 자세가 끼어든다.
const WALK_MIN = 3.6;
const WALK_HOLD = 0.2;

function syncSheet(node, unit, state) {
  const wrap = node.querySelector('.sprite.filmstrip');
  if (!wrap) return;
  const info = Sprites.sheet(wrap.dataset.kind);
  const d = wrap.dataset;

  // **쓰러진 유닛은 그림도 멈춘다.** 넘어뜨려 놓고 대기 자세를 계속 돌리면
  // 누운 채로 숨을 쉬고, 죽기 직전에 휘두르던 공격이 그대로 이어진다.
  if (unit.dead) { setFrame(wrap, 0, info.clips.idle.row); return; }

  const next = unit.nextAttackAt || 0;
  if (Number(d.next || 0) < next) { d.next = next; d.swing = state.t; }

  // **걸음은 프레임이 아니라 전투 시각으로 잰다.** 전투는 초당 30번 돌고 화면은
  // 그보다 자주 그려서, 좌표가 그대로인 프레임이 사이사이 섞인다. 프레임 사이의
  // 차이로 재면 그 프레임마다 서 있는 자세가 끼어들어 걷기가 떨렸다. 전투 시각이
  // 안 움직인 프레임은 아예 재지 않는다.
  if (d.pt === undefined) { d.pt = state.t; d.px = unit.x; }
  const span = state.t - Number(d.pt);
  if (span > 0) {
    const speed = (unit.x - Number(d.px)) / span;
    if (Math.abs(speed) > WALK_MIN) { d.walk = state.t; d.dir = speed > 0 ? 1 : -1; }
    d.px = unit.x;
    d.pt = state.t;
  }
  const walking = state.t - Number(d.walk === undefined ? -99 : d.walk) < WALK_HOLD;

  const atk = info.clips.attack;
  const swung = state.t - Number(d.swing === undefined ? -99 : d.swing);
  let name = 'idle';
  // 외우는 동안은 준비 자세로 선다. 시전 막대만으로는 무엇을 하는지 안 보인다.
  if (unit.cast) name = 'attack';
  else if (swung < atk.frames / atk.fps) name = 'attack';
  // **무리 사이에는 좌표가 움직이지 않는데도 걷는 중이다.** 대열은 이미 제자리라
  // x가 그대로고, 흘러가는 것은 배경이다. 좌표만 보면 다른 동료가 흔들리며 가는
  // 옆에서 주인공만 선 채로 미끄러진다.
  else if (state.marching && unit.side === 'ally') name = 'walkRight';
  // **비켜서는 걸음이 달리기로 읽히지 않게 문턱을 둔다.** 문턱이 없으면 가만히
  // 선 유닛이 걷는 자세로 떤다.
  else if (walking) name = Number(d.dir) > 0 ? 'walkRight' : 'walkLeft';

  const clip = info.clips[name];
  let frame = 0;
  if (name === 'attack') {
    frame = unit.cast ? 0 : Math.min(clip.frames - 1, Math.floor(swung * clip.fps));
  } else if (clip.fps > 0) {
    frame = Math.floor(state.t * clip.fps) % clip.frames;
  }
  setFrame(wrap, frame, clip.row);
}

function syncUnits(state) {
  for (const unit of state.units) {
    // 무리 사이에 치운 시체를 다시 만들지 않는다.
    if (unit.dead && !unitNodes.has(unit.uid)) continue;
    const node = unitNodes.get(unit.uid) || makeUnitNode(unit);
    node.style.left = `${pctX(unit.x)}%`;
    node.style.top = `${pctY(unit.y)}%`;
    // 발이 아래인 쪽이 앞이다. 격자 한 칸 단위로 끊는 것은 매 프레임 값이
    // 바뀌면 앞뒤가 소수점 흔들림으로 뒤집혀 깜빡이기 때문이다.
    node.style.zIndex = String(Math.round(unit.y));
    node.classList.toggle('dead', unit.dead);
    node.classList.toggle('low', unit.hp / unit.maxHp <= 0.3);
    node.classList.toggle('warded', Boolean(unit.ward));
    node.querySelector('.hpbar span').style.width = `${(unit.hp / unit.maxHp) * 100}%`;
    node.classList.toggle('valid', Boolean(app.aiming) && isValidUnitTarget(state, unit));
    // 굳은 동안에는 아무것도 하지 않는다. 화면이 그것을 보여 주지 않으면 그 몇
    // 초가 "왜 가만히 있지"로만 보인다 — 기절이 있다는 것 자체를 알 수 없다.
    node.classList.toggle('stunned', !unit.dead && L.stunned(state, unit));
    node.classList.toggle('confused', !unit.dead && L.confused(state, unit));
    syncSheet(node, unit, state);

    const cast = unit.cast;
    const bar = node.querySelector('.castbar');
    bar.hidden = !cast || unit.dead;
    bar.classList.toggle('telegraph', Boolean(cast && cast.telegraph));
    if (cast && !unit.dead) {
      const span = Math.max(0.001, cast.endsAt - cast.startedAt);
      const done = Math.min(1, (state.t - cast.startedAt) / span);
      bar.firstChild.style.width = `${done * 100}%`;
    }
  }
}

function syncZones(state) {
  const seen = new Set();
  for (const zone of state.zones) {
    seen.add(zone.id);
    let node = zoneNodes.get(zone.id);
    if (!node) {
      node = el('div', `zone ${zone.kind === 'heal' ? '' : 'damage'}`);
      node.style.top = `${pctY(zone.y)}%`;
      node.style.width = `${pctX(zone.radius * 2)}%`;
      node.style.height = `${pctY(zone.radius * 2)}%`;
      field.append(node);
      zoneNodes.set(zone.id, node);
    }
    // 가로 자리는 매 프레임 다시 잡는다. 장판은 바닥에 붙어 있어 무리 사이를
    // 걸어가는 동안 배경과 함께 뒤로 흘러간다(`L.zoneX`).
    node.style.left = `${pctX(L.zoneX(state, zone))}%`;
  }
  for (const [id, node] of zoneNodes) {
    if (seen.has(id)) continue;
    node.remove();
    zoneNodes.delete(id);
  }
}

function floatText(unit, label, cls) {
  const node = text('div', `float ${cls}`, label);
  return place(node, unit);
}

// 시전 아이콘은 글자가 아니라 그림이라 같은 자리에 다른 내용을 넣는다.
function floatIcon(unit, name, cls) {
  const node = el('div', `float ico-float ${cls}`);
  node.innerHTML = Icons.svg(name);
  return place(node, unit);
}

function place(node, unit) {
  node.style.left = `${pctX(unit.x)}%`;
  node.style.top = `${pctY(unit.y) - 6}%`;
  field.append(node);
  node.addEventListener('animationend', () => node.remove());
}

function pulse(x, y, radius, cls) {
  const node = el('div', `pulse ${cls}`);
  node.style.left = `${pctX(x)}%`;
  node.style.top = `${pctY(y)}%`;
  node.style.width = `${pctX(radius * 2)}%`;
  node.style.height = `${pctY(radius * 2)}%`;
  field.append(node);
  node.addEventListener('animationend', () => node.remove());
}

// 초상화는 아군과 적 두 줄이다. 적 줄이 없을 때에는 누가 몇이나 남았는지를
// 전장에서 세어야 했는데, 뭉쳐 싸우는 화면에서 그것은 세어지지 않는다. 적
// 초상화는 적을 겨냥하는 스킬의 대상 자리이기도 하다.
function makePortrait(unit) {
  const button = el('button', `portrait ${unit.side}`);
  button.type = 'button';
  button.dataset.uid = unit.uid;
  if (unit.uid === L.HERO_UID) button.classList.add('is-hero');
  // 초상화는 머리만 보여 준다. 전신을 30px 안에 넣으면 얼굴이 몇 픽셀뿐이다.
  button.append(avatar(unit.sprite, 'head'));
  const enemy = unit.side === 'enemy';
  if (!enemy) button.append(text('span', 'pname', unit.name));

  // **아군의 막대는 세 겹이다**: 지금 체력, 모으고 있는 수가 깎을 몫, 보호막이 받을 몫. 숫자를
  // 읽고 빼 보는 대신 "이대로 맞으면 어디까지 가는가"가 막대에서 보여야 답을 고를 수 있다.
  const hp = el('div', 'bar');
  hp.append(el('span'));
  if (!enemy) {
    hp.append(el('i', 'mending'));
    hp.append(el('i', 'coming'));
    hp.append(el('i', 'guard'));
    hp.append(el('b'));
  }
  button.append(hp);

  // 동료도 마나를 쓰므로 마나가 보여야 한다. 사제가 왜 가만히 있는지가
  // 화면에 없으면 고장 난 것처럼 보인다. 마나가 없는 유닛에게는 빈 자리를
  // 두지 않는다 — 지금은 없지만 앞으로 생길 수 있어서 클래스로 가른다.
  if (!enemy) {
    const mp = el('div', 'bar mp thin');
    mp.append(el('span'));
    mp.hidden = unit.maxMp <= 0;
    button.append(mp);
  }

  // 걸려 있는 것 — 지속 피해·지속 회복·기절·도발·혼란·강화·약화. 적과 아군을
  // 가리지 않고 같은 자리에 붙는다.
  button.append(el('div', 'status'));

  // 피해와 회복이 뜨는 자리. 전장에서 유닛이 뭉쳐 있으면 누가 맞았는지 숫자가
  // 겹쳐 읽히지 않아서, 초상화 위에도 같은 숫자를 띄운다.
  button.append(el('div', 'pops'));

  button.addEventListener('click', () => onPortrait(unit.uid));
  const item = el('li');
  item.append(button);
  return item;
}

function renderPortraits(state) {
  for (const [id, side] of [['enemy-portraits', 'enemy'], ['portraits', 'ally']]) {
    const list = $(id);
    list.textContent = '';
    for (const unit of state.units.filter((u) => u.side === side && !u.dead)) {
      list.append(makePortrait(unit));
    }
  }
}

// 지금 모으고 있는 수. 한 번에 하나뿐이다(`omens.js`).
const omenNow = (state) => state.units.find((u) => !u.dead && u.cast && u.cast.omen) || null;

function syncPortraitList(state, id) {
  const boss = omenNow(state);
  const omen = boss && O.BY_ID[boss.cast.omen];
  const casting = L.hero(state).cast;
  const pending = casting && casting.player ? L.playerSkill(state, casting.skillId) : null;

  for (const item of $(id).children) {
    const button = item.firstElementChild;
    const unit = AI.byUid(state, button.dataset.uid);
    if (!unit) continue;
    const share = unit.hp / unit.maxHp;
    const bar = button.querySelector('.bar');
    bar.firstElementChild.style.width = `${share * 100}%`;
    bar.classList.toggle('low', share <= 0.3);
    button.classList.toggle('dead', unit.dead);
    button.classList.toggle('casting', Boolean(unit.cast));

    if (unit.side === 'ally') {
      const mana = button.querySelector('.bar.mp');
      if (unit.maxMp > 0) mana.firstElementChild.style.width = `${(unit.mp / unit.maxMp) * 100}%`;
      bar.querySelector('b').textContent = num(Math.max(0, Math.round(unit.hp)));

      const hit = omen && !unit.dead && (!boss.cast.targetUid || boss.cast.targetUid === unit.uid);
      const guard = unit.ward ? unit.ward.left / unit.maxHp : 0;
      // 맹독과 표적은 떨어지는 순간이 아니라 그 뒤로 깎는다. 막대에는 한 번에 깎이는 둘만 그린다.
      const loss = hit && omen.kind !== 'dot' && omen.pct ? Math.max(0, omen.pct - guard) : 0;
      const coming = bar.querySelector('.coming');
      coming.style.left = `${Math.max(0, share - loss) * 100}%`;
      coming.style.width = `${Math.min(share, loss) * 100}%`;
      const shield = bar.querySelector('.guard');
      shield.style.width = `${Math.min(1, guard) * 100}%`;
      // 외우고 있는 회복이 채울 몫.
      const near = pending && pending.heal && (casting.targetUid === unit.uid
        || (pending.radius && AI.dist(unit, casting.targetUid ? AI.byUid(state, casting.targetUid) || unit : casting) <= pending.radius));
      const fill = near ? (pending.heal * L.hero(state).healPower) / unit.maxHp : 0;
      const mending = bar.querySelector('.mending');
      mending.style.left = `${share * 100}%`;
      mending.style.width = `${Math.min(1 - share, fill) * 100}%`;

      const cursed = state.dots.some((dot) => dot.targetUid === unit.uid && dot.omen);
      const hunted = unit.auras.some((a) => a.skillId === 'omenHunt');
      button.classList.toggle('threat', Boolean(hit));
      button.classList.toggle('fatal', Boolean(hit && loss >= share));
      button.classList.toggle('cursed', !unit.dead && cursed);
      button.classList.toggle('hunted', !unit.dead && hunted);
      const wait = state.queued;
      button.classList.toggle('queued', Boolean(wait && wait.target && wait.target.uid === unit.uid));
      button.classList.toggle('mended', Boolean(casting && casting.targetUid === unit.uid));
    }
    button.classList.toggle('valid', Boolean(app.aiming) && isValidUnitTarget(state, unit));
    syncStatus(button, state, unit);
  }
}

// 전장 위의 띠. 무엇이 누구에게 몇 초 뒤에 떨어지는가, 그리고 무엇으로 받는가.
function syncOmen(state) {
  const boss = omenNow(state);
  const box = $('omen');
  box.hidden = !boss;
  if (!boss) { box.dataset.at = ''; return; }
  const cast = boss.cast;
  const def = O.BY_ID[cast.omen];
  const key = `${boss.uid}:${cast.startedAt}`;
  if (box.dataset.at !== key) {
    box.dataset.at = key;
    box.className = `omen ${cast.omen}`;
    $('omen-icon').innerHTML = Icons.svg(def.icon);
    const target = cast.targetUid ? AI.byUid(state, cast.targetUid) : null;
    $('omen-text').textContent = t(target ? 'hl.omenOn' : 'hl.omenAll', { name: def.name, to: target ? target.name : '' });
    const answer = app.skills.map((id) => heroSkill(id)).find((skill) => O.answers(cast.omen, skill));
    $('omen-answer').textContent = '';
    if (answer) {
      $('omen-answer').append(icon(answer.icon));
      $('omen-answer').append(document.createTextNode(answer.name));
    }
  }
  const left = (cast.endsAt - state.t) / Math.max(0.001, cast.endsAt - cast.startedAt);
  $('omen-fill').style.width = `${Math.max(0, left) * 100}%`;
}

// 지금 답이 되는 스킬인가. 떨어지기 전의 수뿐 아니라 걸려 있는 맹독·표적과 막 지나간 파동도 본다.
function wanted(state, def) {
  const boss = omenNow(state);
  if (boss && boss.cast.omen !== 'shock' && boss.cast.omen !== 'bane' && O.answers(boss.cast.omen, def)) return true;
  return Boolean(state.omens) && state.omens.watch.some((w) => w.id !== 'smash' && !w.answered && O.answers(w.id, def));
}

// 걸린 것과 그려진 것이 다를 때만 다시 그린다. 매 틱 통째로 갈아 끼우면
// 초상화 다섯 개가 초당 30번 새로 만들어진다 — 아이콘은 점보다 만드는 값이 커서
// 이 비교가 더 중요해졌다.
function syncStatus(button, state, unit) {
  const box = button.querySelector('.status');
  const list = L.statusesOf(state, unit);
  const now = list.map((st) => st.kind).join(' ');
  if (box.dataset.on === now) return;
  box.dataset.on = now;
  box.textContent = '';
  for (const st of list) {
    const node = icon(st.icon, st.css);
    // 아이콘만으로는 무엇인지 물어볼 곳이 없다. 마우스가 있는 환경에서만
    // 보이지만, 없다고 잃는 것도 없다.
    node.title = msg(st.name);
    box.append(node);
  }
}

function syncPortraits(state) {
  syncPortraitList(state, 'portraits');
  syncPortraitList(state, 'enemy-portraits');
}

// 초상화 위에 뜨는 숫자. 전장의 숫자와 같은 값이고, 뭉쳐 싸울 때 그쪽이
// 겹쳐 읽히지 않아 여기에도 띄운다.
// 돌려받은 마나. 마나 막대 위에 띄워 무엇이 찼는지 눈이 찾아가게 한다.
function popMana(n) {
  const node = text('div', 'pop mana-pop', `+${num(n)}`);
  $('hero-mp-fill').parentNode.parentNode.append(node);
  node.addEventListener('animationend', () => node.remove());
}

function popPortrait(uid, label, cls) {
  const button = document.querySelector(`.portrait[data-uid="${uid}"]`);
  if (!button) return;
  const node = text('div', `pop ${cls}`, label);
  button.querySelector('.pops').append(node);
  node.addEventListener('animationend', () => node.remove());
}

// 전투 화면이 보는 스킬은 전부 지금 레벨의 것이다. 정의를 직접 보면 마나와
// 회복량이 1레벨의 값으로 뜬다. 전투 중에는 레벨이 바뀌지 않으므로 진행
// 상태에서 읽어도 전투가 굳혀 둔 값과 같다.
const heroSkill = (id) => P.skillDef(app.progress, id);

function renderSkillbar() {
  const bar = $('skillbar');
  bar.textContent = '';

  for (const id of app.skills) {
    const def = heroSkill(id);
    const button = el('button', 'slot');
    button.type = 'button';
    button.dataset.skill = id;
    button.setAttribute('aria-pressed', 'false');
    button.append(icon(def.icon, 'glyph'));
    button.append(text('span', 'sname', def.name));
    const cost = el('span', 'cost');
    if (def.mp) cost.textContent = num(def.mp);
    else cost.append(icon('minus'));
    button.append(cost);
    const cool = el('div', 'cool');
    cool.style.transform = 'scaleY(0)';
    button.append(cool);
    button.addEventListener('click', () => onSkill(id));
    bar.append(button);
  }

  // 물약은 스킬이 아니라 아이템이지만 손이 가는 자리는 같아야 한다.
  // 들고 온 것만 자리를 차지한다 — 없는 물약이 회색으로 남아 있으면 스킬 칸만 좁아진다.
  for (const potion of Object.values(D.POTIONS)) {
    if (!(app.battle.potions[potion.id] > 0)) continue;
    const button = el('button', 'slot');
    button.type = 'button';
    button.dataset.potion = potion.id;
    button.append(icon(potion.icon, 'glyph'));
    button.append(text('span', 'sname', potion.name));
    button.append(text('span', 'cost', `×${app.battle.potions[potion.id]}`));
    const cool = el('div', 'cool');
    cool.style.transform = 'scaleY(0)';
    button.append(cool);
    button.addEventListener('click', () => onPotion(potion.id));
    bar.append(button);
  }
}

function syncSkillbar(state) {
  const hero = L.hero(state);
  for (const button of $('skillbar').children) {
    const cool = button.querySelector('.cool');
    if (button.dataset.potion) {
      const potion = D.POTIONS[button.dataset.potion];
      const left = Math.max(0, state.potionReadyAt - state.t);
      cool.style.transform = `scaleY(${left / potion.cd})`;
      const held = state.potions[potion.id] || 0;
      button.querySelector('.cost').textContent = `×${held}`;
      button.classList.toggle('short', held === 0);
      continue;
    }
    const def = heroSkill(button.dataset.skill);
    const slot = L.skillSlot(state, button.dataset.skill);
    const left = Math.max(0, slot.readyAt - state.t);
    cool.style.transform = `scaleY(${left / def.cd})`;
    button.classList.toggle('short', hero.mp < def.mp);
    button.classList.toggle('wanted', left <= 0 && hero.mp >= def.mp && !hero.dead && wanted(state, def));
    button.classList.toggle('queued', Boolean(state.queued && state.queued.skillId === def.id));
    button.setAttribute('aria-pressed', String((app.aiming || basicSkill()) === def.id));
  }

  // 주인공이 쓰러져도 전투는 이어진다. 스킬이 왜 안 나가는지가 화면에 없으면
  // 고장 난 것으로 보인다. **굳은 동안에도 마찬가지다.**
  $('skillbar').classList.toggle('down', hero.dead || L.stunned(state, hero));

  const share = hero.hp / hero.maxHp;
  $('hero-hp-fill').style.width = `${Math.max(0, share) * 100}%`;
  $('hero-hp-text').textContent = t('hl.hpLine', { now: num(Math.max(0, Math.round(hero.hp))), max: num(hero.maxHp) });
  $('hero-hp-fill').parentNode.classList.toggle('low', share <= DANGER.on);
  $('hero-mp-fill').style.width = `${(hero.mp / hero.maxMp) * 100}%`;
  $('hero-mp-text').textContent = t('hl.mpLine', { now: num(Math.round(hero.mp)), max: num(hero.maxMp) });

  syncDanger(hero, share);
}

// **주인공이 위험하다는 것을 화면이 알린다.** 주인공은 힐이 끊긴 채로 몇 초에
// 걸쳐 죽는데, 눈은 전장과 스킬바에 있어서 그 몇 초가 통째로 보이지 않았다.
// 켜는 선과 끄는 선을 다르게 둔 것은, 한 선만 쓰면 그 언저리에서 경고가
// 깜빡이며 켜졌다 꺼졌다 하기 때문이다.
// 카드를 누르면 바로 나가는 기본 치유. 등록한 것 가운데 동료 하나를 채우는 첫 스킬이다.
function basicSkill() {
  const heals = app.skills.filter((id) => {
    const def = D.PLAYER_SKILLS[id];
    return def && def.targeting === 'ally' && def.heal && !def.cleanse;
  });
  return heals[0] || null;
}

const DANGER = { on: 0.35, off: 0.5 };

function syncDanger(hero, share) {
  const danger = !hero.dead && share <= DANGER.on;
  // 소리는 들어올 때 한 번뿐이고, 끄는 선 위로 되짚어 올라와야 다시 무장한다.
  if (danger && !app.danger) { sound.play('danger'); app.danger = true; }
  if (hero.dead || share > DANGER.off) app.danger = false;

  $('hero-bars').classList.toggle('danger', danger);
  $('field').classList.toggle('danger', danger);
}

// --- 조준과 조작 -------------------------------------------------------

const AIM_HINT = {
  ally: t('hl.pickAlly'),
  enemy: t('hl.pickEnemy'),
  'area-ally': t('hl.pickSpotAlly'),
  'area-enemy': t('hl.pickSpotEnemy'),
};

// 사거리 밖은 고를 수 있는 대상이 아니다. 눌러 보고 나서야 "사거리 밖"이라고
// 알려 주면, 그동안 쿨타임이 도는 다른 스킬을 놓친다.
function isValidUnitTarget(state, unit) {
  if (!app.aiming || unit.dead) return false;
  const def = heroSkill(app.aiming);
  const side = (def.targeting === 'ally' || def.targeting === 'area-ally') ? 'ally'
    : (def.targeting === 'enemy' || def.targeting === 'area-enemy') ? 'enemy' : null;
  if (unit.side !== side) return false;
  return AI.dist(L.hero(state), unit) <= def.range;
}

// --- 첫 전투 안내 -------------------------------------------------------

// 한 번 끝까지 본 사람에게는 다시 띄우지 않는다. 진행이 아니라 이 기기에서 본 적이
// 있는가라 저장본이 아니라 따로 둔다 — 저장본에 넣으면 판이 바뀌어 저장본을 버릴 때
// 다시 뜬다.
//
// **멈춘 채로 하나씩만 짚는다.** 예전에는 글 한 줄이 전투와 함께 흘러가, 읽는 동안 동료가
// 쓰러졌다. 지금은 그 일이 처음 일어나는 순간에 멈추고, 누를 것을 누르면 이어진다.
const COACH_KEY = 'web-games.healer.coached2';
const coach = { on: false, step: null, done: {}, timer: 0 };

function sayCoach(step, vars, spots) {
  clearTimeout(coach.timer);
  document.querySelectorAll('.coach-spot').forEach((node) => node.classList.remove('coach-spot'));
  coach.step = step;
  $('coach').hidden = !step;
  if (!step) return;
  $('coach').textContent = t(`hl.guide.${step}`, vars);
  for (const node of spots || []) if (node) node.classList.add('coach-spot');
}

function startCoach() {
  let seen = false;
  try { seen = localStorage.getItem(COACH_KEY) === '1'; } catch { /* 무시 */ }
  coach.on = !seen;
  coach.done = {};
  coach.hold = false;
  sayCoach(null);
}

const portraitOf = (uid) => document.querySelector(`.portrait[data-uid="${uid}"]`);
const slotOf = (id) => document.querySelector(`.slot[data-skill="${id}"]`);

// 매 프레임 본다. 멈출 일이 생기면 멈추고, 기다리던 일이 끝나면 푼다.
function tickCoach(state) {
  if (!coach.on || state.status !== 'fighting' || L.hero(state).dead) {
    if (coach.hold) { coach.hold = false; sayCoach(null); }
    return;
  }
  if (coach.hold) return;
  const guard = app.skills.find((id) => O.answers('smash', D.PLAYER_SKILLS[id]));
  if (!coach.done.heal && basicSkill()) {
    const hurt = AI.alive(state, 'ally').filter((u) => u.hp / u.maxHp <= 0.85
      && AI.dist(L.hero(state), u) <= heroSkill(basicSkill()).range)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt && !omenNow(state)) {
      coach.hold = true;
      coach.uid = hurt.uid;
      sayCoach('heal', { name: hurt.name }, [portraitOf(hurt.uid)]);
      return;
    }
  }
  const boss = omenNow(state);
  if (!coach.done.smash && guard && boss && boss.cast.omen === 'smash' && state.t - boss.cast.startedAt > 0.5) {
    const slot = L.skillSlot(state, guard);
    if (state.t < slot.readyAt || L.hero(state).cast) return;
    const target = AI.byUid(state, boss.cast.targetUid);
    coach.hold = true;
    coach.uid = target.uid;
    coach.skill = guard;
    sayCoach('smash', { name: target.name, skill: heroSkill(guard).name }, [slotOf(guard)]);
  }
}

// 안내 중에 누른 것. 짚은 것이 아니면 받지 않는다 — 멈춘 판에서 딴것이 나가면 안내가 말한
// 것과 다른 일이 일어난다.
function coachAllows(kind, id) {
  if (!coach.hold) return true;
  if (coach.step === 'heal') return kind === 'ally' && id === coach.uid;
  if (coach.step === 'smash') return kind === 'skill' && id === coach.skill;
  if (coach.step === 'smash2') return kind === 'ally' && id === coach.uid;
  return true;
}

function coachDid(kind) {
  if (!coach.hold) {
    // 안내보다 먼저 스스로 해 봤으면 그 안내는 건너뛴다.
    if (kind === 'heal') { coach.done.heal = true; endCoach(); }
    return;
  }
  if (coach.step === 'smash' && kind === 'skill') {
    const target = AI.byUid(app.battle, coach.uid);
    sayCoach('smash2', { name: target.name }, [portraitOf(coach.uid)]);
    return;
  }
  coach.done[coach.step === 'heal' ? 'heal' : 'smash'] = true;
  coach.hold = false;
  sayCoach(null);
  endCoach();
}

function coachAnswered() {
  if (!coach.on || !coach.done.smash || coach.done.last) return;
  coach.done.last = true;
  sayCoach('last');
  coach.timer = setTimeout(() => sayCoach(null), 6000);
  endCoach();
}

// 둘 다 겪었으면 다시 띄우지 않는다.
function endCoach() {
  if (!coach.done.last || !coach.done.heal) return;
  coach.on = false;
  try { localStorage.setItem(COACH_KEY, '1'); } catch { /* 무시 */ }
}

function setAiming(skillId) {
  app.aiming = skillId;
  const def = skillId ? heroSkill(skillId) : null;
  field.classList.toggle('aiming', Boolean(skillId));
  document.body.classList.toggle('aiming-mode', Boolean(skillId));
  $('aim-hint').textContent = def ? t('hl.aimLine', { name: def.name, how: AIM_HINT[def.targeting] }) : t('hl.aimIdle');
  if (!def) $('aim').hidden = true;
}

function onSkill(skillId) {
  const state = app.battle;
  if (!state || state.status !== 'fighting' || app.halted || !coachAllows('skill', skillId)) return;
  const def = heroSkill(skillId);

  if (app.aiming === skillId) {
    // 범위 스킬은 한 번 더 누르면 가장 많이 덮는 자리에 스스로 떨어진다. 바쁜 판에서 전장의
    // 한 점을 고르는 것은 판단이 아니라 손재주다.
    if (def.targeting === 'area-ally' || def.targeting === 'area-enemy') { cast(skillId, crowdOf(state, def)); return; }
    sound.play('click');
    setAiming(null);
    return;
  }

  // 대상이 필요 없는 스킬은 조준 단계 없이 바로 나간다. 한 번 더 누르게 하면
  // 마나가 급할 때 손이 늦는다.
  if (def.targeting === 'self') { cast(skillId, {}); return; }

  // 못 쓰는 이유를 적어 준다. 소리만 내고 말면 스킬을 눌러도 조준이 시작되지
  // 않는 것으로만 보이고, 이어서 초상화를 눌러도 아무 일이 없는 것이 된다.
  const slot = L.skillSlot(state, skillId);
  if (slot.readyAt - state.t > 1.6) { sound.play('deny'); note(t('hl.why.cooldown')); return; }
  if (L.hero(state).mp < def.mp) { sound.play('deny'); note(t('hl.why.noMana')); return; }
  sound.play('click');
  setAiming(skillId === basicSkill() ? null : skillId);
  coachDid('skill');
}

// 가장 많은 사람을 덮는 자리. 회복은 다친 사람만 센다.
function crowdOf(state, def) {
  const heal = def.targeting === 'area-ally';
  const pool = AI.alive(state, heal ? 'ally' : 'enemy');
  const count = (u) => pool.filter((v) => AI.dist(u, v) <= def.radius && (!heal || !def.heal || v.hp < v.maxHp)).length;
  const reach = pool.filter((u) => AI.dist(L.hero(state), u) <= def.range);
  const best = (reach.length ? reach : pool).sort((a, b) => count(b) - count(a))[0];
  return best ? { uid: best.uid } : {};
}

function onPotion(potionId) {
  const state = app.battle;
  if (!state || app.halted || coach.hold) return;
  const result = L.usePotion(state, potionId);
  sound.play(result.ok ? (potionId === 'health' ? 'heal' : 'mana') : 'deny');
  if (!result.ok) note(msg(result.reason));
}

// 초상화는 아군을 살리는 자리이자 적을 치는 자리다. 스킬을 고르지 않은 채
// 누르면 아무 일도 일어나지 않는데, 그것이 초상화를 누를 수 없는 것으로 읽힌다.
function onPortrait(uid) {
  const state = app.battle;
  if (!state || app.halted) return;
  const unit = AI.byUid(state, uid);
  if (!unit || unit.dead) return;
  if (!coachAllows(unit.side, uid)) return;
  // 고른 것이 없으면 기본 치유가 나간다. 치유마다 스킬과 대상을 두 번 누르던 때에는 한 판에
  // 백 번 가까이 눌렀다.
  const skillId = app.aiming || (unit.side === 'ally' ? basicSkill() : null);
  if (!skillId) { sound.play('click'); note(t('hl.pickSkillFirst')); return; }
  cast(skillId, { uid });
}

function playCast(def) {
  if (def.mana) sound.play('mana');
  else if (def.targeting === 'enemy' || def.targeting === 'area-enemy') sound.play('strike');
  else if (def.radius && def.tick) sound.play('zone');
  else if (def.radius) sound.play('area');
  else sound.play('heal');
}

function cast(skillId, target) {
  const def = heroSkill(skillId);
  const result = L.order(app.battle, skillId, target);
  if (!result.ok) {
    sound.play('deny');
    note(msg(result.reason));
    return;
  }
  setAiming(null);
  coachDid(skillId === basicSkill() ? 'heal' : 'cast');
  if (result.queued) { sound.play('click'); note(t('hl.queued', { name: def.name })); return; }
  playCast(def);
}

// 화면을 누른 곳을 전투 좌표로. 아군을 겨냥하는 개별 대상 스킬은 정확히 그림
// 위를 눌러야 하면 손가락으로는 거의 맞지 않아, 가까운 대상을 집어 준다.
const SNAP = 12;

field.addEventListener('pointerdown', (event) => {
  const state = app.battle;
  if (!state || state.status !== 'fighting' || app.halted || coach.hold) return;
  const skillId = app.aiming || basicSkill();
  if (!skillId) return;

  const rect = field.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * D.FIELD.w;
  const y = ((event.clientY - rect.top) / rect.height) * D.FIELD.h;
  const def = heroSkill(skillId);

  if (def.targeting === 'area-ally' || def.targeting === 'area-enemy') {
    cast(skillId, { x, y });
    return;
  }

  const side = def.targeting === 'ally' ? 'ally' : 'enemy';
  const pick = AI.nearest({ x, y }, AI.alive(state, side));
  if (!pick || AI.dist(pick, { x, y }) > SNAP) {
    if (!app.aiming) return;
    sound.play('deny');
    note(t('hl.pickExactly'));
    return;
  }
  cast(skillId, { uid: pick.uid });
});

// 범위·장판이 어디까지 닿는지 미리 보여 준다. 마우스에서만 의미가 있고,
// 손가락은 누르는 순간이 곧 발동이라 미리 보기가 없다.
field.addEventListener('pointermove', (event) => {
  if (event.pointerType === 'touch') return;
  const def = app.aiming ? heroSkill(app.aiming) : null;
  const aim = $('aim');
  if (!def || !def.radius) { aim.hidden = true; return; }
  const rect = field.getBoundingClientRect();
  aim.hidden = false;
  aim.style.left = `${((event.clientX - rect.left) / rect.width) * 100}%`;
  aim.style.top = `${((event.clientY - rect.top) / rect.height) * 100}%`;
  aim.style.width = `${pctX(def.radius * 2)}%`;
  aim.style.height = `${pctY(def.radius * 2)}%`;
});

field.addEventListener('pointerleave', () => { $('aim').hidden = true; });

// 무리 사이에 배경을 흘린다. 유닛 좌표는 그대로 두고 배경만 미는 것이라
// 사거리와 장판 반경은 아무 영향을 받지 않는다.
function syncScene(state) {
  const shift = (state.scroll || 0) % D.FIELD.w;
  $('scene').style.transform = `translateX(${-(shift / D.FIELD.w) * 50}%)`;
  field.classList.toggle('marching', Boolean(state.marching));
}

// 조준 중인 스킬의 사거리를 주인공 발밑에 그린다. 주인공이 저절로 움직이므로
// 매 프레임 따라다녀야 한다.
function syncReach(state) {
  const reach = $('reach');
  const def = app.aiming ? heroSkill(app.aiming) : null;
  if (!def || !def.range) { reach.hidden = true; return; }
  const hero = L.hero(state);
  reach.hidden = false;
  reach.style.left = `${pctX(hero.x)}%`;
  reach.style.top = `${pctY(hero.y)}%`;
  reach.style.width = `${pctX(def.range * 2)}%`;
  reach.style.height = `${pctY(def.range * 2)}%`;
}

function note(label) {
  $('log').textContent = label;
}

// --- 전투 진행 ---------------------------------------------------------

let raf = 0;
let lastFrame = 0;

function handleEvents(state, events) {
  for (const event of events) {
    if (event.type === 'dodge') {
      const unit = AI.byUid(state, event.uid);
      if (unit) floatText(unit, t('hl.miss'), 'miss');
      continue;
    }
    // 수가 떨어졌다. 화면이 한 번 흔들리는 것은 평타와 갈라 보이게 하려는 것이다.
    if (event.type === 'omen') {
      sound.play('omen');
      field.classList.remove('shake');
      void field.offsetWidth;
      field.classList.add('shake');
      continue;
    }
    if (event.type === 'answer') {
      const unit = AI.byUid(state, event.uid);
      const label = t(`hl.answer.${event.omen}`);
      if (unit) { floatText(unit, label, 'answer'); popPortrait(unit.uid, label, 'answer'); }
      popMana(event.mana);
      sound.play('answer');
      note(t('hl.answered', { n: event.mana }));
      coachAnswered();
      continue;
    }
    if (event.type === 'queued') { playCast(heroSkill(event.skillId)); continue; }
    if (event.type === 'rage') { note(msg(event)); sound.play('danger'); field.classList.add('rage'); continue; }
    if (event.type === 'damage' && event.soak > 0) popPortrait(event.uid, t('hl.soaked', { n: num(event.soak) }), 'soak');
    if (event.type === 'damage' || event.type === 'heal') {
      const unit = AI.byUid(state, event.uid);
      if (unit && event.amount > 0) {
        const heal = event.type === 'heal';
        // 치명타는 느낌표와 큰 글자로 가른다. 색만 다르게 하면 피해·회복과
        // 헷갈리고, 숫자만 크게 하면 그냥 많이 맞은 것으로 보인다.
        const kind = `${heal ? 'heal' : 'harm'}${event.crit ? ' crit' : ''}`;
        const label = `${heal ? '+' : '−'}${num(event.amount)}${event.crit ? '!' : ''}`;
        floatText(unit, label, kind);
        popPortrait(unit.uid, label, kind);
      }
      continue;
    }
    if (event.type === 'cast') {
      // 누가 무엇을 썼는지가 글자로만 지나가면 전투를 보면서는 못 읽는다.
      // 시전한 유닛 머리 위로 그 스킬의 아이콘을 띄운다.
      const caster = AI.byUid(state, event.uid);
      if (caster && event.icon) floatIcon(caster, event.icon, `skill ${event.css || ''}`);
      if (event.skillId) {
        if (event.radius) pulse(event.x, event.y, event.radius, event.skillId === 'pyre' ? 'harm' : '');
      } else {
        // 동료가 쓴 스킬은 글자로만 알린다. 소리까지 겹치면 내 조작음이 묻힌다.
        note(msg(event));
      }
      continue;
    }
    // 예고된 큰 한 방을 모으기 시작했다. 소리와 글자로 알리고, 누구에게 떨어지는지는
    // 초상화가 끝날 때까지 짚는다(`syncPortraitList`).
    if (event.type === 'telegraph') {
      // 판의 시계가 낸 수는 전장 위의 띠가 알린다.
      if (!event.omen) note(msg(event));
      sound.play('danger');
      continue;
    }
    // 기절은 지속 상태라 유닛에 테가 돌지만(syncUnits), 걸린 순간은 글자로도
    // 알린다 — 굳는 것이 몇 초뿐이라 놓치면 무엇이 일어났는지 알 수 없다.
    if (event.type === 'stun') {
      const target = AI.byUid(state, event.uid);
      if (target) floatText(target, t('hl.st.stun'), 'miss');
      note(msg(event));
      continue;
    }
    // 혼란. 걸린 적이 제 편을 치기 시작하는데, 그 순간을 알리지 않으면 화면에서는
    // 적이 갑자기 이상하게 구는 것으로 보인다.
    if (event.type === 'confuse') {
      const target = AI.byUid(state, event.uid);
      if (target) floatText(target, t('hl.st.confuse'), 'daze');
      note(msg(event));
      continue;
    }
    // 강화·약화가 걸린 순간. 지속 상태는 초상화의 점이 알리지만, 걸린 순간이
    // 화면에 없으면 점이 언제 왜 생겼는지 알 수 없다.
    if (event.type === 'aura') {
      const target = AI.byUid(state, event.uid);
      if (target) floatIcon(target, event.icon, `skill ${event.buff ? 'boon' : 'wilt'}`);
      continue;
    }
    if (event.type === 'death') {
      note(msg(event));
      if (event.side === 'ally') sound.play('down');
      continue;
    }
    // 다음 무리를 찾아 나선다. 쓰러진 적을 치우지 않으면 걸어서 다른 곳에 온
    // 것인데 시체가 따라온 꼴이 된다.
    if (event.type === 'march') {
      for (const [uid, node] of unitNodes) {
        const unit = AI.byUid(state, uid);
        if (unit && unit.dead) { node.remove(); unitNodes.delete(uid); }
      }
      note(msg(event));
      continue;
    }
    if (event.type === 'wave') {
      note(msg(event));
      sound.play('wave');
      $('wave').textContent = `${event.index + 1} / ${event.total}`;
      renderPortraits(state);
      continue;
    }
    if (event.type === 'end') sound.play(event.result === 'won' ? 'win' : 'lose');
  }
}

function loop(now) {
  raf = requestAnimationFrame(loop);
  const state = app.battle;
  if (!state) return;

  const dt = lastFrame ? (now - lastFrame) / 1000 : 0;
  lastFrame = now;

  tickCoach(state);
  if (!app.paused && !app.halted && !coach.hold) L.advance(state, dt);
  handleEvents(state, L.drainEvents(state));
  syncUnits(state);
  syncZones(state);
  syncPortraits(state);
  syncOmen(state);
  syncSkillbar(state);
  syncReach(state);
  syncScene(state);
  $('skip').hidden = !(state.status === 'fighting' && L.hero(state).dead);

  if (state.status !== 'fighting') finishBattle(state);
}

$('skip').addEventListener('click', () => {
  const state = app.battle;
  if (!state || state.status !== 'fighting') return;
  sound.play('click');
  // 남은 판을 한 번에 돌린다. 끝을 알리는 이벤트는 남아 다음 프레임이 소리와 결과를 맡는다.
  L.finish(state);
});

// 멈춤. 도움말과 탭 숨김(`paused`)과 따로 센다 — 하나로 쓰면 도움말을 닫을 때 손으로 멈춘
// 것까지 풀린다.
function halt(on) {
  app.halted = on;
  $('paused').hidden = !on;
  $('pause').setAttribute('aria-pressed', String(on));
  lastFrame = 0;
}

$('pause').addEventListener('click', () => { sound.play('click'); if (app.battle) halt(!app.halted); });
$('resume').addEventListener('click', () => { sound.play('click'); halt(false); });
$('give-up').addEventListener('click', () => {
  sound.play('click');
  const state = app.battle;
  halt(false);
  if (state) L.giveUp(state);
});

function startBattle() {
  field.querySelectorAll('.unit, .zone, .float, .pulse').forEach((node) => node.remove());
  unitNodes.clear();
  zoneNodes.clear();

  // 배경은 전투당 한 번만 만든다. 씨앗을 퀘스트에 묶어 두어 같은 퀘스트가 늘
  // 같은 모습이 되게 했다 — 다시 도전할 때마다 돌 배치가 바뀌면 다른 곳으로 보인다.
  // 두 장을 이어 붙인다. 무리 사이에 배경을 흘릴 때 한 장 폭만큼 밀린 자리에서
  // 되감아야 이음매가 안 보이는데, 같은 그림 두 장이면 그 자리가 정확히 맞는다.
  const scene = Scenes.svg(app.quest.scene, app.quest.id.length * 977 + app.quest.level);
  $('scene').innerHTML = scene + scene;
  $('scene').style.transform = 'translateX(0)';

  app.battle = L.createBattle({
    quest: app.quest,
    party: app.party.map(Roster.toParty),
    skills: app.skills,
    heroStats: P.stats(app.progress),
    skillLevels: P.skillLevels(app.progress),
    heroLevel: app.progress.charLevel,
    // 상점에서 사서 채운 것이 그대로 들어간다. 전투에서 쓴 만큼은 돌아오지 않는다.
    potions: Object.assign({}, app.progress.potions),
    seed: (Math.random() * 1e9) | 0,
  });
  app.lootSeed = (Math.random() * 1e9) | 0;
  // **계약은 여기서 굳는다.** 결과 화면에서 다시 계산하면 그사이 신뢰도가
  // 움직여 부른 값과 준 값이 갈린다 — 그 차이가 곧 다음 신뢰도라 조용히 어긋난다.
  app.contracts = partyContracts();
  app.progress.lastParty = app.party.map((member) => member.name);
  persist();

  setAiming(null);
  startCoach();
  app.danger = false;
  halt(false);
  field.classList.remove('rage', 'shake');
  $('hero-bars').classList.remove('danger');
  $('field').classList.remove('danger');
  renderPortraits(app.battle);
  renderSkillbar();
  $('wave').textContent = `1 / ${app.quest.waves.length}`;
  note('');
  show('battle', `${msg(app.quest.name)} · Lv ${app.quest.level}`);

  L.drainEvents(app.battle);
  lastFrame = 0;
  app.paused = false;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(loop);
}

function finishBattle(state) {
  cancelAnimationFrame(raf);
  raf = 0;
  app.battle = null;
  setAiming(null);
  openResult(state);
}

// 탭이 뒤로 가면 프레임이 멈추므로 돌아왔을 때 큰 dt가 한 번에 들어온다.
// logic.advance가 0.25초로 자르지만, 아예 멈춰 두는 편이 정직하다.
document.addEventListener('visibilitychange', () => {
  // 돌아왔을 때 곧바로 싸움이 이어지면 첫 몇 초를 못 보고 맞는다. 손으로 푼다.
  if (document.hidden) { app.paused = true; if (app.battle) halt(true); }
  else if (!helpSheet.isOpen()) app.paused = false;
  lastFrame = 0;
});

// --- 결과 --------------------------------------------------------------

function partyMembers(state) {
  return state.units.filter((u) => u.side === 'ally').map((u) => ({
    id: u.uid, name: u.name, job: u.job,
  }));
}


function openResult(state) {
  const won = state.status === 'won';
  const quest = state.quest;
  const members = partyMembers(state);
  const reward = L.rewardOf(state);
  // 전리품은 쓰러뜨린 적에게서 굴린다. **한 번만 굴린다** — 전투의 난수를 쓰는
  // 함수라 다시 부르면 다른 것이 나온다.
  const drops = L.dropsOf(state);

  $('verdict').textContent = won ? t('hl.questDone') : t('hl.questFailed');
  $('verdict').className = `verdict ${won ? 'won' : 'lost'}`;

  const stage = quest.stage ? X.byId(quest.stage) : null;
  const downs = members.filter((m) => AI.byUid(state, m.id).dead).length;
  const om = state.omens ? state.omens.stats : { landed: 0, held: 0, answered: 0 };
  let trail = null;
  if (stage) {
    trail = X.record(app.progress.expedition, stage, { won, downs, landed: om.landed, answered: om.answered });
  }
  const judged = X.judge({ won, downs, landed: om.landed, answered: om.answered });
  $('stars').hidden = !stage || !won;
  $('stars').textContent = '';
  judged.forEach((got, i) => {
    const cell = el('div', got ? 'got' : '');
    cell.append(icon('star', got ? 'on' : ''));
    cell.append(text('small', null, t(`hl.x.star${i + 1}`)));
    $('stars').append(cell);
  });
  const whole = state.stats.healed + state.stats.overheal;
  const facts = $('facts');
  facts.textContent = '';
  for (const [label, value] of [
    [t('hl.fact.answered'), `${om.answered} / ${om.landed}`],
    [t('hl.fact.alive'), `${members.length - downs} / ${members.length}`],
    [t('hl.fact.over'), `${whole ? Math.round((state.stats.overheal / whole) * 100) : 0}%`],
  ]) {
    const cell = el('li');
    cell.append(text('b', null, value));
    cell.append(text('small', null, label));
    facts.append(cell);
  }

  const survived = members.filter((m) => !AI.byUid(state, m.id).dead).length;
  $('verdict-note').textContent = t('hl.resultTime', { t: Math.round(state.t), healed: num(Math.round(state.stats.healed)) })
    + t('hl.resultOverheal', { n: num(Math.round(state.stats.overheal)), casts: state.stats.casts })
    + t('hl.resultSurvived', { n: survived, total: members.length });

  // 경험치를 먼저 넣는다. 레벨이 오른 뒤라야 아래에서 계산하는 스탯이 맞다.
  const before = { char: app.progress.charLevel, job: P.jobLevel(app.progress) };
  const job = D.heroJob(app.progress.job);
  const gained = P.addExp(app.progress, reward.charExp, reward.jobExp);

  // **보수를 내고 남는 것이 주인공 몫이다.** 계약은 전투가 시작할 때 굳었고
  // (`app.contracts`), 여기서는 그대로 지불만 한다. 실패하면 길드가 내지
  // 않으므로 아무도 받지 못한다 — 대신 신뢰도로 갚는다.
  const deal = Hire.settle(quest, app.contracts, won, app.tips);
  app.progress.gold += deal.hero;

  // 전투에서 마신 물약은 돌아오지 않는다. 상점에서 사는 것이 뜻을 가지려면
  // 쓴 만큼 줄어야 한다.
  app.progress.potions = Object.assign({}, state.potions);

  // 명부 전체가 자란다. 데려간 쪽은 전부, 남은 쪽은 다른 파티에서 일한 몫만.
  const joinedNames = app.party.map((m) => m.name);
  const roster = Roster.awardExp(app.progress.roster, joinedNames,
    reward.charExp, (Math.random() * 1e9) | 0, app.progress.charLevel);

  // **데려간 동료는 약속한 보수를, 남은 동료는 다른 파티에서 번 몫을 받는다.**
  // 받은 돈으로 동료가 제 장비를 갖춘다 — 쓸 데가 없으면 저장본에 숫자만 쌓이고,
  // 보수를 흥정한 것이 화면의 글자로만 남는다.
  const paid = {};
  for (const row of deal.paid) paid[row.name] = row.gold;
  const purses = Roster.awardGold(app.progress.roster, joinedNames,
    won ? Hire.baseWage(quest) : 0, (Math.random() * 1e9) | 0, paid);
  const bought = new Map();
  for (const member of app.progress.roster) {
    const deal = Roster.goShopping(member, (Math.random() * 1e9) | 0);
    if (deal) bought.set(member.name, deal);
  }

  const expList = $('exp-gained');
  expList.textContent = '';
  expList.append(levelRow(t('hl.charExp', { n: num(reward.charExp) }), app.progress.charLevel, app.progress.charExp,
    app.progress.charLevel >= D.LEVEL.maxLevel ? 0 : D.LEVEL.charExpTo(app.progress.charLevel)));
  const jobLv = P.jobLevel(app.progress);
  const jobMax = D.jobMaxLevel(app.progress.job);
  expList.append(levelRow(`${job.name} +${num(reward.jobExp)}`, jobLv, P.jobExpOf(app.progress),
    jobLv >= jobMax ? 0 : D.LEVEL.jobExpTo(jobLv)));

  $('exp-note').textContent = t('hl.expBreak', { kills: num(reward.kills), guild: num(reward.guild), heal: num(reward.healExp) });

  // 레벨이 오른 것은 크게 알린다. 점수가 남았으면 캐릭터로 가는 단추를 띄운다.
  const ups = [];
  if (gained.charLevels) ups.push(t('hl.charLevelUp', { from: before.char, to: app.progress.charLevel }));
  if (gained.jobLevels) ups.push(t('hl.jobLevelUp', { job: job.name, from: before.job, to: jobLv }));
  if (gained.unlocked.length) ups.push(t('hl.newSkills', { list: gained.unlocked.map((def) => def.name).join(', ') }));
  const earned = Ach.check(app.progress, {
    won,
    downs: members.filter((m) => AI.byUid(state, m.id).dead).length,
    healed: state.stats.healed,
    overheal: state.stats.overheal,
    boss: quest.waves.some((wave) => wave.some((id) => D.ENEMIES[id] && D.ENEMIES[id].rank === 'boss')),
    gap: quest.level - before.char,
    mod: quest.mod,
  });
  if (trail && trail.finished) ups.unshift(t('hl.x.finished'));
  if (earned.length) ups.push(t('hl.achNew', { list: earned.map((id) => t(`hl.ach.${id}.name`)).join(', ') }));
  $('levelup').textContent = ups.join(' · ');
  $('levelup').hidden = !ups.length;
  $('to-char').hidden = P.freePoints(app.progress) + P.freeSkillPoints(app.progress) <= 0;

  const causes = L.lossCauses(state);
  $('cause-panel').hidden = !causes.length;
  $('causes').textContent = '';
  for (const cause of causes) {
    $('causes').append(text('li', cause.tip ? 'tip' : null, msg(cause)));
  }

  $('guild-panel').hidden = !won;
  $('drop-panel').hidden = !won;
  $('gain-panel').hidden = !won;
  $('roster-panel').hidden = false;
  // 깬 의뢰는 게시판에서 사라진다. 다시 도전을 남겨 두면 같은 의뢰의 보상을
  // 몇 번이고 받을 수 있다.
  $('retry').hidden = won && !stage;
  $('retry').classList.toggle('primary', !won);
  // 원정은 이어서 간다. 게시판으로 돌아가 다시 고르게 하면 한 판마다 화면이 하나 더 낀다.
  const after = stage && won ? X.STAGES[stage.index + 1] : null;
  $('next-go').hidden = !after;
  $('next-go').onclick = after ? () => openStage(after) : null;
  $('to-quests').textContent = stage ? t('hl.x.toTrail') : t('hl.toQuests');
  $('to-quests').classList.toggle('primary', won && !after);
  $('result-more').open = false;

  if (won) {
    const guild = $('guild-loot');
    guild.textContent = '';
    // 적힌 금액에서 보수가 빠진 것이 내 몫이라, 셋을 함께 적지 않으면 지갑에
    // 들어온 숫자와 화면의 숫자가 다르다.
    const gold = el('li');
    gold.append(icon('coin'));
    gold.append(text('span', null, t('hl.purseLine', { n: num(deal.purse) })));
    gold.append(text('span', 'why', deal.spent ? t('hl.paidLine', { n: num(deal.spent) }) : t('hl.noPay')));
    gold.append(text('span', 'to', t('hl.myCut', { n: num(deal.hero) })));
    guild.append(gold);

    const method = Loot.METHODS[app.lootMethod];
    $('method-name').textContent = method.name;
    const result = Loot.distribute(drops, members, app.lootMethod, app.lootSeed);

    const awards = $('awards');
    awards.textContent = '';
    // 아무것도 안 떨어질 수 있다. 빈 목록을 그냥 두면 분배가 고장 난 것으로 보인다.
    if (!result.awards.length) {
      const none = el('li');
      none.append(text('span', null, '·'));
      none.append(text('span', 'why', t('hl.nothingDropped')));
      awards.append(none);
    }
    for (const award of result.awards) {
      const def = Items.def(award.item);
      const owner = members.find((m) => m.id === award.toId);
      const row = el('li');
      row.append(icon(def.icon));
      row.append(itemName(award.item));
      row.append(text('span', 'why', msg(award.reason)));
      row.append(text('span', 'to', owner.name));
      if (award.rolls) {
        row.append(text('span', 'rolls', award.rolls.map((r) => `${r.name} ${r.roll}`).join(' · ')));
      }
      awards.append(row);
    }

    // 내 몫만 인벤토리로 들어간다. 재료는 그 자리에서 팔린다.
    let sold = 0;
    const mine = [];
    for (const item of result.byMember[L.HERO_UID] || []) {
      const added = P.addItem(app.progress, item);
      if (added.sold) sold += added.gold;
      else mine.push(item);
    }
    renderGained(mine, sold);
    $('gain-gold').textContent = t('hl.gainGold', { n: num(deal.hero + sold) });

    // 동료 몫은 그 동료가 실제로 가져간다. 이것이 없으면 직업 우선 분배가
    // 결과 화면의 글자로만 남는다. 전투 유닛과 명부는 이름으로 잇는다 —
    // 이름이 곧 신원이라 자리 번호로 잇는 것보다 어긋날 일이 없다.
    for (const award of result.awards) {
      if (award.toId === L.HERO_UID || !Items.isGear(award.item)) continue;
      const taker = members.find((m) => m.id === award.toId);
      const member = taker && app.party.find((entry) => entry.name === taker.name);
      if (member) Roster.offerGear(member, award.item);
    }
  }

  // --- 평판과 신뢰도 ---------------------------------------------------
  //
  // **순서가 있다.** 신뢰도를 먼저 굴리고 평판을 나중에 올린다 — 평판이 오르면
  // 게시판을 다시 만드는데(`refreshQuests`), 그전에 동료 쪽 정산이 끝나 있어야
  // 이번 판의 계약과 결과가 같은 자리에서 맺어진다.
  const downedNames = new Set(members.filter((m) => AI.byUid(state, m.id).dead)
    .map((m) => m.name));
  // **난이도 판단도 계약에서 꺼낸다.** 여기서 다시 재면 방금 준 경험치로 올라간
  // 레벨이 기준이 되어, 알맞다고 보고 따라나선 동료가 끝나서는 쉬웠다며 신뢰도를
  // 깎는다 — 부른 값을 계약 때 값으로 지불하는 것과 같은 규칙이다.
  const asked = {};
  const feels = {};
  for (const contract of app.contracts) {
    asked[contract.name] = contract.gold;
    feels[contract.name] = contract.feel;
  }

  const trustMoves = [];
  for (const member of app.party) {
    const change = Rep.trustDelta(member, quest, {
      won,
      feel: feels[member.name],
      downed: downedNames.has(member.name),
      asked: asked[member.name] || 0,
      paid: (deal.paid.find((row) => row.name === member.name) || {}).gold || 0,
    });
    trustMoves.push(Object.assign(Rep.addTrust(member, change.delta), { parts: change.parts }));
  }

  // 주인공이 쓰러진 것은 세지 않는다. 평판이 재는 것은 의뢰를 어떻게 마쳤는가고,
  // 주인공이 쓰러져도 전투는 이어지므로 결과에 이미 반영돼 있다.
  const downedAllies = [...downedNames].filter((name) => name !== D.HERO.name).length;
  const repMove = Rep.addRep(app.progress,
    Rep.repDelta(quest, app.progress.charLevel, won, downedAllies).delta);
  renderRepResult(repMove, won ? downedAllies : 0);

  // 데려가지 않은 동료는 앙금이 가라앉는다. **결과 화면에는 적지 않는다** —
  // 이 화면은 방금 끝난 전투를 읽는 자리고, 나가지도 않은 이름을 다 적으면
  // 정작 데려간 넷이 묻힌다(명부 보고와 같은 이유다).
  const joinedSet = new Set(joinedNames);
  for (const member of app.progress.roster) {
    if (!joinedSet.has(member.name)) Rep.rest(member);
  }

  // **일이 없으면 마을을 떠난다.** 이긴 판이든 진 판이든 한 판은 한 판이라
  // 여기서 센다 — 이기는 동안에만 세면 지는 판이 명부를 얼어붙게 한다.
  // 떠난 사람은 결과 화면에 적는다: 편성 화면을 열고서야 알면, 없어진 것이
  // 규칙 때문인지 내가 잘못 본 것인지 알 수 없다.
  const left = Roster.tickIdle(app.progress.roster, joinedNames,
    (Math.random() * 1e9) | 0, Rep.isFriend);

  // 깬 의뢰는 게시판에서 사라지고 새 의뢰가 걸린다. 상점 진열대도 함께 바뀐다.
  let joined = null;
  if (won) {
    app.progress.cleared++;
    // 원정을 깬 것으로 게시판이 바뀌지는 않는다 — 보아 둔 의뢰가 사라진다.
    if (!stage) app.progress.questSeed = (Math.random() * 1e9) | 0;
    app.progress.shopSeed = (Math.random() * 1e9) | 0;
    joined = Roster.maybeJoin(app.progress.roster, (Math.random() * 1e9) | 0);
    refreshQuests();
  }

  renderBattleReport(L.battleReport(state));
  renderRosterReport(roster, joined, purses, bought, trustMoves, left);
  persist();
  show('result', msg(quest.name));
  window.scrollTo(0, 0);
}

// 캐릭터별로 준 피해·받은 피해·힐량. 흘린 힐은 힐을 넣은 캐릭터에게만 붙인다 —
// 0을 다 적으면 딜러 줄까지 힐 이야기가 되어 읽는 눈이 흩어진다.
function renderBattleReport(rows) {
  const list = $('battle-report');
  list.textContent = '';

  const head = el('li', 'head-row');
  head.append(text('span', 'rname', t('hl.charTab')));
  for (const label of [t('hl.dealt'), t('hl.taken'), t('hl.healed')]) head.append(text('span', null, label));
  list.append(head);

  for (const row of rows) {
    const line = el('li');
    const name = el('span', 'rname');
    name.append(document.createTextNode(row.name));
    if (row.dead) name.append(text('span', 'why', t('hl.fellSuffix')));
    line.append(name);
    line.append(text('b', 'stat-value', num(row.dealt)));
    line.append(text('b', 'stat-value', num(row.taken)));
    const heal = text('b', 'stat-value', num(row.healed));
    if (row.overheal) heal.append(text('small', 'why', ` +${num(row.overheal)}`));
    line.append(heal);
    list.append(line);
  }
}

// 평판이 얼마나 움직였는가. **실패해도 보여 준다** — 실패한 판에서 평판이
// 깎이는 것이 이 시스템의 절반이라, 이겼을 때만 뜨면 내려간 것을 아무도 못 본다.
function renderRepResult(move, downed) {
  const delta = $('rep-delta');
  delta.textContent = `${move.delta > 0 ? '+' : ''}${move.delta}`;
  delta.className = `count ${move.delta >= 0 ? 'up' : 'short'}`;

  renderRep($('rep-after'), move.after);

  const lines = [];
  if (move.moved) lines.push(t('hl.repUp', { stage: move.stage.name }));
  if (downed) lines.push(t('hl.downedNote', { n: downed }));
  $('rep-note').textContent = lines.join(' · ');
}

function renderRosterReport(report, joined, purses, bought, trustMoves, left) {
  const list = $('roster-report');
  list.textContent = '';

  // **데려간 동료만 적는다.** 남은 동료도 다른 파티에서 일한 몫을 받지만, 이
  // 화면은 방금 끝난 전투의 결과를 읽는 자리다. 명부 전체를 적으면 나가지도
  // 않은 이름이 목록의 대부분을 차지해 정작 데려간 넷이 묻힌다. 그쪽의 성장은
  // 편성 화면의 레벨로 확인한다.
  const rows = report.filter((entry) => entry.joined);
  for (const entry of rows) {
    const member = app.progress.roster.find((m) => m.name === entry.name);
    const row = el('li');
    const name = el('span');
    name.append(document.createTextNode(entry.name));
    row.append(name);
    const purse = (purses || []).find((p) => p.name === entry.name);
    const value = `+${num(entry.exp)} exp${purse ? ` · ${t('hl.purseLine', { n: num(purse.gold) })}` : ''}`
      + `${entry.levels ? ` · Lv ${member.level}` : ''}`;
    row.append(text('b', `stat-value${entry.levels ? ' up' : ''}`, value));
    list.append(row);

    // **신뢰도는 이유와 함께 적는다.** 숫자만 뜨면 왜 깎였는지 알 수 없어,
    // 다음 판에 무엇을 다르게 해야 하는지가 화면에 없다.
    const move = (trustMoves || []).find((m) => m.name === entry.name);
    if (move) {
      const line = el('li', 'sub-row');
      line.append(text('span', 'why',
        t('hl.trustParts', { list: move.parts.map((part) => msg(part.why)).join(' · ') })));
      const shown = text('b', `stat-value ${move.delta >= 0 ? 'up' : 'short'}`,
        `${move.after} (${move.delta > 0 ? '+' : ''}${move.delta})`);
      // 단계가 넘어간 것은 따로 알린다 — 관계가 끊어지면 다음 의뢰에서 아예
      // 응하지 않으므로, 조용히 넘어가면 편성 화면에서 처음 알게 된다.
      if (move.moved) shown.append(text('small', 'why', ` ${move.stage.name}`));
      line.append(shown);
      list.append(line);
    }

    // 제 몫으로 장비를 갖췄으면 그 자리에서 알린다. 편성 화면을 열어 봐야
    // 알 수 있으면 동료가 돈을 쓴 것이 화면에 없는 일이 된다.
    const deal = bought && bought.get(entry.name);
    if (deal) {
      const line = el('li', 'sub-row');
      line.append(text('span', 'why', deal.enhanced
        ? t('hl.boughtPlus', { name: Items.name(deal.item) })
        : t('hl.bought', { name: Items.def(deal.item).name })));
      line.append(text('b', 'stat-value', t('hl.spentGold', { n: num(deal.price) })));
      list.append(line);
    }
  }

  if (joined) {
    const row = el('li');
    row.append(text('span', null, t('hl.joined', { name: joined.name })));
    row.append(text('b', 'stat-value up', `Lv ${joined.level}`));
    list.append(row);
  }

  // **떠난 사람은 데려갔든 아니든 적는다.** 편성 화면을 열고서야 알면, 없어진
  // 것이 규칙 때문인지 내가 잘못 본 것인지 알 수 없다.
  for (const member of left || []) {
    const row = el('li');
    row.append(text('span', null, t('hl.left', { name: member.name })));
    row.append(text('b', 'stat-value', t('hl.rested', { n: member.idle })));
    list.append(row);
  }
}

function renderGained(items, sold, equipped) {
  const list = $('gained');
  list.textContent = '';

  if (sold) list.append(text('li', 'empty-note', t('hl.soldMaterials', { n: num(sold) })));
  if (!items.length) {
    if (equipped) list.append(text('li', 'empty-note', t('hl.equipped')));
    else if (!sold) list.append(text('li', 'empty-note', t('hl.noShare')));
    return;
  }

  for (const item of items) {
    const row = el('li');
    row.append(itemButton(item, {
      label: t('hl.equip'),
      run: () => {
        sound.play('click');
        P.equip(app.progress, item.uid);
        persist();
        renderGained(items.filter((entry) => entry !== item), sold, true);
      },
    }));
    list.append(row);
  }
}

$('retry').addEventListener('click', () => {
  sound.play('click');
  // 다시 도전할 때는 스킬과 편성을 그대로 쓴다. 매번 다시 고르게 하면
  // 한 판 더 해 보는 것이 번거로워진다.
  //
  // **계약은 다시 낸다.** 진 판에서 신뢰도가 떨어졌으므로 보수가 달라지고, 거절로 넘어간
  // 동료도 생긴다. 그대로 두면 앞 판의 값으로 싸우고, 거절해야 할 동료도 따라나섰다.
  // 편성이 바뀌었거나 보수를 감당하지 못하면 편성 화면에서 확인하게 한다.
  const before = app.party.length;
  refreshWages();
  renderBrief();
  renderRoster();
  updateStart();
  if (app.party.length !== before || $('start').disabled) {
    show('party', msg(app.quest.name));
    partyNote(app.party.length !== before ? t('hl.retryChanged') : '');
    return;
  }
  startBattle();
});

$('to-char').addEventListener('click', () => {
  sound.play('click');
  openHome('character');
});

$('to-quests').addEventListener('click', () => {
  sound.play('click');
  openHome('quest');
});

// --- 소리와 도움말 -----------------------------------------------------

function bindToggle(id, key, setter) {
  const button = $(id);
  button.setAttribute('aria-pressed', String(sound.prefs[key]));
  button.addEventListener('click', () => {
    const next = !sound.prefs[key];
    setter(next);
    button.setAttribute('aria-pressed', String(next));
    if (key === 'sfx' && next) sound.play('click');
  });
}

bindToggle('toggle-bgm', 'bgm', (on) => sound.setBgm(on));
bindToggle('toggle-sfx', 'sfx', (on) => sound.setSfx(on));

$('member-close').addEventListener('click', () => { sound.play('click'); closeMember(); });
$('member-take').addEventListener('click', () => { if (app.member) toggleMember(app.member); });

const helpSheet = window.SharedSheet.bind({
  sheet: $('help'),
  opener: $('help-open'),
  closer: $('help-close'),
  onOpen() {
    sound.play('click');
    // 실시간 전투 중에 규칙을 읽는 동안 파티가 죽어 있으면 안 된다.
    app.paused = true;
  },
  onClose() {
    sound.play('click');
    app.paused = false;
    lastFrame = 0;
  },
});


refreshQuests();
openHome('quest');

})();
