/* Front Kits Low-Code Studio - HTML element catalog & node factory */
(function (global) {
  "use strict";

  const GROUPS = [
    {
      name: "结构容器",
      items: [
        ["div", "通用容器", 320, 160],
        ["section", "区块", 600, 240],
        ["article", "文章卡片", 360, 200],
        ["header", "页头", 1200, 72],
        ["footer", "页脚", 1200, 80],
        ["nav", "导航", 600, 48],
        ["aside", "侧栏", 260, 400],
        ["main", "主内容", 900, 500],
        ["details", "折叠面板", 360, 72],
        ["summary", "折叠标题", 320, 32],
        ["dialog", "对话框", 420, 220],
        ["figure", "图文块", 300, 240],
        ["figcaption", "图注", 280, 32],
        ["hgroup", "标题组", 400, 96],
        ["address", "地址信息", 280, 56],
        ["form", "表单", 420, 280],
        ["fieldset", "表单分组", 380, 180],
        ["legend", "分组标题", 160, 28]
      ]
    },
    {
      name: "标题与文本",
      items: [
        ["h1", "一级标题", 600, 52],
        ["h2", "二级标题", 520, 42],
        ["h3", "三级标题", 440, 34],
        ["h4", "四级标题", 400, 30],
        ["h5", "五级标题", 360, 28],
        ["h6", "六级标题", 320, 26],
        ["p", "段落", 480, 60],
        ["span", "行内文本", 180, 28],
        ["strong", "加粗文本", 180, 28],
        ["em", "强调文本", 180, 28],
        ["b", "粗体", 140, 26],
        ["i", "斜体", 140, 26],
        ["u", "下划线", 140, 26],
        ["s", "删除线", 140, 26],
        ["small", "小字", 160, 22],
        ["mark", "高亮", 140, 26],
        ["sub", "下标", 60, 22],
        ["sup", "上标", 60, 22],
        ["blockquote", "引用块", 460, 80],
        ["pre", "预格式文本", 480, 100],
        ["code", "代码", 200, 28],
        ["kbd", "键盘按键", 90, 28],
        ["samp", "示例输出", 180, 28],
        ["abbr", "缩写", 100, 26],
        ["time", "时间", 140, 26],
        ["q", "短引用", 180, 26],
        ["cite", "出处", 180, 26],
        ["br", "换行", 24, 20],
        ["hr", "分割线", 600, 12]
      ]
    },
    {
      name: "表单控件",
      items: [
        ["input", "输入框", 240, 40],
        ["textarea", "多行文本", 320, 100],
        ["button", "按钮", 120, 40],
        ["select", "下拉选择", 220, 40],
        ["option", "选项", 180, 28],
        ["label", "表单标签", 140, 26],
        ["progress", "进度条", 240, 24],
        ["meter", "度量条", 200, 24],
        ["datalist", "输入建议", 200, 40],
        ["output", "计算结果", 160, 28]
      ]
    },
    {
      name: "媒体与嵌入",
      items: [
        ["img", "图片", 300, 200],
        ["picture", "响应式图片", 300, 200],
        ["source", "媒体源", 120, 24],
        ["video", "视频", 400, 240],
        ["audio", "音频", 300, 54],
        ["canvas", "画布", 400, 240],
        ["svg", "矢量图", 200, 200],
        ["iframe", "内嵌页面", 480, 300],
        ["embed", "外部嵌入", 320, 200],
        ["object", "对象嵌入", 320, 200]
      ]
    },
    {
      name: "列表与表格",
      items: [
        ["ul", "无序列表", 300, 100],
        ["ol", "有序列表", 300, 100],
        ["li", "列表项", 260, 30],
        ["dl", "定义列表", 300, 120],
        ["dt", "定义项", 200, 28],
        ["dd", "定义描述", 260, 30],
        ["table", "表格", 500, 160],
        ["thead", "表头组", 480, 40],
        ["tbody", "表体组", 480, 90],
        ["tfoot", "表尾组", 480, 40],
        ["tr", "表格行", 480, 40],
        ["th", "表头单元格", 120, 40],
        ["td", "表格单元格", 120, 40],
        ["caption", "表格标题", 300, 28],
        ["colgroup", "列组", 200, 20],
        ["col", "列定义", 80, 20]
      ]
    },
    {
      name: "链接与元信息",
      items: [
        ["a", "超链接", 120, 28],
        ["link", "资源链接", 120, 20],
        ["meta", "元信息", 120, 20],
        ["script", "脚本", 120, 20],
        ["style", "样式块", 120, 20],
        ["template", "模板片段", 160, 40],
        ["base", "基础地址", 120, 20]
      ]
    }
  ];

  const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "param", "source", "track", "wbr"]);

  const CONTAINER_TAGS = new Set(["div", "section", "article", "header", "footer", "nav", "aside",
    "main", "details", "summary", "dialog", "figure", "figcaption", "hgroup", "address", "form",
    "fieldset", "ul", "ol", "li", "dl", "table", "thead", "tbody", "tfoot", "tr", "td", "th",
    "blockquote", "pre", "picture", "label", "span", "a", "button", "strong", "em", "b", "i",
    "small", "mark", "code", "custom-element"]);

  // Known HTML tags not listed in the groups above are auto-appended so all HTML elements are supported.
  const ALL_KNOWN = ("a abbr address area article aside audio b base bdi bdo big blockquote body br button "
    + "canvas caption cite code col colgroup data datalist dd del details dfn dialog div dl dt em embed "
    + "fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 head header hgroup hr html i iframe img "
    + "input ins kbd label legend li link main map mark menu meta meter nav nobr noframes noscript object "
    + "ol optgroup option output p param picture pre progress q rp rt ruby s samp script search section "
    + "select slot small source span strong style sub summary sup table tbody td template textarea tfoot "
    + "th thead time title tr track u ul var video wbr").split(" ");

  const grouped = GROUPS.map((g) => ({ name: g.name, items: g.items.slice() }));
  const seen = new Set();
  grouped.forEach((g) => g.items.forEach((it) => seen.add(it[0])));
  const extras = ALL_KNOWN.filter((t) => !seen.has(t)).map((t) => [t, t, 180, 36]);
  if (extras.length) grouped.push({ name: "其他 HTML 元素", items: extras });

  const DEFAULTS = {
    div: { style: { background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "8px" } },
    section: { style: { background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "8px" } },
    article: { style: { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "10px", padding: "16px" } },
    header: { style: { background: "#0f172a", color: "#ffffff", padding: "0 24px" } },
    footer: { style: { background: "#0f172a", color: "#94a3b8", textAlign: "center" } },
    nav: { style: { background: "#f1f5f9", padding: "0 16px" } },
    h1: { text: "一级标题", style: { fontSize: "36px", fontWeight: "800", color: "#0f172a", margin: "0" } },
    h2: { text: "二级标题", style: { fontSize: "26px", fontWeight: "700", color: "#0f172a", margin: "0" } },
    h3: { text: "三级标题", style: { fontSize: "20px", fontWeight: "700", color: "#0f172a", margin: "0" } },
    p: { text: "这是一段可编辑的文本内容，双击即可修改。", style: { fontSize: "15px", color: "#334155", lineHeight: "1.7", margin: "0" } },
    span: { text: "文本内容", style: { fontSize: "14px", color: "#334155" } },
    a: { text: "点击链接", attrs: { href: "#" }, style: { fontSize: "14px", color: "#2563eb", textDecoration: "none", lineHeight: "28px" } },
    button: { text: "按钮", attrs: { type: "button" }, style: { background: "#2563eb", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "14px", cursor: "pointer" } },
    input: { attrs: { type: "text", placeholder: "请输入内容" }, style: { border: "1px solid #cbd5e1", borderRadius: "8px", padding: "0 12px", fontSize: "14px" } },
    textarea: { attrs: { placeholder: "请输入多行内容" }, style: { border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 12px", fontSize: "14px" } },
    select: { html: "<option>选项一</option><option>选项二</option>", style: { border: "1px solid #cbd5e1", borderRadius: "8px", padding: "0 10px", fontSize: "14px" } },
    img: { attrs: { src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='300' height='200'><rect width='300' height='200' fill='#e2e8f0'/><text x='150' y='105' text-anchor='middle' fill='#64748b' font-size='16' font-family='sans-serif'>图片占位</text></svg>"), alt: "图片" }, style: { objectFit: "cover", borderRadius: "8px" } },
    hr: { style: { border: "none", borderTop: "1px solid #cbd5e1" } },
    ul: { html: "<li>列表项一</li><li>列表项二</li><li>列表项三</li>", style: { paddingLeft: "24px", margin: "0", fontSize: "14px", color: "#334155", lineHeight: "1.9" } },
    table: { html: "<thead><tr><th style='padding:10px;border-bottom:1px solid #e2e8f0'>列一</th><th style='padding:10px;border-bottom:1px solid #e2e8f0'>列二</th></tr></thead><tbody><tr><td style='padding:10px;border-bottom:1px solid #f1f5f9'>数据一</td><td style='padding:10px;border-bottom:1px solid #f1f5f9'>数据二</td></tr></tbody>", style: { borderCollapse: "collapse", fontSize: "14px", background: "#ffffff" } },
    label: { text: "表单标签", style: { fontSize: "13px", color: "#334155", lineHeight: "26px" } },
    pre: { html: "<code>// 双击可编辑文本内容</code>", style: { background: "#0f172a", color: "#e2e8f0", borderRadius: "8px", padding: "14px", fontSize: "13px", margin: "0", overflow: "auto" } },
    progress: { attrs: { value: "60", max: "100" }, style: { width: "100%" } },
    video: { attrs: { controls: "controls" }, style: { background: "#0f172a", borderRadius: "8px" } },
    audio: { attrs: { controls: "controls" }, style: {} }
  };

  function createNode(tag, x, y, id) {
    const t = String(tag || "div").toLowerCase();
    const def = DEFAULTS[t] || {};
    const item = grouped.flatMap((g) => g.items).find((it) => it[0] === t);
    const w = item ? item[2] : 180;
    const h = item ? item[3] : 36;
    return {
      id: id || "el-" + Math.random().toString(36).slice(2, 9),
      tag: t,
      label: item ? item[1] : t,
      text: def.text !== undefined ? def.text : "",
      html: def.html || "",
      i18nKey: "",
      attrs: Object.assign({}, def.attrs || {}),
      style: Object.assign({}, def.style || {}),
      x: Math.round(x || 0),
      y: Math.round(y || 0),
      w: w,
      h: h,
      children: []
    };
  }

  global.FKElements = { groups: grouped, defaults: DEFAULTS, voidTags: VOID_TAGS, containerTags: CONTAINER_TAGS, createNode: createNode };
})(window);
