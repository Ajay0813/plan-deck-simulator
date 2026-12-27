import React, { useRef, useState } from "react";
import { CircleHelp, GitBranch, History, Layers, List, X } from "lucide-react";
import type { Projection } from "./model.ts";
import { displayEvent } from "./tableModel.ts";
import { replayTime } from "./ReplayTable.tsx";

interface Props {
  context: string;
  projection: Projection;
  pause: () => void;
  seek: (seconds: number) => void;
}

export function Header({context, projection, pause, seek}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"history" | "help">();
  function open(view: "history" | "help") {
    pause();
    setMode(view);
    dialog.current?.showModal();
  }
  return <header className="pd-head">
    <a href="../" aria-label="시뮬레이터 열기"><Layers size={28}/>Plan Deck</a>
    <span className="pd-context"><GitBranch size={16}/>{context}</span>
    <strong><History size={16}/>기록 재생 · 읽기 전용</strong>
    <button onClick={()=>open("history")}><List size={16}/>이벤트 기록</button>
    <button aria-label="사용법" onClick={()=>open("help")}><CircleHelp size={19}/></button>
    <dialog ref={dialog} aria-labelledby="pd-dialog-title" onClose={()=>setMode(undefined)}>
      <div><h2 id="pd-dialog-title">{mode==="help" ? "재생 사용법" : "이벤트 기록"}</h2>
        <button aria-label="닫기" onClick={()=>dialog.current?.close()}><X size={20}/></button></div>
      {mode==="history" && <>
        <p>{replayTime(projection.seconds)}까지 공개된 기록 {projection.events.length}개 · 선택하면 해당 시점으로 이동합니다.</p>
        {[...projection.events].reverse().map(event=>
          <button className="pd-log" key={event.id} onClick={()=>{
            dialog.current?.close();
            seek(event.t*60);
          }}><time>{replayTime(event.t*60)}</time>{displayEvent(event).title}<small>{event.id}</small></button>)}
      </>}
      {mode==="help" && <>
        <p>겹친 카드는 작업 이력, 점선 카드는 아직 실행하지 않은 계획입니다. 금색 마름모는 현재 판단이나 결과를 표시합니다.</p>
        <p>빈 곳을 드래그해 이동하고 휠로 확대하세요. F는 전체 보기, +와 −는 확대와 축소, Shift와 방향키는 이동입니다.</p>
        <p>좌우 방향키로 이전·다음 기록을 탐색하세요. 테이블에서 스페이스바로 재생하거나 멈출 수 있습니다.</p>
        <p>Tab으로 카드를 찾아 Enter로 엽니다. 상세에서 Backspace로 돌아가고 Esc로 닫습니다.</p>
      </>}
    </dialog>
  </header>;
}
