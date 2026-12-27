import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import test from 'node:test'

const doc = await fs.readFile('ENV_CONFIG.md', 'utf8')
const api = await fs.readFile('src/utils/api.js', 'utf8')
const documentedModules = [...doc.matchAll(/`(src\/utils\/[^`]+\.js)`/g)].map((match) => match[1])

test('环境变量文档引用的前端模块存在', async () => {
  assert.ok(documentedModules.length > 0)
  for (const modulePath of documentedModules) {
    await fs.access(modulePath)
  }
})

test('环境变量文档中的默认 Worker 地址与实现一致', () => {
  assert.match(doc, /https:\/\/nikke-cdk\.hayasa\.org/)
  assert.match(api, /VITE_API_BASE_URL\s*\|\|\s*'https:\/\/nikke-cdk\.hayasa\.org'/)
})
