'use strict';

// 판. 자리는 가로 360, 세로 540인 도시의 좌표다. 폰 한 화면에 도시가 다 들어온다.
//
// places의 col은 그 건물로 가는 차의 색이다. 처음 길(roads)은 서로 닿거나 가로지르면
// 교차로가 저절로 난다. 별은 쓴 공사비로 준다(stars: [별 둘, 별 셋]).
// 예산과 별은 `tune.js`로 풀이를 찾아 재고 정했다.
(function (root) {

const home = (id, x, y) => ({ id, x, y, kind: 'home', col: 'slate' });
const work = (id, x, y, col, kind) => ({ id, x, y, kind: kind || 'work', col });
const f = (from, to, rate, more) => Object.assign({ from, to, rate }, more);
const box = (x, y, w, h) => ({ x, y, w, h });

const BASE = [
  { id: 'first', stars: [210, 180],
    guide: [[250, 420], [250, 250]],
    places: [home('a', 60, 400), home('n', 250, 420), work('w', 180, 110, 'red')],
    roads: [[[60, 400], [60, 250], [180, 250], [180, 110]], [[180, 250], [310, 250]]],
    blocks: [box(214, 90, 60, 60), box(80, 300, 44, 56)],
    steps: [{ budget: 260, hold: 6, flows: [f('a', 'w', 0.3), f('n', 'w', 0.3)], goals: [{ type: 'jam', max: 2 }] }] },

  { id: 'corner', stars: [200, 130],
    places: [home('a', 40, 280), work('b', 180, 60, 'red'), home('c', 180, 490), work('d', 320, 280, 'blue')],
    roads: [[[40, 280], [320, 280]], [[180, 60], [180, 490]]],
    blocks: [box(40, 90, 60, 60), box(262, 400, 60, 60)],
    steps: [{ budget: 330, flows: [f('a', 'b', 0.55), f('a', 'd', 0.2), f('c', 'b', 0.18), f('b', 'c', 0.33), f('d', 'a', 0.45), f('d', 'c', 0.15)], goals: [{ type: 'jam', max: 8 }] }] },

  { id: 'light', stars: [180, 60],
    places: [home('a', 40, 330), work('d', 320, 250, 'blue'), work('b', 160, 60, 'red'), home('c', 210, 490)],
    roads: [[[40, 330], [320, 250]], [[160, 60], [210, 490]]],
    blocks: [box(60, 180, 70, 70), box(215, 150, 80, 70), box(60, 390, 80, 60), box(240, 340, 80, 70)],
    steps: [{ budget: 320, flows: [f('a', 'd', 0.57), f('d', 'a', 0.57), f('b', 'c', 0.57), f('c', 'b', 0.57)], goals: [{ type: 'jam', max: 10 }] }] },

  { id: 'merge', stars: [430, 380],
    places: [home('a', 36, 200), work('b', 324, 340, 'red'), home('c', 110, 60), work('d', 250, 490, 'blue')],
    roads: [[[36, 200], [180, 200], [180, 340], [324, 340]], [[110, 60], [110, 200]], [[250, 340], [250, 490]]],
    blocks: [box(200, 230, 44, 44), box(98, 290, 50, 60), box(40, 420, 80, 60), box(250, 60, 70, 60)],
    steps: [{ budget: 480, flows: [f('a', 'b', 0.6), f('c', 'd', 0.6)], goals: [{ type: 'jam', max: 5 }] }] },

  { id: 'river', stars: [380, 320],
    places: [home('a', 60, 90), home('b', 300, 90), work('c', 60, 460, 'red'), work('d', 300, 460, 'blue')],
    roads: [[[60, 90], [60, 180], [180, 180], [180, 370], [60, 370], [60, 460]], [[300, 90], [300, 180], [180, 180]], [[180, 370], [300, 370], [300, 460]]],
    water: [{ w: 52, pts: [{ x: -20, y: 262 }, { x: 110, y: 285 }, { x: 250, y: 268 }, { x: 380, y: 290 }] }],
    blocks: [box(110, 70, 56, 60), box(200, 420, 50, 60)],
    steps: [{ budget: 520, flows: [f('a', 'c', 0.4), f('b', 'd', 0.4), f('a', 'd', 0.22), f('b', 'c', 0.22)], goals: [{ type: 'jam', max: 6 }] }] },

  { id: 'rail', over: true, stars: [440, 390],
    places: [home('a', 50, 60), home('c', 310, 150), work('b', 50, 480, 'red'), work('d', 310, 400, 'blue')],
    roads: [[[50, 60], [50, 480]], [[310, 150], [50, 150]], [[310, 400], [50, 400]]],
    rails: [{ pts: [{ x: -200, y: 306 }, { x: 100, y: 292 }, { x: 250, y: 262 }, { x: 560, y: 240 }] }],
    blocks: [box(110, 60, 60, 60), box(120, 190, 60, 60), box(210, 440, 60, 60)],
    steps: [{ budget: 620, flows: [f('a', 'b', 0.4), f('c', 'd', 0.45), f('a', 'd', 0.15), f('c', 'b', 0.2)], goals: [{ type: 'jam', max: 6 }] }] },

  { id: 'siren', over: true, stars: [430, 345],
    places: [home('a', 50, 480), home('s', 310, 480), work('h', 300, 70, 'hosp', 'hospital'), work('w', 60, 70, 'blue')],
    roads: [[[50, 480], [50, 380], [180, 380], [180, 170], [60, 170], [60, 70]], [[310, 480], [310, 380], [180, 380]], [[180, 170], [300, 170], [300, 70]]],
    blocks: [box(210, 220, 60, 100), box(80, 220, 60, 100)],
    steps: [{ budget: 560, flows: [f('a', 'w', 0.6), f('s', 'w', 0.45), f('s', 'h', 0.14, { id: 'amb', amb: true })], goals: [{ type: 'trip', flow: 'amb', max: 22 }] }] },

  { id: 'stadium', over: true, stars: [440, 300],
    places: [work('s', 180, 270, 'stadium', 'stadium'), work('a', 50, 70, 'red', 'home'), work('b', 310, 70, 'blue', 'home'), work('c', 310, 480, 'gold', 'home')],
    roads: [[[180, 270], [180, 380], [50, 380], [50, 70]], [[50, 160], [310, 160], [310, 70]], [[180, 380], [310, 380], [310, 480]]],
    blocks: [box(90, 210, 44, 60), box(226, 210, 44, 60)],
    steps: [{ budget: 600, flows: [f('s', 'a', 0.9, { id: 'r1', count: 30 }), f('s', 'b', 0.9, { id: 'r2', count: 30 }), f('s', 'c', 0.9, { id: 'r3', count: 30 })],
      goals: [{ type: 'rush', count: 90, time: 65 }] }] },

  { id: 'factory', over: true, stars: [560, 440],
    places: [home('a', 50, 80), home('b', 180, 490), work('w', 310, 80, 'red'), work('x', 310, 400, 'gold', 'factory')],
    roads: [[[50, 80], [50, 270], [310, 270], [310, 80]], [[180, 490], [180, 270]], [[310, 270], [310, 400]]],
    blocks: [box(110, 110, 56, 70), box(220, 110, 44, 70), box(60, 340, 60, 70)],
    steps: [{ budget: 400, flows: [f('a', 'w', 0.7), f('b', 'w', 0.7)], goals: [{ type: 'jam', max: 4 }] },
      { budget: 360, flows: [f('a', 'x', 0.32), f('b', 'x', 0.4)], goals: [{ type: 'jam', max: 4 }] }] },

  { id: 'island', over: true, stars: [560, 400],
    places: [home('a', 50, 70), home('b', 310, 70), work('m', 180, 270, 'red'), home('c', 50, 480), work('d', 310, 480, 'blue')],
    roads: [[[50, 70], [50, 270], [180, 270]], [[310, 70], [310, 150], [50, 150]], [[50, 270], [50, 480]], [[50, 400], [310, 400], [310, 480]]],
    water: [{ w: 40, pts: [{ x: 110, y: -20 }, { x: 112, y: 200 }, { x: 180, y: 206 }, { x: 250, y: 210 }, { x: 262, y: 270 }, { x: 250, y: 332 }, { x: 180, y: 340 }, { x: 112, y: 336 }, { x: 108, y: 560 }] }],
    blocks: [box(170, 60, 70, 50), box(180, 440, 60, 50)],
    steps: [{ budget: 760, flows: [f('a', 'm', 0.3), f('b', 'm', 0.32), f('c', 'm', 0.28), f('b', 'd', 0.3), f('a', 'd', 0.2)], goals: [{ type: 'jam', max: 8 }] }] },

  { id: 'grid', over: true, stars: [480, 280],
    places: [home('a', 40, 150), home('b', 40, 390), work('c', 320, 150, 'red'), work('d', 320, 390, 'blue'), home('e', 120, 50), work('g', 240, 490, 'gold')],
    roads: [[[40, 150], [320, 150]], [[40, 390], [320, 390]], [[120, 50], [120, 390]], [[240, 150], [240, 490]]],
    blocks: [box(150, 185, 60, 60), box(150, 290, 60, 60), box(270, 220, 50, 90), box(40, 220, 48, 90)],
    steps: [{ budget: 860, flows: [f('a', 'd', 0.35), f('b', 'c', 0.35), f('a', 'c', 0.25), f('e', 'g', 0.4), f('b', 'd', 0.25), f('e', 'c', 0.2)], goals: [{ type: 'jam', max: 7 }] }] },

  { id: 'final', over: true, stars: [760, 640],
    places: [home('a', 50, 90), home('b', 180, 60), work('h', 310, 90, 'hosp', 'hospital'), work('w', 60, 480, 'red'), work('x', 300, 480, 'blue'), home('s', 40, 330)],
    roads: [[[50, 90], [50, 190], [310, 190], [310, 90]], [[60, 480], [60, 400], [300, 400], [300, 480]], [[180, 60], [180, 400]], [[40, 330], [180, 330]]],
    water: [{ w: 46, pts: [{ x: -20, y: 262 }, { x: 180, y: 258 }, { x: 380, y: 280 }] }],
    blocks: [box(90, 90, 50, 60), box(218, 90, 50, 60), box(220, 430, 44, 60), box(230, 310, 60, 50)],
    steps: [{ budget: 640, flows: [f('a', 'w', 0.6), f('b', 'x', 0.6), f('s', 'h', 0.13, { id: 'amb', amb: true })], goals: [{ type: 'jam', max: 5 }] },
      { budget: 400, flows: [f('a', 'x', 0.25), f('b', 'w', 0.25)], goals: [{ type: 'jam', max: 4 }, { type: 'trip', flow: 'amb', max: 16 }] }] },
];

const G = typeof module !== 'undefined' && module.exports ? require('./geom.js') : root.Geom;
// 장마다 열 판. 앞의 열둘은 손으로 짰고 나머지는 `make.js`로 뽑아 고른 것이다(`more.js`).
// 새 규칙은 장의 첫머리에 손으로 짠 판이 가르치고, 그 뒤는 풀이의 값과 찾기 어려운 순으로 놓았다.
const CHAPTERS = {
  town: 'first corner light merge zig4 twin3 comb5 hall1 bend2 spur5',
  river: 'river bend1 hall2 ring4 gate10 cross2 spine3 wye5 hall4 cross3',
  rail: 'rail hook1 beam1 siren beam2 stadium ladder3 zig3 hook5 fork3',
  busy: 'factory spur2 fork5 stair4 zig1 spine2 town4 twin1 spine4 bend5',
  city: 'island town3 grid ring1 stair2 town5 stair1 twin4 town1 final',
};
const ALL = BASE.concat(typeof module !== 'undefined' && module.exports ? require('./more.js') : root.MoreStages);
const STAGES = [];
STAGES.chapters = Object.keys(CHAPTERS);
STAGES.chapters.forEach((c, k) => CHAPTERS[c].split(' ').forEach((id) => { const s = ALL.find((x) => x.id === id); s.chapter = k; STAGES.push(s); }));

for (const s of STAGES) {
  s.w = 360; s.h = 540;
  for (const w of [...(s.water || []), ...(s.rails || [])]) w.pts = G.fillet(w.pts, 70, 8);
}

if (typeof module !== 'undefined' && module.exports) module.exports = STAGES; else root.Stages = STAGES;
})(typeof window !== 'undefined' ? window : globalThis);
