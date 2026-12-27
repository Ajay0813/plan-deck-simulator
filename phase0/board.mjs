import {readFileSync,readdirSync} from 'node:fs'
const folder=new URL('./art/',import.meta.url)
const art=Object.fromEntries(readdirSync(folder).filter(f=>/^[a-z-]+_\w+\.svg$/.test(f)).map(f=>[
 f.split('_')[0], 'data:image/svg+xml;base64,'+readFileSync(new URL(f,folder)).toString('base64')
]))
export function boardHTML(replay=null){
 return readFileSync(new URL('index.html',import.meta.url),'utf8')
   .replace('/*ASSETS*/{}',()=>JSON.stringify(art))
   .replace('/*REPLAY*/null',()=>JSON.stringify(replay).replaceAll('<','\\u003c'))
}
