# 작업지시서 — 상권정보 페이지 인증키 주입 설정·연동 확인·증빙 캡처

> 2026-11-30. 받는 쪽: 대표님 PC 에서 브라우저를 다룰 수 있는 세션(국내 IP). 보내는 쪽: hyoyul.co.kr 홈페이지 작업 세션(`Hyoyul-homepage`).
> 배경: 소상공인365 오픈API 11종 정식승인 증빙용 「상권정보」 페이지는 이미 게시되어 있다. 남은 일은 클라우드 세션에서 할 수 없는 세 가지다. GitHub 저장소 설정 2건, 국내 브라우저로 연동 화면 확인, 탭별 화면 캡처.
> 기한: 임시승인 만료(2026-12-30) 전 제출 여유를 두고 12월 중순 전.

## 0. 현재 상태 (끝난 것)

- 페이지: https://www.hyoyul.co.kr/pages/market.html (상단 메뉴 「인사이트 > 상권정보」, 2026-12-15 메뉴 위치 변경. 주소는 그대로). 탭 11개, 탭마다 고유 해시 주소.
- 저장소 `JAEMIN-BYEON/Hyoyul-homepage` main 에 병합 완료(PR #11).
  - `pages/market.html`: 키 자리에 자리표시자 `__SBIZ365_KEYS_JSON__` 만 있음
  - `.github/workflows/deploy-pages.yml`: 배포 시 시크릿을 읽어 배포 산출물에만 키 주입
  - `tools/inject_sbiz_keys.py`: 주입 스크립트(키 값은 로그에 출력하지 않음)
  - `docs/sbiz365_url_list.txt`: 제출용 URL 목록 11줄(작성 완료)
- 지금 실사이트는 키가 없어 탭마다 "이 분석 화면은 … 운영 사이트에서 표시됩니다" 안내만 보인다. 아래 1~3 을 마치면 연동 화면으로 바뀐다.

## 1. GitHub 시크릿 등록

브라우저에서 `JAEMIN-BYEON` 계정으로 로그인된 상태여야 한다.

1. https://github.com/JAEMIN-BYEON/Hyoyul-homepage/settings/secrets/actions/new 를 연다.
2. Name: `SBIZ365_KEYS_JSON` (철자·대소문자 그대로)
3. Secret: PC 의 `~/.sbiz365_api.json` 파일 내용 **전체**. 화면에 출력하지 말고 클립보드로만 옮긴다.
   - Windows PowerShell: `Get-Content -Raw "$HOME\.sbiz365_api.json" | Set-Clipboard`
   - macOS: `pbcopy < ~/.sbiz365_api.json`
   - Secret 칸에 붙여 넣고 Add secret. 끝나면 클립보드를 비운다(다른 텍스트를 한 번 복사).
4. PC 에 GitHub CLI 가 로그인되어 있으면 브라우저 대신 한 줄로 끝난다(값이 화면에 나오지 않음):
   `gh secret set SBIZ365_KEYS_JSON --repo JAEMIN-BYEON/Hyoyul-homepage < ~/.sbiz365_api.json`

파일 형식은 표준형 `{"keys": {라우트: 키}}` 외에 평면형·중첩형·URL 값도 주입 스크립트가 받아들인다. 파일을 고칠 필요는 없다.

## 2. Pages 배포 방식 변경

1. https://github.com/JAEMIN-BYEON/Hyoyul-homepage/settings/pages 를 연다.
2. Build and deployment > Source 를 "Deploy from a branch" 에서 **GitHub Actions** 로 바꾼다. 저장 버튼 없이 바로 적용된다.
3. Custom domain(`www.hyoyul.co.kr`)과 Enforce HTTPS 는 건드리지 않는다. 그대로 유지된다.

순서는 1 → 2 를 권한다. 2 를 먼저 해도 사이트는 깨지지 않고, 키 없는 상태로 한 번 배포될 뿐이다.

## 3. 배포 실행과 주입 확인

1. https://github.com/JAEMIN-BYEON/Hyoyul-homepage/actions/workflows/deploy-pages.yml → Run workflow → Branch `main` → Run workflow.
2. 실행이 초록색으로 끝나면 `deploy` 작업의 "Inject sbiz365 keys" 단계 로그를 연다.
   - 정상: `주입한 라우트 11/11개: simple, detail, …`
   - `키가 없는 라우트: …` 경고가 있으면 키 파일에 그 라우트 키가 없거나 이름을 인식하지 못한 것. 라우트 이름만 보고하고 키 값은 옮겨 적지 않는다.
   - `시크릿 SBIZ365_KEYS_JSON 이 비어 있습니다` 경고면 1 의 이름 철자를 확인한다.
   - `SBIZ365_KEYS_JSON 에서 인증키를 읽지 못했습니다` 오류면 시크릿 값이 키 파일 내용이 아니다(경로만 붙였거나 일부만 복사된 경우). 사이트는 그대로 배포되고 상권정보만 연동 대기로 남는다. 1 을 다시 해서 값을 덮어쓴 뒤 워크플로를 재실행한다. 로그의 형식 진단(길이·줄 수 등)에는 키 값이 들어 있지 않다.
   - `check` 작업만 돌고 `deploy` 가 건너뛰어졌으면 2 의 Source 가 아직 바뀌지 않은 것.
3. 이후에는 main 에 푸시될 때마다 같은 워크플로가 키를 주입해 배포한다. 추가 조치 없음.

## 4. 연동 확인 (국내 브라우저)

소상공인365 는 해외 IP 를 차단하므로 반드시 국내 PC 브라우저로 본다.

1. https://www.hyoyul.co.kr/pages/market.html#simple 을 열고 강력 새로고침(Ctrl+Shift+R).
2. 탭 11개를 차례로 눌러 각각 소상공인365 화면이 뜨는지 확인한다.

| 순서 | 탭 이름 | 주소 |
|---|---|---|
| 1 | 간단분석 | https://www.hyoyul.co.kr/pages/market.html#simple |
| 2 | 상세분석 | https://www.hyoyul.co.kr/pages/market.html#detail |
| 3 | 점포당 매출액 추이 | https://www.hyoyul.co.kr/pages/market.html#slsIdex |
| 4 | 업소현황 | https://www.hyoyul.co.kr/pages/market.html#storSttus |
| 5 | 업력현황 | https://www.hyoyul.co.kr/pages/market.html#stcarSttus |
| 6 | 상권지도 | https://www.hyoyul.co.kr/pages/market.html#startupPublic |
| 7 | 테마상권 분석 | https://www.hyoyul.co.kr/pages/market.html#hpReport |
| 8 | 배달분석 | https://www.hyoyul.co.kr/pages/market.html#delivery |
| 9 | 관광 축제 정보 | https://www.hyoyul.co.kr/pages/market.html#tour |
| 10 | 창업기상도 | https://www.hyoyul.co.kr/pages/market.html#weather |
| 11 | SNS 분석 | https://www.hyoyul.co.kr/pages/market.html#snsAnaly |

3. 모바일 폭(브라우저 창을 400px 안팎으로 줄임)에서는 탭 대신 「분석 종류」 선택 상자가 나온다. 항목을 바꾸면 주소의 `#라우트`와 화면이 함께 바뀌는지 본다.

화면이 안 뜰 때 보는 순서:

- "연동 대기" 안내 문구가 그대로다 → 키 미주입. 3 의 로그와 브라우저 캐시를 확인한다.
- iframe 은 뜨는데 "인증 실패"류 문구 → 그 탭의 키와 라우트 짝이 틀렸거나, 키가 등록 도메인에 묶여 있다. 임시승인 신청서에 적은 사이트 주소가 `hyoyul.co.kr` 인지 대표님께 확인한다.
- iframe 이 완전히 빈 화면 → 해외 IP·VPN 여부, 브라우저 확장(광고 차단)의 iframe 차단 여부를 본다.
- 사이트에 CSP 는 없고 HTTPS 는 적용되어 있어 혼합 콘텐츠 문제는 없다.

## 5. 증빙 캡처 11장

- 탭마다 1장. **브라우저 주소창의 hyoyul.co.kr 주소, 홈페이지 상단 메뉴, 연동 화면**이 한 장에 함께 보이게 창 전체를 캡처한다(Windows: Alt+PrtSc 또는 Win+Shift+S 의 창 캡처).
- 가능하면 지역을 하나 선택해 결과가 나온 상태로 찍는다. 11장 모두 같은 지역이면 보기 좋다.
- 창 크기는 1920×1080 전후를 권한다. 상단 메뉴는 스크롤해도 화면 위에 고정되므로, 탭이 메뉴 바로 아래에 오도록 조금 내린 뒤 찍으면 메뉴·탭·연동 화면이 한 장에 들어온다.
- 파일명 `연동화면_<탭 이름>.png` (예: `연동화면_간단분석.png`). 장당 5MB 이하, 넘으면 jpg.
- 캡처에 개발자도구·주소 표시줄 외의 URL 미리보기 등 **키가 드러나는 화면이 섞이지 않게** 한다. iframe 주소(키 포함)는 화면에 보이지 않는 것이 정상이다.
- 공단 첨부 제한: 파일당 5MB, 5개 이하, 형식 xlsx·pptx·txt·pdf·jpg·jpeg·png·hwp.

## 6. 전달

- 캡처 11장과 `docs/sbiz365_url_list.txt`(이미 작성됨, 내용은 4 의 표와 같음)를 대표님께 전달한다.
- 상권분석 코드 세션(`analysis-of-commercial-power`)이 API 별 증빙서 PDF 에 연동 화면과 URL 을 넣어 최종 제출 파일을 만든다.

## 7. 지켜야 할 것

- 키 값을 대화·커밋·이슈·캡처에 쓰지 않는다. 키 파일을 화면에 출력(cat, type)하지 않는다.
- 저장소에 키가 들어간 파일을 커밋하지 않는다. `pages/market.html` 의 자리표시자를 손으로 키로 바꾸지 않는다.
- Pages 설정에서 Custom domain 을 지우거나 바꾸지 않는다.

## 8. 완료 보고에 담을 것

시크릿 등록 여부, Pages Source 변경 여부, 배포 로그의 주입 라우트 수(11/11), 탭 11개 동작 여부(국내 브라우저 기준), 캡처 11장 위치, 막힌 점. 키 값은 쓰지 않는다.

## 9. 넘길 때 붙여 넣을 요약

```
hyoyul.co.kr 「상권정보」 페이지(소상공인365 오픈API 11종 연동)의 마무리 작업을 해 주세요. 페이지와 배포 워크플로는 이미 main 에 있고, 인증키 주입 설정과 확인·캡처만 남았습니다.
상세: Hyoyul-homepage 저장소(main)의 docs/sbiz365_portal_setup_handoff.md
할 일: ① GitHub 시크릿 SBIZ365_KEYS_JSON 등록(값 = PC 의 ~/.sbiz365_api.json 내용 전체, 화면 출력 없이 클립보드로) ② Settings > Pages > Source 를 GitHub Actions 로 변경 ③ Actions 에서 "Deploy site to GitHub Pages" 실행, 로그에서 "주입한 라우트 11/11개" 확인 ④ 국내 브라우저로 https://www.hyoyul.co.kr/pages/market.html 의 11개 탭 확인 ⑤ 탭별 캡처 11장(주소창·상단 메뉴·연동 화면이 함께 보이게, 파일명 연동화면_<탭 이름>.png).
키 값은 대화·커밋·캡처에 쓰지 말 것.
```
