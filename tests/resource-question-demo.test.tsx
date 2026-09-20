// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ResourceQuestionDemo from '../demo/ResourceQuestionDemo'
import App from '../demo/App'
import example from '../examples/resource-question.json'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) => window.setTimeout(() => fn(0), 16))
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id))
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })
async function tick(time = 20) { await act(async () => { vi.advanceTimersByTime(time); await Promise.resolve() }); await act(async () => { vi.advanceTimersByTime(20) }) }

describe('React demo resource controls', () => {
  it.each([false, true])('imports JSON, displays option attributes and changes footer (main=%s)', async main => {
    const result = render(<StrictMode>{main ? <App /> : <ResourceQuestionDemo />}</StrictMode>)
    fireEvent.change(result.getByLabelText('文章 JSON'), { target: { value: JSON.stringify(example) } })
    fireEvent.click(result.getByRole('button', { name: '应用 JSON' }))
    fireEvent.change(result.getByLabelText('问题底部文本'), { target: { value: 'Custom footer' } })
    expect(result.container.querySelector('.acp-resource-question__footer')!.textContent).toBe('Custom footer')
    fireEvent.click(result.container.querySelector('[data-option-id="basics"]')!)
    await tick()
    expect(JSON.parse(result.getByLabelText('最近的选项事件').textContent!).option).toEqual({ id: 'basics', label: '先了解基础', targetAnchorId: 'basics' })
    expect(result.container.querySelector('[data-anchor-id="basics"]')).not.toBeNull()
    fireEvent.change(result.getByLabelText('文章 JSON'), { target: { value: '{invalid' } })
    fireEvent.click(result.getByRole('button', { name: '应用 JSON' }))
    expect(result.getByRole('alert')).toBeTruthy()
    expect(result.container.querySelector('[data-anchor-id="basics"]')).not.toBeNull()
    fireEvent.change(result.getByLabelText('文章 JSON'), { target: { value: JSON.stringify(example) } })
    fireEvent.click(result.getByRole('button', { name: '应用 JSON' }))
    expect(result.container.querySelector('[data-anchor-id="basics"]')).toBeNull()
  })
  it('waits for business delay and then for the manual navigation button', async () => {
    const result = render(<StrictMode><ResourceQuestionDemo /></StrictMode>)
    fireEvent.change(result.getByLabelText('业务行为'), { target: { value: 'delay' } })
    fireEvent.click(result.getByLabelText('由页面决定滚动时机'))
    fireEvent.click(result.container.querySelector('[data-option-id="basics"]')!)
    expect(result.container.querySelector('[data-anchor-id="basics"]')).toBeNull()
    await tick(800)
    const anchor = result.container.querySelector('[data-anchor-id="basics"]')!
    expect(anchor).not.toBeNull()
    expect(document.activeElement).not.toBe(anchor)
    fireEvent.click(result.getByRole('button', { name: '滚动到所选锚点' }))
    await tick()
    expect(document.activeElement).toBe(anchor)
  })
  it.each(['取消本次操作', '重新隐藏', '载入解锁示例'])('prevents stale business approval after %s', async name => {
    const result = render(<ResourceQuestionDemo />)
    fireEvent.change(result.getByLabelText('业务行为'), { target: { value: 'delay' } })
    fireEvent.click(result.container.querySelector('[data-option-id="basics"]')!)
    fireEvent.click(result.getByRole('button', { name }))
    await tick(800)
    expect(result.container.querySelector('[data-anchor-id="basics"]')).toBeNull()
  })
  it('keeps content hidden when business rejects the choice', async () => {
    const result = render(<ResourceQuestionDemo />)
    fireEvent.change(result.getByLabelText('业务行为'), { target: { value: 'reject' } })
    fireEvent.click(result.container.querySelector('[data-option-id="basics"]')!)
    await tick()
    expect(result.container.querySelector('[data-anchor-id="basics"]')).toBeNull()
    expect(result.getByLabelText('最近的选项事件').textContent).toContain('basics')
  })
})
