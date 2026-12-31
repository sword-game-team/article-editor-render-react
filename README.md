# article-content-renderer-react

面向 React 的 Article Content Protocol 渲染组件。组件接收协议定义的 ProseMirror JSON，通过 React Element 安全渲染，不使用 `dangerouslySetInnerHTML`。

该项目支持 v1 + Extensions 协议中的应用与游戏卡片、资源问题、受控解锁、锚点导航、文字颜色、高亮、字号及双列图片。

## 特性

- 支持 Article Content Protocol v1 的全部节点和 marks
- 支持 React 18.2 和 React 19
- 不使用 `dangerouslySetInnerHTML`
- 支持严格模式和非严格容错渲染
- 拦截危险链接和图片 URL
- `link` mark 支持 `href` 和 `custom` 两种类型，custom 链接由使用者回调生成完整地址
- `articleButton` 的 text/button 完整 `href` 由使用者回调生成
- `articleButton` 的 link 样式直接使用协议节点中的 `href`
- text/button/link 三种 `articleButton` 样式均使用 `<a>` 渲染
- 支持 React SSR
- 提供 TypeScript 类型、结构化错误和 CSS Variables
- React 和 React DOM 作为 peer dependencies，不会打入组件包
- peer 版本范围同时允许 React/React DOM 18.2+ 和 19.x，应用会复用宿主项目的 React 实例

## 环境要求

- React `18.2+` 或 React `19.x`
- React DOM 与 React 使用相同的主版本
- Node.js 20.19 或更高版本用于本地开发和构建

## 安装

```bash
npm install article-content-renderer-next react react-dom
```

引入组件样式：

```ts
import 'article-content-renderer-next/style.css'
```

## 基本使用

```tsx
import { useCallback } from 'react'
import {
  ArticleContentRenderer,
  type ArticleDocument,
  type ResolveArticleButtonLink,
} from 'article-content-renderer-next'
import 'article-content-renderer-next/style.css'

const article: ArticleDocument = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: 'Article title' }],
    },
    {
      type: 'articleButton',
      attrs: {
        id: 'view-more',
        text: 'View more',
        style: 'button',
      },
    },
  ],
}

export function ArticlePage() {
  const resolveArticleButtonLink = useCallback<ResolveArticleButtonLink>((attrs) => {
    // 完整 href 由使用者返回；组件不会自动追加查询参数。
    return `/detail/${encodeURIComponent(attrs.id)}`
  }, [])

  return (
    <ArticleContentRenderer
      document={article}
      resolveArticleButtonLink={resolveArticleButtonLink}
    />
  )
}
```

也可以使用默认导出：

```tsx
import ArticleContentRenderer from 'article-content-renderer-next'
```

## 自定义插槽

通过 `customSlots` 可以在 `document.content` 的指定顶层节点之前插入任意 React 内容：

```ts
interface CustomSlot {
  id: string
  location: number
  content: React.ReactNode
}
```

```tsx
const customSlots: CustomSlot[] = [
  {
    id: 'article-ad-1',
    location: 2,
    content: <MyAd slotId="top" />,
  },
  {
    id: 'recommendation',
    location: 5,
    content: <RecommendationCard />,
  },
  {
    id: 'article-ad-2',
    location: 5,
    content: <MyAd slotId="middle" />,
  },
]

<ArticleContentRenderer document={article} customSlots={customSlots} />
```

插槽规则：

- `location` 从 1 开始；`location: 5` 表示插入到 `document.content[4]` 之前。
- 同一个 `location` 可以配置多个插槽，并按照数组中的顺序渲染。
- `id` 应当唯一，渲染器用它作为 React key。
- `content` 可以是组件、JSX、字符串、Fragment 或其他 `ReactNode`。
- 非正整数或超过 `document.content` 长度的位置会被忽略。
- 渲染器不会为插槽额外创建包装 DOM，样式和结构由插槽内容自行控制。

广告也通过自定义插槽传入。广告组件需要自行负责 SDK 加载、广告请求、空广告回退、唯一 DOM ID 以及卸载清理：

```tsx
<ArticleContentRenderer
  document={article}
  customSlots={[
    {
      id: 'article-ad',
      location: 5,
      content: (
        <MyAd
          publisherId="publisher-id"
          slotId="article-middle"
        />
      ),
    },
  ]}
/>
```
## link mark：href 与 custom

协议中的 `link` mark 现在有两种链接来源：

- `type` 省略或为 `"href"`：直接使用 `attrs.href`，兼容旧文档，不调用 custom resolver。
- `type: "custom"`：协议只保存业务属性 `id`、`title` 和 `target`，通过 `resolveCustomLink` 生成最终 `href`。

普通 href 链接可以继续使用旧格式：

```ts
const article: ArticleDocument = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: '直接链接',
          marks: [
            {
              type: 'link',
              attrs: { href: '/help', target: '_self' },
            },
          ],
        },
      ],
    },
  ],
}
```

custom 链接不在协议中提供 `href`：

```ts
const article: ArticleDocument = {
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: '查看文章详情',
          marks: [
            {
              type: 'link',
              attrs: {
                type: 'custom',
                id: 'article-42',
                title: 'memory signs',
                target: '_self',
              },
            },
          ],
        },
      ],
    },
  ],
}
```

由使用者读取 `id + title` 并返回完整地址：

```tsx
import type { ResolveCustomLink } from 'article-content-renderer-next'

const resolveCustomLink: ResolveCustomLink = (attrs, mark) => {
  // attrs 和 mark 都是只读、冻结的快照。
  return `/detail/${encodeURIComponent(attrs.id)}/${encodeURIComponent(attrs.title)}`
}

<ArticleContentRenderer
  document={article}
  resolveCustomLink={resolveCustomLink}
/>
```

也可以返回对象来覆盖 `target` 或补充 `rel`：

```ts
const resolveCustomLink: ResolveCustomLink = (attrs) => ({
  href: `/detail/${encodeURIComponent(attrs.id)}?title=${encodeURIComponent(attrs.title)}`,
  target: '_blank',
  rel: 'external',
})
```

最终 custom DOM 会保留协议绑定属性，方便样式或事件委托：

```html
<a
  href="/detail/article-42/memory%20signs"
  data-link-type="custom"
  data-link-id="article-42"
  title="memory signs"
  target="_self"
>查看文章详情</a>
```

`resolveCustomLink` **只会**为 `type: "custom"` 的 link mark 调用。href 类型始终直接读取 `attrs.href`。回调缺失、返回 `null`、抛出异常或返回不安全 URL 时，组件渲染不带 `href` 的禁用态 `<a>`，并通过 `onRenderError` 报告 `LINK_RESOLUTION_FAILED` 或 `UNSAFE_URL`。

## articleButton 链接

`style: "button"`、`style: "text"` 和 `style: "link"` 都使用 `<a>` 渲染。它们的链接来源不同：

- text/button：必须提供 `id`，通过 `resolveArticleButtonLink` 生成完整 `href`。
- link：`id` 可省略，直接使用节点的 `href`，不会调用 `resolveArticleButtonLink`。

三种样式都支持可选的 `attrs.language`，例如 `zh-CN`。渲染器将它写入 `<a>` 的 `lang` 属性。`onArticleButtonClick` 的事件参数可通过 `payload.attrs.language` 或 `payload.node.attrs.language` 读取原值。旧文章省略该字段时，读取结果为 `undefined`。

例如，按按钮语言为 text/button 生成详情地址：

```ts
const resolveArticleButtonLink: ResolveArticleButtonLink = ({ id, language }) => {
  const prefix = language ? `/${encodeURIComponent(language)}` : ''
  return `${prefix}/detail/${encodeURIComponent(id)}`
}
```

对应的 TypeScript 类型是可辨识联合：

```ts
interface ArticleButtonActionAttrs {
  id: string
  title?: string
  language?: string
  text: string
  style: 'text' | 'button'
  href?: never
}

interface ArticleButtonLinkAttrs {
  id?: string
  title?: string
  language?: string
  text: string
  style: 'link'
  href?: string
}

type ArticleButtonAttrs = ArticleButtonActionAttrs | ArticleButtonLinkAttrs
```

resolver 只处理 text/button 节点，因此回调中的 `attrs.id` 始终是 `string`：

```ts
type ResolveArticleButtonLink = (
  attrs: Readonly<ArticleButtonActionAttrs>,
  node: Readonly<ArticleButtonActionNode>,
) =>
  | string
  | {
      href: string
      target?: '_self' | '_blank'
      rel?: string
    }
  | null
```

完整 `href` 由使用者生成：

```tsx
const resolveArticleButtonLink: ResolveArticleButtonLink = (attrs) => {
  return `/detail/${attrs.id}`
}
```

当 `attrs.id` 为 `view-more` 时，最终 DOM 为：

```html
<a href="/detail/view-more">...</a>
```

组件不会自动添加 `?`，也不会自动把 `id`、`title`、`text` 或 `style` 转换成查询参数。resolver 返回的安全字符串就是最终 `href`。

resolver 必须是同步函数；建议保持它纯净、确定，不要在 resolver 中修改 React state 或执行异步请求。

### link 样式直接使用 href

link 类型的地址完整写在协议节点里，渲染器不会调用 resolver，也不会改写或追加参数：

```ts
const article: ArticleDocument = {
  type: 'doc',
  content: [
    {
      type: 'articleButton',
      attrs: {
        text: '查看协议说明',
        style: 'link',
        href: '/docs/article-content-protocol#article-button',
      },
    },
  ],
}
```

上面的节点会渲染为：

```html
<a href="/docs/article-content-protocol#article-button">查看协议说明</a>
```

协议允许 link 类型省略 `href`；这时组件会保留 `<a>` 语义并渲染为禁用态，不设置 `href`。如果 `href` 使用 `javascript:`、`data:` 等不安全协议，也会被拦截并通过 `onRenderError` 报告 `UNSAFE_URL`。

### 使用闭包

可以通过闭包读取当前 React 组件的业务配置，再结合 `articleButton` 属性生成链接：

```tsx
interface ArticleViewProps {
  basePath: string
  tenantId: string
}

function ArticleView({ basePath, tenantId }: ArticleViewProps) {
  const resolveArticleButtonLink = useCallback<ResolveArticleButtonLink>(
    (attrs) => {
      const prefix = basePath.replace(/\/+$/, '')
      return `${prefix}/${encodeURIComponent(tenantId)}/${encodeURIComponent(attrs.id)}`
    },
    [basePath, tenantId],
  )

  return (
    <ArticleContentRenderer
      document={article}
      resolveArticleButtonLink={resolveArticleButtonLink}
    />
  )
}
```

以上示例使用路径段；如果业务需要 query、hash、绝对 URL 或其他结构，也全部由使用者自行决定。

### 指定 target 和 rel

```tsx
const resolveArticleButtonLink: ResolveArticleButtonLink = (attrs) => ({
  href: `/detail/${encodeURIComponent(attrs.id)}`,
  target: '_blank',
  rel: 'external',
})
```

当 `target` 为 `_blank` 时，组件会在现有 `rel` 基础上自动补充 `noopener noreferrer`。

### React Router

可以在点击回调中阻止 `<a>` 的原生跳转，然后交给路由器处理：

```tsx
import { useNavigate } from 'react-router-dom'

function ArticlePage() {
  const navigate = useNavigate()

  const resolveArticleButtonLink = useCallback<ResolveArticleButtonLink>(
    (attrs) => `/detail/${encodeURIComponent(attrs.id)}`,
    [],
  )

  const handleArticleButtonClick = useCallback(
    (payload: ArticleButtonClickPayload) => {
      if (!payload.href) return
      payload.event.preventDefault()
      void navigate(payload.href)
    },
    [navigate],
  )

  return (
    <ArticleContentRenderer
      document={article}
      resolveArticleButtonLink={resolveArticleButtonLink}
      onArticleButtonClick={handleArticleButtonClick}
    />
  )
}
```

即使使用客户端路由，也建议 resolver 返回真实可访问的 `href`，这样右键复制链接、在新标签页打开和无 JavaScript 场景仍保留基本语义。

## 生活指南

把编辑器输出的文章传给 `ArticleContentRenderer` 即可。六种组件的节点类型都是 `lifeGuide`，`attrs.kind` 与 `used_components` 中的标识一致。每个节点包含 `title`、`intro`、`sources` 和该类型的 `data`。`labels` 可逐项覆盖界面文案，空白项使用协议中的英文默认值。

| 组件 | `attrs.kind` | 阅读时可以做什么 |
| --- | --- | --- |
| 引导自查 | `try_it_yourself` | 选择观察结果、确认条件，查看下一步和停止条件，也可以重选。 |
| 标注图解 | `visual_guide` | 点击图片热点，或用键盘从列表选择对应说明。 |
| 方法对照 | `method_comparison` | 按维度比较各方法，同时查看适用建议。 |
| 编辑部实测 | `our_tests` | 阅读已核实的结果和局限，分别展开测试方法及原始记录与照片。 |
| 交互核对清单 | `interactive_checklist` | 逐项勾选、查看进度或重置，随时可见停止条件。 |
| 实用技巧 | `practical_tips` | 查看行动、适用条件和限制，按需展开步骤与替代方案。 |

选择和勾选只保存在当前阅读实例中。缺少有效证据、必要说明或编辑核实的实测草稿可以保存，读者端会隐藏该卡片。

运行 `npm run dev` 后打开 `/?demo=life-guide`，可操作全部六种示例。[完整文章 JSON](examples/life-guide.json)

## 应用与游戏卡片

`appGameCard` 使用文章中保存的 `attrs.item` 渲染。传入 `resolveAppGameLink(item, kind)` 可以在渲染时生成详情地址。应用和游戏可以使用不同路由。

```tsx
<ArticleContentRenderer
  document={article}
  resolveAppGameLink={(item, kind) =>
    `/${kind === 'app' ? 'apps' : 'games'}/${encodeURIComponent(String(item.id))}`
  }
/>
```

返回 `null`、`undefined` 或空字符串时，卡片隐藏详情链接。省略回调时也会隐藏链接。需要交给业务路由时，可在 `onAppGameClick={({ href, event }) => { event.preventDefault(); navigate(href) }}` 中使用宿主的 `navigate`。事件还包含只读快照 `item` 和类型 `kind`。

每张卡片从 `attrs.labels.rating`、`attrs.labels.version`、`attrs.labels.developer` 读取标签，从 `attrs.item` 的同名字段读取对应的值。某个标签缺失时，依次使用宿主的 `appGameCardLabels` 和协议英文默认值。展示图优先取 `attrs.displayImage`，其次取 `item.banner` 按英文逗号分隔后的首个非空地址。空卡片显示“待选择应用”或“待选择游戏”。[示例 JSON](examples/app-game-card.json)

## 资源问题、解锁与选项回调

完整接入、异步业务与取消示例见 [React 资源问题接入](./docs/resource-question-react.md)，完整文章数据见 [resource-question.json](./examples/resource-question.json)。

```tsx
<ArticleContentRenderer
  document={article}
  revealedKeys={revealedKeys}
  onOptionSelect={event => {
    // 宿主允许后再解锁；组件不会自动更新列表。
    setRevealedKeys(keys => [...new Set([...keys, event.revealKey])])
  }}
  resourceQuestionFooterText="请选择一个选项，继续阅读后续内容。"
/>
```

`revealedKeys` 默认 `[]`，逐个显示到首个未解锁的问题。文章 JSON 已包含全文，点击不会请求新的 JSON；新显示的图片可能正常加载资源。`onOptionSelect` 每次点击均触发，包含 `questionId`、`resourceId`、`optionId`、只读的完整 `option`、`revealKey` 和可选 `targetAnchorId`。

默认点击后在目标可见并完成 DOM 提交后定位。传入 `onAnchorNavigate` 后，由使用者显式调用 `request.scrollToAnchor()` 决定滚动时机：

```tsx
onAnchorNavigate={request => {
  // 保存请求，待业务处理、弹窗关闭或手动操作后再调用：
  setPendingNavigation(request)
}}
```

回调返回或 Promise 完成不会自动滚动。新点击、切换文章、重新隐藏、取消或卸载后旧请求失效。使用 `request.cancel()` 或 `onRendererReady` 提供的 `runtime.cancelPendingNavigation()` 取消；宿主异步解锁仍需自行过滤过期业务结果。切换文章可给宿主阅读组件设置 React `key` 来重置其解锁状态。

资源问题使用 `div`，依次展示可选 `attrs.image`、标题、`attrs.description`、选项和底部文本。问题图片支持 `{ src, alt?, title?, width?, height? }`，适应容器宽度并保持比例；无图片时省略该字段。`resourceQuestionFooterText` 为可动态更新的纯文本 Prop，对所有可见问题生效；不传或空白不显示。

## Props

| Prop | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `document` | `unknown` | 必填 | Article Content Protocol 文档 |
| `protocolVersion` | `number` | `1` | 协议适配器版本 |
| `strict` | `boolean` | `false` | 校验失败时是否停止整篇正文渲染 |
| `revealedKeys` | `readonly string[]` | `[]` | 宿主允许显示后文的问题标识 |
| `articleKey` | `string \| number` | `undefined` | 文章版本/代次，变化时取消旧定位；宿主仍需清理解锁状态 |
| `scrollContainer` | `HTMLElement \| (() => HTMLElement \| null)` | `undefined` | 滚动容器，省略时使用页面 |
| `scrollOffset` | `number` | `0` | 顶部遮挡偏移，单位 px |
| `resourceQuestionFooterText` | `string` | `""` | 在问题选项下方显示的纯文本 |
| `onOptionSelect` | `(event: ResourceQuestionSelectEvent) => void` | `undefined` | 点击选项后返回上下文及完整 `event.option` |
| `onAnchorNavigate` | `OnAnchorNavigate` | `undefined` | 自定义滚动时机；调用 `request.scrollToAnchor()` 后才定位 |
| `onRendererReady` | `(runtime: ArticleRendererRuntime) => void` | `undefined` | 提供 `cancelPendingNavigation()` 运行时句柄 |
| `customSlots` | `readonly CustomSlot[]` | `[]` | 在指定的顶层正文节点前插入一个或多个 React 内容 |
| `imageBaseUrl` | `string` | `"https://www.doitme.link/"` | 替换文档图片中默认的 `https://www.doitme.link/` 地址前缀 |
| `resolveArticleButtonLink` | `ResolveArticleButtonLink` | `undefined` | 为 text/button 类型生成完整安全链接；link 类型不调用 |
| `resolveCustomLink` | `ResolveCustomLink` | `undefined` | 仅为 `type: "custom"` 的 link mark 生成完整安全链接 |
| `resolveAppGameLink` | `AppGameLinkResolver` | `undefined` | 用条目快照和 `app` / `game` 类型生成卡片详情地址 |
| `onAppGameClick` | `(payload: AppGameCardClick) => void` | `undefined` | 点击卡片详情链接时接管跳转或记录点击 |
| `appGameCardLabels` | `AppGameCardLabels` | `undefined` | 评分、版本、开发者的宿主默认标签 |
| `onArticleButtonClick` | `(payload) => void` | `undefined` | 点击任意类型的 `articleButton` 时调用 |
| `onRenderError` | `(issue) => void` | `undefined` | 协议或运行时渲染问题回调 |

## onArticleButtonClick

```ts
interface ArticleButtonClickPayload {
  attrs: Readonly<ArticleButtonAttrs>
  node: Readonly<ArticleButtonNode>
  href: string | null
  event: React.MouseEvent<HTMLAnchorElement>
}
```

回调在原生跳转前同步调用。执行 `payload.event.preventDefault()` 可以阻止原生跳转并交给 React Router 或其他业务逻辑处理。

对于 text/button，如果 resolver 缺失、抛出异常、返回 `null` 或返回不安全 URL，组件仍渲染禁用状态的 `<a>`。对于 link，省略 `href` 或提供不安全 URL 时同样渲染禁用态。禁用态不设置 `href`，点击时会自动阻止默认行为。

## onRenderError

```ts
interface RenderIssue {
  code: RenderIssueCode
  path: string
  message: string
  nodeType?: string
}
```

协议校验问题、广告参数问题和渲染时问题会在组件提交后通过回调报告。React 开发环境的 Strict Mode 可能重复执行 render，但组件会对同一轮运行时问题去重；使用方也可以按 `code + path + message` 去重保存。

## 严格模式与容错模式

默认 `strict={false}`：无法识别或不合法的节点会被跳过，其他合法内容继续渲染，同时通过 `onRenderError` 报告问题。

```tsx
<ArticleContentRenderer document={article} strict={false} />
```

严格模式下，只要协议校验失败，正文会替换为错误占位：

```tsx
<ArticleContentRenderer document={article} strict />
```

## 校验和 URL 安全

校验同时覆盖 JSON 结构、`contentModel` 和跨节点约束：

- `block+`、`listItem+`、`tableRow+` 等内容不能为空
- `codeBlock` 最多包含一个 text 节点
- 同一张表格的每一行必须具有相同列数
- 未知节点、mark、属性和越界值会被报告

普通链接、`articleButton` 和卡片详情链接允许 `http:`、`https:`、`mailto:`、`tel:`、相对路径和页面锚点。图片允许 `http:`、`https:`、`blob:` 和相对路径。`javascript:`、`data:` 等危险协议会被拦截。

可以在组件之外单独校验：

```ts
import { validateArticleDocument } from 'article-content-renderer-next'

const { valid, issues } = validateArticleDocument(article, { protocolVersion: 1 })
```

## DOM 结构

React 版本使用 Fragment 输出协议根节点，不会额外生成 `.acp-document` 包装层：

```html
<h1 class="acp-heading acp-heading--1">...</h1>
<p class="acp-paragraph">...</p>
```

所有协议节点都带有稳定的 `acp-` 类名和 `data-node-type`，便于业务方覆盖样式或做 DOM 测试。

## 样式覆盖

只修改主题变量：

```css
.my-article-theme {
  --acp-color-accent: #7c3aed;
  --acp-color-accent-hover: #6d28d9;
  --acp-radius: 8px;
  --acp-spacing-block: 20px;
}
```

```tsx
<article className="my-article-theme">
  <ArticleContentRenderer
    document={article}
    resolveArticleButtonLink={resolveArticleButtonLink}
  />
</article>
```

覆盖具体节点：

```css
.my-article-theme .acp-article-button--button {
  min-width: 160px;
  border-radius: 999px;
}

.my-article-theme .acp-article-button--text {
  font-weight: 700;
  text-decoration-style: dotted;
}

.my-article-theme .acp-heading--2 {
  color: #312e81;
}
```

业务样式应在组件样式之后加载，或通过更具体的外层主题选择器覆盖。

## SSR

组件不依赖 `window` 或 `document`，可以直接用于 React 服务端渲染：

```tsx
import { renderToString } from 'react-dom/server'
import { ArticleContentRenderer } from 'article-content-renderer-next'

const html = renderToString(
  <ArticleContentRenderer
    document={article}
    resolveArticleButtonLink={(attrs) => `/detail/${attrs.id}`}
  />,
)
```

`onRenderError` 基于 React effect，在 SSR 阶段不会执行；需要在服务端提前检查内容时，请直接调用 `validateArticleDocument()`。

在 Cloudflare Workers 中可以从包入口直接导入 `ArticleContentRenderer` 和 `validateArticleDocument`。文章和卡片都使用内置的 TypeScript 校验逻辑，可在禁用动态代码生成的 SSR 环境中使用。

## 本地 Demo

```bash
npm install
npm run dev
```

默认访问 `http://localhost:5173`。Demo 包含主要节点、可编辑 `articleButton` resolver、严格模式、`_blank`、点击结果、错误列表和 JSON 查看器。

打开 `/?demo=app-game-card`，在“自定义卡片跳转链接”里编辑 `resolveAppGameLink`，点击“应用回调”即可预览。点击绿色的 **View App** 或 **View Game** 可检查最终地址。也可以直接修改 [Demo 的默认跳转函数](demo/resolveAppGameLink.js)。

主 Demo 及 `/?demo=resource-question` 均支持传入 JSON、载入资源问题示例、查看选项属性、修改底部文本、立即/延迟/拒绝解锁、取消、重新隐藏及手动滚动。延迟行为使用本地定时器模拟，不请求新文章 JSON。

动态 resolver 编辑器只用于本地 Demo；生产项目应在 React/TypeScript 源码中定义 resolver，不应执行来自不可信用户的 JavaScript 字符串。

单独检查并构建 Demo：

```bash
npm run demo:typecheck
npm run demo:build
```

## 开发命令

```bash
npm run typecheck
npm run test:run
npm run build
npm run check
```

原始协议定义位于 [protocol/article-content-protocol-v1.json](./protocol/article-content-protocol-v1.json)，完整示例位于 [examples/article-v1.json](./examples/article-v1.json)。协议升级步骤见 [docs/protocol-upgrade.md](./docs/protocol-upgrade.md)。
