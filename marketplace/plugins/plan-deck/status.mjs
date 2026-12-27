export const outcomes=['success','partial','failed','cancelled']
export const labels={success:'성공',partial:'일부 실패',failed:'실패',cancelled:'취소',ended:'종료',waiting:'선택 대기',running:'진행 중',done:'완료',recovered:'복구 확인'}

export function summarize(log){
 const last=log.at(-1)
 const end=log.findLast(e=>e.kind==='complete')
 const decision=log.findLast(e=>['ask','answer'].includes(e.kind))
 const failures=log.filter(e=>e.status==='failed')
 const recovered=Boolean(failures.length&&end?.recovery)
 let status=end?.outcome??'running'
 if(end&&!end.outcome)status='ended'
 if(!end){
  if(decision?.kind==='ask')status='waiting'
  else if(decision?.cancelled)status='cancelled'
  else if(last?.kind==='stop')status='ended'
 }
 if(status==='success'&&failures.length&&!recovered)status='partial'
 const warning=failures.length&&!recovered?(status==='ended'?'실패 이력 있음':'미해결 실패')+' · '+failures.at(-1).title:undefined
 return {status,summary:end?.title??log.findLast(e=>e.kind!=='stop')?.title,warning,recovery:end?.recovery}
}
