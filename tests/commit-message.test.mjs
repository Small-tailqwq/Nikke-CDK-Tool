import assert from 'node:assert/strict'
import test from 'node:test'
import { validateCommitMessage } from '../scripts/check-commit-message.mjs'

test('接受中文 conventional commit 信息', () => {
  assert.equal(validateCommitMessage('feat: 添加兑换码校验').valid, true)
  assert.equal(validateCommitMessage('fix(worker): 修复回调来源校验').valid, true)
})

test('拒绝缺少 conventional 前缀的提交信息', () => {
  assert.equal(validateCommitMessage('添加兑换码校验').valid, false)
})

test('拒绝首行没有中文的提交信息', () => {
  assert.equal(validateCommitMessage('feat: add validation').valid, false)
})

test('只检查提交信息首行', () => {
  assert.equal(validateCommitMessage('docs: 更新说明\n\nEnglish body is allowed').valid, true)
})
