# 효율경영자문 홈페이지 배포 매뉴얼

기준일 2026.09.10 / 저장소 JAEMIN-BYEON/Hyoyul-homepage / 도메인 hyoyul.co.kr (가비아 등록)

## 0. 구조 요약

- 호스팅: GitHub Pages (무료). main 브랜치에 푸시하면 1~2분 내 자동 반영 (상권정보 키 주입 설정은 4장)
- 도메인: 가비아 DNS를 GitHub로 향하게 변경 (아래 표)
- 상담 폼: Formspree 연결 완료, kmo5738@hyoyul.co.kr로 접수 메일 수신
- 폰트·이미지: 저장소에 셀프호스팅 완료, 외부 의존 없음

## 1. 최초 배포 (1회)

### 1-1. GitHub Pages 켜기 — 약 3분

1. github.com/JAEMIN-BYEON/Hyoyul-homepage 접속 → Settings → 왼쪽 메뉴 Pages
2. Build and deployment > Source: **Deploy from a branch**
3. Branch: **main** / 폴더 **/ (root)** 선택 → Save
4. 1~2분 뒤 `https://jaemin-byeon.github.io/Hyoyul-homepage/` 에서 사이트 확인
5. Custom domain 칸에 `www.hyoyul.co.kr` 입력 → Save (저장소의 CNAME 파일과 일치해야 함. 이미 넣어둠)

### 1-2. 가비아 DNS 변경 — 약 5분 + 전파 대기

My가비아 → 도메인 → hyoyul.co.kr → 관리 → DNS 정보 → DNS 관리에서:

| 작업 | 타입 | 호스트 | 값/위치 |
|---|---|---|---|
| 삭제 | 기존 클릭엔 관련 A/CNAME 레코드 전부 | | |
| 추가 | A | @ | 185.199.108.153 |
| 추가 | A | @ | 185.199.109.153 |
| 추가 | A | @ | 185.199.110.153 |
| 추가 | A | @ | 185.199.111.153 |
| 추가 | CNAME | www | jaemin-byeon.github.io. |

- 전파는 보통 수 분~수 시간. `hyoyul.co.kr`과 `www.hyoyul.co.kr` 둘 다 새 사이트가 뜨는지 확인
- 확인 후 GitHub Settings → Pages에서 **Enforce HTTPS** 체크 (인증서 자동 발급, 최대 24시간)

### 1-3. 클릭엔 해지 — DNS 전파 확인 후에만

새 사이트 접속이 확인되기 전에 해지하면 그 사이 홈페이지 공백이 생김. 반드시 순서 지킬 것.

### 1-4. 상담 폼 이메일 연동 (Formspree): 완료 (2026-12-29)

- 폼 주소 `https://formspree.io/f/xbgywzqo`, 폼 이름 "홈페이지 상담문의", 수신 메일 kmo5738@hyoyul.co.kr
- 허용 도메인이 hyoyul.co.kr로 제한되어 있어 미리보기나 localhost에서는 접수되지 않는다. reCAPTCHA는 꺼 둔다(켜면 화면 이동 없는 전송이 실패한다).
- 무료 플랜은 월 50건까지 접수된다.
- 보유 기간 1년이 지난 문의는 메일함과 Formspree 양쪽에서 삭제한다.

### 1-5. 인사이트 글쓰기 게시판

- 화면: `pages/insights-write.html`. 인사이트 목록 오른쪽 아래의 작은 자물쇠로 들어간다. 검색에는 나오지 않는다.
- 글은 `content/insights.json`, 첨부 파일은 `assets/insights/글번호/`에 저장된다. 배포할 때 `tools/build_insights.py`가 인사이트 목록과 칼럼 페이지(`pages/column-글번호.html`), 사이트맵을 만든다. 칼럼 페이지는 저장소에 올리지 않는다. `pages/insights.html`의 글 목록은 직접 고치지 않는다.
- 글쓰기 화면의 분야는 `content/insights.json`의 `cats`에서 고친다.
- 비밀번호 확인과 저장은 구글 Apps Script(`tools/board/Code.gs`)가 한다. 비밀번호와 GitHub 토큰은 스크립트 속성에만 두고 저장소에는 적지 않는다.
- 연결: 2027-01-01. 웹 앱 주소는 `https://script.google.com/macros/s/AKfycby9U_OZwkYj22f9WdwoZWQPzZ9rHergyoXdp5ZXPoQVlCw-JWoefJcq_kcx86EcyiWC/exec` 이고 `pages/insights-write.html`의 `data-endpoint`에 들어 있다.
- GitHub 토큰 `hyoyul-insights-board`는 2028-01-01에 만료된다. 그 전에 교체한다.
- 글쓰기 화면이 `main`에 직접 커밋한다. 작업할 때는 `main`을 먼저 받고, `main`에 강제 푸시하지 않는다.
- 비밀번호를 잊으면 스크립트 속성 `PASSWORD`를 새 값으로 고친다. 잠겼을 때는 `FAILS`, `LOCK_UNTIL`을 지운다.
- GitHub 토큰이 만료되면 새로 만들어 `GITHUB_TOKEN`에 넣는다. 저장할 때 "저장소 연결 권한" 오류가 나오면 만료를 먼저 확인한다.
- `Code.gs`를 고치면 Apps Script에서 "배포 관리 > 수정 > 새 버전"으로 배포해야 반영된다. 주소는 그대로다.
- 저장소가 공개라 지운 파일도 과거 기록에 남는다. 고객사 자료와 개인정보는 올리지 않는다.
- PDF 표시: `assets/js/vendor/pdfjs` (pdf.js 6.5.438, Apache-2.0)

## 2. 배포 후 수정 흐름 (점진 개선)

1. Claude Code 세션에서 수정 요청 (지금처럼)
2. 수정 내용을 **main 브랜치에 병합·푸시하는 것까지** 요청 — main에 반영되어야 실사이트에 뜸
3. 푸시 후 1~2분 내 자동 반영. 별도 업로드·빌드 작업 없음
4. 시안 미리보기(아티팩트)는 참고용이며 실사이트와 무관

## 3. 남은 콘텐츠 작업 (사이트는 운영하면서 채움)

- [x] Formspree 연결 (1-4)
- [ ] 전문인력 상반신 사진 7명 (칸은 준비됨, 파일만 주면 반영)
- [ ] 이태휘·김민지 학력, 김민지 자격
- [ ] (주)에스엠피 로고 원본 (회사에 요청)
- [ ] 이용약관·개인정보처리방침 페이지 (푸터 링크 #none 상태)
- [ ] 인사이트 칼럼 8편·FAQ 검수
- [ ] 네이버 서치어드바이저·구글 서치콘솔 등록 (검색 노출, 선택)

## 4. 상권정보 페이지 (소상공인365 오픈API 연동)

- 페이지: `pages/market.html` (https://www.hyoyul.co.kr/pages/market.html). 탭 11개가 해시 주소(#simple 등)로 구분되고, 탭마다 소상공인365 화면을 iframe 으로 연동한다.
- 인증키는 저장소에 없다. 저장소의 `market.html` 에는 자리표시자만 있고, 배포 워크플로(`.github/workflows/deploy-pages.yml`)가 GitHub Actions 시크릿 `SBIZ365_KEYS_JSON` 을 읽어 **배포 산출물에만** 주입한다(`tools/inject_sbiz_keys.py`, 키 값은 로그에 출력하지 않음).
- 키가 주입되지 않은 상태에서는 탭마다 "연동 대기" 안내만 보인다.

### 최초 1회 설정

1. 저장소 → Settings → Secrets and variables → Actions → New repository secret
   - Name: `SBIZ365_KEYS_JSON`
   - Secret: PC 의 `~/.sbiz365_api.json` 파일 내용 전체를 붙여 넣는다
2. 저장소 → Settings → Pages → Build and deployment → Source 를 **GitHub Actions** 로 변경 (커스텀 도메인·HTTPS 설정은 유지된다)
3. 저장소 → Actions → "Deploy site to GitHub Pages" → Run workflow (main)
4. 실행 로그의 "주입한 라우트 11/11개" 확인 후, 국내 브라우저로 11개 탭 확인

Source 를 바꾼 뒤에는 main 에 푸시될 때마다 이 워크플로가 키를 주입해 배포한다. Source 가 "Deploy from a branch" 인 동안에는 워크플로가 배포를 건너뛰고 기존 방식으로 게시된다(상권정보는 연동 대기 상태).

### 키 교체·만료

- 키가 바뀌면 시크릿 값만 새 파일 내용으로 갱신하고 워크플로를 다시 실행한다. 코드 수정은 필요 없다.
- 임시승인 기간(2026-09-10 ~ 12-30) 이후 정식승인 키를 받으면 같은 방법으로 교체한다.

## 5. 문제가 생기면

- 사이트가 안 뜸: GitHub 저장소 → Actions 탭에서 pages-build-deployment 실패 여부 확인
- 도메인 접속 안 됨: 가비아 DNS 레코드 값과 위 표 대조, 전파 대기 (최대 48시간)
- 폼 메일 안 옴: Formspree 대시보드에서 접수 여부 확인, 스팸함 확인
- 무엇이든 Claude Code 세션에 증상을 말하면 원인 확인 가능
