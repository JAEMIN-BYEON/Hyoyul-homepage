#!/usr/bin/env python3
"""소상공인365 오픈API 인증키를 배포 산출물의 상권정보 페이지에 주입한다.

  SBIZ365_KEYS_JSON='<~/.sbiz365_api.json 내용>' python3 tools/inject_sbiz_keys.py _site/pages/market.html

키는 저장소에 두지 않는다. GitHub Actions 시크릿 SBIZ365_KEYS_JSON 에서 읽어 배포 산출물에만 넣는다.
키 값은 어떤 경우에도 출력하지 않는다(라우트 이름과 개수, 형식 진단만 출력).
시크릿을 읽지 못해도 배포는 막지 않는다. 그 경우 상권정보 페이지만 연동 대기 상태로 나간다.
"""
import ast
import json
import os
import re
import sys

ROUTES = ["simple", "detail", "slsIdex", "storSttus", "stcarSttus", "startupPublic",
          "hpReport", "delivery", "tour", "weather", "snsAnaly"]
LABELS = {"점포당매출액추이": "slsIdex", "점포당매출액": "slsIdex", "매출액추이": "slsIdex", "업소현황": "storSttus",
          "상세분석": "detail", "업력현황": "stcarSttus", "상권지도": "startupPublic", "테마상권분석": "hpReport",
          "테마상권": "hpReport", "배달분석": "delivery", "관광축제정보": "tour", "관광축제": "tour",
          "간단분석": "simple", "창업기상도": "weather", "SNS분석": "snsAnaly", "sns분석": "snsAnaly"}
PLACEHOLDER = "__SBIZ365_KEYS_JSON__"
SAFE_KEY = re.compile(r"^[A-Za-z0-9._~%+=\-]{8,200}$")
ROUTE_IN_URL = re.compile(r"openApi/([A-Za-z]+)")


def route_name(k):
    if not isinstance(k, str):
        return None
    k2 = k.strip().split("/")[-1].split("?")[0]
    if k2 in ROUTES:
        return k2
    m = ROUTE_IN_URL.search(k)
    if m and m.group(1) in ROUTES:
        return m.group(1)
    lab = re.sub(r"[\s_\-·()]", "", k)
    for name, route in LABELS.items():
        if name in lab:
            return route
    return None


def key_from(v):
    if isinstance(v, dict):
        v = v.get("certKey") or v.get("cert_key") or v.get("key") or v.get("url") or ""
    if not isinstance(v, str):
        return ""
    v = v.strip()
    if "certKey=" in v:
        v = v.split("certKey=", 1)[1].split("&", 1)[0]
    return v


def normalize(d):
    """표준형 {"keys": {route: key}} 외에 평면형·중첩형·목록형·URL 값도 받아 {route: key} 로 만든다."""
    keys = {}

    def walk(node):
        if isinstance(node, dict):
            for k, v in node.items():
                r = route_name(k)
                if r and key_from(v):
                    keys.setdefault(r, key_from(v))
                elif isinstance(v, str) and "certKey=" in v and route_name(v):
                    keys.setdefault(route_name(v), key_from(v))
                elif isinstance(v, (dict, list)):
                    walk(v)
        elif isinstance(node, list):
            for item in node:
                if isinstance(item, dict):
                    name = (item.get("route") or item.get("api") or item.get("name") or item.get("id")
                            or item.get("label") or item.get("url") or "")
                    r = route_name(str(name))
                    if r and key_from(item):
                        keys.setdefault(r, key_from(item))
                    else:
                        walk(item)
                elif isinstance(item, str) and "certKey=" in item and route_name(item):
                    keys.setdefault(route_name(item), key_from(item))

    walk(d)
    return keys


def clean(raw):
    """붙여넣기·파일 저장 과정에서 섞이는 BOM, NUL, 둥근 따옴표, 코드 울타리를 걷어낸다."""
    raw = raw.replace("\ufeff", "").replace("\x00", "").replace("\u200b", "")
    for a, b in (("\u201c", '"'), ("\u201d", '"'), ("\u2018", "'"), ("\u2019", "'")):
        raw = raw.replace(a, b)
    raw = raw.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```[A-Za-z]*\s*|\s*```$", "", raw).strip()
    return raw


LINE = re.compile(r"""^\s*["']?([^"':=\s]+)["']?\s*[:=\s]\s*["']?([A-Za-z0-9._~%+=\-]{8,200})["']?\s*,?\s*$""")
URL_PAIR = re.compile(r"openApi/([A-Za-z]+)\?certKey=([A-Za-z0-9._~%+=\-]{8,200})")


def scan_text(raw):
    """JSON 이 아닐 때: 연동 URL, 또는 '라우트 = 키' 꼴의 줄에서 짝을 찾는다."""
    keys = {}
    for r, k in URL_PAIR.findall(raw):
        if r in ROUTES:
            keys.setdefault(r, k)
    for line in raw.splitlines():
        m = LINE.match(line)
        if m and route_name(m.group(1)):
            keys.setdefault(route_name(m.group(1)), m.group(2))
    return keys


def parse(raw):
    """(키 사전, 읽은 방식) 을 돌려준다. 읽지 못하면 ({}, None)."""
    loose = re.sub(r",\s*([}\]])", r"\1", re.sub(r"^\s*(//|#).*$", "", raw, flags=re.M))
    a, b = raw.find("{"), raw.rfind("}")
    candidates = [("JSON", raw), ("JSON(주석·끝 쉼표 정리)", loose)]
    if a != -1 and b > a:
        candidates.append(("JSON(앞뒤 군더더기 제거)", raw[a:b + 1]))
    if not raw.startswith(("{", "[")):
        candidates.append(("JSON(바깥 중괄호 보충)", "{" + loose.strip().rstrip(",") + "}"))
    for how, text in candidates:
        for loader in (json.loads, ast.literal_eval):
            try:
                data = loader(text)
            except (ValueError, SyntaxError, MemoryError, RecursionError):
                continue
            if isinstance(data, str):  # 따옴표로 한 번 더 감싸진 JSON
                try:
                    data = json.loads(data)
                except ValueError:
                    continue
            found = normalize(data) if isinstance(data, (dict, list)) else {}
            if found:
                return found, how
    found = scan_text(raw)
    return (found, "줄 단위 읽기") if found else ({}, None)


def describe(raw):
    """키 값을 드러내지 않는 형식 진단."""
    def kind(ch):
        if ch in "{}[]":
            return "'%s'" % ch
        if ch in "\"'":
            return "따옴표"
        return "영문·숫자" if ch.isascii() and ch.isalnum() else "기타 문자"
    return "길이 %d자, %d줄, 첫 글자 %s, 끝 글자 %s, 따옴표 %d개, 'certKey=' %s" % (
        len(raw), raw.count("\n") + 1, kind(raw[0]), kind(raw[-1]), raw.count('"'),
        "있음" if "certKey=" in raw else "없음")


def main():
    if len(sys.argv) != 2:
        print("usage: inject_sbiz_keys.py <market.html>")
        return 2
    path = sys.argv[1]
    html = open(path, encoding="utf-8").read()
    if PLACEHOLDER not in html:
        print("::error::자리표시자를 찾지 못했습니다: " + path)
        return 1

    raw = clean(os.environ.get("SBIZ365_KEYS_JSON", ""))
    keys = {}
    if not raw:
        print("::warning::시크릿 SBIZ365_KEYS_JSON 이 비어 있습니다. 상권정보 페이지는 연동 대기 상태로 배포됩니다.")
    else:
        found, how = parse(raw)
        if how is None:
            print("::error::SBIZ365_KEYS_JSON 에서 인증키를 읽지 못했습니다. 상권정보 페이지만 연동 대기 상태로 배포합니다. "
                  "시크릿 값을 ~/.sbiz365_api.json 내용 전체로 다시 등록해 주세요. 형식 진단: " + describe(raw))
        else:
            for r in ROUTES:
                v = found.get(r, "")
                if v and SAFE_KEY.match(v):
                    keys[r] = v
                elif v:
                    print("::warning::%s 키에 허용되지 않는 문자가 있어 제외했습니다." % r)
            missing = [r for r in ROUTES if r not in keys]
            print("읽은 방식: " + how)
            print("주입한 라우트 %d/%d개: %s" % (len(keys), len(ROUTES), ", ".join(keys) or "-"))
            if missing:
                print("::warning::키가 없는 라우트: " + ", ".join(missing))

    payload = json.dumps(keys, ensure_ascii=True, separators=(",", ":")).replace("</", "<\\/")
    open(path, "w", encoding="utf-8").write(html.replace(PLACEHOLDER, payload))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
