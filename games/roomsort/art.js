'use strict';

// 물건 그림.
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
// 모서리를 두 번 깎아 둥글린 다각형.
function smooth(list) {
  let pts = list;
  for (let k = 0; k < 2; k++) {
    const out = [];
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length;
      out.push(pts[i] * 0.75 + pts[j] * 0.25, pts[i + 1] * 0.75 + pts[j + 1] * 0.25,
        pts[i] * 0.25 + pts[j] * 0.75, pts[i + 1] * 0.25 + pts[j + 1] * 0.75);
    }
    pts = out;
  }
  return pts.map((v) => +v.toFixed(2));
}
const line = (d, color, w) => ['d', d, 'none', color, w || 1.6];
const fill = (d, color) => ['d', d, color, 'none', 0];
const dot = (cx, cy, r, color) => fill(`M${cx - r} ${cy} a${r} ${r} 0 1 0 ${r * 2} 0 a${r} ${r} 0 1 0 ${-r * 2} 0Z`, color);

// --- 물건 마흔 가지 ---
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

  teddy(v) {
    const [main, limb, soft, bow] = [['#b9804c', '#a06a3a', '#f3dcb6', '#d8574a'], ['#fbf6ec', '#454a59', '#ffffff', '#4b9cc9'], ['#f0a6b4', '#de8b9d', '#fff0ec', '#7d5ba6']][v];
    return [
      ['c', 17, 11, 7, limb], ['c', 47, 11, 7, limb],
      ['e', 12, 43, 6, 9, limb], ['e', 52, 43, 6, 9, limb],
      ['e', 32, 46, 17, 14, main],
      ['c', 20, 56, 6.5, limb], ['c', 44, 56, 6.5, limb],
      dot(32, 49, 7.5, soft),
      ['c', 32, 22, 18, main],
      ...(v === 1 ? [dot(24, 21, 5, limb), dot(40, 21, 5, limb), dot(24.5, 20.5, 1.8, '#ffffff'), dot(39.5, 20.5, 1.8, '#ffffff')]
        : [dot(24.5, 20, 2.3, INK), dot(39.5, 20, 2.3, INK)]),
      dot(32, 29, 6.5, soft), fill('M28.6 26 h6.8 l-3.4 4Z', INK),
      fill('M32 41 L22 36 V46Z M32 41 L42 36 V46Z', bow), dot(32, 41, 2.6, bow),
    ];
  },

  car(v) {
    const [main, dark] = [['#e5574c', '#a93730'], ['#5fa9c9', '#357a99'], ['#f0b93f', '#bd8420']][v];
    const cabin = v === 2 ? ['p', [32, 30, 32, 13, 47, 13, 57, 30], main] : v ? ['p', [12, 32, 17, 17, 26, 11, 40, 11, 49, 18, 54, 32], main] : ['p', [14, 30, 22, 14, 43, 14, 52, 30], main];
    const glass = v === 2 ? 'M36 28 V17 H45 L51.5 28Z' : v ? 'M18 28 L22 18 L30 15 V28Z M34 28 V15 L42 16.5 L48 28Z' : 'M20 28 L25 18 H31 V28Z M35 28 V18 H41 L47 28Z';
    return [
      cabin,
      ['r', 3, 28, 58, 20, 6, main],
      ...(v === 2 ? [fill('M7 32 H29 V41 H7Z', dark), line('M14 32 v9 M21 32 v9', main, 1.6)] : [line('M33 32 V45', dark, 1.6)]),
      fill(glass, '#d5edf2'),
      fill('M55 33 h5 v6 h-5Z', '#fff4c9'), fill('M4 33 h4 v6 h-4Z', dark),
      ['c', 17, 48, 9.5, '#4b4f5c'], ['c', 47, 48, 9.5, '#4b4f5c'],
      dot(17, 48, 4.4, '#d5dbe2'), dot(47, 48, 4.4, '#d5dbe2'),
    ];
  },

  ball(v) {
    if (v === 1) {
      return [['c', 32, 32, 27, '#ec8a3e'], line('M32 5.5 V58.5 M5.5 32 H58.5 M13 13.5 Q27 32 13 50.5 M51 13.5 Q37 32 51 50.5', '#7a3f1c', 2)];
    }
    if (v === 2) {
      return [['c', 32, 32, 27, '#fff6e2'],
        fill('M32 5.6 C21 16 21 48 32 58.4 C43 48 43 16 32 5.6Z', '#e5574c'),
        fill('M17 10.5 C2 22 2 42 17 53.5 C11 40 11 24 17 10.5Z', '#4b9cc9'),
        fill('M47 10.5 C62 22 62 42 47 53.5 C53 40 53 24 47 10.5Z', '#f0b93f')];
    }
    return [['c', 32, 32, 27, '#ffffff'],
      fill('M32 22 L41.5 29 L38 40 H26 L22.5 29Z', '#3d4352'),
      fill('M25 6.4 H39 L32 12.5Z M6 26 L13.5 29 L10 41 L7.4 40Z M58 26 L50.5 29 L54 41 L56.6 40Z M17 54 L21 47 L28 51 L28 58.2Z M47 54 L43 47 L36 51 L36 58.2Z', '#3d4352'),
      line('M32 22 V12 M41.5 29 L51 29 M38 40 L43 47 M26 40 L21 47 M22.5 29 L13 29', '#3d4352', 1.6)];
  },

  duck(v) {
    const [body, head, wing] = [['#f7cf46', '#f7cf46', '#e0aa25'], ['#c49a6c', '#3f8e62', '#9c7247'], ['#fbf8f0', '#fbf8f0', '#d9d2c4']][v];
    return [
      ['p', [46, 36, 61, 22, 60, 44, 50, 52], body],
      ['e', 34, 43, 25, 16, body],
      ['e', 7, 24, 6.5, 4.5, '#f08a3c'],
      ['c', 22, 21, 14.5, head],
      ...(v === 1 ? [line('M12.5 32 Q22 37 32 31', '#ffffff', 3.4)] : []),
      ...(v === 2 ? [['p', [10, 11, 14, 2, 31, 2, 34, 11], '#4b7fb8'], line('M14 8 H30', '#ffffff', 2)] : []),
      dot(17, 19, 2.7, INK), dot(16.2, 18.2, 0.9, '#ffffff'),
      fill('M28 40 C36 34 48 36 51 42 C47 52 33 53 28 40Z', wing),
    ];
  },

  robot(v) {
    const [main, dark, light] = [['#9fb2c4', '#62778c', '#f0a93a'], ['#e5695c', '#a8403a', '#ffe58a'], ['#8fc9b4', '#4f8f7b', '#f4a6b0']][v];
    return [
      ['s', [32, 12, 32, 5], 3.4, dark], ['c', 32, 5, 4, light],
      ['s', [13, 38, 6, 49], 6.5, dark], ['s', [51, 38, 58, 49], 6.5, dark],
      ['r', 18, 51, 10, 11, 2, dark], ['r', 36, 51, 10, 11, 2, dark],
      ['r', 13, 32, 38, 21, 4, main],
      v === 2 ? ['e', 32, 21, 19, 12.5, main] : ['r', 14, 10, 36, 22, 5, main],
      ...(v === 1 ? [fill('M19 16 H45 V24 H19Z', '#3d4352'), dot(26, 20, 2.4, light), dot(38, 20, 2.4, light)]
        : [dot(24, 20, 4.6, '#ffffff'), dot(40, 20, 4.6, '#ffffff'), dot(24, 20, 2.2, INK), dot(40, 20, 2.2, INK)]),
      line('M27 28 H37', dark, 2),
      fill('M20 37 H44 V48 H20Z', dark), dot(26, 42.5, 2.8, light), dot(33, 42.5, 2.8, '#ffffff'), line('M39 39.5 v6', light, 2),
    ];
  },

  umbrella(v) {
    const [main, other, handle] = [['#e5574c', '#fff1dc', '#8c5a34'], ['#4b8fc0', '#bfe3ee', '#3d4352'], ['#8a63b8', '#f0c66b', '#a8663a']][v];
    return [
      ['s', [32, 10, 32, 2], 4, handle],
      ['s', [32, 30, 32, 54, 30, 59, 25, 61, 20, 58, 19, 54], 4.6, handle],
      ['p', [...arc(32, 35, 29, 180, 360, 20), 52, 31, 42, 36, 32, 31, 22, 36, 12, 31], main],
      ...(v === 1 ? [dot(16, 24, 3, other), dot(27, 14, 3, other), dot(32, 25, 3, other), dot(41, 15, 3, other), dot(49, 25, 3, other)]
        : [fill('M32 6.6 C24 14 21 26 22 34.6 L32 30 L42 34.6 C43 26 40 14 32 6.6Z', other)]),
    ];
  },

  hat(v) {
    if (v === 1) {
      return [
        ['e', 49, 43, 14, 6, '#2f5d8a'],
        ['p', [...arc(27, 42, 24, 180, 360, 18), 51, 47, 3, 47], '#4b8fc0'],
        line('M27 19 C20 26 18 36 18 46 M27 19 C34 26 36 36 36 46', '#2f5d8a', 1.6),
        ['c', 27, 17, 3.6, '#f0c66b'],
      ];
    }
    if (v === 2) {
      return [['e', 32, 51, 29, 8, '#4a4458'], ['p', [14, 7, 50, 7, 46, 50, 18, 50], '#5a536b'], fill('M17 38 L47 38 L46 46.5 H18Z', '#d8574a')];
    }
    return [
      ['e', 32, 45, 30, 12, '#f0cf86'],
      ['p', [14, 44, 17, 24, 24, 15, 40, 15, 47, 24, 50, 44, 41, 47, 23, 47], '#f6dea2'],
      fill('M15 36 L49 36 L50 43.6 L41 46.4 H23 L14.2 43.6Z', '#d8574a'),
      line('M7 45 Q10 41 13 40 M57 45 Q54 41 51 40 M24 22 V33 M32 18 V33 M40 22 V33', '#cda352', 1.5),
    ];
  },

  sock(v) {
    const [main, tip, mark] = [['#e5695c', '#fff1dc', '#fff1dc'], ['#5b8fc4', '#f0c66b', '#ffffff'], ['#79b364', '#f4a6b0', '#fff4c9']][v];
    return [
      ['p', [19, 8, 43, 8, 43, 33, 55, 41, 60, 48, 59, 55, 53, 60, 44, 60, 22, 46, 19, 39], main],
      fill('M50 38 L55 41 L60 48 L59 55 L53 60 L47 60 Q42 48 50 38Z', tip),
      fill('M19 34 Q29 36 28 49.5 L22 46 L19 39Z', tip),
      v === 1 ? [dot(26, 20, 2.6, mark), dot(36, 24, 2.6, mark), dot(28, 29, 2.6, mark), dot(38, 40, 2.6, mark)]
        : v === 2 ? [line('M20 20 l5 5 6-5 6 5 5-4 M20 28 l5 5 6-5 6 5 5-4', mark, 2.4)]
          : [line('M20 19 H42 M20 26 H42 M31 33 H42', mark, 3.4)],
      ['r', 16, 3, 30, 10, 3, tip],
    ].flatMap((part) => (Array.isArray(part[0]) ? part : [part]));
  },

  shoe(v) {
    if (v === 2) {
      return [
        ['r', 4, 47, 15, 12, 2, '#4a3024'],
        ['p', [5, 24, 15, 20, 27, 31, 44, 32, 57, 39, 61, 47, 60, 52, 5, 52], '#8c5a34'],
        ['r', 16, 49, 45, 6, 2, '#4a3024'],
        fill('M9 25 L15 22.5 L25 32 L10 32Z', '#5e3a22'),
        fill('M36 36 l-7-4 v8Z M36 36 l7-4 v8Z', '#e9b43c'),
      ];
    }
    const [main, dark] = v ? ['#4aa39a', '#2f756d'] : ['#e5574c', '#a93730'];
    return [
      ['p', v ? [9, 7, 31, 7, 33, 26, 47, 34, 58, 40, 61, 50, 7, 50] : [5, 25, 13, 21, 20, 25, 30, 22, 47, 34, 58, 40, 61, 50, 5, 50], main],
      fill(v ? 'M46 34 L58 40 L61 49 L44 49 Q42 40 46 34Z' : 'M46 34 L58 40 L61 49 L44 49 Q42 40 46 34Z', '#fff6e2'),
      line(v ? 'M23 13 h8 M23 19 h9 M24 25 h10 M29 31 l9-1' : 'M25 29 l8-4 M30 34 l8-4 M35 39 l7-4', '#ffffff', 2.8),
      line(v ? 'M12 40 Q22 30 30 41' : 'M9 42 Q20 32 28 43', dark, 3),
      ['r', 3, 47, 59, 10, 4, '#fbf6ec'],
      line('M7 52.5 H58', dark, 1.6),
    ];
  },

  backpack(v) {
    const [main, dark, zip] = [['#4b8fc0', '#2f6590', '#f0c66b'], ['#e88a4c', '#b05c24', '#fff1dc'], ['#8a6fc0', '#5f4896', '#f4a6b0']][v];
    return [
      ['s', arc(32, 12, 8, 180, 360, 10), 5, dark],
      ['r', 3, 34, 12, 20, 4, dark], ['r', 49, 34, 12, 20, 4, dark],
      ['r', 9, 10, 46, 51, 13, main],
      line('M14 27 Q32 34 50 27', dark, 2.2), dot(32, 30.5, 2.6, zip),
      ['d', 'M17 40 a3 3 0 0 1 3-3 h24 a3 3 0 0 1 3 3 v12 a4 4 0 0 1-4 4 h-22 a4 4 0 0 1-4-4Z', dark, INK, 1.2],
      line('M21 42 H43', zip, 2.2),
      v === 1 ? fill('M32 13.5 l2.4 4.8 5.3.7-3.9 3.7 1 5.2-4.8-2.5-4.8 2.5 1-5.2-3.9-3.7 5.3-.7Z', zip) : v === 2 ? dot(32, 20, 4, zip) : line('M24 20 H40', zip, 3),
    ];
  },

  gift(v) {
    const [main, lid, bow] = [['#e5574c', '#ef7669', '#f7cf5e'], ['#5b8fc4', '#7aabd8', '#ffffff'], ['#8fcdb6', '#abdfca', '#ee7f95']][v];
    return [
      ['p', [31, 17, 20, 3, 11, 5, 11, 13, 20, 17], bow], ['p', [33, 17, 44, 3, 53, 5, 53, 13, 44, 17], bow],
      ['r', 9, 26, 46, 34, 3, main],
      ...(v === 2 ? [dot(17, 37, 2.2, '#ffffff'), dot(20, 50, 2.2, '#ffffff'), dot(47, 37, 2.2, '#ffffff'), dot(44, 50, 2.2, '#ffffff')] : v ? [line('M12 40 H52 M12 50 H52', lid, 2.6)] : []),
      ['r', 5, 16, 54, 13, 3, lid],
      fill('M27 17 h10 v42.4 h-10Z', bow),
      ['c', 32, 15, 4.6, bow],
    ];
  },

  teapot(v) {
    const [main, dark, mark] = [['#fbf6ec', '#8fa5b8', '#e8748a'], ['#5b8fc4', '#345f92', '#ffffff'], ['#e07a4a', '#4b4f5c', '#fff1dc']][v];
    return [
      v === 2 ? ['s', arc(32, 24, 17, 185, 355, 14), 5, dark] : ['s', arc(13, 37, 10, 90, 270, 10), 5, main],
      ['s', [46, 47, 54, 41, 56, 31, 60, 24], 7, main],
      ['r', 20, 53, 24, 7, 2, v === 2 ? dark : main],
      ['e', 32, 40, 22, 17, main],
      ['e', 32, 24, 13, 5, v === 2 ? dark : main], ['c', 32, 17, 4, v === 2 ? dark : mark],
      ...(v === 1 ? [line('M12 37 H52 M12.5 44 H51', mark, 2.6)]
        : v === 2 ? [line('M17 38 Q19 32 24 30', mark, 3.4)]
          : [dot(26, 38, 3.4, mark), dot(34, 38, 3.4, mark), dot(27.5, 45, 3.4, mark), dot(33.5, 45, 3.4, mark), dot(30, 41, 2.8, '#f7cf5e')]),
    ];
  },

  cupcake(v) {
    const [cream, cup, dark] = [['#f7b3c2', '#f0c66b', '#c98f34'], ['#8a5a3c', '#8fc9d6', '#4f94a6'], ['#bfe6d2', '#e88a8a', '#b85560']][v];
    return [
      v === 2 ? ['s', [32, 12, 32, 3], 4.4, '#f7cf5e'] : ['c', 32, 8, 6, v ? '#fff1dc' : '#d8363f'],
      ['p', [12, 37, 52, 37, 46, 61, 18, 61], cup],
      line('M21 41 L24 58 M32 41 V58 M43 41 L40 58', dark, 2.2),
      ['e', 32, 34, 23, 8, cream], ['e', 32, 25, 17, 7.5, cream], ['e', 32, 16.5, 10.5, 6.5, cream],
      ...(v === 1 ? [line('M22 25 l3 2 M37 24 l3-2 M29 17 l3 1 M18 34 l3-1 M31 34 l3 1 M44 34 l2-2', '#f7cf5e', 2.4)] : [line('M20 22.5 Q24 19.5 29 20 M15 31 Q19 28.6 24 28.6', '#ffffff', 2.4)]),
    ];
  },

  apple(v) {
    const skin = ['#dd4a42', '#8dbf4e', '#dd4a42'][v];
    const body = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, t = Math.min(a, Math.PI * 2 - a);
      const dip = 7 * Math.exp(-((t / 0.45) ** 2)) - 3 * Math.exp(-(((Math.PI - t) / 0.4) ** 2));
      body.push(+(32 + Math.sin(a) * 25 * (1 - 0.12 * (1 - Math.cos(a)) / 2)).toFixed(2), +(38 - Math.cos(a) * 23 + dip).toFixed(2));
    }
    return [
      ['s', [32, 24, 34, 8], 4.4, '#7a4a2c'],
      leaf(35, 15, 53, 6, 11, '#66b562'),
      ['p', body, skin],
      ...(v === 2 ? [
        fill('M32 26 C24 19 12 24 12 38 C12 50 22 57 32 55 C42 57 52 50 52 38 C52 24 40 19 32 26Z', '#fff3d2'),
        line('M32 28 V53', '#e3cf9c', 1.8), fill('M28 36 q-4 4 0 9 q3-4 0-9Z M36 36 q4 4 0 9 q-3-4 0-9Z', '#7a4a2c'),
      ] : [line('M14 36 Q15 27 22 25', '#ffffff', 3.4)]),
    ];
  },

  donut(v) {
    const [icing, bits] = [['#f29bb0', ['#ffffff', '#f7cf5e', '#5fa9c9']], ['#6b3f2a', ['#fff1dc', '#fff1dc', '#fff1dc']], ['#a9dcc8', ['#e5574c', '#ffffff', '#8a63b8']]][v];
    const marks = v === 1 ? [line('M10 26 L22 16 M9 36 L20 28 M14 46 L24 41 M42 15 L54 24 M44 27 L56 34 M40 42 L50 48 M27 45 L33 56', bits[0], 2.6)]
      : [['M18 17 l4 2', 0], ['M31 11 l3 3', 1], ['M46 17 l-3 3', 2], ['M53 30 l-4 1', 0], ['M49 44 l-3-3', 1], ['M34 50 l-1-4', 2], ['M19 47 l3-3', 0], ['M11 34 l4 1', 1], ['M22 27 l-3-1', 2], ['M43 30 l0 4', 1]].map(([d, i]) => line(d, bits[i], 2.8));
    return [
      ring(32, 32, 17.5, 21, '#dba45f'),
      ['d', 'M14.5 31 a17.5 17.5 0 1 0 35 0 a17.5 17.5 0 1 0-35 0', 'none', icing, 16],
      ...marks,
    ];
  },

  rocket(v) {
    const [main, trim, glass] = [['#f3efe6', '#e5574c', '#8fcbe0'], ['#5b7fc4', '#f0b93f', '#e6f4fb'], ['#e8748a', '#6b5a9c', '#fff1dc']][v];
    return [
      ['p', [25, 51, 39, 51, 36, 58, 32, 63, 28, 58], '#f7a531'],
      ['p', [20, 34, 7, 48, 8, 57, 21, 51], trim], ['p', [44, 34, 57, 48, 56, 57, 43, 51], trim],
      ['p', [32, 1, 39, 9, 44, 20, 46, 34, 43, 53, 21, 53, 18, 34, 20, 20, 25, 9], main],
      fill('M32 1.8 L38.7 9.4 L42.4 17 H21.6 L25.3 9.4Z', trim),
      ['d', 'M25 29 a7 7 0 1 0 14 0 a7 7 0 1 0-14 0Z', glass, INK, 1.6],
      line('M21 44 H43', trim, 3.4), fill('M30 51 h4 v-5 h-4Z', trim),
    ];
  },

  drum(v) {
    const [main, trim, cord] = [['#e5574c', '#f0c66b', '#fff1dc'], ['#4b8fc0', '#eceff3', '#f7cf5e'], ['#6fae7a', '#8c5a34', '#fff1dc']][v];
    return [
      ['e', 32, 52, 26, 9, trim],
      ['r', 6, 24, 52, 27, 0, main],
      line('M7 30 L15 50 L24 33 L32 52 L40 33 L49 50 L57 30', cord, 2.4),
      ['e', 32, 24, 26, 9.5, trim],
      ['d', 'M10 23.4 a22 6.6 0 1 0 44 0 a22 6.6 0 1 0-44 0Z', '#fffaf0', INK, 1],
      ['s', [10, 4, 30, 21], 4, '#c98f55'], ['s', [55, 5, 36, 22], 4, '#c98f55'],
      ['c', 31, 22, 3.4, '#e0ac72'], ['c', 36, 23, 3.4, '#e0ac72'],
    ];
  },

  gamepad(v) {
    const [main, dark, pads] = [['#4b4f5c', '#2b2f3a', ['#e5574c', '#f0c66b', '#6dba63', '#5fa9c9']], ['#eceff3', '#8f98a8', ['#e5574c', '#e5574c']], ['#a58bd0', '#6b5297', ['#ffffff', '#f7cf5e', '#ffffff', '#f7cf5e']]][v];
    const cross = (x, y) => fill(`M${x - 2.5} ${y - 7} h5 v4.5 h4.5 v5 h-4.5 v4.5 h-5 v-4.5 h-4.5 v-5 h4.5Z`, dark);
    if (v === 1) {
      return [['r', 2, 17, 60, 31, 6, main], fill('M3 25 H61 V29 H3Z', '#c9ccd2'), cross(16, 38), dot(43, 38, 4.6, pads[0]), dot(54, 38, 4.6, pads[1]), line('M27 39 h3 M33 39 h3', dark, 2.8)];
    }
    return [
      ['p', smooth([10, 13, 54, 13, 60, 28, 65, 50, 54, 58, 44, 42, 20, 42, 10, 58, -1, 50, 4, 28]), main],
      cross(17, 27),
      dot(46, 21, 2.7, pads[0]), dot(52, 27, 2.7, pads[1]), dot(46, 33, 2.7, pads[2]), dot(40, 27, 2.7, pads[3]),
      dot(25, 36, 4, dark), dot(39, 37, 4, dark), line('M28 22 h7', dark, 2.4),
    ];
  },

  bulb(v) {
    const [glass, glow, wire] = [['#ffe58a', '#fff7d2', '#c9862a'], ['#d8eef5', '#ffffff', '#7f8b9c'], ['#f7b07a', '#ffe3c4', '#a8542a']][v];
    return [
      ['e', 32, 58.5, 7, 4, '#5d6474'],
      ['p', [...arc(32, 24, 21, 128, 412, 24), 41, 48, 23, 48], glass],
      line('M17 24 a15 15 0 0 1 10-13', glow, 4),
      line(v === 1 ? 'M28 46 V32 L25 25 L30 29 L32 24 L34 29 L39 25 L36 32 V46' : 'M28 46 V33 a4 4 0 1 1 4-4 a4 4 0 1 1 4 4 V46', wire, 2),
      ['r', 22, 45, 20, 13, 3, '#b9c0cb'],
      line('M23 49.5 H41 M23 53.8 H41', '#7c8593', 1.8),
    ];
  },

  palette(v) {
    const [wood, hole] = [['#d9a566', '#8c5a34'], ['#f6efe0', '#b9ab92'], ['#a8663a', '#5e3820']][v];
    return [
      ['p', smooth([32, 4, 48, 7, 60, 18, 63, 32, 58, 44, 48, 45, 40, 44, 40, 52, 39, 60, 28, 61, 14, 56, 5, 45, 1, 31, 6, 16, 17, 7]), wood],
      dot(28, 47, 5, hole),
      dot(14, 34, 5, '#4b9cc9'), dot(19, 21, 5, '#e5574c'), dot(32, 15.5, 5, '#f7cf46'), dot(45, 20, 5, '#6dba63'), dot(51, 33, 5, v === 1 ? '#f29bb0' : '#8a63b8'),
      ...(v === 2 ? [] : [line('M12 32 q2-2 4-1 M17 19 q2-2 4-1 M30 13.5 q2-2 4-1 M43 18 q2-2 4-1', '#ffffff', 1.6)]),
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
  teddy: 1.08, robot: 1.06, rocket: 1.08, umbrella: 1.08, shoe: 1.04, ball: 0.9, donut: 0.94, apple: 0.9, gift: 0.96,
};
// 기울이는 폭(도). 서 있는 물건을 눕히면 알아보기 어렵고, 납작한 물건은 어디로 누워도 된다.
const TILT = {
  book: 40, pencil: 180, scissors: 180, ruler: 180, glasses: 30, key: 180, letter: 40, calculator: 40,
  magnifier: 90, frame: 20, headphones: 25, camera: 18, die: 14,
  ball: 180, donut: 180, palette: 180, sock: 90, gamepad: 40, bulb: 60, rocket: 50, umbrella: 35, shoe: 20, hat: 20, apple: 20, teddy: 20,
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
