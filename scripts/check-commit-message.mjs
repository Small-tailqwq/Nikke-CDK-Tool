import path from 'node:path'
import { fileURLToPath } from 'node:url'

const COMMIT_PREFIX_RE =
  /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([^)]+\))?:\s+\S/
const HAN_RE = /\p{Script=Han}/u

export function validateCommitMessage(message) {
  const firstLine = String(message ?? '')
    .split(/\r?\n/, 1)[0]
    .trim()
  if (!COMMIT_PREFIX_RE.test(firstLine)) {
    return {
      valid: false,
      reason: '首行必须使用 conventional commit 前缀，例如 feat: 或 fix(scope):',
    }
  }
  if (!HAN_RE.test(firstLine)) {
    return { valid: false, reason: '提交信息首行必须包含中文' }
  }
  return { valid: true, reason: '' }
}

function main() {
  const message = process.argv[2] ?? process.env.COMMIT_MESSAGE ?? ''
  const result = validateCommitMessage(message)
  if (!result.valid) {
    console.error(`[FAIL] ${result.reason}`)
    process.exitCode = 1
    return
  }
  console.log('[ok] commit message passed')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
