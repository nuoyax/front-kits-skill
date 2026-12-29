#!/usr/bin/env python3
"""Sync this workspace skill package to the user-level skills directory."""
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TARGET = Path.home() / ".workbuddy" / "skills" / "front-kits"
SKIP = {".runtime", "__pycache__", "node_modules", "output", ".git"}


def sync(src: Path, dst: Path) -> tuple[int, int]:
    files = copied = 0
    dst.mkdir(parents=True, exist_ok=True)
    for item in src.iterdir():
        if item.name in SKIP:
            continue
        target = dst / item.name
        if item.is_dir():
            f, c = sync(item, target)
            files += f
            copied += c
        else:
            files += 1
            if not target.exists() or target.stat().st_mtime < item.stat().st_mtime or target.stat().st_size != item.stat().st_size:
                shutil.copy2(item, target)
                copied += 1
    return files, copied


def build_template_bundle(root: Path) -> int:
    """Regenerate the offline template bundle used when the studio runs standalone."""
    catalog_path = root / "assets" / "templates" / "catalog.json"
    if not catalog_path.is_file():
        return 0
    catalog = json.loads(catalog_path.read_text(encoding="utf-8")).get("templates", [])
    templates = {}
    for entry in catalog:
        src = root / "assets" / "templates" / entry.get("file", "")
        if src.is_file():
            templates[entry.get("key")] = json.loads(src.read_text(encoding="utf-8"))
    bundle = root / "lowcode-studio" / "public" / "templates.json"
    bundle.parent.mkdir(parents=True, exist_ok=True)
    bundle.write_text(
        json.dumps({"catalog": catalog, "templates": templates}, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    return len(templates)


def main() -> None:
    if "--dry-run" in sys.argv:
        f, c = sync(ROOT, TARGET)
        print(f"[sync_skill] 干运行: 共 {f} 个文件，需更新 {c} 个 -> {TARGET}")
        return
    count = build_template_bundle(ROOT)
    files, copied = sync(ROOT, TARGET)
    print(f"[sync_skill] 已同步: 共 {files} 个文件，更新 {copied} 个 -> {TARGET}")
    print(f"[sync_skill] 离线模板副本已重建: {count} 套模板")
    print("[sync_skill] 低代码服务仍以当前工作区为工程目录；也可直接运行安装目录中的 scripts/lowcode.sh")


if __name__ == "__main__":
    main()
