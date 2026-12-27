import {boardHTML} from './board.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {operations} from './cards.mjs'
const [file,out]=process.argv.slice(2)
const events=readFileSync(file,'utf8').trim().split('\n').map(line=>JSON.parse(line))
const host=events.find(e=>e.title==='MCP 관측').detail.split(' ')[0]
const frames=[]
for(const [i,e] of events.entries()){
 const cards=e.title==='Codex 제안'?e.detail:[]
 if(!cards.length&&i!==events.length-1)continue
 const choices=cards.map(c=>[c.steps.join('+'),c.title,c.why,c.evidence,c.steps.map(k=>operations[k]).join(' → ')])
 frames.push({prompt:'테스트 도메인 접속 장애 진단 및 복구',host,events:events.slice(0,i+1),status:choices.length?'당시 선택지':e.title,choices,revision:i})
}
writeFileSync(out,boardHTML(frames))
