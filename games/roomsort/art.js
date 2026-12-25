'use strict';

// 물건 그림. **임시 그림이다** — 규칙을 먼저 해 보려고 도형으로 그렸고, 정식 그림이 정해지면
// 이 파일이 통째로 바뀐다.
//
// 그림을 SVG 글자가 아니라 도형 자료로 적는다. 같은 자료에서 화면의 그림과 "이 점이 물건
// 위인가"를 함께 뽑기 위해서다. 무엇이 무엇을 덮는지는 판을 만들 때(node에서도) 알아야 하고,
// 누를 때도 투명한 곳을 가려야 한다. 따로 두면 그림만 고치고 윤곽을 안 고치는 일이 난다.
//
// 칸은 64×64이고, 도형은 [종류, 값..., 색]이다.
//   ['r', x, y, w, h, 모서리, 색]  ['c', cx, cy, r, 색]  ['e', cx, cy, rx, ry, 색]
//   ['p', [x,y,...], 색]  ['s', [x,y,...], 굵기, 색]
//   ['d', 경로, 채움, 선, 굵기]  장식. 윤곽에 넣지 않으므로 물건 안쪽에만 쓴다.
(function (root) {

const SIZE = 64;
const INK = '#3d2b33';

// --- 자주 쓰는 모양 ---

function arc(cx, cy, r, from, to, steps) {
  const out = [];
  const n = steps || 20;
  for (let i = 0; i <= n; i++) {
    const a = (from + (to - from) * i / n) * Math.PI / 180;
    out.push(+(cx + Math.cos(a) * r).toFixed(2), +(cy + Math.sin(a) * r).toFixed(2));
  }
  return out;
}
const ring = (cx, cy, r, w, color) => ['s', arc(cx, cy, r, 0, 360, 24), w, color];

// 두 점을 잇는 나뭇잎. w는 가장 넓은 곳의 폭.
function leaf(x1, y1, x2, y2, w, color) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const nx = -dy / len, ny = dx / len;
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8, k = Math.sin(Math.PI * Math.pow(t, 0.8)) * w / 2;
    pts.push([x1 + dx * t + nx * k, y1 + dy * t + ny * k]);
  }
  for (let i = 7; i > 0; i--) {
    const t = i / 8, k = Math.sin(Math.PI * Math.pow(t, 0.8)) * w / 2;
    pts.push([x1 + dx * t - nx * k, y1 + dy * t - ny * k]);
  }
  return ['p', pts.flat().map((v) => +v.toFixed(2)), color];
}
const line = (d, color, w) => ['d', d, 'none', color, w || 1.6];
const fill = (d, color) => ['d', d, color, 'none', 0];
const dot = (cx, cy, r, color) => fill(`M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0Z`, color);

// --- 물건 스무 가지 ---
//
// 종류마다 모양이 셋이다. 색만 다르면 색으로 훑게 되어 찾는 맛이 없고, 생김새가 너무 다르면
// 어느 상자의 것인지 헷갈린다(원작 리뷰의 불만). 그래서 셋 다 한눈에 같은 이름으로 불리는
// 범위에서만 바꾼다. 이름이 겹치는 종류(안경과 선글라스, 공책과 책)는 함께 두지 않는다.

const KINDS = {
  book(v) {
    if (v === 2) {
      return [
        ['p', [4, 18, 32, 22, 60, 18, 60, 50, 32, 55, 4, 50], '#3f7d6b'],
        ['p', [7, 13, 20, 12, 32, 18, 32, 50, 20, 45, 7, 46], '#fff6df'],
        ['p', [57, 13, 44, 12, 32, 18, 32, 50, 44, 45, 57, 46], '#fdeec9'],
        line('M12 20 L27 23 M12 27 L27 30 M12 34 L27 37 M37 23 L52 20 M37 30 L52 27 M37 37 L52 34', '#b49a78'),
      ];
    }
    const [main, dark, band] = v ? ['#e0a72e', '#a8741a', '#fff1c4'] : ['#c4473f', '#8d2b2d', '#f6d38a'];
    return [
      ['r', 11, 7, 42, 50, 4, main],
      ['r', 15, 48, 38, 7, 2, '#fff6df'],
      fill('M11 11 a4 4 0 0 1 4-4 h4 v50 h-4 a4 4 0 0 1-4-4Z', dark),
      v ? fill('M36 16 l3.2 6.6 7.2 1-5.2 5 1.2 7.2-6.4-3.4-6.4 3.4 1.2-7.2-5.2-5 7.2-1Z', band)
        : fill('M25 15 h22 v13 h-22Z', band),
      v ? line('M27 42 H45', band, 2) : line('M29 20 H43 M31 24 H41', dark, 1.8),
    ];
  },

  mug(v) {
    const [main, dark, mark] = [['#4a90b8', '#2f6a8c', '#ffffff'], ['#f3efe6', '#c9bfae', '#d8574a'], ['#e88a4c', '#b9602b', '#fff0d2']][v];
    return [
      ['s', arc(45, 34, 10, -80, 80, 12), 6, main],
      ['p', [10, 14, 46, 14, 44, 52, 40, 57, 16, 57, 12, 52], main],
      ['e', 28, 14, 18, 6, dark],
      fill('M14 14.5 a14 4 0 0 0 28 0 a14 4 0 0 0-28 0Z', '#6b3f2a'),
      v === 0 ? line('M12 30 H45 M12.5 37 H44.5', mark, 3)
        : v === 1 ? fill('M28 47 C18 40 17 33 22 31 C25 30 27 32 28 34 C29 32 31 30 34 31 C39 33 38 40 28 47Z', mark)
          : ['d', 'M17 34 l5 6 5-6 5 6 5-6 3 3', 'none', mark, 3],
    ];
  },

  pencil(v) {
    const [main, dark] = [['#f2b632', '#cf8d17'], ['#4c9a5a', '#2f7240'], ['#8a63b8', '#654592']][v];
    return [
      ['r', 2, 25, 10, 14, 4, '#ef8f97'],
      ['r', 10, 25, 6, 14, 0, '#c9ccd2'],
      ['r', 15, 25, 32, 14, 0, main],
      ['p', [47, 25, 62, 32, 47, 39], '#f4d6a8'],
      fill('M15 34 H47 V39 H15Z', dark),
      fill('M56.5 29.4 L62 32 L56.5 34.6Z', INK),
    ];
  },

  scissors(v) {
    const main = ['#d9473f', '#3c8fa3', '#f0a93a'][v];
    return [
      ['s', [40, 40, 17, 5], 7, '#d5dbe2'],
      ['s', [24, 40, 47, 5], 7, '#eef1f5'],
      ring(17, 49, 8.5, 6, main),
      ring(47, 49, 8.5, 6, main),
      ['c', 32, 28, 3.4, '#8a919c'],
    ];
  },

  ruler(v) {
    if (v === 2) {
      return [
        ['p', [6, 8, 58, 56, 6, 56], '#8fd0c8'],
        ['d', 'M15 31 L33 48 H15Z', '#e9fbf7', '#3f8f86', 1.4],
        line('M12 56 v-4 M20 56 v-4 M28 56 v-4 M36 56 v-4 M44 56 v-4', '#2f756d'),
      ];
    }
    const [main, tick] = v ? ['#f08a9b', '#9c3a50'] : ['#f0c66b', '#8b5a1e'];
    return [
      ['r', 2, 22, 60, 19, 2, main],
      line('M8 22 v9 M14 22 v5 M20 22 v5 M26 22 v9 M32 22 v5 M38 22 v5 M44 22 v9 M50 22 v5 M56 22 v5', tick),
      dot(56, 35, 2, '#fff8e6'),
    ];
  },

  clock(v) {
    if (v === 2) {
      return [
        ['r', 13, 53, 9, 7, 2, '#7a4a2c'], ['r', 42, 53, 9, 7, 2, '#7a4a2c'],
        ['p', [32, 3, 58, 22, 58, 55, 6, 55, 6, 22], '#a8663a'],
        ['d', 'M17 34 a15 15 0 1 0 30 0 a15 15 0 1 0-30 0Z', '#fff7e2', INK, 1.4],
        line('M32 34 V24 M32 34 L39 38', INK, 2.6),
        line('M32 21.5 v2 M32 44.5 v2 M19.5 34 h2 M42.5 34 h2', '#a8663a'),
      ];
    }
    const [main, dark] = v ? ['#5b7fc4', '#3a5a99'] : ['#e5574c', '#a93730'];
    return [
      ['s', [17, 50, 11, 60], 5, dark], ['s', [47, 50, 53, 60], 5, dark],
      ['c', 16, 13, 9, '#f1c34b'], ['c', 48, 13, 9, '#f1c34b'],
      ['c', 32, 35, 24, main],
      ['d', 'M15 35 a17 17 0 1 0 34 0 a17 17 0 1 0-34 0Z', '#fff7e2', INK, 1.4],
      line(v ? 'M32 35 V25 M32 35 L24 39' : 'M32 35 V23 M32 35 L41 35', INK, 2.8),
      line('M32 20.5 v2.5 M32 47 v2.5 M17.5 35 h2.5 M44 35 h2.5', dark),
    ];
  },

  hourglass(v) {
    const [wood, dark, sand] = [['#a8663a', '#7a4524', '#f0b94a'], ['#5d6474', '#3d4352', '#e8748a'], ['#e5e0d5', '#b5ab99', '#4fa9b8']][v];
    return [
      ['s', [14, 8, 14, 56], 4, dark], ['s', [50, 8, 50, 56], 4, dark],
      ['p', [18, 10, 46, 10, 44, 22, 35, 32, 44, 42, 46, 54, 18, 54, 20, 42, 29, 32, 20, 22], '#dff2f4'],
      ['r', 8, 3, 48, 9, 3, wood], ['r', 8, 52, 48, 9, 3, wood],
      fill('M22 20 H42 L33 30.5 H31Z', sand),
      fill('M20.5 52 C22 44 28 41 32 38 C36 41 42 44 43.5 52Z', sand),
    ];
  },

  globe(v) {
    const [sea, land, stand] = [['#4b9cc9', '#7fbf5f', '#a8663a'], ['#e9d3a2', '#b9824a', '#6b4630'], ['#2f5d8a', '#e7c46a', '#b9bec8']][v];
    return [
      ['s', arc(31, 28, 26, -60, 118, 16), 5, stand],
      ['s', [32, 52, 32, 57], 6, stand],
      ['r', 16, 55, 32, 7, 3, stand],
      ['c', 29, 27, 21, sea],
      fill('M14 20 C18 12 27 9 31 11 C33 16 28 18 27 23 C22 26 17 25 14 20Z', land),
      fill('M34 23 C39 20 45 22 47 26 C46 34 41 41 36 43 C32 38 36 34 32 30Z', land),
      fill('M13 33 C17 32 22 35 22 39 C20 42 18 41 16 39Z', land),
    ];
  },

  camera(v) {
    const [main, top, lens] = [['#4b4f5c', '#c9ccd2', '#7fb6d6'], ['#d96a5b', '#f3e3cf', '#8fc7c2'], ['#8fc3b0', '#f6efe0', '#6c86b8']][v];
    return [
      ['r', 20, 9, 24, 14, 4, top],
      ['r', 10, 14, 8, 6, 2, '#e0a72e'],
      ['r', 4, 18, 56, 37, 6, main],
      fill('M4 27 H60 V31 H4Z', top),
      ['c', 32, 38, 15, '#eceff3'],
      dot(32, 38, 11.5, '#2f3340'), dot(32, 38, 7.5, lens), dot(29, 35, 2.4, '#ffffff'),
      fill('M48 21 h7 v4 h-7Z', '#fff4c9'),
    ];
  },

  plant(v) {
    const pot = [['#d4764a', '#a9532e'], ['#6c8fc0', '#48699a'], ['#f0d9a8', '#c9a867']][v];
    const base = [
      ['p', [15, 41, 49, 41, 45, 61, 19, 61], pot[0]],
      ['r', 12, 36, 40, 8, 2, pot[0]],
      fill('M15.4 44 H48.6 L48 47.5 H16Z', pot[1]),
    ];
    if (v === 1) {
      return [
        ['s', [20, 26, 20, 31, 30, 32], 8, '#5fa85a'], ['s', [45, 18, 45, 25, 34, 26], 8, '#5fa85a'],
        ['s', [32, 10, 32, 38], 15, '#6dba63'],
        line('M29 10 v4 M35 14 v4 M29 20 v4 M35 26 v4 M29 31 v3', '#e9f7d9'),
        ...base,
      ];
    }
    if (v === 2) {
      return [
        leaf(32, 38, 12, 28, 10, '#4f9b58'), leaf(32, 38, 52, 28, 10, '#4f9b58'),
        ['s', [32, 38, 32, 20], 4, '#4f9b58'],
        ['c', 32, 7, 6, '#f2788f'], ['c', 23, 13, 6, '#f2788f'], ['c', 41, 13, 6, '#f2788f'],
        ['c', 26, 22, 6, '#f2788f'], ['c', 38, 22, 6, '#f2788f'], ['c', 32, 15, 5, '#ffd45e'],
        ...base,
      ];
    }
    return [
      leaf(30, 39, 5, 22, 13, '#4f9b58'), leaf(34, 39, 59, 22, 13, '#4f9b58'),
      leaf(30, 39, 17, 5, 14, '#66b562'), leaf(34, 39, 47, 5, 14, '#66b562'),
      leaf(32, 39, 32, 2, 13, '#7cc76f'),
      ...base,
    ];
  },

  lamp(v) {
    if (v === 1) {
      return [
        ['s', [32, 32, 32, 54], 6, '#b98a4e'],
        ['e', 32, 57, 16, 5, '#8c6233'],
        ['p', [21, 5, 43, 5, 57, 35, 7, 35], '#f6d98f'],
        line('M12 25 L16 35 M27 6 L22 34 M37 6 L42 34', '#d8a94c'),
      ];
    }
    const [main, dark] = v ? ['#5aa79b', '#387a70'] : ['#e3593f', '#a83c29'];
    return [
      ['s', [22, 55, 12, 34, 34, 15], 5, dark],
      ['c', 12, 34, 4.5, '#d5dbe2'],
      ['e', 23, 57, 17, 5.5, main],
      ['p', [28, 8, 40, 3, 62, 24, 38, 37], main],
      ['s', [40, 36, 61, 25], 6, '#ffe99a'],
    ];
  },

  glasses(v) {
    const [rim, glass] = [['#6b3f2a', '#d8eef2'], ['#c4473f', '#fbeee6'], ['#3a5a99', '#e6effb']][v];
    if (v === 2) {
      return [
        ['s', [9, 25, 4, 12, 9, 9], 4, rim], ['s', [55, 25, 60, 12, 55, 9], 4, rim],
        ['r', 4, 23, 25, 21, 5, rim], ['r', 35, 23, 25, 21, 5, rim],
        ['s', [28, 30, 36, 30], 5, rim],
        fill('M8 27 h17 v13 h-17Z M39 27 h17 v13 h-17Z', glass),
        line('M12 36 l6-6 M43 36 l6-6', '#ffffff', 2.4),
      ];
    }
    return [
      ['s', [9, 25, 4, 12, 9, 9], 4, rim], ['s', [55, 25, 60, 12, 55, 9], 4, rim],
      ['c', 16, 35, 13.5, rim], ['c', 48, 35, 13.5, rim],
      ['s', [26, 32, 32, 29, 38, 32], 5, rim],
      dot(16, 35, 9.5, glass), dot(48, 35, 9.5, glass),
      line('M12 37 l6-6 M44 37 l6-6', '#ffffff', 2.4),
    ];
  },

  key(v) {
    const [main, dark] = [['#e9b43c', '#a87716'], ['#b9c0cb', '#7c8593'], ['#d18257', '#96522c']][v];
    const teeth = [['s', [50, 34, 50, 45], 7, main], ['s', [40, 34, 40, 42], 6, main]];
    if (v === 1) {
      return [...teeth, ['s', [24, 32, 58, 32], 8, main],
        ['r', 3, 18, 24, 28, 7, main], ['d', 'M8 27 h6 v10 h-6Z', '#fffaf0', dark, 1.4]];
    }
    if (v === 2) {
      return [...teeth, ['s', [24, 32, 58, 32], 8, main],
        ring(11, 23, 7, 6, main), ring(11, 41, 7, 6, main), ring(22, 32, 7, 6, main)];
    }
    return [...teeth, ['s', [24, 32, 58, 32], 8, main], ring(15, 32, 10, 8, main), line('M30 30 H54', '#fff0bd', 1.8)];
  },

  letter(v) {
    if (v === 2) {
      return [
        ['p', [5, 27, 32, 6, 59, 27, 59, 58, 5, 58], '#e8a0a8'],
        ['r', 12, 9, 40, 34, 2, '#fffaf0'],
        line('M18 17 H46 M18 23 H46 M18 29 H38', '#a9a0b4', 2),
        ['p', [5, 27, 32, 45, 59, 27, 59, 58, 5, 58], '#f4bcc0'],
        line('M6 57 L26 41 M58 57 L38 41', '#c4707c'),
      ];
    }
    const [main, dark, seal] = v ? ['#9fc6dc', '#5f8fac', '#fff4c9'] : ['#fbf0d9', '#bfa67c', '#cf4a44'];
    return [
      ['r', 4, 13, 56, 39, 3, main],
      line('M5 15 L32 36 L59 15 M5 51 L24 31 M59 51 L40 31', dark, 2),
      v ? fill('M32 29 l2.4 5 5.4.7-4 3.8 1 5.4-4.8-2.6-4.8 2.6 1-5.4-4-3.8 5.4-.7Z', seal) : dot(32, 35, 6, seal),
    ];
  },

  die(v) {
    const [top, left, right, pip] = [['#ffffff', '#e2ddd6', '#c9c1b8', INK], ['#ef6a5e', '#d14a42', '#ad3431', '#ffffff'], ['#5fb0c9', '#3f8eaa', '#2d6f8a', '#ffffff']][v];
    const e = (x, y, rx, ry) => fill(`M${x - rx} ${y} a${rx} ${ry} 0 1 0 ${rx * 2} 0 a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`, pip);
    return [
      ['p', [32, 5, 57, 18, 57, 46, 32, 60, 7, 46, 7, 18], top],
      fill('M7 18 L32 32 V60 L7 46Z', left),
      fill('M57 18 L32 32 V60 L57 46Z', right),
      line('M7 18 L32 32 L57 18 M32 32 V60', INK, 1.2),
      ...(v === 1 ? [e(23, 18, 4, 2.5), e(41, 18, 4, 2.5)] : v === 2 ? [e(20, 18, 3.6, 2.3), e(32, 18, 3.6, 2.3), e(44, 18, 3.6, 2.3)] : [e(32, 18, 5, 3)]),
      e(14, 31, 2.5, 3.4), e(25, 46, 2.5, 3.4), e(19.5, 38.5, 2.5, 3.4),
      e(39, 45, 2.5, 3.4), e(50, 32, 2.5, 3.4),
    ];
  },

  calculator(v) {
    const [main, dark, keys, accent] = [['#5d6474', '#3d4352', '#eceff3', '#f0a93a'], ['#f4a6b0', '#cc6f7e', '#fff7f2', '#7d5ba6'], ['#f2efe4', '#bdb49f', '#8fa5b8', '#e5574c']][v];
    const cells = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) cells.push(fill(`M${17 + c * 11} ${26 + r * 8.4} h8 v5.6 h-8Z`, c === 2 ? accent : keys));
    return [
      ['r', 11, 2, 42, 60, 6, main],
      ['d', 'M16.5 8 h31 v12 h-31Z', '#cfe5c4', dark, 1.4],
      line('M41 11 v6 M36.5 11 v6', '#4d6b48', 2),
      ...cells,
    ];
  },

  frame(v) {
    if (v === 1) {
      return [
        ['e', 32, 32, 25, 29, '#e0a72e'],
        ['d', 'M14 32 a18 22 0 1 0 36 0 a18 22 0 1 0-36 0Z', '#cfe3ea', INK, 1.4],
        dot(32, 28, 7, '#f3cba4'),
        fill('M20 47 C21 38 27 36 32 36 C37 36 43 38 44 47 C38 54 26 54 20 47Z', '#7d5ba6'),
        fill('M24.5 27 C24 18 40 18 39.5 27 C36 23 29 23 24.5 27Z', '#6b3f2a'),
      ];
    }
    const [wood, sky, hill, extra] = v ? ['#f6f1e6', '#fbd9a5', '#e2836a', '#fff3cf'] : ['#8c5a34', '#bfe3ee', '#79b364', '#ffd45e'];
    return [
      ['r', 5, 9, 54, 46, 2, wood],
      ['d', 'M12 16 H52 V48 H12Z', sky, INK, 1.4],
      dot(42, 25, 4.5, extra),
      fill('M12.7 47.3 V38 L24 26 L33 37 L39 32 L51.3 43 V47.3Z', hill),
    ];
  },

  magnifier(v) {
    const [rim, handle] = [['#c9ccd2', '#8c4a2f'], ['#e9b43c', '#3d4352'], ['#d96a5b', '#f0c66b']][v];
    return [
      ['s', [40, 40, 57, 57], 10, handle],
      ['c', 25, 25, 22, rim],
      dot(25, 25, 16.5, '#d5edf2'),
      line('M15 24 a10 10 0 0 1 9-9', '#ffffff', 3.4),
    ];
  },

  headphones(v) {
    const [band, cup, pad] = [['#3d4352', '#e5574c', '#2b2f3a'], ['#f4f0e6', '#8fc3b0', '#c9bfae'], ['#7d5ba6', '#f0c66b', '#543a78']][v];
    return [
      ['s', arc(32, 33, 23, 180, 360, 18), 7, band],
      ['r', 13, 31, 9, 25, 4, pad], ['r', 42, 31, 9, 25, 4, pad],
      ['r', 3, 30, 14, 27, 6, cup], ['r', 47, 30, 14, 27, 6, cup],
      line('M8 37 v12 M56 37 v12', '#ffffff', 2),
    ];
  },

  candle(v) {
    const wax = ['#fff6e2', '#e8748a', '#8fc3b0'][v];
    const flame = (x, y) => [['p', [x, y - 13, x + 5, y - 5, x + 4, y + 1, x, y + 3, x - 4, y + 1, x - 5, y - 5], '#f7a531'], fill(`M${x} ${y - 6} l2.4 5 -2.4 2.6 -2.4 -2.6Z`, '#fff0a8')];
    if (v === 1) {
      return [
        ['r', 11, 26, 19, 32, 3, wax], ['r', 33, 34, 19, 24, 3, '#f3a0ad'],
        ...flame(20, 19), ...flame(42, 27),
        ['e', 32, 58, 27, 5, '#d5dbe2'],
      ];
    }
    return [
      ['s', arc(51, 50, 7, -90, 120, 10), 5, v ? '#b9c0cb' : '#e0a72e'],
      ['r', 21, 21, 20, 33, 3, wax],
      ...flame(31, 14),
      fill('M21 24 h20 v5 q-3 7-6 0 q-4 10-8 1 q-3 5-6-1Z', v ? '#c2e6d8' : '#ffe6b0'),
      ['e', 31, 54, 24, 7, v ? '#b9c0cb' : '#e0a72e'],
      ['r', 20, 46, 22, 8, 3, v ? '#98a1ae' : '#c08a1f'],
    ];
  },
};

const NAMES = Object.keys(KINDS);
const VARIANTS = 3;

// 같은 칸을 꽉 채워 그렸으므로 화면에서의 크기는 여기서 맞춘다. 가는 물건은 손가락으로 누르기
// 어려워 조금 키운다.
const SCALE = {
  pencil: 1.12, key: 1, glasses: 1.08, scissors: 1.08, ruler: 1.12, die: 0.86, candle: 0.98,
  globe: 1.1, lamp: 1.1, camera: 1.02, headphones: 1.02,
};
// 기울이는 폭(도). 서 있는 물건을 눕히면 알아보기 어렵고, 납작한 물건은 어디로 누워도 된다.
const TILT = {
  book: 40, pencil: 180, scissors: 180, ruler: 180, glasses: 30, key: 180, letter: 40, calculator: 40,
  magnifier: 90, frame: 20, headphones: 25, camera: 18, die: 14,
};

// --- SVG ---

const points = (list) => {
  let out = '';
  for (let i = 0; i < list.length; i += 2) out += `${list[i]},${list[i + 1]} `;
  return out.trim();
};

function shape(part, attrs, fat) {
  const [type] = part;
  if (type === 'r') return `<rect x="${part[1]}" y="${part[2]}" width="${part[3]}" height="${part[4]}" rx="${part[5]}"${attrs(part[6])}/>`;
  if (type === 'c') return `<circle cx="${part[1]}" cy="${part[2]}" r="${part[3]}"${attrs(part[4])}/>`;
  if (type === 'e') return `<ellipse cx="${part[1]}" cy="${part[2]}" rx="${part[3]}" ry="${part[4]}"${attrs(part[5])}/>`;
  if (type === 'p') return `<polygon points="${points(part[1])}"${attrs(part[2])}/>`;
  if (type === 's') return `<polyline points="${points(part[1])}" fill="none" stroke="${fat ? INK : part[3]}" stroke-width="${part[2] + (fat || 0)}"/>`;
  return `<path d="${part[1]}" fill="${part[2]}" stroke="${part[3]}" stroke-width="${part[4]}"/>`;
}

// 겉테두리를 먼저 한 번에 깔고 그 위에 색을 얹는다. 물건이 겹겹이 쌓이는 판이라 테두리가
// 없으면 어디서 어디까지가 한 물건인지 읽히지 않는다. 그림자는 두지 않는다 — 물건 백여 개에
// 필터를 걸면 폰에서 확대할 때 버벅인다.
function markup(kind, variant) {
  const parts = KINDS[kind](variant);
  let under = '';
  let over = '';
  for (const part of parts) {
    if (part[0] !== 'd') under += shape(part, () => ` fill="${INK}" stroke="${INK}" stroke-width="4.4"`, 4.4);
    if (part[0] === 's') over += shape(part, null, 1.2);
    over += shape(part, (color) => ` fill="${color}" stroke="${INK}" stroke-width="1.2"`, 0);
  }
  return `<g stroke-linejoin="round" stroke-linecap="round">${under}${over}</g>`;
}

const symbolId = (kind, variant) => `rs-${kind}-${variant}`;

function symbols() {
  let out = '';
  for (const kind of NAMES) {
    for (let v = 0; v < VARIANTS; v++) {
      out += `<symbol id="${symbolId(kind, v)}" viewBox="-3 -3 70 70" overflow="visible">${markup(kind, v)}</symbol>`;
    }
  }
  return out;
}

// --- 윤곽 ---

function near(px, py, list, reach) {
  for (let i = 0; i + 3 < list.length; i += 2) {
    const ax = list[i], ay = list[i + 1];
    const dx = list[i + 2] - ax, dy = list[i + 3] - ay;
    const len = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len));
    if (Math.hypot(px - ax - dx * t, py - ay - dy * t) <= reach) return true;
  }
  return false;
}

function within(px, py, list) {
  let inside = false;
  for (let i = 0, j = list.length - 2; i < list.length; j = i, i += 2) {
    const yi = list[i + 1], yj = list[j + 1];
    if ((yi > py) !== (yj > py) && px < (list[j] - list[i]) * (py - yi) / (yj - yi) + list[i]) inside = !inside;
  }
  return inside;
}

function solidAt(parts, x, y) {
  for (const part of parts) {
    const [type, a, b, c, d] = part;
    if (type === 'r' && x >= a && x <= a + c && y >= b && y <= b + d) return true;
    if (type === 'c' && Math.hypot(x - a, y - b) <= c) return true;
    if (type === 'e' && ((x - a) / c) ** 2 + ((y - b) / d) ** 2 <= 1) return true;
    if (type === 'p' && within(x, y, a)) return true;
    if (type === 's' && near(x, y, a, b / 2)) return true;
  }
  return false;
}

// 윤곽을 격자로 한 번만 떠 둔다. 판 하나를 만드는 데 점을 수십만 번 물어보므로 도형 계산을
// 매번 하면 느리다.
const GRID = 32;
const STEP = SIZE / GRID;
const cache = new Map();

function mask(kind, variant) {
  const id = symbolId(kind, variant);
  if (cache.has(id)) return cache.get(id);
  const parts = KINDS[kind](variant);
  const bits = new Uint8Array(GRID * GRID);
  const spots = [];
  for (let r = 0; r < GRID; r++) {
    for (let c = 0; c < GRID; c++) {
      const x = (c + 0.5) * STEP, y = (r + 0.5) * STEP;
      if (!solidAt(parts, x, y)) continue;
      bits[r * GRID + c] = 1;
      // 덮인 넓이를 재는 점은 격자를 절반만 쓴다. 물건 하나에 백 점 안팎이면 한 점이 1%다.
      if ((r + c) % 2 === 0) spots.push(x, y);
    }
  }
  const out = { bits, spots };
  cache.set(id, out);
  return out;
}

function solid(kind, variant, x, y) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return false;
  return mask(kind, variant).bits[Math.floor(y / STEP) * GRID + Math.floor(x / STEP)] === 1;
}

const api = { SIZE, GRID, NAMES, VARIANTS, SCALE, TILT, KINDS, markup, symbolId, symbols, mask, solid };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RoomArt = api;

})(typeof window !== 'undefined' ? window : globalThis);
