# Replay 통합 구조

`npm run dev`에서 /는 시뮬레이터, /replay/는 읽기 전용 재생 화면이다.
`npm run build`는 기존 오프라인 HTML을 만든 뒤 Replay를 dist/replay/에 따로 빌드한다.
bundle.js가 dist/assets 전체를 읽으므로 Replay 자산은 이 디렉터리에 넣지 않는다.
시뮬레이터의 store.ts, style.css, 저장 덱과 Replay 상태는 공유하지 않는다.

## 연결 순서


1. A의 세션 로더와 투영 함수를 연결한다. 원본은 한 곳에서만 읽고 시간은 초로 전달한다.
   42분(2520초) 정지로 시작한다. 재생 시계는 한 곳에서만 관리하고 테이블과 상세가 같은 시계를 사용한다.
   B와 C에는 같은 시점의 투영 결과를 전달한다. 타임라인의 탐색 범위와 미래 원문 접근 권한을 분리한다.
2. B의 카드와 연결선을 C의 카메라가 변환하는 영역에 넣고 타임라인과 상세는 바깥에 둔다.
   B의 카드 키와 배치 좌표를 C의 선택 및 포커스 대상에 대응시킨다.
   1170×518은 초기 배치 범위다. 시간 변경으로 카메라를 다시 마운트하지 않는다.
3. 카드 선택은 재생 정지 후 C의 상세로 연결한다. 시점 이동은 상세 이력을 닫고 새 투영을 적용한다.
   뒤로 가기는 판단으로, Esc는 테이블로 돌아간다. 사라진 카드의 포커스는 테이블로 보낸다.
   키보드 단축키와 휠 이벤트는 각 동작에 한 번만 등록한다.

## 통합 확인

- A의 단위 테스트와 빈 입력, 누락 참조, 동일 시각 순서, 다른 ID의 샘플을 확인한다.
- 34 → 38 → 42분에 실패, AI 제안, 담당자 미결과 미실행 계획을 구분한다.
  42분에 카드 5장과 판단에서 두 번의 선택으로 E07/E04/E05 원문에 도달하는지 확인한다.
- 46 → 52분에 결정과 수정이 분리되고 E05 원문이 유지되는지 확인한다.
  56 → 60 → 42분에 재실행과 12건 통과 후 E10–E13의 내용과 링크가 사라지는지 확인한다.
- 1440×900과 1280×720에서 카메라, 상세 복귀, Tab/Enter/Esc/F, 동작 줄이기를 확인한다.
- 개발 및 빌드 화면과 기존 오프라인 시뮬레이터를 다시 확인한다.
  30초 이해 목표는 처음 보는 사용자가 원인, 미결 조건, 다음 행동을 설명하는지 별도로 측정한다.

## A 연결 완료

`snapshot.ts`에서 초기 재생 설정과 현재 투영을 제공한다. B/C 연결 시 동일한
`snapshot(viewer, session).projection`을 공유한다. 초기 시각은 42분 정지다.
실패 이력은 카드 history에 남고 현재 미해결 건수는 openFailures로 집계한다.
판단은 decisions의 status로 확인한다. 계획은 status가 planned인 동안만 미실행이다.
실행이 시작된 뒤에도 plan 필드는 남는다. 근거는 현재 byId에서만 찾는다.

- Node 22.13 이상에서 `node --experimental-strip-types --test replay/*.test.mjs`
- `node_modules/.bin/tsc --strict --noEmit --allowImportingTsExtensions --module nodenext --target es2022 --jsx react-jsx --types vite/client replay/*.ts replay/*.tsx`

## B 연결 완료

셸이 초 단위 재생 시계를 관리한다. ReplayTable은 projection을 받고 ReplayTimeline은
projection.events와 bounds의 duration 및 nextSeconds를 받는다.
tableModel은 두 샘플의 카드 키를 배치용 data-slot에 매핑한다. data-card는 원래 키다.
실행 전 계획은 선택 키와 이벤트의 card가 다르므로 두 값을 별도로 유지한다.

## C 연결 완료

ReplayViewport가 월드 변환과 선택을 소유한다. 초기 위치는 각 샘플의 첫 blocked 시점이다.
기본 /replay/는 42분, /replay/?sample=expiry는 5분이다.
inspectionRecords는 현재 투영의 관계와 결정만 상세로 전달한다.
같은 시각의 기록은 한 마커에 입력 순서대로 표시한다.
브라우저 통합 테스트 실행법은 inspection/README.md에 있다.

## 반복 세션의 상태 규칙

- 새 결정 대기는 직접 참조한 제안 또는 직전에 제안 단계였던 같은 카드의 제안을 사용한다. 이미 확정된 결정의 제안은 자동 승계하지 않는다.
- 같은 재검증 카드에 새 계획이 들어오면 이전 실행 이력은 history에 보존하고 새 계획을 미실행으로 표시한다.
- 기존 작업 카드에 다른 카드의 결정이 기록되면 해당 기록은 history에 남긴다. 원래 작업의 latest와 status는 유지하고 결정 대상 카드에 판단 결과를 반영한다.
- 같은 종류의 동일 참조는 이벤트마다 한 번만 연결한다. 여러 번 통과한 경우 resolvedBy는 최초 해결 시점이고 이후 통과도 relations에서 조회할 수 있다.
- 상세를 연 뒤 창 크기가 달라지면 닫을 때 새 화면에 맞춘다. 키보드로 되감아 포커스된 카드가 사라지면 작업 영역으로 돌아간다.
