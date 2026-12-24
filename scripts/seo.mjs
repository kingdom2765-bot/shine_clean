export { clientPagePath } from '../public-client-model.js';
export function siteBase(value) {
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || ['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('siteUrl에는 정식 HTTPS 사이트 주소를 입력해 주세요.');
  return url.href.endsWith('/') ? url.href : `${url.href}/`;
}

export const publicPages = ['index.html', 'p1-hospital-regular-cleaning.html', 'p2-why-specialist.html', 'p3-our-work.html', 'p4-change-guide.html', 'p5-estimate.html', 'area/gangnam.html', 'area/seocho.html', 'clinic/dermatology.html', 'clinic/plastic-surgery.html', 'guide/cost.html', 'guide/faq.html', 'service/hospital-regular-cleaning.html', 'service/area-detail-cleaning.html', 'service/hospital-deep-cleaning.html', 'clinic/dentistry.html', 'clinic/obstetrics-gynecology.html', 'clinic/korean-medicine.html', 'area/songpa.html', 'area/gangdong.html', 'work/jongno-obliv-clinic.html', 'work/gangnam-jcell-clinic.html', 'work/gangnam-daeum-clinic.html', 'work/gangnam-daeum-equipment-cleaning.html', 'work/gangnam-moon-microwave-cleaning.html', 'work/gangnam-daeum-furniture-glue-removal.html', 'work/gangnam-daeum-steel-shelf-cleaning.html', 'work/gangnam-jcell-chair-caster-cleaning.html', 'work/gangnam-viece-sofa-carpet-cleaning.html', 'work/seocho-snu-floor-cleaning.html', 'work/mason-sofa-carpet-cleaning.html', 'work/myeongdong-gongcha-restroom-cleaning.html', 'work/onlif-nursing-uniform-organization.html', 'work/obliv-water-feature-cleaning.html', 'work/payhere-office-cleaning.html', 'work/jcell-laundry-organization.html', 'work/thebookcompany-meeting-table-cleaning.html', 'work/thebookcompany-large-insect-screen-cleaning.html', 'work/thebookcompany-elevator-cleaning.html', 'work/ian-womens-clinic-floor-wax-coating.html', 'work/seoulrian-dental-detail-cleaning.html', 'work/viece-clinic-sofa-care.html', 'work/bestofme-clinic-floor-cleaning.html', 'work/obliv-clinic-under-sofa-dust.html', 'clinic/internal-medicine.html', 'area/gangseo.html', 'area/yeongdeungpo.html', 'area/mapo.html', 'area/nowon.html', 'area/eunpyeong.html', 'area/gwanak.html', 'opening-cleaning.html'];
const labels = ['홈', '서비스 제공 범위', '인력·품질관리', '거래처·작업 기록', '업체교체 안내', '무료견적 상담', '강남구 병원청소', '서초구 병원청소', '피부과 청소', '성형외과 청소', '병원청소 비용', '자주 묻는 질문', '병원 정기청소', '공간별 세부 집중청소', '병원 대청소', '치과 청소', '산부인과 청소', '한의원 청소', '송파구 병원청소', '강동구 병원청소', '오블리브 의원 청소 사례', '제이셀 성형외과의원 청소 사례', '다음산부인과 청소 사례', '다음산부인과 의료기기 하단 청소 사례', '문클리닉 전자레인지 내부 청소 사례', '다음산부인과 가구 풀 제거 사례', '다음산부인과 철제 선반 먼지 제거 사례', '제이셀 성형외과의원 의자 바퀴 청소 사례', '비에체피부과 소파·카펫 청소 사례', '에스앤유 여성의원 바닥 청소 사례', '메이슨의원 소파·카페트 청소 사례', '공차 명동점 화장실 청소 사례', '온리프의원 간호복 정리 사례', '오블리브의원 수조 청소 사례', '페이히어 사무실 청소 사례', '제이셀의원 세탁물 정리정돈 사례', '더북컴퍼니 회의실 테이블 청소 사례', '더북컴퍼니 대형 방충막 청소 사례', '더북컴퍼니 엘리베이터 청소 사례', '아이앤여성의원 바닥 청소·왁스 코팅 사례', '서울리안치과 창틀·스테인리스 뚜껑·출입 유리문 청소 사례', '비에체의원 소파 청소 사례', '베스트오브미여성의원 바닥 세정작업 사례', '오블리브 의원 소파 아래 먼지 제거 사례', '내과 청소', '강서구 병원청소', '영등포구 병원청소', '마포구 병원청소', '노원구 병원청소', '은평구 병원청소', '관악구 병원청소', '개원 전 준공청소'];
export const pageUrl = (base, path) => base ? new URL(path === 'index.html' ? './' : path === 'guide/index.html' ? 'guide/' : path, base).href : null;
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
export function relatedLinks(path) {
  if (!publicPages.includes(path)) return '';
  const links = {
    'work/seoulrian-dental-detail-cleaning.html': [15, 13, 3, 5],
    'work/viece-clinic-sofa-care.html': [13, 12, 3, 5],
    'work/bestofme-clinic-floor-cleaning.html': [16, 13, 3, 5],
    'work/obliv-clinic-under-sofa-dust.html': [13, 12, 3, 5],
    'work/ian-womens-clinic-floor-wax-coating.html': [16, 13, 3, 5],
    'work/thebookcompany-elevator-cleaning.html': [36, 37, 3, 5],
    'work/thebookcompany-large-insect-screen-cleaning.html': [36, 3, 5],
    'work/thebookcompany-meeting-table-cleaning.html': [3, 5],
    'work/jcell-laundry-organization.html': [12, 3, 5],
    'work/payhere-office-cleaning.html': [3, 5],
    'work/obliv-water-feature-cleaning.html': [20, 13, 3, 5],
    'work/onlif-nursing-uniform-organization.html': [12, 3, 5],
    'work/myeongdong-gongcha-restroom-cleaning.html': [3, 5],
    'work/gangnam-daeum-clinic.html': [16, 6, 12, 3, 5],
    'work/gangnam-daeum-equipment-cleaning.html': [16, 6, 13, 3, 5],
    'work/gangnam-moon-microwave-cleaning.html': [8, 6, 13, 3, 5],
    'work/gangnam-daeum-furniture-glue-removal.html': [16, 6, 13, 3, 5],
    'work/gangnam-daeum-steel-shelf-cleaning.html': [16, 6, 13, 3, 5],
    'work/gangnam-jcell-chair-caster-cleaning.html': [9, 6, 13, 3, 5],
    'work/gangnam-viece-sofa-carpet-cleaning.html': [8, 6, 13, 3, 5],
    'work/mason-sofa-carpet-cleaning.html': [13, 12, 3, 5],
    'work/seocho-snu-floor-cleaning.html': [16, 7, 13, 3, 5],
    'work/gangnam-jcell-clinic.html': [9, 6, 13, 3, 5],
    'work/jongno-obliv-clinic.html': [8, 13, 12, 3, 5],
    'index.html': [2, 3, 4, 10, 11],
    'p1-hospital-regular-cleaning.html': [12, 13, 14, 8, 9, 6, 7, 10, 5],
    'p2-why-specialist.html': [12, 13, 3, 4, 6, 7, 5],
    'p3-our-work.html': [6, 7, 8, 9, 5],
    'p4-change-guide.html': [12, 14, 10, 11, 2, 5],
    'p5-estimate.html': [1, 10, 4],
    'area/gangnam.html': [7, 8, 9, 12, 13, 3, 5],
    'area/seocho.html': [15, 6, 10, 12, 14, 3, 5],
    'area/songpa.html': [6, 7, 19, 12, 13, 10, 5],
    'area/gangdong.html': [6, 7, 18, 12, 14, 10, 5],
    'area/gangseo.html': [6, 46, 47, 12, 13, 3, 5],
    'area/yeongdeungpo.html': [6, 45, 47, 50, 12, 13, 5],
    'area/mapo.html': [6, 45, 46, 49, 12, 13, 5],
    'area/nowon.html': [6, 49, 19, 12, 13, 3, 5],
    'area/eunpyeong.html': [6, 47, 48, 12, 13, 3, 5],
    'area/gwanak.html': [7, 46, 12, 13, 3, 5],
    'clinic/dermatology.html': [9, 6, 7, 12, 13, 10, 5],
    'clinic/plastic-surgery.html': [8, 6, 7, 12, 14, 4, 5],
    'clinic/dentistry.html': [7, 16, 17, 12, 13, 10, 4, 5],
    'clinic/obstetrics-gynecology.html': [15, 17, 12, 10, 2, 4, 5],
    'clinic/korean-medicine.html': [15, 16, 12, 13, 10, 4, 5],
    'clinic/internal-medicine.html': [19, 15, 12, 13, 10, 4, 5],
    'guide/cost.html': [12, 13, 14, 4, 11, 5],
    'guide/faq.html': [1, 4, 10, 6, 7, 5],
    'service/hospital-regular-cleaning.html': [1, 13, 14, 10, 2, 5],
    'service/area-detail-cleaning.html': [1, 12, 14, 10, 8, 9, 5],
    'service/hospital-deep-cleaning.html': [1, 12, 13, 10, 4, 6, 7, 51, 5],
    'opening-cleaning.html': [12, 13, 14, 5, 4, 10],
  };
  const indexes = links[path];
  const heading = path === 'index.html' ? '더 궁금한 내용이 있으신가요?' : '상담 전 함께 확인하세요';
  const description = path === 'index.html' ? '관리 방식과 병원청소 실적, 업체교체·비용·자주 묻는 질문을 확인하세요.' : '서비스 범위와 관리 방식, 병원청소 실적을 확인하고 상담을 준비하세요.';
  const relatedLabels = { 2: '인력·품질관리', 3: '병원청소 실적·작업사례', 4: '청소업체 교체 안내', 5: '무료 견적 요청' };
  return `<aside class="related-pages" aria-label="관련 서비스 안내"><h2>${heading}</h2><p>${description}</p><nav aria-label="관련 정보">${indexes.filter(index => publicPages[index] !== path).map(index => `<a href="./${publicPages[index]}">${relatedLabels[index] || labels[index]} <span aria-hidden="true">↗</span></a>`).join('')}<a href="./info/">병원청소 관리정보 <span aria-hidden="true">↗</span></a></nav></aside>`;
}

// 확인된 정보만 구조화 데이터에 넣습니다. 근거가 없는 값(영업시간·가격대 등)은 비웁니다.
export const organizationProfile = (config, base, id = base ? `${base}#organization` : '#organization') => {
  const areaServed = config.serviceAreas.map(name => ({ '@type': 'AdministrativeArea', name }));
  return {
    '@type': config.businessAddress ? ['Organization', 'LocalBusiness'] : 'Organization',
    '@id': id,
    name: config.businessName,
    ...(config.telephone ? { telephone: config.telephone } : {}),
    areaServed,
    ...(config.businessNumber ? { taxID: config.businessNumber } : {}),
    ...(config.businessAddress ? { address: { '@type': 'PostalAddress', streetAddress: config.businessAddress, addressLocality: '서울특별시 강남구', addressRegion: '서울특별시', addressCountry: 'KR' } } : {}),
    ...(config.geo ? { geo: { '@type': 'GeoCoordinates', latitude: config.geo.latitude, longitude: config.geo.longitude } } : {}),
    ...(config.sameAs?.length ? { sameAs: config.sameAs } : {}),
    ...(base ? { url: base } : {}),
    ...(config.legalName ? { legalName: config.legalName } : {}),
    ...(config.legalName ? { alternateName: [`${config.businessName}(${config.legalName})`, 'wonnaecare'] } : config.brandEnglishName ? { alternateName: [config.brandEnglishName, 'wonnaecare'] } : {}),
    ...(config.businessReport ? {
      hasCredential: {
        '@type': 'Credential',
        name: `${config.businessReport.type}(${config.businessReport.typeAlias}) 영업신고`,
        credentialCategory: '영업신고',
        identifier: config.businessReport.registrationNumber,
        recognizedBy: { '@type': 'GovernmentOrganization', name: config.businessReport.issuer },
        dateCreated: config.businessReport.issuedAt,
        description: `${config.businessReport.legalBasis}에 따른 ${config.businessReport.type} 영업신고 (영업소명칭: ${config.businessReport.businessName}, 영업소 주소: ${config.businessReport.premisesAddress})`,
      },
    } : {}),
    ...(base ? { logo: new URL('assets/brand/wonnae-care.svg', base).href } : {}),
  };
};

export function searchMetadata(html, path, config) {
  const base = siteBase(config.siteUrl);
  const url = pageUrl(base, path);
  const title = html.match(/<title>(.*?)<\/title>/s)?.[1] || config.businessName;
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] || '';
  const organizationId = base ? `${base}#organization` : '#organization';
  const displayName = config.legalName ? `${config.businessName}(${config.legalName})` : config.businessName;
  const organization = organizationProfile(config, base, organizationId);
  const areaServed = organization.areaServed;
  const graph = [organization,
    { '@type': 'WebPage', name: title, description, inLanguage: 'ko-KR', ...(url ? { '@id': url, url } : {}), about: { '@id': organizationId } }];
  const serviceNames = {
    'index.html': '병원청소',
    'p1-hospital-regular-cleaning.html': '병원청소 서비스 제공 범위',
    'service/hospital-regular-cleaning.html': '병원 정기청소',
    'service/area-detail-cleaning.html': '공간별 세부 집중청소',
    'service/hospital-deep-cleaning.html': '병원 대청소',
    'opening-cleaning.html': '개원 전 준공청소',
    'clinic/dermatology.html': '피부과 청소',
    'clinic/plastic-surgery.html': '성형외과 청소',
    'clinic/dentistry.html': '치과 청소',
    'clinic/obstetrics-gynecology.html': '산부인과 청소',
    'clinic/korean-medicine.html': '한의원 청소',
    'clinic/internal-medicine.html': '내과 청소',
    'guide/cost.html': '병원청소 비용 기준',
    'area/songpa.html': '송파구 병원청소 업체',
    'area/gangdong.html': '강동구 병원청소 업체',
    'area/gangnam.html': '강남구 병원청소 업체',
    'area/seocho.html': '서초구 병원청소 업체',
    'area/gangseo.html': '강서구 병원청소 업체',
    'area/yeongdeungpo.html': '영등포구 병원청소 업체',
    'area/mapo.html': '마포구 병원청소 업체',
    'area/nowon.html': '노원구 병원청소 업체',
    'area/eunpyeong.html': '은평구 병원청소 업체',
    'area/gwanak.html': '관악구 병원청소 업체',
  };
  const regionalArea = {
    'area/seocho.html': '서울특별시 서초구',
    'area/gangnam.html': '서울특별시 강남구',
    'area/songpa.html': '서울특별시 송파구',
    'area/gangdong.html': '서울특별시 강동구',
    'area/gangseo.html': '서울특별시 강서구',
    'area/yeongdeungpo.html': '서울특별시 영등포구',
    'area/mapo.html': '서울특별시 마포구',
    'area/nowon.html': '서울특별시 노원구',
    'area/eunpyeong.html': '서울특별시 은평구',
    'area/gwanak.html': '서울특별시 관악구',
  }[path];
  if (serviceNames[path]) graph.push({ '@type': 'Service', name: serviceNames[path], serviceType: serviceNames[path], provider: { '@id': organizationId }, areaServed: regionalArea ? [{ '@type': 'AdministrativeArea', name: regionalArea }] : areaServed, ...(url ? { url } : {}) });
  if (path === 'index.html' && base) graph.push({ '@type': 'WebSite', '@id': `${base}#website`, name: config.businessName, ...(config.legalName ? { alternateName: [config.legalName, displayName, 'wonnaecare'] } : config.brandEnglishName ? { alternateName: [config.brandEnglishName, 'wonnaecare'] } : {}), url: base });
  const category = { work: ['work/myeongdong-gongcha-restroom-cleaning.html', 'work/payhere-office-cleaning.html', 'work/thebookcompany-meeting-table-cleaning.html', 'work/thebookcompany-large-insect-screen-cleaning.html', 'work/thebookcompany-elevator-cleaning.html'].includes(path) ? '청소 작업사례' : '병원청소 작업사례', area: '지역별 청소', clinic: '진료과별 청소', guide: '청소 정보', service: '병원청소' }[path.split('/')[0]];
  if (category && base) graph.push({ '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: '홈', item: base },
    ...(['병원청소 작업사례', '청소 작업사례'].includes(category) ? [{ '@type': 'ListItem', position: 2, name: category, item: pageUrl(base, 'p3-our-work.html') + '#work-records' }] : []),
    ...(category === '병원청소' ? [{ '@type': 'ListItem', position: 2, name: category, item: pageUrl(base, 'p1-hospital-regular-cleaning.html') }] : []),
    { '@type': 'ListItem', position: ['병원청소', '병원청소 작업사례', '청소 작업사례'].includes(category) ? 3 : 2, name: path === 'guide/index.html' ? '청소 정보' : labels[publicPages.indexOf(path)], item: url },
  ] });
  const rssMeta = base ? `<link rel="alternate" type="application/rss+xml" title="원내케어 병원청소 소식" href="${escapeHtml(new URL('rss.xml', base).href)}">` : '';
  const naverMeta = config.naverSiteVerification ? `<meta name="naver-site-verification" content="${escapeHtml(config.naverSiteVerification)}">` : '';
  const googleMeta = config.googleSiteVerification ? `<meta name="google-site-verification" content="${escapeHtml(config.googleSiteVerification)}">` : '';
  const ogImage = new URL('assets/og/wonnae-care-og.jpg', base || 'https://www.wonnaecare.co.kr/').href;
  const ownImage = html.match(/property="og:image" content="([^"]*)"/)?.[1];
  const image = ownImage || ogImage;
  const imageMeta = ownImage ? '' : `<meta property="og:image" content="${escapeHtml(image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="원내케어 병원청소 안내">`;
  const twitterMeta = `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeHtml(title)}"><meta name="twitter:description" content="${escapeHtml(description)}"><meta name="twitter:image" content="${escapeHtml(image)}">`;
  const schema = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
  return html.replace('</head>', `<link rel="stylesheet" href="./cta-bar.css"><link rel="icon" href="./assets/brand/favicon.svg" type="image/svg+xml">${rssMeta}${naverMeta}${googleMeta}${imageMeta}${url ? `<link rel="canonical" href="${escapeHtml(url)}"><meta property="og:url" content="${escapeHtml(url)}">` : ''}<meta property="og:type" content="website"><meta property="og:site_name" content="${escapeHtml(config.businessName)}"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}">${twitterMeta}<script type="application/ld+json">${schema}</script></head>`);
}

// 검색엔진과 AI 답변엔진 크롤러는 모두 허용하고, 운영·관리자 화면만 막습니다.
export const crawlerAgents = ['Googlebot', 'Yeti', 'Daum', 'Bingbot', 'Applebot', 'OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended'];
export const disallowedPaths = ['/p6-admin.html', '/p7-clients.html', '/p8-analytics.html', '/p9-field.html'];

export function crawlerPolicy(config, paths, lastModified = {}) {
  const base = siteBase(config.siteUrl);
  const rules = ['Allow: /', ...disallowedPaths.map(path => `Disallow: ${path}`)].join('\n');
  const robots = `# 원내케어(wonnaecare.co.kr) — 검색엔진·AI 답변엔진 크롤러 허용\n# 견적·거래처·방문분석 관리자 화면은 수집하지 않도록 막습니다.\n\n${crawlerAgents.map(agent => `User-agent: ${agent}\n${rules}`).join('\n\n')}\n\nUser-agent: *\n${rules}\n${base ? `\nSitemap: ${new URL('sitemap.xml', base).href}\nSitemap: ${new URL('rss.xml', base).href}\n` : ''}`;
  const sitemap = base ? `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map(path => `  <url><loc>${escapeHtml(pageUrl(base, path))}</loc>${lastModified[path] ? `<lastmod>${escapeHtml(lastModified[path])}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n` : null;
  return { robots, sitemap };
}
