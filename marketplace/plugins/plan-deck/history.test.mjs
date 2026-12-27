import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

function sandbox(t) {
  const home = mkdtempSync(join(tmpdir(), 'plan-deck-'))
  t.after(() => rmSync(home, {recursive: true, force: true}))
  return (...args) => spawnSync(process.execPath, args, {
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    env: {...process.env, PLAN_DECK_HOME: home},
    encoding: 'utf8'
  })
}

test('최근 세션을 최신순으로 최대 20개 표시한다', t => {
  const run = sandbox(t)
  const empty = run('history.mjs')
  assert.equal(empty.status, 0, empty.stderr)
  assert.equal(empty.stdout, '')
  const seed = run('--input-type=module', '-e', `
    import {create} from './store.mjs'
    for (let i = 0; i < 21; i++) {
      Date.now = () => i * 1000
      console.log(create('작업 ' + i))
    }
  `)
  assert.equal(seed.status, 0, seed.stderr)
  const result = run('history.mjs')
  assert.equal(result.status, 0, result.stderr)
  const expected = seed.stdout.trim().split('\n').map((id, i) =>
    [id, new Date(i * 1000).toISOString(), '작업 ' + i].join('\t'))
  assert.deepEqual(result.stdout.trim().split('\n'), expected.slice(1).reverse())
})

test('잘못된 ID와 미등록 ID는 주소 없이 실패한다', t => {
  const run = sandbox(t)
  for (const id of ['invalid', '00000000-0000-4000-8000-000000000000']) {
    const result = run('history.mjs', id)
    assert.equal(result.status, 1)
    assert.equal(result.stdout, '')
    assert.match(result.stderr, /세션 ID를 찾을 수 없습니다/)
  }
})
