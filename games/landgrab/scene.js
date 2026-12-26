'use strict';

// 숨은 그림. 조작을 시험하는 동안의 임시 그림이라 풍경 셋을 코드로 그린다.
(function (root) {

const SCENES = [
  { sky: ['#ffd9a0', '#ff8f6b'], sun: '#fff3c9', hills: ['#c9546a', '#8d3b67', '#4f2a5c'], sea: '#f4b28a', boat: true },
  { sky: ['#8fe0ff', '#d9f7ff'], sun: '#ffffff', hills: ['#7cc7a2', '#3f9e84', '#1f6d6b'], sea: '#4cb8d8', boat: true },
  { sky: ['#1c1650', '#5a3a9c'], sun: '#fdf2b8', hills: ['#3b2f86', '#2a2166', '#171343'], sea: '#33307e', stars: true, boat: true },
];

function paint(g, w, h, index) {
  const s = SCENES[index % SCENES.length];
  const sky = g.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, s.sky[0]);
  sky.addColorStop(1, s.sky[1]);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  if (s.stars) {
    g.fillStyle = '#fff';
    for (let i = 0; i < 70; i++) {
      const r = (i % 5 === 0 ? 0.005 : 0.0025) * w;
      g.beginPath();
      g.arc((i * 0.381966 % 1) * w, (i * 0.7548 % 1) * h * 0.45, r, 0, 7);
      g.fill();
    }
  }
  g.fillStyle = s.sun;
  g.beginPath();
  g.arc(w * 0.68, h * 0.24, w * 0.11, 0, 7);
  g.fill();

  s.hills.forEach((color, k) => {
    const base = h * (0.42 + k * 0.075);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= 60; x++) {
      const u = x / 60;
      const y = Math.sin(u * (5 + k * 2) + k * 2.1) * 0.05 + Math.sin(u * (13 + k * 3) + k) * 0.018;
      g.lineTo(u * w, base - y * h);
    }
    g.lineTo(w, h);
    g.fill();
  });

  const shore = h * 0.66;
  g.fillStyle = s.sea;
  g.fillRect(0, shore, w, h - shore);
  g.strokeStyle = s.sun;
  g.lineCap = 'round';
  g.lineWidth = h * 0.006;
  for (let i = 0; i < 22; i++) {
    const y = shore + h * (0.02 + (i * 0.618 % 1) * 0.3);
    const x = w * (0.68 + ((i * 0.37 % 1) - 0.5) * (0.2 + (y - shore) / h * 1.4));
    const l = w * (0.02 + (i % 4) * 0.012);
    g.globalAlpha = 0.65;
    g.beginPath();
    g.moveTo(x - l, y);
    g.lineTo(x + l, y);
    g.stroke();
  }
  g.globalAlpha = 1;

  const bx = w * 0.3;
  const by = h * 0.8;
  const u = w * 0.01;
  g.fillStyle = '#7a2f22';
  g.beginPath();
  g.moveTo(bx - 12 * u, by);
  g.lineTo(bx + 12 * u, by);
  g.lineTo(bx + 8 * u, by + 5 * u);
  g.lineTo(bx - 8 * u, by + 5 * u);
  g.fill();
  g.fillStyle = '#fffaf0';
  g.beginPath();
  g.moveTo(bx, by - 22 * u);
  g.lineTo(bx + 11 * u, by - 2 * u);
  g.lineTo(bx, by - 2 * u);
  g.fill();
  g.fillStyle = '#ff6a4d';
  g.beginPath();
  g.moveTo(bx - 1.5 * u, by - 18 * u);
  g.lineTo(bx - 9 * u, by - 2 * u);
  g.lineTo(bx - 1.5 * u, by - 2 * u);
  g.fill();
}

root.LandScene = { paint };
})(window);
