'use strict';

// node games/eyesbelow/address.test.js
// 폴더를 minedungeon에서 옮기면서 남겨야 하는 것들. 이름을 맞춘다고 함께 고치면 기록이 끊긴다.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Daily = require('../../shared/daily.js');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

// 저장 열쇠가 바뀌면 깬 층, 본 안내, 소리 설정이 사라진 것처럼 보인다.
assert.match(read('main.js'), /'web-games\.minedungeon'/);
assert.match(read('guide-view.js'), /'web-games\.minedungeon\.guide'/);
assert.match(read('audio.js'), /'web-games\.minedungeon\.sound'/);

// 미션 id는 이미 시작한 날의 기록에 박혀 있고, 링크와 이름은 game에서 나온다.
for (const id of ['minedungeon.any', 'minedungeon.clean']) {
  assert.strictEqual(Daily.mission(id).game, 'eyesbelow');
}

// 예전 주소는 물음표 뒤와 # 뒤까지 들고 넘어간다.
const old = read('../minedungeon/index.html');
const script = old.match(/<script>([\s\S]*?)<\/script>/)[1];
for (const from of ['', 'index.html', '?a=1&b=%ED%95%9C#f3', '#f3']) {
  const at = new URL(from, 'https://example.com/games/minedungeon/');
  let to = null;
  const location = { search: at.search, hash: at.hash, replace: (u) => { to = new URL(u, at).href; } };
  vm.runInNewContext(script, { location });
  assert.strictEqual(to, 'https://example.com/games/eyesbelow/' + at.search + at.hash);
}

console.log('address: ok');
