#!/usr/bin/env python3
"""Front Kits generator: render layout templates or low-code project JSON into frontend code.

Supported --lang targets: html, vue, react, tsx, svelte, tailwind.
Supported --locales: comma-separated locale codes, e.g. zh-CN,en-US.
"""

from __future__ import annotations

import argparse
import html as html_lib
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

SKILL_ROOT = Path(__file__).resolve().parent.parent
TEMPLATES_DIR = SKILL_ROOT / "assets" / "templates"
CATALOG_PATH = TEMPLATES_DIR / "catalog.json"

VOID_TAGS = {
    "area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "param", "source", "track", "wbr",
}

REACT_ATTR_MAP = {
    "class": "className",
    "for": "htmlFor",
    "tabindex": "tabIndex",
    "readonly": "readOnly",
    "autofocus": "autoFocus",
    "maxlength": "maxLength",
    "minlength": "minLength",
    "colspan": "colSpan",
    "rowspan": "rowSpan",
    "srcset": "srcSet",
    "alt": "alt",
    "stroke-width": "strokeWidth",
    "stroke-linecap": "strokeLinecap",
    "stroke-linejoin": "strokeLinejoin",
    "fill-rule": "fillRule",
    "clip-rule": "clipRule",
    "accept-charset": "acceptCharset",
    "http-equiv": "httpEquiv",
}

CAMEL_RE = re.compile(r"([A-Z])")


def camel_to_kebab(name: str) -> str:
    if name.startswith("--"):
        return name
    return CAMEL_RE.sub(lambda m: "-" + m.group(1).lower(), name)


def style_to_str(style: Any) -> str:
    if not style:
        return ""
    if isinstance(style, str):
        return style.strip()
    parts = []
    for k, v in style.items():
        if v is None or v == "":
            continue
        key = camel_to_kebab(str(k))
        val = str(v)
        if isinstance(v, (int, float)) and key not in {
            "opacity", "z-index", "font-weight", "line-height", "flex", "flex-grow",
            "flex-shrink", "order", "zoom", "grid-row", "grid-column",
        }:
            val = f"{val}px"
        parts.append(f"{key}: {val}")
    return "; ".join(parts)


def style_to_obj(style: Any) -> dict[str, str]:
    if isinstance(style, str):
        out = {}
        for item in style.split(";"):
            if ":" in item:
                k, v = item.split(":", 1)
                out[k.strip()] = v.strip()
        return out
    return {camel_to_kebab(str(k)): str(v) for k, v in (style or {}).items() if v not in (None, "")}


def esc_attr(value: Any) -> str:
    return html_lib.escape(str(value), quote=True)


def attrs_to_str(attrs: dict[str, Any] | None, lang: str) -> str:
    result = []
    for k, v in (attrs or {}).items():
        if v is None or v is False:
            continue
        key = REACT_ATTR_MAP.get(k, k) if lang in ("react", "tsx") else k
        if v is True:
            result.append(key if lang in ("react", "tsx") else f'{key}="{key}"')
        else:
            result.append(f'{key}="{esc_attr(v)}"')
    return " ".join(result)


def z_value(node: dict[str, Any]) -> float:
    try:
        raw = (node.get("style") or {}).get("zIndex")
        return float(raw) if raw not in (None, "") else float("-inf")
    except (TypeError, ValueError):
        return float("-inf")


def stack_sorted(nodes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Stable stacking order: explicit z-index wins, otherwise DOM order (later = on top)."""
    return [n for _, n in sorted(enumerate(nodes or []), key=lambda p: (z_value(p[1]), p[0]))]


def normalize_node(node: dict[str, Any], parent_id: str | None = None) -> dict[str, Any]:
    nid = str(node.get("id") or f"n{abs(hash(json.dumps(node, sort_keys=True, ensure_ascii=False))) % 1000000}")
    out = {
        "id": nid,
        "parent": parent_id,
        "tag": str(node.get("tag") or "div").lower(),
        "label": node.get("label") or node.get("tag") or "div",
        "text": node.get("text") or "",
        "html": node.get("html") or "",
        "i18nKey": node.get("i18nKey"),
        "attrs": dict(node.get("attrs") or {}),
        "style": dict(node.get("style") or {}),
        "x": float(node.get("x", 0)),
        "y": float(node.get("y", 0)),
        "w": float(node.get("w", 160)),
        "h": float(node.get("h", 40)) if node.get("h") is not None else None,
    }
    out["children"] = [normalize_node(c, nid) for c in stack_sorted(node.get("children") or [])]
    return out


def normalize_doc(doc: dict[str, Any]) -> dict[str, Any]:
    canvas = dict(doc.get("canvas") or {})
    canvas.setdefault("width", 1200)
    canvas.setdefault("height", 900)
    canvas.setdefault("background", "#ffffff")
    return {
        "schemaVersion": 1,
        "key": doc.get("key", "custom"),
        "name": doc.get("name", "自定义页面"),
        "category": doc.get("category", "自定义"),
        "description": doc.get("description", ""),
        "canvas": canvas,
        "i18n": doc.get("i18n") or {},
        "nodes": [normalize_node(n) for n in stack_sorted(doc.get("nodes") or [])],
    }


def load_document(args: argparse.Namespace) -> tuple[dict[str, Any], Path]:
    if args.from_json:
        src = Path(args.from_json).expanduser().resolve()
        if not src.is_file():
            raise FileNotFoundError(f"找不到项目 JSON: {src}")
        doc = json.loads(src.read_text(encoding="utf-8"))
        if isinstance(doc, dict) and "document" in doc:
            doc = doc["document"]
        return normalize_doc(doc), src

    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    key = args.template
    entry = next((t for t in catalog["templates"] if t["key"] == key), None)
    if entry is None:
        raise ValueError(f"未知模板: {key}。可用模板: {', '.join(t['key'] for t in catalog['templates'])}")
    src = TEMPLATES_DIR / entry["file"]
    doc = json.loads(src.read_text(encoding="utf-8"))
    if args.title:
        doc["name"] = args.title
    return normalize_doc(doc), src


def css_number(v: float | None) -> str:
    if v is None:
        return "auto"
    return f"{int(v)}px" if float(v).is_integer() else f"{v:g}px"


def build_css(doc: dict[str, Any]) -> str:
    canvas = doc["canvas"]
    lines = [
        "/* Generated by Front Kits */",
        "*, *::before, *::after { box-sizing: border-box; }",
        "html, body { margin: 0; padding: 0; }",
        "body { background: #eef2f7; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif; }",
        ".fk-stage { padding: 24px 0; overflow-x: auto; }",
        ".fk-canvas {",
        f"  position: relative;",
        f"  width: {css_number(canvas['width'])};",
        "  max-width: 100%;",
        f"  min-height: {css_number(canvas['height'])};",
        f"  background: {canvas.get('background', '#ffffff')};",
        "  margin: 0 auto;",
        "  overflow: hidden;",
        "}",
        ".fk-node { position: absolute; }",
        ".fk-node[data-fk-id] { box-sizing: border-box; }",
    ]

    def walk(nodes: list[dict[str, Any]]) -> None:
        for n in nodes:
            base = (
                f"  left: {css_number(n['x'])}; "
                f"top: {css_number(n['y'])}; "
                f"width: {css_number(n['w'])};"
            )
            if n["h"] is not None:
                base += f" height: {css_number(n['h'])};"
            decl = style_to_str(n["style"])
            lines.append(f'[data-fk-id="{n["id"]}"] {{\n{base}\n  {decl}\n}}' if decl else f'[data-fk-id="{n["id"]}"] {{ {base} }}')
            walk(n["children"])

    walk(doc["nodes"])
    lines.append("@media (max-width: 760px) { .fk-stage { padding: 0; } }")
    return "\n".join(lines) + "\n"


def node_attrs_for_output(n: dict[str, Any], lang: str, locales: list[str]) -> str:
    attrs = dict(n["attrs"])
    attrs.setdefault("data-fk-id", n["id"])
    if n["i18nKey"] and locales:
        attrs["data-i18n"] = n["i18nKey"]
    if lang == "tailwind":
        tw = [
            f"left-[{css_number(n['x'])}]",
            f"top-[{css_number(n['y'])}]",
            f"w-[{css_number(n['w'])}]",
        ]
        if n["h"] is not None:
            tw.append(f"h-[{css_number(n['h'])}]")
        attrs["class"] = (attrs.get("class", "") + " " + " ".join(tw) + " absolute").strip()
    return attrs_to_str(attrs, lang)


def render_node(n: dict[str, Any], lang: str, locales: list[str]) -> str:
    tag = n["tag"]
    a = node_attrs_for_output(n, lang, locales)
    open_tag = f"<{tag} {a}>" if a else f"<{tag}>"
    if tag in VOID_TAGS:
        return open_tag
    if n["html"]:
        inner = n["html"]
    elif n["children"]:
        inner = "\n".join(render_node(c, lang, locales) for c in n["children"])
    else:
        inner = html_lib.escape(n["text"]) if lang in ("html", "tailwind", "vue", "svelte") else n["text"]
    return f"{open_tag}{inner}</{tag}>"


def build_body(doc: dict[str, Any], lang: str, locales: list[str]) -> str:
    nodes = "\n".join("    " + render_node(n, lang, locales) for n in doc["nodes"])
    bg = doc["canvas"].get("background", "#ffffff")
    if lang == "tailwind":
        return (
            '  <div class="fk-stage">\n'
            f'    <div class="fk-canvas relative mx-auto overflow-hidden" style="width: {css_number(doc["canvas"]["width"])}; min-height: {css_number(doc["canvas"]["height"])}; background: {bg};">\n'
            + nodes
            + "\n    </div>\n  </div>"
        )
    return (
        '  <div class="fk-stage">\n'
        '    <div class="fk-canvas">\n'
        + nodes
        + "\n    </div>\n  </div>"
    )


def build_i18n_runtime(locales: list[str]) -> str:
    return """/* i18n runtime generated by Front Kits */
const LOCALES = LOCALES_PLACEHOLDER;
let currentLocale = LOCALES[0];

function applyLocale(locale) {
  if (!LOCALES.includes(locale)) return;
  currentLocale = locale;
  fetch(`./locales/${locale}.json`)
    .then((r) => (r.ok ? r.json() : {}))
    .then((dict) => {
      document.querySelectorAll('[data-i18n]').forEach((el) => {
        const key = el.getAttribute('data-i18n');
        if (dict[key] !== undefined) el.textContent = dict[key];
      });
      document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
        const key = el.getAttribute('data-i18n-placeholder');
        if (dict[key] !== undefined) el.setAttribute('placeholder', dict[key]);
      });
      document.querySelectorAll('[data-locale]').forEach((btn) => {
        btn.style.fontWeight = btn.dataset.locale === locale ? '700' : '400';
        btn.style.borderColor = btn.dataset.locale === locale ? '#1d1d1f' : '#cbd5e1';
      });
      document.documentElement.lang = locale;
    });
}

window.FK_I18N = { locales: LOCALES, get locale() { return currentLocale; }, applyLocale };
""".replace("LOCALES_PLACEHOLDER", json.dumps(locales, ensure_ascii=False))


def build_locale_files(doc: dict[str, Any], locales: list[str], out: Path) -> None:
    loc_dir = out / "locales"
    loc_dir.mkdir(parents=True, exist_ok=True)
    default_dict: dict[str, str] = {}
    for n in walk_nodes(doc["nodes"]):
        if n["i18nKey"] and n["text"]:
            default_dict.setdefault(n["i18nKey"], str(n["text"]))
    for loc in locales:
        dict_obj = dict(doc.get("i18n", {}).get(loc) or {})
        for k, v in default_dict.items():
            dict_obj.setdefault(k, v)
        (loc_dir / f"{loc}.json").write_text(
            json.dumps(dict_obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )


def walk_nodes(nodes: list[dict[str, Any]]):
    for n in nodes:
        yield n
        yield from walk_nodes(n["children"])


def build_html_doc(doc: dict[str, Any], lang: str, locales: list[str], css_href: str, script_src: str | None) -> str:
    title = html_lib.escape(doc["name"])
    body = build_body(doc, "tailwind" if lang == "tailwind" else lang, locales)
    parts = [
        "<!doctype html>",
        '<html lang="' + html_lib.escape(locales[0] if locales else "zh-CN") + '">',
        "<head>",
        '  <meta charset="utf-8" />',
        '  <meta name="viewport" content="width=device-width, initial-scale=1" />',
        f"  <title>{title}</title>",
    ]
    if lang == "tailwind":
        parts.append('  <script src="https://cdn.tailwindcss.com"></script>')
    parts.append(f'  <link rel="stylesheet" href="{css_href}" />')
    parts.append("</head>")
    parts.append("<body>")
    parts.append(body)
    if locales:
        controls = "".join(
            f'<button type="button" data-locale="{esc_attr(l)}" style="padding:6px 12px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;cursor:pointer;font-size:12px">{esc_attr(l)}</button>'
            for l in locales
        )
        parts.append(
            '  <div id="fk-locale-bar" style="position:fixed;right:16px;bottom:16px;z-index:9999;display:flex;gap:6px">'
            + controls + "</div>"
        )
    if script_src:
        parts.append(f'  <script src="{script_src}"></script>')
    parts.extend(["</body>", "</html>", ""])
    return "\n".join(parts)


def package_json(name: str, lang: str) -> dict[str, Any]:
    slug = re.sub(r"[^a-z0-9-]+", "-", name.lower()).strip("-") or "front-kits-app"
    deps: dict[str, str] = {}
    dev: dict[str, str] = {"vite": "^5.4.0"}
    if lang in ("vue",):
        deps["vue"] = "^3.5.0"
        dev["@vitejs/plugin-vue"] = "^5.1.0"
    elif lang in ("react", "tsx"):
        deps["react"] = "^18.3.1"
        deps["react-dom"] = "^18.3.1"
        dev["@vitejs/plugin-react"] = "^4.3.0"
    elif lang == "svelte":
        deps["svelte"] = "^5.0.0"
        dev["@sveltejs/vite-plugin-svelte"] = "^4.0.0"
    return {
        "name": slug,
        "version": "1.0.0",
        "private": True,
        "type": "module",
        "scripts": {"dev": "vite", "build": "vite build", "preview": "vite preview"},
        "dependencies": deps,
        "devDependencies": dev,
    }


def vite_config(lang: str) -> str:
    if lang == "vue":
        return "import { defineConfig } from 'vite'\nimport vue from '@vitejs/plugin-vue'\n\nexport default defineConfig({ plugins: [vue()] })\n"
    if lang in ("react", "tsx"):
        return "import { defineConfig } from 'vite'\nimport react from '@vitejs/plugin-react'\n\nexport default defineConfig({ plugins: [react()] })\n"
    if lang == "svelte":
        return "import { defineConfig } from 'vite'\nimport { svelte } from '@sveltejs/vite-plugin-svelte'\n\nexport default defineConfig({ plugins: [svelte()] })\n"
    return "import { defineConfig } from 'vite'\n\nexport default defineConfig({})\n"


def render_react_node(n: dict[str, Any], locales: list[str], indent: str) -> str:
    tag = n["tag"]
    a = dict(n["attrs"])
    a["data-fk-id"] = n["id"]
    if n["i18nKey"] and locales:
        a["data-i18n"] = n["i18nKey"]
    style_obj = style_to_obj(n["style"])
    attr_parts = []
    for k, v in a.items():
        if v is None or v is False:
            continue
        key = REACT_ATTR_MAP.get(k, k)
        if v is True:
            attr_parts.append(key)
        else:
            attr_parts.append(f'{key}="{esc_attr(v)}"')
    if style_obj:
        expr = json.dumps(style_obj, ensure_ascii=False)
        attr_parts.append("style={" + expr + "}")
    attrs = (" " + " ".join(attr_parts)) if attr_parts else ""
    if tag in VOID_TAGS:
        return f"{indent}<{tag}{attrs} />"
    if n["html"]:
        inner = n["html"]
        return f"{indent}<{tag}{attrs} dangerouslySetInnerHTML={{__html: {json.dumps(inner, ensure_ascii=False)}}} />"
    if n["children"]:
        inner = "\n".join(render_react_node(c, locales, indent + "  ") for c in n["children"])
        return f"{indent}<{tag}{attrs}>\n{inner}\n{indent}</{tag}>"
    return f"{indent}<{tag}{attrs}>{html_lib.escape(n['text'])}</{tag}>"


def build_framework_files(doc: dict[str, Any], lang: str, locales: list[str], out: Path) -> None:
    body = build_body(doc, lang, locales)
    css = build_css(doc)
    (out / "index.html").write_text(
        "<!doctype html>\n<html lang='" + (locales[0] if locales else "zh-CN") + "'>\n<head>\n"
        '  <meta charset="utf-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1" />\n'
        f"  <title>{html_lib.escape(doc['name'])}</title>\n</head>\n<body>\n  <div id=\"app\"></div>\n"
        '  <script type="module" src="/src/main.' + ("tsx" if lang == "tsx" else "js" if lang == "svelte" else "jsx") + '"></script>\n</body>\n</html>\n',
        encoding="utf-8",
    )
    (out / "package.json").write_text(
        json.dumps(package_json(doc["name"], lang), ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    (out / "vite.config.js").write_text(vite_config(lang), encoding="utf-8")
    src_dir = out / "src"
    src_dir.mkdir(exist_ok=True)
    (src_dir / "styles.css").write_text(css, encoding="utf-8")
    (src_dir / "i18n.ts" if lang == "tsx" else src_dir / "i18n.js").write_text(
        build_i18n_runtime(locales), encoding="utf-8"
    )

    if lang == "vue":
        (src_dir / "main.js").write_text(
            "import { createApp } from 'vue'\nimport App from './App.vue'\nimport './styles.css'\nimport './i18n.js'\n\ncreateApp(App).mount('#app')\n",
            encoding="utf-8",
        )
        (src_dir / "App.vue").write_text(
            "<template>\n" + "\n".join("  " + line for line in body.splitlines()) + "\n</template>\n\n"
            "<script setup>\nimport { onMounted } from 'vue'\n"
            "onMounted(() => { document.querySelectorAll('[data-locale]').forEach(btn => "
            "btn.addEventListener('click', () => window.FK_I18N?.applyLocale(btn.dataset.locale))) })\n"
            "</script>\n\n<style>\n" + css + "</style>\n",
            encoding="utf-8",
        )
    elif lang in ("react", "tsx"):
        nodes = "\n".join(render_react_node(n, locales, "      ") for n in doc["nodes"])
        ext = "tsx" if lang == "tsx" else "jsx"
        (src_dir / f"main.{ext}").write_text(
            "import React from 'react'\nimport { createRoot } from 'react-dom/client'\nimport App from './App'\n"
            "import './styles.css'\nimport './i18n.js'\n\n"
            "createRoot(document.getElementById('app')).render(<App />)\n",
            encoding="utf-8",
        )
        (src_dir / f"App.{ext}").write_text(
            "import { useEffect } from 'react'\n\n"
            "export default function App() {\n"
            "  useEffect(() => {\n"
            "    document.querySelectorAll('[data-locale]').forEach((btn) =>\n"
            "      btn.addEventListener('click', () => window.FK_I18N?.applyLocale(btn.dataset.locale)))\n"
            "  }, [])\n"
            "  return (\n"
            "    <div className='fk-stage'>\n"
            "      <div className='fk-canvas' style={{ width: '" + css_number(doc["canvas"]["width"]) + "', minHeight: '" + css_number(doc["canvas"]["height"]) + "', background: '" + doc["canvas"].get("background", "#ffffff") + "' }}>\n"
            f"{nodes}\n"
            "      </div>\n"
            "    </div>\n"
            "  )\n}\n",
            encoding="utf-8",
        )
        if lang == "tsx":
            (out / "tsconfig.json").write_text(
                json.dumps({
                    "compilerOptions": {
                        "target": "ES2020", "useDefineForClassFields": True, "lib": ["ES2020", "DOM", "DOM.Iterable"],
                        "module": "ESNext", "skipLibCheck": True, "moduleResolution": "bundler",
                        "allowImportingTsExtensions": True, "resolveJsonModule": True, "isolatedModules": True,
                        "noEmit": True, "jsx": "react-jsx", "strict": True,
                    },
                    "include": ["src"],
                }, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
    elif lang == "svelte":
        (src_dir / "main.js").write_text(
            "import { mount } from 'svelte'\nimport App from './App.svelte'\nimport './styles.css'\nimport './i18n.js'\n\n"
            "mount(App, { target: document.getElementById('app') })\n",
            encoding="utf-8",
        )
        (src_dir / "App.svelte").write_text(
            "<script>\n  import { onMount } from 'svelte'\n"
            "  onMount(() => { document.querySelectorAll('[data-locale]').forEach(btn => "
            "btn.addEventListener('click', () => window.FK_I18N?.applyLocale(btn.dataset.locale))) })\n"
            "</script>\n\n" + "\n".join("  " + line for line in body.splitlines()) + "\n\n<style>\n" + css + "</style>\n",
            encoding="utf-8",
        )


def generate(args: argparse.Namespace) -> Path:
    if args.list:
        catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
        print("模板 (--template):")
        for t in catalog["templates"]:
            print(f"  {t['key']:<12} {t['name']}  [{t['category']}]  {t['description']}")
        print("\n输出语言 (--lang): html, vue, react, tsx, svelte, tailwind")
        return CATALOG_PATH

    doc, src = load_document(args)
    if args.title:
        doc["name"] = args.title
    lang = args.lang.lower()
    if lang not in {"html", "vue", "react", "tsx", "svelte", "tailwind"}:
        raise ValueError(f"不支持的 --lang: {lang}")

    locales = [x.strip() for x in args.locales.split(",") if x.strip()] if args.locales else []
    out = Path(args.output).expanduser().resolve() if args.output else (
        Path.cwd() / "output" / f"{doc['key']}-{lang}"
    )
    out.mkdir(parents=True, exist_ok=True)

    (out / "project.json").write_text(
        json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    if lang in ("html", "tailwind"):
        (out / "styles.css").write_text(build_css(doc), encoding="utf-8")
        if locales:
            build_locale_files(doc, locales, out)
            (out / "script.js").write_text(
                build_i18n_runtime(locales) +
                "\ndocument.querySelectorAll('[data-locale]').forEach(btn =>\n"
                "  btn.addEventListener('click', () => window.FK_I18N.applyLocale(btn.dataset.locale)))\n"
                "applyLocale(currentLocale)\n",
                encoding="utf-8",
            )
            html_src = build_html_doc(doc, lang, locales, "styles.css", "script.js")
        else:
            html_src = build_html_doc(doc, lang, locales, "styles.css", None)
        (out / "index.html").write_text(html_src, encoding="utf-8")
    else:
        if locales:
            build_locale_files(doc, locales, out)
        build_framework_files(doc, lang, locales, out)

    count = sum(1 for _ in walk_nodes(doc["nodes"]))
    print(f"[Front Kits] 模板来源: {src.name}")
    print(f"[Front Kits] 页面: {doc['name']} | 画布 {int(doc['canvas']['width'])}x{int(doc['canvas']['height'])} | 元素 {count} 个")
    print(f"[Front Kits] 目标语言: {lang} | 多语言: {','.join(locales) if locales else '关闭'}")
    print(f"[Front Kits] 输出目录: {out}")
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description="Front Kits 前端布局模板 / 低代码 JSON 代码生成器")
    parser.add_argument("--template", default="landing", help="模板 key，默认 landing")
    parser.add_argument("--from-json", help="从低代码平台导出的 project.json 生成")
    parser.add_argument("--lang", default="html", help="输出语言: html|vue|react|tsx|svelte|tailwind")
    parser.add_argument("--title", help="覆盖页面标题")
    parser.add_argument("--output", "-o", help="输出目录")
    parser.add_argument("--locales", help="多语言词典，例如 zh-CN,en-US")
    parser.add_argument("--list", action="store_true", help="列出所有模板")
    args = parser.parse_args()
    try:
        generate(args)
    except Exception as exc:
        print(f"[Front Kits] 生成失败: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
