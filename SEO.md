# 검색 최적화 운영

## 이번 반영 사항

- 주요 공개 페이지의 고유한 제목·설명문·H1과 관련 서비스 링크를 정리했습니다.
- ISO·살균·멸균·감염 예방을 주장하는 문구를 제거했습니다. 근거 자료를 확인할 수 없던 재계약률 문구는 삭제하고 등록 거래처 수(전체 107곳 중 병원·의원 40곳)를 표시합니다. 고객 유지기간 12개월+, 평균 근속 4년+는 사용자 확인에 따라 유지했습니다.
- 등록 거래처 수와 현재 운영 현장 수를 구분합니다. 메인과 전문업체 페이지의 숫자는 공개 거래처 스냅샷에서 함께 집계합니다.
- 실제 사진은 후속 보완 대상입니다. 공간별 작업 기록의 예시 표시는 유지했습니다. 사업자 정보는 사용자 제공 내용으로 반영했습니다. 검색 등록은 후속 작업입니다.

## 검색·AI 크롤러와 RSS 피드

`robots.txt`와 `rss.xml`은 빌드할 때 자동으로 다시 만들어집니다(`scripts/seo.mjs`, `scripts/rss.mjs`). 손으로 고치지 말고 원본 값을 수정한 뒤 다시 빌드합니다.

- **robots.txt**: Googlebot, Yeti·Daum(네이버·다음), Bingbot, Applebot, OAI-SearchBot·ChatGPT-User(OpenAI), PerplexityBot, Claude-SearchBot·ClaudeBot, Google-Extended, Applebot-Extended를 각각 `Allow: /`로 명시합니다. 관리자 화면(`/p6-admin.html`, `/p7-clients.html`, `/p8-analytics.html`)만 모든 크롤러에 대해 막습니다. 하단에 `sitemap.xml`과 `rss.xml` 위치를 함께 적습니다.
- **rss.xml**: RSS 2.0 피드로 정보글(`/info/`), 법령 안내(`/hospital-law/`), 주요 지역·서비스 페이지를 담습니다. 최근 항목 50건까지이며, 글 항목에는 본문(`content:encoded`)이 함께 들어갑니다. 발행일이 없는 안내 페이지는 최종 검토일을 사용합니다.
- 모든 공개 페이지 `<head>`에 `<link rel="alternate" type="application/rss+xml">`을 넣어 피드 주소를 알립니다.

네이버 서치어드바이저에서는 **요청 → RSS 제출**에 `https://www.wonnaecare.co.kr/rss.xml`을 넣고, **사이트맵 제출**에는 `sitemap.xml`을 넣습니다. RSS는 항목 수가 많으면 검증이 실패하는 사례가 있어 50건으로 제한했습니다. 새 글은 `/info/`에 발행하면 다음 빌드부터 피드에 자동으로 들어갑니다.

## IndexNow (Bing·Copilot 즉시 색인 알림)

`site.config.json`의 `indexNowKey`는 비밀값이 아닌 공개 검증 키입니다. 빌드하면 사이트 루트에 `{key}.txt`(키 문자열만 담은 파일)가 함께 만들어지고, `npm run package`가 이 파일을 `_site`에 넣어 GitHub Pages로 배포합니다. 키를 바꾸면 이전 32자리 키 파일은 빌드와 패키지 단계에서 자동으로 지웁니다.

- `npm run indexnow -- --dry-run`: 전송할 주소만 확인합니다(홈, 지역 4곳, 무료견적, FAQ, 법령·지침, 정보 목록, 사이트맵).
- `npm run indexnow`: `https://api.indexnow.org/indexnow`로 `host`·`key`·`keyLocation`·`urlList`를 POST합니다. 정상 응답은 200 또는 202입니다.
- `npm run indexnow -- --all`: 사이트맵의 전체 주소를 한 번에 알립니다(수정 페이지가 많을 때).

배포 직후 키 파일이 `https://www.wonnaecare.co.kr/{key}.txt`에서 200과 키 본문으로 응답하는지 먼저 확인한 뒤 전송합니다. Bing 웹마스터 도구의 IndexNow 항목에서도 같은 키가 확인됩니다.

## 대표 도메인 설정

`site.config.json`의 `siteUrl`은 정식 주소 `https://www.wonnaecare.co.kr/`입니다. 모든 공개 페이지의 canonical·og:url·구조화 데이터와 사이트맵은 이 주소를 기준으로 생성됩니다. 도메인을 변경하면 이 값 또는 빌드 환경의 `SITE_URL`을 변경하고 다시 빌드·배포합니다.

모든 공개 페이지에 절대 canonical·og:url과 회사의 고정 URL·식별자를 생성합니다. `sitemap.xml`은 주요 공개 페이지 20개와 업체 목록의 추가 페이지를 포함하며, robots.txt에 Sitemap 주소를 함께 기록합니다. 관리자 세 페이지(P6·P7·P8)는 noindex를 유지하고 사이트맵에서 제외합니다. 업체 목록의 추가 페이지는 페이지별 제목·설명문과 자기 자신을 가리키는 canonical을 사용합니다.

구조화 데이터는 확인된 이름·전화번호의 Organization, 페이지 정보의 WebPage, 서비스 안내의 Service만 사용합니다. 사용자가 제공한 사업자등록번호·사업장 주소를 Organization에 함께 반영합니다. 대표자는 공통 하단에 표시합니다. 미제공 인증·별점은 추가하지 않습니다.

Q&A가 있는 페이지는 화면에 보이는 질문·답변과 같은 문장으로 FAQPage를 생성합니다(`scripts/faq-schema.mjs`). 대상은 `details.content-faq` 블록을 쓰는 주요 페이지와 홈의 FAQ 섹션, 그리고 관리정보 글 본문의 `## 자주 묻는 질문` 섹션입니다. 질문이 2개 미만이면 생성하지 않습니다.

`robots.txt`는 OAI-SearchBot과 일반 검색봇의 공개 페이지 접근을 허용하며 `https://www.wonnaecare.co.kr/sitemap.xml`을 안내합니다. 배포물의 robots.txt는 정식 도메인 최상위 `/robots.txt`에 제공합니다. `deployment/host-root/robots.txt`와 `scripts/deploy-host-robots.ps1`은 이전 GitHub 기본 주소용 보관 자료이며 현재 도메인 배포에 사용하지 않습니다. CDN·호스팅 방화벽의 봇 허용 상태는 실제 배포 환경에서 별도 확인해야 합니다.

## 자동 배포(준비됨, 관리자 1회 설정 필요)

`deployment/workflows/build-and-publish.yml`에 `main` push 시 `npm ci → npm test → npm run package` 후
`codex/site-release`로 산출물만 밀어 넣는 워크플로가 준비되어 있습니다. GitHub App 권한에 워크플로 파일
쓰기(`workflows`)가 없어 `.github/workflows/`로 바로 올리지 못했으므로, 저장소 관리자 권한으로 이 파일을
`.github/workflows/build-and-publish.yml`로 옮겨 한 번만 커밋하면 이후 배포가 자동화됩니다.
그 전까지는 `npm run package` 후 `_site/`를 `codex/site-release`에 반영하는 수동 절차를 사용합니다.

## 거래처 페이지와 동기화

카드는 한 페이지에 12개씩 표시합니다. 첫 페이지는 `p3-our-work.html`, 다음 페이지는 `p3-our-work-page-2.html` 형식입니다. 페이지 번호는 실제 `<a href>` 링크이며, JavaScript 없이도 해당 페이지에 필요한 카드와 이동 링크가 포함됩니다. 페이지마다 자신의 canonical을 사용합니다. 분류·지역·종목 필터를 제공하며, 상단에는 전체 등록 거래처 수만 표시합니다. 필터는 URL 쿼리에 보존되며 페이지 이동 후에도 적용됩니다. 초기 HTML의 공개 전용 JSON을 이용하므로 Firestore 연결이 실패해도 최근 스냅샷으로 필터링할 수 있습니다. 필터 없이 접근하면 기존처럼 전체 거래처를 병원 우선으로 표시합니다.

원본 거래처 조회는 관리자 전용입니다. 공개 자료는 `public_client_records`의 외부 노출명·종목·주소·분류 네 항목만 사용합니다. 공개 이름에는 실제 업체명을 사용하며 등록번호와 내부 필드는 HTML·구조화 데이터에 넣지 않습니다.

- 브라우저 화면: 기존 Firestore 실시간 연결로 관리자 저장 내용을 반영합니다.
- 로컬 개발 서버: HTML 요청 시 공개 컬렉션을 읽어 스냅샷과 초기 HTML을 갱신합니다. 네트워크 장애 시 최근 스냅샷을 사용합니다. 오프라인 작업은 `PUBLIC_CLIENTS_SYNC=0`으로 실행합니다.
- 정적 운영 사이트: 관리자 저장만으로 이미 배포된 HTML 파일이 바뀌지는 않습니다. **아래 배포 빌드를 실행하고 결과물을 배포해야** 초기 HTML과 검색봇이 읽는 내용도 최신으로 바뀝니다. 상시 자동 배포는 호스팅 확정 후 연결할 후속 작업입니다.

```text
npm run build:public
```

이 명령은 관리자 인증 없이 공개 네 항목만 읽고, 전체 페이지를 재생성합니다. 동기화에 실패하면 배포용 갱신은 실패 처리하여 오래된 자료를 새 자료로 오인해 배포하지 않습니다. 로컬 스냅샷만으로 다시 빌드하려면 `npm run build`를 사용합니다.

## 배포 준비

현재 공개 주소가 설정되어 있습니다. 아래 명령으로 최신 공개 자료를 동기화한 뒤 배포물을 생성합니다.

```text
npm run package
```

최신 공개 자료를 조회한 뒤 `_site/`에 배포용 파일만 복사합니다. 홈페이지를 배포할 때는 저장소 전체 대신 이 폴더를 사용합니다. 원본 거래처 TSV, 백업, 개발 스크립트·테스트는 포함하지 않습니다. 공개 자료를 다시 조회하지 않고 로컬 스냅샷으로 산출물을 확인하려면 `npm run package:preview`를 사용합니다.

Google Search Console의 소유 확인과 사이트맵 제출은 사용자 제공 화면에서 완료된 것으로 확인했습니다. 페이지의 Google·네이버 소유 확인 메타 태그는 설정값을 유지합니다. 배포 후 정식 사이트의 `/sitemap.xml`과 `/robots.txt`, 신규 페이지의 정상 응답을 확인하고 Search Console의 색인 상태를 점검합니다. 현재 색인 상태는 로컬 파일만으로 확인할 수 없습니다.

GitHub Pages의 도메인 설정 파일 `CNAME`은 `siteUrl` 호스트와 일치할 때 `_site/`에도 포함합니다.

## 검증

```text
npm run check
npm test
node scripts/verify-public-clients.mjs
```

테스트는 제목·설명문·구조화 데이터, 합의한 수치 유지, 서비스 문구 정리, 모든 거래처의 페이지 분배, 실제 이동 링크, 도메인 하위 경로의 canonical·사이트맵, 관리자 검색 제외와 공개 필드 제한을 확인합니다. 검색 노출 순위는 별도 운영 지표이며 이 검증이 첫 번째 추천을 보장하지 않습니다.

## 콘텐츠 운영 기준

- 서비스 가능 지역은 사용자 확인에 따라 서울·경기 전역으로 안내합니다. 개별 방문 주기·시간대는 병원 위치·면적·인력 조건을 확인한 뒤 협의합니다.
- 다른 청소업체를 일반화하는 비교는 사용하지 않고 원내케어의 전담 인력·도구 분리·작업 범위·시간 조율 기준을 설명합니다.
- 실제 현장 사진과 고객 동의가 필요한 사례, 검색엔진 소유 확인·사이트맵 제출은 후속 작업입니다.
