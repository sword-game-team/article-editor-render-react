# React 资源问题接入

协议仍为 v1，已同步 Vue 2 的 v1 + Extensions。数据示例见 [resource-question.json](../examples/resource-question.json)。

## 受控解锁与选项事件

向组件传入完整的文章 JSON。`revealedKeys` 默认 `[]`，渲染到首个 `hideFollowing: true` 且未解锁的问题后停止，不创建后续正文、问题图片或自定义插槽的 DOM。点击仅发送 `onOptionSelect`，由宿主更新解锁列表；渲染器不会请求新的 JSON 或问题接口。浏览器仍会正常请求可见图片。

```tsx
import { useRef, useState } from 'react'
import ArticleContentRenderer, {
  type ArticleDocument,
  type ArticleRendererRuntime,
  type ResourceQuestionSelectEvent,
} from 'article-content-renderer-next'
import 'article-content-renderer-next/style.css'

// 切换文章时使用 <ReadingArticle key={articleVersion} article={article} />，重置宿主状态。
export function ReadingArticle({ article }: { article: ArticleDocument }) {
  const [revealedKeys, setRevealedKeys] = useState<string[]>([])
  const [selected, setSelected] = useState<ResourceQuestionSelectEvent | null>(null)
  const runtime = useRef<ArticleRendererRuntime | null>(null)

  function handleOptionSelect(event: ResourceQuestionSelectEvent) {
    setSelected(event)
    // 此示例采用“选择即允许”；业务方可在校验或请求完成后再更新列表。
    setRevealedKeys(keys => [...new Set([...keys, event.revealKey])])
  }

  return <>
    <button onClick={() => {
      runtime.current?.cancelPendingNavigation()
      setRevealedKeys([])
    }}>重新隐藏</button>
    <ArticleContentRenderer
      document={article}
      revealedKeys={revealedKeys}
      onRendererReady={value => { runtime.current = value }}
      onOptionSelect={handleOptionSelect}
      resourceQuestionFooterText="请选择一个选项，继续阅读后续内容。"
    />
    {selected && <pre>{JSON.stringify(selected.option, null, 2)}</pre>}
  </>
}
```

事件包含 `questionId`、`resourceId`、`optionId`、`option`、`revealKey`、可选的 `targetAnchorId`。`option` 是被点击选项的完整属性 `{ id, label, targetAnchorId? }`，与事件一起冻结为只读副本。重复点击、未绑定目标和已删除目标的选项也会发送事件；按所属问题及稳定 ID 匹配，同名文本不影响识别。

多个隐藏边界按文章顺序生效；只解锁后一个问题不会越过前面的未解锁问题。外部按钮也可将指定 `revealKey` 加入列表，但没有待定位任务时只展示内容。

## 控制滚动时机

不传 `onAnchorNavigate` 时，点击绑定有效目标的选项后默认定位；隐藏目标等待宿主解锁。React 提交 DOM 后等待下一帧读取布局，滚动并聚焦目标。`scrollContainer` 支持元素或 getter，省略时滚动页面；`scrollOffset` 为顶部遮挡偏移，默认 0。

传入 `onAnchorNavigate` 后，组件在 `onOptionSelect` 后调用一次导航回调，由使用方决定何时调用 `request.scrollToAnchor()`。示例：

```tsx
const [pending, setPending] = useState<ResourceQuestionNavigationRequest | null>(null)

<ArticleContentRenderer
  document={article}
  revealedKeys={revealedKeys}
  onOptionSelect={handleOptionSelect}
  onAnchorNavigate={request => setPending(request)}
/>
<button disabled={!pending} onClick={() => {
  pending?.scrollToAnchor()
  setPending(null)
}}>滚动到所选锚点</button>
```

需从组件包导入 `ResourceQuestionNavigationRequest` 类型，将状态声明放在宿主组件内部。请求包含全部选项事件字段，以及必填的 `targetAnchorId`、`scrollToAnchor()`、`cancel()`。可在异步业务完成后调用定位方法；回调返回、Promise 完成或解锁列表变化都不会自动授权滚动。提前调用时仍等待目标可见，不擅自解锁。成功定位后重复调用无效。

新的点击、文档对象替换、`articleKey` 变化、移除解锁标识、取消及卸载使旧句柄失效。`request.cancel()` 仅取消该次请求；`onRendererReady` 提供的 `runtime.cancelPendingNavigation()` 取消当前请求，不改变解锁列表。同步在 `onOptionSelect` 中取消后，不再调用该次导航回调。未绑定或不存在的目标不触发导航回调。

回调抛出异常或 Promise 拒绝时，取消仍有效的本次定位，并通过 `onRenderError` 报告 `NAVIGATION_CALLBACK_FAILED`；过期异常不影响新的请求。修改回调 Prop 只影响后续点击。

## 异步宿主业务与 React 生命周期

宿主应使用交互序号和文章代次过滤旧业务结果，并在取消、切换文章、重新隐藏或卸载时作废请求。组件只能取消自身定位，不能阻止宿主自己的过期 Promise 更新 `revealedKeys`。不要在每次选项回调开始时调用 `cancelPendingNavigation()`，否则会取消刚建立的本次定位任务。

可运行的 [useResourceQuestions](../demo/useResourceQuestions.ts) 展示定时器模拟的 800ms 延迟、拒绝、取消及过期结果过滤；可替换为实际业务请求。项目没有自动获取后文的新 JSON。隐藏仅控制 DOM，完整 JSON 仍在客户端。

内部锚点表只在 React 提交阶段激活，未提交的并发渲染不改变当前任务；兼容 StrictMode 的 effect 重放。SSR 遵循同样的显示边界，不执行点击或滚动，也不会触发回调。`onRendererReady` 在 effect 中交付运行时句柄，开发模式可能按 StrictMode 规则重放，应只保存句柄，不在此回调中发起一次性业务操作。

## 图片、描述及底部文本

容器为 `div.acp-resource-question`，顺序为图片、标题、描述、选项、底部文本。描述读取 `attrs.description`，支持换行并按纯文本展示。

可选 `attrs.image` 为 `{ src, alt?, title?, width?, height? }`。宽高为 1–10000 的整数，图片适应容器宽度并保持比例、不裁剪。没有图片时省略整个字段，旧文档保持兼容。支持 HTTP(S)、相对路径及 PNG/JPEG/WebP/GIF/AVIF/BMP 的 Base64 data URL，沿用 `imageBaseUrl` 前缀替换；不接受 SVG data URL 或 blob URL。普通正文图片仍沿用其原有规则。

`resourceQuestionFooterText` 是组件字符串 Prop，应用于实例内所有可见问题的底部，支持响应式更新。默认 `""`，空或纯空白时不创建节点；保留换行，不解析 HTML，也不写回协议 JSON。使用 `.acp-resource-question__description`、`.acp-resource-question__footer` 覆盖样式。

## 校验与其他扩展

- 按协议文件 `documentSchema` 校验，再检查内容模型与跨节点身份。保留原有省略字段默认值，不修改输入。
- 问题 ID、revealKey、段落/标题 anchorId 分别全篇唯一，选项 ID 在问题内唯一；重复产生 `DUPLICATE_IDENTITY`。资源问题只允许顶层，非法问题即使非严格模式也停止渲染。
- 目标已删除产生 `MISSING_ANCHOR` 警告，`severity: 'warning'` 不影响文档有效性。旧锚点继续按 `targetAnchorId` 匹配，不强制等于选项 ID。
- `textStyle` 和 `highlight` 使用六位十六进制颜色；段落 `fontSize` 支持 8–96 整数像素。
- `imageLayout: 'two-column'` 将连续同层图片每两张组成一行，奇数尾图占半行；正文、问题或非空自定义插槽打断图片行。嵌套引用、列表和表格内也支持。
- `getVisibleContent(document, revealedKeys)` 导出可见内容计算，输入应先通过校验。

执行 `npm run dev` 后访问 `/?demo=resource-question`，或在主 Demo 点击“载入解锁示例”。两个 Demo 均支持 JSON 输入、解锁状态、选项事件、底部文本及手动滚动。
