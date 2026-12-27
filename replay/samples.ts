import type { Session } from "./model.ts";

export const handoffSession: Session = {
  id: "notifications",
  events: [
    {"id": "E01", "t": 0, "actor": "리드", "kind": "start", "card": "session", "title": "알림 설정 연동 시작", "note": "설정을 저장한 뒤 새로고침해도 알림 선택이 유지되어야 합니다.", "actorType": "ai"},
    {"id": "E02", "t": 4, "actor": "Backend", "kind": "start", "card": "api", "title": "저장 API 구현 시작", "note": "알림 설정을 저장하고 변경된 값을 응답합니다.", "actorType": "ai"},
    {"id": "E03", "t": 8, "actor": "Frontend", "kind": "start", "card": "ui", "title": "설정 화면 연결 시작", "note": "응답에서 값을 읽어 알림 스위치에 반영합니다.", "actorType": "ai"},
    {"id": "E04", "t": 16, "actor": "Backend", "kind": "evidence", "card": "api", "title": "저장 API 구현 완료", "note": "서버가 저장한 상태를 enabled 필드로 반환합니다.", "source": "PATCH /api/notifications · 200 OK", "raw": "{ \"enabled\": true }", "actorType": "ai"},
    {"id": "E05", "t": 23, "actor": "Frontend", "kind": "evidence", "card": "ui", "title": "화면 연동 완료", "note": "화면이 notificationEnabled 필드를 읽습니다.", "source": "NotificationSwitch.tsx · 38", "raw": "setChecked(data.notificationEnabled)", "actorType": "ai"},
    {"id": "E06", "t": 29, "actor": "QA", "kind": "start", "card": "test", "title": "통합 테스트 시작", "note": "알림을 켜고 저장한 뒤 화면의 상태가 유지되는지 검사합니다.", "refs": ["E04", "E05"], "actorType": "ai"},
    {"id": "E07", "t": 34, "actor": "QA", "kind": "failure", "card": "test", "title": "통합 테스트 1건 실패", "note": "알림을 켰지만 저장 후 스위치 값이 undefined입니다.", "source": "notifications.spec.ts · 24", "raw": "Expected: true\nReceived: undefined\n\n11 passed · 1 failed", "refs": ["E04", "E05"], "actorType": "ai"},
    {"id": "E08", "t": 38, "actor": "리드", "kind": "proposal", "card": "decision", "title": "화면 수정 제안", "note": "기존 API를 유지하고 화면에서 enabled를 읽도록 제안했습니다.", "why": "서버는 enabled를 반환하지만 화면은 notificationEnabled를 읽습니다. 화면만 바꾸면 다른 API 사용처의 응답 형식을 유지할 수 있습니다.", "alternative": "서버가 notificationEnabled를 반환하도록 변경합니다. 기존 사용처에 미치는 영향은 확인되지 않았습니다.", "refs": ["E07", "E04", "E05"], "actorType": "ai"},
    {"id": "E09", "t": 42, "actor": "리드", "kind": "blocked", "card": "decision", "title": "담당자 결정 대기", "note": "응답 필드가 달라 테스트 1건이 실패했습니다. 어느 쪽을 수정할지 결정이 필요합니다.", "refs": ["E08"], "planned": "통합 테스트 재실행", "actorType": "ai", "plannedCard": "retry"},
    {"id": "E10", "t": 46, "actor": "담당자", "kind": "resolved", "card": "decision", "title": "화면 수정으로 결정", "note": "담당자가 서버 응답을 유지하고 화면을 수정하기로 결정했습니다.", "refs": ["E09"], "actorType": "human", "resolves": ["E09"]},
    {"id": "E11", "t": 52, "actor": "Frontend", "kind": "fixed", "card": "ui", "title": "화면 필드 수정 완료", "note": "화면이 서버와 같은 enabled 필드를 읽도록 수정했습니다.", "source": "NotificationSwitch.tsx · 38", "raw": "setChecked(data.enabled)", "refs": ["E10"], "actorType": "ai", "supersedes": ["E05"]},
    {"id": "E12", "t": 56, "actor": "QA", "kind": "start", "card": "retry", "title": "통합 테스트 재실행", "note": "변경한 화면에서 알림 저장 동작을 다시 검사합니다.", "refs": ["E11"], "actorType": "ai"},
    {"id": "E13", "t": 60, "actor": "QA", "kind": "passed", "card": "retry", "title": "전체 테스트 통과", "note": "알림 저장을 포함해 12건 모두 통과했습니다. 병합은 이 기록에 포함되지 않습니다.", "source": "notifications.spec.ts · rerun", "raw": "12 passed · 0 failed", "refs": ["E12", "E07"], "actorType": "ai", "resolves": ["E07"]},
  ],
};

export const expirySession: Session = {
  id: "expiry",
  events: [
    { id: "config", t: 1, actor: "Worker", actorType: "ai", card: "cache", kind: "evidence",
      title: "캐시 만료 설정", note: "60초 만료를 설정했습니다.", raw: "ttlMs = 60" },
    { id: "miss", t: 2.5, actor: "CI", actorType: "tool", card: "probe", kind: "failure",
      title: "캐시 조기 만료", note: "1초 뒤 캐시가 비었습니다.", refs: ["config"] },
    { id: "units", t: 3, actor: "Worker", actorType: "ai", card: "review", kind: "proposal",
      title: "단위 변환 제안", note: "초를 밀리초로 변환합니다.", refs: ["miss"] },
    { id: "gate", t: 5, actor: "Worker", actorType: "ai", card: "review", kind: "blocked",
      title: "만료 정책 확인 대기", note: "60초 유지 여부를 확인합니다.", refs: ["units"],
      planned: "캐시 재검사", plannedCard: "check" },
    { id: "accept", t: 7, actor: "Owner", actorType: "human", card: "review", kind: "resolved",
      title: "60초 유지 결정", note: "변환을 승인했습니다.", resolves: ["gate"] },
    { id: "convert", t: 7, actor: "Worker", actorType: "ai", card: "cache", kind: "fixed",
      title: "단위 수정", note: "밀리초로 변환했습니다.", raw: "ttlMs = 60000",
      refs: ["accept"], supersedes: ["config"] },
    { id: "run", t: 8, actor: "CI", actorType: "tool", card: "check", kind: "start",
      title: "재검사 시작", note: "만료 시점을 측정합니다.", refs: ["convert"] },
    { id: "verified", t: 9, actor: "CI", actorType: "tool", card: "check", kind: "passed",
      title: "캐시 검사 통과", note: "60초 후 만료됐습니다.", refs: ["run"], resolves: ["miss"] },
  ],
};
