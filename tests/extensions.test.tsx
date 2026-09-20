// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import ArticleContentRenderer, { validateArticleDocument, type ArticleDocument, type ImageNode } from '../src'
import { validateDocumentSchema } from '../src/protocols/v1/schema'
import { freezeDeep, paragraph, question } from './resource-fixtures'
import example from '../examples/resource-question.json'

afterEach(cleanup)
describe('v1 extensions', () => {
  it('validates the complete example and renders question image, description and footer as plain text', () => {
    const document = freezeDeep(example)
    expect(validateArticleDocument(document)).toEqual({ valid: true, issues: [] })
    const { container } = render(<ArticleContentRenderer document={document} resourceQuestionFooterText="<b>Footer</b>" strict />)
    const q = container.querySelector('.acp-resource-question')!
    expect(q.tagName).toBe('DIV')
    expect(q.querySelector('fieldset,legend,b')).toBeNull()
    expect(Array.from(q.children).map(child => child.className)).toEqual([
      'acp-resource-question__image', 'acp-resource-question__title', 'acp-resource-question__description',
      'acp-resource-question__options', 'acp-resource-question__footer',
    ])
    expect(q.querySelector('img')!.getAttribute('src')).toBe('/demo-image.svg')
    expect(q.querySelector('img')!.getAttribute('width')).toBe('800')
    expect(q.querySelector('.acp-resource-question__description')!.textContent).toBe(example.content[2].attrs!.description)
    expect(q.lastElementChild!.textContent).toBe('<b>Footer</b>')
  })
  it('renders safe text colors, highlight, font size and anchors', () => {
    const document: ArticleDocument = freezeDeep({ type: 'doc', content: [{ type: 'paragraph', attrs: { fontSize: 24, anchorId: 'p', textAlign: 'right' }, content: [{ type: 'text', text: 'Color', marks: [{ type: 'textStyle', attrs: { color: '#123AbC' } }, { type: 'highlight', attrs: { color: '#ffeedd' } }] }] }] })
    expect(validateArticleDocument(document).valid).toBe(true)
    const { container } = render(<ArticleContentRenderer document={document} strict />)
    expect(container.querySelector('p')!.style.fontSize).toBe('24px')
    expect(container.querySelector('p')!.getAttribute('data-anchor-id')).toBe('p')
    expect(container.querySelector('span')!.style.color).toBe('rgb(18, 58, 188)')
    expect(container.querySelector('mark')!.style.backgroundColor).toBe('rgb(255, 238, 221)')
  })
  it.each([7, 97, 2.5, '24', null])('rejects invalid font size %s', fontSize => {
    expect(validateArticleDocument({ type: 'doc', content: [{ type: 'paragraph', attrs: { fontSize } }] }).valid).toBe(false)
  })
  it.each(['red', '#fff', '#11223344', 'url(javascript:alert(1))'])('rejects invalid colors %s', color => {
    const document = { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Text', marks: [{ type: 'textStyle', attrs: { color } }] }] }] }
    expect(validateArticleDocument(document).valid).toBe(false)
    expect(render(<ArticleContentRenderer document={document} />).container.querySelector('[style]')).toBeNull()
  })
  const image = (): ImageNode => ({ type: 'image', attrs: { src: '/x.png', imageLayout: 'two-column', width: 800, height: 400 } })
  it('pairs adjacent images, keeps odd rows and breaks on blocks and custom slots', () => {
    const document: ArticleDocument = { type: 'doc', content: [image(), image(), image(), paragraph('break'), image(), image()] }
    const result = render(<ArticleContentRenderer document={document} customSlots={[{ id: 'ad', location: 6, content: <aside>Ad</aside> }]} />)
    expect(Array.from(result.container.querySelectorAll('.acp-image-row')).map(row => row.querySelectorAll('img').length)).toEqual([2, 1, 1, 1])
    result.rerender(<ArticleContentRenderer document={{ type: 'doc', content: [{ type: 'blockquote', content: [image(), image(), image()] }] }} />)
    expect(Array.from(result.container.querySelectorAll('blockquote .acp-image-row')).map(row => row.querySelectorAll('img').length)).toEqual([2, 1])
  })
  it.each(['/question.png', '//cdn.example.com/q.png', 'https://example.com/q.png', 'data:image/png;base64,aGVsbG8='])('accepts protocol question image URL %s', src => {
    const q = question('one'); q.attrs.image = { src }
    const document = { type: 'doc', content: [q] }
    expect(validateDocumentSchema(document)).toEqual([])
    expect(validateArticleDocument(document).valid).toBe(true)
    expect(render(<ArticleContentRenderer document={document} strict />).container.querySelector('img')!.getAttribute('src')).toBe(src)
  })
  it.each(['javascript:alert(1)', 'data:text/html;base64,aGVsbG8=', 'data:image/svg+xml;base64,aGVsbG8=', 'https://example.com/a b.png'])('rejects unsafe question image URL %s', src => {
    const q = question('one'); q.attrs.image = { src }
    const document = { type: 'doc', content: [q] }
    expect(validateArticleDocument(document).issues).toContainEqual(expect.objectContaining({ code: 'UNSAFE_URL', path: '/content/0/attrs/image/src' }))
    expect(render(<ArticleContentRenderer document={document} />).container.querySelector('img')).toBeNull()
  })
  it('rejects malformed image properties and applies the image base URL', () => {
    const q = question('one'); q.attrs.image = { src: 'https://www.doitme.link/question.png', alt: '<img>' }
    const document = { type: 'doc', content: [q] }
    expect(render(<ArticleContentRenderer document={document} imageBaseUrl="https://cdn.example.com/" />).container.querySelector('img')!.getAttribute('src')).toBe('https://cdn.example.com/question.png')
    for (const invalid of [null, {}, { src: '/q.png', width: 0 }, { src: '/q.png', alt: null }, { src: '/q.png', onerror: 'alert(1)' }]) {
      const bad = { ...document, content: [{ ...q, attrs: { ...q.attrs, image: invalid } }] }
      expect(validateDocumentSchema(bad).length).toBeGreaterThan(0)
      expect(validateArticleDocument(bad).valid).toBe(false)
    }
  })
})
