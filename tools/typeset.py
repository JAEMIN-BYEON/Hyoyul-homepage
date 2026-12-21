#!/usr/bin/env python3
"""본문 글자의 줄바꿈을 다듬는다. 여러 번 실행해도 결과가 같다.

  python3 tools/typeset.py            # index.html, 404.html, pages/*.html 처리

1. 전화·팩스·사업자등록번호·등록번호(제2021-644호)는 줄 중간에서 끊기지 않게 <span class="nw"> 로 감싼다.
2. 가운뎃점(·)이 줄 맨 앞에 오지 않게 앞에 낱말 이음표(&#8288;)를 넣는다. 가운뎃점 뒤에서는 끊길 수 있다.
   다만 "확인·인증", "인사·조직"처럼 짧은 묶음(12자 이하)은 뒤에도 이음표를 넣어 한 줄에 붙여 둔다.
   "디지털전환(DX)"처럼 낱말에 붙은 여는 괄호 앞에서도 줄이 바뀌지 않게 한다.
3. "ISO 9001"처럼 떨어지면 어색한 말은 줄바꿈 없는 공백(&nbsp;)으로 잇는다. 대상은 KEEP 목록에 적는다.
태그 속성, <head>, <script>, <style> 안은 건드리지 않는다.
"""
import glob
import re
import sys

NUM = re.compile(r"(?<![\d-])(0\d{1,3}-\d{3,4}-\d{4}|\d{3}-\d{2}-\d{5}|제\d{4}-\d+호)(?![\d-])")
DOT = re.compile(r"(?<=[^\s>])(?<!&#8288;)·")
TAG = re.compile(r"(<[^>]+>)")
WJ = "&#8288;"
PAREN = re.compile(r"(?<=[가-힣A-Za-z0-9])(?<!&#8288;)\(")
TOKEN = re.compile(r"[^\s<>]*·[^\s<>]*")
# 사이의 공백에서 줄이 바뀌면 어색한 말. (앞말, 뒷말) 쌍으로 적는다.
KEEP = [("ISO", r"\d"), ("전화", "상담 후"), ("대면을", "통해"), ("미소시티II", "4층"), ("4층", "405호"), ("산남로62번길", "35")]
KEEP_RE = [(re.compile("(%s) (?=%s)" % (a, b)), r"\1&nbsp;") for a, b in KEEP]


def join_short(m):
    tok = m.group(0)
    plain = tok.replace(WJ, "")
    if len(plain) > 12:
        return tok
    return re.sub(r"·(?!&#8288;)", "·" + WJ, tok)
NW_OPEN = '<span class="nw">'


def typeset(html):
    head, sep, body = html.partition("<body")
    if not sep:
        return html
    parts = TAG.split(body)
    skip = None
    for i, tok in enumerate(parts):
        if tok.startswith("<"):
            low = tok.lower()
            if skip is None and (low.startswith("<script") or low.startswith("<style")):
                skip = low[1:7].rstrip(" >")
            elif skip and low.startswith("</" + skip):
                skip = None
            continue
        if skip or not tok.strip():
            continue
        text = DOT.sub("&#8288;·", tok)
        text = PAREN.sub(WJ + "(", text)
        text = TOKEN.sub(join_short, text)
        for rx, rep in KEEP_RE:
            text = rx.sub(rep, text)
        if i == 0 or parts[i - 1] != NW_OPEN:
            text = NUM.sub(NW_OPEN + r"\1</span>", text)
        parts[i] = text
    return head + sep + "".join(parts)


def main():
    files = sys.argv[1:] or ["index.html", "404.html"] + sorted(glob.glob("pages/*.html"))
    changed = 0
    for f in files:
        src = open(f, encoding="utf-8").read()
        out = typeset(src)
        if out != src:
            open(f, "w", encoding="utf-8").write(out)
            changed += 1
    print("typeset: %d개 파일 중 %d개 변경" % (len(files), changed))


if __name__ == "__main__":
    main()
