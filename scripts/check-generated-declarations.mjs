import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const GENERATED_DECLARATIONS = ['src/auto-imports.d.ts', 'src/components.d.ts']

function main() {
  try {
    execFileSync('git', ['diff', '--exit-code', 'HEAD', '--', ...GENERATED_DECLARATIONS], {
      cwd: ROOT,
      stdio: 'pipe',
    })
  } catch (error) {
    const details =
      error.stdout?.toString().trim() || error.stderr?.toString().trim() || error.message
    console.error(
      '[FAIL] generated declarations are stale or manually modified; run npm run build and commit the regenerated files'
    )
    if (details) console.error(details)
    process.exitCode = 1
    return
  }

  try {
    execFileSync('git', ['check-ignore', '-q', 'public/cdk-list.json'], {
      cwd: ROOT,
      stdio: 'pipe',
    })
  } catch {
    console.error('[FAIL] public/cdk-list.json must remain ignored as a generated file')
    process.exitCode = 1
    return
  }

  console.log('[ok] generated file checks passed')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
