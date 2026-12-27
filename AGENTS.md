# VocaPang 기여 규칙

## 구조

- `index.html`에 홈·게임·복습 화면, 대화상자, 마스코트 SVG와 파티클 캔버스를 둔다. 기존 두 HTML 주소의 리다이렉트는 쿼리와 해시를 유지한다.
- `styles/main.css`에서 Tailwind 지시문, 로컬 글꼴, 파닉스 색상, 애니메이션과 반응형 레이아웃을 관리한다. 동적 Tailwind 클래스는 빌드가 찾을 수 있도록 전체 이름을 적는다.
- `src/main.js`에서 초기화와 이벤트 바인딩을 담당한다. `src/game.js`에서 세션, 타이머, 스왑과 연쇄 진행을 조율한다. 비동기 작업은 세션이 바뀌면 중단한다.
- `src/state.js`에 공유 상태와 상수를 둔다. `src/core/`에서는 DOM, 저장소, 음성과 전역 상태에 접근하지 않는다. 입력 보드를 변경하지 않고 난수 함수를 인자로 받는다.
- `src/core/round.js`에서 한 번의 폭발을 계산한다. 특수 조합은 `specials.js`, 목표와 보상은 `mission.js`, 다음 수와 보드 복구는 `refill.js`에서 관리한다. 밸런스 검사도 게임과 같은 계산 경로를 사용한다.
- `src/battle.js`에서 대결 시간, 입력과 화면 전환을 관리한다. `src/core/battleEngine.js`와 `battleItems.js`가 순수 대결 규칙을 맡고, 점수는 양쪽 모두 기존 `resolveRound`로 정산한다. AI의 교환은 독립된 보드에서 계산하고 학생 도감에 기록하지 않는다. 공격과 방어는 양쪽에 같은 아이템 규칙을 적용한다.
- `src/ui/battleRenderer.js`, `battleDialogs.js`, `friends.js`와 `styles/battle.css`가 대결 화면을 맡는다. `src/data/battleStore.js`는 기기 전적과 장착 정보만 보관한다.
- `src/data/progress.js`에 도감 기록을 분리한다. 직접 완성한 철자만 수집하고 자동 연쇄는 복습에 포함한다. 수업 공유 링크에는 진행 기록을 넣지 않는다.
- `src/data/presets.js`에 단어장 목록을 조립한다. 실제 데이터는 `src/data/sets/`에 학년별 12세트씩, 특별 12세트로 분리한다. 세트별 철자는 12개이며 기존 ID와 정렬을 보존한다. `src/data/shareCodec.js`에서 입력 검증, URL 변환과 저장을 처리한다. 기존 v2 저장 키와 공유 형식의 호환성을 유지한다.
- `src/core/library.js`에서 검색, 진도, 혼합과 보스 단원 묶음을 계산한다. `src/data/libraryStore.js`는 이 기기의 도서관만 관리한다. 공유 링크는 선택한 단어 목록을 저장하며 복습 횟수와 보상은 보내지 않는다.
- 기본 보드는 6×6이다. `boardSize`가 가장 긴 단어에 맞춰 최대 10×10까지 늘린다. 좌표, 효과, 렌더링과 터치 범위는 실제 그리드 크기를 따른다.
- `src/ui/library.js`와 `styles/library.css`에서 단어 도서관을 관리한다. 화면 표시와 대화상자는 `src/ui/`, 소리는 `src/audio/`, 파티클은 `src/fx/`에서 관리한다.

## 안전성과 수업 환경

- 링크, 저장 데이터와 교사 입력을 검증한다. 사용자 문자열에는 `textContent`를 우선 사용한다. HTML 텍스트에 삽입할 때는 `escapeText`를 사용한다.
- 공유 데이터에 학생 정보, 비밀 값, 기기별 점수를 포함하지 않는다. QR은 로컬에서 생성한다.
- GitHub Pages 하위 경로를 지원한다. 런타임 CDN과 절대 루트 자산 경로를 피한다. `dist/`와 `node_modules/`를 커밋하지 않는다.
- 터치와 키보드 조작을 모두 유지한다. 색상 외에도 선택, 힌트, 특수 타일을 구분하는 표시를 제공한다. 저장이나 음성 기능이 없어도 게임 진행을 유지한다.

## 검증

- 저장소 루트에서 `npm ci`로 설치하고 `npm run dev`로 실행한다.
- 브랜치 게시용 파일은 `npm run prepare:pages`로 갱신한다. `styles/utilities.css`, `styles/fonts/`, `src/vendor/`의 산출물은 직접 수정하지 않는다.
- 규칙을 바꾸면 고정 난수로 재현 가능한 테스트를 `tests/`에 추가하고 `npm run test:balance`로 기본·특별 60세트를 확인한다. 대결 규칙은 `npm run test:battles`로 전 세트와 상대 5단계를 함께 확인한다.
- `npm test`와 `npm run build`를 실행한다. 화면·공유·경로를 바꾸면 `npm run test:browser`로 빌드 결과도 확인한다.
- 실행한 검사, 실패 또는 생략한 검사와 실제 배포 여부를 구분해 보고한다.
