'use strict';

// 방의 모양. 벽이 될 칸을 고르는 규칙만 있고, 어느 크기의 판에도 쓴다.
//
// 가운데에서 좌우·위아래가 똑같게 만든다. ax, ay는 가장 가까운 옆 벽과 위아래 벽까지의 칸 수다.
// **가운데 3×3에는 벽을 두지 않는다** — 시작 칸과 그 둘레라 처음 읽을 숫자가 줄어든다.
(function (root) {

const ROOMS = {
  open: () => false,
  // 모서리를 깎은 둥근 방
  round: (ax, ay) => ax + ay < 2,
  // 기둥 넷
  pillars: (ax, ay, w, h) => ax === 1 && ay === Math.floor(h / 4),
  // 허리가 잘록한 방
  waist: (ax, ay, w, h) => ax === 0 && ay >= Math.floor((h - 1) / 2) - 1,
  // 옆 벽이 들쭉날쭉한 방
  teeth: (ax, ay) => ax === 0 && ay % 2 === 1,
  // 기둥이 줄지어 선 긴 방. 너비 9칸부터 쓴다 — 더 좁으면 기둥이 시작 칸 둘레에 걸린다
  columns: (ax, ay) => (ax === 2 && ay % 4 === 2) || (ax === 0 && ay > 0 && ay % 4 === 0),
  // 위아래로 나뉜 세 방. 가운데로만 통한다
  halls: (ax, ay, w, h) => ay === Math.floor(h / 4) && ax < Math.floor(w / 2) - 1,
  // 갈비뼈처럼 양쪽에서 튀어나온 방
  ribs: (ax, ay) => ax < 2 && ay % 4 === 2,
  // 기둥이 엇갈려 선 방
  lattice: (ax, ay, w, h) => ay < Math.floor((h - 1) / 2) - 1 && ((ay % 4 === 1 && ax === 1) || (ay % 4 === 3 && ax === 3)),
  // 관문이 거듭되는 방. 한 번은 가운데로, 한 번은 옆으로 통한다
  gates: (ax, ay, w, h) => (ay === 2 && ax < 3) || (ay === 6 && ax > 1 && ay < Math.floor((h - 1) / 2) - 1),
};

function walls(name, w, h) {
  return Array.from({ length: w * h }, (_, i) => {
    const x = i % w;
    const y = (i - x) / w;
    return ROOMS[name](Math.min(x, w - 1 - x), Math.min(y, h - 1 - y), w, h);
  });
}

const api = { ROOMS, walls };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.EyesBelowRooms = api;

})(typeof window !== 'undefined' ? window : globalThis);
