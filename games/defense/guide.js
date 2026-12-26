'use strict';

// 첫 판 안내. 지금 판의 상태만 보고 다음에 할 일 하나를 고른다. 문장은 화면이 사전에서
// 꺼낸다.
//
// **몇 번째 안내인지를 따로 들고 있지 않다.** 순서를 세어 두면 세웠다가 해고하거나 시키지
// 않은 것을 먼저 했을 때 안내와 판이 어긋난다.
(function () {

const node = typeof module !== 'undefined' && module.exports;
const D = node ? require('./data.js') : window.DefenseData;
const P = node ? require('./paths.js') : window.DefensePaths;
const R = node ? require('./rules.js') : window.DefenseRules;

// 올리기를 끝내 안 하는 사람에게 안내가 판 내내 붙어 있지 않게 한다.
const LAST_WAVE = 3;

const canHire = (run) => run.roster.some((key) => !D.UNITS[key].hero
  && R.standing(run, key) < D.MOST_OF_KIND && run.gold >= R.costOf(run, key));

const canRaise = (run, u) => u.tier < D.UP.max && run.gold >= R.upCost(u.key, u.tier);

function stepOf(run) {
  if (run.over) return null;
  if (run.wave === 0) {
    // 세웠다 해고하기를 되풀이하면 아무도 없는데 골드도 모자랄 수 있다. 그때 세우라고
    // 하면 멈춘 채로 갇힌다.
    if (!canHire(run)) return 'send';
    return run.units.length ? 'more' : 'place';
  }
  if (run.stats.upgrades > 0 || run.wave > LAST_WAVE) return null;
  return run.units.some((u) => canRaise(run, u)) ? 'raise' : 'watch';
}

// 첫 웨이브는 사람이 보낼 때까지 기다린다. 12초를 세면서 읽게 하면 안내가 아니라 재촉이다.
const holds = (step) => step === 'place' || step === 'more' || step === 'send';

// 짚어 줄 칸. 길에서 비켜서 있으면서 사거리에 길이 가장 많이 드는 자리다. 길 위를 짚으면
// 처음 세운 사람이 맞아 쓰러지는 것부터 보게 된다.
function spot(run, key) {
  const stat = R.statOf(key, 1, run.mods);
  const path = P.route(run.map, R.fieldFor(run, 'grunt'), run.map.entry);
  let best = null;
  let most = 0;
  for (let y = 0; y < run.map.h; y++) {
    for (let x = 0; x < run.map.w; x++) {
      if (path.some((c) => c.x === x && c.y === y) || R.canPlace(run, key, x, y)) continue;
      const seen = path.filter((c) => R.inRange(stat, Math.hypot(c.x - x, c.y - y))).length;
      if (seen > most) { most = seen; best = { x, y }; }
    }
  }
  return best;
}

const api = { stepOf, holds, spot, canRaise, LAST_WAVE };
if (node) module.exports = api;
if (typeof window !== 'undefined') window.DefenseGuide = api;

})();
