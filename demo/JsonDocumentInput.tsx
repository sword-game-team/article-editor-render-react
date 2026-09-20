import { useEffect, useState } from 'react'
import { validateArticleDocument, type ArticleDocument } from '../src'

export default function JsonDocumentInput({ document, defaultDocument, onApply }: {
  document: ArticleDocument
  defaultDocument: ArticleDocument
  onApply(document: ArticleDocument): void
}) {
  const [source, setSource] = useState(JSON.stringify(document, null, 2))
  const [error, setError] = useState('')
  useEffect(() => { setSource(JSON.stringify(document, null, 2)); setError('') }, [document])
  function apply() {
    try {
      const parsed: unknown = JSON.parse(source)
      const result = validateArticleDocument(parsed)
      if (!result.valid) { setError(result.issues.map(issue => `${issue.path || '/'}：${issue.message}`).join('\n')); return }
      setError(''); onApply(parsed as ArticleDocument)
    } catch (error) { setError(error instanceof Error ? error.message : String(error)) }
  }
  return <section className="resource-demo-controls" aria-label="传入文章 JSON">
    <h3>传入文章 JSON</h3>
    <label>文章 JSON<textarea aria-label="文章 JSON" rows={8} value={source} onChange={event => setSource(event.target.value)} /></label>
    <button type="button" onClick={apply}>应用 JSON</button>{' '}
    <button type="button" onClick={() => { setError(''); onApply(JSON.parse(JSON.stringify(defaultDocument))) }}>恢复示例</button>
    {error && <p role="alert">协议校验失败：{error}</p>}
  </section>
}
