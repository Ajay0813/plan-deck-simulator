import React, { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronRight, X } from "lucide-react";

export interface InspectionRecord {
  id: string;
  card: string;
  kind: string;
  title: string;
  note: string;
  t: number;
  actor?: string;
  rejected?: boolean;
  planned?: string;
  plannedCard?: string;
  proposalId?: string;
  decisionId?: string;
  resolvedBy?: string;
  supersededBy?: string;
  why?: string;
  alternative?: string;
  refs?: readonly string[];
  source?: string;
  raw?: string;
}

type Page = { id: string; raw?: boolean; returnKey?: string; scroll?: number };

export function Detail({
  records,
  id,
  card,
  close,
  seek,
}: {
  records: readonly InspectionRecord[];
  id: string;
  card?: string;
  close: () => void;
  seek: (seconds: number) => void;
}) {
  const [stack, setStack] = useState<Page[]>([{ id }]);
  const page = stack[stack.length - 1];
  const body = useRef<HTMLDivElement>(null);
  const restore = useRef<Page | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const parent = body.current!;
    const previous = restore.current;
    const trigger = Array.from(parent.querySelectorAll("button")).find(
      (b) => b.dataset.link === previous?.returnKey,
    );
    parent.scrollTop = previous?.scroll ?? 0;
    (trigger ?? heading.current)?.focus({ preventScroll: true });
    restore.current = null;
  }, [stack]);
  function back() {
    restore.current = page;
    setStack(stack.slice(0, -1));
  }
  function link(
    key: string,
    target: InspectionRecord,
    label: string,
    raw = false,
  ) {
    return (
      <button
        type="button"
        key={key}
        data-link={key}
        onClick={() =>
          setStack([
            ...stack,
            {
              id: target.id,
              raw,
              returnKey: key,
              scroll: body.current?.scrollTop,
            },
          ])
        }
      >
        <span>{target.id}</span>
        {label}
        <ChevronRight size={16} />
      </button>
    );
  }
  const current = records.find((r) => r.id === page.id);
  // A decision can be recorded outside the selected gate's own history.
  const gate = stack.length === 1 && current?.card !== card
    ? records.find(r => r.card === card && r.decisionId === current?.id) : undefined;
  // Only the card overview summarizes the projected decision. History
  // and linked records show their own note and direct links.
  const context = stack.length === 1 ? gate ?? current : undefined;
  const group = records.filter(r => r.card === context?.card);
  const planned = stack.length === 1 && card && card === current?.plannedCard;
  const proposal = context && records.find(r => r.id === context.proposalId);
  const decision = context && records.find(r => r.id === context.decisionId);
  const related = records.filter(r => r.id === current?.resolvedBy || r.id === current?.supersededBy);
  const evidence = proposal ?? current;
  const stamp = (r: InspectionRecord) => {
    const seconds = Math.floor(r.t * 60);
    return [Math.floor(seconds / 60), seconds % 60].map(v => String(v).padStart(2, "0")).join(":");
  };
  return (
    <aside
      className="rpi-detail"
      aria-label="기록 상세"
      onKeyDown={(e) => {
        if (e.key === "Backspace" && stack.length > 1) {
          e.preventDefault();
          back();
        }
      }}
    >
      <div className="rpi-head">
        {stack.length > 1 && (
          <button type="button" onClick={back}>
            <ArrowLeft size={16} />
            뒤로
          </button>
        )}
        {page.raw ? "이벤트 상세" : stack.length > 1 ? "근거 기록" : planned ? "예정된 작업" : proposal ? "판단 근거" : "카드 상세"}
        <button
          type="button"
          aria-label="상세 닫기"
          title="닫기 (Esc)"
          onClick={close}
        >
          <X size={19} />
        </button>
      </div>
      <div className="rpi-content" ref={body}>
        <h2 tabIndex={-1} ref={heading}>
          {planned ? current?.planned : current?.title ?? "기록을 찾을 수 없습니다."}
        </h2>
        {current && (
          <>
            <small>
              {current.id} · {stamp(current)} · {current.actor} {!page.raw && current.source}
            </small>
            {planned ? (
              <>
                <p>예정된 작업 · 아직 실행되지 않았습니다.</p>
                {link("plan", current, current.title)}
                {related.map(r => link("related" + r.id, r, r.title))}
              </>
            ) : page.raw ? (
              <>
                <p>{current.note}</p>
                <h3>기록 원문</h3>
                <small>{current.source}</small>
                <pre>{current.raw ?? "원문 없음"}</pre>
                {!!current.refs?.length && <h3>참조 기록</h3>}
                {current.refs?.map(ref => {
                  const target = records.find(r => r.id === ref);
                  return target && link("ref" + ref, target, target.title, target.raw != null);
                })}
                <h3>재생 위치</h3>
                <button className="rpi-jump" onClick={()=>{close();seek(current.t*60)}}>{stamp(current)} 시점으로 이동</button>
              </>
            ) : (
              <>
                {current.rejected && <p>미확정 · 아래 내용은 유효한 결정으로 반영되지 않았습니다.</p>}
                {(!proposal || current.rejected) && <p>{current.note}</p>}

                {current.raw != null && link("raw", current, "원문 보기", true)}
                {proposal && (
                  <>
                    <h3>AI 제안 · {proposal.id}</h3>
                    <p>{proposal.note}</p>
                    <p className="rpi-verdict"><strong>사람의 결정 · </strong>
                      {decision
                        ? decision.id + " · " + decision.note
                        : "미결정"}
                    </p>
                  </>
                )}
                {!!evidence?.refs?.length && (
                  <>
                    <h3>{stack.length === 1 ? "근거" : "이 기록의 직접 참조"}</h3>
                    {evidence.refs.map((ref) => {
                      const target = records.find((r) => r.id === ref);
                      return target ? (
                        link("ref" + ref, target, target.title, target.raw != null)
                      ) : (
                        <p key={ref}>참조 기록을 찾을 수 없습니다.</p>
                      );
                    })}
                  </>
                )}
                {proposal && (
                  <>
                    <h3>제안 이유</h3>
                    <p>{proposal.why || "기록 없음"}</p>
                    <h3>대안</h3>
                    <p>{proposal.alternative || "기록 없음"}</p>
                  </>
                )}
                {related.map(r => link("related" + r.id, r,
                  (current.supersededBy === r.id ? "이후 수정" : "이후 해결") + " · " + stamp(r) + " · " + r.title))}
                {stack.length === 1 && group.some(r => r.id !== id) && (
                  <>
                    <h3>같은 카드의 다른 기록</h3>
                    {group
                      .filter((r) => r.id !== id)
                      .map((r) => link("history" + r.id, r, r.title))}
                  </>
                )}
              </>
            )}
          </>
        )}
        <footer>샘플 세션 · 읽기 전용</footer>
      </div>
    </aside>
  );
}
