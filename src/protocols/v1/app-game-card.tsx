import type { ReactElement } from 'react'
import { replaceImageBaseUrl, sanitizeUrl } from '../../core/url.js'
import type { AppGameCardNode } from '../../types.js'
import type { RenderContext } from '../types.js'

const defaultLabels = { rating: 'Rating', version: 'Version', developer: 'Developer' }
const fields = ['rating', 'version', 'developer'] as const

function imageUrl(value: string | undefined, path: string, context: RenderContext) {
  if (!value?.trim()) return undefined
  const url = sanitizeUrl(replaceImageBaseUrl(value, context.imageBaseUrl), 'image')
  if (!url) context.reportIssue({
    code: 'UNSAFE_URL', path, nodeType: 'appGameCard', message: 'Invalid card image URL.',
  })
  return url ?? undefined
}

export function renderAppGameCard({ attrs }: AppGameCardNode, path: string, context: RenderContext): ReactElement {
  const { kind, labels, displayImage } = attrs
  const item = attrs.item && Object.freeze({ ...attrs.item })
  const kindLabel = kind === 'app' ? '应用' : '游戏'
  const icon = imageUrl(item?.icon, path + '/attrs/item/icon', context)
  const banner = imageUrl(
    displayImage ?? item?.banner?.split(',').find(url => url.trim()),
    path + (displayImage ? '/attrs/displayImage' : '/attrs/item/banner'),
    context,
  )

  let href: string | null = null
  if (item && context.resolveAppGameLink) {
    try {
      const result = context.resolveAppGameLink(item, kind)
      if (result != null && result.trim()) {
        href = sanitizeUrl(result, 'link')
        if (!href) context.reportIssue({
          code: 'UNSAFE_URL', path, nodeType: 'appGameCard', message: 'Invalid card detail URL.',
        })
      }
    } catch (error) {
      context.reportIssue({
        code: 'LINK_RESOLUTION_FAILED', path, nodeType: 'appGameCard',
        message: 'The app/game link resolver failed: ' + String(error),
      })
    }
  }

  return (
    <section key={path} className="acp-app-game-card" data-node-type="appGameCard" data-kind={kind}>
      <div className="acp-app-game-card__info">
        <div className="acp-app-game-card__heading">
          {icon && <img className="acp-app-game-card__icon" src={icon} alt="" />}
          <div>
            <strong>{item?.name ?? '待选择' + kindLabel}</strong>
            {item?.category && <small>{item.category}</small>}
          </div>
        </div>
        {item && (
          <dl className="acp-app-game-card__details">
            {fields.map(field => {
              const value = item[field]
              const present = value != null && value !== ''
              return (
                <div key={field}>
                  <dt>{labels?.[field] ?? context.appGameCardLabels?.[field] ?? defaultLabels[field]}</dt>
                  <dd>{present ? value : '—'}{field === 'rating' && present && <span aria-hidden="true"> ★</span>}</dd>
                </div>
              )
            })}
          </dl>
        )}
        {item && href && (
          <a className="acp-app-game-card__link" href={href}
            onClick={event => context.onAppGameClick?.({ item, kind, href, event })}>
            {kind === 'app' ? 'View App' : 'View Game'}
          </a>
        )}
      </div>
      {banner && <img className="acp-app-game-card__banner" src={banner} alt={(item?.name ?? kindLabel) + '展示图'} />}
    </section>
  )
}
