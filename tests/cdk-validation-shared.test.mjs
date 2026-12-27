import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import test from 'node:test'

const cli = await fs.readFile('scripts/validate-cdk.mjs', 'utf8')
const admin = await fs.readFile('src/views/CdkAdmin.vue', 'utf8')

test('CDK CLI 与管理后台共用同一个校验器', () => {
  assert.match(cli, /from ['"]\.\.\/src\/utils\/cdkValidation\.mjs['"]/)
  assert.match(admin, /from ['"]@\/utils\/cdkValidation\.mjs['"]/)
})
