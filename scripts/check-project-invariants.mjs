import fs from 'node:fs/promises'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { validateHtmlPrototype } from './check-html-prototype.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const GENERATED_IMAGE_PATTERNS = [
  /^public\/announcement-images\/[^/]+\.webp$/i,
  /^public\/announcement-images\/[^/]+\/[^/]+\.webp$/i,
]
const TEXT_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.vue',
  '.json',
  '.yml',
  '.yaml',
  '.html',
  '.scss',
  '.css',
  '.md',
])
const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /AIza[0-9A-Za-z_-]{35}/,
  /gh[pousr]_[A-Za-z0-9]{36,}/,
  /sk-[A-Za-z0-9]{20,}/,
]
const APP_ROOTS = ['src/', 'public/', 'scripts/', 'cloudflare-worker/', '.github/']
const SELF_REFERENCE_ALLOWLIST = new Set(['scripts/check-project-invariants.mjs'])

export function isAppTextFile(file) {
  return (
    !SELF_REFERENCE_ALLOWLIST.has(file) &&
    APP_ROOTS.some((prefix) => file.startsWith(prefix)) &&
    TEXT_EXTENSIONS.has(path.extname(file))
  )
}

export function sanitizeFilename(value) {
  return String(value).replace(/[\/\\?%*:|"<>]/g, '-')
}

export function collectSourceImageKeys(data) {
  // default is the fallback; MDA is a runtime ad asset rather than a CDK announcement.
  const keys = new Set(['default', 'MDA'])
  for (const item of data?.cdks ?? []) {
    if (!item || typeof item !== 'object') continue
    if (item.type === 'group') {
      if (typeof item.groupId === 'string') keys.add(sanitizeFilename(item.groupId))
      for (const sub of Array.isArray(item.cdks) ? item.cdks : []) {
        if (typeof sub?.code === 'string') keys.add(sanitizeFilename(sub.code))
      }
    } else if (typeof item.code === 'string') {
      keys.add(sanitizeFilename(item.code))
    }
  }
  return keys
}

export async function findInvalidAnnouncementImages(directory, allowedKeys) {
  let entries
  try {
    entries = await fs.readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }

  return entries
    .filter((entry) => entry.isFile() && /\.(?:png|jpe?g)$/i.test(entry.name))
    .map((entry) => path.basename(entry.name, path.extname(entry.name)))
    .filter((base) => !allowedKeys.has(base))
    .sort()
}

function gitLsFiles(...args) {
  return execFileSync('git', ['ls-files', '-z', ...args], { cwd: ROOT, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
}

async function read(relativePath) {
  return fs.readFile(path.join(ROOT, relativePath), 'utf8')
}

function requireIncludes(content, expected, label) {
  if (!content.includes(expected)) throw new Error(`${label} 缺少预期内容: ${expected}`)
}

async function main() {
  const failures = []

  const viteConfig = await read('vite.config.js')
  requireIncludes(viteConfig, "base: '/'", 'vite.config.js')

  const router = await read('src/router/index.js')
  requireIncludes(router, 'createWebHashHistory(import.meta.env.BASE_URL)', 'src/router/index.js')
  requireIncludes(router, 'if (!import.meta.env.DEV)', 'src/router/index.js')
  requireIncludes(router, "return { path: '/' }", 'src/router/index.js')

  const workflow = await read('.github/workflows/deploy.yml')
  requireIncludes(workflow, '- masrer', '.github/workflows/deploy.yml')

  const packageJson = JSON.parse(await read('package.json'))
  for (const [name, command] of Object.entries(packageJson.scripts ?? {})) {
    const match = String(command).match(/\bnode\s+(scripts\/[^\s]+)/)
    if (match) {
      try {
        await fs.access(path.join(ROOT, match[1]))
      } catch {
        failures.push(`package.json 脚本 ${name} 指向不存在的文件: ${match[1]}`)
      }
    }
  }

  const tracked = gitLsFiles()
  const allFiles = gitLsFiles('--cached', '--others', '--exclude-standard')
  const trackedResearch = tracked.filter((file) => file.startsWith('_research/'))
  if (trackedResearch.length > 0) {
    failures.push(`_research/ 不得进入版本库: ${trackedResearch.slice(0, 5).join(', ')}`)
  }

  const trackedGeneratedImages = tracked.filter((file) =>
    GENERATED_IMAGE_PATTERNS.some((pattern) => pattern.test(file))
  )
  if (trackedGeneratedImages.length > 0) {
    failures.push(`生成的 WebP 不得进入版本库: ${trackedGeneratedImages.slice(0, 5).join(', ')}`)
  }

  if (tracked.includes('public/cdk-list.json')) {
    failures.push('public/cdk-list.json 是生成文件，不得进入版本库')
  }

  const appTextFiles = allFiles.filter(isAppTextFile)
  for (const file of appTextFiles) {
    let content
    try {
      content = await read(file)
    } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    if (/_research[/\\]/.test(content)) {
      failures.push(`应用/构建/部署文件不得引用 _research/: ${file}`)
    }
  }

  const textFiles = allFiles.filter((file) => TEXT_EXTENSIONS.has(path.extname(file)))
  for (const file of textFiles) {
    let content
    try {
      content = await read(file)
    } catch (error) {
      if (error.code === 'ENOENT') continue
      throw error
    }
    if (SECRET_PATTERNS.some((pattern) => pattern.test(content))) {
      failures.push(`检测到疑似真实凭据，禁止提交: ${file}`)
    }
  }

  const sourceData = JSON.parse(await read('public/cdk-list.source.json'))
  const allowedKeys = collectSourceImageKeys(sourceData)
  const invalidImages = await findInvalidAnnouncementImages(
    path.join(ROOT, 'public/announcement-images'),
    allowedKeys
  )
  if (invalidImages.length > 0) {
    failures.push(
      `公告图片文件名必须匹配 code/groupId（允许 default、MDA）: ${invalidImages.join(', ')}`
    )
  }

  try {
    const prototype = await read('prototype.html')
    for (const check of validateHtmlPrototype(prototype)) {
      if (!check.pass) failures.push(`prototype.html 未通过静态检查: ${check.name}`)
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  if (failures.length > 0) {
    for (const failure of failures) console.error(`[FAIL] ${failure}`)
    process.exitCode = 1
    return
  }

  console.log('[ok] project invariants passed')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`[FAIL] ${error.message}`)
    process.exitCode = 1
  })
}
