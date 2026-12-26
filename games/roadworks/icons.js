'use strict';

// 이 게임에만 있는 아이콘. 되돌리기는 `shared/icons.js`의 것을 쓴다.
(function (root) {
const ICONS = {
  over: '<path d="M2 17 C7 17 7 8 12 8 S17 17 22 17"/><path d="M12 12 V21"/><path d="M8 21 H16"/>',
  pause: '<path d="M8.500 5.500 V18.500 M15.500 5.500 V18.500"/>',
  play: '<path d="M8 5 L19 12 L8 19 Z" fill="currentColor"/>',
  fast: '<path d="M4 6 L12 12 L4 18 Z M12 6 L20 12 L12 18 Z" fill="currentColor"/>',
  bin: '<path d="M4 7 H20 M9.500 7 V4 H14.500 V7 M6.500 7 L7.500 20 H16.500 L17.500 7"/>',
  star: '<path d="M12 2.800 L14.800 8.900 L21.500 9.700 L16.500 14.200 L17.900 20.800 L12 17.400 L6.100 20.800 L7.500 14.200 L2.500 9.700 L9.200 8.900 Z" fill="currentColor"/>',
  list: '<path d="M4 5 H10 V11 H4 Z M14 5 H20 V11 H14 Z M4 14 H10 V20 H4 Z M14 14 H20 V20 H14 Z"/>',
  lock: '<path d="M6 11 H18 V20 H6 Z M8.500 11 V8 A3.500 3.500 0 0 1 15.500 8 V11"/>',
  go: '<path d="M3 15 V11.500 L5.500 7 H15 L18.500 11 L21 12 V15 Z"/><path d="M7.500 17.500 h.01 M16.500 17.500 h.01" stroke-width="4"/>',
  music: '<path class="on" d="M9 17.500 V5.500 L19 3.500 V15.500"/><path class="off" d="M9 17.500 V5.500 L12 4.900 M16 9.500 L21 14.500 M21 9.500 L16 14.500"/><path d="M9 17.500 a2.700 2.700 0 1 1 -5.400 0 a2.700 2.700 0 1 1 5.400 0 Z"/><path class="on" d="M19 15.500 a2.700 2.700 0 1 1 -5.400 0 a2.700 2.700 0 1 1 5.400 0 Z"/>',
  sound: '<path d="M4 9.500 H7.500 L12 5.500 V18.500 L7.500 14.500 H4 Z"/><path class="on" d="M15.500 9.500 A4 4 0 0 1 15.500 14.500 M18 6.500 A8 8 0 0 1 18 17.500"/><path class="off" d="M16 9.500 L21 14.500 M21 9.500 L16 14.500"/>',
};
const svg = (name) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
function paint(scope) { for (const el of scope.querySelectorAll('[data-road-icon]')) el.innerHTML = svg(el.dataset.roadIcon); }
root.RoadIcons = { svg, paint };
})(window);
