import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import test from 'node:test'

const readme = await fs.readFile('cloudflare-worker/README.md', 'utf8')
const worker = await fs.readFile('cloudflare-worker/Nikke-CDK-Combined.js', 'utf8')

const documentedPaths = [...readme.matchAll(/`(\/(?:global|cn|api|health)[^`]*)`/g)]
  .map((match) => match[1])
  .filter((value) => !value.endsWith('/*'))

test('Worker runbook only documents routed endpoints', () => {
  assert.ok(documentedPaths.length > 0)
  for (const route of documentedPaths) {
    assert.ok(
      worker.includes(`'${route}'`) || worker.includes(`"${route}"`),
      `Worker runbook documents a route that is not present in the Worker: ${route}`
    )
  }
})
