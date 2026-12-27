import {writeFileSync,cpSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
const root=new URL('./plugins/plan-deck/',import.meta.url)
const installed=join(process.env.CODEX_HOME||join(homedir(),'.codex'),'plugins/cache/plan-deck-local/plan-deck/0.1.0')
const config={mcpServers:{'plan-deck':{command:process.execPath,args:[join(installed,'server.mjs')],tool_timeout_sec:55}}}
writeFileSync(new URL('.mcp.json',root),JSON.stringify(config,null,2)+'\n')
cpSync(new URL('../phase0/art/',import.meta.url),new URL('art/',root),{recursive:true})
