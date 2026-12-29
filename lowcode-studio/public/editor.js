/* Front Kits Low-Code Studio - visual editor core */
(function (global) {
  "use strict";

  const E = global.FKElements;
  const X = global.FKExporter;
  const I = global.FKIcons;
  const P = global.FKPlatforms;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const UI_KEY = "fk.ui.v1";
  function loadUiState() {
    try { return JSON.parse(localStorage.getItem(UI_KEY) || "{}") || {}; } catch (e) { return {}; }
  }
  const ui = Object.assign({
    leftOpen: true, rightOpen: true, leftPanel: "components",
    paletteView: "grid", collapsedGroups: [], collapsedAcc: [],
    leftW: 232, rightW: 288
  }, loadUiState());
  function saveUiState() {
    try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch (e) {}
  }

  function hydrateIcons(root) {
    $$((root ? root + " " : "") + "[data-icon]").forEach((el) => {
      if (el.dataset.iconDone) return;
      el.innerHTML = I.svg(el.dataset.icon, Number(el.dataset.size) || 18);
      el.dataset.iconDone = "1";
    });
  }

  function applyUiState() {
    const layout = $("#layout");
    layout.classList.toggle("left-closed", !ui.leftOpen);
    layout.classList.toggle("right-closed", !ui.rightOpen);
    document.documentElement.style.setProperty("--left-w", ui.leftW + "px");
    document.documentElement.style.setProperty("--right-w", ui.rightW + "px");
    $("#left-toggle").classList.toggle("active", ui.leftOpen);
    $("#right-toggle").classList.toggle("active", ui.rightOpen);
    $$("#dock .dock-btn[data-panel]").forEach((b) => b.classList.toggle("active", ui.leftOpen && b.dataset.panel === ui.leftPanel));
    ["ai", "components", "tree", "templates", "mcp"].forEach((k) => { $("#view-" + k).hidden = ui.leftPanel !== k; });
    const titles = { ai: "AI 生成", components: "组件", tree: "结构", templates: "模板", mcp: "MCP" };
    $("#side-title").textContent = titles[ui.leftPanel] || "";
    $("#palette").classList.toggle("list", ui.paletteView === "list");
    $("#view-grid").classList.toggle("active", ui.paletteView === "grid");
    $("#view-list").classList.toggle("active", ui.paletteView === "list");
  }

  const state = {
    doc: null,
    selectedId: null,
    hoverId: null,
    scale: 1,
    snapEnabled: true,
    gridEnabled: true,
    gridSize: 8,
    snapThreshold: 8,
    undo: [],
    redo: [],
    templates: {},
    catalog: [],
    projects: [],
    dirty: false
  };

  let drag = null;
  let longPress = null;

  /* ---------- helpers ---------- */
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function uid() { return "el-" + Math.random().toString(36).slice(2, 9); }
  function num(v, fallback) { const n = Number(v); return Number.isFinite(n) ? n : (fallback || 0); }

  function normalizeNode(n) {
    return {
      id: n.id || uid(),
      tag: String(n.tag || "div").toLowerCase(),
      label: n.label || n.tag || "div",
      component: n.component || "",
      text: n.text == null ? "" : String(n.text),
      html: n.html || "",
      i18nKey: n.i18nKey || "",
      attrs: Object.assign({}, n.attrs || {}),
      style: Object.assign({}, n.style || {}),
      x: num(n.x, 0),
      y: num(n.y, 0),
      w: num(n.w, 200),
      h: n.h === null || n.h === "auto" ? null : num(n.h, 40),
      children: (n.children || []).map(normalizeNode)
    };
  }

  function normalizeDoc(doc) {
    const d = clone(doc || {});
    d.schemaVersion = 1;
    d.key = d.key || "custom";
    d.name = d.name || "未命名页面";
    d.platform = P && P.has(d.platform) ? d.platform : "html";
    d.canvas = Object.assign({ width: 1200, height: 900, background: "#ffffff" }, d.canvas || {});
    d.i18n = d.i18n || {};
    d.nodes = (d.nodes || []).map(normalizeNode);
    return d;
  }

  function findNode(id, nodes, parent, offsetX, offsetY) {
    nodes = nodes || state.doc.nodes;
    parent = parent || null;
    offsetX = offsetX || 0;
    offsetY = offsetY || 0;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.id === id) return { node: n, parent: parent, siblings: nodes, index: i, offsetX: offsetX, offsetY: offsetY };
      if (n.children && n.children.length) {
        const hit = findNode(id, n.children, n, offsetX + n.x, offsetY + n.y);
        if (hit) return hit;
      }
    }
    return null;
  }

  function allNodes() {
    const out = [];
    function walk(nodes, depth, parent) {
      nodes.forEach((n) => { out.push({ node: n, depth: depth, parent: parent }); walk(n.children || [], depth + 1, n); });
    }
    walk(state.doc.nodes, 0, null);
    return out;
  }

  /* ---------- stacking order (z) & nesting hierarchy ---------- */
  function explicitZ(n) {
    const v = n && n.style ? Number(n.style.zIndex) : NaN;
    return Number.isFinite(v) ? v : null;
  }

  // Stable stacking order: explicit z-index wins, otherwise DOM order (later = on top)
  function sortedSiblings(nodes) {
    return (nodes || []).map((n, i) => ({ n, i, z: explicitZ(n) }))
      .sort((a, b) => ((a.z == null ? -Infinity : a.z) - (b.z == null ? -Infinity : b.z)) || (a.i - b.i))
      .map((x) => x.n);
  }

  // Keep explicit z-index values coherent with DOM stacking order after reordering
  function syncZOrder(siblings) {
    const anyExplicit = (siblings || []).some((s) => explicitZ(s) != null);
    if (!anyExplicit) return;
    siblings.forEach((s, i) => {
      s.style = s.style || {};
      s.style.zIndex = String(i + 1);
    });
  }

  function depthOf(id) {
    const hit = allNodes().find((x) => x.node.id === id);
    return hit ? hit.depth : 0;
  }

  // Ancestor chain (root → parent) of a node with absolute canvas coordinates
  function nodeChain(id, nodes, ox, oy, chain) {
    if (!id) return null;
    nodes = nodes || state.doc.nodes;
    ox = ox || 0; oy = oy || 0; chain = chain || [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (n.id === id) return chain;
      if (n.children && n.children.length) {
        const next = chain.concat([{ node: n, absX: ox + n.x, absY: oy + n.y }]);
        const r = nodeChain(id, n.children, ox + n.x, oy + n.y, next);
        if (r) return r;
      }
    }
    return null;
  }

  function containerAtPoint(x, y, excludeIds) {
    function walk(nodes, ox, oy, container, depth) {
      const ordered = sortedSiblings(nodes);
      for (let i = ordered.length - 1; i >= 0; i--) {
        const n = ordered[i];
        if (excludeIds && excludeIds.has(n.id)) continue;
        const h = n.h == null ? 40 : n.h;
        if (n.x + ox <= x && x <= n.x + ox + n.w && n.y + oy <= y && y <= n.y + oy + h) {
          if (E.containerTags.has(n.tag) && !(n.html && n.html.length)) {
            const deeper = walk(n.children || [], ox + n.x, oy + n.y, n, depth + 1);
            if (deeper) return deeper;
            return { parent: n, offsetX: ox + n.x, offsetY: oy + n.y, depth: depth + 1 };
          }
          return { parent: container, offsetX: ox, offsetY: oy, depth: depth };
        }
      }
      return null;
    }
    return walk(state.doc.nodes, 0, 0, null, 0) || { parent: null, offsetX: 0, offsetY: 0, depth: 0 };
  }

  function pointerToCanvas(clientX, clientY) {
    const r = $("#canvas").getBoundingClientRect();
    return { x: (clientX - r.left) / state.scale, y: (clientY - r.top) / state.scale };
  }

  function isOverCanvas(clientX, clientY) {
    const r = $("#canvas").getBoundingClientRect();
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
  }

  function cssText(style) {
    return X.buildCss && Object.entries(style || {}).filter(([, v]) => v !== "" && v != null)
      .map(([k, v]) => k.replace(/([A-Z])/g, (m) => "-" + m.toLowerCase()) + ":" + v).join(";");
  }

  /* ---------- guides, context-aware smart snapping & elastic settle ---------- */
  function showGuides(lines) {
    const layer = $("#guides");
    layer.innerHTML = "";
    layer.classList.remove("fade");
    (lines || []).forEach((g) => {
      const el = document.createElement("div");
      el.className = g.axis === "x" ? "guide guide-v" : "guide guide-h";
      if (g.axis === "x") el.style.left = g.pos + "px";
      else el.style.top = g.pos + "px";
      el.innerHTML = '<span class="guide-label">' + escHtml(g.label || Math.round(g.pos)) + "</span>";
      layer.appendChild(el);
    });
  }

  function fadeGuides() {
    const layer = $("#guides");
    const box = $("#preview-box");
    if (layer.childNodes.length) {
      layer.classList.add("fade");
      setTimeout(() => { if (layer.classList.contains("fade")) layer.innerHTML = ""; }, 360);
    }
    box.classList.add("fade");
    setTimeout(() => { box.style.display = "none"; box.classList.remove("fade"); }, 360);
  }

  function clearGuides() {
    const layer = $("#guides");
    layer.classList.remove("fade");
    layer.innerHTML = "";
    const box = $("#preview-box");
    box.classList.remove("fade");
    box.style.display = "none";
  }

  function showPreview(rect, offsetX, offsetY) {
    const box = $("#preview-box");
    box.classList.remove("fade");
    box.style.display = "block";
    box.style.left = (rect.x + offsetX) + "px";
    box.style.top = (rect.y + offsetY) + "px";
    box.style.width = rect.w + "px";
    box.style.height = (rect.h == null ? 40 : rect.h) + "px";
  }

  function elasticSnap(el, fromX, fromY, toX, toY) {
    if (!el || (Math.abs(fromX - toX) < 1 && Math.abs(fromY - toY) < 1)) return;
    const t0 = performance.now(), dur = 280;
    const ease = (t) => { const c = 1.25, c3 = c + 1; return 1 + c3 * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
    function frame(now) {
      if (!el.isConnected) return;
      const t = Math.min(1, (now - t0) / dur);
      const k = ease(t);
      el.style.left = (fromX + (toX - fromX) * k) + "px";
      el.style.top = (fromY + (toY - fromY) * k) + "px";
      if (t < 1) requestAnimationFrame(frame);
      else { el.style.left = toX + "px"; el.style.top = toY + "px"; }
    }
    requestAnimationFrame(frame);
  }

  function median(nums) {
    if (!nums.length) return 0;
    const a = nums.slice().sort((x, y) => x - y);
    return a[Math.floor(a.length / 2)];
  }

  // Context-aware layout snapping: alignment anchors + inferred neighbor spacing + overlap avoidance.
  function computeSnap(rect, siblings, cw, ch, offsetX, offsetY) {
    const rh = rect.h == null ? 40 : rect.h;
    const out = {
      x: rect.x, y: rect.y, previewX: rect.x, previewY: rect.y,
      w: rect.w, h: rect.h, guides: [], snappedX: false, snappedY: false, reason: ""
    };
    if (!state.snapEnabled) {
      out.previewX = out.x; out.previewY = out.y;
      return out;
    }
    const list = siblings || [];
    const strong = state.snapThreshold || 8;
    const weak = Math.max(28, strong * 3);
    const pad = 24;

    // Infer the prevailing gap from existing neighbor pairs in the local layout.
    const gaps = [];
    for (let i = 0; i < list.length; i++) {
      const a = list[i], ah = a.h == null ? 40 : a.h;
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const b = list[j], bh = b.h == null ? 40 : b.h;
        if (a.x + a.w <= b.x && Math.min(a.y + ah, b.y + bh) - Math.max(a.y, b.y) > 8)
          gaps.push(b.x - a.x - a.w);
        if (a.y + ah <= b.y && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 8)
          gaps.push(b.y - a.y - ah);
      }
    }
    const gapVals = gaps.filter((g) => g > 4 && g < 96);
    const gap = Math.max(12, Math.min(40, Math.round(median(gapVals)) || 20));

    const xs = [], ys = [];
    const addX = (v, label, guidePos, isWeak) => xs.push({ v, label, guide: guidePos == null ? v : guidePos, weak: !!isWeak });
    const addY = (v, label, guidePos, isWeak) => ys.push({ v, label, guide: guidePos == null ? v : guidePos, weak: !!isWeak });

    // Canvas anchors + safe margin
    addX(0, "画布左", 0); addX(cw / 2 - rect.w / 2, "画布水平居中", cw / 2); addX(cw - rect.w, "画布右", cw);
    addY(0, "画布顶", 0); addY(ch / 2 - rh / 2, "画布垂直居中", ch / 2); addY(ch - rh, "画布底", ch);
    addX(pad, "边距 " + pad, pad, true); addX(cw - rect.w - pad, "边距 " + pad, cw - pad, true);
    addY(pad, "边距 " + pad, pad, true); addY(ch - rh - pad, "边距 " + pad, ch - pad, true);

    list.forEach((s) => {
      const sh = s.h == null ? 40 : s.h;
      // Alignment with neighbor edges / centers
      addX(s.x, "<" + s.tag + "> 左对齐", s.x);
      addX(s.x + s.w / 2 - rect.w / 2, "<" + s.tag + "> 水平居中", s.x + s.w / 2);
      addX(s.x + s.w - rect.w, "<" + s.tag + "> 右对齐", s.x + s.w);
      addY(s.y, "<" + s.tag + "> 顶对齐", s.y);
      addY(s.y + sh / 2 - rh / 2, "<" + s.tag + "> 垂直居中", s.y + sh / 2);
      addY(s.y + sh - rh, "<" + s.tag + "> 底对齐", s.y + sh);
      // Spacing inference from neighboring projections
      const vOverlap = Math.min(rect.y + rh, s.y + sh) - Math.max(rect.y, s.y);
      if (vOverlap > Math.min(rh, sh) * 0.35) {
        addX(s.x + s.w + gap, gap + "px 间距", s.x + s.w, true);
        addX(s.x - rect.w - gap, gap + "px 间距", s.x, true);
      }
      const hOverlap = Math.min(rect.x + rect.w, s.x + s.w) - Math.max(rect.x, s.x);
      if (hOverlap > Math.min(rect.w, s.w) * 0.35) {
        addY(s.y + sh + gap, gap + "px 间距", s.y + sh, true);
        addY(s.y - rh - gap, gap + "px 间距", s.y, true);
      }
    });

    // Best candidate per axis: exact alignment beats nearby spacing inference.
    let bestX = null, bestY = null;
    xs.forEach((a) => {
      const d = Math.abs(rect.x - a.v);
      if (d <= (a.weak ? weak : strong)) {
        const rank = (a.weak ? 1000 : 0) + d;
        if (!bestX || rank < bestX.rank) bestX = { d, rank, delta: a.v - rect.x, guide: a.guide, label: a.label };
      }
    });
    ys.forEach((a) => {
      const d = Math.abs(rect.y - a.v);
      if (d <= (a.weak ? weak : strong)) {
        const rank = (a.weak ? 1000 : 0) + d;
        if (!bestY || rank < bestY.rank) bestY = { d, rank, delta: a.v - rect.y, guide: a.guide, label: a.label };
      }
    });

    if (bestX) {
      out.x = Math.round(rect.x + bestX.delta);
      out.snappedX = true;
      out.guides.push({ axis: "x", pos: bestX.guide + offsetX, label: bestX.label });
      out.reason = bestX.label;
    }
    if (bestY) {
      out.y = Math.round(rect.y + bestY.delta);
      out.snappedY = true;
      out.guides.push({ axis: "y", pos: bestY.guide + offsetY, label: bestY.label });
      if (!out.reason) out.reason = bestY.label;
    }
    if (state.gridEnabled) {
      const g = state.gridSize;
      if (!out.snappedX) out.x = Math.round(rect.x / g) * g;
      if (!out.snappedY) out.y = Math.round(rect.y / g) * g;
    }
    out.x = Math.max(0, Math.min(out.x, Math.max(0, cw - 16)));
    out.y = Math.max(0, Math.min(out.y, Math.max(0, ch - 12)));

    // If no anchor matched and the component significantly overlaps a neighbor, nudge to the nearest non-overlapping edge.
    if (!out.snappedX && !out.snappedY && list.length) {
      const hit = list.find((s) => {
        const sh = s.h == null ? 40 : s.h;
        const ix = Math.min(out.x + rect.w, s.x + s.w) - Math.max(out.x, s.x);
        const iy = Math.min(out.y + rh, s.y + sh) - Math.max(out.y, s.y);
        return ix > 6 && iy > 6 && ix * iy > rect.w * rh * 0.25;
      });
      if (hit) {
        const sh = hit.h == null ? 40 : hit.h;
        const cands = [
          { x: hit.x + hit.w + gap, y: out.y, label: gap + "px 间距" },
          { x: hit.x - rect.w - gap, y: out.y, label: gap + "px 间距" },
          { x: out.x, y: hit.y + sh + gap, label: gap + "px 间距" },
          { x: out.x, y: hit.y - rh - gap, label: gap + "px 间距" }
        ].map((c) => Object.assign(c, { cost: Math.hypot(c.x - out.x, c.y - out.y) }))
          .filter((c) => c.x >= 0 && c.y >= 0 && c.x + rect.w <= cw && c.y + rh <= ch)
          .sort((a, b) => a.cost - b.cost);
        const chosen = cands[0];
        if (chosen && chosen.cost <= weak * 2) {
          const horizontal = chosen.x !== rect.x;
          out.x = Math.round(chosen.x);
          out.y = Math.round(chosen.y);
          out.reason = "自动避让 · " + chosen.label;
          out.guides.push({
            axis: horizontal ? "x" : "y",
            pos: (horizontal ? chosen.x > hit.x ? hit.x + hit.w : hit.x : chosen.y > hit.y ? hit.y + sh : hit.y) + offsetX,
            label: chosen.label
          });
        }
      }
    }

    // Live alignment: the dragged element locks onto the snapped anchor while moving,
    // so what you see during the drag is exactly where it lands on release.
    out.previewX = out.x;
    out.previewY = out.y;
    return out;
  }

  /* ---------- canvas rendering ---------- */
  function applyCanvasStyle() {
    const c = state.doc.canvas;
    const el = $("#canvas");
    el.style.width = c.width + "px";
    el.style.height = c.height + "px";
    el.style.background = c.background;
    $("#canvas-scaler").style.width = (c.width * state.scale) + "px";
    $("#canvas-scaler").style.height = (c.height * state.scale) + "px";
    el.style.transform = "scale(" + state.scale + ")";
    el.classList.toggle("show-grid", state.gridEnabled);
    el.style.setProperty("--grid-size", (state.gridSize * state.scale) + "px");
  }

  function makeNodeEl(n) {
    let el;
    try { el = document.createElement(n.tag); } catch (e) { el = document.createElement("div"); }
    el.setAttribute("data-fk-id", n.id);
    el.classList.add("fk-node");
    Object.entries(n.attrs || {}).forEach(([k, v]) => {
      if (v === false || v == null || k === "class" || k === "style") return;
      try { el.setAttribute(k, v === true ? k : String(v)); } catch (e) {}
    });
    if (n.attrs && n.attrs.class) n.attrs.class.split(/\s+/).filter(Boolean).forEach((c) => el.classList.add(c));
    el.style.left = n.x + "px";
    el.style.top = n.y + "px";
    el.style.width = n.w + "px";
    if (n.h != null) el.style.height = n.h + "px";
    const extra = cssText(n.style);
    if (extra) el.style.cssText += ";" + extra;
    el.style.left = n.x + "px";
    el.style.top = n.y + "px";
    el.style.width = n.w + "px";
    if (n.h != null) el.style.height = n.h + "px";

    if (n.html) el.innerHTML = n.html;
    else {
      if (E.voidTags.has(n.tag)) {
        if (n.text) el.setAttribute("value", n.text);
      } else if (n.text) {
        el.textContent = n.text;
      }
      (n.children || []).forEach((c) => el.appendChild(makeNodeEl(c)));
    }
    if (E.containerTags.has(n.tag)) el.classList.add("is-container");

    el.addEventListener("pointerdown", (ev) => onNodePointerDown(ev, n));
    el.addEventListener("dblclick", (ev) => onNodeDblClick(ev, n));
    return el;
  }

  // One source of truth for node state visuals: selected (solid blue), hovered (dashed blue),
  // ancestors of the selection (dashed amber overlay) — never inherited to descendants.
  function applySelectionClasses() {
    const sel = state.selectedId;
    const chain = sel ? (nodeChain(sel) || []) : [];
    const anc = new Set(chain.map((c) => c.node.id));
    $$(".fk-node").forEach((el) => {
      const id = el.getAttribute("data-fk-id");
      el.classList.toggle("is-selected", id === sel);
      el.classList.toggle("is-ancestor", anc.has(id));
      el.classList.toggle("is-hover", id === state.hoverId && id !== sel);
    });
  }

  function setHover(id) {
    if (state.hoverId === id) return;
    state.hoverId = id;
    applySelectionClasses();
  }

  function renderCanvas() {
    applyCanvasStyle();
    const layer = $("#nodes-layer");
    layer.innerHTML = "";
    sortedSiblings(state.doc.nodes).forEach((n) => layer.appendChild(makeNodeEl(n)));
    const empty = $("#canvas-empty");
    if (empty) empty.hidden = (state.doc.nodes || []).length > 0;
    applySelectionClasses();
    renderSelectionBox();
  }

  function renderAncestorBoxes(chain) {
    const layer = $("#ancestor-boxes");
    if (!layer) return;
    if (!chain || !chain.length) { layer.innerHTML = ""; return; }
    layer.innerHTML = chain.map((c) => {
      const n = c.node;
      const h = n.h == null ? 40 : n.h;
      const label = (n.w >= 52 && h >= 22)
        ? '<span class="anc-tag">&lt;' + escHtml(n.tag) + "&gt;</span>" : "";
      return '<div class="ancestor-box" style="left:' + c.absX + "px;top:" + c.absY +
        "px;width:" + n.w + "px;height:" + h + 'px">' + label + "</div>";
    }).join("");
  }

  function renderLayerBar(n, hit) {
    const bar = $("#layer-bar");
    if (!bar) return;
    if (!n) { bar.hidden = true; return; }
    const rank = hit.index + 1;
    const total = hit.siblings.length;
    const depth = depthOf(n.id);
    const chain = nodeChain(n.id) || [];
    const shown = chain.slice(-2);
    let path = '<span class="lb-path" data-tip="当前选中 &lt;' + escHtml(n.tag) + "&gt;" +
      (chain.length ? "，点击琥珀色父级标签可切换到父容器" : "") + '">';
    if (chain.length > shown.length) path += '<span class="lb-more">…</span><span class="lb-sep">/</span>';
    shown.forEach((c) => {
      const pn = c.node;
      path += '<button type="button" class="lb-crumb" data-pick-id="' + pn.id + '" data-tip="选中父级 &lt;' +
        escHtml(pn.tag) + "&gt; (L" + depthOf(pn.id) + ')">' + escHtml(pn.tag.slice(0, 12)) +
        '</button><span class="lb-sep">/</span>';
    });
    path += '<span class="lb-here" data-icon="' + I.forTag(n.tag) + '" data-size="12"></span><b class="lb-cur">' +
      escHtml(n.tag) + "</b></span>";
    const btn = (act, ico, tip, disabled) =>
      '<button type="button" class="icon-btn" data-layer-act="' + act + '" data-icon="' + ico +
      '" data-tip="' + tip + '"' + (disabled ? " disabled" : "") + "></button>";
    bar.innerHTML = path +
      btn("back", "sendBack", "置底 (Shift+[)", rank === 1) +
      btn("backward", "backward", "下移一层 ([)", rank === 1) +
      btn("forward", "forward", "上移一层 (])", rank === total) +
      btn("front", "bringFront", "置顶 (Shift+])", rank === total) +
      '<span class="layer-badge">' + rank + "/" + total + (depth ? " · L" + depth : "") + "</span>";
    hydrateIcons("#layer-bar");
    bar.hidden = false;
    const bw = bar.offsetWidth || 0, bh = bar.offsetHeight || 24;
    const canvasW = state.doc.canvas.width, canvasH = state.doc.canvas.height;
    let left = Math.round(n.x + hit.offsetX);
    let top = Math.round(n.y + hit.offsetY) - 30;
    if (top < 0) top = Math.round(n.y + hit.offsetY + (n.h == null ? 40 : n.h) + 6);
    left = Math.max(0, Math.min(left, Math.max(0, canvasW - bw)));
    top = Math.max(0, Math.min(top, Math.max(0, canvasH - bh)));
    bar.style.left = left + "px";
    bar.style.top = top + "px";
  }

  function placeSelectionBox(x, y, w, h) {
    const box = $("#selection-box");
    box.style.display = "block";
    box.style.left = x + "px";
    box.style.top = y + "px";
    box.style.width = w + "px";
    box.style.height = h + "px";
  }

  function renderSelectionBox() {
    const box = $("#selection-box");
    if (!state.selectedId) { box.style.display = "none"; renderAncestorBoxes(null); renderLayerBar(null); return; }
    const hit = findNode(state.selectedId);
    if (!hit) { box.style.display = "none"; renderAncestorBoxes(null); renderLayerBar(null); return; }
    const n = hit.node;
    renderAncestorBoxes(nodeChain(n.id) || []);
    placeSelectionBox(n.x + hit.offsetX, n.y + hit.offsetY, n.w, n.h == null ? 40 : n.h);
    renderLayerBar(n, hit);
  }

  function select(id) {
    state.selectedId = id;
    state.hoverId = null;
    applySelectionClasses();
    renderSelectionBox();
    renderProperties();
    renderTree();
  }

  function commit(label) {
    const prev = state.lastSnapshot || clone(state.doc);
    state.undo.push({ label: label || "edit", doc: prev });
    if (state.undo.length > 60) state.undo.shift();
    state.lastSnapshot = clone(state.doc);
    state.redo = [];
    state.dirty = true;
    updateStatus();
    renderCanvas();
    renderTree();
    renderProperties();
  }

  function syncDocTitle() {
    $("#doc-title").value = state.doc.name;
    document.title = (state.doc.name || "未命名项目") + " · ZBQ_AI 低代码画板";
  }

  function loadDoc(doc, label) {
    const next = clone(doc || {});
    // Templates / legacy docs carry no platform: keep the language the user is currently working in.
    if (!next.platform && state.doc && state.doc.platform) next.platform = state.doc.platform;
    state.doc = normalizeDoc(next);
    state.selectedId = null;
    state.undo = [];
    state.redo = [];
    state.lastSnapshot = clone(state.doc);
    if (label !== "keep-undo") state.dirty = false;
    syncPlatformUi();
    renderCanvas();
    renderTree();
    renderProperties();
    updateStatus();
    syncDocTitle();
  }

  function undo() {
    if (!state.undo.length) return;
    state.redo.push({ label: "redo", doc: clone(state.doc) });
    state.doc = state.undo.pop().doc;
    state.lastSnapshot = clone(state.doc);
    state.selectedId = null;
    state.dirty = true;
    renderCanvas(); renderTree(); renderProperties(); updateStatus();
  }
  function redo() {
    if (!state.redo.length) return;
    state.undo.push({ label: "undo", doc: clone(state.doc) });
    state.doc = state.redo.pop().doc;
    state.lastSnapshot = clone(state.doc);
    state.selectedId = null;
    state.dirty = true;
    renderCanvas(); renderTree(); renderProperties(); updateStatus();
  }

  /* ---------- platform-aware helpers ---------- */
  function currentPlatform() {
    const key = state.doc && state.doc.platform;
    return (P && P.get(key)) || null;
  }

  // Sync every platform-dependent piece of UI: palette, chip, menu labels, document title.
  function syncPlatformUi() {
    const info = currentPlatform();
    const key = info ? info.key : "html";
    if (info) {
      [["#platform-chip-mark", info.mark], ["#palette-platform-mark", info.mark]].forEach(([sel, text]) => {
        const el = $(sel);
        if (el) { el.textContent = text; el.style.setProperty("--pc", info.color); }
      });
      ["#platform-chip-label", "#palette-platform-name"].forEach((sel) => {
        const el = $(sel);
        if (el) el.textContent = info.label;
      });
      const chip = $("#platform-chip");
      if (chip) chip.dataset.tip = "当前组件库：" + info.label + " · 点击切换语言 / 平台";
    }
    const exportLang = P.exportLang(key);
    const em = $("#mi-export-lang");
    if (em) em.textContent = exportLang ? (info ? info.label : exportLang) : "暂未接入";
    const exBtn = $("#mi-export-code");
    if (exBtn) {
      exBtn.classList.toggle("is-disabled", !exportLang);
      exBtn.dataset.tip = exportLang ? "" : "「" + (info ? info.label : key) + "」导出接入中，当前仅支持 Web 语言";
    }
    const platTag = $("#menu-project-platform");
    if (platTag && info) platTag.textContent = info.label;
    const search = $("#palette-search");
    buildPalette(search ? search.value : "");
    const aiTarget = $("#ai-target");
    if (aiTarget) aiTarget.textContent = "→ " + (info ? info.label : key);
    if (info && info.status !== "ready") {
      const note = $("#palette-platform .pp-note");
      if (note) note.textContent = "组件库 · 导出即将支持";
    } else {
      const note = $("#palette-platform .pp-note");
      if (note) note.textContent = "组件库";
    }
  }

  /* ---------- palette long-press drag ---------- */
  function paletteItems() {
    const key = currentPlatform() ? currentPlatform().key : "html";
    return (P && P.paletteFor(key)) || (E.groups || []).map((g) => ({
      name: g.name,
      items: g.items.map((it) => ({ tag: it[0], label: it[1], w: it[2], h: it[3], component: "", style: null, badge: "<" + it[0] + ">" }))
    }));
  }

  function buildPalette(query) {
    const box = $("#palette");
    if (!box) return;
    box.innerHTML = "";
    const q = (query || "").trim().toLowerCase();
    paletteItems().forEach((g) => {
      const items = g.items.filter((it) => !q ||
        it.tag.toLowerCase().includes(q) ||
        it.label.toLowerCase().includes(q) ||
        (it.component && it.component.toLowerCase().includes(q)));
      if (!items.length) return;
      const collapsed = !q && ui.collapsedGroups.includes(g.name);
      const sec = document.createElement("div");
      sec.className = "palette-group" + (collapsed ? " collapsed" : "");
      sec.dataset.group = g.name;
      sec.dataset.category = g.name;
      const head = document.createElement("button");
      head.type = "button";
      head.className = "palette-group-title";
      head.innerHTML = I.svg("chevronDown", 13).replace('class="ico"', 'class="ico chevron"') +
        "<span>" + escHtml(g.name) + '</span><span class="count">' + items.length + "</span>";
      head.addEventListener("click", () => {
        const isCollapsed = sec.classList.toggle("collapsed");
        ui.collapsedGroups = isCollapsed
          ? Array.from(new Set(ui.collapsedGroups.concat([g.name])))
          : ui.collapsedGroups.filter((x) => x !== g.name);
        saveUiState();
      });
      const grid = document.createElement("div");
      grid.className = "palette-grid";
      items.forEach((item) => {
        const el = document.createElement("div");
        el.className = "palette-item";
        el.dataset.tag = item.tag;
        if (item.component) el.dataset.component = item.component;
        el.dataset.tipItem = item.tag + "|" + item.label + "|" + item.badge;
        el.innerHTML = I.svg(I.forTag(item.tag), 20) +
          '<span class="lbl">' + escHtml(item.label) + '</span><span class="tag-mini">' + escHtml(item.badge) + "</span>";
        el.addEventListener("pointerdown", (ev) => onPalettePointerDown(ev, item));
        grid.appendChild(el);
      });
      sec.appendChild(head);
      sec.appendChild(grid);
      box.appendChild(sec);
    });
    applyUiState();
  }

  // Apply the palette component preset (style + component name) onto a freshly created node.
  function applyPalettePreset(node, item) {
    if (!item) return node;
    if (item.component) node.component = item.component;
    if (item.style) node.style = Object.assign({}, node.style || {}, item.style);
    if (item.label) node.label = item.label;
    if (item.w) node.w = item.w;
    if (item.h) node.h = item.h;
    return node;
  }

  function buildTemplateCards() {
    const box = $("#left-templates");
    const shapes = {
      landing: '<rect x="3" y="4" width="42" height="26" rx="2"/><path d="M3 10h42M7 15h18M7 19h12M31 16h10v9H31z"/>',
      admin: '<rect x="3" y="4" width="42" height="26" rx="2"/><path d="M12 4v26M3 10h42M16 15h25M16 20h12M31 20h10"/>',
      dashboard: '<rect x="3" y="4" width="42" height="26" rx="2"/><path d="M3 10h42M7 22h10M21 18h10M35 14h6"/>',
      blog: '<rect x="3" y="4" width="42" height="26" rx="2"/><path d="M3 10h42M8 15h32M8 19h28M8 23h20"/>',
      portfolio: '<rect x="3" y="4" width="42" height="26" rx="2"/><path d="M3 10h42M7 14h14v12H7zM25 14h14v6H25zM25 22h14v4H25z"/>',
      login: '<rect x="3" y="4" width="42" height="26" rx="2"/><rect x="14" y="8" width="20" height="18" rx="2"/><path d="M18 14h12M18 18h12M19 22h10"/>',
      docs: '<rect x="3" y="4" width="42" height="26" rx="2"/><path d="M15 4v26M7 10h5M7 15h5M7 20h5M20 10h20M20 15h18M20 20h14"/>'
    };
    box.innerHTML = "";
    state.catalog.forEach((t) => {
      const card = document.createElement("div");
      card.className = "tpl-card";
      card.dataset.tip = t.name + " · " + (t.category || "");
      card.innerHTML = '<svg width="48" height="34" viewBox="0 0 48 34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
        (shapes[t.key] || shapes.landing) + '</svg><span class="tpl-name">' + escHtml(t.name) + "</span>";
      card.addEventListener("click", () => {
        if (state.dirty && !confirm("当前有未保存的修改，确定切换模板吗？")) return;
        loadDoc(state.templates[t.key]);
        renderMenuLists();
        toast("已载入模板：" + t.name);
      });
      box.appendChild(card);
    });
  }

  function createGhost(label, tag) {
    const g = document.createElement("div");
    g.className = "drag-ghost";
    g.innerHTML = I.svg(I.forTag(tag), 16) + "<strong>&lt;" + tag + "&gt;</strong><span>" + label + "</span>";
    document.body.appendChild(g);
    return g;
  }

  function onPalettePointerDown(ev, item) {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    if (!item || !item.tag) return;
    ev.preventDefault();
    const tag = item.tag, label = item.label;
    const startX = ev.clientX, startY = ev.clientY;
    const pointerId = ev.pointerId;
    const isTouch = ev.pointerType === "touch";
    longPress = { active: false, cancelled: false, pointerId: pointerId, item: item, tag: tag, label: label };

    function activate() {
      if (longPress.cancelled || longPress.active) return;
      longPress.active = true;
      startPaletteDrag(item, startX, startY, pointerId);
    }
    const timer = setTimeout(activate, isTouch ? 220 : 170);
    longPress.timer = timer;

    function onMove(e) {
      if (e.pointerId !== pointerId) return;
      const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
      if (!longPress.active) {
        if (isTouch && dist > 10) { longPress.cancelled = true; cleanup(); }
        else if (!isTouch && dist > 8) { clearTimeout(timer); activate(); }
      }
      if (longPress.active && drag) updatePaletteDrag(e.clientX, e.clientY);
    }
    function onUp(e) {
      if (e.pointerId !== pointerId) return;
      clearTimeout(timer);
      if (!longPress.active && !longPress.cancelled) {
        // quick click -> insert at canvas center
        const n = applyPalettePreset(E.createNode(tag, Math.max(0, Math.round((state.doc.canvas.width - 200) / 2)), 60), item);
        const hit = containerAtPoint(state.doc.canvas.width / 2, 120, new Set());
        const parent = hit.parent || null;
        const list = parent ? parent.children : state.doc.nodes;
        n.x = Math.max(0, Math.round((state.doc.canvas.width / 2 - hit.offsetX) - n.w / 2));
        n.y = Math.max(0, Math.round((120 - hit.offsetY) - n.h / 2));
        list.push(n);
        state.selectedId = n.id;
        commit("插入 " + (item.component || item.label || tag));
      }
      if (longPress.active && drag) finishPaletteDrag(e.clientX, e.clientY);
      cleanup();
    }
    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      longPress = null;
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function startPaletteDrag(item, cx, cy, pointerId) {
    drag = { mode: "create", item: item, tag: item.tag, label: item.label, pointerId: pointerId, ghost: createGhost(item.label, item.component || item.tag), result: null };
    document.body.classList.add("is-dragging");
    updatePaletteDrag(cx, cy);
  }

  function updatePaletteDrag(cx, cy) {
    if (!drag) return;
    drag.ghost.style.left = (cx + 14) + "px";
    drag.ghost.style.top = (cy + 14) + "px";
    if (!isOverCanvas(cx, cy)) { clearGuides(); drag.result = null; return; }
    const pt = pointerToCanvas(cx, cy);
    const proto = applyPalettePreset(E.createNode(drag.tag, 0, 0), drag.item);
    const hit = containerAtPoint(pt.x, pt.y, new Set());
    const cw = hit.parent ? hit.parent.w : state.doc.canvas.width;
    const ch = hit.parent ? (hit.parent.h == null ? 400 : hit.parent.h) : state.doc.canvas.height;
    const siblings = hit.parent ? hit.parent.children : state.doc.nodes;
    const rect = { x: pt.x - hit.offsetX - proto.w / 2, y: pt.y - hit.offsetY - proto.h / 2, w: proto.w, h: proto.h };
    const snapped = computeSnap(rect, siblings, cw, ch, hit.offsetX, hit.offsetY);
    drag.result = {
      parent: hit.parent, x: snapped.x, y: snapped.y, fromX: snapped.previewX, fromY: snapped.previewY,
      w: proto.w, h: proto.h, guides: snapped.guides, offsetX: hit.offsetX, offsetY: hit.offsetY
    };
    showPreview({ x: snapped.previewX, y: snapped.previewY, w: proto.w, h: proto.h }, hit.offsetX, hit.offsetY);
    showGuides(snapped.guides);
  }

  function finishPaletteDrag(cx, cy) {
    updatePaletteDrag(cx, cy);
    const res = drag.result;
    const tag = drag.tag;
    const item = drag.item;
    if (drag.ghost) drag.ghost.remove();
    drag = null;
    document.body.classList.remove("is-dragging");
    clearGuides();
    if (!res) return;
    const n = applyPalettePreset(E.createNode(tag, res.x, res.y), item);
    n.w = res.w; n.h = res.h;
    if (item && (item.w || item.h)) { n.w = Math.max(40, item.w || n.w); n.h = Math.max(16, item.h || n.h); }
    const list = res.parent ? res.parent.children : state.doc.nodes;
    list.push(n);
    state.selectedId = n.id;
    commit("拖入 " + tag);
    const el = document.querySelector('[data-fk-id="' + n.id + '"]');
    if (el) {
      const ox = res.offsetX || 0, oy = res.offsetY || 0;
      elasticSnap(el, res.fromX + ox, res.fromY + oy, res.x + ox, res.y + oy);
      if (res.guides && res.guides.length) { showGuides(res.guides); fadeGuides(); }
    }
  }

  /* ---------- move / resize existing nodes ---------- */
  function selfAndDescendants(n) {
    const ids = new Set();
    (function walk(x) { ids.add(x.id); (x.children || []).forEach(walk); })(n);
    return ids;
  }

  function onNodePointerDown(ev, n) {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    ev.stopPropagation();
    ev.preventDefault();
    select(n.id);
    const hit = findNode(n.id);
    if (!hit) return;
    const start = pointerToCanvas(ev.clientX, ev.clientY);
    const pointerId = ev.pointerId;
    const baseOffsetX = hit.offsetX || 0, baseOffsetY = hit.offsetY || 0;
    const grabX = start.x - (n.x + baseOffsetX);
    const grabY = start.y - (n.y + baseOffsetY);
    const orig = { x: n.x, y: n.y, w: n.w, h: n.h, parent: hit.parent };
    const startEl = { x: ev.clientX, y: ev.clientY };
    const exclude = selfAndDescendants(n);
    let active = false;
    let result = null;

    function onMove(e) {
      if (e.pointerId !== pointerId) return;
      const dist = Math.hypot(e.clientX - startEl.x, e.clientY - startEl.y);
      if (!active && dist > 4) { active = true; setHover(null); document.body.classList.add("is-dragging"); }
      if (!active) return;
      const pt = pointerToCanvas(e.clientX, e.clientY);
      const over = containerAtPoint(pt.x, pt.y, exclude);
      const parent = over.parent || null;
      if (parent && isDescendant(parent, n.id)) return;
      const cw = parent ? parent.w : state.doc.canvas.width;
      const ch = parent ? (parent.h == null ? 400 : parent.h) : state.doc.canvas.height;
      const siblings = (parent ? parent.children : state.doc.nodes).filter((s) => s.id !== n.id);
      const raw = {
        x: pt.x - over.offsetX - grabX,
        y: pt.y - over.offsetY - grabY,
        w: orig.w, h: orig.h
      };
      const snapped = computeSnap(raw, siblings, cw, ch, over.offsetX, over.offsetY);
      result = {
        parent: parent, x: snapped.x, y: snapped.y,
        fromX: snapped.previewX, fromY: snapped.previewY,
        guides: snapped.guides, offsetX: over.offsetX, offsetY: over.offsetY
      };
      const sameParent = (!parent && !orig.parent) || (parent && orig.parent && parent.id === orig.parent.id);
      const el = document.querySelector('[data-fk-id="' + n.id + '"]');
      if (el && sameParent) {
        el.style.left = snapped.previewX + "px";
        el.style.top = snapped.previewY + "px";
      } else if (el) {
        el.style.opacity = ".35";
      }
      placeSelectionBox(snapped.previewX + over.offsetX, snapped.previewY + over.offsetY, orig.w, orig.h);
      showPreview({ x: snapped.previewX, y: snapped.previewY, w: orig.w, h: orig.h }, over.offsetX, over.offsetY);
      showGuides(snapped.guides);
    }
    function onUp(e) {
      if (e.pointerId !== pointerId) return;
      cleanup();
      document.body.classList.remove("is-dragging");
      const el0 = document.querySelector('[data-fk-id="' + n.id + '"]');
      if (el0) el0.style.opacity = "";
      if (!active || !result) { clearGuides(); return; }
      const current = findNode(n.id);
      if (!current) return;
      const targetList = result.parent ? result.parent.children : state.doc.nodes;
      if (current.siblings !== targetList) {
        current.siblings.splice(current.index, 1);
        targetList.push(n);
      }
      n.x = result.x; n.y = result.y;
      commit("移动 " + n.tag);
      // Element is already aligned live during the drag — release only commits, no jump.
      if (result.guides && result.guides.length) { showGuides(result.guides); fadeGuides(); }
      else clearGuides();
    }
    function cleanup() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function startResizeDrag(ev, handle) {
    if (!state.selectedId) return;
    const hit = findNode(state.selectedId);
    if (!hit) return;
    const n = hit.node;
    ev.stopPropagation();
    ev.preventDefault();
    const pointerId = ev.pointerId;
    const start = pointerToCanvas(ev.clientX, ev.clientY);
    const orig = { x: n.x, y: n.y, w: n.w, h: n.h == null ? 40 : n.h };
    let result = null;
    document.body.classList.add("is-dragging");

    function onMove(e) {
      if (e.pointerId !== pointerId) return;
      const pt = pointerToCanvas(e.clientX, e.clientY);
      const dx = pt.x - start.x, dy = pt.y - start.y;
      const rect = { x: orig.x, y: orig.y, w: orig.w, h: orig.h };
      if (handle.includes("e")) rect.w = Math.max(20, Math.round(orig.w + dx));
      if (handle.includes("s")) rect.h = Math.max(16, Math.round(orig.h + dy));
      if (handle.includes("w")) { rect.w = Math.max(20, Math.round(orig.w - dx)); rect.x = orig.x + (orig.w - rect.w); }
      if (handle.includes("n")) { rect.h = Math.max(16, Math.round(orig.h - dy)); rect.y = orig.y + (orig.h - rect.h); }
      const cw = hit.parent ? hit.parent.w : state.doc.canvas.width;
      const ch = hit.parent ? (hit.parent.h || 400) : state.doc.canvas.height;
      const snapped = computeSnap(rect, [], cw, ch, hit.offsetX, hit.offsetY);
      result = { x: snapped.x, y: snapped.y, w: snapped.w, h: snapped.h };
      const el = document.querySelector('[data-fk-id="' + n.id + '"]');
      if (el) {
        el.style.left = snapped.x + "px"; el.style.top = snapped.y + "px";
        el.style.width = snapped.w + "px"; el.style.height = snapped.h + "px";
      }
      placeSelectionBox(snapped.x + hit.offsetX, snapped.y + hit.offsetY, snapped.w, snapped.h);
      showPreview(snapped, hit.offsetX, hit.offsetY);
      showGuides(snapped.guides);
    }
    function onUp(e) {
      if (e.pointerId !== pointerId) return;
      cleanup();
      document.body.classList.remove("is-dragging");
      clearGuides();
      if (!result) return;
      n.x = result.x; n.y = result.y; n.w = result.w; n.h = result.h;
      commit("调整尺寸 " + n.tag);
    }
    function cleanup() {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function isDescendant(node, ancestorId) {
    let cur = node;
    while (cur) {
      if (cur.id === ancestorId) return true;
      const h = findNode(cur.id);
      cur = h ? h.parent : null;
    }
    return false;
  }

  function onNodeDblClick(ev, n) {
    ev.stopPropagation();
    if (E.voidTags.has(n.tag) || n.html) return;
    const el = ev.currentTarget;
    const old = n.text || "";
    el.contentEditable = "true";
    el.focus();
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel.removeAllRanges(); sel.addRange(range);
    function done() {
      el.contentEditable = "false";
      el.removeEventListener("blur", done);
      el.removeEventListener("keydown", onKey);
      const val = el.textContent.trim();
      if (val !== old) { n.text = val; commit("编辑文本"); }
    }
    function onKey(e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); el.blur(); }
      if (e.key === "Escape") { el.textContent = old; el.blur(); }
    }
    el.addEventListener("blur", done);
    el.addEventListener("keydown", onKey);
  }

  /* ---------- properties panel ---------- */
  function setActiveTab(tab) {
    $$(".prop-tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tab));
    $$(".prop-pane").forEach((p) => p.classList.toggle("active", p.dataset.pane === tab));
  }

  function field(label, control) {
    return '<label class="field"><span>' + label + "</span>" + control + "</label>";
  }
  function input(value, attrs) {
    return '<input type="text" ' + (attrs || "") + ' value="' + String(value == null ? "" : value).replace(/"/g, "&quot;") + '" />';
  }
  function numInput(value, attrs) {
    return '<input type="number" ' + (attrs || "") + ' value="' + (value == null ? "" : value) + '" />';
  }
  function selectHtml(options, value) {
    return '<select ' + '>' + options.map((o) =>
      '<option value="' + o + '"' + (String(o) === String(value) ? " selected" : "") + ">" + o + "</option>"
    ).join("") + "</select>";
  }

  function renderProperties() {
    const hit = state.selectedId ? findNode(state.selectedId) : null;
    const n = hit ? hit.node : null;
    const selTag = $("#sel-tag");
    if (n) {
      const d = depthOf(n.id);
      selTag.hidden = false;
      selTag.innerHTML = I.svg(I.forTag(n.tag), 12) + "&lt;" + n.tag + "&gt;" + (d ? '<span class="sel-depth">· L' + d + "</span>" : "");
    } else selTag.hidden = true;
    $("#prop-empty").style.display = n ? "none" : "block";
    $("#prop-content").style.display = n ? "block" : "none";
    if (!n) { renderCanvasProps(); return; }

    const tags = Array.from(new Set(E.groups.flatMap((g) => g.items.map((i) => i[0]))));
    const st = n.style || {};
    const at = n.attrs || {};

    // basic pane
    let basic = "";
    basic += field("HTML 标签", '<select data-prop="tag">' + tags.map((t) =>
      '<option value="' + t + '"' + (t === n.tag ? " selected" : "") + ">&lt;" + t + "&gt;</option>").join("") + "</select>");
    basic += field("文本内容", '<textarea data-prop="text" rows="3">' + (n.text || "").replace(/</g, "&lt;") + "</textarea>");
    basic += field("原始 HTML (可选，优先于文本与子元素)", '<textarea data-prop="html" rows="4" placeholder="留空则使用文本/子元素">' + (n.html || "").replace(/</g, "&lt;") + "</textarea>");
    basic += '<div class="field-row">' + field("id", input(at.id || "", 'data-attr="id"')) + field("class", input(at.class || "", 'data-attr="class"')) + "</div>";
    basic += field("i18n 键名", input(n.i18nKey || "", 'data-prop="i18nKey" placeholder="如 hero.title"'));
    basic += '<div class="sub-heading">常用 HTML 属性</div>';
    const commonAttrs = [
      ["href", "链接地址"], ["src", "资源地址"], ["alt", "替代文本"], ["title", "提示标题"],
      ["type", "类型"], ["name", "名称"], ["value", "值"], ["placeholder", "占位提示"],
      ["for", "关联 id"], ["target", "打开方式"], ["rows", "行数"], ["cols", "列数"],
      ["id", "元素 id"], ["role", "语义角色"]
    ];
    let attrFields = "";
    commonAttrs.forEach(([k, label]) => {
      attrFields += field(label + " (" + k + ")", input(at[k] || "", 'data-attr="' + k + '"'));
    });
    basic += '<div class="field-grid">' + attrFields + "</div>";
    basic += '<div class="sub-heading">自定义属性</div><div id="custom-attrs"></div>';
    basic += '<button type="button" class="mini-btn" id="add-attr">+ 添加属性</button>';
    $("#pane-basic").innerHTML = basic;
    renderCustomAttrs(n);

    // style pane
    const rank = hit.siblings.indexOf(n) + 1;
    const totalSibs = hit.siblings.length;
    const depth = depthOf(n.id);
    let styleHtml = '<div class="sub-heading">层级与嵌套</div>';
    const layerBtn = (act, ico, tip, disabled) =>
      '<button type="button" class="icon-btn" data-act="' + act + '" data-icon="' + ico + '" data-tip="' + tip + '"' + (disabled ? " disabled" : "") + "></button>";
    styleHtml += '<div class="layer-ctrl">' +
      layerBtn("back", "sendBack", "置底 (Shift+[)", rank === 1) +
      layerBtn("backward", "backward", "下移一层 ([)", rank === 1) +
      layerBtn("forward", "forward", "上移一层 (])", rank === totalSibs) +
      layerBtn("front", "bringFront", "置顶 (Shift+])", rank === totalSibs) +
      '<span class="layer-rank">第 <b>' + rank + "</b> / " + totalSibs + " 层</span></div>";
    styleHtml += '<div class="layer-meta"><span data-icon="layers" data-size="13"></span>' +
      (hit.parent ? "父级 &lt;" + hit.parent.tag + "&gt; · 深度 L" + depth : "顶层节点 · 深度 L0") + "</div>";
    styleHtml += '<div class="layer-ops">' +
      (hit.parent ? '<button type="button" class="mini-btn" data-act="outdent" data-tip="移出父容器，成为父级的同级">提升一级</button>' : "") +
      '<button type="button" class="mini-btn" data-act="indent" data-tip="移入相邻的同级容器中">移入相邻容器</button>' +
      "</div>";
    styleHtml += '<div class="field-row">' +
      field("层叠位置 (1=最底)", '<input type="number" min="1" max="' + totalSibs + '" value="' + rank + '" data-layer-rank />') +
      field("z-index（手动）", input(st.zIndex || "", 'data-style="zIndex" placeholder="自动"')) +
      "</div>";
    styleHtml += '<div class="sub-heading">位置与尺寸 (px)</div><div class="field-row-4">';
    styleHtml += field("X", numInput(n.x, 'data-geom="x"')) + field("Y", numInput(n.y, 'data-geom="y"'));
    styleHtml += field("宽 W", numInput(n.w, 'data-geom="w"')) + field("高 H", numInput(n.h == null ? "" : n.h, 'data-geom="h" placeholder="auto"'));
    styleHtml += '</div><div class="sub-heading">外观样式</div><div class="field-grid">';
    styleHtml += colorField("背景色", "background", st.background, "#ffffff");
    styleHtml += colorField("文字色", "color", st.color, "#0f172a");
    styleHtml += colorField("边框色", "borderColor", st.borderColor, "#e2e8f0");
    styleHtml += field("字号", input(st.fontSize || "", 'data-style="fontSize" placeholder="16px"'));
    styleHtml += field("字重", input(st.fontWeight || "", 'data-style="fontWeight" placeholder="600"'));
    styleHtml += field("行高", input(st.lineHeight || "", 'data-style="lineHeight" placeholder="1.6"'));
    styleHtml += field("文字对齐", selectHtml(["", "left", "center", "right", "justify"], st.textAlign || "").replace("<select ", '<select data-style="textAlign" '));
    styleHtml += field("圆角", input(st.borderRadius || "", 'data-style="borderRadius" placeholder="8px"'));
    styleHtml += field("边框", input(st.border || "", 'data-style="border" placeholder="1px solid #e2e8f0"'));
    styleHtml += field("内边距", input(st.padding || "", 'data-style="padding" placeholder="16px"'));
    styleHtml += field("外边距", input(st.margin || "", 'data-style="margin" placeholder="0"'));
    styleHtml += field("显示方式", selectHtml(["", "block", "flex", "inline-flex", "grid", "inline-block", "none"], st.display || "").replace("<select ", '<select data-style="display" '));
    styleHtml += field("透明度", input(st.opacity || "", 'data-style="opacity" placeholder="1"'));
    styleHtml += field("溢出 overflow", input(st.overflow || "", 'data-style="overflow" placeholder="hidden"'));
    styleHtml += '</div><div class="sub-heading">自定义 CSS</div><div id="custom-styles"></div>';
    styleHtml += '<button type="button" class="mini-btn" id="add-style">+ 添加 CSS 声明</button>';
    $("#pane-style").innerHTML = styleHtml;
    hydrateIcons("#pane-style");
    renderCustomStyles(n);

    // actions
    const actions = $("#prop-actions");
    actions.innerHTML = [
      ["duplicate", "copy", "复制 (Ctrl+D)"],
      ["front", "bringFront", "置顶 (Shift+])"],
      ["forward", "forward", "上移一层 (])"],
      ["backward", "backward", "下移一层 ([)"],
      ["back", "sendBack", "置底 (Shift+[)"],
      ["delete", "trash", "删除 (Delete)"]
    ].map(([act, ico, tip]) =>
      '<button type="button" class="icon-btn" data-act="' + act + '" data-icon="' + ico + '" data-tip="' + tip + '"></button>'
    ).join("");
    hydrateIcons("#prop-actions");
    enhanceAccordions();
  }

  function enhanceAccordions() {
    ["#pane-basic", "#pane-style"].forEach((pane) => {
      const root = $(pane);
      Array.from(root.querySelectorAll(".sub-heading:not(.acc-head)")).forEach((h) => {
        const title = h.textContent.trim();
        const key = pane.slice(1) + ":" + title;
        const body = document.createElement("div");
        body.className = "acc-body";
        let next = h.nextElementSibling;
        while (next && !next.classList.contains("sub-heading")) {
          const sib = next;
          next = next.nextElementSibling;
          body.appendChild(sib);
        }
        h.replaceWith(body);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "acc-head sub-heading";
        btn.dataset.accKey = key;
        btn.innerHTML = I.svg("chevronDown", 13).replace('class="ico"', 'class="ico chevron"') +
          "<span>" + title + "</span>";
        body.parentNode.insertBefore(btn, body);
        const collapsed = ui.collapsedAcc.includes(key);
        btn.classList.toggle("collapsed", collapsed);
        body.classList.toggle("collapsed", collapsed);
        btn.addEventListener("click", () => {
          const c = btn.classList.toggle("collapsed");
          body.classList.toggle("collapsed", c);
          ui.collapsedAcc = c ? Array.from(new Set(ui.collapsedAcc.concat([key]))) : ui.collapsedAcc.filter((x) => x !== key);
          saveUiState();
        });
      });
    });
  }

  function renderCustomAttrs(n) {
    const box = $("#custom-attrs");
    const known = new Set(["href", "src", "alt", "title", "type", "name", "value", "placeholder", "for", "target", "rows", "cols", "id", "class", "role", "data-fk-id"]);
    const entries = Object.entries(n.attrs || {}).filter(([k]) => !known.has(k));
    box.innerHTML = entries.map(([k, v], i) =>
      '<div class="kv-row"><input data-cattr="key" data-idx="' + i + '" value="' + escHtml(k) + '" placeholder="属性名" />' +
      '<input data-cattr="val" data-idx="' + i + '" value="' + escHtml(v) + '" placeholder="属性值" />' +
      '<button type="button" data-cattr-del="' + i + '">×</button></div>').join("");
  }

  function renderCustomStyles(n) {
    const box = $("#custom-styles");
    const known = new Set(["background", "color", "borderColor", "fontSize", "fontWeight", "lineHeight", "textAlign",
      "borderRadius", "border", "padding", "margin", "display", "opacity", "zIndex", "overflow", "boxSizing"]);
    const entries = Object.entries(n.style || {}).filter(([k]) => !known.has(k));
    box.innerHTML = entries.map(([k, v], i) =>
      '<div class="kv-row"><input data-cstyle="key" data-idx="' + i + '" value="' + escHtml(k) + '" placeholder="CSS 属性" />' +
      '<input data-cstyle="val" data-idx="' + i + '" value="' + escHtml(v) + '" placeholder="值" />' +
      '<button type="button" data-cstyle-del="' + i + '">×</button></div>').join("");
  }

  function escHtml(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }

  function toHexColor(v) {
    const s = String(v == null ? "" : v).trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
    if (/^#[0-9a-fA-F]{3}$/.test(s)) return "#" + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
    const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) return "#" + [m[1], m[2], m[3]].map((x) => Math.min(255, +x).toString(16).padStart(2, "0")).join("");
    return null;
  }

  function colorField(label, key, value, fallback) {
    return '<label class="field field-color"><span>' + label + '</span><div class="color-control">' +
      '<input type="color" class="color-swatch" data-style="' + key + '" value="' + (toHexColor(value) || fallback) + '" />' +
      '<input type="text" data-style="' + key + '" value="' + escHtml(value || "") + '" placeholder="' + fallback + '" />' +
      '<button type="button" class="color-clear" data-clear-style="' + key + '" title="清除颜色">×</button>' +
      "</div></label>";
  }

  function renderCanvasProps() {
    const c = state.doc.canvas;
    $("#pane-canvas").innerHTML =
      field("页面名称", input(state.doc.name, 'data-doc="name"')) +
      '<div class="field-row">' + field("画布宽度", numInput(c.width, 'data-canvas="width"')) +
      field("画布高度", numInput(c.height, 'data-canvas="height"')) + "</div>" +
      field("画布背景", input(c.background, 'data-canvas="background"')) +
      '<div class="sub-heading">对齐与网格</div>' +
      '<label class="check-row"><input type="checkbox" id="opt-snap"' + (state.snapEnabled ? " checked" : "") + ' /> 锚点线智能吸附</label>' +
      '<label class="check-row"><input type="checkbox" id="opt-grid"' + (state.gridEnabled ? " checked" : "") + ' /> 显示网格</label>' +
      '<div class="field-row">' + field("吸附阈值(px)", numInput(state.snapThreshold, 'data-opt="snapThreshold"')) +
      field("网格大小(px)", numInput(state.gridSize, 'data-opt="gridSize"')) + "</div>" +
      '<div class="sub-heading">画布信息</div><p class="hint">当前平台：' + escHtml((currentPlatform() || {}).label || "HTML / CSS") +
      ' · 当前模板：' + escHtml(state.doc.key) +
      ' · 元素总数：' + allNodes().length + ' · 画布 ' + c.width + '×' + c.height + "</p>";
  }

  function bindPropertyEvents() {
    const panel = $("#prop-content");
    panel.addEventListener("input", (e) => {
      const t = e.target;
      const hit = state.selectedId ? findNode(state.selectedId) : null;
      const n = hit ? hit.node : null;
      if (t.dataset.prop) {
        if (!n) return;
        const k = t.dataset.prop;
        if (k === "tag") {
          n.tag = t.value;
          n.label = t.value;
          commit("修改标签");
        } else {
          n[k] = t.value;
          renderCanvas(); renderTree();
          state.dirty = true; updateStatus();
        }
      } else if (t.dataset.geom && n) {
        n[t.dataset.geom] = t.dataset.geom === "h" && t.value === "" ? null : num(t.value, 0);
        renderCanvas(); renderTree();
        state.dirty = true; updateStatus();
      } else if (t.dataset.style && n) {
        const key = t.dataset.style;
        n.style[key] = t.value;
        $$('#prop-content [data-style="' + key + '"]').forEach((peer) => {
          if (peer === t) return;
          if (peer.type === "color") { const hex = toHexColor(t.value); if (hex) peer.value = hex; }
          else if (t.type === "color") peer.value = t.value;
        });
        const el = document.querySelector('[data-fk-id="' + n.id + '"]');
        if (el) el.style[camelToDom(key)] = t.value;
        state.dirty = true; updateStatus();
      } else if (t.dataset.attr && n) {
        if (t.value) n.attrs[t.dataset.attr] = t.value;
        else delete n.attrs[t.dataset.attr];
        const el = document.querySelector('[data-fk-id="' + n.id + '"]');
        if (el) {
          if (t.value) { try { el.setAttribute(t.dataset.attr, t.value); } catch (e) {} }
          else el.removeAttribute(t.dataset.attr);
        }
        state.dirty = true; updateStatus();
      } else if (t.dataset.doc) {
        state.doc[t.dataset.doc] = t.value;
        syncDocTitle();
        state.dirty = true; updateStatus();
      } else if (t.dataset.canvas) {
        const k = t.dataset.canvas;
        state.doc.canvas[k] = (k === "width" || k === "height") ? num(t.value, 1200) : t.value;
        applyCanvasStyle(); state.dirty = true; updateStatus();
      } else if (t.dataset.opt) {
        const k = t.dataset.opt;
        state[k] = num(t.value, 8);
        applyCanvasStyle();
        state.dirty = true;
      }
    });
    panel.addEventListener("change", (e) => {
      const t = e.target;
      if (t.id === "opt-snap") { state.snapEnabled = t.checked; $("#snap-toggle").checked = t.checked; }
      if (t.id === "opt-grid") { state.gridEnabled = t.checked; $("#grid-toggle").checked = t.checked; applyCanvasStyle(); }
      const hit = state.selectedId ? findNode(state.selectedId) : null;
      if (!hit) return;
      const n = hit.node;
      if (t.dataset.layerRank) {
        const target = Math.max(0, Math.min(hit.siblings.length - 1, Math.round(num(t.value, hit.index + 1)) - 1));
        if (target !== hit.index) {
          hit.siblings.splice(hit.index, 1);
          hit.siblings.splice(target, 0, n);
          syncZOrder(hit.siblings);
          commit("调整层叠位置");
        } else {
          renderProperties();
        }
        return;
      }
      const known = new Set(["href", "src", "alt", "title", "type", "name", "value", "placeholder", "for", "target", "rows", "cols", "id", "class", "role", "data-fk-id"]);
      if (t.dataset.cattr) {
        const entries = Object.entries(n.attrs).filter(([k]) => !known.has(k));
        const ent = entries[Number(t.dataset.idx)];
        if (ent) {
          delete n.attrs[ent[0]];
          const key = t.dataset.cattr === "key" ? t.value.trim() : ent[0];
          const val = t.dataset.cattr === "val" ? t.value : ent[1];
          if (key) n.attrs[key] = val;
        }
        commit("修改自定义属性");
      } else if (t.dataset.cstyle) {
        const cknown = new Set(["background", "color", "borderColor", "fontSize", "fontWeight", "lineHeight", "textAlign",
          "borderRadius", "border", "padding", "margin", "display", "opacity", "zIndex", "overflow", "boxSizing"]);
        const entries = Object.entries(n.style).filter(([k]) => !cknown.has(k));
        const ent = entries[Number(t.dataset.idx)];
        if (ent) {
          delete n.style[ent[0]];
          const key = t.dataset.cstyle === "key" ? t.value.trim() : ent[0];
          const val = t.dataset.cstyle === "val" ? t.value : ent[1];
          if (key) n.style[key] = val;
        }
        commit("修改自定义样式");
      }
    });
    panel.addEventListener("click", (e) => {
      const addA = e.target.closest("#add-attr");
      const addS = e.target.closest("#add-style");
      const clearC = e.target.closest("[data-clear-style]");
      const hit = state.selectedId ? findNode(state.selectedId) : null;
      if (clearC && hit) {
        const key = clearC.dataset.clearStyle;
        delete hit.node.style[key];
        $$('#prop-content [data-style="' + key + '"]').forEach((peer) => {
          peer.value = peer.type === "color" ? (key === "color" ? "#0f172a" : key === "borderColor" ? "#e2e8f0" : "#ffffff") : "";
        });
        const el = document.querySelector('[data-fk-id="' + hit.node.id + '"]');
        if (el) el.style[camelToDom(key)] = "";
        state.dirty = true; updateStatus();
      }
      if (addA && hit) { hit.node.attrs["data-custom-" + Math.floor(Math.random() * 900 + 100)] = ""; commit("添加属性"); }
      if (addS && hit) { hit.node.style["--custom-" + Math.floor(Math.random() * 90 + 10)] = ""; commit("添加样式"); }
      const delA = e.target.closest("[data-cattr-del]");
      const delS = e.target.closest("[data-cstyle-del]");
      if (hit) {
        if (delA) {
          const known = new Set(["href", "src", "alt", "title", "type", "name", "value", "placeholder", "for", "target", "rows", "cols", "id", "class", "role", "data-fk-id"]);
          const entries = Object.entries(hit.node.attrs).filter(([k]) => !known.has(k));
          const ent = entries[Number(delA.dataset.cattrDel)];
          if (ent) delete hit.node.attrs[ent[0]];
          commit("删除属性");
        }
        if (delS) {
          const known = new Set(["background", "color", "borderColor", "fontSize", "fontWeight", "lineHeight", "textAlign",
            "borderRadius", "border", "padding", "margin", "display", "opacity", "zIndex", "overflow", "boxSizing"]);
          const entries = Object.entries(hit.node.style).filter(([k]) => !known.has(k));
          const ent = entries[Number(delS.dataset.cstyleDel)];
          if (ent) delete hit.node.style[ent[0]];
          commit("删除样式");
        }
      }
      const act = e.target.closest("[data-act]");
      if (act) doAction(act.dataset.act);
    });
  }

  function camelToDom(s) {
    return s.replace(/([A-Z])/g, (m) => "-" + m.toLowerCase());
  }

  function isContainerNode(n) {
    return !!n && E.containerTags.has(n.tag) && !(n.html && n.html.length);
  }

  function doAction(act) {
    const hit = state.selectedId ? findNode(state.selectedId) : null;
    if (!hit) return;
    const { node: n, siblings, index } = hit;
    const isLayerAct = ["front", "forward", "backward", "back", "up", "down"].includes(act);
    if (act === "delete") {
      siblings.splice(index, 1);
      state.selectedId = null;
      commit("删除 " + n.tag);
    } else if (act === "duplicate") {
      const copy = clone(n);
      copy.id = uid();
      copy.x += 16; copy.y += 16;
      siblings.splice(index + 1, 0, copy);
      state.selectedId = copy.id;
      commit("复制 " + n.tag);
    } else if (isLayerAct) {
      let target, label;
      if (act === "front") { target = siblings.length - 1; label = "置顶 " + n.tag; }
      else if (act === "back") { target = 0; label = "置底 " + n.tag; }
      else if (act === "forward" || act === "up") { target = Math.min(siblings.length - 1, index + 1); label = "上移一层 " + n.tag; }
      else { target = Math.max(0, index - 1); label = "下移一层 " + n.tag; }
      if (target !== index) {
        siblings.splice(index, 1);
        siblings.splice(target, 0, n);
        syncZOrder(siblings);
        commit(label);
      }
    } else if (act === "outdent") {
      if (!hit.parent) return;
      const ph = findNode(hit.parent.id);
      if (!ph) return;
      const absX = hit.offsetX + n.x, absY = hit.offsetY + n.y;
      siblings.splice(index, 1);
      n.x = Math.max(0, Math.round(absX - ph.offsetX));
      n.y = Math.max(0, Math.round(absY - ph.offsetY));
      ph.siblings.splice(ph.index + 1, 0, n);
      syncZOrder(ph.siblings);
      commit("提升一级 " + n.tag);
    } else if (act === "indent") {
      const cand = siblings.slice(0, index).reverse().find(isContainerNode) ||
        siblings.slice(index + 1).find(isContainerNode);
      if (!cand) { toast("同级没有可放入的容器", true); return; }
      const absX = hit.offsetX + n.x, absY = hit.offsetY + n.y;
      const ch = findNode(cand.id);
      siblings.splice(index, 1);
      n.x = Math.max(0, Math.round(absX - (ch.offsetX + cand.x)));
      n.y = Math.max(0, Math.round(absY - (ch.offsetY + cand.y)));
      (cand.children || (cand.children = [])).push(n);
      syncZOrder(cand.children);
      commit("移入容器 <" + cand.tag + ">");
    }
  }

  /* ---------- hierarchy helpers for tree drag & drop ---------- */
  function moveNodeTo(dragId, targetId, zone) {
    const dh = findNode(dragId);
    if (!dh) return false;
    const n = dh.node;
    const absX = dh.offsetX + n.x, absY = dh.offsetY + n.y;
    let destSiblings, destOffsetX = 0, destOffsetY = 0, insertAt;

    if (zone === "root" || !targetId) {
      destSiblings = state.doc.nodes;
      insertAt = destSiblings.length;
    } else {
      const th = findNode(targetId);
      if (!th) return false;
      const t = th.node;
      if (t.id === n.id || isDescendant(t, n.id)) return false;
      if (zone === "inside" && isContainerNode(t)) {
        destSiblings = t.children || (t.children = []);
        destOffsetX = th.offsetX + t.x;
        destOffsetY = th.offsetY + t.y;
        insertAt = destSiblings.length;
      } else if (zone === "inside") {
        // non-container target: append as next sibling (below = behind)
        destSiblings = th.siblings;
        destOffsetX = th.offsetX; destOffsetY = th.offsetY;
        insertAt = th.index + 1;
      } else {
        destSiblings = th.siblings;
        destOffsetX = th.offsetX; destOffsetY = th.offsetY;
        insertAt = zone === "before" ? th.index : th.index + 1;
      }
    }

    const oldSiblings = dh.siblings;
    oldSiblings.splice(dh.index, 1);
    if (destSiblings === oldSiblings && insertAt > dh.index) insertAt -= 1;
    n.x = Math.max(0, Math.round(absX - destOffsetX));
    n.y = Math.max(0, Math.round(absY - destOffsetY));
    destSiblings.splice(insertAt, 0, n);
    if (oldSiblings !== destSiblings) syncZOrder(oldSiblings);
    syncZOrder(destSiblings);
    return true;
  }

  /* ---------- tree (layers on top, drag to reorder / nest) ---------- */
  let treeDrag = null;

  function clearTreeDropMarks() {
    $$("#tree .tree-row").forEach((r) => r.classList.remove("drop-before", "drop-after", "drop-inside"));
    const rd = $("#tree .tree-drop-root");
    if (rd) rd.classList.remove("over");
  }

  function onTreeRowPointerDown(ev, node, row) {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    if (ev.target.closest(".tree-caret, .tree-acts")) return;
    const startX = ev.clientX, startY = ev.clientY;
    const pid = ev.pointerId;
    let active = false;
    let drop = null;
    let rootDrop = null;

    function onMove(e) {
      if (e.pointerId !== pid) return;
      if (!active && Math.hypot(e.clientX - startX, e.clientY - startY) > 5) {
        active = true;
        row.classList.add("dragging");
        document.body.classList.add("tree-dragging");
        rootDrop = document.createElement("div");
        rootDrop.className = "tree-drop-root";
        rootDrop.textContent = "移到顶层末尾";
        $("#tree").appendChild(rootDrop);
      }
      if (!active) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      clearTreeDropMarks();
      drop = null;
      if (!el) return;
      const trow = el.closest(".tree-row");
      if (trow && trow.dataset.id && trow.dataset.id !== node.id) {
        const target = findNode(trow.dataset.id);
        if (!target) return;
        if (isDescendant(target.node, node.id)) return;
        const r = trow.getBoundingClientRect();
        const rel = (e.clientY - r.top) / r.height;
        const canInside = isContainerNode(target.node);
        let zone;
        if (rel < 0.3) zone = "before";
        else if (rel > 0.7) zone = "after";
        else zone = canInside ? "inside" : (rel < 0.5 ? "before" : "after");
        drop = { id: target.node.id, zone: zone };
        trow.classList.add(zone === "inside" ? "drop-inside" : zone === "before" ? "drop-before" : "drop-after");
      } else if (el.closest(".tree-drop-root")) {
        drop = { id: null, zone: "root" };
        rootDrop.classList.add("over");
      } else if (el.closest("#tree") && el.id === "tree") {
        drop = { id: null, zone: "root" };
        rootDrop.classList.add("over");
      }
    }
    function onUp(e) {
      if (e.pointerId !== pid) return;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      row.classList.remove("dragging");
      document.body.classList.remove("tree-dragging");
      clearTreeDropMarks();
      if (rootDrop) rootDrop.remove();
      if (!active) { select(node.id); return; }
      if (!drop) return;
      const ok = moveNodeTo(node.id, drop.id, drop.zone);
      if (ok) {
        state.selectedId = node.id;
        if (drop.zone === "inside" && drop.id) {
          const c = Array.from(ui.collapsedTree || []).filter((x) => x !== drop.id);
          ui.collapsedTree = c; saveUiState();
        }
        commit("调整层级 " + node.tag);
      } else {
        toast("不能移入自身或子元素内部", true);
      }
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function renderTree() {
    const box = $("#tree");
    box.innerHTML = "";
    if (!ui.collapsedTree) ui.collapsedTree = [];
    const collapsed = ui.collapsedTree;

    function rowHtml(node, depth, rank, total, hasChildren) {
      const isCol = isContainerNode(node);
      return '<span class="tree-caret' + (hasChildren ? "" : " placeholder") + (collapsed.includes(node.id) ? " collapsed" : "") +
        '" data-caret="' + node.id + '">' + I.svg("chevronDown", 12) + "</span>" +
        I.svg(I.forTag(node.tag), 14) +
        '<span class="tree-tag">&lt;' + node.tag + "&gt;</span>" +
        '<span class="tree-label">' + escHtml((node.text || node.label || "").slice(0, 18)) + "</span>" +
        (depth > 0 ? '<span class="tree-depth" data-tip="嵌套深度 L' + depth + '">L' + depth + "</span>" : "") +
        (total > 1 ? '<span class="tree-z" data-tip="层叠顺序：第 ' + rank + " 层 / 共 " + total + ' 层（数字越大越靠上）">' + rank + "/" + total + "</span>" : "") +
        '<span class="tree-acts">' +
        '<button type="button" class="icon-btn" data-tree-act="front" data-tip="置顶"></button>' +
        '<button type="button" class="icon-btn" data-tree-act="back" data-tip="置底"></button>' +
        (depth > 0 ? '<button type="button" class="icon-btn" data-tree-act="outdent" data-tip="提升一级"></button>' : "") +
        "</span>";
    }

    function walk(nodes, depth) {
      const ordered = sortedSiblings(nodes);
      // top-most (last) renders first, like Figma layers
      for (let i = ordered.length - 1; i >= 0; i--) {
        const node = ordered[i];
        const kids = node.children || [];
        const row = document.createElement("div");
        row.className = "tree-row" + (node.id === state.selectedId ? " active" : "");
        row.dataset.id = node.id;
        row.style.paddingLeft = (4 + depth * 12) + "px";
        const realRank = ordered.indexOf(node) + 1;
        row.innerHTML = rowHtml(node, depth, realRank, nodes.length, kids.length > 0);
        const acts = row.querySelectorAll("[data-tree-act]");
        Array.from(acts).forEach((b) => {
          const map = { front: "bringFront", back: "sendBack", outdent: "outdent" };
          b.innerHTML = I.svg(map[b.dataset.treeAct], 12);
        });
        row.querySelector(".tree-caret").addEventListener("click", (e) => {
          e.stopPropagation();
          if (!kids.length) return;
          if (collapsed.includes(node.id)) ui.collapsedTree = collapsed.filter((x) => x !== node.id);
          else ui.collapsedTree = collapsed.concat([node.id]);
          saveUiState();
          renderTree();
        });
        row.addEventListener("pointerdown", (ev) => onTreeRowPointerDown(ev, node, row));
        box.appendChild(row);
        if (kids.length && !collapsed.includes(node.id)) walk(kids, depth + 1);
      }
    }
    walk(state.doc.nodes, 0);
    $("#tree-count").textContent = allNodes().length + " 个元素 · 顶层在上";
  }

  /* ---------- API & toolbar ---------- */
  async function api(path, options) {
    const resp = await fetch(path, options);
    const ct = resp.headers.get("content-type") || "";
    const data = ct.includes("application/json") ? await resp.json().catch(() => null) : await resp.text();
    if (!resp.ok) throw new Error((data && data.error) || ("请求失败 " + resp.status));
    return data;
  }

  function toast(msg, isError) {
    const el = $("#toast");
    el.textContent = msg;
    el.className = "toast show" + (isError ? " error" : "");
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.className = "toast"; }, 2600);
  }

  function updateStatus() {
    const el = $("#status");
    el.textContent = (state.dirty ? "● " : "✓ ") + allNodes().length;
    el.dataset.tip = (state.dirty ? "有未保存修改" : "已保存") + " · " + allNodes().length + " 个元素";
    el.classList.toggle("dirty", state.dirty);
    $("#element-count").textContent = allNodes().length + " 元素";
  }

  /* ---------- unified menu ---------- */
  function openMenu() {
    const menu = $("#main-menu"), btn = $("#main-menu-btn");
    if (!menu) return;
    $$("#main-menu .has-sub.open").forEach((x) => x.classList.remove("open"));
    renderMenuLists();
    menu.hidden = false;
    if (btn) btn.setAttribute("aria-expanded", "true");
  }
  function closeMenu() {
    const menu = $("#main-menu"), btn = $("#main-menu-btn");
    if (!menu) return;
    menu.hidden = true;
    $$("#main-menu .has-sub.open").forEach((x) => x.classList.remove("open"));
    if (btn) btn.setAttribute("aria-expanded", "false");
  }
  function toggleMenu() {
    const menu = $("#main-menu");
    if (menu && !menu.hidden) closeMenu(); else openMenu();
  }
  function renderMenuLists() {
    const nameEl = $("#menu-project-name");
    if (nameEl && state.doc) nameEl.textContent = state.doc.name || "未命名项目";
    const platTag = $("#menu-project-platform");
    if (platTag && state.doc) platTag.textContent = ((currentPlatform() || {}).label) || "HTML / CSS";

    const tp = $("#menu-templates");
    if (tp) {
      tp.innerHTML = state.catalog.length ? state.catalog.map((t) => {
        const active = state.doc && state.doc.key === t.key;
        return '<button type="button" class="fly-item' + (active ? " active" : "") + '" data-menu-template="' + escHtml(t.key) + '">' +
          '<span class="fly-ico" data-icon="layout" data-size="14"></span>' +
          '<span class="fly-label">' + escHtml(t.name) + '</span>' +
          (active ? '<span class="fly-ico" data-icon="check" data-size="13"></span>' : '<span class="fly-kind">' + escHtml(t.category || "模板") + '</span>') +
          "</button>";
      }).join("") : '<div class="fly-empty">暂无可用模板</div>';
      hydrateIcons("#menu-templates");
    }
    const pj = $("#menu-projects");
    if (pj) {
      pj.innerHTML = state.projects.length ? state.projects.map((p) =>
        '<button type="button" class="fly-item" data-menu-project="' + escHtml(p) + '"><span class="fly-ico" data-icon="box" data-size="14"></span><span class="fly-label">' + escHtml(p) + "</span></button>"
      ).join("") : '<div class="fly-empty">还没有保存过项目<br/>新建项目后按 Ctrl+S 保存</div>';
      hydrateIcons("#menu-projects");
    }
  }

  /* ---------- new project dialog: pick language / platform ---------- */
  const np = { selected: "html", open: false };

  function openNewProjectDialog(defaultPlatform) {
    const cur = defaultPlatform || (state.doc && state.doc.platform) || "html";
    np.selected = (P.has(cur) && P.get(cur).status === "ready") ? cur : "html";
    renderPlatformCards();
    const nameEl = $("#np-name");
    if (nameEl) nameEl.value = "";
    const mask = $("#new-project-modal");
    if (mask) mask.hidden = false;
    np.open = true;
    setTimeout(() => { if (nameEl) nameEl.focus(); }, 30);
  }

  function closeNewProjectDialog() {
    const mask = $("#new-project-modal");
    if (mask) mask.hidden = true;
    np.open = false;
  }

  function renderPlatformCards() {
    const box = $("#np-platforms");
    if (!box) return;
    box.innerHTML = P.groupsByCategory().map((g) => {
      const cards = g.items.map((p) => {
        const planned = p.status !== "ready";
        const sel = !planned && p.key === np.selected;
        return '<button type="button" class="np-card' + (sel ? " selected" : "") + (planned ? " planned" : "") +
          '" data-platform="' + p.key + '"' + (planned ? ' aria-disabled="true"' : "") + ' style="--pc:' + p.color + '">' +
          '<span class="np-mark">' + escHtml(p.mark) + "</span>" +
          '<span class="np-info"><span class="np-name">' + escHtml(p.label) +
          (planned ? '<span class="np-tag">即将支持</span>' : "") + "</span>" +
          '<span class="np-desc">' + escHtml(p.desc) + "</span></span>" +
          '<span class="np-check">' + I.svg("check", 11) + "</span></button>";
      }).join("");
      return '<div class="np-group"><div class="np-group-name">' + escHtml(g.name) +
        '</div><div class="np-grid">' + cards + "</div></div>";
    }).join("");
    updateDialogHint();
  }

  function updateDialogHint() {
    const p = P.get(np.selected);
    const hint = $("#np-hint");
    if (hint) hint.textContent = p
      ? "将创建「" + p.label + "」项目，组件面板同步切换为 " + p.label + " 组件库"
      : "";
    $$("#np-platforms .np-card").forEach((c) => {
      c.classList.toggle("selected", !c.classList.contains("planned") && c.dataset.platform === np.selected);
    });
  }

  function createProjectFromDialog() {
    const p = P.get(np.selected);
    if (!p || p.status !== "ready") { toast("该平台还在规划中，请选择已支持的语言", true); return; }
    const name = (($("#np-name") || {}).value || "").trim() || "未命名项目";
    state.doc = null; // brand new project: do not inherit the previous platform
    loadDoc({
      schemaVersion: 1, key: "blank", name: name, platform: p.key,
      canvas: { width: 1200, height: 900, background: "#ffffff" }, i18n: {}, nodes: []
    });
    const pn = $("#project-name");
    if (pn) pn.value = "";
    closeNewProjectDialog();
    renderMenuLists();
    renderCanvasProps();
    toast("已新建 " + p.label + " 项目「" + name + "」，组件面板已切换为 " + p.label + " 组件库");
  }

  function bindMenu() {
    const btn = $("#main-menu-btn");
    const menu = $("#main-menu");
    if (btn && menu) {
      btn.addEventListener("click", (e) => { e.stopPropagation(); toggleMenu(); });
      menu.addEventListener("click", (e) => {
        const sub = e.target.closest(".has-sub");
        if (sub && !e.target.closest(".fly-item")) {
          e.stopPropagation();
          const wasOpen = sub.classList.contains("open");
          $$("#main-menu .has-sub.open").forEach((x) => x.classList.remove("open"));
          if (!wasOpen) sub.classList.add("open");
          return;
        }
        const tpl = e.target.closest("[data-menu-template]");
        if (tpl) {
          const t = state.templates[tpl.dataset.menuTemplate];
          if (t) {
            if (state.dirty && !confirm("当前有未保存的修改，确定切换模板吗？")) return;
            loadDoc(t);
            renderMenuLists();
            renderCanvasProps();
            closeMenu();
            toast("已载入模板：" + t.name + "（保持 " + ((currentPlatform() || {}).label || "当前") + " 平台）");
          }
          return;
        }
        const pj = e.target.closest("[data-menu-project]");
        if (pj) { openSavedProject(pj.dataset.menuProject); return; }
        const item = e.target.closest(".menu-row:not(.has-sub)");
        if (!item) return;
        switch (item.id) {
          case "mi-new": closeMenu(); openNewProjectDialog(); break;
          case "mi-save": closeMenu(); saveProject(); break;
          case "mi-preview": closeMenu(); preview(); break;
          case "mi-export-code": closeMenu(); exportCode(); break;
          case "mi-export-json": closeMenu(); exportProject(); break;
          case "mi-cmd": closeMenu(); copyCommand(); break;
        }
      });
      document.addEventListener("pointerdown", (e) => {
        if (!menu.hidden && !e.target.closest("#menu-wrap")) closeMenu();
      });
    }
    const mask = $("#new-project-modal");
    if (mask) {
      mask.addEventListener("pointerdown", (e) => { if (e.target === mask) closeNewProjectDialog(); });
      const cards = $("#np-platforms");
      if (cards) cards.addEventListener("click", (e) => {
        const card = e.target.closest(".np-card");
        if (!card) return;
        const p = P.get(card.dataset.platform);
        if (!p) return;
        if (p.status !== "ready") { toast("「" + p.label + "」组件库已预置，导出接入排在后续版本", false); return; }
        np.selected = p.key;
        updateDialogHint();
      });
      const closeBtn = $("#np-close"), cancelBtn = $("#np-cancel"), createBtn = $("#np-create"), nameEl = $("#np-name");
      if (closeBtn) closeBtn.addEventListener("click", closeNewProjectDialog);
      if (cancelBtn) cancelBtn.addEventListener("click", closeNewProjectDialog);
      if (createBtn) createBtn.addEventListener("click", createProjectFromDialog);
      if (nameEl) nameEl.addEventListener("keydown", (e) => { if (e.key === "Enter") createProjectFromDialog(); });
    }
    const chip = $("#platform-chip");
    if (chip) chip.addEventListener("click", () => openNewProjectDialog());
    const sw = $("#palette-switch");
    if (sw) sw.addEventListener("click", () => openNewProjectDialog());
  }

  async function loadTemplates() {
    try {
      const data = await api("/api/templates");
      state.catalog = data.catalog || [];
      state.templates = data.templates || {};
      buildTemplateCards();
      if (state.catalog.length) {
        loadDoc(state.templates[state.catalog[0].key]);
      } else {
        loadDoc({ name: "空白画布", platform: "html", canvas: { width: 1200, height: 900, background: "#ffffff" }, nodes: [] });
      }
      renderMenuLists();
      await loadProjects();
    } catch (err) {
      toast("模板加载失败：" + err.message, true);
      loadDoc({ name: "空白画布", platform: "html", canvas: { width: 1200, height: 900, background: "#ffffff" }, nodes: [] });
    }
  }

  async function loadProjects() {
    try {
      state.projects = await api("/api/projects");
      renderMenuLists();
    } catch (e) {}
  }

  async function openSavedProject(name) {
    if (!name) return;
    try {
      const doc = await api("/api/projects/" + encodeURIComponent(name));
      loadDoc(doc);
      const pn = $("#project-name");
      if (pn) pn.value = name;
      closeMenu();
      renderMenuLists();
      renderCanvasProps();
      toast("已打开项目：" + name + "（" + ((P.get(doc.platform) || {}).label || "HTML / CSS") + "）");
    } catch (err) { toast("打开失败：" + err.message, true); }
  }

  async function saveProject() {
    let name = $("#project-name").value.trim();
    if (!name) name = state.doc.name.replace(/[^\w\u4e00-\u9fa5-]+/g, "-").toLowerCase() || "my-page";
    try {
      await api("/api/projects/" + encodeURIComponent(name), {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(state.doc)
      });
      const pn = $("#project-name");
      if (pn) pn.value = name;
      state.dirty = false;
      updateStatus();
      await loadProjects();
      renderMenuLists();
      toast("已保存项目：" + name);
    } catch (err) { toast("保存失败：" + err.message, true); }
  }

  function exportProject() {
    X.download((state.doc.name || "page") + ".project.json", JSON.stringify(state.doc, null, 2), "application/json");
    toast("已导出 project.json，可交给生成器生成多语言前端");
  }

  function exportCode() {
    const info = currentPlatform();
    const lang = P.exportLang(state.doc.platform);
    if (!lang) {
      toast("「" + ((info || {}).label || "当前平台") + "」的代码导出还在接入中，目前支持 HTML/CSS、Vue、React、TSX、Svelte、Tailwind", true);
      return;
    }
    const locales = Object.keys(state.doc.i18n || {});
    const out = X.exportCode(state.doc, lang, locales);
    X.download(out.filename, out.content);
    toast("已导出 " + out.filename + "（" + ((info || {}).label || lang) + "）");
  }

  function preview() {
    const html = X.exportHtml(state.doc, "html", []);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
  }

  function copyCommand() {
    const lang = P.exportLang(state.doc.platform);
    if (!lang) { toast("当前平台暂不支持生成器导出，请切换到 Web 语言", true); return; }
    const locales = Object.keys(state.doc.i18n || {});
    let cmd = "python scripts/generate.py --from-json <project.json> --lang " + lang + " -o ./output";
    if (locales.length) cmd += " --locales " + locales.join(",");
    if (navigator.clipboard) navigator.clipboard.writeText(cmd).then(() => toast("已复制生成命令（" + lang + "）"));
    else toast(cmd);
  }

  function setLeftPanel(panel) {
    ui.leftPanel = panel;
    ui.leftOpen = true;
    if (panel === "ai" && ui.leftW < 260) ui.leftW = 264;
    applyUiState(); saveUiState();
    if (panel === "tree") renderTree();
    if (panel === "templates") buildTemplateCards();
    if (panel === "mcp") renderMcpPanel();
    if (panel === "ai") renderAiPanel();
  }
  function toggleLeft(open) {
    ui.leftOpen = open === undefined ? !ui.leftOpen : !!open;
    applyUiState(); saveUiState();
  }
  function toggleRight(open) {
    ui.rightOpen = open === undefined ? !ui.rightOpen : !!open;
    applyUiState(); saveUiState();
  }

  function bindPanels() {
    const docTitleEl = $("#doc-title");
    if (docTitleEl) {
      docTitleEl.addEventListener("input", () => {
        state.doc.name = docTitleEl.value;
        document.title = (docTitleEl.value || "未命名项目") + " · ZBQ_AI 低代码画板";
        const mn = $("#menu-project-name");
        if (mn) mn.textContent = docTitleEl.value || "未命名项目";
        state.dirty = true;
        updateStatus();
      });
    }
    $$("#dock .dock-btn[data-panel]").forEach((b) => b.addEventListener("click", () => {
      if (ui.leftOpen && ui.leftPanel === b.dataset.panel) toggleLeft(false);
      else setLeftPanel(b.dataset.panel);
    }));
    $$("#dock .dock-btn[data-action]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.action === "collapse") toggleLeft(false);
      if (b.dataset.action === "shortcuts") toast("A 组件 · Z 结构 · T 模板 · M MCP · I AI 生成 · [ / ] 下移 / 上移一层 · Shift+[ / ] 置底 / 置顶 · Ctrl+B 左栏 · Ctrl+Shift+B 右栏");
    }));
    const mcpView = $("#view-mcp");
    if (mcpView) mcpView.addEventListener("click", (e) => {      const cp = e.target.closest("[data-copy]");
      if (cp) {
        const text = cp.dataset.copy === "http" ? (($("#mcp-http") || {}).textContent || "") : (live.stdioJson || "");
        if (navigator.clipboard && text) navigator.clipboard.writeText(text).then(
          () => toast(cp.dataset.copy === "http" ? "已复制 HTTP MCP 地址" : "已复制 stdio MCP 配置"),
          () => toast("复制失败", true)
        );
        else toast("剪贴板不可用", true);
        return;
      }
      if (e.target.closest("#mcp-refresh")) { renderMcpPanel(); return; }
      if (e.target.closest("#mcp-demo")) {
        api("/api/canvas/demo", { method: "POST" }).then((r) => {
          if (r && r.busy) toast("演示正在进行中…");
          else toast("开始演示：观察画布逐个绘制元素");
        }).catch((err) => toast("演示启动失败：" + err.message, true));
      }
    });
    $("#tree").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-tree-act]");
      if (!btn) return;
      const row = btn.closest(".tree-row");
      if (row) state.selectedId = row.dataset.id;
      doAction(btn.dataset.treeAct);
    });
    $("#tree-expand").addEventListener("click", () => { ui.collapsedTree = []; saveUiState(); renderTree(); });
    $("#tree-collapse").addEventListener("click", () => {
      ui.collapsedTree = allNodes().filter((x) => (x.node.children || []).length).map((x) => x.node.id);
      saveUiState(); renderTree();
    });
    $("#layer-bar").addEventListener("click", (e) => {
      const b = e.target.closest("[data-layer-act]");
      if (b) { doAction(b.dataset.layerAct); return; }
      const c = e.target.closest("[data-pick-id]");
      if (c) select(c.dataset.pickId);
    });
    $("#left-collapse").addEventListener("click", () => toggleLeft(false));
    const leftReopen = $("#left-reopen");
    if (leftReopen) leftReopen.addEventListener("click", () => toggleLeft(true));
    $("#left-toggle").addEventListener("click", () => toggleLeft());
    $("#right-collapse").addEventListener("click", () => toggleRight(false));
    $("#right-reopen").addEventListener("click", () => toggleRight(true));
    $("#right-toggle").addEventListener("click", () => toggleRight());
    $("#view-grid").addEventListener("click", () => { ui.paletteView = "grid"; applyUiState(); saveUiState(); });
    $("#view-list").addEventListener("click", () => { ui.paletteView = "list"; applyUiState(); saveUiState(); });
    $("#groups-toggle").addEventListener("click", () => {
      const groups = Array.from($("#palette").querySelectorAll(".palette-group"));
      const anyOpen = groups.some((g) => !g.classList.contains("collapsed"));
      groups.forEach((g) => g.classList.toggle("collapsed", anyOpen));
      ui.collapsedGroups = anyOpen ? groups.map((g) => g.dataset.group) : [];
      saveUiState();
    });
    bindAi();
  }

  function bindTooltips() {
    const tip = $("#fk-tip");
    let timer = null, active = null;
    function hide() { clearTimeout(timer); tip.hidden = true; active = null; }
    function show(target) {
      if (drag || longPress) return;
      const item = target.dataset.tipItem;
      if (item) {
        const parts = item.split("|");
        const badge = parts[2] || ("<" + parts[0] + ">");
        tip.innerHTML = '<div class="tip-main">' + I.svg(I.forTag(parts[0]), 14) +
          '<span class="tip-tag">' + escHtml(badge) + "</span><span>" + escHtml(parts[1]) + "</span></div>" +
          '<div class="tip-sub">长按拖入画板 · 单击快速插入</div>';
      } else {
        tip.textContent = target.dataset.tip;
      }
      tip.hidden = false;
      const r = target.getBoundingClientRect();
      const t = tip.getBoundingClientRect();
      const atSide = !!target.closest("#dock, #palette, .side-panel, .edge-handle");
      let x = atSide ? r.right + 8 : r.left + r.width / 2 - t.width / 2;
      let y = atSide ? r.top + r.height / 2 - t.height / 2 : r.bottom + 8;
      x = Math.max(6, Math.min(x, window.innerWidth - t.width - 6));
      y = Math.max(6, Math.min(y, window.innerHeight - t.height - 6));
      tip.style.left = x + "px";
      tip.style.top = y + "px";
    }
    document.addEventListener("pointerover", (e) => {
      const t = e.target.closest("[data-tip], [data-tip-item]");
      if (!t || t === active) return;
      hide();
      active = t;
      timer = setTimeout(() => { if (active === t) show(t); }, 320);
    });
    document.addEventListener("pointerout", (e) => {
      const t = e.target.closest("[data-tip], [data-tip-item]");
      if (t && t === active && !t.contains(e.relatedTarget)) hide();
    });
    document.addEventListener("focusin", (e) => {
      const t = e.target.closest("[data-tip], [data-tip-item]");
      if (t) { hide(); active = t; show(t); }
    });
    document.addEventListener("focusout", hide);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("keydown", hide);
  }

  function bindResizers() {
    const left = document.createElement("div");
    left.className = "resizer resizer-left";
    $("#left-panel").appendChild(left);
    const right = document.createElement("div");
    right.className = "resizer resizer-right";
    $("#props-panel").appendChild(right);
    function attach(el, side) {
      el.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const pid = e.pointerId, sx = e.clientX;
        const sw = side === "left" ? ui.leftW : ui.rightW;
        function move(ev) {
          if (ev.pointerId !== pid) return;
          const delta = ev.clientX - sx;
          const w = Math.max(176, Math.min(420, side === "left" ? sw + delta : sw - delta));
          if (side === "left") ui.leftW = Math.round(w); else ui.rightW = Math.round(w);
          applyUiState();
        }
        function up() {
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", up);
          saveUiState();
        }
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", up);
      });
    }
    attach(left, "left");
    attach(right, "right");
  }

  function bindToolbar() {
    hydrateIcons();
    applyUiState();
    bindMenu();
    $("#undo-btn").addEventListener("click", undo);
    $("#redo-btn").addEventListener("click", redo);
    $("#grid-toggle").addEventListener("click", () => {
      state.gridEnabled = !state.gridEnabled;
      $("#grid-toggle").classList.toggle("active", state.gridEnabled);
      applyCanvasStyle();
    });
    $("#snap-toggle").addEventListener("click", () => {
      state.snapEnabled = !state.snapEnabled;
      $("#snap-toggle").classList.toggle("active", state.snapEnabled);
    });
    $("#zoom-select").addEventListener("change", (e) => { state.scale = Number(e.target.value); applyCanvasStyle(); renderSelectionBox(); });
    $("#palette-search").addEventListener("input", (e) => {
      $("#palette-search").closest(".palette-search").classList.toggle("has-value", !!e.target.value);
      buildPalette(e.target.value);
    });
    $("#search-clear").addEventListener("click", () => {
      $("#palette-search").value = "";
      $("#palette-search").closest(".palette-search").classList.remove("has-value");
      buildPalette("");
    });
    $$(".prop-tab").forEach((t) => t.addEventListener("click", () => {
      setActiveTab(t.dataset.tab);
      if (t.dataset.tab === "canvas") renderCanvasProps();
    }));
    $("#canvas").addEventListener("pointerdown", (e) => { if (e.target.id === "canvas" || e.target.id === "nodes-layer") select(null); });
    const nodesLayer = $("#nodes-layer");
    nodesLayer.addEventListener("pointerover", (e) => {
      if (document.body.classList.contains("is-dragging")) return;
      const el = e.target && e.target.closest ? e.target.closest(".fk-node") : null;
      setHover(el && nodesLayer.contains(el) ? el.getAttribute("data-fk-id") : null);
    });
    nodesLayer.addEventListener("pointerleave", () => setHover(null));
    $("#selection-box").addEventListener("pointerdown", (e) => {
      const h = e.target.closest("[data-handle]");
      if (h) startResizeDrag(e, h.dataset.handle);
    });
    bindPanels();
    bindTooltips();
    bindResizers();
    document.addEventListener("keydown", onKeyDown);
  }

  /* ---------- live canvas: LLM via MCP draws elements in real time ---------- */
  const live = {
    es: null, active: false, baseDoc: null, events: 0,
    queue: new Set(), raf: 0, idleTimer: null, connected: false, stdioJson: ""
  };

  function nodeEl(id) {
    return document.querySelector('#nodes-layer .fk-node[data-fk-id="' + String(id).replace(/"/g, "") + '"]');
  }

  function setMcpConn(ok) {
    live.connected = ok;
    const dot = $("#mcp-dot"), st = $("#mcp-state");
    if (dot) dot.classList.toggle("online", ok);
    if (st) st.textContent = ok ? "实时通道已连接 · 等待 LLM 调用" : "实时通道未连接（服务离线）";
  }

  function setLiveBadge() {
    const b = $("#live-badge");
    if (b) {
      b.hidden = !live.active;
      const c = $("#live-count");
      if (c) c.textContent = allNodes().length + " 个元素";
    }
    const dockBtn = document.querySelector('#dock [data-panel="mcp"]');
    if (dockBtn) dockBtn.classList.toggle("has-live", live.active);
  }

  function liveEnsureBase() {
    if (live.active) return;
    live.active = true;
    live.baseDoc = clone(state.doc);
    live.events = 0;
    state.dirty = true;
    updateStatus();
    setLiveBadge();
  }

  function liveTouch() {
    live.events++;
    clearTimeout(live.idleTimer);
    live.idleTimer = setTimeout(() => finalizeLive("AI 实时绘制"), 25000);
    setLiveBadge();
  }

  // Collapse one streaming session into a single undo step, then hand control back to the editor.
  function finalizeLive(label) {
    if (!live.active) return;
    clearTimeout(live.idleTimer);
    live.idleTimer = null;
    const base = live.baseDoc;
    live.active = false;
    live.baseDoc = null;
    live.queue.clear();
    if (base && JSON.stringify(base) !== JSON.stringify(state.doc)) {
      state.undo.push({ label: label || "AI 实时绘制", doc: base });
      if (state.undo.length > 60) state.undo.shift();
      state.redo = [];
      state.lastSnapshot = clone(state.doc);
      state.dirty = true;
      updateStatus();
      toast("AI 实时绘制完成 · " + allNodes().length + " 个元素（Ctrl+Z 可整体撤销）");
    }
    setLiveBadge();
  }

  function liveParentList(parentId) {
    if (!parentId) return state.doc.nodes;
    const hit = findNode(parentId);
    if (!hit) return null;
    hit.node.children = hit.node.children || [];
    return hit.node.children;
  }

  function liveOnReset(d) {
    const doc = d && d.doc;
    if (!doc) return;
    liveEnsureBase();
    state.doc = normalizeDoc(doc);
    state.selectedId = null;
    state.hoverId = null;
    state.redo = [];
    state.lastSnapshot = clone(state.doc);
    live.queue.clear();
    syncPlatformUi();
    renderCanvas();
    renderTree();
    renderProperties();
    updateStatus();
    syncDocTitle();
    const vp = $("#canvas-viewport");
    if (vp) vp.scrollTo({ left: 0, top: 0 });
    liveTouch();
  }

  function liveAdd(d) {
    if (!d || !d.node) return;
    liveEnsureBase();
    const list = liveParentList(d.parentId);
    if (!list) return;
    const node = normalizeNode(d.node);
    list.push(node);
    liveTouch();
    scheduleLiveRender([node.id]);
  }

  function liveUpdate(d) {
    if (!d || !d.node) return;
    liveEnsureBase();
    const hit = findNode(d.node.id);
    if (!hit) return;
    const keep = hit.node.children || [];
    const merged = normalizeNode(d.node);
    merged.children = keep;
    Object.keys(hit.node).forEach((k) => { delete hit.node[k]; });
    Object.assign(hit.node, merged);
    liveTouch();
    scheduleLiveRender([merged.id]);
  }

  function liveRemove(d) {
    if (!d || !d.id) return;
    const hit = findNode(d.id);
    if (!hit) return;
    hit.siblings.splice(hit.index, 1);
    if (state.selectedId === d.id) state.selectedId = null;
    liveTouch();
    scheduleLiveRender([]);
  }

  function liveLayout(d) {
    if (!d) return;
    liveEnsureBase();
    const ids = [];
    (d.changes || []).forEach((ch) => {
      const hit = findNode(ch.id);
      if (!hit) return;
      hit.node.x = ch.x;
      hit.node.y = ch.y;
      hit.node.w = ch.w;
      if (ch.h !== undefined) hit.node.h = ch.h;
      ids.push(ch.id);
    });
    if (d.parent && d.parent.id) {
      const p = findNode(d.parent.id);
      if (p) {
        p.node.w = d.parent.w;
        p.node.h = d.parent.h;
        ids.push(p.node.id);
      }
    }
    liveTouch();
    scheduleLiveRender(ids);
  }

  function scheduleLiveRender(ids) {
    (ids || []).forEach((id) => live.queue.add(id));
    if (live.raf) return;
    live.raf = requestAnimationFrame(() => {
      live.raf = 0;
      const list = Array.from(live.queue);
      live.queue.clear();
      liveRender(list);
    });
  }

  function revealNode(x, y, w, h) {
    const vp = $("#canvas-viewport"), canvas = $("#canvas");
    if (!vp || !canvas) return;
    const vr = vp.getBoundingClientRect(), cr = canvas.getBoundingClientRect();
    const s = state.scale;
    const left = cr.left + x * s, top = cr.top + y * s;
    const right = left + w * s, bottom = top + h * s;
    const m = 28;
    let dl = 0, dt = 0;
    if (left < vr.left + m) dl = left - (vr.left + m);
    else if (right > vr.right - m) dl = right - (vr.right - m);
    if (top < vr.top + m) dt = top - (vr.top + m);
    else if (bottom > vr.bottom - m) dt = bottom - (vr.bottom - m);
    if (Math.abs(dl) > 1 || Math.abs(dt) > 1) vp.scrollBy({ left: Math.round(dl), top: Math.round(dt), behavior: "smooth" });
  }

  // “Drawn on canvas” effect: wipe reveal + animated ink stroke tracing the element bounds.
  function playDrawFx(id) {
    const el = nodeEl(id);
    const hit = findNode(id);
    if (!el || !hit) return;
    const n = hit.node;
    const x = n.x + hit.offsetX, y = n.y + hit.offsetY;
    const w = Math.max(4, n.w), h = Math.max(4, n.h == null ? 40 : n.h);
    el.classList.add("is-drawing");
    setTimeout(() => el.classList.remove("is-drawing"), 760);
    const layer = $("#nodes-layer");
    if (layer) {
      const wrap = document.createElement("div");
      wrap.className = "ink-fx";
      wrap.style.left = x + "px";
      wrap.style.top = y + "px";
      wrap.style.width = w + "px";
      wrap.style.height = h + "px";
      wrap.innerHTML = '<svg class="ink-svg" width="' + w + '" height="' + h + '">' +
        '<rect x="1" y="1" width="' + (w - 2) + '" height="' + (h - 2) + '" rx="4" ry="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>' +
        '<span class="ink-tag">&lt;' + escHtml(n.tag) + "&gt;</span>";
      layer.appendChild(wrap);
      const rect = wrap.querySelector("rect");
      let len = (w + h) * 2;
      try { if (rect.getTotalLength) len = rect.getTotalLength(); } catch (e) {}
      rect.style.strokeDasharray = len + " " + len;
      rect.style.strokeDashoffset = String(len);
      requestAnimationFrame(() => requestAnimationFrame(() => { rect.style.strokeDashoffset = "0"; }));
      setTimeout(() => wrap.remove(), 1280);
    }
    revealNode(x, y, w, h);
  }

  function pulseNode(id) {
    const el = nodeEl(id);
    if (!el) return;
    el.classList.remove("is-spotlight");
    void el.offsetWidth;
    el.classList.add("is-spotlight");
    setTimeout(() => el.classList.remove("is-spotlight"), 1000);
  }

  // FLIP: nodes that moved tween from old to new position; brand-new nodes play the draw effect.
  function liveRender(ids) {
    const before = new Map();
    $$("#nodes-layer .fk-node").forEach((el) => before.set(el.getAttribute("data-fk-id"), el.getBoundingClientRect()));
    renderCanvas();
    renderTree();
    if (state.selectedId) renderSelectionBox();
    updateStatus();
    const fresh = [];
    (ids || []).forEach((id) => {
      const el = nodeEl(id);
      if (!el) return;
      const prev = before.get(id);
      if (!prev) { fresh.push(id); return; }
      const cur = el.getBoundingClientRect();
      const dx = (prev.left - cur.left) / state.scale;
      const dy = (prev.top - cur.top) / state.scale;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      el.style.transition = "none";
      el.style.transform = "translate(" + dx.toFixed(2) + "px," + dy.toFixed(2) + "px)";
      requestAnimationFrame(() => {
        el.style.transition = "transform .42s cubic-bezier(.22,1,.36,1)";
        el.style.transform = "translate(0px,0px)";
        setTimeout(() => { el.style.transition = ""; el.style.transform = ""; }, 470);
      });
    });
    fresh.forEach((id) => playDrawFx(id));
  }

  function connectLive() {
    if (!("EventSource" in window)) return;
    let es;
    try { es = new EventSource("/api/canvas/stream"); } catch (e) { return; }
    live.es = es;
    const on = (name, fn) => es.addEventListener(name, (e) => {
      let d = {};
      try { d = JSON.parse(e.data); } catch (err) { return; }
      fn(d);
    });
    es.onopen = () => { setMcpConn(true); aiRefreshStatus(); };
    es.onerror = () => setMcpConn(false);
    on("hello", (d) => {
      setMcpConn(true);
      // restore the last canvas after a page refresh, whether or not a draw is in progress
      if (d && d.doc && (d.doc.nodes || []).length) {
        live.active = !!d.active;
        live.baseDoc = d.active ? null : clone(state.doc);
        state.doc = normalizeDoc(d.doc);
        state.selectedId = null;
        state.lastSnapshot = clone(state.doc);
        syncDocTitle();
        syncPlatformUi();
        renderCanvas(); renderTree(); renderProperties(); updateStatus();
        setLiveBadge();
      }
    });
    on("reset", liveOnReset);
    on("add", liveAdd);
    on("update", liveUpdate);
    on("remove", liveRemove);
    on("layout", liveLayout);
    on("select", (d) => {
      if (!d || !findNode(d.id)) return;
      select(d.id);
      pulseNode(d.id);
      const hit = findNode(d.id);
      if (hit) revealNode(hit.node.x + hit.offsetX, hit.node.y + hit.offsetY, hit.node.w, hit.node.h == null ? 40 : hit.node.h);
    });
    on("commit", (d) => finalizeLive(d && d.label));
    on("notice", (d) => { if (d && d.message) toast(d.message, !!d.error); });
    on("canvas", (d) => {
      if (!d || !d.canvas) return;
      state.doc.canvas = Object.assign({}, state.doc.canvas, d.canvas);
      applyCanvasStyle();
      renderSelectionBox();
    });
    on("rename", (d) => {
      if (!d || !d.name) return;
      state.doc.name = d.name;
      syncDocTitle();
      const mn = $("#menu-project-name");
      if (mn) mn.textContent = d.name;
    });
    on("reorder", (d) => {
      if (!d || !Array.isArray(d.ids)) return;
      liveEnsureBase();
      const map = new Map(state.doc.nodes.map((n) => [n.id, n]));
      const next = [];
      d.ids.forEach((id) => { if (map.has(id)) { next.push(map.get(id)); map.delete(id); } });
      map.forEach((n) => next.push(n));
      state.doc.nodes = next;
      liveTouch();
      scheduleLiveRender([]);
      renderTree();
    });
    on("ai", aiOnEvent);
  }

  /* ---------- Stitch-style AI panel: prompt -> design system -> sections drawn live ---------- */
  const ai = { busy: false, kind: "", llm: { configured: false }, style: "", artKind: "" };
  const AI_KIND_LABELS = { landing: "落地页", poster: "海报", app: "App 界面", dashboard: "数据面板", menu: "菜单", editorial: "专栏排版", brand: "品牌规范" };

  function aiLog(kind, html) {
    const box = $("#ai-log");
    if (!box) return;
    const glyphs = { done: "✓", error: "!", theme: "◐", section: "▸", op: "✎", think: "·" };
    const row = document.createElement("div");
    row.className = "ai-log-row " + kind;
    row.innerHTML = '<span class="ai-bullet">' + (glyphs[kind] || "·") + '</span><span class="ai-txt">' + html + "</span>";
    box.appendChild(row);
    while (box.children.length > 90) box.removeChild(box.firstChild);
    box.scrollTop = box.scrollHeight;
  }

  function aiSetBusy(busy, text) {
    ai.busy = !!busy;
    const run = $("#ai-run"), stop = $("#ai-stop"), prog = $("#ai-progress"), ptxt = $("#ai-progress-text"), rb = $("#ai-refine-btn");
    if (run) run.disabled = ai.busy;
    if (rb) rb.disabled = ai.busy;
    if (stop) stop.hidden = !ai.busy;
    if (prog) prog.hidden = !ai.busy;
    if (ptxt && text) ptxt.textContent = text;
    const dockBtn = document.querySelector('#dock [data-panel="ai"]');
    if (dockBtn) dockBtn.classList.toggle("is-ai-busy", ai.busy);
  }

  function aiEngineText(llm) {
    if (llm && llm.configured) return "引擎：" + llm.model + (llm.source === "env" ? " · 环境变量" : " · 已配置");
    return "引擎：内置离线生成器 · 未配置 LLM";
  }

  async function aiRefreshStatus() {
    let st = null;
    try { st = await api("/api/ai/status"); } catch (e) { st = null; }
    const label = $("#ai-engine-label");
    if (!st) { if (label) label.textContent = "服务离线，无法生成"; return null; }
    ai.llm = st.llm || ai.llm;
    if (label) {
      label.textContent = aiEngineText(st.llm);
      label.classList.toggle("online", !!(st.llm && st.llm.configured));
    }
    const note = $("#ai-cfg-note");
    if (note && st.llm) {
      note.textContent = st.llm.configured
        ? ("当前生效：" + st.llm.model + " @ " + st.llm.baseUrl + "（Key " + (st.llm.keyHint || "已保存") + "）")
        : "未配置时使用内置离线设计引擎，同样边生成边画。";
    }
    if (st.busy) aiSetBusy(true, st.kind === "refine" ? "正在思考如何修改…" : (st.phase === "think" ? "正在理解需求…" : "正在逐块绘制…"));
    else if (ai.busy) aiSetBusy(false);
    return st;
  }

  async function renderAiPanel() {
    hydrateIcons("#view-ai");
    const target = $("#ai-target");
    const info = currentPlatform();
    if (target) target.textContent = "→ " + (info ? info.label : (state.doc.platform || "html"));
    await aiRefreshStatus();
  }

  function aiSwatch(c) { return '<i class="ai-swatch" style="background:' + escHtml(c || "#cbd5e1") + '"></i>'; }

  function aiOnEvent(d) {
    if (!d || !d.type) return;
    const t = d.type;
    const box = $("#ai-log");
    if (t === "start") {
      ai.kind = d.kind || "generate";
      if (ui.leftPanel !== "ai" || !ui.leftOpen) {
        ui.leftPanel = "ai"; ui.leftOpen = true;
        if (ui.leftW < 260) ui.leftW = 264;
        applyUiState(); saveUiState();
      }
      if (box) box.innerHTML = "";
      aiSetBusy(true, d.kind === "refine" ? "正在思考如何修改…" : (d.engine === "llm" ? "已连接 " + (d.model || "LLM") + "，等待输出…" : "内置生成引擎启动…"));
      if (d.kind === "refine") {
        aiLog("op", "微调指令：" + escHtml(d.instruction || ""));
      } else {
        aiLog("think", "开始生成 · " + (d.engine === "llm" ? "LLM " + escHtml(d.model || "") : "内置离线引擎") + (d.width ? " · 画布 " + d.width + "px" : "") + (d.artKind && AI_KIND_LABELS[d.artKind] ? " · 形态：" + AI_KIND_LABELS[d.artKind] : ""));
        const ta = $("#ai-prompt");
        if (ta && d.prompt && ta.value.trim() !== d.prompt) ta.value = d.prompt;
        const dev = $("#ai-device");
        if (dev && d.width) dev.value = String(d.width);
      }
      return;
    }
    if (t === "phase") {
      if (d.text) aiLog("think", escHtml(d.text));
      const pt = $("#ai-progress-text");
      if (pt && d.text) pt.textContent = d.text;
      return;
    }
    if (t === "theme") {
      const th = d.theme || {};
      aiLog("theme", aiSwatch(th.primary) + aiSwatch(th.accent) + aiSwatch(th.bg) + aiSwatch(th.text) +
        " 艺术方向：<b>" + escHtml(th.name || th.style || "custom") + "</b> · 主色 " + escHtml(th.primary || "") + " · 圆角 " + escHtml(String(th.radius == null ? "?" : th.radius)) + "px" + (th.deco && th.deco !== "none" ? " · 装饰 " + escHtml(th.deco) : ""));
      return;
    }
    if (t === "section") {
      aiLog("section", "<b>" + escHtml(d.index + ". " + (d.label || d.stype)) + "</b>" + (d.title ? " " + escHtml(d.title) : "") + "<em>· " + escHtml(String(d.nodes || 0)) + " 个元素</em>");
      const pt = $("#ai-progress-text");
      if (pt) pt.textContent = "已绘制 " + d.index + " 个区块：" + (d.label || d.stype) + "…";
      return;
    }
    if (t === "op") {
      if (d.text) aiLog("op", escHtml(d.text));
      const pt = $("#ai-progress-text");
      if (pt && d.text) pt.textContent = d.text;
      return;
    }
    if (t === "done") {
      aiSetBusy(false);
      if (d.kind === "refine") {
        const msg = "微调完成 · 应用 " + (d.applied || 0) + " 条修改 · " + ((d.ms || 0) / 1000).toFixed(1) + "s";
        aiLog("done", msg);
        toast("AI 微调完成（Ctrl+Z 可整体撤销）");
      } else {
        const msg = "生成完成 · " + (d.sections || 0) + " 个区块 / " + (d.nodes || 0) + " 个元素 · " + ((d.ms || 0) / 1000).toFixed(1) + "s · Ctrl+Z 可整体撤销";
        aiLog("done", msg);
        toast("AI 生成完成 · " + (d.nodes || 0) + " 个元素（Ctrl+Z 可整体撤销）");
      }
      return;
    }
    if (t === "stopped") {
      aiSetBusy(false);
      aiLog("op", "已停止 · 保留已绘制部分（" + (d.nodes || 0) + " 个元素 / " + (d.sections || 0) + " 个区块）");
      toast("已停止生成，已画出的部分保留在画布上");
      return;
    }
    if (t === "error") {
      aiSetBusy(false);
      aiLog("error", "失败：" + escHtml(d.message || "未知错误"));
      toast("AI 生成失败：" + (d.message || "未知错误"), true);
    }
  }

  async function aiRunGenerate() {
    if (ai.busy) return;
    const ta = $("#ai-prompt");
    const prompt = ta ? ta.value.trim() : "";
    if (!prompt) { toast("先描述你想生成的界面，例如：精品手冲咖啡店官网，温暖治愈", true); if (ta) ta.focus(); return; }
    const width = Number(($("#ai-device") || {}).value) || 1200;
    const body = { prompt: prompt, width: width, platform: state.doc.platform || "html", engine: "auto" };
    if (ai.style) body.style = ai.style;
    if (ai.artKind && ai.artKind !== "auto") body.kind = ai.artKind;
    try {
      const r = await api("/api/ai/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (r && r.started) aiSetBusy(true, r.engine === "llm" ? "正在调用模型…" : "正在分析需求…");
    } catch (e) { toast(e.message || "生成失败", true); }
  }

  async function aiRunRefine() {
    if (ai.busy) return;
    const input = $("#ai-refine-input");
    const instruction = input ? input.value.trim() : "";
    if (!instruction) { toast("输入修改意见，例如：把主色改成橙色", true); if (input) input.focus(); return; }
    try {
      const r = await api("/api/ai/refine", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ instruction: instruction, engine: "auto" }) });
      if (r && r.started) { aiSetBusy(true, "正在理解修改意见…"); if (input) input.value = ""; }
    } catch (e) { toast(e.message || "微调失败", true); }
  }

  function bindAi() {
    const kinds = $("#ai-kinds");
    if (kinds) kinds.addEventListener("click", (e) => {
      const chip = e.target.closest(".ai-chip");
      if (!chip) return;
      $$("#ai-kinds .ai-chip").forEach((c) => c.classList.toggle("active", c === chip));
      ai.artKind = chip.dataset.kind || "auto";
    });
    const styles = $("#ai-styles");
    if (styles) styles.addEventListener("click", (e) => {
      const chip = e.target.closest(".ai-chip");
      if (!chip) return;
      const on = !chip.classList.contains("active");
      $$("#ai-styles .ai-chip").forEach((c) => c.classList.toggle("active", c === chip && on));
      ai.style = on ? chip.dataset.style : "";
    });
    const run = $("#ai-run");
    if (run) run.addEventListener("click", aiRunGenerate);
    const stop = $("#ai-stop");
    if (stop) stop.addEventListener("click", () => {
      api("/api/ai/stop", { method: "POST" }).then((r) => { if (r && r.ok) toast("正在停止生成…"); }).catch((e) => toast(e.message, true));
    });
    const rb = $("#ai-refine-btn"), ri = $("#ai-refine-input");
    if (rb) rb.addEventListener("click", aiRunRefine);
    if (ri) ri.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); aiRunRefine(); } });
    const sb = $("#ai-settings-btn"), sp = $("#ai-settings");
    if (sb && sp) sb.addEventListener("click", () => { sp.hidden = !sp.hidden; hydrateIcons("#view-ai"); });
    const cb = $("#ai-cfg-save");
    if (cb) cb.addEventListener("click", async () => {
      const body = {
        baseUrl: ($("#ai-cfg-base") || {}).value || "",
        apiKey: ($("#ai-cfg-key") || {}).value || "",
        model: ($("#ai-cfg-model") || {}).value || ""
      };
      try {
        const r = await api("/api/ai/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if ($("#ai-cfg-key")) $("#ai-cfg-key").value = "";
        toast(r.llm.configured ? "已保存模型设置：" + r.llm.model : "已保存，但配置还不完整（需要 Base URL、API Key、模型）", !r.llm.configured);
        await aiRefreshStatus();
      } catch (e) { toast("保存失败：" + e.message, true); }
    });
    const cc = $("#ai-cfg-clear");
    if (cc) cc.addEventListener("click", async () => {
      try {
        await api("/api/ai/config", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clear: true }) });
        toast("已清除 LLM 设置，将使用内置离线引擎");
        await aiRefreshStatus();
      } catch (e) { toast("清除失败：" + e.message, true); }
    });
  }

  async function renderMcpPanel() {
    const box = $("#view-mcp");
    hydrateIcons("#view-mcp");
    setMcpConn(live.connected);
    let cfg = null;
    try { cfg = await api("/api/canvas/mcp-config"); } catch (e) { cfg = null; }
    const httpEl = $("#mcp-http"), stdioEl = $("#mcp-stdio");
    if (!cfg) {
      if (httpEl) httpEl.textContent = "服务离线，无法获取配置";
      return;
    }
    if (httpEl) httpEl.textContent = cfg.http.url;
    live.stdioJson = JSON.stringify({
      mcpServers: { "front-kits-lowcode": { command: cfg.stdio.command, args: cfg.stdio.args, env: cfg.stdio.env } }
    }, null, 2);
    if (stdioEl) stdioEl.textContent = live.stdioJson;
    const cnt = $("#mcp-tool-count");
    if (cnt) cnt.textContent = String((cfg.tools || []).length);
    const toolsEl = $("#mcp-tools");
    if (toolsEl) {
      toolsEl.innerHTML = (cfg.tools || []).map((t) => {
        const first = String(t.description || "").split("。")[0];
        return '<div class="mcp-tool" data-tip="' + escHtml(t.description) + '"><code>' + escHtml(t.name) + "</code><span>" + escHtml(first) + "</span></div>";
      }).join("");
    }
    hydrateIcons("#view-mcp");
  }

  function onKeyDown(e) {
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    const editing = ["INPUT", "TEXTAREA", "SELECT"].includes(tag) || document.activeElement?.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key === "\\") {
      e.preventDefault();
      const minimized = !ui.leftOpen && !ui.rightOpen;
      toggleLeft(minimized); toggleRight(minimized); return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
      e.preventDefault();
      e.shiftKey ? toggleRight() : toggleLeft(); return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveProject(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
    if (editing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") { e.preventDefault(); doAction("duplicate"); return; }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && state.selectedId) {
      if (e.key === "]" || e.key === "}") { e.preventDefault(); doAction(e.shiftKey ? "front" : "forward"); return; }
      if (e.key === "[" || e.key === "{") { e.preventDefault(); doAction(e.shiftKey ? "back" : "backward"); return; }
    }
    if (e.key === "Escape") {
      if (np.open) { closeNewProjectDialog(); e.preventDefault(); return; }
      const menu = $("#main-menu");
      if (menu && !menu.hidden) { closeMenu(); e.preventDefault(); return; }
      toggleLeft(false); return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = e.key.toLowerCase();
      if (k === "a") { e.preventDefault(); setLeftPanel("components"); return; }
      if (k === "z") { e.preventDefault(); setLeftPanel("tree"); return; }
      if (k === "t") { e.preventDefault(); setLeftPanel("templates"); return; }
      if (k === "m") { e.preventDefault(); setLeftPanel("mcp"); return; }
      if (k === "i") { e.preventDefault(); setLeftPanel("ai"); return; }
      if (k === "n") { e.preventDefault(); openNewProjectDialog(); return; }
    }
    if (["Delete", "Backspace"].includes(e.key)) { e.preventDefault(); doAction("delete"); return; }
    if (state.selectedId && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      const hit = findNode(state.selectedId);
      if (!hit) return;
      const step = e.shiftKey ? 10 : 1;
      if (e.key === "ArrowUp") hit.node.y -= step;
      if (e.key === "ArrowDown") hit.node.y += step;
      if (e.key === "ArrowLeft") hit.node.x -= step;
      if (e.key === "ArrowRight") hit.node.x += step;
      commit("微调位置");
    }
  }

  async function init() {
    buildPalette("");
    bindToolbar();
    bindPropertyEvents();
    setActiveTab("basic");
    await loadTemplates();
    try { const h = await api("/api/health"); $("#service-status").dataset.tip = "服务在线 · " + (h.port || "4310"); }
    catch (e) { $("#service-status").classList.add("offline"); $("#service-status").dataset.tip = "离线模式"; }
    connectLive();
    aiRefreshStatus();
  }

  global.FKEditor = {
    init: init, state: state, loadDoc: loadDoc, computeSnap: computeSnap, findNode: findNode, allNodes: allNodes,
    doAction: doAction, moveNodeTo: moveNodeTo, live: live, finalizeLive: finalizeLive, renderMcpPanel: renderMcpPanel
  };
  document.addEventListener("DOMContentLoaded", init);
})(window);
