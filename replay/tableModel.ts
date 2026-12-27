import type { Projection, ReplayEvent } from "./model.ts";

export type Slot = "api" | "ui" | "test" | "decision" | "retry";

// Layout roles for the two sample sessions. Keep the source card key for inspection.
const slots = new Map<string, Slot>([
  ["api","api"], ["ui","ui"], ["test","test"], ["decision","decision"], ["retry","retry"],
  ["cache","ui"], ["probe","test"], ["review","decision"], ["check","retry"],
]);

export function rejectedDecision(e: ReplayEvent) {
  return e.kind === "resolved" && !e.resolves?.length;
}

// Projection retains the original claim. Never label it as confirmed in the UI.
export function displayEvent(e: ReplayEvent): ReplayEvent {
  return rejectedDecision(e)
    ? { ...e, title: "미확정 결정 기록", note: "유효한 결정으로 확인되지 않았습니다." }
    : e;
}

export function tableModel(p: Projection) {
  const rows = [];
  for (const state of p.cards.values()) {
    const slot = slots.get(state.card);
    const decision = p.decisions.get(state.card);
    const open = p.openFailures.filter(e => e.card === state.card);
    const latest = state.latest && rejectedDecision(state.latest)
      ? [...state.history].reverse().find(e => e.kind !== "resolved") ?? state.latest
      : state.latest;
    const source = open.at(-1) ?? decision?.decision ?? decision?.blocked ?? decision?.proposal ??
      (state.status === "planned" ? state.plan : latest);
    if (!slot || !source) continue;
    const event = displayEvent(source);
    const failure = event.kind === "failure";
    const solved = failure && p.resolvedBy.has(event.id);
    const previous = state.history.find(e => p.supersededBy.get(e.id)?.id === event.id);
    const planned = state.status === "planned";
    const passed = state.status === "passed";
    const generic = slot !== state.card;
    const tests = event.raw?.match(/(\d+) passed · (\d+) failed/);
    let title = event.title, detail = event.note, status = "진행 중";
    if (state.status === "unresolved") {
      status = "결정 미확정";
    } else if (failure) {
      if (!generic && state.history.filter(e => e.kind === "failure").length === 1) title = "최초 검증 실패";
      status = solved ? (tests ? `${tests[2]}건 실패 · 이후 해결` : "실패 · 이후 해결") : open.length > 1 ? `미해결 실패 ${open.length}건`
        : tests ? `${tests[2]}건 실패 · ${tests[1]}건 통과` : "실패";
    } else if (slot === "api" || slot === "ui") {
      const api = slot === "api";
      if (!generic) {
        title = api ? "저장 API 구현" : "설정 화면 연결";
        detail = state.status === "start" ? (api ? "알림 설정 저장" : "알림 스위치 연동")
          : previous ? "notificationEnabled → enabled" : api ? "enabled" : "notificationEnabled";
      } else detail = event.raw ?? event.note;
      status = state.status === "fixed" ? "수정 완료" : state.status === "start" ? "진행 중" : "완료";
    } else if (decision) {
      title = decision.decision?.title ?? (generic ? event.title : "수정 방향 선택");
      detail = decision.proposal ? "AI 제안 · " + decision.proposal.note : event.note;
      status = decision.status === "pending" ? "담당자 결정 대기" :
        decision.status === "decided" ? "담당자 결정 기록" : "AI 제안";
    } else if (planned) {
      title = event.planned ?? event.title;
      detail = p.resolvedBy.has(event.id) ? ([...p.supersededBy.values()].some(fix => fix.refs?.includes(p.resolvedBy.get(event.id)!.id)) ? "수정 완료" : "수정 후 진행") : "방향 결정과 수정 후 진행";
      status = "조건 대기 · 미실행";
    } else if (passed) {
      if (!generic) { title = "재검증 통과"; detail = "알림 저장 동작 정상"; }
      status = tests ? `${tests[1]}건 통과` : "통과";
    } else if (slot === "retry") status = "재검증 중";
    rows.push({ slot, key: state.card, event, title, detail, status, failure, solved, planned, passed });
  }
  return rows;
}

// Future events supply navigation times only.
export function bounds(events: readonly ReplayEvent[], seconds: number) {
  let duration = 0, nextSeconds: number | undefined;
  for (const { t } of events) {
    const s = t * 60;
    duration = Math.max(duration, s);
    if (s > seconds && (nextSeconds === undefined || s < nextSeconds)) nextSeconds = s;
  }
  return { duration, nextSeconds };
}
