# 协议升级说明

React 组件通过协议适配器隔离不同版本。业务项目只依赖 `ArticleContentRenderer`；协议升级后，应在本组件包内部增加或升级适配器，再发布新的 npm 版本。

## v1 文件位置

- 协议原文：`protocol/article-content-protocol-v1.json`
- TypeScript 类型：`src/types.ts`
- 协议元数据：`src/protocols/v1/metadata.ts`
- 运行时校验：`src/protocols/v1/validator.ts`
- React 渲染器：`src/protocols/v1/renderer.tsx`
- 适配器注册表：`src/protocols/registry.ts`
- 公共样式：`src/styles.css`
- 测试：`tests/`
- Demo 数据：`demo/App.tsx`

## 兼容性更新

当前仍为协议 v1。React 渲染器支持 `appGameCard`、`resourceQuestion`、可选问题图片、`anchorId`、文字颜色、高亮、字号和双列图片。根节点接受组件清单 `used_components` 和旧字段名 `usedComponents`，旧文档可以省略清单。文档校验和容错渲染共用 `src/protocols/v1/app-game-card-validation.ts` 中的卡片规则，修改卡片协议时请同步更新。受控解锁及导航回调使用 React Props，详细用法见 [资源问题接入](resource-question-react.md)。

锚点注册使用 React callback ref，仅在提交阶段激活新的导航 session。更新及卸载取消过期请求，适配 StrictMode 与并发渲染，SSR 保留相同显示边界。构建声明通过 `rootDir: src` 保持 `dist/types/index.d.ts` 路径。

如果协议 v1 只增加向后兼容的可选属性或可选节点：

1. 更新协议 JSON 和 `ARTICLE_CONTENT_PROTOCOL_V1` 元数据。
2. 更新 `src/types.ts`。
3. 在 validator 中增加结构和边界校验。
4. 在 renderer 中增加安全、语义化的 React Element 输出。
5. 新增合法、非法、容错和 SSR 测试。
6. 更新 Demo 与 README。
7. 执行 `npm run check` 和 `npm run demo:build`。

兼容更新通常发布 minor 版本；纯 bug 修复通常发布 patch 版本。

## 新协议版本

协议存在破坏性变化时，建议增加 `src/protocols/v2/`，不要直接让 v1 适配器改变旧文档语义：

```text
src/protocols/
├── registry.ts
├── types.ts
├── v1/
│   ├── metadata.ts
│   ├── renderer.tsx
│   └── validator.ts
└── v2/
    ├── metadata.ts
    ├── renderer.tsx
    └── validator.ts
```

在 `registry.ts` 中注册 v2 adapter，并根据发布策略更新 `CURRENT_PROTOCOL_VERSION`。使用方可以显式选择：

```tsx
<ArticleContentRenderer document={article} protocolVersion={2} />
```

## 新节点检查清单

- 是否有明确的 content model、必填属性、默认值和边界
- validator 是否拒绝未知属性、错误子节点和越界值
- 是否使用语义化 DOM，且没有 `dangerouslySetInnerHTML`
- URL、媒体、样式或其他外部输入是否经过白名单处理
- 列表生成的 React Element 是否有稳定 key
- 严格模式是否阻止非法文档，容错模式是否保留其他合法内容
- SSR 是否无需浏览器全局变量
- `onRenderError` 是否返回准确的 JSON Pointer 路径
- CSS 类名是否使用稳定的 `acp-` 前缀
- README、示例 JSON 和 Demo 是否同步

## articleButton 兼容约束

`articleButton` 的 text、button、link 三种样式都使用 `<a>`。text/button 由 resolver 返回完整链接，渲染器不得自动添加 query、hash 或其他节点属性；link 直接使用节点的 `href`，不得调用 resolver。text/button 必须提供 `id`，link 的 `id` 和 `href` 均可省略。

如果未来需要新增 resolver 输入属性，应优先把它加入 `attrs`/`node` 类型，并保持原回调仍可工作。若修改回调返回结构、同步执行模型、事件载荷或链接安全规则，应按破坏性变更评估并发布 major 版本。

## link mark 兼容约束

`type` 省略时必须按 `href` 处理，以兼容旧文档；显式 `type: "href"` 也直接读取协议中的 `href`。只有 `type: "custom"` 才调用 `resolveCustomLink(attrs, mark)`，并使用回调返回的完整安全地址。custom 类型要求 `id`、`title`，禁止包含 `href`；href 类型要求 `href`，禁止包含 `id`、`title`。两种类型都沿用 `target` 默认值 `_blank`。
