// 이 게임에만 나오는 문구. 게임 이름과 헤더 공통 문구는 shared/strings.js에 있다.
//
// **알파라 한국어만 있다**(저장소 규칙). 다른 언어에서는 엔진이 한국어로 내린다.
//
// `md.why.*`는 풀이기가 돌려주는 `why.code`와 이름이 같다.
(function () {
  SharedI18n.add({
    ko: {
      'meta.desc': '약한 괴물부터 잡으며 강해지는 지뢰찾기 던전',

      'md.floors': '층',
      'md.floor': '{n}층',
      'md.floorDone': '{n}층, 지난 층',
      'md.board': '굴',
      'md.zone': '{n}층 {name}',
      'md.zone.moss': '이끼 낀 돌방',
      'md.zone.water': '물 고인 굴',
      'md.zone.bone': '뼈 묻힌 방',
      'md.zone.deep': '가장 깊은 어둠',

      'md.clue.sum': '<b>합</b> 둘레 8칸에 숨은 괴물의 레벨을 더한 수',
      'md.clue.max': '<b>가장 센 놈</b> 둘레 8칸에 숨은 괴물 가운데 가장 높은 레벨',
      'md.clue.cross': '<b>십자</b> 위아래와 양옆으로 두 칸씩, 숨은 레벨을 더한 수',
      'md.clue.count': '<b>마릿수</b> 둘레 8칸에 숨은 괴물의 수',

      'md.hp': '체력',
      'md.xp': '경험치',
      'md.of': '{now}/{all}',
      'md.levelUp': '레벨업',

      'md.mode': '누르면 할 일',
      'md.mode.open': '열기',
      'md.mode.empty': '빈 칸이라고 적기',
      'md.mode.markLeft': '후보 {level} 적기, 숨은 괴물 {count}마리',
      'md.sameBoard': '같은 판',

      'md.cell.hidden': '{r}행 {c}열, 닫힌 칸',
      'md.cell.marked': '{r}행 {c}열, 닫힌 칸, 후보 {marks}',
      'md.cell.open': '{r}행 {c}열, 숫자 {clue}',
      'md.cell.foe': '{r}행 {c}열, 잡은 레벨 {level}, 숫자 {clue}',
      'md.cell.shown': '{r}행 {c}열, 레벨 {level} 괴물',

      'md.say.start': '숫자를 보고 닫힌 칸을 열어 보세요.',
      'md.say.fight': '레벨 {level} 괴물을 잡았습니다.',
      'md.say.canLevel': '레벨업할 수 있습니다.',
      'md.say.levelUp': '레벨업! 체력이 {max}까지 다 찼습니다.',
      'md.say.risky': '적어 둔 후보대로면 지금 체력으로 못 버팁니다. 한 번 더 누르면 엽니다.',

      'md.hint.wrong': '빛나는 칸에 적은 후보에는 정답이 없어 지웠습니다.',
      'md.hint.free': '빛나는 칸은 빈 칸이니 열어도 됩니다.',
      'md.hint.fight': '빛나는 칸은 세 봐야 레벨 {worst}입니다. 지금 체력으로 버팁니다.',
      'md.hint.levelUp': '체력을 쓸 만큼 썼으니 지금 레벨업할 때입니다.',
      'md.hint.dead': '여기서는 찍지 않고 끝낼 길이 보이지 않습니다. <b>같은 판</b>으로 다시 해 보세요.',
      'md.hint.gotEmpty': '빛나는 칸은 비어 있습니다.',
      'md.hint.gotExact': '빛나는 칸은 레벨 <b>{level}</b>입니다.',
      'md.hint.gotRange': '빛나는 칸의 후보를 줄여 적었습니다.',
      'md.why.sum': '합이 <b>{value}</b>이니,',
      'md.why.max': '가장 센 놈이 <b>{value}</b>이니,',
      'md.why.count': '마릿수가 <b>{value}</b>이니,',
      'md.why.pair': '두 숫자가 겹치고 남는 칸의 몫이 <b>{value}</b>이니,',
      'md.why.tallyOnly': '남은 마릿수와 들어갈 수 있는 칸의 수가 같으니,',
      'md.why.tallyGone': '레벨 {value} 괴물은 이제 없으니,',

      'md.win': '{n}층을 지났습니다',
      'md.winLast': '굴 끝까지 내려왔습니다',
      'md.winNote': '레벨업 {ups}번, 마지막 체력 {hp}/{max}.',
      'md.winHints': '힌트 {count}번.',
      'md.lose': '등불이 꺼졌습니다',
      'md.loseNote': '레벨 {level} 괴물이었습니다. 남은 체력은 {hp}. 체력이 0이 되면 집니다.',
      'md.stuck': '길이 막혔습니다',
      'md.stuckNote': '남은 체력 {hp}, 어느 괴물을 열어도 버티지 못하고 레벨업할 경험치도 모자랍니다. 체력이 많이 남았을 때 레벨업하면 그만큼 버려집니다.',
      'md.nextFloor': '다음 층',

      'md.rule1': '숫자는 <b>아직 숨어 있는 괴물</b>을 센 것입니다. 괴물을 잡으면 그만큼 줄고, 0이 되면 세던 칸이 저절로 열립니다.',
      'md.rule2': '<b>눈의 수가 괴물의 레벨</b>입니다. 괴물 칸을 열면 레벨만큼 체력을 잃고 그만큼 경험치를 얻습니다. <b>체력이 0이 되면 집니다.</b> 체력 4로는 레벨 3까지 버팁니다.',
      'md.rule3': '경험치가 차면 원할 때 <b>레벨업</b>합니다. 체력이 가득 차고 최대 체력이 1 늡니다. 남은 체력은 버려지므로, 버틸 만한 괴물을 더 잡고 올리는 편이 이득입니다.',
      'md.rule4': '괴물까지 <b>모든 칸을 열면</b> 그 층을 지납니다.',
      'md.rule5': '<b>층마다 숫자의 뜻이 다릅니다.</b> 판 위에 그 층의 뜻이 적혀 있고, 숫자가 두 가지인 층은 숫자 위의 표시로 가립니다. 열린 숫자를 누르면 세는 칸이 빛납니다.',
      'md.rule6': '판 아래에서 <b>숫자</b>를 고르고 닫힌 칸을 누르면 후보를 적습니다. 여러 개를 적을 수 있고, 0은 빈 칸이라는 뜻입니다. 숫자 밑에는 아직 숨어 있는 마릿수가 적혀 있습니다.',
      'md.rule7': '<b>모든 판은 찍지 않고 끝낼 길이 있습니다.</b> 숫자를 읽고 버틸 수 있는 칸만 열면 순서는 웬만큼 자유롭습니다. 다만 깊은 층에서 체력을 많이 남긴 채 거듭 레벨업하면 길이 막힐 수 있습니다.',
      'md.rule8': '<b>힌트</b>는 지금 알아낼 수 있는 것을 하나 적어 주고 그 까닭을 알려 줍니다.',
    },
  });
})();
