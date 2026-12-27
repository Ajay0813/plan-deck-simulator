import {create,latest,add,serve,events} from './store.mjs'
import {basename} from 'node:path'
let data=''
for await(const chunk of process.stdin)data+=chunk
const e=JSON.parse(data)
const thread=e.session_id
if(!thread)process.exit()
const kind=e.hook_event_name
if(kind==='UserPromptSubmit'){
 const id=create(basename(e.cwd||'Codex')+' · Codex 작업',thread)
 add(id,{kind:'prompt',title:'요청 접수'})
 await serve(id,true)
 console.log(JSON.stringify({hookSpecificOutput:{hookEventName:kind,additionalContext:'Plan Deck board is open. Use deck_start with runId '+id+' and goal. Call deck_update with title, detail, stage (inspect|plan|edit|test|review) and status (running|done|failed). When a real choice is required, use deck_decide(question,options) and deck_wait(key) until answered. Never assume approval. Finish with deck_complete(summary). Use the user language. No secrets, raw prompts, file contents or command output.'}}))
}else{
 const id=latest(thread)
 if(!id||events(id).some(e=>e.kind==='complete'))process.exit()
 if(kind==='Stop')add(id,{kind:'stop',title:'턴 종료'})
 else if(!/deck[_-]/i.test(e.tool_name||'')){
  const name=e.tool_name||'tool'
  const stage=/patch|edit|write/i.test(name)?'edit':/\b(test|pytest|vitest|build)\b/.test(String(e.tool_input?.command||''))?'test':'inspect'
  const label={inspect:'도구 실행',edit:'파일 변경',test:'테스트 실행'}[stage]
  add(id,{kind:'stage',stage,status:kind==='PreToolUse'?'running':e.error?'failed':'done',title:label,detail:name.slice(0,80)})
 }
}
