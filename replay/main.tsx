import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ReplayTable, ReplayTimeline } from "./ReplayTable.tsx";
import { snapshot, initialPlayback } from "./snapshot.ts";
import { bounds } from "./tableModel.ts";
import { ReplayViewport } from "./inspection/index.tsx";
import { inspectionRecords } from "./inspectionRecords.ts";
import { handoffSession, expirySession } from "./samples.ts";
import type { ViewerState } from "./model.ts";
import { Header } from "./Header.tsx";
import { CircleCheck, Compass, Hand, Mouse, MousePointer2, UserRound } from "lucide-react";
import "./shell.css";

type Playback = Pick<ViewerState, "seconds" | "playing" | "speed">;

function ReplayShell() {
  const session = new URLSearchParams(location.search).get("sample") === expirySession.id
    ? expirySession : handoffSession;
  const [clock, setClock] = useState<Playback>(() => ({
    ...initialPlayback,
    seconds: (session.events.find(e => e.kind === "blocked")?.t ?? 0) * 60,
  }));
  const { seconds, playing, speed } = clock;
  const { projection, headline } = snapshot(clock, session);
  const range = bounds(session.events, seconds);
  const { duration } = range;
  useEffect(() => {
    if (!playing) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const delta = (now - previous) * speed / 1000;
      previous = now;
      setClock(c => {
        if (!c.playing) return c;
        const seconds = Math.min(duration, c.seconds + delta);
        return { ...c, seconds, playing: seconds < duration };
      });
    }, 50);
    return () => clearInterval(timer);
  }, [playing, speed, duration]);

  function seek(seconds: number) {
    setClock(c => ({ ...c, seconds, playing: false }));
  }
  function step(direction: -1 | 1) {
    const prev = projection.events.filter(e => e.t * 60 < seconds).at(-1);
    if (direction < 0 && prev) seek(prev.t * 60);
    if (direction > 0 && range.nextSeconds !== undefined) seek(range.nextSeconds);
  }
  function toggle() {
    setClock(c => ({...c, playing: !c.playing, seconds: c.seconds >= duration ? 0 : c.seconds}));
  }

  const pause = () => setClock(c => ({...c, playing: false}));
  const done = headline?.kind === "passed" && !projection.openFailures.length;
  const pending = headline?.kind === "blocked";
  const handoff = session.id === handoffSession.id && session.id === "notifications";
  return <main className="pd-shell">
    <Header projection={projection} pause={pause} seek={seek}
      context={handoff ? "orbit-web / PR #128" : session.id}/>
    <section className="pd-table" aria-label="작업 테이블">
      <div className="pd-summary">
        <h1>{handoff ? "알림 설정 API 연동" : session.id === "expiry" ? "캐시 만료 설정" : "세션 기록"}</h1>
        {headline && <strong className={done ? "complete" : ""}>
          {pending && <UserRound size={15}/>}{done && <CircleCheck size={15}/>}
          {pending ? "판단 대기" : done ? "검증 완료" : headline.title}
        </strong>}
        <p>{headline?.note}</p>
        {projection.warnings.map((w,i) => <p key={i}>{w}</p>)}
      </div>
      <ReplayViewport records={inspectionRecords(projection)} seconds={seconds}
        pause={pause} seek={seek} step={step} toggle={toggle}>
        {({zoom, cardProps}) => <ReplayTable projection={projection} compact={zoom < 0.68} cardProps={cardProps}/>}
      </ReplayViewport>
      <div className="pd-guide"><Hand/>드래그로 이동<Mouse/>휠로 확대·축소<MousePointer2/>카드 선택으로 상세 보기</div>
      <Compass className="pd-compass" aria-hidden="true" strokeWidth={0.65}/>
    </section>
    <ReplayTimeline {...clock} {...range} events={projection.events}
      onSeek={seek} onSpeed={speed => setClock(c => ({...c, speed}))}
      onToggle={toggle}/>
  </main>;
}

createRoot(document.getElementById("replay-root")!).render(<ReplayShell />);
