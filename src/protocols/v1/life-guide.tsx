import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { LifeGuideAttrs, LifeGuideData, LifeGuideSource } from '../../core/life-guide-types.js'
import {
  canPublishLifeGuideTest, formatLifeGuideLabel, getLifeGuideLabels, lifeGuideImage, lifeGuideLink, lifeGuideSourceLink,
} from '../../core/life-guide.js'

type Labels = Record<string, string>

function Detail({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null
  return <div className="acp-life-guide__detail"><strong>{label}</strong><span>{value}</span></div>
}

function Sources({ sources, label }: { sources: LifeGuideSource[]; label: string }) {
  if (!sources.length) return null
  return <details>
    <summary>{label}</summary>
    <ul className="acp-life-guide__sources">{sources.map((source, index) => {
      const url = lifeGuideSourceLink(source.reference)
      const name = [source.publisher, source.title].filter(value => value.trim()).join(' · ')
      return <li key={index}>
        {name && <strong>{name}</strong>}
        {source.reference && (url ? <a href={url}>{source.reference}</a> : <span>{source.reference}</span>)}
        {source.supports.trim() && <p>{source.supports}</p>}
      </li>
    })}</ul>
  </details>
}

type Observation = { stage: 'choice' | 'uncertain' } | { stage: 'condition' | 'result'; index: number }

function SelfCheck({ data, labels }: { data: LifeGuideData['try_it_yourself']; labels: Labels }) {
  const [observation, setObservation] = useState<Observation>({ stage: 'choice' })
  const panel = useRef<HTMLDivElement>(null)
  const focusAfterAction = useRef(false)
  function changeStep(next: Observation) {
    focusAfterAction.current = true
    setObservation(next)
  }
  useEffect(() => {
    if (focusAfterAction.current) {
      panel.current?.focus()
      focusAfterAction.current = false
    }
  }, [observation])
  const restart = <button type="button" onClick={() => changeStep({ stage: 'choice' })}>{labels.restartButton}</button>
  const uncertain = () => changeStep({ stage: 'uncertain' })
  const optionLabel = (index: number) => data.options[index].label.trim() ||
    formatLifeGuideLabel(labels.optionFallback, { index: index + 1 })
  if (observation.stage === 'uncertain') {
    return <div ref={panel} tabIndex={-1} data-guide-step="uncertain">
      <strong>{labels.uncertainHeading}</strong><p>{data.uncertain.trim() || labels.uncertainFallback}</p>{restart}
    </div>
  }
  if ('index' in observation) {
    const option = data.options[observation.index]
    if (option) return <div ref={panel} tabIndex={-1} data-guide-step={observation.stage}>
      <strong>{optionLabel(observation.index)}</strong>
      {observation.stage === 'condition'
        ? <Detail label={labels.condition} value={option.condition} />
        : <Detail label={labels.nextStep} value={option.nextStep} />}
      <Detail label={labels.stop} value={option.stop} />
      <div className="acp-life-guide__options">
        {observation.stage === 'condition' && <>
          <button type="button" onClick={() => changeStep({ stage: 'result', index: observation.index })}>
            {labels.confirmButton}
          </button>
          <button type="button" onClick={uncertain}>{labels.declineButton}</button>
        </>}
        {restart}
      </div>
    </div>
  }
  return <div ref={panel} tabIndex={-1} data-guide-step="choice">
    {data.question.trim() && <p>{data.question}</p>}
    <div className="acp-life-guide__options">
      {data.options.map((_, index) => <button key={index} type="button"
        onClick={() => changeStep({ stage: 'condition', index })}>{optionLabel(index)}</button>)}
      <button type="button" onClick={uncertain}>{labels.uncertainButton}</button>
    </div>
  </div>
}

function VisualGuide({ data, labels, imageBaseUrl }: {
  data: LifeGuideData['visual_guide']; labels: Labels; imageBaseUrl: string
}) {
  const [active, setActive] = useState(0)
  const { image, points } = data
  const point = points[active]
  const src = lifeGuideImage(image.src, imageBaseUrl)
  return <>
    {src && <figure className="acp-life-guide__figure">
      <div className="acp-life-guide__map">
        <img src={src} alt={image.alt} draggable={false} />
        {points.map((p, i) => <button key={i} type="button" className="acp-life-guide__pin"
          style={{ left: p.x + '%', top: p.y + '%' }} aria-pressed={active === i}
          aria-label={formatLifeGuideLabel(labels.pointLabel, { index: i + 1, label: p.label })}
          onClick={() => setActive(i)}>{i + 1}</button>)}
      </div>
      <figcaption>{[labels[image.type], image.credit].filter(Boolean).join(' · ')}</figcaption>
    </figure>}
    {points.length > 0 && <div className="acp-life-guide__options" role="group" aria-label={labels.pointGroup}>
      {points.map((p, i) => <button key={i} type="button" aria-pressed={active === i}
        onClick={() => setActive(i)}>{i + 1}. {p.label}</button>)}
    </div>}
    {point && <div className="acp-life-guide__entry" aria-live="polite">
      <strong>{active + 1}. {point.label}</strong>
      {point.detail.trim() && <p>{point.detail}</p>}
      <Detail label={labels.limit} value={point.limit} />
    </div>}
  </>
}

function Comparison({ data, labels }: { data: LifeGuideData['method_comparison']; labels: Labels }) {
  const [dimension, setDimension] = useState('')
  const { methods, dimensions, recommendation } = data
  return <>
    {methods.length > 0 && <>
      {dimensions.length > 0 && <label className="acp-life-guide__dimension">{labels.dimension}
        <select value={dimension} onChange={event => setDimension(event.currentTarget.value)}>
          <option value="">{labels.allDimensions}</option>
          {dimensions.map((name, i) => <option key={i} value={i}>{name}</option>)}
        </select>
      </label>}
      <div className="acp-life-guide__comparison-wrap"><table className="acp-life-guide__comparison">
        <thead><tr><th scope="col">{labels.dimension}</th>
          {methods.map((method, i) => <th key={i} scope="col">{method.name}</th>)}
        </tr></thead>
        <tbody>{dimensions.map((name, i) => (dimension === '' || dimension === String(i)) &&
          <tr key={i}><th scope="row">{name}</th>
            {methods.map((method, m) => <td key={m}>
              <span className="acp-life-guide__mobile-method" aria-hidden="true">{method.name}</span>
              <span>{method.values[i]?.trim() ? method.values[i] : labels.emptyValue}</span>
            </td>)}
          </tr>)}</tbody>
      </table></div>
    </>}
    <Detail label={labels.recommendation} value={recommendation} />
  </>
}

function TestReport({ data, labels, imageBaseUrl }: {
  data: LifeGuideData['our_tests']; labels: Labels; imageBaseUrl: string
}) {
  return <>
    <Detail label={labels.result} value={data.result} />
    <Detail label={labels.limits} value={data.limits} />
    <details><summary>{labels.method}</summary>
      {(['baseline', 'variable', 'conditions', 'repetitions'] as const).map(key =>
        <Detail key={key} label={labels[key]} value={data[key]} />)}
    </details>
    <details><summary>{labels.evidence}</summary>
      <ul>{data.records.map((record, i) =>
        <li key={i}><a href={lifeGuideLink(record.url)}>{record.label.trim() ? record.label : record.url}</a></li>)}</ul>
      {data.photos.map((photo, i) => <figure className="acp-life-guide__figure" key={i}>
        <img src={lifeGuideImage(photo.src, imageBaseUrl)} alt={photo.alt} draggable={false} />
        {photo.alt.trim() && <figcaption>{photo.alt}</figcaption>}
      </figure>)}
    </details>
  </>
}

function Checklist({ data, labels }: { data: LifeGuideData['interactive_checklist']; labels: Labels }) {
  const [checked, setChecked] = useState<Set<string>>(() => new Set())
  const total = data.groups.reduce((count, group) => count + group.items.length, 0)
  function check(id: string, selected: boolean) {
    setChecked(previous => {
      const next = new Set(previous)
      if (selected) next.add(id)
      else next.delete(id)
      return next
    })
  }
  return <>
    <Detail label={labels.stop} value={data.stop} />
    {data.groups.map((group, g) => <div key={g} className="acp-life-guide__entry">
      <strong>{group.title}</strong>
      <ul className="acp-life-guide__checks">{group.items.map((item, i) => {
        const id = g + '-' + i
        return <li key={i}>
          <label><input type="checkbox" checked={checked.has(id)}
            onChange={event => check(id, event.currentTarget.checked)} />{item.label}</label>
          <Detail label={labels.criterion} value={item.criterion} />
          <Detail label={labels.exception} value={item.exception} />
        </li>
      })}</ul>
    </div>)}
    {total > 0 && <div className="acp-life-guide__options">
      <span role="status">{formatLifeGuideLabel(labels.progress, { checked: checked.size, total })}</span>
      <button type="button" onClick={() => setChecked(new Set())}>{labels.reset}</button>
    </div>}
  </>
}

function Tips({ data, labels }: { data: LifeGuideData['practical_tips']; labels: Labels }) {
  return <>{data.tips.map((tip, index) => <div key={index} className="acp-life-guide__entry">
    <strong>{tip.action}</strong>
    <Detail label={labels.when} value={tip.when} /><Detail label={labels.limit} value={tip.limit} />
    {(tip.steps.trim() || tip.alternative.trim()) && <details><summary>{labels.details}</summary>
      <Detail label={labels.steps} value={tip.steps} /><Detail label={labels.alternative} value={tip.alternative} />
    </details>}
  </div>)}</>
}

export function LifeGuide({ attrs, imageBaseUrl, document }: {
  attrs: LifeGuideAttrs; imageBaseUrl: string; document: unknown
}) {
  // Replacing the article or guide starts a new reading session, including native disclosures.
  const [session, setSession] = useState({ document, attrs, revision: 0 })
  if (session.document !== document || session.attrs !== attrs) {
    setSession({ document, attrs, revision: session.revision + 1 })
  }
  const labels = getLifeGuideLabels(attrs)
  let body: ReactNode
  switch (attrs.kind) {
    case 'try_it_yourself': body = <SelfCheck data={attrs.data} labels={labels} />; break
    case 'visual_guide': body = <VisualGuide data={attrs.data} labels={labels} imageBaseUrl={imageBaseUrl} />; break
    case 'method_comparison': body = <Comparison data={attrs.data} labels={labels} />; break
    case 'our_tests':
      if (!canPublishLifeGuideTest(attrs.data, imageBaseUrl)) return null
      body = <TestReport data={attrs.data} labels={labels} imageBaseUrl={imageBaseUrl} />
      break
    case 'interactive_checklist': body = <Checklist data={attrs.data} labels={labels} />; break
    case 'practical_tips': body = <Tips data={attrs.data} labels={labels} />; break
  }
  return <section key={session.revision} className="acp-life-guide" data-node-type="lifeGuide" data-kind={attrs.kind}>
    <header>{attrs.title.trim() && <small>{labels.componentName}</small>}
      <h3>{attrs.title.trim() ? attrs.title : labels.componentName}</h3></header>
    {attrs.intro.trim() && <p>{attrs.intro}</p>}
    {body}
    <Sources sources={attrs.sources} label={labels.sources} />
  </section>
}
