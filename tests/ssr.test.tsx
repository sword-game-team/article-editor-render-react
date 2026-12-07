import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { article as guideArticle, guide, checklist, report } from './life-guide-fixtures'
import ArticleContentRenderer, { type ArticleDocument } from '../src'
import example from '../examples/resource-question.json'

describe('server-side rendering', () => {
  it('renders guide controls and excludes unpublished reports on the server', () => {
    const doc = guideArticle(
      { type: 'blockquote', content: [guide('interactive_checklist', checklist)] },
      guide('our_tests', { ...report, verified: false, result: 'Private draft text' }),
    )
    const html = renderToString(<ArticleContentRenderer document={doc} strict />)
    expect(html).toContain('Check the label')
    expect(html).toContain('Checked 0 / 1')
    expect(html).not.toContain('Private draft text')
  })
  it('renders a nested game with legacy metadata, an override image and a host detail link', () => {
    const article: ArticleDocument = {
      type: 'doc', usedComponents: ['game'], content: [{ type: 'blockquote', content: [{
        type: 'appGameCard', attrs: {
          kind: 'game', item: { id: 0, name: 'Maze', banner: '/first.jpg' }, displayImage: '/override.jpg',
        },
      }] }],
    }
    const html = renderToString(<ArticleContentRenderer document={article} strict
      resolveAppGameLink={(item, kind) => '/' + kind + '/' + item.id} />)
    expect(html).toContain('href="/game/0"')
    expect(html).toContain('src="/override.jpg"')
    expect(html).not.toContain('/first.jpg')
  })
  it('renders resource images, description and footer and respects reveal boundaries on the server', () => {
    const render = (revealedKeys: string[]) => renderToString(<ArticleContentRenderer document={example} revealedKeys={revealedKeys} resourceQuestionFooterText="SSR footer" />)
    const locked = render([])
    expect(locked).toContain('acp-resource-question__image')
    expect(locked).toContain('acp-resource-question__description')
    expect(locked).toContain('SSR footer')
    expect(locked).not.toMatch(/<(fieldset|legend)/)
    expect(locked).not.toContain('data-anchor-id="basics"')
    expect(render(['reading-step-1', 'reading-step-2'])).toContain('data-anchor-id="summary"')
  })
  it('renders without browser globals or an extra document wrapper', () => {
    const html = renderToString(
      <ArticleContentRenderer
        document={{
          type: 'doc',
          content: [
            { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: 'SSR' }] },
            { type: 'paragraph', content: [{ type: 'text', text: 'Ready' }] },
          ],
        }}
      />,
    )

    expect(html).toContain('<h1')
    expect(html).toContain('SSR')
    expect(html).toContain('<p')
    expect(html).not.toContain('acp-document')
  })
})
