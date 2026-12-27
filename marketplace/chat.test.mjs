import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,mkdirSync,renameSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
const root=process.env.PD_TEST_PLUGIN||fileURLToPath(new URL('./plugins/plan-deck/',import.meta.url))
const home=mkdtempSync(join(tmpdir(),'pd-chat-'))
process.env.PLAN_DECK_HOME=home
test.after(()=>rmSync(home,{recursive:true,force:true}))
const {create,add,events}=await import(pathToFileURL(join(root,'store.mjs')))
const {overview,history}=await import(pathToFileURL(join(root,'cards.mjs')))
const db=new DatabaseSync(join(home,'timeline.sqlite'))
function run(...calls){
 const input=calls.map(([name,args],id)=>JSON.stringify({jsonrpc:'2.0',method:name==='list'?'tools/list':'tools/call',id,params:{name:'deck_'+name,arguments:args}})).join('\n')+'\n'
 const r=spawnSync(process.execPath,[join(root,'server.mjs')],{input,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr)
 return r.stdout.trim().split('\n').map(line=>{
  const {result}=JSON.parse(line)
  return result.tools|| (result.isError?{error:result.content[0].text}:JSON.parse(result.content[0].text))
 })
}
const start=['start',{goal:'작업'}]
const stage=(status,title='검증')=>['update',{stage:'test',status,title,detail:'결과'}]
const complete=['complete',{summary:'결과',outcome:'success'}]
test('stable pages, empty hooks, midnight, query exclusion and no board',()=>{
 const seed=(minute)=>{
  const id=create('같은 제목')
  db.prepare('UPDATE runs SET created=? WHERE id=?').run(new Date(2026,1,2,0,minute).getTime(),id)
  return id
 }
 for(let i=0;i<7;i++)add(seed(-1),{kind:'complete',title:'legacy'})
 add(seed(0),{kind:'complete',title:'next'})
 add(seed(-1),{kind:'stage',source:'hook',title:'자동'})
 seed(-1)
 add(seed(-1),{kind:'query'})
 const opts={date:'2026-02-01'}
 const first=overview(opts)
 assert.deepEqual(overview(opts),first)
 assert.equal(first.cards.length,6)
 assert.equal(first.cards[0].status,'ended')
 const rest=overview({...opts,cursor:first.nextCursor})
 assert.equal(rest.cards.length,1)
 assert.equal(new Set([...first.cards,...rest.cards].map(c=>c.id)).size,7)
 assert.equal(overview({date:'2026-02-02'}).cards.length,1)
 assert.equal(overview({date:'2026-02-03'}).cards.length,0)
 assert.throws(()=>overview({date:'2026-02-30'}))
 const [tools,q,,list]=run(['list'],['start',{goal:'조회',queryOnly:true}],complete,['history',{overview:true}])
 assert(tools.some(t=>t.name==='deck_history'&&t.inputSchema.properties.overview))
 assert(!list.cards.some(c=>c.id===q.id))
 assert.equal(db.prepare('SELECT count(*) n FROM runs WHERE port IS NOT NULL').get().n,0)
})
test('failed, recovered, legacy, cancelled, waiting and omitted steps',()=>{
 const [, ,done,retry]=run(start,stage('failed'),complete,complete)
 assert.equal(done.status,'partial')
 assert.equal(retry.id,done.id)
 assert.equal(events(done.id).filter(e=>e.kind==='complete').length,1)
 const recovery=['complete',{...complete[1],recovery:'재검증 성공'}]
 const [,,,ok]=run(start,stage('failed'),stage('done'),recovery)
 assert.equal(ok.status,'success')
 assert(ok.recovery)
 assert(run(start,stage('failed'),recovery).at(-1).error)
 assert.equal(run(start,['complete',{summary:'취소',outcome:'cancelled'}]).at(-1).status,'cancelled')
 const id=create('이전 작업')
 add(id,{kind:'ask',title:'결정'})
 assert.equal(history(id).status,'waiting')
 add(id,{kind:'answer',cancelled:true,title:'취소'})
 assert.equal(history(id).status,'cancelled')
 add(id,{kind:'stage',stage:'edit',title:'실패 항목',status:'failed'})
 for(let i=0;i<7;i++)add(id,{kind:'stage',stage:'test',title:'단계',status:'done'})
 add(id,{kind:'complete',title:'요약'})
 assert.equal(history(id).omitted,5)
 assert.match(history(id).warning,/실패 이력/)
})
test('image error preserves text and saved completion',()=>{
 const done=run(start,complete).at(-1)
 const backup=done.image+'.old'
 renameSync(done.image,backup)
 mkdirSync(done.image)
 try{
  const result=history(done.id)
  assert(result.imageError)
  assert.equal(result.summary,'결과')
  assert.equal(events(done.id).filter(e=>e.kind==='complete').length,1)
 }finally{rmSync(done.image,{recursive:true});renameSync(backup,done.image)}
})
test('compact check keeps versions, escapes XML and preserves failure reason',()=>{
 const detail='npm 11.21.3 Python 3.12.12 OpenJDK 25.0.5.1'
 const check=['update',{stage:'inspect',title:'환경 & <버전> '+'긴 제목 '.repeat(24),detail,status:'done'}]
 const result=run(start,check,complete).at(-1)
 const svg=readFileSync(result.image,'utf8')
 assert.equal(result.omitted,0)
 assert.equal(svg.match(/<g transform="translate\(6 /g).length,1)
 assert(svg.includes('&amp; &lt;버전&gt;'))
 for(const version of ['11.21.3','3.12.12','25.0.5.1'])assert(svg.includes(version))
 const failed=run(start,stage('failed','오류 원인'),complete).at(-1)
 assert.match(readFileSync(failed.image,'utf8'),/미해결 실패/)
})

test('HTML defaults for completion, overview and detail with safe text and restored expansion',async()=>{
 const {runInNewContext}=await import('node:vm')
 const title='작업 </summary><script>bad()</script> $&'
 const [job,,,done,list,detail]=run(['start',{goal:title}],stage('done',title),stage('done','검증 완료'),complete,['history',{overview:true}],['history',{}])
 for(const result of [done,list,detail]){
  const html=readFileSync(result.html,'utf8')
  assert.equal(html.match(/<details open>/g).length,1)
  assert.equal(html.match(/<script>/g).length,1)
  assert(html.includes('&lt;script&gt;bad()&lt;/script&gt; $&'))
  assert(!html.includes('pd-ROOT'))
 }
 assert.equal(done.html,detail.html)
 assert(list.cards.some(c=>c.id===job.id))
 const html=readFileSync(detail.html,'utf8')
 const cards=Array.from(html.matchAll(/<details( open)?>/g),m=>({open:!!m[1],addEventListener(name,fn){this[name]=fn}}))
 const window={addEventListener(name,fn){this[name]=fn},openai:{async setWidgetState(state){this.saved=state}}}
 const document={getElementById(id){assert(html.includes('id="'+id+'"'));return {querySelectorAll:()=>cards}}}
 runInNewContext(html.split('<script>')[1].split('</script>')[0],{window,document})
 cards[1].open=true
 cards[1].toggle()
 assert(window.openai.saved.privateContent.expanded[1])
 cards[1].open=false
 window['openai:set_globals']({detail:{globals:{widgetState:window.openai.saved}}})
 assert(cards[1].open)
 assert.equal(db.prepare('SELECT count(*) n FROM runs WHERE port IS NOT NULL').get().n,0)
})
