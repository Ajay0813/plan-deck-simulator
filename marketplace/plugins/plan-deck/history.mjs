import {get, recent, serve} from './store.mjs'

const args = process.argv.slice(2)
try {
  if (args.length === 0) {
    for (const {id, created, title} of recent()) {
      console.log([id, new Date(created).toISOString(), title.replace(/\s+/g, ' ')].join('\t'))
    }
  } else if (args.length > 1) {
    throw Error('사용법: node history.mjs [id]')
  } else if (!get(args[0])) {
    throw Error('세션 ID를 찾을 수 없습니다.')
  } else {
    console.log(await serve(args[0]))
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
