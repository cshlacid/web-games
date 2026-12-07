'use strict';

// 그림. 칸은 한 변이 1인 좌표로 그리고, 색은 CSS의 클래스가 정한다(밝은·어두운 테마를 함께 타게).
// 캐릭터만 그림 파일(units.png)이고, 어느 칸이 누구인지는 sprites.js에 있다.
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

// 캐릭터는 시트 한 장을 칸마다 <symbol>로 잘라 두고 <use>로 부른다. 유닛 그림은 틱마다 다시
// 그리는데, 그때마다 <image>를 새로 만들면 브라우저에 따라 한 번씩 깜빡인다. symbol 안의 image는
// 처음 한 번만 만들어져 그대로 남는다.
function defs() {
  const sp = window.TickWorldSprites;
  const total = sp.cell * sp.order.length;
  return sp.order.map((kind, i) => `<symbol id="spr-${kind}" viewBox="${i * sp.cell} 0 ${sp.cell} ${sp.cell}">`
    + `<image href="${sp.src}" width="${total}" height="${sp.cell}"/></symbol>`).join('');
}

// 중심이 (0, 0)이다. 한 칸에 맞추면 넓은 늑대에 배율이 묶여 사람이 작아 보여서 1.25칸으로 그리고,
// 발이 칸 아래쪽에 오도록 올려 앉힌다. 이웃 칸에 조금 걸치는 것은 받아들인다.
const unit = (kind) => `<use href="#spr-${kind}" x="-0.625" y="-0.82" width="1.25" height="1.25"/>`;

// 날아가는 탄. (x, y)가 탄의 머리이고 angle은 날아가는 방향(도)이다.
function shot(kind, x, y, angle) {
  const at = `transform="translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${angle.toFixed(1)})"`;
  if (kind === 'fireball') return `<g ${at}><circle class="shot-fire-tail" cx="-0.14" r="0.12"/><circle class="shot-fire" r="0.16"/></g>`;
  if (kind === 'frost') return `<g ${at}><path class="shot-frost" d="M0.22 0 L0 0.08 L-0.24 0 L0 -0.08 Z"/></g>`;
  return `<g ${at}><path class="shot-arrow" d="M-0.3 0 L0.2 0 M0.2 0 L0.1 -0.06 M0.2 0 L0.1 0.06"/></g>`;
}

const api = { tile, unit, defs, shot };
window.TickWorldArt = api;

})();
