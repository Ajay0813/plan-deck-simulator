import test from 'node:test'
import assert from 'node:assert/strict'
import {validate} from './cards.mjs'
const make=(steps,evidence='TimeoutError')=>({title:'조사',why:'관측에 따른 조사',evidence,steps})
const run=(cards,done=['start'])=>validate(JSON.stringify({cards,summary:'결과'}),new Set(done),'127.0.0.2 → TimeoutError')
test('순서가 있는 복합 카드',()=>assert.deepEqual(run([make(['tcp','server']),make(['hosts'])]).cards[0].steps,['tcp','server']))
test('임의 명령, 중복 조합, 관측 밖 인용 거부',()=>{
 for(const card of [make(['shell']), make(['server','tcp']),make(['hosts'],'HTTP 200')])
   assert.throws(()=>run([make(['tcp','server']),card]))
})
test('수정 단독 및 선행 조건 검사',()=>{
 assert.throws(()=>run([make(['fix'])],['start','hosts']))
 assert.throws(()=>run([make(['fix','tcp'])],['start','hosts','server']))
 assert.equal(run([make(['fix'])],['start','hosts','server']).cards.length,1)
 assert.equal(run([],['start','hosts','server','fix']).cards.length,0)
})
