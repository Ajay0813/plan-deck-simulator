import {createInterface} from 'node:readline'
import {randomUUID} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
import {create,get,latest,rename,add,events,pending,serve} from './store.mjs'
const thread=process.env.CODEX_THREAD_ID||randomUUID()
let id
const str={type:'string',minLength:1,maxLength:300}
const stages=['inspect','plan','edit','test','review']
const defs={
 deck_start:['Open a local illustrated work session. Return the board URL.',{goal:str}],
 deck_update:['Record one meaningful work stage and its factual status.',{stage:{type:'string',enum:stages},title:str,detail:str,status:{type:'string',enum:['running','done','failed']}}],
 deck_decide:['Ask a human to choose between 2-4 options on this board. Wait with deck_wait.',{question:str,options:{type:'array',items:str,minItems:2,maxItems:4}}],
 deck_wait:['Wait up to 20 seconds for the human decision.',{key:str}],
 deck_complete:['Finish this run and save its outcome.',{summary:str}]
}
const tools=Object.entries(defs).map(([name,[description,properties]])=>({name,description,inputSchema:{type:'object',properties,required:Object.keys(properties),additionalProperties:false},annotations:{readOnlyHint:name==='deck_wait',destructiveHint:false,openWorldHint:false}}))
tools.find(t=>t.name==='deck_start').inputSchema.properties.runId={type:'string',description:'Only supply the exact runId given by the Plan Deck prompt hook.'}
const valid=x=>typeof x==='string'&&x.trim()&&x.length<=300
async function call(name,a){
 if(name==='deck_update'&&valid(a?.summary)&&!a.detail){
  const last=id&&events(id).findLast(e=>e.kind==='stage')
  a={...a,detail:a.summary,stage:a.stage||last?.stage,status:a.status||last?.status}
 }
 const def=Object.hasOwn(defs,name)&&defs[name]
 if(!def||Object.keys(def[1]).some(k=>k==='options'?(!Array.isArray(a[k])||a[k].length<2||a[k].length>4||!a[k].every(valid)||new Set(a[k]).size!==a[k].length):!valid(a[k])||def[1][k].enum&&!def[1][k].enum.includes(a[k])))throw Error('Invalid arguments for '+name+'; required fields: '+Object.keys(def?.[1]||{}).join(', '))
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
  return {id,url:await serve(id,!a.runId)}
 }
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
 if(name==='deck_update')add(id,{kind:'stage',stage:a.stage,title:a.title,detail:a.detail,status:a.status})
 else add(id,{kind:'complete',title:a.summary})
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
