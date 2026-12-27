export const operations={
 server:'서버 직접 HTTP 확인',hosts:'hosts와 조회 주소 비교',
 tcp:'서버 TCP 연결 확인',retry:'도메인 재접속',fix:'전용 hosts 항목 수정 후 HTTP 검증'
}
export function instructions(done){
 const allowed=Object.keys(operations).filter(k=>!done.has(k)&&k!=='fix')
 const ready=done.has('hosts')&&done.has('server')
 return `이번 MCP 결과와 이전 관측만 근거로 한국어로 작성. summary는 이번 관측과 그 의미 한 문장. cards는 사용자가 선택할 가치가 있는 서로 다른 다음 조사 방안 1~3개를 유용한 순으로 직접 설계. 첫 회에는 최소 두 가지. title은 구체적인 짧은 행동, why는 실제 관측값과 이 방법으로 판별할 내용을 연결한 한 문장. evidence는 이번 MCP 응답에서 연속된 문자열을 5자 이상 그대로 인용. steps는 방안별로 실행할 원자 연산 1~2개를 순서대로 조합. 허용 연산 ${JSON.stringify(Object.fromEntries(allowed.map(k=>[k,operations[k]])))}. ${done.has('fix')?'이미 수정 검증했으므로 cards는 빈 배열.':ready?'주소 불일치와 서버 정상 확인됨. 첫 카드로 반드시 ["fix"] 단독 조치 제안.':'서버 정상과 hosts 불일치를 모두 확인해야 수정 가능. 미확인인 server 또는 hosts 중 적어도 하나를 카드에 포함. fix 금지.'} 셸 명령 금지. 아직 수행하지 않은 작업은 사실로 쓰지 말 것.`
}
export function validate(raw,done,result){
 const {summary,cards}=JSON.parse(raw)
 const check=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n
 if(!check(summary,600)||!Array.isArray(cards)||cards.length>3)throw Error('카드 형식 오류')
 if(done.has('fix')){
   if(cards.length)throw Error('종료 후 추가 작업')
   return {summary,cards}
 }
 const seen=new Set()
 for(const c of cards){
   const {steps,title,why,evidence}=c
   if(!check(title,100)||!check(why,500)||!check(evidence,500)||evidence.trim().length<5||!result.includes(evidence))throw Error('관측 근거 불일치')
   if(!Array.isArray(steps)||!steps.length||steps.length>2||new Set(steps).size!==steps.length||
      steps.some(k=>typeof k!=='string'||!Object.hasOwn(operations,k)||done.has(k)))throw Error('허용되지 않은 작업')
   if(steps.includes('fix')&&(steps.length!==1||!done.has('hosts')||!done.has('server')))throw Error('수정 조건 미충족')
   const key=[...steps].sort().join(',')
   if(seen.has(key))throw Error('중복 제안')
   seen.add(key)
 }
 if(done.size===1&&cards.length<2)throw Error('첫 선택지 부족')
 const required=done.has('hosts')&&done.has('server')?['fix']:['hosts','server']
 if(!cards.some(c=>c.steps.some(k=>required.includes(k))))throw Error('필수 조사 누락')
 return {summary,cards}
}
