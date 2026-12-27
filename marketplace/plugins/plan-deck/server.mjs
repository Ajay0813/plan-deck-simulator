import {outcomes} from './status.mjs'
import {history,overview} from './cards.mjs'
import {createInterface} from 'node:readline'
import {randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {create,get,meaningful,recent,latest,rename,add,events,pending,serve} from './store.mjs'
const thread=process.env.CODEX_THREAD_ID||randomUUID()
let id
const str={type:'string',minLength:1,maxLength:300}
const stages=['inspect','plan','edit','test','review']
const defs={
 deck_open:['Open browser only on explicit user request. Defaults to current run.',{}],
 deck_history:['Display returned html inline using the visualize skill by default. Use overview=true for six recent jobs and nextCursor, cursor for more. Use runId for detail. Use list=true for recent runs, optionally date YYYY-MM-DD in local time.',{}],
 deck_start:['Start recording silently.',{goal:str}],
 deck_update:['Record one meaningful work stage and its factual status.',{stage:{type:'string',enum:stages},title:str,detail:str,status:{type:'string',enum:['running','done','failed']}}],
 deck_decide:['Ask a human to choose between 2-4 options on this board. Wait with deck_wait.',{question:str,options:{type:'array',items:str,minItems:2,maxItems:4}}],
 deck_wait:['Wait up to 20 seconds for the human decision.',{key:str}],
 deck_complete:['Finish this run and save its outcome. Prefer returned html for inline collapsible cards.',{summary:str}]
}
const tools=Object.entries(defs).map(([name,[description,properties]])=>({name,description,inputSchema:{type:'object',properties:{...properties},required:Object.keys(properties),additionalProperties:false},annotations:{readOnlyHint:name==='deck_wait',destructiveHint:false,openWorldHint:false}}))
tools.find(t=>t.name==='deck_start').inputSchema.properties.runId={type:'string',description:'Only supply the exact runId given by the Plan Deck prompt hook.'}
const optional=(name,fields)=>Object.assign(tools.find(t=>t.name===name).inputSchema.properties,fields)
optional('deck_start',{queryOnly:{type:'boolean',description:'Exclude history-only requests from overview'}})
optional('deck_complete',{outcome:{type:'string',enum:outcomes},recovery:{...str,description:'Evidence of successful recheck for all previous failures'}})
optional('deck_history',{overview:{type:'boolean'},cursor:str})
for(const tool of tools.filter(t=>['deck_open','deck_history'].includes(t.name))){
 tool.inputSchema.properties.runId=str
 if(tool.name==='deck_history')Object.assign(tool.inputSchema.properties,{list:{type:'boolean'},date:{type:'string'}})
}
const valid=x=>typeof x==='string'&&x.trim()&&x.length<=300
async function call(name,a){
 if(name==='deck_update'&&valid(a?.summary)&&!a.detail){
  const last=id&&events(id).findLast(e=>e.kind==='stage')
  a={...a,detail:a.summary,stage:a.stage||last?.stage,status:a.status||last?.status}
 }
 const def=Object.hasOwn(defs,name)&&defs[name]
 if(!def||Object.keys(def[1]).some(k=>k==='options'?(!Array.isArray(a[k])||a[k].length<2||a[k].length>4||!a[k].every(valid)||new Set(a[k]).size!==a[k].length):!valid(a[k])||def[1][k].enum&&!def[1][k].enum.includes(a[k])))throw Error('Invalid arguments for '+name+'; required fields: '+Object.keys(def?.[1]||{}).join(', '))
 if(name==='deck_history'&&a.overview){
  if(a.runId||a.list)throw Error('Choose one history mode')
  return overview({date:a.date,cursor:a.cursor,exclude:id&&!events(id).some(e=>e.kind==='complete')?id:undefined})
 }
 if(name==='deck_history'&&(a.list||a.date))return recent(a.date)
 if(name==='deck_history'||name==='deck_open'){
  const target=a.runId??id??latest(thread)
  if(!valid(target)||!get(target))throw Error('Unknown run')
  return name==='deck_open'?{url:await serve(target,true)}:history(target)
 }
 if(name==='deck_start'){
  if(a.runId){
   const r=typeof a.runId==='string'&&get(a.runId)
   if(!r||events(r.id)[0]?.kind!=='prompt'||events(r.id).some(e=>e.kind==='complete'))throw Error('Unknown hook run')
   id=r.id
  }
  const auto=latest(thread)
  if(!id&&auto&&events(auto).at(-1)?.kind==='prompt')id=auto
  if(id&&pending(id))throw Error('Resolve pending decision first')
  if(!id||events(id).some(e=>e.kind==='complete'))id=create(a.goal,thread)
  rename(id,a.goal)
  if(a.queryOnly===true&&!events(id).some(e=>e.kind==='query'))add(id,{kind:'query',title:'이력 조회'})
  return {id}
 }
 if(name==='deck_complete'&&id&&events(id).some(e=>e.kind==='complete'))return {ok:true,...history(id)}
 if(!id||events(id).some(e=>e.kind==='complete'))throw Error('Call deck_start first')
 if(name==='deck_wait'){
  if(!events(id).some(e=>e.kind==='ask'&&e.key===a.key))throw Error('Unknown decision')
  for(let n=0;n<80;n++){
   const result=events(id).find(e=>e.kind==='answer'&&e.key===a.key)
   if(result)return result
   await sleep(250)
  }
  return {pending:true}
 }
 if(pending(id))throw Error('Decision pending. Use deck_wait.')
 if(name==='deck_decide'){
  const key=randomUUID()
  add(id,{kind:'ask',key,title:a.question,options:a.options})
  return {key,pending:true}
 }
 if(name==='deck_update')add(id,{kind:'stage',source:'deck',stage:a.stage,title:a.title,detail:a.detail,status:a.status})
 else {
  const log=events(id).filter(meaningful)
  const outcome=a.outcome??(log.findLast(e=>e.kind==='answer')?.cancelled?'cancelled':'ended')
  if(a.outcome!==undefined&&!outcomes.includes(a.outcome))throw Error('Invalid outcome')
  const afterFailure=log.slice(log.findLastIndex(e=>e.status==='failed')+1)
  if(a.recovery!==undefined&&(!valid(a.recovery)||outcome!=='success'||!log.some(e=>e.status==='failed')||!afterFailure.some(e=>e.stage==='test'&&e.status==='done'&&e.source==='deck')))throw Error('Record a successful recheck first')
  const unresolved=log.some(e=>e.status==='failed')&&!a.recovery
  add(id,{kind:'complete',title:a.summary,outcome:unresolved&&outcome==='success'?'partial':outcome,recovery:a.recovery})
  return {ok:true,...history(id)}
 }
 return {ok:true}
}
for await(const line of createInterface({input:process.stdin})){
 let msg
 try{msg=JSON.parse(line)}catch{continue}
 const {method,id:rid,params}=msg
 if(rid===undefined)continue
 let result={}
 if(method==='initialize')result={protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'plan-deck',version:'0.1.0'}}
 else if(method==='tools/list')result={tools}
 else if(method==='tools/call'){
  try{result={content:[{type:'text',text:JSON.stringify(await call(params.name,params.arguments||{}))}]}}
  catch(e){result={isError:true,content:[{type:'text',text:e.message}]}}
 }else if(method!=='ping'){console.log(JSON.stringify({jsonrpc:'2.0',id:rid,error:{code:-32601,message:'Unknown method'}}));continue}
 console.log(JSON.stringify({jsonrpc:'2.0',id:rid,result}))
}
