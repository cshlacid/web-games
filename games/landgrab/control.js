'use strict';

// 손가락의 움직임을 네 방향으로 읽는다. 방식이 둘이라 해 보고 고른다.
//   hold: 대고 있는 동안만 간다. 떼면 멈춘다.
//   swipe: 한 번 밀면 계속 간다. 톡 두드리면 멈춘다.
(function (root) {

// 손가락을 이만큼 뒤에서 따라오는 점을 기준으로 방향을 잰다. 처음 댄 자리를 기준으로
// 두면 오래 민 뒤에는 온 만큼 되돌아와야 방향이 바뀐다.
const REACH = 16;
const DEAD = 7;
// 지금 가는 축에 주는 덤. 곧게 민다고 민 엄지는 비스듬히 휜다.
const KEEP = 1.3;

function reader(mode = 'hold') {
  let vx = 0;
  let vy = 0;
  let px = 0;
  let py = 0;
  let down = false;
  let moved = false;
  let dir = -1;

  function read() {
    if (Math.hypot(vx, vy) < DEAD) return dir;
    const bias = dir < 0 ? 1 : KEEP;
    const flat = dir === 0 || dir === 2;
    const wide = Math.abs(vx) * (dir >= 0 && flat ? bias : 1);
    const tall = Math.abs(vy) * (dir >= 0 && !flat ? bias : 1);
    return wide >= tall ? (vx > 0 ? 0 : 2) : (vy > 0 ? 1 : 3);
  }

  return {
    get dir() { return dir; },
    get down() { return down; },
    setMode(next) { mode = next; dir = -1; down = false; },
    start(x, y) {
      down = true;
      moved = false;
      vx = vy = 0;
      px = x;
      py = y;
      if (mode === 'hold') dir = -1;
      return dir;
    },
    move(x, y) {
      if (!down) return dir;
      vx += x - px;
      vy += y - py;
      px = x;
      py = y;
      const far = Math.hypot(vx, vy);
      if (far > REACH) { vx *= REACH / far; vy *= REACH / far; }
      if (far >= DEAD) moved = true;
      if (moved) dir = read();
      return dir;
    },
    end() {
      if (!down) return dir;
      down = false;
      if (mode === 'hold' || !moved) dir = -1;
      return dir;
    },
    // 맞은 뒤에도 손가락은 그대로 대고 있다. 끊지 않으면 되살아나자마자 다시 나간다.
    cancel() { down = false; dir = -1; },
  };
}

const api = { reader, REACH, DEAD, KEEP };
if (typeof module !== 'undefined') module.exports = api; else root.LandControl = api;
})(typeof window === 'undefined' ? globalThis : window);
