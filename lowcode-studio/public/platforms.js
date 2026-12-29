/* ZBQ_AI Low-Code Studio - platform / language registry & per-platform component palettes
 *
 * 扩展新平台只需两步：
 *   1) 在 PLATFORMS 里加一条 { key, label, category, status, exportLang?, palette }
 *   2) palette 里按组列出组件 [tag, label, w, h, component?, style?]
 *      - tag：画布上实际渲染的 HTML 标签（用于预览与导出）
 *      - component：该语言/框架里的组件名（画布节点会记录 node.component，面板角标展示）
 *      - style：拖入时附带的预设样式（可选）
 */
(function (global) {
  "use strict";

  const E = global.FKElements || { groups: [] };

  /* ---------- 预设样式（让框架组件拖入画布后就有合理外观） ---------- */
  const S = {
    btn: { background: "#2563eb", color: "#ffffff", border: "none", borderRadius: "8px", fontSize: "14px", fontWeight: "600", cursor: "pointer" },
    btnGhost: { background: "#ffffff", color: "#1f2329", border: "1px solid #d0d5dd", borderRadius: "8px", fontSize: "14px", fontWeight: "600", cursor: "pointer" },
    card: { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px", padding: "16px", boxShadow: "0 1px 3px rgba(15,23,42,.08)" },
    input: { border: "1px solid #cbd5e1", borderRadius: "8px", padding: "0 12px", fontSize: "14px", background: "#ffffff" },
    textarea: { border: "1px solid #cbd5e1", borderRadius: "8px", padding: "10px 12px", fontSize: "14px", background: "#ffffff" },
    badge: { background: "#eef2ff", color: "#4338ca", borderRadius: "999px", fontSize: "12px", fontWeight: "600", padding: "0 10px", display: "inline-flex", alignItems: "center", justifyContent: "center" },
    alert: { background: "#fef3c7", color: "#92400e", border: "1px solid #fde68a", borderRadius: "8px", padding: "10px 14px", fontSize: "13px" },
    modal: { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "14px", boxShadow: "0 18px 40px rgba(15,23,42,.18)" },
    nav: { background: "#ffffff", borderBottom: "1px solid #e2e8f0", borderRadius: "0" },
    hero: { background: "linear-gradient(135deg,#eef2ff,#f8fafc)", borderRadius: "16px", padding: "32px" },
    footer: { background: "#0f172a", color: "#94a3b8", borderRadius: "12px", fontSize: "13px" },
    avatar: { background: "#e0e7ff", border: "2px solid #ffffff", borderRadius: "999px", display: "flex", alignItems: "center", justifyContent: "center", color: "#4338ca", fontSize: "14px", fontWeight: "700" },
    switch: { background: "#2563eb", borderRadius: "999px" },
    tabs: { background: "#f1f5f9", borderRadius: "10px", padding: "4px 8px", fontSize: "13px", color: "#334155" },
    table: { borderCollapse: "collapse", fontSize: "13px", background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "8px" },
    skeleton: { background: "linear-gradient(90deg,#eef2f7,#e2e8f0,#eef2f7)", borderRadius: "8px" },
    divider: { border: "none", borderTop: "1px solid #e2e8f0" }
  };

  /* ---------- Web 原生：直接复用 elements.js 的完整 HTML 元素表 ---------- */
  function htmlPalette() {
    return (E.groups || []).map((g) => ({
      name: g.name,
      rows: g.items.map((it) => [it[0], it[1], it[2], it[3]])
    }));
  }

  const NATIVE_GROUPS = [
    { name: "基础元素", rows: [
      ["h1", "标题", 600, 52], ["h2", "副标题", 520, 42], ["p", "段落", 480, 64],
      ["span", "文本", 160, 28], ["a", "链接", 120, 28], ["img", "图片", 300, 200],
      ["ul", "列表", 300, 110], ["table", "表格", 480, 180], ["hr", "分割线", 600, 12]
    ] },
    { name: "表单控件", rows: [
      ["label", "表单标签", 120, 26], ["input", "输入框", 260, 42, null, S.input],
      ["textarea", "多行文本", 320, 96, null, S.textarea], ["select", "下拉选择", 220, 42, null, S.input],
      ["progress", "进度条", 220, 18], ["form", "表单", 420, 260], ["fieldset", "表单分组", 380, 160]
    ] }
  ];

  /* 框架组件组：Vue / React / Svelte 共用同一套语义组件，仅组件名前缀不同 */
  function componentRows(prefix) {
    const p = prefix || "";
    const name = (n) => (p ? p + n : n);
    return [
      ["button", "主按钮", 140, 42, name("Button"), S.btn],
      ["button", "次按钮", 140, 42, name("Button"), S.btnGhost],
      ["div", "卡片", 320, 180, name("Card"), S.card],
      ["input", "输入框", 260, 42, name("Input"), S.input],
      ["textarea", "文本域", 320, 96, name("Textarea"), S.textarea],
      ["select", "下拉选择", 220, 42, name("Select"), S.input],
      ["dialog", "对话框", 400, 220, name("Modal"), S.modal],
      ["div", "标签页", 360, 44, name("Tabs"), S.tabs],
      ["table", "表格", 480, 180, name("Table"), S.table],
      ["span", "徽标", 86, 28, name("Badge"), S.badge],
      ["div", "提示条", 360, 44, name("Alert"), S.alert],
      ["div", "头像", 56, 56, name("Avatar"), S.avatar],
      ["div", "开关", 52, 28, name("Switch"), S.switch],
      ["div", "骨架屏", 280, 16, name("Skeleton"), S.skeleton]
    ];
  }

  // Framework palettes = framework components first, then the full native HTML element library
  // (Vue / React / TSX / Svelte templates can always use plain HTML tags like div, p, input...).
  function frameworkPalette(prefix, frameworkLabel) {
    return [{ name: frameworkLabel + " 组件", rows: componentRows(prefix) }].concat(htmlPalette());
  }

  const TAILWIND_PALETTE = [
    { name: "布局工具", rows: [
      ["div", "Container 容器", 960, 140, "container", { maxWidth: "960px", margin: "0 auto", padding: "16px" }],
      ["div", "Flex 行布局", 480, 120, "flex", { display: "flex", gap: "16px", alignItems: "center" }],
      ["div", "Grid 网格", 480, 200, "grid", { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "16px" }],
      ["div", "Stack 纵向堆叠", 320, 220, "stack", { display: "flex", flexDirection: "column", gap: "12px" }],
      ["section", "Section 区块", 960, 240, "section", { padding: "24px" }]
    ] },
    { name: "Tailwind 组件", rows: [
      ["nav", "Navbar 导航栏", 960, 64, "navbar", S.nav],
      ["section", "Hero 首屏", 960, 280, "hero", S.hero],
      ["div", "Card 卡片", 320, 180, "card", S.card],
      ["button", "btn-primary", 140, 42, "btn-primary", S.btn],
      ["button", "btn-secondary", 140, 42, "btn-secondary", S.btnGhost],
      ["input", "Input 输入框", 260, 42, "input", S.input],
      ["span", "Badge 徽标", 86, 28, "badge", S.badge],
      ["div", "Alert 提示条", 360, 44, "alert", S.alert],
      ["div", "Pricing 价格卡", 280, 320, "pricing", S.card],
      ["div", "Avatar 头像", 56, 56, "avatar", Object.assign({ borderRadius: "999px" }, S.avatar)],
      ["div", "Skeleton 骨架屏", 280, 16, "skeleton", S.skeleton],
      ["footer", "Footer 页脚", 960, 72, "footer", S.footer]
    ] },
  ];

  const RN_PALETTE = [
    { name: "React Native 核心", rows: [
      ["div", "View 视图", 320, 160, "View", { background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "12px" }],
      ["span", "Text 文本", 160, 28, "Text", { fontSize: "15px", color: "#0f172a" }],
      ["img", "Image 图片", 300, 200, "Image", S.img],
      ["div", "ScrollView 滚动容器", 320, 280, "ScrollView", { background: "#f8fafc", borderRadius: "12px" }],
      ["div", "FlatList 列表", 320, 300, "FlatList", S.card],
      ["div", "SafeAreaView 安全区", 320, 240, "SafeAreaView", { background: "#ffffff", borderRadius: "12px" }]
    ] },
    { name: "交互组件", rows: [
      ["button", "Pressable 按压区", 140, 42, "Pressable", S.btn],
      ["button", "Button 按钮", 140, 42, "Button", S.btn],
      ["input", "TextInput 输入框", 260, 42, "TextInput", S.input],
      ["div", "Switch 开关", 52, 28, "Switch", S.switch],
      ["div", "Modal 弹层", 320, 220, "Modal", S.modal]
    ] },
    { name: "布局与展示", rows: [
      ["div", "Row 横向布局", 320, 120, "Row", { display: "flex", gap: "12px" }],
      ["div", "Card 卡片", 300, 160, "Card", S.card],
      ["span", "Badge 徽标", 86, 28, "Badge", S.badge],
      ["img", "Avatar 头像", 56, 56, "Avatar", Object.assign({ borderRadius: "999px" }, S.avatar)]
    ] }
  ];

  const ANDROID_PALETTE = [
    { name: "Compose 布局", rows: [
      ["div", "Column 纵向布局", 320, 220, "Column", { display: "flex", flexDirection: "column", gap: "12px" }],
      ["div", "Row 横向布局", 320, 120, "Row", { display: "flex", gap: "12px" }],
      ["div", "Box 层叠容器", 320, 160, "Box", { background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "12px" }],
      ["div", "Scaffold 页面骨架", 960, 480, "Scaffold", { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "16px" }],
      ["div", "LazyColumn 列表", 360, 320, "LazyColumn", S.card]
    ] },
    { name: "Material 组件", rows: [
      ["span", "Text 文本", 160, 28, "Text", { fontSize: "15px", color: "#0f172a" }],
      ["button", "Button 按钮", 140, 42, "Button", S.btn],
      ["button", "IconButton 图标按钮", 44, 44, "IconButton", S.btnGhost],
      ["img", "Image 图片", 300, 200, "Image", S.img],
      ["div", "Card 卡片", 300, 160, "Card", S.card],
      ["span", "Chip 标签", 96, 32, "Chip", S.badge],
      ["hr", "Divider 分割线", 600, 12, "Divider", S.divider]
    ] },
    { name: "输入与导航", rows: [
      ["input", "TextField 输入框", 260, 42, "TextField", S.input],
      ["div", "Switch 开关", 52, 28, "Switch", S.switch],
      ["div", "Checkbox 复选框", 24, 24, "Checkbox", { border: "2px solid #2563eb", borderRadius: "4px" }],
      ["div", "Slider 滑块", 240, 24, "Slider", { background: "#e2e8f0", borderRadius: "999px" }],
      ["div", "TopAppBar 顶栏", 960, 64, "TopAppBar", S.nav],
      ["div", "NavigationBar 底部导航", 960, 64, "NavigationBar", S.nav]
    ] }
  ];

  const IOS_PALETTE = [
    { name: "SwiftUI 布局", rows: [
      ["div", "VStack 纵向栈", 320, 220, "VStack", { display: "flex", flexDirection: "column", gap: "12px" }],
      ["div", "HStack 横向栈", 320, 100, "HStack", { display: "flex", gap: "12px", alignItems: "center" }],
      ["div", "ZStack 层叠", 320, 180, "ZStack", { background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "16px" }],
      ["div", "ScrollView 滚动视图", 320, 300, "ScrollView", { background: "#f8fafc", borderRadius: "16px" }],
      ["div", "List 列表", 360, 320, "List", S.card]
    ] },
    { name: "SwiftUI 组件", rows: [
      ["span", "Text 文本", 160, 28, "Text", { fontSize: "15px", color: "#0f172a" }],
      ["button", "Button 按钮", 140, 42, "Button", S.btn],
      ["img", "Image 图片", 300, 200, "Image", S.img],
      ["input", "TextField 输入框", 260, 42, "TextField", S.input],
      ["div", "Toggle 开关", 52, 28, "Toggle", S.switch],
      ["div", "Slider 滑块", 240, 24, "Slider", { background: "#e2e8f0", borderRadius: "999px" }],
      ["input", "Picker 选择器", 220, 42, "Picker", S.input]
    ] },
    { name: "导航与展示", rows: [
      ["div", "NavigationStack 导航栈", 960, 64, "NavigationStack", S.nav],
      ["div", "TabView 标签页", 960, 64, "TabView", S.nav],
      ["div", "Card 卡片", 300, 160, "Card", S.card],
      ["span", "Badge 徽标", 86, 28, "Badge", S.badge]
    ] }
  ];

  const MINIPROGRAM_PALETTE = [
    { name: "视图容器", rows: [
      ["div", "view 视图", 320, 160, "view", { background: "#f8fafc", border: "1px dashed #cbd5e1", borderRadius: "12px" }],
      ["div", "scroll-view 可滚动视图", 320, 280, "scroll-view", { background: "#f8fafc", borderRadius: "12px" }],
      ["div", "swiper 轮播图", 360, 180, "swiper", { background: "#e2e8f0", borderRadius: "12px" }],
      ["a", "navigator 导航链接", 140, 32, "navigator", { fontSize: "14px", color: "#2563eb", textDecoration: "none" }],
      ["div", "form 表单", 360, 240, "form", { background: "#ffffff", border: "1px solid #e2e8f0", borderRadius: "12px" }]
    ] },
    { name: "基础内容", rows: [
      ["span", "text 文本", 160, 28, "text", { fontSize: "14px", color: "#0f172a" }],
      ["img", "image 图片", 300, 200, "image", S.img],
      ["span", "icon 图标", 32, 32, "icon", { borderRadius: "8px", background: "#eef2ff" }],
      ["div", "rich-text 富文本", 360, 120, "rich-text", { fontSize: "14px", color: "#334155" }],
      ["progress", "progress 进度条", 240, 18, "progress"],
      ["button", "button 按钮", 140, 42, "button", S.btn]
    ] },
    { name: "表单与媒体", rows: [
      ["input", "input 输入框", 260, 42, "input", S.input],
      ["textarea", "textarea 文本域", 320, 96, "textarea", S.textarea],
      ["select", "picker 选择器", 220, 42, "picker", S.input],
      ["div", "switch 开关", 52, 28, "switch", S.switch],
      ["div", "checkbox 复选", 24, 24, "checkbox", { border: "2px solid #07c160", borderRadius: "4px" }],
      ["div", "radio 单选", 24, 24, "radio", { border: "2px solid #07c160", borderRadius: "999px" }],
      ["div", "slider 滑动条", 240, 24, "slider", { background: "#e2e8f0", borderRadius: "999px" }],
      ["video", "video 视频", 400, 240, "video", { background: "#0f172a", borderRadius: "12px" }]
    ] }
  ];

  /* ---------- 平台注册表 ---------- */
  const PLATFORMS = [
    {
      key: "html", label: "HTML / CSS", short: "HTML", category: "Web 页面",
      desc: "原生 HTML 元素 + CSS，导出 index.html / styles.css / script.js", exportLang: "html",
      status: "ready", color: "#e34f26", mark: "H5", palette: htmlPalette
    },
    {
      key: "vue", label: "Vue 3", short: "Vue", category: "Web 页面",
      desc: "Vue 3 单文件组件风格，组件名以 V 前缀区分", exportLang: "vue",
      status: "ready", color: "#42b883", mark: "V", palette: () => frameworkPalette("V", "Vue")
    },
    {
      key: "react", label: "React JSX", short: "React", category: "Web 页面",
      desc: "React 函数组件 + JSX", exportLang: "react",
      status: "ready", color: "#149eca", mark: "R", palette: () => frameworkPalette("", "React")
    },
    {
      key: "tsx", label: "React + TSX", short: "TSX", category: "Web 页面",
      desc: "React 组件 + TypeScript 类型声明", exportLang: "tsx",
      status: "ready", color: "#3178c6", mark: "TS", palette: () => frameworkPalette("", "React TSX")
    },
    {
      key: "svelte", label: "Svelte", short: "Svelte", category: "Web 页面",
      desc: "Svelte 组件 + 响应式声明", exportLang: "svelte",
      status: "ready", color: "#ff3e00", mark: "S", palette: () => frameworkPalette("", "Svelte")
    },
    {
      key: "tailwind", label: "Tailwind CSS", short: "Tailwind", category: "Web 页面",
      desc: "工具类优先的 Tailwind 区块与组件", exportLang: "tailwind",
      status: "ready", color: "#06b6d4", mark: "TW", palette: () => TAILWIND_PALETTE.concat(htmlPalette())
    },
    {
      key: "rn", label: "React Native", short: "RN", category: "跨端应用",
      desc: "React Native 原生组件（View / Text / FlatList…）", exportLang: null,
      status: "planned", color: "#61dafb", mark: "RN", palette: RN_PALETTE
    },
    {
      key: "android", label: "Android · Compose", short: "Android", category: "移动原生",
      desc: "Jetpack Compose 组件（Column / Text / LazyColumn…）", exportLang: null,
      status: "planned", color: "#3ddc84", mark: "A", palette: ANDROID_PALETTE
    },
    {
      key: "ios", label: "iOS · SwiftUI", short: "iOS", category: "移动原生",
      desc: "SwiftUI 视图（VStack / Text / NavigationStack…）", exportLang: null,
      status: "planned", color: "#8e8e93", mark: "i", palette: IOS_PALETTE
    },
    {
      key: "miniprogram", label: "微信小程序", short: "小程序", category: "小程序",
      desc: "WXML 组件（view / text / swiper / picker…）", exportLang: null,
      status: "planned", color: "#07c160", mark: "MP", palette: MINIPROGRAM_PALETTE
    }
  ];

  const BY_KEY = {};
  PLATFORMS.forEach((p) => { BY_KEY[p.key] = p; });

  function normItem(platformKey, row) {
    const tag = row[0], label = row[1], w = row[2] || 180, h = row[3] || 40;
    const component = row[4] || "";
    const style = row[5] ? Object.assign({}, row[5]) : null;
    let badge = "<" + tag + ">";
    if (component) {
      if (/^[A-Z]/.test(component)) badge = "<" + component + ">";
      else if (platformKey === "miniprogram") badge = "<" + component + ">";
      else badge = "." + component;
    }
    return { tag, label, w, h, component, style, badge };
  }

  function paletteFor(key) {
    const p = BY_KEY[key] || BY_KEY.html;
    const raw = typeof p.palette === "function" ? p.palette() : (p.palette || []);
    return raw.map((g) => ({
      name: g.name,
      items: g.rows.map((r) => normItem(p.key, r))
    }));
  }

  function groupsByCategory() {
    const order = [];
    const map = {};
    PLATFORMS.forEach((p) => {
      if (!map[p.category]) { map[p.category] = []; order.push(p.category); }
      map[p.category].push(p);
    });
    return order.map((name) => ({ name, items: map[name] }));
  }

  global.FKPlatforms = {
    list: PLATFORMS,
    get: (key) => BY_KEY[key] || BY_KEY.html,
    has: (key) => !!BY_KEY[key],
    exportLang: (key) => {
      const p = BY_KEY[key];
      return p && p.status === "ready" ? (p.exportLang || null) : null;
    },
    paletteFor: paletteFor,
    groupsByCategory: groupsByCategory,
    presets: S
  };
})(window);
