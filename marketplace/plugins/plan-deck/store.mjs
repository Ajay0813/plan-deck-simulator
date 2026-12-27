import {DatabaseSync} from 'node:sqlite'
import {mkdirSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {randomUUID,randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
process.umask(0o077)
export const dir=process.env.PLAN_DECK_HOME||join(homedir(),'.plan-deck')
mkdirSync(dir,{recursive:true,mode:0o700})
const db=new DatabaseSync(join(dir,'timeline.sqlite'))
db.exec(`PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, thread TEXT, title TEXT, created INTEGER, port INTEGER, token TEXT);
CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, run TEXT, data TEXT);
CREATE INDEX IF NOT EXISTS by_run ON events(run,seq);`)
export const get=id=>db.prepare('SELECT * FROM runs WHERE id=?').get(id)
export const latest=thread=>db.prepare('SELECT id FROM runs WHERE thread=? ORDER BY created DESC,rowid DESC LIMIT 1').get(thread)?.id
export function recent(date){
 if(date!==undefined&&!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('Use YYYY-MM-DD')
 return db.prepare(`SELECT id,title,created FROM runs
 WHERE (? IS NULL OR date(created/1000,'unixepoch','localtime')=?)
 ORDER BY created DESC,rowid DESC LIMIT 20`).all(date??null,date??null)
}
export const events=id=>db.prepare('SELECT data FROM events WHERE run=? ORDER BY seq').all(id).map(r=>JSON.parse(r.data))
export function add(id,event){
 if(!get(id))throw Error('Unknown run')
 db.prepare('INSERT INTO events(run,data) VALUES(?,?)').run(id,JSON.stringify({...event,time:Date.now()}))
}
export function create(title,thread=randomUUID()){
 const id=randomUUID()
 db.prepare('INSERT INTO runs VALUES(?,?,?,?,NULL,NULL)').run(id,thread,title,Date.now())
 return id
}
export const rename=(id,title)=>db.prepare('UPDATE runs SET title=? WHERE id=?').run(title,id)
export function pending(id){
 const e=events(id).findLast(e=>['ask','answer','complete'].includes(e.kind))
 return e?.kind==='ask'?e:null
}
export function choose(id,key,index){
 db.exec('BEGIN IMMEDIATE')
 try{
  const e=pending(id)
  if(!e||e.key!==key||!Number.isInteger(index)||index<0||index>e.options.length)return false
  add(id,{kind:'answer',key,index,title:e.options[index]??'취소',cancelled:index===e.options.length})
  return true
 }finally{db.exec('COMMIT')}
}
export function register(id,port,token){
 db.prepare('UPDATE runs SET port=?,token=? WHERE id=?').run(port,token,id)
}
export async function serve(id,open=false){
 const r=get(id)
 if(!r)throw Error('Unknown run')
 let ok=false
 if(r.port)try{ok=(await fetch('http://127.0.0.1:'+r.port+'/ping',{signal:AbortSignal.timeout(450)}).then(r=>r.text()))===id}catch{}
 if(!ok){
  const token=randomBytes(24).toString('hex')
  const child=spawn(process.execPath,[fileURLToPath(new URL('web.mjs',import.meta.url)),id],{detached:true,stdio:'ignore',env:{...process.env,PD_TOKEN:token}})
  child.unref()
  for(let i=0;i<60&&get(id).token!==token;i++)await sleep(50)
  if(get(id).token!==token)throw Error('Board failed to start')
 }
 const {port,token}=get(id)
 const url='http://127.0.0.1:'+port+'/#'+token
 if(open&&process.platform==='darwin'&&!process.env.PLAN_DECK_HOME)spawn('/usr/bin/open',[url],{stdio:'ignore'}).unref()
 return url
}

// Page by the stable (created, id) pair. Filter noise before counting rows.
export function page({date,cursor,exclude}={}){
 if(date!==undefined && (typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||
    !Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw Error('Use YYYY-MM-DD')
 const before=cursor===undefined?null:typeof cursor==='string'&&get(cursor)
 if(cursor!==undefined&&!before)throw Error('Unknown cursor')
 const rows=db.prepare(`SELECT id,title,created FROM runs
 WHERE id<>? AND (created,id)<(?,?)
 AND (? IS NULL OR date(created/1000,'unixepoch','localtime')=?)
 ORDER BY created DESC,id DESC`).iterate(exclude??'',before?.created??Number.MAX_SAFE_INTEGER,before?.id??'',date??null,date??null)
 const runs=[]
 for(const row of rows){
  const log=events(row.id)
  if(log.some(e=>e.kind==='query')||!log.some(meaningful))continue
  runs.push({...row,log})
  if(runs.length===7)break
 }
 return {runs:runs.slice(0,6),nextCursor:runs.length>6?runs[5].id:null}
}
export function meaningful(e){
 if(e.kind!=='stage')return ['complete','ask','answer'].includes(e.kind)
 return e.source!=='hook'&&(e.source==='deck'||!['도구 실행','파일 변경','테스트 실행'].includes(e.title))
}
