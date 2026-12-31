import {
  createElement,
  Fragment,
  Children,
  type MouseEvent as ReactMouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react'
import type {
  ArticleButtonAttrs,
  ArticleButtonLinkDescriptor,
  ArticleButtonNode,
  CustomLinkMark,
  CustomLinkMarkAttrs,
  CustomSlot,
  ImageAlign,
  LinkTarget,
  RenderIssue,
  TextAlign,
} from '../../types.js'
import { replaceImageBaseUrl, sanitizeUrl, secureRel } from '../../core/url.js'
import { sanitizeResourceQuestionImageUrl } from '../../core/resource-question-image.js'
import type { RenderContext } from '../types.js'
import { renderAppGameCard } from './app-game-card.js'
import { validateAppGameCard } from './app-game-card-validation.js'
import { LifeGuide } from './life-guide.js'
import { validateLifeGuide } from './life-guide-validation.js'

type UnknownRecord = Record<string, unknown>

const BLOCK_TYPES = new Set([
  'paragraph',
  'heading',
  'blockquote',
  'bulletList',
  'orderedList',
  'codeBlock',
  'horizontalRule',
  'image',
  'articleButton',
  'appGameCard',
  'lifeGuide',
  'table',
])

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function recordValue(value: unknown): UnknownRecord {
  return isRecord(value) ? value : {}
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function childPath(path: string, ...keys: Array<string | number>): string {
  return `${path}/${keys.map(String).join('/')}`
}

function validTextAlign(value: unknown): value is TextAlign {
  return value === 'left' || value === 'center' || value === 'right' || value === 'justify'
}

function validImageAlign(value: unknown): value is ImageAlign {
  return value === 'left' || value === 'center' || value === 'right'
}

function validTarget(value: unknown): value is LinkTarget {
  return value === '_blank' || value === '_self'
}

function report(
  context: RenderContext,
  issue: Omit<RenderIssue, 'nodeType'> & { nodeType?: string },
): void {
  context.reportIssue(issue)
}

function renderText(value: unknown, path: string, context: RenderContext): ReactNode {
  if (!isRecord(value) || value.type !== 'text' || typeof value.text !== 'string' || !value.text) {
    return null
  }

  let rendered: ReactNode = value.text
  const marks = arrayValue(value.marks)

  for (let index = 0; index < marks.length; index += 1) {
    const mark = marks[index]
    if (!isRecord(mark) || typeof mark.type !== 'string') continue
    const markPath = childPath(path, 'marks', index)

    switch (mark.type) {
      case 'bold':
        rendered = createElement('strong', { className: 'acp-mark acp-mark--bold' }, rendered)
        break
      case 'italic':
        rendered = createElement('em', { className: 'acp-mark acp-mark--italic' }, rendered)
        break
      case 'strike':
        rendered = createElement('s', { className: 'acp-mark acp-mark--strike' }, rendered)
        break
      case 'underline':
        rendered = createElement('u', { className: 'acp-mark acp-mark--underline' }, rendered)
        break
      case 'code':
        rendered = createElement('code', { className: 'acp-mark acp-mark--code' }, rendered)
        break
      case 'textStyle':
      case 'highlight': {
        const color = recordValue(mark.attrs).color
        if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) {
          const highlight = mark.type === 'highlight'
          rendered = createElement(highlight ? 'mark' : 'span', {
            key: markPath,
            className: `acp-mark acp-mark--${highlight ? 'highlight' : 'text-style'}`,
            style: highlight ? { backgroundColor: color } : { color },
          }, rendered)
        }
        break
      }
      case 'link': {
        const attrs = recordValue(mark.attrs)
        const target: LinkTarget = validTarget(attrs.target) ? attrs.target : '_blank'

        if (attrs.type === 'custom') {
          if (
            typeof attrs.id !== 'string' ||
            !attrs.id ||
            typeof attrs.title !== 'string' ||
            !attrs.title
          ) {
            break
          }

          const customAttrs = Object.freeze({
            type: 'custom' as const,
            id: attrs.id,
            title: attrs.title,
            ...(validTarget(attrs.target) ? { target: attrs.target } : {}),
          }) as Readonly<CustomLinkMarkAttrs>
          const customMark = Object.freeze({
            type: 'link' as const,
            attrs: customAttrs,
          }) as Readonly<CustomLinkMark>
          let resolved: ReturnType<typeof normalizeResolvedLink> = null

          if (!context.resolveCustomLink) {
            report(context, {
              code: 'LINK_RESOLUTION_FAILED',
              path: markPath,
              message: 'No resolveCustomLink callback was provided for a custom link mark.',
              nodeType: 'link',
            })
          } else {
            try {
              const result = context.resolveCustomLink(customAttrs, customMark)
              resolved = normalizeResolvedLink(result, target)
              if (!resolved) {
                report(context, {
                  code:
                    typeof result === 'string' ||
                    (isRecord(result) && typeof result.href === 'string')
                      ? 'UNSAFE_URL'
                      : 'LINK_RESOLUTION_FAILED',
                  path: markPath,
                  message: 'The custom link resolver returned no usable safe URL.',
                  nodeType: 'link',
                })
              }
            } catch (error) {
              report(context, {
                code: 'LINK_RESOLUTION_FAILED',
                path: markPath,
                message: `The custom link resolver threw an error: ${
                  error instanceof Error ? error.message : String(error)
                }`,
                nodeType: 'link',
              })
            }
          }

          const href = resolved?.href ?? null
          const resolvedTarget = resolved?.target ?? target
          rendered = createElement(
            'a',
            {
              className: `acp-link acp-link--custom${!href ? ' acp-link--disabled' : ''}`,
              href: href ?? undefined,
              target: resolvedTarget,
              rel: resolved?.rel ?? secureRel(undefined, resolvedTarget),
              title: customAttrs.title,
              'data-link-type': 'custom',
              'data-link-id': customAttrs.id,
              'aria-disabled': href ? undefined : 'true',
              onClick: href
                ? undefined
                : (event: ReactMouseEvent<HTMLAnchorElement>) => event.preventDefault(),
            },
            rendered,
          )
          break
        }

        if (attrs.type !== undefined && attrs.type !== 'href') break
        const href = sanitizeUrl(attrs.href, 'link')
        if (!href) {
          report(context, {
            code: 'UNSAFE_URL',
            path: childPath(markPath, 'attrs', 'href'),
            message: 'The link URL is empty, malformed, or uses a disallowed protocol.',
            nodeType: 'link',
          })
          break
        }
        rendered = createElement(
          'a',
          {
            className: 'acp-link',
            href,
            target,
            rel: secureRel(undefined, target),
            'data-link-type': 'href',
          },
          rendered,
        )
        break
      }
    }
  }

  return createElement(Fragment, { key: path }, rendered)
}

function renderInlineContent(value: unknown, path: string, context: RenderContext): ReactNode[] {
  return arrayValue(value)
    .map((child, index) => renderText(child, childPath(path, index), context))
    .filter((child): child is Exclude<ReactNode, null> => child !== null)
}

function renderListItem(value: unknown, path: string, context: RenderContext): ReactNode {
  if (!isRecord(value) || value.type !== 'listItem') return null
  return createElement(
    'li',
    { key: path, className: 'acp-list-item', 'data-node-type': 'listItem' },
    renderBlockContent(value.content, childPath(path, 'content'), context),
  )
}

function renderTableCell(value: unknown, path: string, context: RenderContext): ReactNode {
  if (!isRecord(value) || value.type !== 'tableCell') return null
  return createElement(
    'td',
    { key: path, className: 'acp-table-cell', 'data-node-type': 'tableCell' },
    renderBlockContent(value.content, childPath(path, 'content'), context),
  )
}

function renderTableRow(value: unknown, path: string, context: RenderContext): ReactNode {
  if (!isRecord(value) || value.type !== 'tableRow') return null
  const cells = arrayValue(value.content)
    .map((cell, index) => renderTableCell(cell, childPath(path, 'content', index), context))
    .filter((cell): cell is Exclude<ReactNode, null> => cell !== null)

  return createElement(
    'tr',
    { key: path, className: 'acp-table-row', 'data-node-type': 'tableRow' },
    cells,
  )
}

function normalizeResolvedLink(
  value: unknown,
  defaultTarget: LinkTarget = '_self',
): { href: string; target: LinkTarget; rel?: string } | null {
  if (isRecord(value) && value.target !== undefined && !validTarget(value.target)) return null
  if (isRecord(value) && value.rel !== undefined && typeof value.rel !== 'string') return null

  const descriptor: ArticleButtonLinkDescriptor | null =
    typeof value === 'string'
      ? { href: value }
      : isRecord(value) && typeof value.href === 'string'
        ? {
            href: value.href,
            ...(validTarget(value.target) ? { target: value.target } : {}),
            ...(typeof value.rel === 'string' ? { rel: value.rel } : {}),
          }
        : null

  if (!descriptor) return null
  const href = sanitizeUrl(descriptor.href, 'link')
  if (!href) return null
  const target = descriptor.target ?? defaultTarget

  return {
    href,
    target,
    rel: secureRel(descriptor.rel, target),
  }
}

function renderArticleButton(
  node: UnknownRecord,
  path: string,
  context: RenderContext,
): ReactNode {
  const rawAttrs = recordValue(node.attrs)
  const isActionStyle = rawAttrs.style === 'text' || rawAttrs.style === 'button'
  const isLinkStyle = rawAttrs.style === 'link'
  if (
    typeof rawAttrs.text !== 'string' ||
    !rawAttrs.text ||
    (!isActionStyle && !isLinkStyle) ||
    (isActionStyle && (typeof rawAttrs.id !== 'string' || !rawAttrs.id)) ||
    (isLinkStyle &&
      rawAttrs.id !== undefined &&
      (typeof rawAttrs.id !== 'string' || !rawAttrs.id))
  ) {
    return null
  }

  const commonAttrs = {
    ...(typeof rawAttrs.title === 'string' ? { title: rawAttrs.title } : {}),
    ...(typeof rawAttrs.language === 'string' ? { language: rawAttrs.language } : {}),
    text: rawAttrs.text,
  }
  const attrs: Readonly<ArticleButtonAttrs> = isLinkStyle
    ? Object.freeze({
        ...(typeof rawAttrs.id === 'string' ? { id: rawAttrs.id } : {}),
        ...commonAttrs,
        style: 'link' as const,
        ...(typeof rawAttrs.href === 'string' ? { href: rawAttrs.href } : {}),
      })
    : Object.freeze({
        id: rawAttrs.id as string,
        ...commonAttrs,
        style: rawAttrs.style as 'text' | 'button',
      })
  const typedNode = Object.freeze({ type: 'articleButton' as const, attrs }) as Readonly<ArticleButtonNode>

  let resolved: ReturnType<typeof normalizeResolvedLink> = null
  if (attrs.style === 'link') {
    if (attrs.href !== undefined) {
      resolved = normalizeResolvedLink(attrs.href)
      if (!resolved) {
        report(context, {
          code: 'UNSAFE_URL',
          path: `${path}/attrs/href`,
          message: 'The articleButton link href is not a usable safe URL.',
          nodeType: 'articleButton',
        })
      }
    }
  } else if (!context.resolveArticleButtonLink) {
    report(context, {
      code: 'LINK_RESOLUTION_FAILED',
      path,
      message: 'No resolveArticleButtonLink callback was provided for an articleButton node.',
      nodeType: 'articleButton',
    })
  } else {
    try {
      const actionNode = Object.freeze({ type: 'articleButton' as const, attrs })
      const result = context.resolveArticleButtonLink(attrs, actionNode)
      resolved = normalizeResolvedLink(result)
      if (!resolved) {
        report(context, {
          code:
            typeof result === 'string' || (isRecord(result) && typeof result.href === 'string')
              ? 'UNSAFE_URL'
              : 'LINK_RESOLUTION_FAILED',
          path,
          message: 'The articleButton link resolver returned no usable safe URL.',
          nodeType: 'articleButton',
        })
      }
    } catch (error) {
      report(context, {
        code: 'LINK_RESOLUTION_FAILED',
        path,
        message: `The articleButton link resolver threw an error: ${
          error instanceof Error ? error.message : String(error)
        }`,
        nodeType: 'articleButton',
      })
    }
  }

  const href = resolved?.href ?? null
  const className = [
    'acp-article-button',
    `acp-article-button--${attrs.style}`,
    !href ? 'acp-article-button--disabled' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return createElement(
    'a',
    {
      key: path,
      className,
      href: href ?? undefined,
      target: resolved?.target,
      rel: resolved?.rel,
      title: attrs.title,
      lang: attrs.language,
      'data-node-type': 'articleButton',
      'data-article-button-id': attrs.id,
      'data-article-button-style': attrs.style,
      'aria-disabled': href ? undefined : 'true',
      onClick: (event: ReactMouseEvent<HTMLAnchorElement>) => {
        if (!href) event.preventDefault()
        context.emitArticleButtonClick({ attrs, node: typedNode, href, event })
      },
    },
    attrs.text,
  )
}

function renderBlock(value: unknown, path: string, context: RenderContext): ReactNode {
  if (!isRecord(value) || typeof value.type !== 'string' || !BLOCK_TYPES.has(value.type)) {
    return null
  }

  const attrs = recordValue(value.attrs)
  switch (value.type) {
    case 'paragraph': {
      const textAlign = validTextAlign(attrs.textAlign) ? attrs.textAlign : undefined
      return createElement(
        'p',
        {
          key: path,
          className: 'acp-paragraph',
          'data-node-type': 'paragraph',
          ...anchorProps(attrs, context),
          style: {
            textAlign,
            fontSize: Number.isInteger(attrs.fontSize) && Number(attrs.fontSize) >= 8 && Number(attrs.fontSize) <= 96 ? Number(attrs.fontSize) : undefined,
          },
        },
        renderInlineContent(value.content, childPath(path, 'content'), context),
      )
    }
    case 'heading': {
      const level =
        Number.isInteger(attrs.level) && Number(attrs.level) >= 1 && Number(attrs.level) <= 6
          ? Number(attrs.level)
          : 1
      const textAlign = validTextAlign(attrs.textAlign) ? attrs.textAlign : undefined
      return createElement(
        `h${level}`,
        {
          key: path,
          className: `acp-heading acp-heading--${level}`,
          'data-node-type': 'heading',
          ...anchorProps(attrs, context),
          style: textAlign ? { textAlign } : undefined,
        },
        renderInlineContent(value.content, childPath(path, 'content'), context),
      )
    }
    case 'blockquote':
      return createElement(
        'blockquote',
        { key: path, className: 'acp-blockquote', 'data-node-type': 'blockquote' },
        renderBlockContent(value.content, childPath(path, 'content'), context),
      )
    case 'bulletList': {
      const items = arrayValue(value.content)
        .map((item, index) => renderListItem(item, childPath(path, 'content', index), context))
        .filter((item): item is Exclude<ReactNode, null> => item !== null)
      return createElement(
        'ul',
        { key: path, className: 'acp-list acp-list--bullet', 'data-node-type': 'bulletList' },
        items,
      )
    }
    case 'orderedList': {
      const start = Number.isInteger(attrs.start) && Number(attrs.start) >= 1 ? Number(attrs.start) : 1
      const items = arrayValue(value.content)
        .map((item, index) => renderListItem(item, childPath(path, 'content', index), context))
        .filter((item): item is Exclude<ReactNode, null> => item !== null)
      return createElement(
        'ol',
        {
          key: path,
          className: 'acp-list acp-list--ordered',
          'data-node-type': 'orderedList',
          start,
        },
        items,
      )
    }
    case 'codeBlock': {
      const language = typeof attrs.language === 'string' && attrs.language ? attrs.language : undefined
      const code = arrayValue(value.content)
        .filter((child) => isRecord(child) && child.type === 'text' && typeof child.text === 'string')
        .map((child) => (child as UnknownRecord).text as string)
        .join('')
      return createElement(
        'pre',
        {
          key: path,
          className: 'acp-code-block',
          'data-node-type': 'codeBlock',
          'data-language': language,
        },
        createElement('code', { className: language ? `language-${language}` : undefined }, code),
      )
    }
    case 'horizontalRule':
      return createElement('hr', {
        key: path,
        className: 'acp-horizontal-rule',
        'data-node-type': 'horizontalRule',
      })
    case 'image': {
      const src = sanitizeUrl(replaceImageBaseUrl(attrs.src, context.imageBaseUrl), 'image')
      if (!src) {
        report(context, {
          code: 'UNSAFE_URL',
          path: childPath(path, 'attrs', 'src'),
          message: 'The image URL is empty, malformed, or uses a disallowed protocol.',
          nodeType: 'image',
        })
        return null
      }
      const imageAlign: ImageAlign = validImageAlign(attrs.imageAlign) ? attrs.imageAlign : 'center'
      const width =
        Number.isInteger(attrs.width) && Number(attrs.width) >= 1 && Number(attrs.width) <= 10_000
          ? Number(attrs.width)
          : undefined
      const height =
        Number.isInteger(attrs.height) && Number(attrs.height) >= 1 && Number(attrs.height) <= 10_000
          ? Number(attrs.height)
          : undefined

      return createElement(
        'div',
        {
          key: path,
          className: `acp-image acp-image--${imageAlign}`,
          'data-node-type': 'image',
          'data-image-align': imageAlign,
          'data-image-layout': attrs.imageLayout === 'two-column' ? 'two-column' : undefined,
        },
        createElement('img', {
          className: 'acp-image__element',
          src,
          alt: typeof attrs.alt === 'string' ? attrs.alt : '',
          title: typeof attrs.title === 'string' ? attrs.title : undefined,
          width,
          height,
          'data-image-align': imageAlign,
        }),
      )
    }
    case 'articleButton':
      return renderArticleButton(value, path, context)
    case 'appGameCard':
      return validateAppGameCard(value) ? renderAppGameCard(value, path, context) : null
    case 'lifeGuide':
      return validateLifeGuide(value) ? <LifeGuide key={JSON.stringify([path, context.navigation.options.articleKey])}
        attrs={value.attrs} imageBaseUrl={context.imageBaseUrl} document={context.navigation.options.document} /> : null
    case 'table': {
      const rows = arrayValue(value.content)
        .map((row, index) => renderTableRow(row, childPath(path, 'content', index), context))
        .filter((row): row is Exclude<ReactNode, null> => row !== null)
      return createElement(
        'div',
        { key: path, className: 'acp-table-wrapper', 'data-node-type': 'table' },
        createElement('table', { className: 'acp-table' }, createElement('tbody', null, rows)),
      )
    }
  }
}

function anchorProps(attrs: UnknownRecord, context: RenderContext) {
  if (typeof attrs.anchorId !== 'string' || !/\S/.test(attrs.anchorId)) return {}
  return { 'data-anchor-id': attrs.anchorId, tabIndex: -1, ref: context.navigation.anchorRef(attrs.anchorId) }
}

function renderResourceQuestion(node: UnknownRecord, path: string, context: RenderContext): ReactElement {
  const attrs = recordValue(node.attrs)
  const image = recordValue(attrs.image)
  const src = attrs.image ? sanitizeResourceQuestionImageUrl(replaceImageBaseUrl(image.src, context.imageBaseUrl)) : null
  if (attrs.image && !src) report(context, {
    code: 'UNSAFE_URL', path: childPath(path, 'attrs', 'image', 'src'), nodeType: 'resourceQuestion',
    message: 'The question image URL is malformed or uses a disallowed protocol.',
  })
  const options = context.navigation.selections.get(attrs.id as string)
  const footer = context.resourceQuestionFooterText
  return <div key={path} className="acp-resource-question" data-node-type="resourceQuestion"
    data-question-id={attrs.id as string} role="group" aria-label={String(attrs.title || '暂无问题内容')}>
    {src && <img className="acp-resource-question__image" src={src}
      alt={typeof image.alt === 'string' ? image.alt : ''}
      title={typeof image.title === 'string' ? image.title : undefined}
      width={typeof image.width === 'number' ? image.width : undefined}
      height={typeof image.height === 'number' ? image.height : undefined} />}
    {attrs.resourceId === '' ? <p className="acp-resource-question__placeholder">暂无问题内容</p> : <>
      <div className="acp-resource-question__title">{String(attrs.title)}</div>
      {!!attrs.description && <p className="acp-resource-question__description">{String(attrs.description)}</p>}
      <div className="acp-resource-question__options">
        {arrayValue(attrs.options).filter(isRecord).map((option) => <button key={String(option.id)}
          type="button" className="acp-resource-question__option" data-option-id={option.id as string}
          onClick={() => { const event = options?.get(option.id as string); if (event) context.navigation.select(event) }}>
          {String(option.label)}
        </button>)}
      </div>
    </>}
    {typeof footer === 'string' && !!footer.trim() && <p className="acp-resource-question__footer">{footer}</p>}
  </div>
}

function blockCollector(context: RenderContext) {
  const rendered: ReactNode[] = []
  let row: ReactNode[] = []
  let rowKey = ''
  const flush = () => {
    if (row.length) rendered.push(createElement('div', { key: rowKey, className: 'acp-image-row' }, row))
    row = []
  }
  const append = (node: unknown, path: string) => {
    const child = renderBlock(node, path, context)
    const isColumn = isRecord(node) && node.type === 'image' && recordValue(node.attrs).imageLayout === 'two-column'
    if (isColumn) {
      if (child == null) return
      if (!row.length) rowKey = `${path}/row`
      row.push(child)
      if (row.length === 2) flush()
    } else {
      flush()
      if (child != null) rendered.push(child)
    }
  }
  return { rendered, append, flush }
}

function renderBlockContent(value: unknown, path: string, context: RenderContext): ReactNode[] {
  const blocks = blockCollector(context)
  arrayValue(value).forEach((child, index) => blocks.append(child, childPath(path, index)))
  blocks.flush()
  return blocks.rendered
}

function renderCustomSlot(slot: CustomSlot): ReactNode {
  return createElement(Fragment, { key: `/customSlots/${slot.id}` }, slot.content)
}

function renderDocumentContent(value: unknown, context: RenderContext): ReactNode[] {
  const content = arrayValue(value)
  const slotsByLocation = new Map<number, CustomSlot[]>()

  context.customSlots.forEach((slot) => {
    if (
      !Number.isInteger(slot.location) ||
      slot.location < 1 ||
      slot.location > content.length
    ) {
      return
    }
    const slots = slotsByLocation.get(slot.location) ?? []
    slots.push(slot)
    slotsByLocation.set(slot.location, slots)
  })

  const blocks = blockCollector(context)
  const allowed = new Set(context.navigation.options.revealedKeys)
  for (let index = 0; index < content.length; index++) {
    const child = content[index]
    const path = childPath('/content', index)
    for (const slot of slotsByLocation.get(index + 1) ?? []) {
      if (Children.toArray(slot.content).length) {
        blocks.flush()
        blocks.rendered.push(renderCustomSlot(slot))
      }
    }
    if (isRecord(child) && child.type === 'resourceQuestion') {
      blocks.flush()
      blocks.rendered.push(renderResourceQuestion(child, path, context))
      const attrs = recordValue(child.attrs)
      if (attrs.hideFollowing === true && !allowed.has(attrs.revealKey as string)) break
    } else blocks.append(child, path)
  }
  blocks.flush()
  return blocks.rendered
}

export function renderDocumentV1(
  document: unknown,
  context: RenderContext,
): ReactElement | null {
  if (!isRecord(document) || document.type !== 'doc') return null
  return createElement(
    Fragment,
    null,
    renderDocumentContent(document.content, context),
  )
}
