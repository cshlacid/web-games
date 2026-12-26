'use strict';

// 굴의 그림. 등불 하나를 들고 돌굴을 내려간다는 것이 전부의 바탕이다.
//
// **괴물은 눈의 수가 곧 레벨이다.** 생김새는 저마다 다르지만 외우지 않아도 눈을 세면 레벨을
// 안다. 색만으로 가르면 색을 구별하기 어려운 사람이 읽지 못한다. 시안을 받더라도 이 규칙은
// 지키고, `figure(level)`이 돌려주는 것만 바꾼다.
//
// 색은 CSS 클래스가 아니라 속성으로 적는다. 돌과 바닥은 배경 그림(data URI)이라 바깥 CSS가
// 닿지 않고, 한 그림을 단추·칸·결과 카드가 함께 쓰기도 한다.
(function (root) {

const INK = '#17111f';
const EYE = '#ffedb0';

const eye = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${EYE}" stroke="${INK}" stroke-width="0.9"/>`
  + `<circle cx="${x}" cy="${y + r * 0.15}" r="${(r * 0.46).toFixed(2)}" fill="${INK}"/>`;
// 쓰러진 눈. 감은 눈도 수가 세어지게 하나씩 긋는다.
const shut = (x, y, r) => `<path d="M${x - r * 0.8} ${y} Q${x} ${y + r} ${x + r * 0.8} ${y}" fill="none" stroke="${INK}" stroke-width="1.3" stroke-linecap="round"/>`;

const body = (d, fill) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
const shade = (d) => `<path d="${d}" fill="${INK}" opacity="0.2"/>`;
const shine = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="0.3"/>`;
const tooth = (d) => `<path d="${d}" fill="#f4ead0" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round"/>`;

// 48칸 격자. draw는 몸, eyes는 [x, y, 반지름].
const FOES = {
  // 그을음: 등불을 피해 떠다니는 검댕
  1: {
    draw: body('M25 6 C26 13 38 17 38 30 A14 13 0 0 1 10 30 C10 21 16 20 16 13 C19 15 23 13 25 6 Z', '#9a8fd0')
      + shade('M38 30 A14 13 0 0 1 10 30 C15 37 32 38 38 30 Z') + shine('M15 25 C16 22 18 20 20 18'),
    eyes: [[24, 28, 6.4]],
  },
  // 박쥐
  2: {
    draw: body('M24 22 C20 14 12 10 2 12 C6 17 4 22 7 30 C10 27 13 28 15 33 C18 30 21 31 24 34 C27 31 30 30 33 33 C35 28 38 27 41 30 C44 22 42 17 46 12 C36 10 28 14 24 22 Z', '#4f6bb0')
      + body('M15 14 L18 5 L22 12 H26 L30 5 L33 14 C36 20 35 38 24 40 C13 38 12 20 15 14 Z', '#7f9ce0')
      + shade('M13.6 28 C15 35 19 39 24 40 C29 39 33 35 34.4 28 C31 34 17 34 13.6 28 Z')
      + tooth('M21 31 L22.5 35.5 L24 31 Z') + tooth('M24 31 L25.5 35.5 L27 31 Z'),
    eyes: [[19, 23, 4.5], [29, 23, 4.5]],
  },
  // 굴버섯
  3: {
    draw: body('M17 27 C18 35 15 39 13 43 H35 C33 39 30 35 31 27 Z', '#d9cda6')
      + shade('M26 27 C27 35 27 39 28 43 H35 C33 39 30 35 31 27 Z')
      + body('M4 27 C4 13 14 5 24 5 C34 5 44 13 44 27 C44 32 34 32 24 32 C14 32 4 32 4 27 Z', '#3f9d93')
      + shade('M4 27 C14 30 34 30 44 27 C44 32 34 32 24 32 C14 32 4 32 4 27 Z') + shine('M10 18 C12 13 16 10 20 9'),
    eyes: [[24, 13.6, 4.2], [14.6, 22, 4.2], [33.4, 22, 4.2]],
  },
  // 거미
  4: {
    draw: `<path d="M14 22 L5 14 L3 6 M13 26 L3 24 L1 18 M13 30 L4 33 L2 41 M16 34 L9 40 L9 46 M34 22 L43 14 L45 6 M35 26 L45 24 L47 18 M35 30 L44 33 L46 41 M32 34 L39 40 L39 46" fill="none" stroke="${INK}" stroke-width="4.4" stroke-linejoin="round" stroke-linecap="round"/>`
      + '<path d="M14 22 L5 14 L3 6 M13 26 L3 24 L1 18 M13 30 L4 33 L2 41 M16 34 L9 40 L9 46 M34 22 L43 14 L45 6 M35 26 L45 24 L47 18 M35 30 L44 33 L46 41 M32 34 L39 40 L39 46" fill="none" stroke="#6f7a2c" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>'
      + body('M24 9 C34 9 39 17 38 26 C37 36 31 41 24 41 C17 41 11 36 10 26 C9 17 14 9 24 9 Z', '#a3b04a')
      + shade('M10.4 29 C12 37 17 41 24 41 C31 41 36 37 37.6 29 C32 36 16 36 10.4 29 Z') + shine('M14 19 C15 15 18 13 21 12')
      + tooth('M20 36 L21 41 L23 36.6 Z') + tooth('M28 36 L27 41 L25 36.6 Z'),
    eyes: [[19, 19, 3.9], [29, 19, 3.9], [18.6, 28.6, 3.9], [29.4, 28.6, 3.9]],
  },
  // 돌덩이
  5: {
    draw: body('M2 25 L8 19 L14 24 L13 37 L6 41 L1 35 Z', '#a8652a') + body('M46 25 L40 19 L34 24 L35 37 L42 41 L47 35 Z', '#a8652a')
      + body('M14 9 L25 4 L35 9 L40 22 L36 37 L29 44 H18 L11 37 L8 22 Z', '#d98a3d')
      + shade('M9.5 30 L11 37 L18 44 H29 L36 37 L38 30 L30 36 L18 36 Z')
      + `<path d="M29 6.5 L27 11 M12 17 L8.6 20 M33 38 L30 34.6 M16 42 L18 38.4" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity="0.7" fill="none"/>` + shine('M14.6 12 L22 8.4'),
    eyes: [[19, 17.4, 3.7], [29, 17.4, 3.7], [14.6, 28, 3.7], [24, 28.6, 3.7], [33.4, 28, 3.7]],
  },
  // 뿔짐승
  6: {
    draw: body('M12 16 C6 14 2 9 4 2 C9 6 15 7 18 11 Z', '#efe0bd') + body('M36 16 C42 14 46 9 44 2 C39 6 33 7 30 11 Z', '#efe0bd')
      + body('M24 8 C36 8 43 16 42 27 C41 38 33 45 24 45 C15 45 7 38 6 27 C5 16 12 8 24 8 Z', '#d2514a')
      + shade('M6.4 30 C9 40 16 45 24 45 C32 45 39 40 41.6 30 C36 39 12 39 6.4 30 Z')
      + `<path d="M12 33.4 Q24 40 36 33.4 Q33 42 24 42 Q15 42 12 33.4 Z" fill="${INK}"/>`
      + tooth('M15 34.8 L17.4 39 L19.4 36.2 Z') + tooth('M22 36.7 L24 40.6 L26 36.7 Z') + tooth('M33 34.8 L30.6 39 L28.6 36.2 Z'),
    eyes: [[14.4, 18, 3.6], [24, 16.4, 3.6], [33.6, 18, 3.6], [14.4, 27.4, 3.6], [24, 27, 3.6], [33.6, 27.4, 3.6]],
  },
  // 굴 임금
  7: {
    draw: body('M5 46 C1 36 2 18 13 12 H35 C46 18 47 36 43 46 L37.6 42 L33 46.6 L28.4 42 L24 46.6 L19.6 42 L15 46.6 L10.4 42 Z', '#8e3f9e')
      + shade('M3 34 C3 39 4 43 5 46 L10.4 42 L15 46.6 L19.6 42 L24 46.6 L28.4 42 L33 46.6 L37.6 42 L43 46 C44 43 45 39 45 34 C38 41 10 41 3 34 Z')
      + body('M10 13.4 L7.6 2.6 L15.6 7.4 L24 0.9 L32.4 7.4 L40.4 2.6 L38 13.4 Z', '#f0b93a')
      + '<circle cx="24" cy="9" r="1.9" fill="#d2514a"/>' + shine('M7.4 26 C8 21 10 18 12.6 16.4'),
    eyes: [[18.4, 18.6, 3.2], [29.6, 18.6, 3.2], [13.6, 26.4, 3.2], [24, 26.4, 3.2], [34.4, 26.4, 3.2], [18.4, 34.2, 3.2], [29.6, 34.2, 3.2]],
  },
};

// 숨은 보스. 레벨이 눈의 수를 넘으므로 눈으로 세지 않고 왕관으로 알아보게 한다. 빛깔은 레벨마다 다르다.
const BOSS_HUES = ['#a8485e', '#3f8580', '#7d62b8', '#b87336', '#57883f', '#5c74bd', '#a2559a', '#8a7748'];
const bossBody = (level) => body('M8 42 C3 33 5 19 13 14 L7 3 L19 10 Q24 8.6 29 10 L41 3 L35 14 C43 19 45 33 40 42 L34 38 L29 43 L24 38.5 L19 43 L14 38 Z', BOSS_HUES[level % BOSS_HUES.length])
  + shade('M8 42 C3 33 5 19 13 14 C11 25 12 34 14 38 Z') + shine('M31 15 C36 18 38 23 38.4 29')
  + tooth('M15 31 H33 L30.5 36 L27.5 31.6 L24 36.6 L20.5 31.6 L17.5 36 Z');
const BOSS_EYES = [[16, 23, 3.8], [32, 23, 3.8], [24, 20, 4.6]];
const crown = '<path d="M16 9.4 L15 1.5 L20 5 L24 0 L28 5 L33 1.5 L32 9.4 Z" fill="#ffcf4d" stroke="#17111f" stroke-width="1.4" stroke-linejoin="round"/>';
const shapeOf = (level) => FOES[level] || { draw: bossBody(level) + crown, eyes: BOSS_EYES };

const figure = (level) => { const { draw, eyes } = shapeOf(level); return draw + eyes.map((e) => eye(...e)).join(''); };

// 잡은 자국. 납작하게 가라앉아 눈을 감는다. 숫자가 그 위에 놓이므로 옅게 쓴다(style.css).
const remains = (level) => `<g transform="translate(0 15) scale(1 0.66)">${shapeOf(level).draw}${shapeOf(level).eyes.map((e) => shut(...e)).join('')}</g>`;

// 약초. 살아 있는 것과 먹고 남은 그루터기를 함께 넣어 두고 보이기만 바꾼다(style.css).
const HERB = {
  fresh: body('M24 44 C23 36 23 30 24 22 C25 30 25 36 24 44 Z', '#3d7a34')
    + body('M23 34 C14 35 7 30 6 21 C15 20 22 25 23 34 Z', '#6fbf4e') + body('M25 30 C34 31 41 26 42 17 C33 16 26 21 25 30 Z', '#6fbf4e')
    + body('M24 23 C17 19 16 10 24 4 C32 10 31 19 24 23 Z', '#97dc6a') + shine('M10 24 C14 25 17 27 19 30') + shine('M38 20 C34 21 31 23 29 26')
    + '<circle cx="24" cy="14" r="3.2" fill="#ff8f6b"/>',
  eaten: `<path d="M24 44 C23.6 40 23.6 37 24 33 M24 40 L19 36 M24 38 L28 34.6" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round" opacity="0.4"/>`,
};
const herbCell = () => `<g class="fresh">${HERB.fresh}</g><g class="eaten">${HERB.eaten}</g>`;
const herb = () => `<svg class="foe-ico" viewBox="0 0 48 48" aria-hidden="true">${HERB.fresh}</svg>`;

// 처음부터 보이는 보스. 두 칸 폭이라 따로 그린다. 봉인 셋과 페이즈의 빛깔은 함께 넣어 두고 보이기만
// 바꾼다(style.css).
const LINK = (d) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#a9a3b8" stroke-width="4" stroke-linecap="round" stroke-dasharray="7 5"/>`;
const GEM = (x, y) => `<path d="M${x} ${y - 7} L${x + 6} ${y} L${x} ${y + 7} L${x - 6} ${y} Z" fill="#ff7a5c" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
const SEALS = [
  LINK('M6 34 C26 48 62 54 90 44') + GEM(28, 45),
  LINK('M8 62 C34 52 64 50 90 62') + GEM(70, 54),
  LINK('M14 82 C36 70 62 70 84 80') + GEM(48, 72),
];
const big = (fill, horns, eyes) => horns
  + body('M12 88 C4 66 8 34 26 24 Q48 14 70 24 C88 34 92 66 84 88 L72 82 L60 90 L48 83 L36 90 L24 82 Z', fill)
  + shade('M12 88 C4 66 8 34 26 24 C20 44 20 66 24 82 Z') + shine('M66 30 C76 36 80 46 81 58')
  + tooth('M30 62 H66 L61 71 L54.5 63.4 L48 73 L41.5 63.4 L35 71 Z') + eyes.map((e) => eye(...e)).join('');
const FORMS = [
  big('#8f4a63', body('M26 28 C12 24 8 14 10 4 C18 12 28 14 36 20 Z', '#d8c9a6') + body('M70 28 C84 24 88 14 86 4 C78 12 68 14 60 20 Z', '#d8c9a6'), [[34, 44, 7], [62, 44, 7], [48, 34, 5]]),
  big('#3f7d92', body('M24 30 L16 6 L36 20 Z', '#a9d3dd') + body('M48 22 L48 2 L58 19 Z', '#a9d3dd') + body('M72 30 L82 8 L62 20 Z', '#a9d3dd'), [[30, 44, 5.6], [48, 40, 7.4], [66, 44, 5.6]]),
  big('#7a55b8', body('M30 24 C16 20 14 6 24 3 C22 12 32 14 40 20 Z', '#ffb35c') + body('M66 24 C80 20 82 6 72 3 C74 12 64 14 56 20 Z', '#ffb35c'), [[28, 46, 5], [40, 38, 5.6], [56, 38, 5.6], [68, 46, 5]]),
];
const boss = (kind) => `<svg class="boss-art" viewBox="0 0 96 96" aria-hidden="true">${kind === 'phase'
  ? FORMS.map((form, k) => `<g class="form form-${k}">${form}</g>`).join('')
  : big('#6d7488', body('M24 30 C8 30 4 16 8 8 C16 18 26 16 34 22 Z', '#b9b2a0') + body('M72 30 C88 30 92 16 88 8 C80 18 70 16 62 22 Z', '#b9b2a0'), [[34, 42, 6.6], [62, 42, 6.6]])
    + SEALS.map((seal, k) => `<g class="seal seal-${k}">${seal}</g>`).join('')}</svg>`;

const foe = (level) => `<svg class="foe-ico" viewBox="0 0 48 48" aria-hidden="true">${figure(level)}</svg>`;

// --- 굴의 구역 ---
//
// 다섯 층마다 돌의 빛깔과 바닥에 놓인 것이 바뀐다. 층 번호만 오르면 같은 방을 백 번 도는 것처럼
// 보인다. 바닥은 어느 구역에서도 밝은 돌로 둔다 — 숫자가 놓이는 자리다.
const ZONES = [
  { name: 'moss', stone: '#5d6b5c', dark: '#3f4b41', light: '#7f8f78', wall: '#262f29', joint: '#171d19', accent: '#6f9a4e', floor: '#e6dcb9', chip: '#c9bd94', props: ['bone', 'rubble', 'puddle'] },
  { name: 'water', stone: '#4d667a', dark: '#334859', light: '#7391a5', wall: '#1d2a36', joint: '#111a22', accent: '#55a3b5', floor: '#dde0c8', chip: '#b9c0a8', props: ['puddle', 'puddle', 'rubble'] },
  { name: 'ruin', stone: '#75694f', dark: '#52492f', light: '#9b8d6c', wall: '#342d1f', joint: '#1d1910', accent: '#b89a55', floor: '#ebdfc0', chip: '#ccbc92', props: ['rubble', 'rubble', 'crack'] },
  { name: 'fork', stone: '#5b6370', dark: '#3f4652', light: '#838c9b', wall: '#262b34', joint: '#15181e', accent: '#8aa0c0', floor: '#e2dfd2', chip: '#c0bcab', props: ['arrow', 'crack', 'bone'] },
  { name: 'bat', stone: '#505486', dark: '#373a60', light: '#767bb0', wall: '#23253f', joint: '#141525', accent: '#8b8fd6', floor: '#dfdccd', chip: '#bdb9ab', props: ['wing', 'bone', 'crack'] },
  { name: 'web', stone: '#646b45', dark: '#444a2c', light: '#8b9363', wall: '#2b2f1b', joint: '#181a0e', accent: '#b9c06a', floor: '#e6e0c0', chip: '#c4bd95', props: ['web', 'web', 'bone'] },
  { name: 'mist', stone: '#47706c', dark: '#2f4f4c', light: '#6c9a95', wall: '#1c302e', joint: '#0f1c1b', accent: '#7fc4bb', floor: '#dbe2d3', chip: '#b4c0ae', props: ['puddle', 'mist', 'mist'] },
  { name: 'bone', stone: '#64587c', dark: '#443a58', light: '#8a7ca4', wall: '#292237', joint: '#181321', accent: '#cbbf9d', floor: '#e6d8bf', chip: '#c9b799', props: ['bone', 'skull', 'skull'] },
  { name: 'maze', stone: '#80573a', dark: '#5a3a24', light: '#a97c58', wall: '#38241a', joint: '#20130c', accent: '#e09a4a', floor: '#ecdcbd', chip: '#cdb68c', props: ['arrow', 'web', 'rubble'] },
  { name: 'deep', stone: '#74454a', dark: '#4d2a31', light: '#9c6460', wall: '#30181f', joint: '#1b0c12', accent: '#e0703a', floor: '#ecd4b2', chip: '#cfae88', props: ['skull', 'ember', 'crack'] },
  { name: 'canal', stone: '#3f6a80', dark: '#28495b', light: '#659ab0', wall: '#182b36', joint: '#0e1a21', accent: '#4fb0c8', floor: '#d9e2d6', chip: '#aec2b9', props: ['wave', 'wave', 'puddle'] },
  { name: 'shaft', stone: '#6d6257', dark: '#4a4139', light: '#94877a', wall: '#2c2620', joint: '#181410', accent: '#c88a3e', floor: '#e8dcc6', chip: '#c8b89b', props: ['rail', 'rail', 'rubble'] },
  { name: 'crystal', stone: '#4a5f9a', dark: '#31416e', light: '#7590cc', wall: '#1d2643', joint: '#111729', accent: '#7fb4ff', floor: '#dee2ee', chip: '#b5bfd8', props: ['crystal', 'crystal', 'crack'] },
  { name: 'statue', stone: '#686356', dark: '#494539', light: '#a29c8c', wall: '#312e27', joint: '#1a1814', accent: '#d8c690', floor: '#ebe5d5', chip: '#c8c0aa', props: ['column', 'crack', 'column'] },
  { name: 'tomb', stone: '#4c5c55', dark: '#33403b', light: '#72867d', wall: '#1f2925', joint: '#111815', accent: '#a8b8a0', floor: '#dfe0d0', chip: '#b8bba5', props: ['sword', 'skull', 'sword'] },
  { name: 'dim', stone: '#4b4356', dark: '#312b3a', light: '#6d6380', wall: '#1d1924', joint: '#100d15', accent: '#8d7fa8', floor: '#ddd6cc', chip: '#b8afa6', props: ['candle', 'crack', 'candle'] },
  { name: 'garden', stone: '#4f6f3f', dark: '#364e2a', light: '#7a9f62', wall: '#1f2c18', joint: '#111a0d', accent: '#5fae4a', floor: '#e6e6c4', chip: '#c0c493', props: ['sprout', 'sprout', 'bone'] },
  { name: 'haze', stone: '#8a5148', dark: '#603530', light: '#b67a6c', wall: '#381d1b', joint: '#20100f', accent: '#f09a5a', floor: '#f0dcc4', chip: '#d3b394', props: ['ember', 'mist', 'ember'] },
  { name: 'frost', stone: '#4d7382', dark: '#37545f', light: '#8fb8c6', wall: '#22343c', joint: '#142026', accent: '#a8e0f0', floor: '#e4ecec', chip: '#bccdd0', props: ['flake', 'flake', 'crystal'] },
  { name: 'bottom', stone: '#5a3458', dark: '#3b2039', light: '#83527f', wall: '#241223', joint: '#130811', accent: '#e8b84a', floor: '#ecdbc4', chip: '#c9b096', props: ['crown', 'skull', 'ember'] },
];
const zoneOf = (floor) => ZONES[Math.min(ZONES.length - 1, Math.floor(floor / 5))];

const uri = (w, h, inner) => `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${inner}</svg>`)}")`;

// 닫힌 칸을 막고 있는 돌. 넷을 섞어 놓는다.
const SLAB_MARKS = [
  (z) => `<path d="M9 31 L15 27 L18 31 L25 28" fill="none" stroke="${z.joint}" stroke-width="1.6" opacity="0.65"/><circle cx="30" cy="11" r="1.4" fill="${z.dark}"/>`,
  (z) => `<path d="M30 3 L27 10 L31 14 L28 20" fill="none" stroke="${z.joint}" stroke-width="1.6" opacity="0.65"/><path d="M8 34 Q12 30 17 33" fill="none" stroke="${z.light}" stroke-width="1.4" opacity="0.6"/>`,
  (z) => `<path d="M3 26 C7 23 9 28 13 27 C15 31 11 37 3 37 Z" fill="${z.accent}" opacity="0.55"/><path d="M24 9 L29 12" stroke="${z.dark}" stroke-width="1.6"/>`,
  (z) => `<path d="M4 9 L11 12 L13 8 L19 11" fill="none" stroke="${z.joint}" stroke-width="1.5" opacity="0.6"/><circle cx="29" cy="29" r="2" fill="${z.dark}"/><circle cx="24" cy="32" r="1.2" fill="${z.dark}"/>`,
];
const slab = (z, k) => uri(40, 40, `<rect width="40" height="40" rx="4" fill="${z.joint}"/>`
  + `<path d="M4 1 H35 L39 5 V34 L35 38 H5 L1 34 V5 Z" fill="${z.dark}"/>`
  + `<path d="M4 1 H35 L39 5 V31 L35 34 H5 L1 31 V5 Z" fill="${z.stone}"/>`
  + `<path d="M4.6 2.6 H34.6 M2.4 5 V28" stroke="${z.light}" stroke-width="1.8" stroke-linecap="round" fill="none" opacity="0.75"/>${SLAB_MARKS[k](z)}`);

// 등불이 닿은 바닥. 숫자 자리(가운데)는 비우고 가장자리에만 흠을 낸다.
const FLOOR_MARKS = [
  (z) => `<path d="M2 32 L8 33 L10 38" fill="none" stroke="${z.chip}" stroke-width="1.5"/>`,
  (z) => `<path d="M31 2 L33 7 L38 8" fill="none" stroke="${z.chip}" stroke-width="1.5"/><circle cx="6" cy="34" r="1.3" fill="${z.chip}"/>`,
  (z) => `<path d="M33 38 L34 33 L38 31" fill="none" stroke="${z.chip}" stroke-width="1.5"/>`,
];
const ground = (z, k) => uri(40, 40, `<rect width="40" height="40" rx="3" fill="${z.chip}"/>`
  + `<rect x="1" y="1" width="38" height="37" rx="3" fill="${z.floor}"/>${FLOOR_MARKS[k](z)}`);

// 빈 바닥에 드문드문 놓이는 것. 숫자가 있는 칸에는 두지 않는다.
const PROPS = {
  bone: (z) => `<g fill="none" stroke="${z.chip}" stroke-width="3" stroke-linecap="round"><path d="M13 25 L27 17"/></g><g fill="${z.chip}"><circle cx="11.4" cy="24" r="2.4"/><circle cx="13.6" cy="27.4" r="2.4"/><circle cx="26.6" cy="14.8" r="2.4"/><circle cx="28.8" cy="18" r="2.4"/></g>`,
  rubble: (z) => `<g fill="${z.chip}"><path d="M11 27 L14 21 L20 22 L21 28 Z"/><path d="M22 28 L24 23 L29 25 L29 28 Z"/><path d="M17 20 L19 16 L23 18 L22 21 Z"/></g>`,
  puddle: (z) => `<ellipse cx="20" cy="22" rx="10" ry="5.4" fill="${z.accent}" opacity="0.35"/><path d="M14 21 Q17 19 20 20.4" fill="none" stroke="#fff" stroke-width="1.2" opacity="0.6"/>`,
  crack: (z) => `<path d="M10 14 L16 18 L15 23 L22 25 L25 31 M16 18 L23 15 L30 18" fill="none" stroke="${z.chip}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`,
  arrow: (z) => `<path d="M11 28 L28 13 M20 12.6 L28.4 12.6 L28.4 21" fill="none" stroke="${z.chip}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`,
  wing: (z) => `<path d="M20 17 C17 12 12 11 6 13 C9 16 8 19 9 23 C12 21 15 22 17 25 L20 22 L23 25 C25 22 28 21 31 23 C32 19 31 16 34 13 C28 11 23 12 20 17 Z" fill="${z.chip}"/>`,
  web: (z) => `<path d="M1 1 L30 9 M1 1 L22 22 M1 1 L9 30 M15 5 Q14 14 5 16 M23 7 Q21 20 7 24" fill="none" stroke="${z.chip}" stroke-width="1.7" stroke-linecap="round"/>`,
  mist: (z) => `<path d="M7 15 Q12 11 17 15 T27 15 T34 14 M9 22 Q14 18 19 22 T31 22 M6 29 Q11 25 16 29 T27 28" fill="none" stroke="${z.chip}" stroke-width="2.4" stroke-linecap="round"/>`,
  skull: (z) => `<path d="M20 10 C27 10 30 15 29 20 C29 23 26 24 26 27 V30 H14 V27 C14 24 11 23 11 20 C10 15 13 10 20 10 Z" fill="${z.chip}"/><g fill="${z.floor}"><circle cx="16" cy="19.4" r="2.6"/><circle cx="24" cy="19.4" r="2.6"/><path d="M18.4 25 L20 22.6 L21.6 25 Z"/></g>`,
  ember: (z) => `<path d="M20 9 C22 15 28 17 26.6 24 A7 7 0 0 1 13.2 23.4 C13 18.6 18.4 16.4 20 9 Z" fill="${z.accent}" opacity="0.32"/><path d="M20 18 C21 21 23.6 22 22.8 25.4 A3 3 0 0 1 17 25 C17 22.6 19.4 21.4 20 18 Z" fill="${z.accent}" opacity="0.4"/>`,
  wave: (z) => `<path d="M5 14 Q9 10 13 14 T21 14 T29 14 T35 13 M5 21 Q9 17 13 21 T21 21 T29 21 T35 20 M5 28 Q9 24 13 28 T21 28 T29 28 T35 27" fill="none" stroke="${z.accent}" stroke-width="2" stroke-linecap="round" opacity="0.42"/>`,
  rail: (z) => `<path d="M14 5 V35 M26 5 V35 M10 10 H30 M10 20 H30 M10 30 H30" fill="none" stroke="${z.chip}" stroke-width="2.6" stroke-linecap="round"/>`,
  crystal: (z) => `<path d="M13 30 L10 20 L14 13 L18 20 L17 30 Z" fill="${z.accent}" opacity="0.38"/><path d="M18 30 L18 15 L23 8 L28 15 L26 30 Z" fill="${z.accent}" opacity="0.55"/><path d="M23 8 V30" stroke="#fff" stroke-width="1.2" opacity="0.7"/>`,
  column: (z) => `<g fill="${z.chip}"><rect x="11" y="8" width="18" height="4" rx="1"/><rect x="11" y="28" width="18" height="4" rx="1"/><rect x="14" y="13.4" width="3.2" height="13.4"/><rect x="18.4" y="13.4" width="3.2" height="13.4"/><rect x="22.8" y="13.4" width="3.2" height="13.4"/></g>`,
  sword: (z) => `<path d="M29 9 L16 22" stroke="${z.chip}" stroke-width="3.4" stroke-linecap="round"/><path d="M12 19 L19 26 M15 23 L10 28" stroke="${z.chip}" stroke-width="2.8" stroke-linecap="round" fill="none"/>`,
  candle: (z) => `<path d="M16 18 H24 V29 H16 Z M12 30 H28 V32 H12 Z" fill="${z.chip}"/><path d="M20 17 C18 14 23 12 20 8" fill="none" stroke="${z.chip}" stroke-width="1.8" stroke-linecap="round"/>`,
  sprout: (z) => `<path d="M20 31 V18 M20 24 C14 24 11 20 11 15 C17 15 20 18 20 24 M20 20 C26 20 29 16 29 11 C23 11 20 14 20 20" fill="${z.accent}" fill-opacity="0.35" stroke="${z.accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.6"/>`,
  flake: (z) => `<path d="M20 8 V32 M9.6 14 L30.4 26 M30.4 14 L9.6 26 M17 10.4 L20 13.4 L23 10.4 M17 29.6 L20 26.6 L23 29.6" fill="none" stroke="${z.chip}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  crown: (z) => `<path d="M10 28 L8.6 14 L15 19 L20 11 L25 19 L31.4 14 L30 28 Z" fill="${z.accent}" opacity="0.42"/>`,
};
const prop = (z, k) => uri(40, 40, PROPS[z.props[k]](z));

// 방 안의 벽. 닫힌 돌과 헷갈리면 헛손질을 하므로 돌처럼 도드라지지 않고 벽돌로 꺼져 있다.
const block = (z) => uri(40, 40, `<rect width="40" height="40" rx="3" fill="${z.joint}"/><g fill="${z.wall}" stroke="${z.dark}" stroke-width="0.9">`
  + '<rect x="1" y="1" width="18" height="11.4" rx="1.6"/><rect x="21" y="1" width="18" height="11.4" rx="1.6"/>'
  + '<rect x="1" y="14.2" width="8" height="11.4" rx="1.6"/><rect x="11" y="14.2" width="18" height="11.4" rx="1.6"/><rect x="31" y="14.2" width="8" height="11.4" rx="1.6"/>'
  + '<rect x="1" y="27.4" width="18" height="11.4" rx="1.6"/><rect x="21" y="27.4" width="18" height="11.4" rx="1.6"/></g>');

// 방을 두른 돌벽. 벽돌 두 줄이 되풀이된다.
const wall = (z) => uri(48, 28, `<rect width="48" height="28" fill="${z.joint}"/><g fill="${z.wall}" stroke="${z.dark}" stroke-width="0.8" stroke-opacity="0.5">`
  + '<rect x="1" y="1" width="22" height="12" rx="2"/><rect x="25" y="1" width="22" height="12" rx="2"/>'
  + '<rect x="-11" y="15" width="22" height="12" rx="2"/><rect x="13" y="15" width="22" height="12" rx="2"/><rect x="37" y="15" width="22" height="12" rx="2"/></g>');

const FLAME = '<path class="flame" d="M10 2 C11 7 16 9 15 14 A5 5 0 0 1 5 14 C5 10 9 8 10 2 Z" fill="#ff9d2e"/><path class="flame" d="M10 8 C10.6 11 13 12 12.6 14.6 A2.7 2.7 0 0 1 7.4 14.6 C7.4 12.4 9.6 11 10 8 Z" fill="#ffe28a"/>';
const lock = () => '<svg class="lock" viewBox="0 0 12 14" aria-hidden="true"><path d="M3.4 6.4 V4.2 a2.6 2.6 0 0 1 5.2 0 V6.4" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="1.6" y="6.2" width="8.8" height="6.8" rx="1.6" fill="currentColor"/></svg>';
const chevron = (up) => `<svg class="chevron" viewBox="0 0 16 10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${up ? 'M2.5 8 L8 2.5 L13.5 8' : 'M2.5 2 L8 7.5 L13.5 2'}"/></svg>`;
const torch = () => `<svg class="torch" viewBox="0 0 20 30" aria-hidden="true">${FLAME}<path d="M6 18 H14 L12.4 28 H7.6 Z" fill="#8a5a33" stroke="${INK}" stroke-width="1"/></svg>`;

// 지금 서 있는 자리를 알리는 등불.
const LAMP = `<path d="M8 5 A4 4 0 0 1 16 5" fill="none" stroke="#6b4a22" stroke-width="2"/><path d="M5.6 6.4 H18.4 L17 9 H7 Z" fill="#6b4a22"/>`
  + `<path d="M7 9 H17 L18 19 H6 Z" fill="#ffd766" stroke="#6b4a22" stroke-width="1.4"/><path d="M12 10.6 C12.6 13 15 14 14.4 16.4 A2.5 2.5 0 0 1 9.6 16.4 C9.6 14.4 11.6 13.4 12 10.6 Z" fill="#ff8a1f"/><path d="M5 19 H19 V21.6 H5 Z" fill="#6b4a22"/>`;
const lamp = () => `<svg viewBox="0 0 24 24" aria-hidden="true">${LAMP}</svg>`;

// --- 끝났을 때의 그림 ---

const frame = (inner) => `<svg class="scene" viewBox="0 0 160 84" aria-hidden="true"><rect width="160" height="84" rx="10" fill="#0d0914"/>${inner}</svg>`;

// 아래로 내려가는 계단. 내려다본 모양이라 멀어질수록 좁고 어둡다. 다음 구역의 빛깔로 칠한다.
function stairs(z) {
  let steps = '';
  for (let k = 0; k < 6; k++) {
    const half = 56 - k * 7;
    const y = 18 + k * 11;
    const fade = (1 - k * 0.16).toFixed(2);
    steps += `<path d="M${80 - half} ${y} H${80 + half} L${80 + half - 5} ${y + 11} H${80 - half + 5} Z" fill="${z.stone}" opacity="${fade}"/>`
      + `<path d="M${80 - half} ${y} H${80 + half}" stroke="${z.light}" stroke-width="2" opacity="${fade}"/>`;
  }
  return frame(`<path d="M12 10 H148 L112 84 H48 Z" fill="${z.wall}"/><path d="M20 14 H140 L108 84 H52 Z" fill="#07040b"/>${steps}`
    + `<circle cx="80" cy="26" r="34" fill="#ffb347" opacity="0.14"/><circle cx="80" cy="24" r="19" fill="#ffd27a" opacity="0.28"/><g transform="translate(67 5) scale(1.08)">${LAMP}</g>`);
}

const gazes = (list) => list.map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.72}" fill="${EYE}"/><circle cx="${x}" cy="${y}" r="${r * 0.42}" fill="${INK}"/>`).join('');
// 넘어져 꺼진 등불과 어둠 속의 눈.
const darkness = () => frame(`<path d="M0 70 H160 V74 A10 10 0 0 1 150 84 H10 A10 10 0 0 1 0 74 Z" fill="#211a2c"/><g transform="translate(66 76) rotate(-82) scale(1.15)" opacity="0.9">${LAMP.replace('#ffd766', '#4b4257').replace('#ff8a1f', '#322a3d')}</g>`
  + '<path d="M96 60 C94 54 101 52 98 45 C96 41 100 38 99 34" fill="none" stroke="#6c6478" stroke-width="2" stroke-linecap="round" opacity="0.7"/>'
  + gazes([[28, 28, 5], [42, 28, 5], [117, 20, 4], [128, 18, 4], [139, 20, 4], [66, 15, 3.4], [76, 15, 3.4], [122, 30, 4], [134, 30, 4]]));
// 무너진 길.
const rubble = (z) => frame(`<path d="M22 84 V40 A58 34 0 0 1 138 40 V84 Z" fill="${z.wall}"/><path d="M32 84 V42 A48 30 0 0 1 128 42 V84 Z" fill="#07040b"/>`
  + `<g fill="${z.stone}" stroke="${z.joint}" stroke-width="2" stroke-linejoin="round"><path d="M34 84 L38 64 L56 60 L64 84 Z"/><path d="M58 84 L62 58 L84 54 L94 84 Z"/><path d="M90 84 L94 62 L114 60 L126 84 Z"/><path d="M48 62 L54 44 L74 42 L78 58 Z"/><path d="M78 56 L84 38 L104 44 L106 62 Z"/><path d="M66 43 L74 28 L90 32 L88 42 Z"/></g>`
  + `<path d="M42 68 L53 64 M66 62 L80 58 M98 66 L110 63 M57 48 L70 46 M87 42 L100 47" stroke="${z.light}" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>`);
// 굴 끝의 보석.
const treasure = (z) => frame(`<circle cx="80" cy="44" r="40" fill="#ffcf6a" opacity="0.12"/><circle cx="80" cy="44" r="27" fill="#ffcf6a" opacity="0.18"/>`
  + `<path d="M50 84 L56 68 H104 L110 84 Z" fill="${z.stone}" stroke="${z.light}" stroke-width="1.6"/>`
  + '<path d="M64 34 L72 24 H88 L96 34 L80 64 Z" fill="#ffcf4d" stroke="#fff3c2" stroke-width="1.6" stroke-linejoin="round"/><path d="M64 34 H96 M72 24 L75 34 L80 64 L85 34 L88 24" fill="none" stroke="#b9791b" stroke-width="1.3"/>'
  + '<path d="M40 24 V32 M36 28 H44 M118 18 V26 M114 22 H122 M124 50 V56 M121 53 H127" stroke="#ffe9a8" stroke-width="1.8" stroke-linecap="round"/>');

// --- 단서의 종류와 도구 아이콘 ---

// 색만이 아니라 모양으로도 갈리게 숫자 위에 작게 붙인다.
const KINDS = {
  sum: '<path d="M12 5 V19 M5 12 H19"/>',
  max: '<path d="M4 17 L4 8 L8.5 12 L12 5.5 L15.5 12 L20 8 L20 17 Z" fill="currentColor"/>',
  cross: '<path d="M12 2.5 V21.5 M2.5 12 H21.5 M9 5.5 L12 2.5 L15 5.5 M9 18.5 L12 21.5 L15 18.5 M5.5 9 L2.5 12 L5.5 15 M18.5 9 L21.5 12 L18.5 15"/>',
  diag: '<path d="M4 4 L20 20 M20 4 L4 20 M4 9 V4 H9 M15 4 H20 V9 M20 15 V20 H15 M9 20 H4 V15"/>',
  min: '<path d="M4 7 H20 L12 18 Z" fill="currentColor"/>',
  blur: '<path d="M3 8 Q7.5 4.5 12 8 T21 8 M3 16 Q7.5 12.5 12 16 T21 16"/>',
  count: '<g fill="currentColor" stroke="none"><circle cx="6" cy="8" r="3"/><circle cx="18" cy="8" r="3"/><circle cx="12" cy="17" r="3"/></g>',
  row: '<path d="M2.5 12 H21.5 M7 7 L2.5 12 L7 17 M17 7 L21.5 12 L17 17"/>',
  col: '<path d="M12 2.5 V21.5 M7 7 L12 2.5 L17 7 M7 17 L12 21.5 L17 17"/>',
  top2: '<path d="M4 11 L8 3.5 L12 11 Z M12 11 L16 3.5 L20 11 Z" fill="currentColor"/><path d="M4 18 H20"/>',
  knight: '<path d="M7 21 V8 H17"/><path d="M13.5 3.8 L18 8 L13.5 12.2"/>',
  about: '<path d="M12 3 V13 M7 8 H17 M7 19 H17"/>',
  herb: '<path d="M12 21 V11 M12 15 C6 15 3.5 11 3.5 6 C9 6 12 9 12 15 C12 9 15 6 20.5 6 C20.5 11 18 15 12 15"/>',
  apart: '<g fill="currentColor" stroke="none"><circle cx="4.6" cy="12" r="3"/><circle cx="19.4" cy="12" r="3"/></g><path d="M12 4 V20" stroke-dasharray="3 4"/>',
  bossHidden: '<path d="M4 18 L3 7 L8.5 11 L12 4 L15.5 11 L21 7 L20 18 Z"/>',
  bossSeal: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5 V8 a4 4 0 0 1 8 0 V10.5 M12 14.4 V16.8"/>',
  bossPhase: '<path d="M4.5 10 A8 8 0 0 1 19 8 M19.5 14 A8 8 0 0 1 5 16 M19.4 3.4 V8 H14.8 M4.6 20.6 V16 H9.2"/>',
  untold: '<path d="M8 8.6 A4 4 0 1 1 13.6 12 C12.4 12.6 12 13.4 12 14.8"/><circle cx="12" cy="19.4" r="0.8" fill="currentColor"/>',
};
const LANTERN = '<path d="M9 5 A3 3 0 0 1 15 5"/><path d="M7 7.5 H17"/><path d="M8 7.5 L7 18 H17 L16 7.5"/><path d="M6.5 20.5 H17.5"/><path d="M12 15.8 C10 14.4 11.2 12.6 12 11 C12.8 12.6 14 14.4 12 15.8 Z" fill="currentColor"/>';

const line = (inner) => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
  + ` stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const kind = (name) => line(KINDS[name]);
const lantern = () => line(LANTERN);

const api = {
  figure, remains, foe, boss, herb, herbCell, ZONES, zoneOf, slab, ground, prop, block, wall, lock, chevron, torch, lamp,
  stairs, darkness, rubble, treasure, kind, lantern,
  SLABS: SLAB_MARKS.length, GROUNDS: FLOOR_MARKS.length, PROPS: 3,
};

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.EyesBelowArt = api;

})(typeof window !== 'undefined' ? window : globalThis);
