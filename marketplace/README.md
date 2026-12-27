# Plan Deck 0.1.0 · macOS 로컬 Codex

새로운 Codex 대화에서 작업을 요청한다. 자동 기록을 켠 환경이라면 프롬프트마다 브라우저에 보드 하나가 열린다. 명시적으로 사용하려면 다음처럼 요청한다.

> Plan Deck으로 작업을 시각화해 줘. 프로젝트 테스트를 실행하고 실패하면 수정 방향을 보드에서 물어봐. 선택 전에는 수정하지 마.

- 위쪽 카드에서 상세 결과를 확인한다. 질문이 나오면 아래 텍스트 선택지로 응답한다. 선택은 로컬 작업 방향으로만 사용하며 시스템 권한 요청은 별개다.
- 자동 기록을 끄려면 Codex CLI에서 /hooks를 열고 plan-deck@plan-deck-local의 UserPromptSubmit, PreToolUse, PostToolUse, Stop을 해제한다. 스킬과 MCP는 그대로 남는다.
- 기록은 ~/.plan-deck/timeline.sqlite에 저장된다. 자동 훅은 프로젝트 이름, 세션 ID, 도구 이름, 시각을 남기고 MCP는 모델이 전달한 제목, 설명, 질문, 선택을 저장한다. 보드 링크에는 제어용 키가 들어 있으므로 공유하지 않는다. 기록은 자동 삭제하지 않는다.
- 보드는 127.0.0.1에만 열리며 연결이 없으면 약 30분 후 종료한다. 현재는 세션별 Node 프로세스를 사용한다. 최근 20건과 재열기 명령은 저장소 루트 기준으로 아래와 같다.

~~~sh
node marketplace/plugins/plan-deck/history.mjs
node marketplace/plugins/plan-deck/history.mjs <세션-ID>
~~~

### 설치 및 갱신

Node 25.5.0, Codex CLI 0.177.4에서 검증했다. 설치 전 prepare로 이 컴퓨터의 Node와 Codex 플러그인 캐시 경로를 생성한다. 다른 기기나 Node 버전 변경 시 다시 실행한다.

~~~sh
node marketplace/prepare.mjs
codex plugin marketplace add "$PWD/marketplace"
codex plugin add plan-deck@plan-deck-local --json
codex plugin list -m plan-deck-local --json
~~~

이미 등록한 마켓플레이스는 add 단계를 건너뛴다. 새 Codex 세션의 /hooks에서 네 훅을 검토한다. 갱신 후 신뢰가 초기화될 수 있다. 제거 명령은 codex plugin remove plan-deck@plan-deck-local 이다. 로컬 DB는 별도로 남는다.

### 검증과 한계

~~~sh
node --test marketplace/integration.test.mjs marketplace/plugins/plan-deck/history.test.mjs phase0/cards.test.mjs
~~~

자동 기록은 도구 이름과 일부 명령 패턴으로 분류한다. 도구 종료 자체가 업무 성공을 보증하지 않는다. 단계 요약과 질문은 Codex의 MCP 호출에 의존한다. 대기 호출은 20초 단위로 반복하며 턴 종료 후 백그라운드에서 작업을 재개하지 않는다. 이전 기록의 보드를 다시 여는 것은 Codex 실행 재개와 별개다. 훅과 MCP가 같은 작업을 각각 기록할 수 있다.

그림은 [unDraw](https://undraw.co/search/maintenance)의 [라이선스](https://undraw.co/license)에 따라 포함했다.
