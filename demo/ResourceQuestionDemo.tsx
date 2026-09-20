import { useCallback, useRef, useState } from 'react'
import ArticleContentRenderer, { type ArticleDocument, type RenderIssue } from '../src'
import example from '../examples/resource-question.json'
import { useResourceQuestions } from './useResourceQuestions'
import ResourceQuestionControls from './ResourceQuestionControls'
import JsonDocumentInput from './JsonDocumentInput'

const initial = example as ArticleDocument
export default function ResourceQuestionDemo() {
  const controller = useResourceQuestions(initial)
  const content = useRef<HTMLElement>(null)
  const [issues, setIssues] = useState<RenderIssue[]>([])
  const report = useCallback((issue: RenderIssue) => setIssues(current => current.some(value => JSON.stringify(value) === JSON.stringify(issue)) ? current : [...current, issue]), [])
  return <main className="resource-demo">
    <a href="/">返回原有文章 Demo</a><h1>资源问题 · React</h1>
    <JsonDocumentInput document={controller.document} defaultDocument={initial} onApply={controller.applyDocument} />
    <ResourceQuestionControls controller={controller} />
    <article ref={content} className="resource-demo-content">
      <ArticleContentRenderer {...controller.rendererProps} scrollContainer={() => content.current} scrollOffset={16} onRenderError={report} strict />
    </article>
    {issues.length > 0 && <pre>{JSON.stringify(issues, null, 2)}</pre>}
  </main>
}
