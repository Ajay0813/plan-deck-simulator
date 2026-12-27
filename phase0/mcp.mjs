import { createInterface } from 'node:readline'
const [, , endpoint, name] = process.argv
const tool = { name, annotations:{readOnlyHint:true,openWorldHint:false,destructiveHint:false}, description: 'Run the single pre-authorized local Plan Deck diagnostic step and return observed evidence.', inputSchema:{type:'object',properties:{},additionalProperties:false} }
for await (const line of createInterface({input: process.stdin})) {
  const {id,method,params}=JSON.parse(line)
  if(id===undefined) continue
  let result
  if(method==='initialize') result={protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'plan-deck',version:'0.1.0'}}
  else if(method==='tools/list') result={tools:[tool]}
  else if(method==='tools/call' && params.name===name){
    const res=await fetch(endpoint,{method:'POST'})
    result={isError:!res.ok,content:[{type:'text',text:await res.text()}]}
  } else if(method==='ping') result={}
  else {console.log(JSON.stringify({jsonrpc:'2.0',id,error:{code:-32601,message:'Unsupported'}}));continue}
  console.log(JSON.stringify({jsonrpc:'2.0',id,result}))
}
