import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
const root=process.env.PD_TEST_PLUGIN||fileURLToPath(new URL('./plugins/plan-deck/',import.meta.url))
const env={...process.env,PLAN_DECK_HOME:mkdtempSync(join(tmpdir(),'pd-test-'))}
test('real stdio + board: hook, stage, decision, conflict, completion',async t=>{
 const hook=spawn(process.execPath,[join(root,'hook.mjs')],{env})
 hook.stdin.end(JSON.stringify({hook_event_name:'UserPromptSubmit',session_id:'unit',cwd:'/example',prompt:'SECRET_PROMPT'}))
 let out=''
 for await(const chunk of hook.stdout)out+=chunk
 const runId=JSON.parse(out).hookSpecificOutput.additionalContext.match(/[a-f0-9-]{36}/)[0]
 const child=spawn(process.execPath,[join(root,'server.mjs')],{env})
 t.after(()=>child.stdin.end())
 const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]()
 let n=0
 async function call(name,args){
  child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++n,method:'tools/call',params:{name,arguments:args}})+'\n')
  const {result}=JSON.parse((await lines.next()).value)
  if(result.isError)throw Error(result.content[0].text)
  return JSON.parse(result.content[0].text)
 }
 const {id,url:automatic}=await call('deck_start',{goal:'visible test',runId})
 assert.equal(id,runId)
 assert.equal(automatic,undefined)
 assert.equal((await call('deck_history',{list:true}))[0].id,id)
 const {url}=await call('deck_open',{runId})
 const {origin,hash}=new URL(url)
 const headers={authorization:'Bearer '+hash.slice(1),origin}
 assert.equal((await fetch(origin+'/state')).status,403)
 await call('deck_update',{title:'test',detail:'sample',stage:'test',status:'done'})
 const {key}=await call('deck_decide',{question:'which?',options:['one','two']})
 await assert.rejects(call('deck_complete',{summary:'early'}))
 const reply=call('deck_wait',{key})
 const choose=()=>fetch(origin+'/choice/'+key+'/1',{method:'POST',headers})
 assert.deepEqual((await Promise.all([choose(),choose()])).map(r=>r.status).sort(),[200,409])
 assert.equal((await reply).title,'two')
 const done=await call('deck_complete',{summary:'done'})
 assert.equal(done.cards.length,4)
 assert.deepEqual((await call('deck_history',{runId})).cards,done.cards)
 assert.match((await import('node:fs')).readFileSync(done.image,'utf8'),/<svg.*viewBox=/)
 const data=await fetch(origin+'/state',{headers}).then(r=>r.text())
 assert(!data.includes('SECRET_PROMPT'))
 await call('deck_start',{goal:'history',queryOnly:true})
 const page=await call('deck_history',{overview:true})
 assert.equal(page.cards.length,1)
 const selected=page.cards[0].id
 assert.equal((await call('deck_history',{runId:selected})).id,runId)
 assert.equal((await call('deck_open',{runId:selected})).url,url)
 await call('deck_complete',{summary:'history returned',outcome:'success'})
 assert.equal((await call('deck_history',{overview:true})).cards.length,1)
 assert.deepEqual(JSON.parse(data).events.map(e=>e.kind),['prompt','stage','ask','answer','complete'])
})
