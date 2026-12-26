'use strict';

// 방의 배경 넷(서재, 아이 방, 다락방, 거실). 새 판마다 다음 방으로 바뀐다(main.js).
//
// 물건보다 옅고 탁하게 둔다. 치우기 전에는 거의 가려지고, 다 치운 뒤에 드러나는 그림이라
// 물건과 같은 세기로 그리면 무엇이 집을 수 있는 것인지 헷갈린다. 테두리도 물건의 진한 색을
// 쓰지 않는다. 어두운 테마에서는 색을 따로 두지 않고 위에 어두운 막을 한 겹 덮는다(.dusk).
(function (root) {

// 벽과 바닥이 만나는 자리.
const FLOOR = 96;

const rect = (x, y, w, h, c, rx = 0, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${c}" ${more}/>`;
const fill = (d, c, more = '') => `<path d="${d}" fill="${c}" ${more}/>`;
const line = (d, c, w, more = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const dot = (x, y, q, col) => `<circle cx="${x}" cy="${y}" r="${q}" fill="${col}"/>`;

function books(x, y, list) {
  let out = '';
  for (const [w, h, color] of list) { out += rect(x, y - h, w, h, color, 1); x += w + 1; }
  return out;
}

const ROOMS = {
  // 처음에 Canva로 뽑은 시안의 구도를 옮겨 그렸다.
  study() {
    let s = rect(0, 0, 360, FLOOR, '#a5cbc4') + rect(0, FLOOR, 360, 430 - FLOOR, '#f3d9ad');
    for (let y = FLOOR + 24, i = 0; y < 430; y += 36, i++) {
      s += line(`M0 ${y} H360`, '#eacd9d', 1.6) + line(`M${(i * 113) % 330 + 15} ${y} V${Math.min(430, y + 36)}`, '#eacd9d', 1.6);
    }
    // 창
    s += rect(26, 4, 78, 70, '#fbf3e4', 4) + rect(32, 10, 66, 58, '#d8ecea') + fill('M32 50 Q48 36 66 46 T98 42 V68 H32Z', '#b7d3ae') + line('M65 10 V68 M32 38 H98', '#fbf3e4', 4);
    s += fill('M10 0 H42 Q40 40 26 74 H8Z M120 0 H88 Q90 40 104 74 H122Z', '#f6e6d2');
    // 액자
    s += rect(166, 16, 48, 42, '#dfb384', 3) + rect(172, 22, 36, 30, '#fbf3e4') + fill('M176 46 Q184 34 191 42 T204 40 V48 H176Z', '#8fbcae') + dot(199, 30, 3, '#f3c98a');
    // 벽을 따라 놓인 낮은 책장
    s += rect(0, 78, 360, 40, '#d9ab78') + rect(0, 74, 360, 7, '#eac391');
    for (const x of [6, 126, 246]) s += rect(x, 84, 108, 29, '#b98657', 2);
    s += books(10, 113, [[9, 23, '#7fae9f'], [8, 26, '#e2b06a'], [10, 21, '#d98a7e'], [7, 25, '#8fb3c9'], [9, 22, '#ecd9a8'], [8, 26, '#7fae9f'], [9, 20, '#d98a7e']]);
    s += books(130, 113, [[8, 25, '#d98a7e'], [9, 21, '#ecd9a8'], [8, 26, '#8fb3c9'], [10, 23, '#7fae9f'], [7, 20, '#e2b06a']]);
    s += books(266, 113, [[8, 22, '#e2b06a'], [9, 26, '#8fb3c9'], [8, 24, '#7fae9f'], [10, 20, '#d98a7e'], [8, 25, '#ecd9a8'], [9, 22, '#8fb3c9'], [8, 26, '#d98a7e']]);
    // 깔개
    s += '<ellipse cx="180" cy="284" rx="152" ry="108" fill="#ef9f8e"/><ellipse cx="180" cy="284" rx="138" ry="96" fill="none" stroke="#f8c3b4" stroke-width="4"/>';
    return s;
  },
  kids() {
    let s = rect(0, 0, 360, FLOOR, '#f6e3a9');
    for (let x = 12; x < 360; x += 30) for (let y = 14; y < 90; y += 30) s += dot(x + (y % 60 ? 0 : 15), y, 2.6, '#f0d68c');
    s += rect(0, FLOOR, 360, 430 - FLOOR, '#ecdcc2');
    for (let y = FLOOR + 42; y < 430; y += 42) s += line(`M0 ${y} H360`, '#e2cfb1', 1.6);
    for (let y = FLOOR, i = 0; y < 430; y += 42, i++) for (let x = i % 2 ? 60 : 0; x < 360; x += 120) s += line(`M${x} ${y} V${Math.min(430, y + 42)}`, '#e2cfb1', 1.6);
    s += rect(0, FLOOR - 9, 360, 9, '#fff6e2');
    // 창
    s += rect(140, 8, 88, 66, '#ffffff', 8) + rect(146, 14, 76, 54, '#bfe0ee', 4);
    s += dot(168, 48, 9, '#fff') + dot(180, 44, 11, '#fff') + dot(192, 49, 8, '#fff') + line('M184 14 V68', '#fff', 5);
    // 가랜드
    s += line('M4 10 Q66 34 132 8', '#d9b98a', 2) + line('M236 8 Q300 34 356 10', '#d9b98a', 2);
    [[22, 15, '#e8a59a'], [48, 20, '#a9cfc0'], [74, 21, '#b9b4dc'], [100, 17, '#f0c27c'], [258, 16, '#a9cfc0'], [284, 20, '#e8a59a'], [310, 20, '#f0c27c'], [334, 15, '#b9b4dc']].forEach(([x, y, k]) => { s += fill(`M${x - 9} ${y} H${x + 9} L${x} ${y + 17}Z`, k); });
    // 침대
    s += rect(0, 44, 12, 96, '#c99f74', 5) + rect(6, 82, 116, 44, '#c99f74', 8) + rect(4, 66, 118, 46, '#ffffff', 10) + rect(38, 66, 84, 48, '#9cc4d8', 10);
    for (let x = 50; x < 116; x += 18) s += rect(x, 66, 7, 48, '#b9d8e6');
    s += rect(10, 56, 32, 24, '#fdf3dc', 10) + rect(114, 62, 10, 76, '#c99f74', 5);
    // 장난감 선반
    s += rect(252, 52, 100, 70, '#e3bd8d', 6) + rect(258, 58, 42, 26, '#c99f74', 3) + rect(304, 58, 42, 26, '#c99f74', 3) + rect(258, 89, 42, 27, '#f0a99c', 3) + rect(304, 89, 42, 27, '#a9cfc0', 3);
    s += dot(279, 102, 3, '#fff') + dot(325, 102, 3, '#fff') + dot(272, 75, 8, '#b9b4dc') + rect(283, 70, 12, 14, '#f0c27c', 2) + fill('M310 84 L320 64 L330 84Z', '#e8a59a') + rect(332, 72, 10, 12, '#9cc4d8', 2);
    // 구름 깔개
    s += [[180, 285, 120], [92, 292, 66], [268, 292, 66], [130, 228, 64], [226, 226, 68], [136, 346, 60], [222, 348, 62]].map(([x, y, q]) => dot(x, y, q, '#bfe0d2')).join('');
    s += [[180, 285, 96], [104, 290, 46], [256, 290, 46], [136, 238, 46], [222, 236, 50], [142, 334, 44], [218, 336, 46]].map(([x, y, q]) => dot(x, y, q, '#cdeadd')).join('');
    return s;
  },
  attic() {
    let s = rect(0, 0, 360, FLOOR, '#5b5672') + rect(0, FLOOR, 360, 430 - FLOOR, '#8b6b55');
    for (let y = FLOOR, i = 0; y < 430; y += 34, i++) {
      s += rect(0, y, 360, 34, i % 2 ? '#866650' : '#8f6f59');
      s += line(`M${(i * 97) % 340 + 10} ${y} V${Math.min(430, y + 34)}`, '#785a46', 1.8) + line(`M${(i * 97 + 170) % 340 + 10} ${y} V${Math.min(430, y + 34)}`, '#785a46', 1.8);
    }
    // 비스듬한 천장
    s += fill('M0 0 H112 L0 84Z', '#74533f') + fill('M360 0 H248 L360 84Z', '#74533f');
    s += line('M112 0 L0 84 M248 0 L360 84', '#60422f', 8) + line('M62 0 L0 46 M298 0 L360 46', '#664835', 4);
    s += rect(0, FLOOR - 8, 360, 8, '#6f5140');
    // 둥근 창
    s += dot(180, 44, 36, '#60422f') + dot(180, 44, 29, '#2f3560');
    s += dot(188, 38, 13, '#f3e3a8') + dot(194, 34, 12, '#2f3560') + dot(166, 32, 1.6, '#fff') + dot(170, 54, 1.4, '#fff') + dot(196, 58, 1.6, '#fff') + dot(160, 46, 1.2, '#fff');
    s += line('M180 15 V73 M151 44 H209', '#60422f', 4);
    // 전구 줄
    s += line('M40 58 Q90 92 144 60 M216 60 Q270 92 320 58', '#3f3a55', 2);
    [[58, 67], [82, 75], [106, 75], [128, 68], [234, 68], [256, 75], [280, 75], [304, 66]].forEach(([x, y]) => { s += `<circle cx="${x}" cy="${y + 4}" r="11" fill="#ffdf94" opacity="0.18"/>` + dot(x, y + 4, 4.4, '#ffdf94'); });
    // 궤짝과 상자
    s += rect(14, 84, 82, 50, '#a5764f', 6) + rect(14, 84, 82, 18, '#b88862', 6) + rect(26, 84, 8, 50, '#7c5638') + rect(76, 84, 8, 50, '#7c5638') + rect(49, 96, 12, 14, '#dcbc74', 3);
    s += rect(280, 92, 62, 44, '#b89468', 3) + fill('M280 92 L272 80 H310 L311 92Z M342 92 L350 80 H312 L311 92Z', '#c9a678') + rect(290, 62, 44, 30, '#a78358', 3) + rect(306, 62, 12, 30, '#94724a');
    // 깔개
    s += '<ellipse cx="180" cy="286" rx="158" ry="112" fill="#5d7590"/><ellipse cx="180" cy="286" rx="142" ry="98" fill="none" stroke="#8ba1b6" stroke-width="4" stroke-dasharray="14 10"/><ellipse cx="180" cy="286" rx="112" ry="74" fill="#667f9b"/>';
    return s;
  },
  living() {
    let tiles = '';
    for (let i = -6; i < 16; i++) tiles += line(`M${i * 40} 430 L${i * 40 + 334} 96 M${i * 40} 96 L${i * 40 + 334} 430`, '#e1cdb4', 1.4);
    // 비스듬한 타일 금이 벽까지 번지지 않게 바닥에서 자른다.
    let s = rect(0, 0, 360, FLOOR, '#cbdcc3') + rect(0, FLOOR, 360, 430 - FLOOR, '#ead9c4')
      + `<clipPath id="room-tiles"><rect y="${FLOOR}" width="360" height="${430 - FLOOR}"/></clipPath><g clip-path="url(#room-tiles)">${tiles}</g>`;
    s += rect(0, FLOOR - 8, 360, 8, '#f6f1e4');
    // 넓은 창
    s += rect(96, 4, 168, 62, '#ffffff', 4) + rect(101, 9, 158, 52, '#d3ecf2');
    s += fill('M101 50 Q130 34 160 46 T220 42 T259 46 V61 H101Z', '#b3d2a4') + line('M154 9 V61 M206 9 V61', '#fff', 5);
    s += fill('M84 0 H118 Q114 44 98 82 H82Z M276 0 H242 Q246 44 262 82 H278Z', '#f3e2cf');
    // 소파
    s += rect(104, 62, 152, 50, '#dfb7a2', 16) + rect(92, 80, 28, 50, '#d3a78f', 12) + rect(240, 80, 28, 50, '#d3a78f', 12) + rect(116, 92, 64, 28, '#ecc9b6', 8) + rect(181, 92, 64, 28, '#ecc9b6', 8);
    s += rect(122, 74, 28, 26, '#a9bfa0', 7, 'transform="rotate(-8 136 87)"') + rect(212, 74, 28, 26, '#e9cf90', 7, 'transform="rotate(9 226 87)"') + line('M106 130 v7 M254 130 v7', '#a97f5e', 6);
    // 화분
    s += fill('M22 100 H58 L53 134 H27Z', '#d9a184');
    [[-46, 52], [-22, 64], [0, 70], [22, 62], [44, 50]].forEach(([a, h]) => { s += `<g transform="rotate(${a} 40 102)"><path d="M40 102 Q26 ${102 - h * 0.6} 40 ${102 - h} Q54 ${102 - h * 0.6} 40 102" fill="${a % 44 ? '#83ad86' : '#94bb93'}"/></g>`; });
    // 스탠드 조명
    s += line('M318 134 V34', '#a98d6f', 4) + fill('M300 38 L308 12 H328 L336 38Z', '#f7e3b0') + '<ellipse cx="318" cy="135" rx="16" ry="5" fill="#a98d6f"/>';
    // 네모 깔개
    s += rect(28, 178, 304, 226, '#c3bbdb', 14) + rect(42, 192, 276, 198, 'none', 8, 'stroke="#ddd7ec" stroke-width="5"');
    for (let x = 62; x < 310; x += 34) s += line(`M${x} 212 V370`, '#cbc4e1', 6);
    return s;
  },
};

const NAMES = Object.keys(ROOMS);

function markup(name) {
  return `${(ROOMS[name] || ROOMS[NAMES[0]])()}<rect class="dusk" width="360" height="430"/>`;
}

const api = { FLOOR, NAMES, markup };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
root.RoomScene = api;

})(typeof window !== 'undefined' ? window : globalThis);
