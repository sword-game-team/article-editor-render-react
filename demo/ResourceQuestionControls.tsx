import example from '../examples/resource-question.json'
import type { ArticleDocument } from '../src'
import type { useResourceQuestions } from './useResourceQuestions'

export default function ResourceQuestionControls({ controller: c }: { controller: ReturnType<typeof useResourceQuestions> }) {
  const questions = c.document.content.filter(node => node.type === 'resourceQuestion')
  return <section className="resource-demo-controls" aria-label="隐藏内容解锁示例">
    <h3>隐藏内容解锁示例</h3>
    <p>点击选项由页面处理解锁。完整 JSON 已在内存中；本示例用定时器模拟业务等待。</p>
    <button type="button" onClick={() => c.applyDocument(JSON.parse(JSON.stringify(example)) as ArticleDocument)}>载入解锁示例</button>
    <label>业务行为<select value={c.mode} onChange={event => c.changeMode(event.target.value)}>
      <option value="allow">立即允许</option><option value="delay">800ms 后允许</option><option value="reject">拒绝</option>
    </select></label>
    <button type="button" onClick={c.cancel}>取消本次操作</button>{' '}
    <button type="button" onClick={c.reset}>重新隐藏</button>
    <label>问题底部文本<textarea value={c.footerText} onChange={event => c.setFooterText(event.target.value)} rows={2} /></label>
    <label><input type="checkbox" checked={c.manualNavigation} onChange={event => c.changeNavigationMode(event.target.checked)} />由页面决定滚动时机</label>
    {c.manualNavigation && <button type="button" disabled={!c.pendingNavigation} onClick={c.navigate}>滚动到所选锚点</button>}
    <p role="status">{c.status}</p>
    <p>当前 revealedKeys：</p><pre aria-label="当前 revealedKeys">{JSON.stringify(c.revealedKeys, null, 2)}</pre>
    {questions.filter(node => node.attrs.hideFollowing).map(node => <div key={node.attrs.id}>
      <strong>{node.attrs.title || '未配置问题'}</strong>{' '}
      <button type="button" onClick={() => c.revealedKeys.includes(node.attrs.revealKey) ? c.hide(node.attrs.revealKey) : c.reveal(node.attrs.revealKey)}>
        {c.revealedKeys.includes(node.attrs.revealKey) ? '重新隐藏此处后文' : '解锁此处后文'}
      </button>
    </div>)}
    {c.lastEvent && <details open><summary>最近的选项事件（option 为完整选项属性）</summary>
      <pre aria-label="最近的选项事件">{JSON.stringify(c.lastEvent, null, 2)}</pre>
    </details>}
  </section>
}
