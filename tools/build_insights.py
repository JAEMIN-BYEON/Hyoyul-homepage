#!/usr/bin/env python3
"""content/insights.json 의 글로 인사이트 목록과 칼럼 페이지(column-글번호.html)를 만든다. 여러 번 실행해도 결과가 같다.

  python3 tools/build_insights.py                          # pages/insights.html
  python3 tools/build_insights.py _site/pages/insights.html # 배포 산출물

칼럼 페이지는 인사이트 페이지의 머리말, 메뉴, 바닥글을 그대로 쓰고 저장소에는 올리지 않는다(.gitignore).
배포 산출물에 sitemap.xml 이 있으면 칼럼 주소를 함께 적는다.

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

SITE = "https://www.hyoyul.co.kr"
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
    return ('      <div class="att" data-kind="%s" data-src="../%s" data-name="%s">'
            '<a href="../%s" target="_blank" rel="noopener">%s</a></div>\n'
            % (kind, m.group(0), name, m.group(0), name))


def rev(posts):
    """글 전체의 지문. 글쓰기 화면이 배포가 끝났는지 확인할 때 쓴다(assets/js/board.js 의 rev 와 같은 계산)."""
    h = 0
    for p in posts:
        for ch in "\n".join([p["id"], p["cat"], p["title"], p.get("body", "")] + [f["path"] + f.get("name", "") for f in p.get("files", [])]):
            h = (h * 31 + ord(ch)) % 4294967296
    return h


def day(p):
    return p.get("date", "").replace("-", ". ")


def render(posts):
    """인사이트 페이지의 목록"""
    out = ["        <!-- rev:%d -->\n" % rev(posts)]
    for p in posts:
        out.append('        <a class="row" href="column-%s.html"><span class="nd">%s</span><span class="nt">%s</span><time datetime="%s">%s</time></a>\n'
                   % (p["id"], esc(p["cat"]), esc(p["title"]), esc(p.get("date", "")), esc(day(p))))
    if not posts:
        out.append('        <p class="att-note notice-empty">새로운 칼럼을 준비하고 있습니다.</p>\n')
    return "".join(out)


def paragraphs(body):
    return "".join("        <p>%s</p>\n" % "<br>".join(rich(x.strip()) for x in para.strip().split("\n"))
                   for para in re.split(r"\n\s*\n", body.strip()) if para.strip())


def article(posts, i, shell):
    """칼럼 한 편의 페이지. shell 은 인사이트 페이지의 HTML 이다."""
    p = posts[i]
    url = "%s/pages/column-%s.html" % (SITE, p["id"])
    plain = re.sub(r"\s+", " ", LINK.sub(r"\1", p.get("body", ""))).strip()
    desc = (plain[:110].rstrip() + "…" if len(plain) > 110 else plain) or "효율경영자문 경영칼럼. " + p["title"]
    title = p["title"] + " | 효율경영자문(주)"
    ld = {"@context": "https://schema.org", "@type": "Article", "headline": p["title"], "description": desc, "url": url,
          "datePublished": p.get("date", ""), "articleSection": p["cat"], "inLanguage": "ko",
          "author": {"@type": "Organization", "name": "효율경영자문(주)", "url": SITE + "/"},
          "publisher": {"@type": "Organization", "name": "효율경영자문(주)", "url": SITE + "/"}}
    h = shell
    for rx, rep in [
        (r"<title>.*?</title>", "<title>%s</title>" % esc(title)),
        (r'(<meta property="og:title" content=")[^"]*', r"\g<1>" + esc(title).replace("\\", "\\\\")),
        (r'(<meta property="og:type" content=")[^"]*', r"\g<1>article"),
        (r'(<meta property="og:url" content=")[^"]*', r"\g<1>" + url),
        (r'(<link rel="canonical" href=")[^"]*', r"\g<1>" + url),
    ]:
        h, n = re.subn(rx, rep if rep.startswith("\\g") else (lambda m, r=rep: r), h, count=1, flags=re.S)
        if n != 1:
            raise SystemExit("칼럼 페이지를 만들지 못했습니다: %s" % rx)
    h = re.sub(r'(<meta (?:name="description"|property="og:description") content=")[^"]*', lambda m: m.group(1) + esc(desc), h)
    h = re.sub(r'<script type="application/ld\+json">.*?</script>',
               lambda m: '<script type="application/ld+json">%s</script>' % json.dumps(ld, ensure_ascii=False).replace("<", "\\u003c"), h, count=1, flags=re.S)
    near = []
    for j, label in ((i - 1, "다음 글"), (i + 1, "이전 글")):  # 목록은 새 글이 앞이다
        if 0 <= j < len(posts):
            near.append('          <a href="column-%s.html"><span>%s</span><b>%s</b></a>\n' % (posts[j]["id"], label, esc(posts[j]["title"])))
    main_ = """<main id="main">
  <nav class="sec-tabs" aria-label="인사이트 하위 메뉴">
    <div class="wrap">
      <a href="insights.html" aria-current="page">경영칼럼</a>
      <a href="market.html">상권정보</a>
    </div>
  </nav>

  <article class="bg-surface column">
    <div class="wrap">
      <header class="col-head">
        <p class="col-meta"><span>%s</span><time datetime="%s">%s</time></p>
        <h1>%s</h1>
      </header>
      <div class="col-body">
%s      </div>
%s      <nav class="col-nav" aria-label="다른 칼럼">
%s        <a class="btn btn-navy" href="insights.html">목록으로</a>
      </nav>
    </div>
  </article>

""" % (esc(p["cat"]), esc(p.get("date", "")), esc(day(p)), esc(p["title"]), paragraphs(p.get("body", "")),
       "".join(attachment(f, p["title"]) for f in p.get("files", [])),
       '        <div class="col-near">\n%s        </div>\n' % "".join(near) if near else "")
    a, b = h.index('<main id="main">'), h.index('  <section class="cta-band">')
    return typeset(h[:a] + main_ + h[b:])


def main():
    target = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "pages", "insights.html")
    posts = json.load(open(os.path.join(ROOT, "content", "insights.json"), encoding="utf-8"))["posts"]
    for p in posts:
        if not ID.match(p["id"]):
            raise SystemExit("글 번호가 올바르지 않습니다: %r" % p["id"])
    src = open(target, encoding="utf-8").read()
    body = render(posts)
    out, n = START.subn(lambda m: m.group(1) + body + m.group(2), src, count=1)
    if n != 1:
        raise SystemExit("insights:start / insights:end 표시를 찾지 못했습니다: %s" % target)
    open(target, "w", encoding="utf-8").write(typeset(out))

    folder = os.path.dirname(os.path.abspath(target))
    for f in os.listdir(folder):
        if re.match(r"column-.*\.html$", f):
            os.remove(os.path.join(folder, f))  # 지운 글의 페이지가 남지 않게 한다
    for i, p in enumerate(posts):
        open(os.path.join(folder, "column-%s.html" % p["id"]), "w", encoding="utf-8").write(article(posts, i, src))

    site_map = os.path.join(os.path.dirname(folder), "sitemap.xml")
    if folder != os.path.join(ROOT, "pages") and os.path.exists(site_map):
        xml = open(site_map, encoding="utf-8").read()
        rows = "".join("  <url><loc>%s/pages/column-%s.html</loc></url>\n" % (SITE, p["id"]) for p in posts)
        open(site_map, "w", encoding="utf-8").write(xml.replace("</urlset>", rows + "</urlset>"))
    print("insights: 글 %d편" % len(posts))


if __name__ == "__main__":
    main()
