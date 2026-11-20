import { createElement, useEffect, useLayoutEffect, useRef, type ReactElement } from 'react'
import { NavigationSession, ResourceNavigation } from '../core/resource-question.js'
import {
  CURRENT_PROTOCOL_VERSION,
  getProtocolAdapter,
  validateArticleDocument,
} from '../protocols/registry.js'
import type {
  AppGameCardClick,
  AppGameCardLabels,
  AppGameLinkResolver,
  ArticleButtonClickPayload,
  CustomSlot,
  RenderIssue,
  ResolveArticleButtonLink,
  ResolveCustomLink,
  ArticleRendererRuntime,
  ResourceQuestionSelectEvent,
  OnAnchorNavigate,
} from '../types.js'
import { DEFAULT_IMAGE_BASE_URL } from '../core/url.js'

const EMPTY_CUSTOM_SLOTS: readonly CustomSlot[] = Object.freeze([])
const EMPTY_REVEALED_KEYS: readonly string[] = Object.freeze([])
const useCommitEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface ArticleContentRendererProps {
  document: unknown
  protocolVersion?: number
  strict?: boolean
  customSlots?: readonly CustomSlot[]
  imageBaseUrl?: string
  appGameCardLabels?: Readonly<AppGameCardLabels>
  resolveAppGameLink?: AppGameLinkResolver
  onAppGameClick?: (payload: AppGameCardClick) => void
  resolveArticleButtonLink?: ResolveArticleButtonLink
  resolveCustomLink?: ResolveCustomLink
  onArticleButtonClick?: (payload: ArticleButtonClickPayload) => void
  onRenderError?: (issue: RenderIssue) => void
  revealedKeys?: readonly string[]
  articleKey?: string | number
  scrollContainer?: HTMLElement | (() => HTMLElement | null)
  scrollOffset?: number
  resourceQuestionFooterText?: string
  onOptionSelect?: (event: ResourceQuestionSelectEvent) => void
  onAnchorNavigate?: OnAnchorNavigate
  onRendererReady?: (runtime: ArticleRendererRuntime) => void
}

function issueKey(issue: RenderIssue): string {
  return `${issue.code}:${issue.path}:${issue.message}`
}

function issueFingerprint(issues: readonly RenderIssue[]): string {
  return issues.map(issueKey).join('\n')
}

export function ArticleContentRenderer({
  document,
  protocolVersion = CURRENT_PROTOCOL_VERSION,
  strict = false,
  customSlots = EMPTY_CUSTOM_SLOTS,
  imageBaseUrl = DEFAULT_IMAGE_BASE_URL,
  appGameCardLabels,
  resolveAppGameLink,
  onAppGameClick,
  resolveArticleButtonLink,
  resolveCustomLink,
  onArticleButtonClick,
  onRenderError,
  revealedKeys = EMPTY_REVEALED_KEYS,
  articleKey,
  scrollContainer,
  scrollOffset = 0,
  resourceQuestionFooterText = '',
  onOptionSelect,
  onAnchorNavigate,
  onRendererReady,
}: ArticleContentRendererProps): ReactElement | null {
  const validation = validateArticleDocument(document, { protocolVersion })
  const adapter = getProtocolAdapter(protocolVersion)
  const runtimeIssues: RenderIssue[] = []
  const reportedRuntimeIssues = useRef(new Set<string>())
  const runtimeIssueContext = useRef({
    document,
    protocolVersion,
    resolveAppGameLink,
    resolveArticleButtonLink,
    resolveCustomLink,
    imageBaseUrl,
  })
  if (
    runtimeIssueContext.current.document !== document ||
    runtimeIssueContext.current.protocolVersion !== protocolVersion ||
    runtimeIssueContext.current.resolveAppGameLink !== resolveAppGameLink ||
    runtimeIssueContext.current.resolveArticleButtonLink !== resolveArticleButtonLink ||
    runtimeIssueContext.current.resolveCustomLink !== resolveCustomLink ||
    runtimeIssueContext.current.imageBaseUrl !== imageBaseUrl
  ) {
    reportedRuntimeIssues.current.clear()
    runtimeIssueContext.current = {
      document,
      protocolVersion,
      resolveAppGameLink,
      resolveArticleButtonLink,
      resolveCustomLink,
      imageBaseUrl,
    }
  }

  const navigationRef = useRef<ResourceNavigation | null>(null)
  if (!navigationRef.current) navigationRef.current = new ResourceNavigation()
  const navigation = navigationRef.current
  const session = new NavigationSession({
    document: validation.valid ? document : null,
    articleKey, revealedKeys: [...revealedKeys], scrollContainer, scrollOffset, onAnchorNavigate,
    emitSelect: (event) => onOptionSelect?.(event),
    reportNavigationIssue: (issue) => onRenderError?.(issue),
  })
  // Commit registries in layout effects, never during a speculative/concurrent render.
  useCommitEffect(() => {
    navigation.activate()
    return () => navigation.dispose()
  }, [navigation])
  useCommitEffect(() => {
    navigation.update(session)
    navigation.schedule()
  })
  useEffect(() => { onRendererReady?.(navigation.api) }, [navigation, onRendererReady])

  const unsafeQuestion = validation.issues.some((issue) => issue.severity !== 'warning' &&
    (issue.code === 'DUPLICATE_IDENTITY' || issue.nodeType === 'resourceQuestion' ||
      /\/(anchorId|revealKey)(\/|$)/.test(issue.path)))
  const hasQuestion = session.selections.size > 0 ||
    (document && typeof document === 'object' && 'content' in document &&
      Array.isArray(document.content) && document.content.some((node: unknown) =>
        node && typeof node === 'object' && 'type' in node && node.type === 'resourceQuestion'))
  const canRender = Boolean(adapter) && !unsafeQuestion && (!(strict || hasQuestion) || validation.valid)
  const rendered = canRender
    ? adapter?.render(document, {
        customSlots,
        imageBaseUrl,
        appGameCardLabels,
        resolveAppGameLink,
        onAppGameClick,
        resourceQuestionFooterText,
        navigation: session,
        resolveArticleButtonLink,
        resolveCustomLink,
        emitArticleButtonClick: (payload) => onArticleButtonClick?.(payload),
        reportIssue: (issue) => runtimeIssues.push(issue),
      })
    : null

  const validationIssuesKey = issueFingerprint(validation.issues)
  const runtimeIssuesKey = issueFingerprint(runtimeIssues)

  useEffect(() => {
    if (!onRenderError) return
    validation.issues.forEach((issue) => onRenderError(issue))
  }, [validationIssuesKey, onRenderError])

  useEffect(() => {
    if (!onRenderError) return
    runtimeIssues.forEach((issue) => {
      const key = issueKey(issue)
      if (reportedRuntimeIssues.current.has(key)) return
      reportedRuntimeIssues.current.add(key)
      onRenderError(issue)
    })
  }, [runtimeIssuesKey, onRenderError])

  if (!canRender) {
    return createElement(
      'div',
      {
        className: 'acp-render-error',
        role: 'alert',
        'data-render-error': 'true',
      },
      'Invalid article content',
    )
  }

  return rendered ?? null
}

export default ArticleContentRenderer
