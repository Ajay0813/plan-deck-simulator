import {create,latest,add,events} from './store.mjs'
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
 console.log(JSON.stringify({hookSpecificOutput:{hookEventName:kind,additionalContext:'Plan Deck records silently. Use deck_start with runId '+id+' and goal. For history or board-only requests set queryOnly=true on deck_start. Use deck_history(overview:true,date?,cursor?) for recent jobs, runId for detail. Show the selected history instead of the query completion. Use deck_update for meaningful stages. Ask in chat. Use deck_open only on explicit browser request with the selected runId. Finish with deck_complete(summary,outcome) using success, partial, failed or cancelled. Supply recovery only after a successful test of every failure. Default to collapsible HTML cards. Use the visualize skill to copy the returned html fragment into this thread visualization directory and embed inline. Never open a browser for it. Fall back to image or text only when unavailable. No secrets, raw prompts, file contents or command output.'}}))
}else{
 const id=latest(thread)
 if(!id||events(id).some(e=>e.kind==='complete'))process.exit()
 if(kind==='Stop')add(id,{kind:'stop',title:'턴 종료'})
 else if(!/deck[_-]/i.test(e.tool_name||'')){
  const name=e.tool_name||'tool'
  const stage=/patch|edit|write/i.test(name)?'edit':/\b(test|pytest|vitest|build)\b/.test(String(e.tool_input?.command||''))?'test':'inspect'
  const label={inspect:'도구 실행',edit:'파일 변경',test:'테스트 실행'}[stage]
  add(id,{kind:'stage',source:'hook',stage,status:kind==='PreToolUse'?'running':e.error?'failed':'done',title:label,detail:name.slice(0,80)})
 }
}
