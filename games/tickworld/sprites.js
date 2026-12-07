'use strict';

// 캐릭터 시트(units.png)의 어느 칸이 누구인지. 시트는 192px 정사각형 칸이 가로 한 줄이고,
// 모두 같은 배율로 줄여 칸 아래쪽 8px 위에 발을 맞췄다 — 슬라임이 작고 늑대가 넓은 것은 시안 그대로다.
(function () {

window.TickWorldSprites = {
  src: 'units.png',
  cell: 192,
  order: ['warrior', 'mage', 'slime', 'wolf', 'archer'],
  // 그림이 바라보는 쪽(1 오른쪽, -1 왼쪽). 반대쪽으로 움직이면 뒤집어 그린다.
  face: { warrior: 1, mage: 1, slime: 1, wolf: -1, archer: 1 },
};

})();
