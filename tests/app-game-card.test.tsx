// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../demo/App'
import ArticleContentRenderer, {
  validateArticleDocument, type AppGameCardClick, type AppGameCardNode, type ArticleDocument,
} from '../src'

afterEach(cleanup)

const item = {
  id: 0, name: 'Atlas', category: 'Maps', rating: 0, version: '1.2', developer: 'Studio',
  icon: 'https://www.doitme.link/atlas.png', banner: ' , /first.jpg , /second.jpg',
}
const card: AppGameCardNode = {
  type: 'appGameCard', attrs: { kind: 'app', item, labels: { developer: '团队' } },
}
const article: ArticleDocument = { type: 'doc', content: [card], used_components: ['app'] }

describe('appGameCard', () => {
  it('renders saved values, resolves each label independently and uses the first nonempty banner URL', () => {
    expect(validateArticleDocument(article)).toEqual({ valid: true, issues: [] })
    const view = render(<ArticleContentRenderer document={article} strict imageBaseUrl="/assets"
      appGameCardLabels={{ rating: '评分', developer: '开发者' }} />)
    expect(view.getByText('Atlas')).toBeTruthy()
    expect(view.getByText('Maps')).toBeTruthy()
    expect([...view.container.querySelectorAll('dt')].map(term => term.textContent)).toEqual(['评分', 'Version', '团队'])
    expect([...view.container.querySelectorAll('dd')].map(detail => detail.textContent)).toEqual(['0 ★', '1.2', 'Studio'])
    expect(view.container.querySelector('img')?.getAttribute('src')).toBe('/assets/atlas.png')
    expect(view.getByAltText('Atlas展示图').getAttribute('src')).toBe('/first.jpg')
    expect(view.queryByRole('link')).toBeNull()
  })

  it('resolves during render and lets the host intercept navigation using the saved snapshot', () => {
    const resolve = vi.fn(() => '/apps/0')
    const click = vi.fn(({ event }: AppGameCardClick) => event.preventDefault())
    const view = render(<ArticleContentRenderer document={article} resolveAppGameLink={resolve} onAppGameClick={click} />)
    expect(resolve).toHaveBeenCalledWith(item, 'app')
    const link = view.getByRole('link', { name: 'View App' })
    expect(link.getAttribute('href')).toBe('/apps/0')
    expect(fireEvent.click(link)).toBe(false)
    expect(click).toHaveBeenCalledOnce()
    expect(click.mock.calls[0][0]).toMatchObject({ item, kind: 'app', href: '/apps/0' })
    expect(click.mock.calls[0][0].item).not.toBe(item)
    view.rerender(<ArticleContentRenderer document={article} resolveAppGameLink={() => '/new-route'} />)
    expect(link.getAttribute('href')).toBe('/new-route')
  })

  it('keeps unselected cards and absent URLs link-free', () => {
    const resolve = vi.fn(() => '  ')
    const view = render(<ArticleContentRenderer document={{ type: 'doc', content: [
      { type: 'appGameCard', attrs: { kind: 'game' } }, card,
    ] }} resolveAppGameLink={resolve} strict />)
    expect(view.getByText('待选择游戏')).toBeTruthy()
    expect(resolve).toHaveBeenCalledTimes(1)
    expect(view.queryByRole('link')).toBeNull()
  })

  it('omits unsafe images and links and contains resolver failures', () => {
    const report = vi.fn()
    const document = { type: 'doc', content: [{ ...card, attrs: {
      ...card.attrs, item: { ...item, icon: 'javascript:void(0)' }, displayImage: 'data:text/html,hello',
    } }] }
    const view = render(<ArticleContentRenderer document={document} resolveAppGameLink={() => 'javascript:void(0)'} onRenderError={report} />)
    expect(view.container.querySelector('a,img')).toBeNull()
    for (const path of ['/content/0', '/content/0/attrs/displayImage', '/content/0/attrs/item/icon']) {
      expect(report).toHaveBeenCalledWith(expect.objectContaining({ code: 'UNSAFE_URL', path }))
    }
    view.rerender(<ArticleContentRenderer document={document} resolveAppGameLink={() => { throw Error('missing route') }} onRenderError={report} />)
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ code: 'LINK_RESOLUTION_FAILED', path: '/content/0' }))
    expect(view.getByText('Atlas')).toBeTruthy()
    expect(view.queryByRole('link')).toBeNull()
  })

  it('rejects invalid snapshots in strict mode and skips them in tolerant mode', () => {
    const document = { type: 'doc', content: [{ ...card, attrs: { kind: 'game', item: { id: ' ' } } }, card] }
    expect(validateArticleDocument(document).issues).toContainEqual(expect.objectContaining({
      code: 'MISSING_PROPERTY', path: '/content/0/attrs/item/name', nodeType: 'appGameCard',
    }))
    const view = render(<ArticleContentRenderer document={document} strict />)
    expect(view.getByRole('alert')).toBeTruthy()
    view.rerender(<ArticleContentRenderer document={document} />)
    expect(view.container.querySelectorAll('[data-node-type="appGameCard"]')).toHaveLength(1)
  })

  it('validates component metadata when present and accepts older documents', () => {
    for (const key of ['used_components', 'usedComponents']) {
      for (const ids of [['game', 'game'], ['unknown'], 'app']) {
        expect(validateArticleDocument({ ...article, [key]: ids }).valid).toBe(false)
      }
    }
    expect(validateArticleDocument({ ...article, usedComponents: ['app'] }).valid).toBe(true)
    expect(validateArticleDocument({ type: 'doc', content: [card] }).valid).toBe(true)
  })

  it.each([NaN, Infinity, -Infinity])('rejects a nonfinite numeric rating (%s)', rating => {
    const result = validateArticleDocument({ type: 'doc', content: [{
      ...card, attrs: { ...card.attrs, item: { ...item, rating } },
    }] })
    expect(result.valid).toBe(false)
    expect(result.issues).toContainEqual(expect.objectContaining({
      code: 'INVALID_TYPE', path: '/content/0/attrs/item/rating',
    }))
  })

  it('demonstrates both detail routes, prefix changes, and navigation interception', () => {
    const view = render(<App cardDemo />)
    const prefix = view.getByLabelText('卡片详情页前缀（留空隐藏链接）')
    expect(view.getByRole('link', { name: 'View App' }).getAttribute('href')).toBe('/catalog/apps/42')
    fireEvent.change(prefix, { target: { value: '/zh/' } })
    const game = view.getByRole('link', { name: 'View Game' })
    expect(game.getAttribute('href')).toBe('/zh/games/grid-maze')
    expect(fireEvent.click(game)).toBe(false)
    expect(view.getByText('/zh/games/grid-maze')).toBeTruthy()
    fireEvent.change(prefix, { target: { value: '' } })
    expect(view.queryByRole('link', { name: 'View Game' })).toBeNull()
  })

  it('updates each card’s captions from its own article JSON in the demo', () => {
    const view = render(<App cardDemo />)
    const input = view.getByRole('textbox', { name: '文章 JSON' }) as HTMLTextAreaElement
    const sample: { content: AppGameCardNode[] } = JSON.parse(input.value)
    expect(sample.content[0].attrs.labels).toEqual({ rating: '评分', version: '版本', developer: '开发者' })
    sample.content[0].attrs.labels = { rating: '用户评分', version: '发行版本', developer: '发行商' }
    sample.content[1].attrs.labels = { developer: '制作团队' }
    fireEvent.change(input, { target: { value: JSON.stringify(sample) } })
    fireEvent.click(view.getByRole('button', { name: '应用 JSON' }))
    expect(view.getAllByRole('term').map(term => term.textContent)).toEqual([
      '用户评分', '发行版本', '发行商', 'Rating', 'Version', '制作团队',
    ])
  })

  it('applies a custom card resolver, preserves it on syntax errors and restores the example', () => {
    const view = render(<App cardDemo />)
    const editor = within(view.getByRole('region', { name: '自定义卡片跳转链接' }))
    const input = editor.getByLabelText('resolveAppGameLink 函数')
    const apply = editor.getByRole('button', { name: '应用回调' })
    const app = view.getByRole('link', { name: 'View App' })
    fireEvent.change(input, { target: { value: '(item, kind) => kind === "app" ? "/store?id=" + item.id : null' } })
    expect(app.getAttribute('href')).toBe('/catalog/apps/42')
    fireEvent.click(apply)
    expect(app.getAttribute('href')).toBe('/store?id=42')
    expect(view.queryByRole('link', { name: 'View Game' })).toBeNull()
    fireEvent.change(input, { target: { value: 'function (' } })
    fireEvent.click(apply)
    expect(editor.getByRole('alert')).toBeTruthy()
    expect(app.getAttribute('href')).toBe('/store?id=42')
    fireEvent.click(editor.getByRole('button', { name: '恢复示例' }))
    expect(app.getAttribute('href')).toBe('/catalog/apps/42')
    expect(view.getByRole('link', { name: 'View Game' }).getAttribute('href')).toBe('/catalog/games/grid-maze')
  })
})
