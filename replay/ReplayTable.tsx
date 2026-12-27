import React from 'react'
import { Play, Pause, SkipBack, SkipForward, Server, Monitor, TriangleAlert, UserRound, RefreshCw, CircleCheck, Lock, ChevronRight, GitFork } from 'lucide-react'
import './table.css'

import type { Projection, ReplayEvent as ReplayRecord } from './model.ts'
import { tableModel, rejectedDecision, displayEvent } from './tableModel.ts'

export function replayTime(seconds: number) {
  const n = Math.max(0, Math.floor(seconds))
  return [Math.floor(n / 60), n % 60].map(v => String(v).padStart(2, '0')).join(':')
}
const time = (event: ReplayRecord) => replayTime(event.t * 60)
export interface TableProps {
  projection: Projection
  compact?: boolean
  cardProps: (id: string, card: string) => React.ButtonHTMLAttributes<HTMLButtonElement>
}

export function ReplayTable(props: TableProps) {
  const rows = tableModel(props.projection)
  const has = (slot: string) => rows.some(row => row.slot === slot)
  const api = has('api'), ui = has('ui'), test = has('test'), decision = has('decision')
  const next = rows.find(row => row.slot === 'retry')
  const retry = next && !next.planned
  const cards = rows.map(({slot, key, event, title, detail, status, failure, solved, planned, passed}) => {
    const config = {
      api: ['BACKEND', <Server/>, 0, ''],
      ui: [key === 'ui' ? 'FRONTEND' : 'CONFIG', <Monitor/>, 1, ''],
      test: ['EVIDENCE', failure ? <TriangleAlert/> : <RefreshCw/>, failure ? 2 : 4, failure && !solved ? 'failed' : ''],
      decision: ['DECISION', <GitFork/>, 3, 'choice'],
      retry: [passed ? 'OUTCOME' : 'NEXT', passed ? <CircleCheck/> : <RefreshCw/>, passed ? 5 : 4, planned ? 'planned' : '']
    } as const satisfies Record<string, readonly [string, React.ReactNode, number, string]>
    const [label, icon, plate, tone] = config[slot]
    const highlight = passed && !props.projection.openFailures.length ||
      slot === 'decision' && props.projection.decisions.get(key)?.status === 'pending'
    return (
      <button type="button" key={key} data-card={key} data-slot={slot} data-event={event.id}
        data-highlight={highlight || undefined} className={`pd-card ${tone}`} {...props.cardProps(event.id, key)}>
        <span className="pd-meta">{icon}{label}<span>{planned ? '예정' : event.id}</span></span>
        <span aria-hidden="true" className="pd-print" style={{backgroundPosition:
          `${plate % 2 * 100}% ${Math.floor(plate / 2) * 50}%`}} />
        <strong>{title}</strong>
        <span className="pd-detail">{detail}</span>
        <span className="pd-state">
          {slot === 'decision' ? <UserRound/> : planned ? <Lock/> :
            rejectedDecision(event) || (failure && !solved) ? <TriangleAlert/> : event.kind === 'start' ? <RefreshCw/> : <CircleCheck/>}
          {status}<span>{planned ? '' : time(event)}</span>
        </span>
        {slot === 'decision' && <span className="pd-inspect">판단 근거 보기 <ChevronRight/></span>}
      </button>)
  })
  return <div className="pd-world" data-compact={props.compact}>
    <svg aria-hidden="true" viewBox="0 0 1170 518">
      {test && api && <path d="M217 132 H248 C300 132 265 230 340 230 l-6 -5 m6 5 -6 5"/>}
      {test && ui && <path d="M217 386 H248 C300 386 265 288 340 288 l-6 -5 m6 5 -6 5"/>}
      {test && decision && <path d="M558 259 H670 l-6 -5 m6 5 -6 5"/>}
      {decision && next && <path strokeDasharray={retry ? undefined : '6 5'} d="M908 259 H974 l-6 -5 m6 5 -6 5"/>}
    </svg>
    {cards.length ? cards : <span>{props.projection.events.at(-1)?.title ?? '표시할 기록이 없습니다'}</span>}
  </div>
}

const marks: Record<string,string> = {failure:'▲', proposal:'◇', resolved:'◆', fixed:'✎', passed:'✓'}
const labels: Record<string,string> = {
  resolved:'사람의 결정', fixed:'코드 수정', proposal:'제안', blocked:'결정 대기',
  failure:'실패', passed:'통과', start:'시작', evidence:'근거', unresolved:'미확정'
}
export interface TimelineProps {
  events: readonly ReplayRecord[]
  seconds: number
  nextSeconds?: number
  duration: number // seconds
  playing: boolean
  speed: number
  onToggle: () => void
  onSeek: (seconds: number) => void
  onSpeed: (speed: number) => void
}
export function ReplayTimeline(props: TimelineProps) {
  const {duration, playing, speed, onSeek} = props
  const seconds = Math.max(0, Math.min(duration, props.seconds))
  const seen = props.events
  const markers = new Map<number, {kind:string; title:string}[]>()
  for (const event of seen) {
    const group = markers.get(event.t) ?? []
    group.push({kind:rejectedDecision(event) ? "unresolved" : event.kind, title:displayEvent(event).title})
    markers.set(event.t, group)
  }
  const chapters = new Map<number,string>()
  for (const e of seen) {
    const label = e === seen[0] ? '시작' : e.kind === 'evidence' ? '구현'
      : e.kind === 'failure' ? '실패' : e.kind === 'blocked' ? '판단'
      : e.kind === 'start' && seen.some(plan => plan.plannedCard === e.card && plan.t <= e.t) ? '재검증'
      : e.kind === 'passed' ? '완료' : undefined
    if (label && !Array.from(chapters.values()).includes(label)) chapters.set(e.t,label)
  }
  const prev = seen.filter(e => e.t * 60 < seconds).at(-1)
  const next = props.nextSeconds
  const position = (s: number) => 100 * s / (duration || 1)
  return <div className="pd-bar" role="group" aria-label="기록 재생">
    <button type="button" aria-label="이전 기록" disabled={!prev} onClick={() => prev && onSeek(prev.t*60)}><SkipBack size={18}/></button>
    <button type="button" className="pd-play" aria-label={playing ? '일시정지' : '재생'} onClick={props.onToggle}>{playing ? <Pause size={20} fill="currentColor"/> : <Play size={20} fill="currentColor"/>}</button>
    <button type="button" aria-label="다음 기록" disabled={next === undefined} onClick={() => next !== undefined && onSeek(next)}><SkipForward size={18}/></button>
    <span>{replayTime(seconds)} / {replayTime(duration)}</span>
    <div className="pd-track">
      <input type="range" min={0} max={duration} value={seconds} aria-label="재생 위치"
        aria-valuetext={replayTime(seconds)} onChange={e => onSeek(e.currentTarget.valueAsNumber)}
        style={{background: `linear-gradient(to right,#f1cc84 ${position(seconds)}%,#55726d 0) center / 100% 3px no-repeat`}}/>
      {Array.from(markers, ([minute, group]) => {
        const x = position(minute*60)
        const text = replayTime(minute*60) + ' · ' + group.map(({kind,title}) =>
          group.length > 1 ? labels[kind] + ' · ' + title : title).join(' · ')
        return <button key={minute} type="button" className="pd-mark" data-kind={group[0].kind}
          style={{left:x+'%'}} aria-label={text} onClick={() => onSeek(minute*60)}>
          <b aria-hidden="true">{group.map(({kind},i) =>
            <i key={i} data-kind={kind}>{marks[kind] ?? '●'}</i>)}</b>
          {chapters.has(minute) && <em aria-hidden="true">{chapters.get(minute)}</em>}
          <span aria-hidden="true" style={{transform:`translateX(-${x}%)`}}>{text}</span>
        </button>
      })}
    </div>
    <select aria-label="재생 속도" value={speed} onChange={e => props.onSpeed(Number(e.target.value))}>
      {[...new Set([1,4,8,16,32,60,speed])].map(n => <option key={n} value={n}>{n}×</option>)}
    </select>
  </div>
}
