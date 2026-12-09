"""Package the same guest entry point as GitHub Pages for offline WebKit use."""
import base64
import json
import re
import sys
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIME = {".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2",
        ".bin": "application/octet-stream"}
ASSET = re.compile(r"assets/[\w/-]+\.(?:png|webp|woff2|bin)\b")


@lru_cache(maxsize=None)
def data_url(name):
    path = ROOT / name
    return "data:" + MIME[path.suffix] + ";base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def embed_assets(source):
    return ASSET.sub(lambda match: data_url(match[0]), source)


def bundle():
    def script(match):
        name = match[1].split("?")[0]
        source = embed_assets((ROOT / name).read_text())
        if name == "journal.js":
            # Manually placed and seasonal stickers use the same pose resolver as the website.
            stickers = {path.relative_to(ROOT).as_posix(): data_url(path.relative_to(ROOT).as_posix())
                        for path in sorted((ROOT / "assets/diary").glob("luobo-*-v1.webp"))}
            source += "\n{ const posePath = luoboSrc, stickers = " + json.dumps(stickers) + \
                      ";\nluoboSrc = id => stickers[posePath(id)]; }\n"
        return "<script>\n" + source.replace("</script", "<\\/script") + "\n</script>"

    def style(match):
        name = match[1].split("?")[0]
        return "<style>\n" + embed_assets((ROOT / name).read_text()) + "\n</style>"

    page = embed_assets((ROOT / "index.html").read_text())
    page = re.sub(r'<link rel="stylesheet" href="([^"]+)">', style, page)
    page = re.sub(r'<script src="([^"]+)"></script>', script, page)
    if re.search(r'<(?:script src=|link rel="stylesheet")', page):
        raise ValueError("Unbundled script or stylesheet")
    return page


if __name__ == "__main__":
    output = Path(sys.argv[1])
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(bundle(), encoding="utf-8")
