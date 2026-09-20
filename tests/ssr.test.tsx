import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ArticleContentRenderer from '../src'
import example from '../examples/resource-question.json'

describe('server-side rendering', () => {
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
