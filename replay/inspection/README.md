# ReplayViewport

상단 요약과 하단 타임라인 사이에 한 번 마운트한다. 기본 월드는 1170×518이다.
셸이 초 단위 시계와 pause, step, toggle을 제공한다. records에는 현재 projection을
inspectionRecords로 변환한 결과만 전달한다. 결정과 해결 정보는 투영에서 검증한 값을 쓴다.

ReplayTable의 버튼에 cardProps(event.id, cardKey)를 펼친다. 미실행 계획은 판단과
기록 ID를 공유하므로 실제 카드 키로 구별한다. zoom이 0.68보다 작으면 본문을 숨긴다.
선택하면 정지하고 화면 중앙으로 이동한다. 상세의 근거 링크는 원문이 있으면 바로 연다.
Backspace는 상세 안에서 이전 페이지로, Esc는 원래 카메라와 카드로 돌아간다.
시점 변경도 상세 이력을 닫는다.

F 전체 보기, +/- 확대와 축소, Shift+방향키 이동, 좌우 화살표 이전과 다음 기록,
Space 재생 전환을 지원한다. 입력 컨트롤의 고유 키 동작을 우선한다.

## 통합 검증

프로젝트 루트에서 npm run build 후 node replay/inspection/test/check.cjs 를 실행한다.
기존 Chrome과 playwright-core가 필요하다. 외부 캐시를 쓰면 NODE_PATH를 해당 node_modules로 지정한다.
테스트는 로컬 Vite 개발 및 미리보기 서버를 직접 열고 종료한다.
실제 Replay 두 샘플과 시뮬레이터를 검사하고 output/playwright에 화면을 저장한다.
