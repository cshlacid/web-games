'use strict';

// 괴물 그림. **눈의 수가 곧 레벨이다.** 괴물마다 이름과 생김새를 따로 외우게 하면 레벨을
// 읽는 데 한 걸음이 더 들고, 색만으로 가르면 색을 구별하기 어려운 사람이 읽지 못한다.
//
// 시안을 받으면 `figure(level)`이 돌려주는 것만 바꾸면 된다.
(function (root) {

// 48칸 격자. 줄마다 [높이, 눈 수].
const EYES = {
  1: { r: 5.6, rows: [[25, 1]] },
  2: { r: 4.4, rows: [[24, 2]] },
  3: { r: 3.8, rows: [[19, 1], [28, 2]] },
  4: { r: 3.6, rows: [[19, 2], [29, 2]] },
  5: { r: 3.3, rows: [[18, 2], [28, 3]] },
  6: { r: 3.2, rows: [[18, 3], [28, 3]] },
  7: { r: 3.0, rows: [[14, 2], [22.5, 3], [31, 2]] },
};

// 몸. 레벨이 오를수록 커지고 털끝이 뾰족해진다.
function body(level) {
  const spikes = 7 + level;
  const base = 12.5 + level * 0.9;
  const tip = base + 1.6 + level * 0.55;
  const points = [];
  for (let k = 0; k < spikes * 2; k++) {
    const angle = (Math.PI * k) / spikes - Math.PI / 2;
    const far = k % 2 ? base : tip;
    points.push([24 + Math.cos(angle) * far, 24.5 + Math.sin(angle) * far * 0.96]);
  }
  return `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
}

function figure(level) {
  const { r, rows } = EYES[level];
  let out = `<path class="md-body md-body-${level}" d="${body(level)}" stroke-width="3" stroke-linejoin="round"/>`;
  for (const [y, count] of rows) {
    const gap = r * 2 + 1.8;
    for (let k = 0; k < count; k++) {
      const x = 24 + (k - (count - 1) / 2) * gap;
      out += `<circle class="md-eye" cx="${x.toFixed(1)}" cy="${y}" r="${r}"/>`
        + `<circle class="md-pupil" cx="${x.toFixed(1)}" cy="${(y + r * 0.2).toFixed(1)}" r="${(r * 0.46).toFixed(1)}"/>`;
    }
  }
  return out;
}

// 단서의 종류. 색만이 아니라 모양으로도 갈리게 숫자 위에 작게 붙인다.
const KINDS = {
  sum: '<path d="M12 5 V19 M5 12 H19"/>',
  max: '<path d="M4 17 L4 8 L8.5 12 L12 5.5 L15.5 12 L20 8 L20 17 Z" fill="currentColor"/>',
  cross: '<path d="M12 2.5 V21.5 M2.5 12 H21.5 M9 5.5 L12 2.5 L15 5.5 M9 18.5 L12 21.5 L15 18.5 M5.5 9 L2.5 12 L5.5 15 M18.5 9 L21.5 12 L18.5 15"/>',
  count: '<g fill="currentColor" stroke="none"><circle cx="6" cy="8" r="3"/><circle cx="18" cy="8" r="3"/><circle cx="12" cy="17" r="3"/></g>',
};

const LANTERN = '<path d="M9 5 A3 3 0 0 1 15 5"/><path d="M7 7.5 H17"/><path d="M8 7.5 L7 18 H17 L16 7.5"/><path d="M6.5 20.5 H17.5"/><path d="M12 15.8 C10 14.4 11.2 12.6 12 11 C12.8 12.6 14 14.4 12 15.8 Z" fill="currentColor"/>';

const line = (inner) => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor"'
  + ` stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const kind = (name) => line(KINDS[name]);
const lantern = () => line(LANTERN);
const foe = (level) => `<svg class="foe-ico" viewBox="0 0 48 48" aria-hidden="true">${figure(level)}</svg>`;

const api = { figure, foe, kind, lantern };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.MineDungeonArt = api;

})(typeof window !== 'undefined' ? window : globalThis);
