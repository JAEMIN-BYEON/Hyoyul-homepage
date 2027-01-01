#!/usr/bin/env python3
"""content/insights.json 의 글을 인사이트 페이지에 채운다. 여러 번 실행해도 결과가 같다.

  python3 tools/build_insights.py                          # pages/insights.html
  python3 tools/build_insights.py _site/pages/insights.html # 배포 산출물

글쓰기 화면(pages/insights-write.html)은 JSON 과 첨부 파일만 저장소에 올린다.
배포할 때 이 스크립트가 HTML 로 바꾸므로 글자는 모두 여기서 이스케이프한다.
"""
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
from typeset import typeset  # noqa: E402

START = re.compile(r"(<!-- insights:start[^>]*-->\n).*?([ \t]*<!-- insights:end -->)", re.S)
ID = re.compile(r"^[a-z0-9-]{1,60}$")
PATH = re.compile(r"^assets/insights/[a-z0-9-]{1,60}/[a-z0-9-]{1,60}\.(pdf|jpg|png|gif|webp)$")


def esc(s):
    return html.escape(str(s), quote=True)


LINK = re.compile(r"\[([^\[\]\n]{1,200})\]\((https?://[^\s()<>\"]+|[a-z0-9-]+\.html(?:#[A-Za-z0-9_-]+)?)\)")


def rich(line):
    """글자를 이스케이프하고 [글자](주소) 만 링크로 바꾼다."""
    out, at = [], 0
    for m in LINK.finditer(line):
        ext = ' target="_blank" rel="noopener"' if m.group(2).startswith("http") else ""
        out += [esc(line[at:m.start()]), '<a href="%s"%s>%s</a>' % (esc(m.group(2)), ext, esc(m.group(1)))]
        at = m.end()
    return "".join(out) + esc(line[at:])


def attachment(f, title):
    m = PATH.match(f.get("path", ""))
    if not m:
        raise SystemExit("첨부 경로가 올바르지 않습니다: %r" % f.get("path"))
    kind = "pdf" if m.group(1) == "pdf" else "img"
    name = esc(f.get("name") or title)
    return ('          <div class="att" data-kind="%s" data-src="../%s" data-name="%s">'
            '<a href="../%s" target="_blank" rel="noopener">%s</a></div>\n'
            % (kind, m.group(0), name, m.group(0), name))


def rev(posts):
    """글 전체의 지문. 글쓰기 화면이 배포가 끝났는지 확인할 때 쓴다(assets/js/board.js 의 rev 와 같은 계산)."""
    h = 0
    for p in posts:
        for ch in "\n".join([p["id"], p["cat"], p["title"], p.get("body", "")] + [f["path"] + f.get("name", "") for f in p.get("files", [])]):
            h = (h * 31 + ord(ch)) % 4294967296
    return h


def render(posts):
    out = ["        <!-- rev:%d -->\n" % rev(posts)]
    for p in posts:
        if not ID.match(p["id"]):
            raise SystemExit("글 번호가 올바르지 않습니다: %r" % p["id"])
        out.append('        <details id="%s">\n' % p["id"])
        out.append('          <summary><span class="nd">%s</span><span class="nt">%s</span></summary>\n'
                   % (esc(p["cat"]), esc(p["title"])))
        for para in re.split(r"\n\s*\n", p.get("body", "").strip()):
            if para.strip():
                out.append('          <p class="nb">%s</p>\n' % "<br>".join(rich(x.strip()) for x in para.strip().split("\n")))
        for f in p.get("files", []):
            out.append(attachment(f, p["title"]))
        out.append("        </details>\n")
    if not posts:
        out.append('        <p class="att-note notice-empty">새로운 칼럼을 준비하고 있습니다.</p>\n')
    return "".join(out)


def main():
    target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "pages", "insights.html")
    posts = json.load(open(os.path.join(ROOT, "content", "insights.json"), encoding="utf-8"))["posts"]
    src = open(target, encoding="utf-8").read()
    body = render(posts)
    out, n = START.subn(lambda m: m.group(1) + body + m.group(2), src, count=1)
    if n != 1:
        raise SystemExit("insights:start / insights:end 표시를 찾지 못했습니다: %s" % target)
    open(target, "w", encoding="utf-8").write(typeset(out))
    print("insights: 글 %d편" % len(posts))


if __name__ == "__main__":
    main()
