'use strict';

// 그림. 칸은 한 변이 1인 좌표로 그리고, 색은 CSS의 클래스가 정한다(밝은·어두운 테마를 함께 타게).
// 캐릭터는 시안이 오기 전까지 쓰는 임시 도형이다 — 그림 파일로 바꿀 때 unit()만 갈아 끼운다.
(function () {

// 칸마다 같은 무늬가 나와야 화면을 옮길 때 풀잎이 춤추지 않는다.
function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const r = (x, y, cls) => `<rect class="${cls}" x="${x}" y="${y}" width="1.02" height="1.02"/>`;

function tile(ch, wx, wy, x, y) {
  const h = hash(wx, wy);
  switch (ch) {
    case '.': {
      let s = r(x, y, 't-grass');
      if (h < 0.35) s += `<path class="t-tuft" d="M${x + 0.2 + h} ${y + 0.75} l0.06 -0.16 l0.06 0.16 M${x + 0.5 + h * 0.6} ${y + 0.45} l0.05 -0.14 l0.05 0.14"/>`;
      return s;
    }
    case 'T':
      return r(x, y, 't-grass')
        + `<rect class="t-trunk" x="${x + 0.44}" y="${y + 0.6}" width="0.12" height="0.3"/>`
        + `<circle class="t-tree" cx="${x + 0.5}" cy="${y + 0.45}" r="${0.38 + h * 0.08}"/>`;
    case '^':
      return r(x, y, 't-grass') + `<path class="t-rock" d="M${x + 0.12} ${y + 0.85} L${x + 0.35} ${y + 0.3} L${x + 0.6} ${y + 0.42} L${x + 0.88} ${y + 0.85} Z"/>`;
    case '~':
      return r(x, y, 't-water') + (h < 0.4 ? `<path class="t-wave" d="M${x + 0.2} ${y + 0.5} q0.15 -0.12 0.3 0 t0.3 0"/>` : '');
    case '=':
      return r(x, y, 't-road');
    case ',':
      return r(x, y, 't-ground');
    case ';':
      return r(x, y, 't-path');
    case '#':
      return r(x, y, 't-ground') + `<rect class="t-fence" x="${x + 0.08}" y="${y + 0.08}" width="0.84" height="0.84" rx="0.12"/>`;
    case 'H':
      return r(x, y, 't-roof');
    case 'I':
      return r(x, y, 't-roof') + `<rect class="t-door" x="${x + 0.25}" y="${y + 0.2}" width="0.5" height="0.82" rx="0.25"/>`;
    case 'G':
      return r(x, y, 't-path') + `<rect class="t-fence" x="${x}" y="${y + 0.1}" width="0.14" height="0.8"/><rect class="t-fence" x="${x + 0.86}" y="${y + 0.1}" width="0.14" height="0.8"/>`;
    default:
      return r(x, y, 't-void');
  }
}

// 임시 캐릭터. 중심이 (0, 0)이고 반지름 0.4 안에 든다.
const UNITS = {
  warrior: '<circle class="u-warrior" r="0.36"/><path class="u-mark" d="M-0.14 0.16 L0.16 -0.16 M0.05 -0.2 L0.2 -0.05"/>',
  mage: '<circle class="u-mage" r="0.34" cy="0.04"/><path class="u-mage-hat" d="M-0.3 -0.08 L0 -0.46 L0.3 -0.08 Z"/>',
  slime: '<path class="u-slime" d="M-0.36 0.3 Q-0.38 -0.3 0 -0.3 Q0.38 -0.3 0.36 0.3 Z"/><circle class="u-eye" cx="-0.1" cy="-0.02" r="0.05"/><circle class="u-eye" cx="0.1" cy="-0.02" r="0.05"/>',
  wolf: '<path class="u-wolf" d="M-0.36 0.28 L-0.28 -0.3 L-0.1 -0.12 L0.1 -0.12 L0.28 -0.3 L0.36 0.28 Z"/><circle class="u-eye" cx="-0.12" cy="0.04" r="0.05"/><circle class="u-eye" cx="0.12" cy="0.04" r="0.05"/>',
  archer: '<circle class="u-archer" r="0.3" cy="0.06"/><path class="u-bow" d="M0.2 -0.34 Q0.48 0 0.2 0.34"/><path class="u-ear" d="M-0.28 -0.04 L-0.44 -0.2 L-0.22 -0.16 Z M0.12 -0.18 L0.26 -0.34 L0.24 -0.1 Z"/>',
};

const unit = (kind) => UNITS[kind] || '<circle r="0.3"/>';

const api = { tile, unit };
window.TickWorldArt = api;

})();
