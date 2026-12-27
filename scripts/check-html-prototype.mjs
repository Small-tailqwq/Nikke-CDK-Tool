import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function validateHtmlPrototype(html) {
  const checks = [
    {
      name: 'doctype and viewport',
      pass: /<!doctype html>/i.test(html) && /<meta[^>]+name=["']viewport["']/i.test(html),
    },
    {
      name: 'required page regions',
      pass:
        /<header\b|role=["']banner["']/i.test(html) &&
        /<nav\b|role=["']navigation["']/i.test(html) &&
        /hero/i.test(html) &&
        (html.match(/class=["'][^"']*(?:feature|card)|<article\b/gi) ?? []).length >= 3 &&
        /<footer\b|role=["']contentinfo["']/i.test(html),
    },
    {
      name: 'no external network assets',
      pass:
        !/<(?:script|img|source)[^>]+src=["'](?:https?:)?\/\//i.test(html) &&
        !/<link[^>]+href=["'](?:https?:)?\/\//i.test(html) &&
        !/@import\s+(?:url\()?["']?(?:https?:)?\/\//i.test(html) &&
        !/url\(["']?(?:https?:)?\/\//i.test(html),
    },
    {
      name: 'mobile breakpoint',
      pass: /@media[^{}]*(?:max-width\s*:\s*\d+(?:\.\d+)?(?:px|rem|em)|width\s*<=\s*\d+(?:\.\d+)?(?:px|rem|em))/i.test(
        html
      ),
    },
    {
      name: 'visible focus style',
      pass: /:(?:focus-visible|focus)\b[^{}]*\{[^}]*(?:outline\s*:|box-shadow\s*:)/i.test(html),
    },
    {
      name: 'no lorem or placeholder copy',
      pass: !/lorem ipsum|placeholder copy|\bTODO\b|\bTBD\b/i.test(html),
    },
    {
      name: 'no invented performance claims',
      pass:
        !/\b\d+(?:\.\d+)?\s*(?:x|×|ms|fps)\b/i.test(html) &&
        !/\b\d+(?:\.\d+)?\s*%\s*(?:faster|slower|less|more|higher|lower|boost|increase|decrease)\b/i.test(
          html
        ) &&
        !/\b\d+(?:\.\d+)?\s*(?:faster|slower|less|more|higher|lower)\b/i.test(html),
    },
  ]
  return checks
}

async function main() {
  const file = path.resolve(ROOT, process.argv[2] ?? 'prototype.html')
  let html
  try {
    html = await fs.readFile(file, 'utf8')
  } catch (error) {
    console.error(`[FAIL] cannot read ${file}: ${error.message}`)
    process.exitCode = 1
    return
  }

  const checks = validateHtmlPrototype(html)
  for (const check of checks) {
    console.log(`[${check.pass ? 'ok' : 'FAIL'}] ${check.name}`)
  }
  if (checks.some((check) => !check.pass)) process.exitCode = 1
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main()
}
