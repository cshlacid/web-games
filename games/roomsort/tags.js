'use strict';

// 분류 상자. 물건 하나가 분류 하나나 둘에 든다.
//
// **누가 봐도 같은 답이 나오는 분류만 쓴다.** 그림의 세 가지 모양이 모두 맞아야 하고(탁상시계는 하나가
// 네모라 "동그란 것"에 못 든다), 어느 분류인지 분명하지 않은 물건은 이 방식에서 뺀다. "방 장식"과
// "손잡이 달린 것"도 있었는데, 무엇이 장식인지와 촛대나 배낭 고리도 손잡이인지가 사람마다 달라 뺐다.
// 돋보기와 선풍기는 머리만 동그래서 "동그란 것"인지 말이 갈린다. 그래서 둘 다 뺐다.
(function (root) {
  const KINDS = {
    teddy: ['toy'], car: ['toy'], duck: ['toy'], rocket: ['toy'], die: ['toy'],
    ball: ['toy', 'round'], robot: ['toy', 'electric'], gamepad: ['toy', 'electric'],
    cupcake: ['snack'], mug: ['snack'], teapot: ['snack'], donut: ['snack', 'round'], apple: ['snack', 'round'],
    pencil: ['school'], ruler: ['school'], palette: ['school'], book: ['school'], scissors: ['school'],
    calculator: ['school', 'electric'],
    glasses: ['wear'], hat: ['wear'], sock: ['wear'], shoe: ['wear'], backpack: ['wear'],
    headphones: ['wear', 'electric'],
    camera: ['electric'], lamp: ['electric', 'light'], bulb: ['electric', 'light'],
    candle: ['light'], globe: ['round'],
    train: ['toy'], dino: ['toy'], kite: ['toy'], yoyo: ['toy', 'round'],
    icecream: ['snack'], pizza: ['snack'], banana: ['snack'], watermelon: ['snack'], strawberry: ['snack'],
    cookie: ['snack', 'round'], orange: ['snack', 'round'],
    eraser: ['school'], paintbrush: ['school'], glue: ['school'], stapler: ['school'],
    glove: ['wear'], scarf: ['wear'], tshirt: ['wear'], crown: ['wear'],
    phone: ['electric'], radio: ['electric'], hairdryer: ['electric'], flashlight: ['electric', 'light'],
    lantern: ['light'], coin: ['round'], record: ['round'],
  };

  // 표지는 색과 그림을 함께 쓴다. 색만으로 가르면 색을 구분하기 어려운 사람이 일곱을 못 가린다.
  const line = (d, w) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w || 3}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fill = (d) => `<path d="${d}" fill="#fff"/>`;
  const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/>`;
  const ring = (n, r, at) => Array.from({ length: n }, (_, i) => at(16 + r * Math.sin(i * 2 * Math.PI / n), 16 - r * Math.cos(i * 2 * Math.PI / n), i)).join('');
  const TAGS = {
    toy: { color: '#d9503f', art: dot(9, 10, 4) + dot(23, 10, 4) + dot(16, 18, 9) },
    snack: { color: '#c06a14', art: line('M10 6 V26 M6.5 6 V11 Q6.5 14 10 14 Q13.5 14 13.5 11 V6', 2.4) + line('M22 26 V6 Q27 10 25 17 H22', 2.4) },
    school: { color: '#2f7a4d', art: fill('M7 25 L9 18 L20 7 L25 12 L14 23Z') },
    wear: { color: '#6a4fb0', art: fill('M12 6 Q16 10 20 6 L28 11 L25 16 L22 14.5 V26 H10 V14.5 L7 16 L4 11Z') },
    electric: { color: '#2567ad', art: fill('M18 4 L7 18 H14.5 L13 28 L25 13 H17Z') },
    light: { color: '#8a6d00', art: dot(16, 16, 5.5) + ring(8, 10.5, (x, y) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.9" fill="#fff"/>`) },
    round: { color: '#1c7a80', art: '<circle cx="16" cy="16" r="9" fill="none" stroke="#fff" stroke-width="4"/>' },
  };
  const NAMES = Object.keys(TAGS);

  const symbolId = (tag) => `tag-${tag}`;
  const symbols = () => NAMES.map((tag) => `<symbol id="${symbolId(tag)}" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${TAGS[tag].color}"/>${TAGS[tag].art}</symbol>`).join('');
  const kindsOf = (tag) => Object.keys(KINDS).filter((kind) => KINDS[kind].includes(tag));

  const api = { KINDS, NAMES, symbolId, symbols, kindsOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.RoomTags = api;
})(typeof window !== 'undefined' ? window : globalThis);
