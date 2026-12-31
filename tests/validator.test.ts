import { describe, expect, it } from 'vitest'
import { validateArticleDocument } from '../src'

describe('validateArticleDocument', () => {
  it('accepts protocol defaults omitted from JSON', () => {
    const result = validateArticleDocument({
      type: 'doc',
      content: [
        {
          type: 'orderedList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    {
                      type: 'text',
                      text: 'default values',
                      marks: [{ type: 'link', attrs: { href: '/details' } }],
                    },
                  ],
                },
              ],
            },
          ],
        },
        { type: 'image', attrs: { src: '/image.png' } },
      ],
    })

    expect(result).toEqual({ valid: true, issues: [] })
  })

  it('rejects explicitly undefined list starts and link targets', () => {
    const result = validateArticleDocument({
      type: 'doc',
      content: [
        {
          type: 'orderedList', attrs: { start: undefined },
          content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }],
        },
        {
          type: 'paragraph', content: [{
            type: 'text', text: 'details', marks: [{ type: 'link', attrs: { href: '/details', target: undefined } }],
          }],
        },
      ],
    })

    expect(result.valid).toBe(false)
    expect(result.issues.map(issue => issue.path)).toEqual(expect.arrayContaining([
      '/content/0/attrs/start', '/content/1/content/0/marks/0/attrs/target',
    ]))
  })

  it('rejects missing entries in JavaScript arrays', () => {
    const content = new Array(2)
    content[1] = { type: 'paragraph', content: [{ type: 'text', text: 'example', marks: new Array(1) }] }
    const result = validateArticleDocument({ type: 'doc', content })

    expect(result.valid).toBe(false)
    expect(result.issues.map(issue => issue.path)).toEqual(expect.arrayContaining([
      '/content/0', '/content/1/content/0/marks/0',
    ]))
  })

  it('accepts href and custom link mark variants', () => {
    const result = validateArticleDocument({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'href',
              marks: [{ type: 'link', attrs: { type: 'href', href: '/direct', target: '_self' } }],
            },
            {
              type: 'text',
              text: 'custom',
              marks: [
                {
                  type: 'link',
                  attrs: { type: 'custom', id: '42', title: 'Article details', target: '_blank' },
                },
              ],
            },
          ],
        },
      ],
    })

    expect(result).toEqual({ valid: true, issues: [] })
  })

  it('enforces conditional fields for link marks', () => {
    const result = validateArticleDocument({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'invalid custom',
              marks: [{ type: 'link', attrs: { type: 'custom', title: 'Missing id', href: '/bad' } }],
            },
            {
              type: 'text',
              text: 'invalid href',
              marks: [{ type: 'link', attrs: { type: 'href', href: '/direct', id: 'not-allowed' } }],
            },
          ],
        },
      ],
    })

    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'MISSING_PROPERTY', path: '/content/0/content/0/marks/0/attrs/id' }),
        expect.objectContaining({ code: 'INVALID_VALUE', path: '/content/0/content/0/marks/0/attrs/href' }),
        expect.objectContaining({ code: 'INVALID_VALUE', path: '/content/0/content/1/marks/0/attrs/id' }),
      ]),
    )
  })

  it('enforces content models and table column consistency', () => {
    const result = validateArticleDocument({
      type: 'doc',
      content: [
        { type: 'blockquote', content: [] },
        {
          type: 'codeBlock',
          content: [
            { type: 'text', text: 'one' },
            { type: 'text', text: 'two' },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableCell', content: [{ type: 'paragraph' }] },
                { type: 'tableCell', content: [{ type: 'paragraph' }] },
              ],
            },
            {
              type: 'tableRow',
              content: [{ type: 'tableCell', content: [{ type: 'paragraph' }] }],
            },
          ],
        },
      ],
    })

    expect(result.valid).toBe(false)
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(['INVALID_CONTENT', 'TABLE_COLUMN_MISMATCH']),
    )
    expect(result.issues.find((issue) => issue.code === 'TABLE_COLUMN_MISMATCH')?.path).toBe(
      '/content/2/content/1/content',
    )
  })

  it('reports unknown properties, nodes, marks, and invalid attributes', () => {
    const result = validateArticleDocument({
      type: 'doc',
      unexpected: true,
      content: [
        { type: 'unsupported' },
        {
          type: 'heading',
          attrs: { level: 9, textAlign: 'middle' },
          content: [{ type: 'text', text: 'Heading', marks: [{ type: 'rainbow' }] }],
        },
      ],
    })

    expect(result.valid).toBe(false)
    expect(result.issues.map((issue) => issue.code)).toEqual(
      expect.arrayContaining(['UNKNOWN_PROPERTY', 'UNKNOWN_NODE', 'UNKNOWN_MARK', 'INVALID_VALUE']),
    )
  })

  it('accepts link articleButtons with their own href and without a business id', () => {
    const result = validateArticleDocument({
      type: 'doc',
      content: [
        {
          type: 'articleButton',
          attrs: { text: 'Read the guide', style: 'link', href: '/guides/getting-started' },
        },
        {
          type: 'articleButton',
          attrs: { text: 'Link without a destination', style: 'link' },
        },
      ],
    })

    expect(result).toEqual({ valid: true, issues: [] })
  })

  it('accepts optional articleButton language strings and reports non-string values at the attribute', () => {
    const button = { type: 'articleButton', attrs: { id: 'primary', text: 'Primary', style: 'button' } }
    const withLanguage = (language: unknown) => ({ ...button, attrs: { ...button.attrs, language } })
    expect(validateArticleDocument({
      type: 'doc', content: [button, withLanguage(''), withLanguage('zh-Hant-TW')],
    })).toEqual({ valid: true, issues: [] })
    for (const language of [123, null]) {
      const result = validateArticleDocument({ type: 'doc', content: [withLanguage(language)] })
      expect(result.valid).toBe(false)
      expect(result.issues).toContainEqual(expect.objectContaining({
        code: 'INVALID_TYPE', path: '/content/0/attrs/language',
      }))
    }
  })

  it('enforces the conditional articleButton id and href rules', () => {
    const result = validateArticleDocument({
      type: 'doc',
      content: [
        { type: 'articleButton', attrs: { text: 'Missing id', style: 'button' } },
        {
          type: 'articleButton',
          attrs: { id: 'unexpected-href', text: 'Unexpected href', style: 'text', href: '/bad' },
        },
      ],
    })

    expect(result.valid).toBe(false)
    expect(result.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'MISSING_PROPERTY', path: '/content/0/attrs/id' }),
        expect.objectContaining({ code: 'INVALID_VALUE', path: '/content/1/attrs/href' }),
      ]),
    )
  })

  it('rejects an unsupported protocol version', () => {
    const result = validateArticleDocument(
      { type: 'doc', content: [] },
      { protocolVersion: 2 },
    )

    expect(result.valid).toBe(false)
    expect(result.issues[0]?.code).toBe('UNSUPPORTED_PROTOCOL')
  })
})
