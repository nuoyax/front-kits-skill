# 页面 Schema 与多语言导出规范

## 统一页面 Schema (`project.json`)

```json
{
  "schemaVersion": 1,
  "key": "landing",
  "name": "企业官网着陆页",
  "canvas": { "width": 1200, "height": 900, "background": "#ffffff" },
  "i18n": {
    "zh-CN": { "hero.title": "用更少的时间，构建更好的前端" },
    "en-US": { "hero.title": "Build better frontends in less time" }
  },
  "nodes": [
    {
      "id": "hero-title",
      "tag": "h1",
      "label": "主标题",
      "text": "用更少的时间，构建更好的前端",
      "html": "",
      "i18nKey": "hero.title",
      "attrs": { "class": "hero-title" },
      "style": { "fontSize": "46px", "color": "#0f172a" },
      "x": 140, "y": 102, "w": 920, "h": 64,
      "children": []
    }
  ]
}
```

字段说明：
- `tag`：任意合法 HTML 标签；空元素（`img`/`input`/`br`/`hr` 等）自动按 void 标签输出。
- `text` / `html`：`html` 存在时优先输出原始 HTML 且忽略 `text` 与 `children`，适合表格、SVG 图表、列表等复杂片段。
- `i18nKey`：启用 `--locales` 时输出 `data-i18n="<key>"`，并生成对应语言的 `locales/<locale>.json`。
- `x/y/w/h`：相对父节点左上角的像素坐标与尺寸；`h: null` 表示高度 auto。渲染与导出均使用绝对定位，保证所见即所得。
- `style`：CSS 属性对象，支持 camelCase（自动转 kebab-case）或 kebab-case。
- `attrs`：HTML 属性对象；React/TSX 自动映射 `class→className`、`for→htmlFor`、`tabindex→tabIndex` 等。

## 输出目标

| `--lang` | 产物 | 运行方式 |
| --- | --- | --- |
| `html` | `index.html`, `styles.css`, 可选 `script.js` + `locales/*.json` | 直接双击 `index.html` |
| `vue` | Vite + Vue 3 工程，`src/App.vue`, `src/styles.css`, `src/i18n.js` | `npm install && npm run dev` |
| `react` | Vite + React 18 工程，`src/App.jsx`, `src/styles.css`, `src/i18n.js` | `npm install && npm run dev` |
| `tsx` | 同上 + `src/App.tsx`, `tsconfig.json` | `npm install && npm run dev` |
| `svelte` | Vite + Svelte 5 工程，`src/App.svelte` | `npm install && npm run dev` |
| `tailwind` | `index.html`（Tailwind Play CDN）+ `styles.css` | 直接打开 `index.html` |

所有输出均附带 `project.json`，可重新导入低代码平台继续可视化编辑。

## 多语言 (i18n)

`--locales zh-CN,en-US` 时：
- 生成 `locales/zh-CN.json` 与 `locales/en-US.json`，优先使用模板内置词典，缺失键以节点 `text` 兜底。
- 页面右下角出现语言切换条；浏览器端 `window.FK_I18N.applyLocale(locale)` 按 `data-i18n` 更新文本。
- 在 Vue / React / TSX / Svelte 工程中，`src/i18n.js`（TSX 为 `i18n.ts`）在挂载时加载同等逻辑。
