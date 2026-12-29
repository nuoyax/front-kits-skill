/* Front Kits Low-Code Studio - flat line icon set (24x24, stroke 1.7) */
(function (global) {
  "use strict";

  const UI = {
    // toolbar / dock
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    layers: '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/><path d="m3 17 9 5 9-5"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M9 10h12"/>',
    sliders: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="10" cy="17" r="2" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    frame: '<path d="M6 3v18M18 3v18M3 6h18M3 18h18"/>',
    panelLeft: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
    panelRight: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    eye: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.6"/>',
    code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>',
    json: '<path d="M8 4c-2 0-2 2-2 4s0 4-2 4c2 0 2 2 2 4s0 4 2 4"/><path d="M16 4c2 0 2 2 2 4s0 4 2 4c-2 0-2 2-2 4s0 4-2 4"/>',
    download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3"/>',
    save: '<path d="M4 4h13l3 3v13H4V4Z"/><path d="M8 4v5h8V4M8 20v-6h8v6"/>',
    undo: '<path d="M9 7 4 12l5 5"/><path d="M4 12h9a5 5 0 0 1 0 10"/>',
    redo: '<path d="m15 7 5 5-5 5"/><path d="M20 12h-9a5 5 0 0 0 0 10"/>',
    play: '<path d="m8 5 11 7-11 7V5Z"/>',
    spark: '<path d="M11 3l1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9L11 3Z"/><path d="M18.5 14.5l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7.7-1.9Z"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2.4" fill="currentColor" stroke="none"/>',
    send: '<path d="M21 3 10.6 13.4"/><path d="M21 3l-6.4 18-4.1-7.6L3 9.4 21 3Z"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronLeft: '<path d="m15 6-6 6 6 6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    up: '<path d="m6 14 6-6 6 6"/>',
    down: '<path d="m6 10 6 6 6-6"/>',
    bringFront: '<path d="M4 15h9M4 19h9"/><path d="M17 3v13m0-13-3.5 3.5M17 3l3.5 3.5"/><path d="M14 12h6v5h-6z"/>',
    sendBack: '<path d="M4 5h9M4 9h9"/><path d="M17 21V8m0 13-3.5-3.5M17 21l3.5-3.5"/><path d="M14 7h6v5h-6z"/>',
    forward: '<path d="m6 13 6-6 6 6"/><path d="M4 19h16"/>',
    backward: '<path d="m6 11 6 6 6-6"/><path d="M4 5h16"/>',
    outdent: '<path d="M10 6H4v12h6"/><path d="m13 9 3 3-3 3M4 12h13"/>',
    indent: '<path d="M20 6h-6v12h6"/><path d="m11 9-3 3 3 3M4 12h13"/>',
    magnet: '<path d="M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4H5Z"/><path d="M5 8h4M15 8h4"/>',
    gridDot: '<circle cx="6" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="18" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="6" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="6" cy="18" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="18" r="1" fill="currentColor" stroke="none"/><circle cx="18" cy="18" r="1" fill="currentColor" stroke="none"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1" fill="currentColor" stroke="none"/>',
    pin: '<path d="M9 3h6l-1 6 4 3v2H6v-2l4-3-1-6Z"/><path d="M12 14v7"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    collapse: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    more: '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
    terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
    keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M6 14h.01M10 14h.01M14 14h.01M18 14h.01M8 17h8"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9" r="1.5"/><path d="m4 17 5-5 3.5 3.5L16 12l4 5"/>',

    // component wireframe icons (WYSIWYG-ish)
    box: '<rect x="3" y="4" width="18" height="16" rx="2" stroke-dasharray="3 2"/>',
    section: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M6 13h8M6 16h5"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="6" y="7" width="5" height="5" rx="1"/><path d="M13 8h5M13 11h3M6 16h12"/>',
    topbar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M6 6.5h4" stroke-width="2.4"/>',
    bottombar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15h18"/><path d="M6 17.5h4" stroke-width="2.4"/>',
    nav: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><path d="M6 6.5h2M11 6.5h2M16 6.5h2"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/><path d="M5.5 8h1M5.5 11h1M5.5 14h1M12 9h6M12 13h5"/>',
    main: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M6 9h12M6 13h9M6 16h11"/>',
    accordion: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M6 9h9m0 0-2-2m2 2-2 2M6 14h12"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    modal: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M16 3v4M2 9h20"/><path d="M6 13h8M6 16h5"/>',
    figure: '<rect x="3" y="3" width="18" height="14" rx="2"/><circle cx="9" cy="8" r="1.5"/><path d="m4 15 5-4 4 3 3-2 4 3"/><path d="M7 20h10"/>',
    caption: '<path d="M4 6h16M4 11h12M4 16h8"/>',
    headingGroup: '<path d="M5 6v8M11 6v8M5 10h6M15 7h5M15 12h4"/>',
    pinMap: '<path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.5"/>',
    form: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M6 8h5M13 8h5M6 13h12M6 17h6"/><path d="M15 16h4"/>',
    fieldset: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M7 6h4M6 12h12M6 16h8"/>',
    tag: '<path d="M3 12V5a2 2 0 0 1 2-2h7l9 9-9 9-9-9Z"/><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/>',

    h: '<path d="M4 5v14M12 5v14M4 12h8"/><text x="15" y="19" font-size="8" stroke="none" fill="currentColor" font-family="sans-serif" font-weight="700">1</text>',
    h2: '<path d="M4 5v14M12 5v14M4 12h8"/><text x="15" y="19" font-size="8" stroke="none" fill="currentColor" font-family="sans-serif" font-weight="700">2</text>',
    h3: '<path d="M4 5v14M12 5v14M4 12h8"/><text x="15" y="19" font-size="8" stroke="none" fill="currentColor" font-family="sans-serif" font-weight="700">3</text>',
    h4: '<path d="M4 5v14M12 5v14M4 12h8"/><text x="15" y="19" font-size="8" stroke="none" fill="currentColor" font-family="sans-serif" font-weight="700">4</text>',
    h5: '<path d="M4 5v14M12 5v14M4 12h8"/><text x="15" y="19" font-size="8" stroke="none" fill="currentColor" font-family="sans-serif" font-weight="700">5</text>',
    h6: '<path d="M4 5v14M12 5v14M4 12h8"/><text x="15" y="19" font-size="8" stroke="none" fill="currentColor" font-family="sans-serif" font-weight="700">6</text>',
    paragraph: '<path d="M4 6h16M4 10h16M4 14h16M4 18h9"/>',
    inlineText: '<path d="M4 9h11M4 15h16M15 9h5"/>',
    bold: '<path d="M7 5h6a4 4 0 0 1 0 8H7V5Zm0 8h7a4 4 0 0 1 0 8H7v-8Z"/>',
    italic: '<path d="M14 5h6M4 19h6M14 5 10 19"/>',
    underline: '<path d="M6 4v7a6 6 0 0 0 12 0V4M4 20h16"/>',
    strike: '<path d="M4 12h16M8 7a4 4 0 0 1 8 0M8 17a4 4 0 0 0 8 0"/>',
    smallText: '<path d="M5 7h12M5 12h9M9 18h9"/>',
    highlight: '<path d="m12 3 2 4 4 .6-3 3 .7 4.4L12 13.5 8.3 15l.7-4.4-3-3L10 7l2-4ZM4 20h16"/>',
    sub: '<path d="M4 7h9M4 12h7"/><text x="13" y="20" font-size="8" stroke="none" fill="currentColor" font-family="sans-serif" font-weight="700">x</text>',
    sup: '<text x="13" y="9" font-size="8" stroke="none" fill="currentColor" font-family="sans-serif" font-weight="700">x</text><path d="M4 12h9M4 17h11"/>',
    quote: '<path d="M9 7H5a2 2 0 0 0-2 2v3h5v-5Zm10 0h-4a2 2 0 0 0-2 2v3h5v-5ZM9 17H5v3h4v-3Zm10 0h-4v3h4v-3Z"/>',
    pre: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h4l-2 3 2 3H7M14 15h4"/>',
    keyboardKey: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h.01M11 10h.01M15 10h.01M8 14h8"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    return: '<path d="M19 6v6a3 3 0 0 1-3 3H6m0 0 3-3m-3 3 3 3"/>',
    divider: '<path d="M3 12h18M3 8v8M21 8v8"/>',

    textField: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 12h.5M7 10v4"/>',
    textarea: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h10M7 17h5"/>',
    button: '<rect x="3" y="7" width="18" height="10" rx="4"/><path d="M9 12h6"/>',
    select: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M7 10h6M16 10l2 2 2-2"/>',
    option: '<path d="M4 7h16M4 12h16M4 17h10"/><path d="m16 16 2 2 3-3"/>',
    progress: '<rect x="3" y="9" width="18" height="6" rx="3"/><path d="M3 12h11" stroke-width="3"/>',
    meter: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 16 4-5"/>',
    output: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="m9 10-2 2 2 2M15 10l2 2-2 2"/>',

    picture: '<rect x="3" y="4" width="18" height="16" rx="2"/><rect x="6" y="7" width="12" height="10" rx="1"/><path d="m7 15 3-3 2 2 2-2 3 3"/>',
    mediaSource: '<path d="M5 4h9l5 5v11H5V4Z"/><path d="M14 4v5h5M8 14h8M8 17h5"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3V9Z"/>',
    audio: '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
    canvas: '<path d="M12 3a9 9 0 1 0 0 18h2a3 3 0 0 0 0-6h-1a2 2 0 0 1 0-4h6"/><circle cx="7.5" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="10" cy="7" r="1" fill="currentColor" stroke="none"/>',
    vector: '<path d="M5 19C5 10 19 14 19 5"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="5" r="2"/><path d="M9 5h3M12 3v4"/>',
    browser: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/><circle cx="6" cy="6.5" r=".8" fill="currentColor" stroke="none"/><circle cx="9" cy="6.5" r=".8" fill="currentColor" stroke="none"/>',
    plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v4"/>',
    objectBox: '<path d="m12 3 9 5v8l-9 5-9-5V8l9-5Z"/><path d="m3 8 9 5 9-5M12 13v8"/>',

    bullets: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
    numbers: '<path d="M9 6h12M9 12h12M9 18h12"/><text x="3" y="8" font-size="7" stroke="none" fill="currentColor" font-family="sans-serif">1</text><text x="3" y="14" font-size="7" stroke="none" fill="currentColor" font-family="sans-serif">2</text><text x="3" y="20" font-size="7" stroke="none" fill="currentColor" font-family="sans-serif">3</text>',
    listItem: '<circle cx="5" cy="12" r="1.5"/><path d="M9 12h11"/>',
    defList: '<path d="M4 7h6M12 7h8M7 13h13M7 18h10"/>',
    table: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/>',
    thead: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M9 4v16M15 4v16"/><path d="M3 6h18" stroke-width="2.6"/>',
    tbody: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/>',
    tfoot: '<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M3 9h18M3 14h18M9 4v16M15 4v16"/><path d="M3 18h18" stroke-width="2.6"/>',
    row: '<rect x="3" y="7" width="18" height="10" rx="1.5"/><path d="M9 7v10M15 7v10"/>',
    th: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 9h16" stroke-width="2.4"/><path d="M12 9v10"/>',
    td: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 9h16M12 5v14"/>',
    col: '<rect x="8" y="3" width="8" height="18" rx="1.5"/><path d="M8 8h8M8 16h8"/>',

    link: '<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1-1"/>',
    meta: '<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h5"/>',
    script: '<path d="m8 7-4 5 4 5M16 7l4 5-4 5M13.5 4l-3 16"/>',
    styleCss: '<path d="M8 4c-2 0-2 3-2 6s-1 4-3 4c2 0 2 2 2 4s0 4 2 4"/><path d="M16 4c2 0 2 3 2 6s1 4 3 4c-2 0-2 2-2 4s0 4-2 4"/>',
    template: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 8h18M9 8v13"/>',
    anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v13M8 11h8M5 15a7 7 0 0 0 14 0"/>',

    generic: '<path d="m8 7-4 5 4 5M16 7l4 5-4 5M13.5 4l-3 16"/>'
  };

  // Semantic tag -> icon name mapping for all supported HTML elements
  const TAG_ICON = {
    div: "box", section: "section", article: "card", header: "topbar", footer: "bottombar",
    nav: "nav", aside: "sidebar", main: "main", details: "accordion", summary: "chevron",
    dialog: "modal", figure: "figure", figcaption: "caption", hgroup: "headingGroup",
    address: "pinMap", form: "form", fieldset: "fieldset", legend: "tag",
    h1: "h", h2: "h2", h3: "h3", h4: "h4", h5: "h5", h6: "h6",
    p: "paragraph", span: "inlineText", strong: "bold", b: "bold", em: "italic", i: "italic",
    u: "underline", s: "strike", del: "strike", ins: "underline", small: "smallText",
    mark: "highlight", sub: "sub", sup: "sup", blockquote: "quote", q: "quote",
    cite: "quote", pre: "pre", code: "code", kbd: "keyboardKey", samp: "terminal",
    abbr: "smallText", time: "clock", br: "return", hr: "divider", wbr: "return",
    input: "textField", textarea: "textarea", button: "button", select: "select",
    option: "option", optgroup: "option", label: "tag", progress: "progress",
    meter: "meter", datalist: "option", output: "output",
    img: "image", picture: "picture", source: "mediaSource", video: "video",
    audio: "audio", canvas: "canvas", svg: "vector", iframe: "browser",
    embed: "plug", object: "objectBox", param: "plug", track: "audio", map: "pinMap", area: "pinMap",
    ul: "bullets", menu: "bullets", ol: "numbers", li: "listItem",
    dl: "defList", dt: "inlineText", dd: "paragraph",
    table: "table", thead: "thead", tbody: "tbody", tfoot: "tfoot",
    tr: "row", th: "th", td: "td", caption: "caption", colgroup: "col", col: "col",
    a: "link", link: "link", meta: "meta", script: "script", style: "styleCss",
    template: "template", base: "anchor", title: "caption", head: "meta", html: "code", body: "main",
    data: "output", dfn: "smallText", bdi: "inlineText", bdo: "inlineText",
    ruby: "smallText", rt: "smallText", rp: "smallText", slot: "template",
    search: "search", noscript: "close", noframes: "close", big: "smallText"
  };

  function svg(name, size) {
    const px = size || 18;
    const body = UI[name] || UI.generic;
    return '<svg class="ico" width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      body + "</svg>";
  }

  function forTag(tag) {
    return TAG_ICON[String(tag || "").toLowerCase()] || "generic";
  }

  global.FKIcons = { svg: svg, forTag: forTag, names: Object.keys(UI) };
})(window);
