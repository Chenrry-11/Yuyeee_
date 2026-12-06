#!/usr/bin/env python3
"""把 src 中的源码抽屉原样合成单文件 index.html。"""
from pathlib import Path
import hashlib
import re

ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "src"
TEMPLATE = SOURCE / "index.template.html"
OUTPUT = ROOT / "index.html"
MARKER = re.compile(r"/\* @inline:([a-zA-Z0-9_./-]+) \*/")


def inline(match: re.Match) -> str:
    relative = match.group(1)
    path = (SOURCE / relative).resolve()
    if SOURCE.resolve() not in path.parents:
        raise ValueError(f"非法源码路径：{relative}")
    if not path.is_file():
        raise FileNotFoundError(f"缺少源码抽屉：{relative}")
    return path.read_text(encoding="utf-8")


def build() -> None:
    template = TEMPLATE.read_text(encoding="utf-8")
    compiled = MARKER.sub(inline, template)
    if MARKER.search(compiled):
        raise RuntimeError("仍有未展开的源码标记")
    OUTPUT.write_text(compiled, encoding="utf-8")
    digest = hashlib.sha256(compiled.encode("utf-8")).hexdigest()
    print(f"已生成 {OUTPUT.name}：{len(compiled.encode('utf-8'))} 字节，sha256 {digest}")


if __name__ == "__main__":
    build()
