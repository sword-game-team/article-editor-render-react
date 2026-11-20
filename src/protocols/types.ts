import type { ReactElement } from 'react'
import type { NavigationSession } from '../core/resource-question.js'
import type {
  AppGameCardClick,
  AppGameCardLabels,
  AppGameLinkResolver,
  ArticleButtonClickPayload,
  CustomSlot,
  RenderIssue,
  ResolveArticleButtonLink,
  ResolveCustomLink,
  ValidationResult,
} from '../types.js'

export interface RenderContext {
  customSlots: readonly CustomSlot[]
  imageBaseUrl: string
  resourceQuestionFooterText: string
  navigation: NavigationSession
  appGameCardLabels?: Readonly<AppGameCardLabels>
  resolveAppGameLink?: AppGameLinkResolver
  onAppGameClick?: (payload: AppGameCardClick) => void
  resolveArticleButtonLink?: ResolveArticleButtonLink
  resolveCustomLink?: ResolveCustomLink
  emitArticleButtonClick: (payload: ArticleButtonClickPayload) => void
  reportIssue: (issue: RenderIssue) => void
}

export interface ProtocolAdapter {
  version: number
  validate: (document: unknown) => ValidationResult
  render: (document: unknown, context: RenderContext) => ReactElement | null
}
