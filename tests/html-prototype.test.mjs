import assert from 'node:assert/strict'
import test from 'node:test'
import { validateHtmlPrototype } from '../scripts/check-html-prototype.mjs'

const valid = `<!doctype html>
<html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<style>
@media (max-width: 40rem) { .hero { padding: 1rem; } }
:focus-visible { outline: 2px solid currentColor; }
</style></head>
<body><header><nav>Menu</nav></header><main><section class="hero">Hero</section>
<section class="feature">One</section><section class="feature">Two</section><section class="feature">Three</section>
</main><footer>Footer</footer></body></html>`

test('接受满足静态交付要求的单文件原型', () => {
  assert.ok(validateHtmlPrototype(valid).every((check) => check.pass))
})

test('拒绝外部资源、占位文案和缺失焦点样式', () => {
  const checks = validateHtmlPrototype(
    valid
      .replace('</head>', '<link rel="stylesheet" href="https://example.com/app.css"></head>')
      .replace('Hero', 'Lorem ipsum')
      .replace(':focus-visible { outline: 2px solid currentColor; }', '')
  )
  const byName = Object.fromEntries(checks.map((check) => [check.name, check.pass]))
  assert.equal(byName['no external network assets'], false)
  assert.equal(byName['no lorem or placeholder copy'], false)
  assert.equal(byName['visible focus style'], false)
})

test('拒绝协议相对资源与百分比性能声明', () => {
  const checks = validateHtmlPrototype(
    valid
      .replace('</head>', '<img src="//example.com/image.png" alt=""></head>')
      .replace('Hero', '50% faster')
  )
  const byName = Object.fromEntries(checks.map((check) => [check.name, check.pass]))
  assert.equal(byName['no external network assets'], false)
  assert.equal(byName['no invented performance claims'], false)
})

test('允许布局百分比与 box-shadow 焦点样式', () => {
  const checks = validateHtmlPrototype(
    valid
      .replace('Hero', 'width: 100%;')
      .replace(
        ':focus-visible { outline: 2px solid currentColor; }',
        ':focus-visible { box-shadow: 0 0 0 2px currentColor; }'
      )
  )
  assert.ok(checks.every((check) => check.pass))
})
