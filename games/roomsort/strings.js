// 이 게임에만 나오는 문구. 게임 이름과 헤더 공통 문구는 shared/strings.js에 있다.
//
// **알파라 한국어만 있다**(저장소 규칙). 다른 언어에서는 엔진이 한국어로 내린다.
(function () {
  SharedI18n.add({
    ko: {
      'meta.desc': '어질러진 방에서 물건을 찾아 상자에 담는 정리 퍼즐',

      'roomsort.kind.book': '책',
      'roomsort.kind.mug': '머그컵',
      'roomsort.kind.pencil': '연필',
      'roomsort.kind.scissors': '가위',
      'roomsort.kind.ruler': '자',
      'roomsort.kind.clock': '탁상시계',
      'roomsort.kind.hourglass': '모래시계',
      'roomsort.kind.globe': '지구본',
      'roomsort.kind.camera': '카메라',
      'roomsort.kind.plant': '화분',
      'roomsort.kind.lamp': '스탠드',
      'roomsort.kind.glasses': '안경',
      'roomsort.kind.key': '열쇠',
      'roomsort.kind.letter': '편지',
      'roomsort.kind.die': '주사위',
      'roomsort.kind.calculator': '계산기',
      'roomsort.kind.frame': '액자',
      'roomsort.kind.magnifier': '돋보기',
      'roomsort.kind.headphones': '헤드폰',
      'roomsort.kind.candle': '양초',

      'roomsort.next': '다음',
      'roomsort.unzoom': '전체 보기',
      'roomsort.left': '남은 물건 {count}개',
      'roomsort.covered': '위에 있는 {over}부터 치우세요.',
      'roomsort.full': '보관대가 꽉 찼어요. 상자에 들어갈 물건을 찾으세요.',
      'roomsort.tight': '보관대가 한 칸 남았어요.',
      'roomsort.last': '보관대는 꽉 찼지만 상자에 넣을 물건이 남아 있어요.',

      'roomsort.hintFit': '깜빡이는 {item}, 지금 상자에 넣을 수 있어요.',
      'roomsort.hintDig': '{target} 위에 있는 {over}부터 치우세요. 상자에 필요한 물건이 드러나요.',
      'roomsort.hintDigAny': '깜빡이는 {over}부터 치우면 필요한 물건이 드러나요.',
      'roomsort.hintDead': '이대로는 보관대 자리가 모자라요. 다시를 눌러 같은 방을 처음부터 해 보세요.',

      'roomsort.winTitle': '방 정리 끝!',
      'roomsort.winNote': '물건 {items}개를 상자 {boxes}개에 담았어요.',
      'roomsort.winHints': '물건 {items}개를 상자 {boxes}개에 담았어요. 힌트는 {hints}번 썼어요.',
      'roomsort.loseTitle': '보관대가 꽉 찼어요',
      'roomsort.loseNote': '상자에 넣을 수 있는 물건이 없어요. 남은 물건은 {left}개예요.',

      'roomsort.rule1': '위쪽 <b>상자</b>에 적힌 물건을 방에서 찾아 누르세요. 개수를 다 채우면 새 상자가 열립니다.',
      'roomsort.rule2': '상자에 없는 물건을 누르면 <b>보관대</b>로 갑니다. 그 물건의 상자가 열리면 저절로 들어갑니다.',
      'roomsort.rule3': '다른 물건에 <b>덮인 것</b>은 집을 수 없습니다. 위의 것부터 치우세요.',
      'roomsort.rule4': '보관대가 꽉 차고 상자에 넣을 물건도 집을 수 없으면 끝납니다. <b>꽉 차기만 해서는 끝나지 않습니다.</b>',
      'roomsort.rule5': '오른쪽 위의 <b>다음</b>은 곧 열릴 상자 둘입니다. 보관대에 무엇을 둘지 고를 때 보세요.',
      'roomsort.rule6': '물건을 <b>길게 누르면</b> 이름이 나옵니다. 색과 모양이 달라도 이름이 같으면 같은 상자에 들어갑니다.',
      'roomsort.rule7': '<b>두 손가락</b>으로 방을 키울 수 있습니다. 키운 뒤에는 한 손가락으로 밀어 옮깁니다.',
      'roomsort.rule8': '모든 방은 끝까지 치울 수 있게 만들어집니다. 시간제한은 없습니다.',
    },
  });
})();
