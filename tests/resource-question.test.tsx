// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { StrictMode, Suspense, startTransition, useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ArticleContentRenderer, { getVisibleContent, validateArticleDocument, type ArticleContentRendererProps, type ArticleRendererRuntime, type ResourceQuestionNavigationRequest } from '../src'
import { article, freezeDeep, paragraph, question } from './resource-fixtures'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => window.setTimeout(() => fn(0), 16))
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id))
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })
async function layout() { await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(20) }) }
function setup(extra: Partial<ArticleContentRendererProps> = {}) {
  const selected = vi.fn(), errors = vi.fn()
  let runtime!: ArticleRendererRuntime
  let props: ArticleContentRendererProps = { document: freezeDeep(article()), onOptionSelect: selected, onRenderError: errors, onRendererReady: value => { runtime = value }, ...extra }
  const result = render(<StrictMode><ArticleContentRenderer {...props} /></StrictMode>)
  return { ...result, selected, errors,
    select(index = 0) { fireEvent.click(result.container.querySelectorAll('button')[index]) },
    update(next: Partial<ArticleContentRendererProps>) { props = { ...props, ...next }; result.rerender(<StrictMode><ArticleContentRenderer {...props} /></StrictMode>) },
    cancel() { runtime.cancelPendingNavigation() },
  }
}

describe('resource question protocol and visibility', () => {
  it.each([[], ['reveal-one'], ['reveal-two'], ['reveal-one', 'reveal-two']].map(keys => ({ keys })))('matches ordered visibility for $keys', ({ keys }) => {
    const doc = freezeDeep(article())
    const result = setup({ document: doc, revealedKeys: keys })
    expect(result.container.children.length).toBe(getVisibleContent(doc, keys).length)
    expect(!!result.container.querySelector('[data-anchor-id="last"]')).toBe(keys.length === 2)
  })
  it('returns immutable option attributes, displays descriptions/footer and never auto-unlocks', async () => {
    const result = setup({ resourceQuestionFooterText: '<b>Footer</b>\nSecond line' })
    const q = result.container.querySelector('.acp-resource-question')!
    expect(q.tagName).toBe('DIV')
    expect(q.getAttribute('role')).toBe('group')
    expect(q.querySelector('fieldset,legend,b')).toBeNull()
    expect(q.querySelector('.acp-resource-question__description')!.textContent).toBe('Saved description')
    expect(q.lastElementChild!.textContent).toBe('<b>Footer</b>\nSecond line')
    result.select(); result.select(); await layout()
    expect(result.selected).toHaveBeenCalledTimes(2)
    const event = result.selected.mock.lastCall![0]
    expect(event).toEqual({ questionId: 'one', resourceId: 'shared-resource', optionId: 'stable-a', option: { id: 'stable-a', label: 'Same label', targetAnchorId: 'last' }, revealKey: 'reveal-one', targetAnchorId: 'last' })
    expect(Object.isFrozen(event.option)).toBe(true)
    expect(Reflect.set(event.option, 'label', 'Changed')).toBe(false)
    expect(result.container.querySelector('[data-anchor-id="last"]')).toBeNull()
    expect(window.scrollTo).not.toHaveBeenCalled()
    result.update({ resourceQuestionFooterText: 'New text' })
    expect(q.lastElementChild!.textContent).toBe('New text')
    result.update({ resourceQuestionFooterText: ' \n ' })
    expect(q.querySelector('.acp-resource-question__footer')).toBeNull()
  })
  it('does not mount slots behind locked questions', () => {
    const slot = vi.fn(() => <aside>Slot</aside>)
    const Slot = slot
    const result = setup({ customSlots: [{ id: 'ad', location: 3, content: <Slot /> }] })
    expect(slot).not.toHaveBeenCalled()
    result.update({ revealedKeys: ['reveal-one'] })
    expect(result.container.querySelector('aside')).not.toBeNull()
    result.update({ revealedKeys: [] })
    expect(result.container.querySelector('aside')).toBeNull()
  })
  it.each(['question', 'option', 'revealKey', 'anchor', 'nested'])('rejects invalid %s identities/placement even in tolerant mode', (kind) => {
    const first = question('one'), second = question('two')
    const doc = { type: 'doc', content: [first, second, paragraph('last'), paragraph('another')] as unknown[] }
    if (kind === 'question') second.attrs.id = first.attrs.id
    if (kind === 'revealKey') second.attrs.revealKey = first.attrs.revealKey
    if (kind === 'option') first.attrs.options[1].id = first.attrs.options[0].id
    if (kind === 'anchor') doc.content[3] = paragraph('last')
    if (kind === 'nested') doc.content[0] = { type: 'blockquote', content: [first] }
    expect(validateArticleDocument(doc).valid).toBe(false)
    const result = setup({ document: doc })
    expect(result.container.querySelector('[role="alert"]')).not.toBeNull()
    expect(result.container.querySelector('button')).toBeNull()
  })
  it('keeps missing target warnings non-fatal and emits unbound/stale selections', async () => {
    const callback = vi.fn()
    const result = setup({ document: { type: 'doc', content: [question('one', 'gone')] }, strict: true, onAnchorNavigate: callback })
    result.select(); result.select(1); await layout()
    expect(result.selected).toHaveBeenCalledTimes(2)
    expect(result.selected.mock.lastCall![0]).not.toHaveProperty('targetAnchorId')
    expect(callback).not.toHaveBeenCalled()
    expect(result.errors).toHaveBeenCalledWith(expect.objectContaining({ code: 'MISSING_ANCHOR', severity: 'warning' }))
  })
})

describe('React navigation lifecycle', () => {
  it('waits across all hidden boundaries and scrolls/focuses only once after the commit', async () => {
    const result = setup(); result.select(); await layout()
    result.update({ revealedKeys: ['reveal-one'] }); await layout()
    expect(window.scrollTo).not.toHaveBeenCalled()
    result.update({ revealedKeys: ['reveal-one', 'reveal-two'] }); await layout()
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(result.container.querySelector('[data-anchor-id="last"]'))
    result.update({ scrollOffset: 10 }); await layout()
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
  })
  it('registers a task before synchronous host updates and cancellation', async () => {
    const result = setup({ onOptionSelect: () => flushSync(() => result.update({ revealedKeys: ['reveal-one', 'reveal-two'] })) })
    result.select(); await layout()
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
    const callback = vi.fn()
    const cancelled = setup({ onOptionSelect: () => cancelled.cancel(), onAnchorNavigate: callback })
    cancelled.select(); await layout()
    expect(callback).not.toHaveBeenCalled()
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
  })
  it('lets the host choose when to scroll and ignores promise completion alone', async () => {
    let request!: ResourceQuestionNavigationRequest
    const callback = vi.fn(async (value: ResourceQuestionNavigationRequest) => { request = value })
    const result = setup({ onAnchorNavigate: callback })
    result.select(); result.update({ revealedKeys: ['reveal-one', 'reveal-two'] }); await layout()
    expect(callback).toHaveBeenCalledTimes(1)
    expect(request.option.label).toBe('Same label')
    expect(window.scrollTo).not.toHaveBeenCalled()
    request.scrollToAnchor(); request.scrollToAnchor(); await layout()
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
    request.scrollToAnchor(); await layout()
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
    result.update({ onAnchorNavigate: undefined }); result.select(); await layout()
    expect(window.scrollTo).toHaveBeenCalledTimes(2)
  })
  it.each(['request', 'runtime', 'document', 'key', 'relock', 'unbound', 'unmount'])('invalidates saved requests on %s', async (reason) => {
    let request!: ResourceQuestionNavigationRequest
    const result = setup({ revealedKeys: ['reveal-one', 'reveal-two'], onAnchorNavigate: value => { request = value } })
    result.select()
    if (reason === 'request') request.cancel()
    if (reason === 'runtime') result.cancel()
    if (reason === 'document') result.update({ document: article() })
    if (reason === 'key') result.update({ articleKey: 2 })
    if (reason === 'relock') { result.update({ revealedKeys: [] }); result.update({ revealedKeys: ['reveal-one', 'reveal-two'] }) }
    if (reason === 'unbound') result.select(1)
    if (reason === 'unmount') result.unmount()
    request.scrollToAnchor(); await layout()
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
  it('keeps newer requests isolated from stale callback handles and failures', async () => {
    const requests: ResourceQuestionNavigationRequest[] = []
    let reject!: (error: Error) => void
    const result = setup({ revealedKeys: ['reveal-one', 'reveal-two'], onAnchorNavigate: request => {
      requests.push(request)
      if (requests.length === 1) return new Promise<void>((_, fail) => { reject = fail })
    } })
    result.select(); result.select()
    requests[0].cancel(); requests[0].scrollToAnchor(); reject(new Error('stale')); await layout()
    expect(result.errors).not.toHaveBeenCalled()
    expect(window.scrollTo).not.toHaveBeenCalled()
    requests[1].scrollToAnchor(); await layout()
    expect(window.scrollTo).toHaveBeenCalledTimes(1)
  })
  it.each([false, true])('reports callback failures without automatic fallback (async=%s)', async (async) => {
    const result = setup({ revealedKeys: ['reveal-one', 'reveal-two'], onAnchorNavigate: () => {
      if (async) return Promise.reject(new Error('failure'))
      throw new Error('failure')
    } })
    result.select(); await layout()
    expect(result.errors).toHaveBeenCalledWith(expect.objectContaining({ code: 'NAVIGATION_CALLBACK_FAILED' }))
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
  it('isolates duplicate anchors across instances and respects container offsets', async () => {
    const result = setup({ revealedKeys: ['reveal-one', 'reveal-two'] })
    const other = setup({ revealedKeys: ['reveal-one', 'reveal-two'] })
    const container = result.container
    container.scrollTo = vi.fn()
    container.scrollTop = 40
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({ top: 100 } as DOMRect)
    vi.spyOn(container.querySelector('[data-anchor-id="last"]')!, 'getBoundingClientRect').mockReturnValue({ top: 300 } as DOMRect)
    result.update({ scrollContainer: () => container, scrollOffset: 20 }); result.select(); await layout()
    expect(container.scrollTo).toHaveBeenCalledWith({ top: 220, behavior: 'auto' })
    expect(other.selected).not.toHaveBeenCalled()
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
  it('does not activate a speculative concurrent render that suspends', async () => {
    const selected = vi.fn(), oldDoc = freezeDeep(article()), never = new Promise(() => {})
    let replace!: () => void
    function Pending(): never { throw never }
    function Host() {
      const [pending, setPending] = useState(false)
      replace = () => startTransition(() => setPending(true))
      return <Suspense fallback={<p>Waiting</p>}><ArticleContentRenderer document={pending ? article() : oldDoc} onOptionSelect={selected} />{pending && <Pending />}</Suspense>
    }
    const result = render(<Host />)
    await act(async () => replace())
    fireEvent.click(result.container.querySelector('button')!)
    expect(selected).toHaveBeenCalledTimes(1)
  })
})
