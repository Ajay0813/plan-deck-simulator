import {boardHTML} from './board.mjs'
import {instructions,validate,operations} from './cards.mjs'
import {connect} from 'node:net'
import {execFile} from 'node:child_process'
const dynamic=process.argv.includes('--dynamic')
import http from 'node:http'
import {lookup} from 'node:dns/promises'
import {randomBytes} from 'node:crypto'
import {appendFileSync,mkdirSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {fixture} from './hosts.mjs'
import {turn} from './codex.mjs'
const key=()=>randomBytes(12).toString('hex')
const system=process.argv.includes('--system')
const timeoutMs=system?270000:1800000
const prompt=process.argv[2]||'테스트 도메인 접속 장애를 진단해 줘.'
const id=key(), token=key(), f=fixture(id,system)
const state={dynamic,prompt,system,host:f.host,revision:0,events:[],choices:[],status:'준비 중'}
mkdirSync('output',{recursive:true})
function record(title,detail=''){
  const event={time:new Date().toISOString(),title,detail}
  state.events.push(event)
  console.log(title,detail)
  appendFileSync('output/'+id+'.jsonl',JSON.stringify(event)+'\n')
}
const labels={server:'서버 직접 접속',hosts:'주소와 hosts 대조',fix:'테스트 항목 수정 및 재검증',stop:'종료 및 원상 복구'}
let capability,ending=false,timer
const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',()=>r(s.address().port)))
const target=http.createServer((q,r)=>r.end('healthy-'+id))
const port=await listen(target)
async function resolve(){
  const ip=system?(await lookup(f.host,{family:4})).address:f.line()?.split(' ')[0]
  if(!['127.0.0.1','127.0.0.2'].includes(ip))throw Error('unexpected address')
  return ip
}
async function probe(ip){
  try{
    const res=await fetch('http://'+ip+':'+port,{signal:AbortSignal.timeout(1500)})
    return (await res.text())==='healthy-'+id?'HTTP 200':'unexpected response'
  }catch(e){return e.cause?.code||e.name}
}
async function observe(action){
  if(action==='tcp')return new Promise(resolve=>{
    const socket=connect(port,'127.0.0.1')
    const finish=v=>{socket.destroy();resolve('127.0.0.1 TCP '+v)}
    socket.setTimeout(1500,()=>finish('timeout')).once('connect',()=>finish('connected')).once('error',e=>finish(e.code))
  })
  if(action==='server')return '127.0.0.1 → '+await probe('127.0.0.1')
  let ip=await resolve()
  if(action==='hosts')return '조회 결과 '+ip+' / hosts 항목 '+f.line()+' / 서버 주소 127.0.0.1'
  return f.host+' → '+ip+' → '+await probe(ip)
}
async function end(message){
  if(ending)return
  ending=true
  clearTimeout(timer)
  state.choices=[]
  state.status='원상 복구 중'
  capability=null
  try{
    const same=await f.stop()
    record(message,same?'hosts 원본 일치':'전용 항목 제거됨 · 다른 변경 확인 필요')
    state.status=same?'테스트 종료 · 원본 일치':'다른 변경 확인 필요'
    if(!same)process.exitCode=1
  }catch(e){record('복구 오류',e.message);state.status='복구 점검 필요';process.exitCode=1}
  target.close()
  setTimeout(()=>board.close(),15000)
}
const completed=new Set()
async function step(a){
  try{
    if(a==='stop')return end('사용자 종료')
    if(a==='fix'){
      await f.fix()
      for(let i=0;i<20 && await resolve()!=='127.0.0.1';i++)await wait(250)
    }
    const steps=a.split('+')
    if(dynamic){
      for(const k of steps)completed.add(k)
      if(a==='fix')state.status='수정 후 검증 중'
    }
    const name='plan_'+steps.join('_')
    const cap={path:'/mcp/'+key(),action:a}
    capability=cap
    record('Codex 시작',name)
    let answer,proposal
    if(dynamic){
      const context=JSON.stringify({prompt,host:f.host,steps,history:state.events.filter(e=>['카드 확정','MCP 관측'].includes(e.title))})
      for(let attempt=0;attempt<2;attempt++){
        answer=await turn(origin+cap.path,name,context,instructions(completed))
        if(ending)return
        if(!cap.result)throw Error('관측 없음')
        try{proposal=validate(answer,completed,await cap.result);break}
        catch(e){if(attempt)throw e;record('카드 재생성',e.message)}
      }
      answer=proposal.summary
    }else answer=await turn(origin+cap.path,name,a==='start'?prompt+' 대상 '+f.host:labels[a]+' · '+f.host)
    if(ending)return
    capability=null
    if(!cap.result)throw Error('MCP 미호출 '+answer)
    const result=await cap.result
    record('Codex 결과',answer)
    if(a==='start'&&!/127[.]0[.]0[.]2 → (ECONNREFUSED|TimeoutError|EHOSTUNREACH)$/.test(result))throw Error('예상한 장애를 재현하지 못함')
    if(a==='fix'){
      if(!result.endsWith('127.0.0.1 → HTTP 200'))throw Error('복구 확인 실패')
      return end('복구 검증 성공')
    }
    if(!dynamic)completed.add(a)
    state.status='선택 대기'
    state.revision++
    if(dynamic){
      state.choices=proposal.cards.map(c=>[c.steps.join('+'),c.title,c.why,c.evidence,c.steps.map(k=>operations[k]).join(' → ')])
      record('Codex 제안',proposal.cards)
      state.choices.push(['stop',labels.stop])
    }else state.choices=['server','hosts','fix','stop'].filter(x=>!completed.has(x)&&(x!=='fix'||completed.has('hosts'))).map(x=>[x,labels[x]])
    record('선택 대기',state.revision)
  }catch(e){process.exitCode=1;record('실행 오류',e.message);await end('중단')}
}
const html=boardHTML()
const board=http.createServer(async(q,r)=>{
  r.setHeader('Cache-Control','no-store')
  r.setHeader('Referrer-Policy','no-referrer')
  r.setHeader('Content-Security-Policy',"default-src 'self'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'")
  const fail=n=>{r.statusCode=n;r.end()}
  if(q.headers.host!==origin.slice(7))return fail(403)
  if(q.method==='POST'&&q.url===capability?.path&&!q.headers.origin){
    const cap=capability
    cap.result??=(async()=>{
      const rows=[]
      for(const k of cap.action.split('+')){
        const row=await observe(k)
        if(dynamic&&((k==='server'&&!row.endsWith('HTTP 200'))||(k==='hosts'&&(!row.startsWith('조회 결과 127.0.0.2 / hosts 항목 127.0.0.2 ')||!row.includes(f.host)))))throw Error('관측 조건 불일치')
        rows.push(row)
      }
      return rows.join('\n')
    })().then(v=>{record('MCP 관측',v);return v})
    try{r.end(await cap.result)}catch{fail(500)}
    return
  }
  if(q.method==='GET'&&q.url==='/'){r.setHeader('Content-Type','text/html; charset=utf-8');return r.end(html)}
  if(q.headers.authorization!=='Bearer '+token)return fail(403)
  if(q.method==='GET'&&q.url==='/state')return r.end(JSON.stringify(state))
  if(q.method!=='POST'||q.headers.origin!==origin)return fail(403)
  const a=state.choices.find(([x])=>q.url==='/choose/'+state.revision+'/'+x)?.[0]
  if(!a)return fail(409)
  const selected=state.choices.find(([x])=>x===a)
  state.choices=[]
  state.status='처리 중' 
  record('카드 확정',selected[1]+' · '+a)
  r.end('ok')
  void step(a)
})
const origin='http://127.0.0.1:'+await listen(board)
console.log(origin+'/#'+token)
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>void end(sig))
try{
  await f.start()
  if(dynamic){
    state.deadline=Date.now()+timeoutMs
    if(process.argv.includes('--open'))execFile('/usr/bin/open',[origin+'/#'+token])
  }
  timer=setTimeout(()=>end('제한 시간 종료'),timeoutMs)
  state.status='진단 중'
  await step('start')
}catch(e){process.exitCode=1;record('시작 실패',e.message);await end('중단')}
