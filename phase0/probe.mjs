import {turn} from "./codex.mjs"
import http from "node:http"
const s=http.createServer((q,r)=>{console.log("MCP OK");r.end("HTTP 200")}).listen(0,"127.0.0.1",async()=>{try{console.log(await turn("http://127.0.0.1:"+s.address().port,"plan_start","연결 확인"))}finally{s.close()}})
