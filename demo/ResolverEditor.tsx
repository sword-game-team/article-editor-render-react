import { useState, type ReactNode } from 'react'

interface ResolverEditorProps {
  title: string
  label: string
  initialSource: string
  parameters: readonly string[]
  help: ReactNode
  onApply(source: string): void
}

export default function ResolverEditor({ title, label, initialSource, parameters, help, onApply }: ResolverEditorProps) {
  const [draft, setDraft] = useState(initialSource)
  const [applied, setApplied] = useState(initialSource)
  const [error, setError] = useState('')

  function apply(source: string) {
    try {
      onApply(source)
      setApplied(source)
      setDraft(source)
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause))
    }
  }

  return (
    <section className="demo-resolver-editor" aria-label={title}>
      <div className="demo-resolver-editor__header">
        <h3>{title}</h3>
        <span className={draft === applied ? 'demo-code-state' : 'demo-code-state demo-code-state--pending'}>
          {draft === applied ? '已应用' : '待应用'}
        </span>
      </div>
      <div className="demo-code-reference" aria-label="可用回调参数">
        {parameters.map(parameter => <code key={parameter}>{parameter}</code>)}
      </div>
      <label className="demo-code-field">
        <span>{label}</span>
        <textarea value={draft} onChange={event => setDraft(event.target.value)} rows={8} spellCheck={false} />
      </label>
      <p className="demo-code-example">{help}</p>
      {error && <p className="demo-code-error" role="alert">无法应用：{error}</p>}
      <div className="demo-code-actions">
        <button className="demo-apply" type="button" onClick={() => apply(draft)}>应用回调</button>
        <button className="demo-secondary" type="button" onClick={() => apply(initialSource)}>恢复示例</button>
      </div>
    </section>
  )
}
