import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {dir,events,get,meaningful,page} from './store.mjs'
import {labels,summarize} from './status.mjs'
import {createHash} from 'node:crypto'

const styles={
 inspect:['탐색','server-status','#d3eafa'],plan:['계획','status-page','#ffeac0'],
 edit:['수정','maintenance','#e4dfff'],test:['검증','system-update','#d3f2e7'],
 review:['검토','server-status','#ffdfcd'],complete:['결과','healthy-server','#d3f2e7'],
 ask:['질문','status-page','#ffeac0'],answer:['선택','status-page','#ffeac0']
}
const art=new URL('./art/',import.meta.url)
const escapeText=value=>value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function wrap(text,limit,max=Infinity){
 const lines=[]
 let line='',width=0
 for(const word of text.trim().split(/\s+/)){
  const chars=Array.from(word)
  const size=c=>/[il.,:|]/.test(c) ? 0.35 : /[a-z0-9]/.test(c) ? 0.62 : 1
  const length=chars.reduce((n,c)=>n+size(c),0)
  if(line&&width+.4+length>limit){lines.push(line);line='';width=0}
  if(line){line+=' ';width+=.4}
  for(const c of chars){
   if(width+size(c)>limit){lines.push(line);line='';width=0}
   width+=size(c)
   line+=c
  }
 }
 if(line)lines.push(line)
 if(lines.length>max)lines[max-1]+='…'
 return lines.slice(0,max)
}

function panel(card,y){
 const [label,img,color]=styles[card.stage]
 const failed=card.warning||['failed','partial'].includes(card.status)
 const file=readdirSync(art).find(f=>f.startsWith((failed?'server-failure':img)+'_'))
 const svg=readFileSync(new URL(file,art),'utf8').replace(/<svg[^>]*viewBox=/,'<svg x="12" y="22" width="64" height="60" viewBox=')
 const when=new Date(card.time)
 const stamp=when.toLocaleDateString('sv-SE')+'  '+when.toTimeString().slice(0,5)
 const status=labels[card.status]||''
 const heading=card.stage==='complete'?status||'결과':[label,status].filter(Boolean).join(' · ')
 const title=wrap(card.title,19,2)
 const detail=card.detail&&card.detail!==card.title?wrap(card.detail,22):[]
 const height=47+title.length*25+detail.length*21
 const markup=`<g transform="translate(6 ${y})">
 <rect width="472" height="${height}" rx="14" fill="${failed?'#ffdfdb':color}"/>${svg}
 <text x="88" y="24" font-size="14" font-weight="600" fill="${failed?'#902919':'#37465d'}">${heading}</text>
 <text x="454" y="24" font-size="13" text-anchor="end">${stamp}</text>
 ${title.map((s,i)=>`<text x="88" y="${50+i*25}" font-size="18" font-weight="700">${escapeText(s)}</text>`).join('')}
 ${detail.map((s,i)=>`<text x="88" y="${48+title.length*25+i*21}" font-size="16">${escapeText(s)}</text>`).join('')}</g>`
 return {markup,height}
}

const icons={inspect:'search',plan:'list-checks',edit:'pencil',test:'check-check',review:'clipboard-check',ask:'message-circle',answer:'list-checks',complete:'layers'}
function jobIcon(title){
 if(/버전|환경/.test(title))return 'terminal'
 if(/main|커밋/.test(title))return 'git-merge'
 if(/선택/.test(title))return 'list-checks'
 if(/검토|가능성/.test(title))return 'search'
 if(/브라우저/.test(title))return 'panels-top-left'
 return 'layers'
}
function interactive(result,rows,logs){
 const template=readFileSync(new URL('chat.html',import.meta.url),'utf8')
 const dates=rows.map(row=>new Date(row.time).toLocaleDateString('sv-SE'))
 const sameDay=new Set(dates).size===1
 const heading=result.title||'Plan Deck'
 const count=logs?'최근 작업':'작업 단계'
 const caption=[sameDay?dates[0]:result.date,count+' '+rows.length+'건',result.omitted?'이전 '+result.omitted+'단계 생략':''].filter(Boolean).join(' · ')
 const panels=rows.map((row,i)=>{
  const icon=logs?jobIcon(row.title):icons[row.stage]
  const status=labels[row.status]||''
  const tone=row.warning||['partial','failed'].includes(row.status)?'red':row.status==='success'?'green':['edit','complete'].includes(row.stage)?'purple':'blue'
  const time=new Date(row.time).toTimeString().slice(0,5)
  const meta=[sameDay?'':dates[i],time,logs?'':styles[row.stage][0],status,row.warning?'실패 이력':''].filter(Boolean).join(' · ')
  const steps=logs?logs[i].filter(e=>meaningful(e)&&e.kind!=='complete'&&e.status!=='running'):[]
  const items=steps.slice(-6).map(e=>{
   const text=[labels[e.status],e.title,e.detail].filter(Boolean).join(' · ')
   return '<li>'+escapeText(text)+'</li>'
  }).join('')
  const omitted=steps.length>6?'이전 '+(steps.length-6)+'단계 생략':''
  const body=escapeText(row.detail||row.title)+(items?'<ul>'+items+'</ul>'+omitted:'')
  return `<details${i===0?' open':''}><summary class="cursor-interaction"><b style="--tone:var(--${tone})"><i data-lucide="${icon}" aria-hidden="true"></i></b><span><small>${meta}</small>${escapeText(row.title)}</span></summary><section>${body}</section></details>`
 }).join('\n')
 const content=`<header><h3>${escapeText(heading)}</h3><span class="text-small text-muted">${escapeText(caption)}</span></header>\n${panels}`
 const hash=createHash('sha256').update(template).update(content).digest('hex')
 const fragment=template.replaceAll('pd-ROOT','pd-'+hash.slice(0,16)).replace('<!--content-->',()=>content)
 const path=join(dir,'plan-deck-'+hash+'.html')
 writeFileSync(path,fragment)
 return path
}

function render(result,rows,logs){
 if(!rows.length)return result
 try{
  result.html=interactive(result,rows,logs)
 }catch{
  result.htmlError='접이식 카드 생성 실패'
 }
 try{
  const width=484
  let height=6
  const panels=rows.map(row=>{
   const card=panel(row,height)
   height+=card.height+8
   return card.markup
  })
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="Apple SD Gothic Neo,sans-serif" fill="#172845">${panels.join('')}</svg>`
  const image=join(dir,createHash('sha256').update(svg).digest('hex')+'.svg')
  writeFileSync(image,svg)
  result.image=image
 }catch{
  result.imageError='카드 이미지 생성 실패. 텍스트 결과를 사용하세요.'
 }
 return result
}
export function overview(options){
 const {runs,nextCursor}=page(options)
 const cards=runs.map(({log,...run})=>{
  const data=summarize(log.filter(e=>meaningful(e)||e.kind==='stop'))
  return {...run,...data,stage:'complete',time:run.created,detail:[data.summary,data.warning,data.recovery&&'복구 확인 · '+data.recovery].filter(Boolean).join(' · ')}
 })
 return render({cards,nextCursor,date:options.date},cards,runs.map(r=>r.log))
}
export function history(id){
 const run=get(id)
 if(!run)throw Error('Unknown run')
 const log=events(id).filter(e=>meaningful(e)||e.kind==='stop')
 const info=summarize(log)
 const cards=[]
 for(const e of log){
  const stage=e.stage||e.kind
  if(!Object.hasOwn(styles,stage))continue
  if(cards.at(-1)?.status==='running'&&cards.at(-1).stage===stage)cards.pop()
  const status=stage==='complete'?info.status:e.cancelled?'cancelled':stage==='ask'&&info.status==='waiting'?'waiting':e.status
  cards.push({stage,title:e.title,status,time:e.time,detail:e.detail})
 }
 const compact=cards.length===2&&cards[0].status==='done'&&cards[1].stage==='complete'&&info.status==='success'
 const rows=compact?[{...cards[0],stage:'complete',status:info.status,detail:[...new Set([cards[0].detail,info.summary])].filter(Boolean).join(' · ')}]:cards.slice(-6)
 if(rows.length&&(info.warning||info.recovery))rows[rows.length-1]={...rows.at(-1),detail:[rows.at(-1).detail,info.warning||'복구 확인 · '+info.recovery].filter(Boolean).join(' · ')}
 return render({id,title:run.title,...info,cards,omitted:Math.max(0,cards.length-6)},rows)
}
