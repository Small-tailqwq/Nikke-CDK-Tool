import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  collectSourceImageKeys,
  findInvalidAnnouncementImages,
  isAppTextFile,
  sanitizeFilename,
} from '../scripts/check-project-invariants.mjs'

test('项目不变量检查器不会把自己误判为研究引用', () => {
  assert.equal(isAppTextFile('scripts/check-project-invariants.mjs'), false)
  assert.equal(isAppTextFile('src/utils/api.js'), true)
})

test('文件名清理与预构建脚本使用相同规则', () => {
  assert.equal(sanitizeFilename('A/B:C?D'), 'A-B-C-D')
  assert.equal(sanitizeFilename('夏日派对'), '夏日派对')
})

test('从源数据收集普通 CDK 与组合图片键', () => {
  const keys = collectSourceImageKeys({
    cdks: [
      { code: 'TEST/CDK' },
      { type: 'group', groupId: 'GROUP:1', cdks: [{ code: 'CHILD?1' }] },
    ],
  })
  assert.deepEqual([...keys].sort(), ['CHILD-1', 'GROUP-1', 'MDA', 'TEST-CDK', 'default'])
})

test('公告图片检查拒绝不在源数据中的原始图片', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nikke-image-check-'))
  try {
    await fs.writeFile(path.join(directory, 'TEST-CDK.png'), '')
    await fs.writeFile(path.join(directory, 'UNKNOWN.jpg'), '')
    await fs.writeFile(path.join(directory, 'ignored.webp'), '')
    const invalid = await findInvalidAnnouncementImages(
      directory,
      new Set(['TEST-CDK', 'default', 'MDA'])
    )
    assert.deepEqual(invalid, ['UNKNOWN'])
  } finally {
    await fs.rm(directory, { recursive: true, force: true })
  }
})

test('CI 检查 PR 头部提交信息而不是 PR 标题', async () => {
  const workflow = await fs.readFile('.github/workflows/deploy.yml', 'utf8')
  assert.match(workflow, /github\.event\.pull_request\.head\.sha/)
  assert.doesNotMatch(workflow, /github\.event\.pull_request\.title/)
})
