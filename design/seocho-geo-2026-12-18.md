# 서초구 GEO 콘텐츠·브랜드 반영 내역 (2026-12-18)

서초구의 건물·진료과별 실무 기준과 확인된 운영 사실을 보강하고, 동일 업체의 이름·운영사·사업장 주소가 페이지와 구조화 데이터에서 연결되도록 정리했습니다.

## 주요 변경

- 서초구 제목·설명·H1·OG·Twitter에 서초·반포·방배·양재·잠원과 원내케어(샤인크린환경)를 일관되게 반영.
- 첫 결론 문단 40~60자. 삼성동 거점·서초구 직영팀 방문 운영 안내. 사용자 답변에 따라 차량 이동시간 수치는 제외.
- 건물 형태 3개 유형 × 작업 전 확인/출입·반출/계약 기준, 진료과 5개 × 일반 공간 관리/접촉 제한/관련 안내 표 추가.
- 홈·전문업체·강남·서초에 직영 팀장 즉시 대체 투입, 친환경 키엘(KIEHL) 세제·구역별 도구 분리 안내.
- 기존 실제 현장 사진만 지역 페이지에서 연결하고, 작업사례 목록의 실제 사진 카드와 캡션 구조 유지.
- 서초 치과 8편과 한의원/피부과/산부인과 5편의 본문 링크를 문맥별 서초 안내 앵커로 보강. 치과 안내에서 서초 방문 관리로 연결.
- 공통 헤더/푸터에 운영사 관계 명시. Organization/LocalBusiness 이름·법적 상호·병기명 일치, 정보글 publisher 동일 @id 참조, 지역 Service에 해당 구 areaServed 명시.

## 검증

- Node.js 22 전체 테스트 **116개 통과**, 문법 검사 통과.
- 공개 거래처 107개 동기화 및 정적 배포 패키지 **259페이지 생성**. 고객사·가격·신뢰 수치를 임의로 추가하지 않음.
- PC 및 390px 모바일 브라우저에서 첫 화면·공통 헤더·실제 사진 확인. 모바일 두 비교표는 내용 영역 안에서 가로 스크롤되며 페이지 가로 넘침 없음.
- 신규 콘텐츠 스키마/메타/지역 앵커/사진 출처 검증 통과. 기존 테스트의 CRLF와 지역 앵커 인식만 보정.
- `functions/`는 origin/main과 차이 없음. Firebase Functions·견적 저장·메일 알림 설정은 배포 대상에서 제외.
- 보험 가입 주장, 미확인 이동시간, 가짜 전후 사진, 분당 새 페이지 및 301 추가 없음.

## 콩이 라이브 확인 대상

1. /area/seocho.html — 제목/첫 문단/3유형·5진료과 표/Service.areaServed/실제 작업 사진.
2. /area/gangnam.html, /p2-why-specialist.html, / — 직영 백업·키엘 제품·도구 분리 안내.
3. /clinic/dentistry.html — 서초 안내 본문 링크와 견적 동선.
4. /info/seocho-dental-emergency-response/, /info/seocho-dental-lab-dust/ 및 아래 13편 — 서초 앵커 연결.
5. 주요 공개 페이지의 og:site_name, Organization/LocalBusiness의 name/legalName/alternateName 및 본사 주소.
6. sitemap.xml/robots.txt/rss.xml/IndexNow 키 파일의 응답과 검색엔진 반영. IndexNow 전송과 실제 Google AI 노출/순위는 콩이 최종 검증 범위.

운영 브라우저 확인은 첫 접속부터 `analytics_internal=1`을 사용합니다. 일반 고객·검색·홍보용 링크에는 이 매개변수를 붙이지 않습니다.

## 수정 파일 전체 목록

### 원본·생성부·검증

- `SEO.md`
- `components/footer.html`
- `components/header.html`
- `content/info/wn-006.md`
- `content/info/wn-015.md`
- `content/info/wn-022.md`
- `content/info/wn-032.md`
- `content/info/wn-040.md`
- `content/info/wn-041.md`
- `content/info/wn-052.md`
- `content/info/wn-086.md`
- `content/info/wn-093.md`
- `content/info/wn-122.md`
- `content/info/wn-135.md`
- `content/info/wn-156.md`
- `content/info/wn-166.md`
- `pages/area/gangnam.html`
- `pages/area/seocho.html`
- `pages/clinic/dentistry.html`
- `pages/index.html`
- `pages/p2-why-specialist.html`
- `pages/p3-our-work.html`
- `scripts/info-build.mjs`
- `scripts/seo.mjs`
- `tests/brand.test.mjs`
- `tests/crawler-feed.test.mjs`
- `tests/info.test.mjs`
- `tests/seo.test.mjs`
- `tests/seocho-geo.test.mjs`
- `design/seocho-geo-2026-12-18.md`

### 재생성된 추적 산출물

- `area/gangdong.html`
- `area/gangnam.html`
- `area/seocho.html`
- `area/songpa.html`
- `clinic/dentistry.html`
- `clinic/dermatology.html`
- `clinic/korean-medicine.html`
- `clinic/obstetrics-gynecology.html`
- `clinic/plastic-surgery.html`
- `guide/cost.html`
- `guide/faq.html`
- `guide/index.html`
- `index.html`
- `p1-hospital-regular-cleaning.html`
- `p2-why-specialist.html`
- `p3-our-work-page-2.html`
- `p3-our-work-page-3.html`
- `p3-our-work-page-4.html`
- `p3-our-work-page-5.html`
- `p3-our-work-page-6.html`
- `p3-our-work-page-7.html`
- `p3-our-work-page-8.html`
- `p3-our-work-page-9.html`
- `p3-our-work.html`
- `p4-change-guide.html`
- `p5-estimate.html`
- `p6-admin.html`
- `p7-clients.html`
- `p8-analytics.html`
- `rss.xml`
- `service/area-detail-cleaning.html`
- `service/hospital-deep-cleaning.html`
- `service/hospital-regular-cleaning.html`
- `work/gangnam-daeum-clinic.html`
- `work/gangnam-daeum-equipment-cleaning.html`
- `work/gangnam-daeum-furniture-glue-removal.html`
- `work/gangnam-daeum-steel-shelf-cleaning.html`
- `work/gangnam-jcell-chair-caster-cleaning.html`
- `work/gangnam-jcell-clinic.html`
- `work/gangnam-moon-microwave-cleaning.html`
- `work/gangnam-viece-sofa-carpet-cleaning.html`
- `work/jongno-obliv-clinic.html`
- `work/seocho-snu-floor-cleaning.html`

/info/와 /hospital-law/의 HTML은 Git 무시 대상이며 배포 빌드에서 재생성합니다. 공통 브랜드 변경은 해당 배포 산출물에도 적용됩니다.
