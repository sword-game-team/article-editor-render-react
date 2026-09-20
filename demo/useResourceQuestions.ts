import { useCallback, useEffect, useRef, useState } from 'react'
import type { ArticleDocument, ArticleRendererRuntime, ResourceQuestionNavigationRequest, ResourceQuestionSelectEvent } from '../src'

export function useResourceQuestions(initialDocument: ArticleDocument) {
  const [document, setDocument] = useState(initialDocument)
  const [articleKey, setArticleKey] = useState(1)
  const [revealedKeys, setRevealedKeys] = useState<string[]>([])
  const [lastEvent, setLastEvent] = useState<ResourceQuestionSelectEvent | null>(null)
  const [pendingNavigation, setPendingNavigation] = useState<ResourceQuestionNavigationRequest | null>(null)
  const [manualNavigation, setManualNavigation] = useState(false)
  const [mode, setMode] = useState('allow')
  const [status, setStatus] = useState('请选择一个选项。')
  const [footerText, setFooterText] = useState('请选择一个选项，继续阅读后续内容。')
  const runtime = useRef<ArticleRendererRuntime | null>(null)
  const sequence = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const invalidate = useCallback(() => {
    sequence.current += 1
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }, [])
  useEffect(() => invalidate, [invalidate])
  const cancel = useCallback(() => {
    invalidate()
    runtime.current?.cancelPendingNavigation()
    setPendingNavigation(null)
    setStatus('已取消本次操作。')
  }, [invalidate])
  const applyDocument = useCallback((next: ArticleDocument) => {
    cancel(); setDocument(next); setArticleKey(key => key + 1); setRevealedKeys([]); setLastEvent(null)
    setStatus('已加载文章，解锁状态已重置。')
  }, [cancel])
  const reveal = (key: string) => setRevealedKeys(keys => [...new Set([...keys, key])])
  const select = (event: ResourceQuestionSelectEvent) => {
    invalidate() // The renderer already replaced its old task; do not cancel the new one.
    setLastEvent(event); setPendingNavigation(null)
    const current = sequence.current
    if (mode === 'reject') {
      runtime.current?.cancelPendingNavigation(); setStatus('宿主拒绝了本次选择。'); return
    }
    const allow = () => {
      if (sequence.current !== current) return
      timer.current = null
      reveal(event.revealKey)
      setStatus('宿主已允许显示后续内容。')
    }
    if (mode === 'delay') { setStatus('等待宿主业务结果…'); timer.current = setTimeout(allow, 800) }
    else allow()
  }
  const rememberRuntime = useCallback((value: ArticleRendererRuntime) => { runtime.current = value }, [])
  const handleAnchorNavigate = useCallback((request: ResourceQuestionNavigationRequest) => { setPendingNavigation(request) }, [])
  return {
    document, articleKey, revealedKeys, lastEvent, pendingNavigation, manualNavigation, mode, status, footerText,
    applyDocument, reveal, cancel, setFooterText,
    hide(key: string) { cancel(); setRevealedKeys(keys => keys.filter(value => value !== key)) },
    reset() { cancel(); setRevealedKeys([]); setLastEvent(null) },
    changeMode(value: string) { cancel(); setMode(value) },
    changeNavigationMode(value: boolean) { cancel(); setManualNavigation(value) },
    navigate() { pendingNavigation?.scrollToAnchor(); setPendingNavigation(null) },
    rendererProps: {
      document, articleKey, revealedKeys, resourceQuestionFooterText: footerText,
      onOptionSelect: select, onRendererReady: rememberRuntime,
      onAnchorNavigate: manualNavigation ? handleAnchorNavigate : undefined,
    },
  }
}
