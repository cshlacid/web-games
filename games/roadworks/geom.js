'use strict';

// 꺾은선 셈. 이 게임의 길은 전부 촘촘한 꺾은선이고 차의 자리는 그 위의 거리 s다.
(function (root) {

const hyp = Math.hypot;

// 거리로 자리를 바로 찾게 누적 길이를 함께 들고 다닌다.
function line(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + hyp(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  }
  return { pts, cum, len: cum[cum.length - 1] };
}

function segAt(ln, s) {
  let lo = 0, hi = ln.cum.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ln.cum[mid] <= s) lo = mid; else hi = mid - 1;
  }
  return lo;
}

// 끝을 넘으면 끝 방향으로 곧게 잇는다. 차의 꽁무니가 길 머리보다 뒤에 있을 때 쓴다.
function at(ln, s) {
  const i = segAt(ln, s);
  const a = ln.pts[i], b = ln.pts[i + 1];
  const d = ln.cum[i + 1] - ln.cum[i] || 1e-6;
  const t = (s - ln.cum[i]) / d;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, dx: (b.x - a.x) / d, dy: (b.y - a.y) / d };
}

function clean(pts, min) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = out[out.length - 1];
    if (hyp(pts[i].x - p.x, pts[i].y - p.y) >= (min || 0.05)) out.push(pts[i]);
  }
  // 마지막 점은 이음매라 자리가 바뀌면 안 된다.
  const last = pts[pts.length - 1];
  if (out[out.length - 1] !== last) {
    if (out.length > 1) out[out.length - 1] = last; else out.push(last);
  }
  return out;
}

function cut(ln, s0, s1) {
  const p0 = at(ln, s0), p1 = at(ln, s1);
  const out = [{ x: p0.x, y: p0.y }];
  for (let i = 0; i < ln.pts.length; i++) {
    if (ln.cum[i] > s0 + 0.05 && ln.cum[i] < s1 - 0.05) out.push(ln.pts[i]);
  }
  out.push({ x: p1.x, y: p1.y });
  return out;
}

function nearest(ln, p) {
  let best = null;
  for (let i = 0; i + 1 < ln.pts.length; i++) {
    const a = ln.pts[i], b = ln.pts[i + 1];
    const vx = b.x - a.x, vy = b.y - a.y, L2 = vx * vx + vy * vy || 1e-9;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / L2));
    const x = a.x + vx * t, y = a.y + vy * t, d = hyp(p.x - x, p.y - y);
    if (!best || d < best.d) best = { d, x, y, s: ln.cum[i] + t * (ln.cum[i + 1] - ln.cum[i]) };
  }
  return best;
}

// **반만 열어 두고 잰다.** 양 끝을 다 닫으면 꼭짓점에서 정확히 만나는 두 길이 두 번
// 걸리고, 다 열면 한 번도 안 걸린다.
function crossings(p, q) {
  const out = [];
  for (let i = 0; i + 1 < p.pts.length; i++) {
    const a = p.pts[i], b = p.pts[i + 1], rx = b.x - a.x, ry = b.y - a.y;
    for (let j = 0; j + 1 < q.pts.length; j++) {
      const c = q.pts[j], d = q.pts[j + 1];
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x)
        || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) continue;
      const sx = d.x - c.x, sy = d.y - c.y, den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
      const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
      if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
      out.push({ s: p.cum[i] + t * (p.cum[i + 1] - p.cum[i]), o: q.cum[j] + u * (q.cum[j + 1] - q.cum[j]),
        x: a.x + rx * t, y: a.y + ry * t });
    }
  }
  return out.sort((m, n) => m.s - n.s);
}

function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const a = pts[0], b = pts[pts.length - 1];
  const ln = line([a, hyp(a.x - b.x, a.y - b.y) < 1e-6 ? { x: b.x + 0.01, y: b.y } : b]);
  let far = 0, k = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = nearest(ln, pts[i]).d;
    if (d > far) { far = d; k = i; }
  }
  if (far <= tol) return [a, b];
  return simplify(pts.slice(0, k + 1), tol).slice(0, -1).concat(simplify(pts.slice(k), tol));
}

// 꺾인 자리만 둥글리고 나머지는 곧게 둔다. 모든 점을 지나는 곡선(카트뮬-롬)으로 이으면
// 직각으로 꺾이는 길이 바깥으로 부풀어, 곧게 그은 구간까지 30 가까이 휘었다.
function fillet(pts, radius, step) {
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    const la = hyp(a.x - b.x, a.y - b.y) || 1, lc = hyp(c.x - b.x, c.y - b.y) || 1;
    const r = Math.min(radius, la * (i === 1 ? 0.9 : 0.5), lc * (i === pts.length - 2 ? 0.9 : 0.5));
    const p = { x: b.x + (a.x - b.x) / la * r, y: b.y + (a.y - b.y) / la * r };
    const q = { x: b.x + (c.x - b.x) / lc * r, y: b.y + (c.y - b.y) / lc * r };
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, u = 1 - t;
      out.push({ x: u * u * p.x + 2 * u * t * b.x + t * t * q.x, y: u * u * p.y + 2 * u * t * b.y + t * t * q.y });
    }
  }
  out.push(pts[pts.length - 1]);
  return resample(clean(out, 0.5), step);
}

function resample(pts, step) {
  const ln = line(pts), n = Math.max(1, Math.round(ln.len / step)), out = [];
  for (let i = 0; i <= n; i++) { const p = at(ln, ln.len * i / n); out.push({ x: p.x, y: p.y }); }
  out[0] = pts[0]; out[n] = pts[pts.length - 1];
  return out;
}

// 화면은 y가 아래로 가므로 진행 방향 (dx, dy)의 오른쪽은 (-dy, dx)다. 우측통행이 이 부호
// 하나에 달려 있다.
function shift(pts, off) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const d = hyp(b.x - a.x, b.y - a.y) || 1;
    return { x: p.x - (b.y - a.y) / d * off, y: p.y + (b.x - a.x) / d * off };
  });
}

function rectHit(r, p, pad) {
  return p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad;
}

const Geom = { line, at, clean, cut, nearest, crossings, simplify, fillet, resample, shift, rectHit };
if (typeof module !== 'undefined' && module.exports) module.exports = Geom;
else root.Geom = Geom;
})(typeof window !== 'undefined' ? window : globalThis);
