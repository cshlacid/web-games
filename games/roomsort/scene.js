'use strict';

// 방의 배경(서재). 물건과 마찬가지로 임시 그림이다.
//
// 물건보다 옅고 탁하게 둔다. 치우기 전에는 거의 가려지고, 다 치운 뒤에 드러나는 그림이라
// 물건과 같은 세기로 그리면 무엇이 집을 수 있는 것인지 헷갈린다. 테두리도 물건의 진한 색을
// 쓰지 않는다. 벽과 바닥 색은 화면 테마를 따르도록 CSS 변수로 받는다(style.css).
(function (root) {

const FLOOR = 96;

function books(x, y, list) {
  let out = '';
  for (const [w, h, color] of list) {
    out += `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" rx="1" fill="${color}"/>`;
    x += w + 1;
  }
  return out;
}

function markup() {
  let boards = '';
  for (let i = 0; i < 9; i++) {
    const y = FLOOR + i * 38;
    boards += `<path d="M0 ${y} H360" stroke="var(--board)" stroke-width="1.4"/>`;
    for (let k = 0; k < 3; k++) {
      const x = ((i * 77 + k * 131) % 340) + 10;
      boards += `<path d="M${x} ${y} V${y + 38}" stroke="var(--board)" stroke-width="1.4"/>`;
    }
  }
  return `
<rect width="360" height="${FLOOR}" fill="var(--wall)"/>
<rect y="${FLOOR}" width="360" height="${430 - FLOOR}" fill="var(--floor)"/>
${boards}
<rect y="${FLOOR - 9}" width="360" height="9" fill="var(--skirt)"/>

<g>
  <rect x="132" y="6" width="96" height="70" rx="4" fill="var(--wood)"/>
  <rect x="138" y="12" width="84" height="58" fill="var(--sky)"/>
  <path d="M138 58 Q158 44 180 55 T222 50 V70 H138Z" fill="var(--hill)"/>
  <circle cx="204" cy="26" r="7" fill="var(--sun)"/>
  <path d="M180 12 V70 M138 40 H222" stroke="var(--wood)" stroke-width="4"/>
  <path d="M122 2 H150 Q148 44 128 80 H118Z M238 2 H210 Q212 44 232 80 H242Z" fill="var(--curtain)"/>
  <path d="M114 3 H246" stroke="var(--wood)" stroke-width="4" stroke-linecap="round"/>
</g>

<g>
  <rect x="6" y="4" width="92" height="116" rx="3" fill="var(--wood)"/>
  <rect x="12" y="10" width="80" height="46" fill="var(--nook)"/>
  <rect x="12" y="62" width="80" height="50" fill="var(--nook)"/>
  ${books(15, 56, [[8, 34, '#b8736a'], [7, 38, '#c9a35e'], [10, 30, '#6f93a0'], [6, 36, '#8d7aa3'], [9, 33, '#7fa183']])}
  ${books(40, 112, [[9, 36, '#6f93a0'], [8, 40, '#b8736a'], [7, 34, '#c9a35e'], [10, 38, '#7fa183'], [8, 32, '#8d7aa3']])}
</g>

<g>
  <path d="M270 74 q0-26 34-26 t34 26 v44 h-68Z" fill="var(--chair)"/>
  <rect x="258" y="86" width="20" height="46" rx="9" fill="var(--chair-dark)"/>
  <rect x="330" y="86" width="20" height="46" rx="9" fill="var(--chair-dark)"/>
  <rect x="274" y="98" width="60" height="26" rx="6" fill="var(--chair-light)"/>
  <path d="M268 132 v9 M340 132 v9" stroke="var(--wood)" stroke-width="6" stroke-linecap="round"/>
</g>

<g>
  <ellipse cx="180" cy="282" rx="158" ry="112" fill="var(--rug)"/>
  <ellipse cx="180" cy="282" rx="144" ry="100" fill="none" stroke="var(--rug-line)" stroke-width="5"/>
  <ellipse cx="180" cy="282" rx="96" ry="64" fill="var(--rug-mid)"/>
  <path d="M180 238 L214 282 L180 326 L146 282Z" fill="none" stroke="var(--rug-line)" stroke-width="5" stroke-linejoin="round"/>
</g>`;
}

const api = { FLOOR, markup };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RoomScene = api;

})(typeof window !== 'undefined' ? window : globalThis);
