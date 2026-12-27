import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
export function turn(endpoint,name,prompt,instructions) {
  const args=[fileURLToPath(new URL('./mcp.mjs',import.meta.url)),endpoint,name]
  const config='mcp_servers.deck={command='+JSON.stringify(process.execPath)+',args='+JSON.stringify(args)+'}'
  const child=spawn('codex',['exec','--ephemeral','--ignore-user-config','--sandbox','read-only','-c',config,'--json',
    ...(instructions?['--output-schema',fileURLToPath(new URL('./cards.json',import.meta.url))]:[]),
    prompt+'\n이 단계는 로컬 테스트입니다. deck의 '+name+' MCP 도구를 정확히 한 번 호출하세요. 셸이나 다른 도구 사용 금지. '+(instructions||'관측 결과만 한국어 한 문장으로 요약하세요.')],{stdio:['ignore','pipe','pipe'],timeout:90000})
  let out='',err=''
  child.stdout.on('data',b=>out+=b)
  child.stderr.on('data',b=>err+=b)
  return new Promise((resolve,reject)=>{
    child.on('error',reject)
    child.on('close',code=>{
      const events=out.trim().split('\n').flatMap(s=>{try{return [JSON.parse(s)]}catch{return []}})
      const text=events.findLast(e=>e.item?.type==='agent_message')?.item.text
      if(code || !text) reject(Error((events.findLast(e=>e.type==='error')?.message||err||out).replaceAll(endpoint,'[local]').slice(-450)))
      else resolve(text)
    })
  })
}
