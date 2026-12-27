import http from 'node:http'
import {readFileSync,readdirSync} from 'node:fs'
import {get,events,choose,register} from './store.mjs'
const id=process.argv[2],token=process.env.PD_TOKEN
if(!get(id)||!token)throw Error('Missing session')
const art=new URL('art/',import.meta.url)
const images=Object.fromEntries(readdirSync(art).filter(f=>f.endsWith('.svg')).map(f=>[f.split('_')[0],'data:image/svg+xml;base64,'+readFileSync(new URL(f,art)).toString('base64')]))
const html=readFileSync(new URL('board.html',import.meta.url),'utf8').replace('/*art*/{}',()=>JSON.stringify(images))
let origin,last=Date.now()
const server=http.createServer((q,r)=>{
 const send=(code,data='')=>{r.statusCode=code;r.end(data)}
 r.setHeader('Cache-Control','no-store')
 r.setHeader('Referrer-Policy','no-referrer')
 r.setHeader('Content-Security-Policy',"default-src 'none'; connect-src 'self'; img-src data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'")
 if(q.headers.host!==origin.slice(7))return send(403)
 if(q.url==='/ping')return send(200,id)
 if(q.url==='/'){r.setHeader('Content-Type','text/html;charset=utf-8');return send(200,html)}
 if(q.headers.authorization!=='Bearer '+token||get(id).token!==token)return send(403)
 last=Date.now()
 if(q.method==='GET'&&q.url==='/state')return send(200,JSON.stringify({title:get(id).title,events:events(id)}))
 const m=q.url.match(/^\/choice\/([a-f0-9-]+)\/(\d+)$/)
 if(m&&q.method==='POST'&&q.headers.origin===origin)return send(choose(id,m[1],Number(m[2]))?200:409)
 send(404)
})
server.listen(0,'127.0.0.1',()=>{
 const {port}=server.address()
 origin='http://127.0.0.1:'+port
 register(id,port,token)
})
setInterval(()=>{if(Date.now()-last>1800000||get(id).token!==token)server.close(()=>process.exit())},30000)
