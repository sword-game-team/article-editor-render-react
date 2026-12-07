import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToReadableStream } from 'react-dom/server.browser'

const require = createRequire(import.meta.url)
const article = JSON.parse(readFileSync(new URL('../examples/app-game-card.json', import.meta.url), 'utf8'))
const lifeGuides = JSON.parse(readFileSync(new URL('../examples/life-guide.json', import.meta.url), 'utf8'))
const entries = {
  ESM: () => import('article-content-renderer-next'),
  CommonJS: () => require('article-content-renderer-next'),
}

for (const [format, loadPackage] of Object.entries(entries)) {
  test(`${format} validates and renders in SSR with string code generation disabled`, async () => {
    assert.ok(process.execArgv.includes('--disallow-code-generation-from-strings'))
    const { ArticleContentRenderer, validateArticleDocument } = await loadPackage()
    assert.deepEqual(validateArticleDocument(article), { valid: true, issues: [] })
    const stream = await renderToReadableStream(createElement(ArticleContentRenderer, {
      document: article,
      strict: true,
      resolveAppGameLink: (item, kind) => `/${kind}/${item.id}`,
    }))
    const html = await new Response(stream).text()
    assert.match(html, /href="\/app\/42"/)
    assert.match(html, /href="\/game\/grid-maze"/)

    assert.deepEqual(validateArticleDocument(lifeGuides), { valid: true, issues: [] })
    const guideStream = await renderToReadableStream(createElement(ArticleContentRenderer, { document: lifeGuides, strict: true }))
    const guideHtml = await new Response(guideStream).text()
    for (const node of lifeGuides.content) assert.ok(guideHtml.includes(node.attrs.title))

    const invalidMetadata = validateArticleDocument({ ...article, used_components: ['app', 'app'] })
    assert.ok(invalidMetadata.issues.some(issue => issue.path === '/used_components'))
    const invalidCard = validateArticleDocument({
      type: 'doc',
      content: [{ type: 'appGameCard', attrs: { kind: 'app', item: { id: 42 } } }],
    })
    assert.ok(invalidCard.issues.some(issue =>
      issue.code === 'MISSING_PROPERTY' && issue.path === '/content/0/attrs/item/name',
    ))
  })
}
