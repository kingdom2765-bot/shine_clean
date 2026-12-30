import { fileURLToPath } from 'node:url';
import { infoOutputs } from '../scripts/info-build.mjs';
import { lawOutputs } from '../scripts/law-build.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build, casePagePath } from '../scripts/build.mjs';
import { siteBase, searchMetadata, crawlerPolicy, publicPages, clientPagePath } from '../scripts/seo.mjs';
import { decodePublicDocuments } from '../scripts/refresh-public-clients.mjs';

test('canonical URLs, structured data and sitemap honor the configured domain and subpath', () => {
  const config = { siteUrl: 'https://example.com/shine/', businessName: '원내케어', telephone: '1661-2816', serviceAreas: ['서울', '경기'] };
  const source = '<html><head><title>작업사례</title><meta name="description" content="외부 노출명 안내"></head></html>';
  const doc = new JSDOM(searchMetadata(source, clientPagePath(2), config)).window.document;
  assert.equal(doc.querySelector('[rel=canonical]').href, 'https://example.com/shine/p3-our-work-page-2.html');
  const schema = JSON.parse(doc.querySelector('[type="application/ld+json"]').textContent);
  assert.equal(schema['@graph'][0]['@type'], 'Organization');
  assert.equal(Object.hasOwn(schema['@graph'][0], 'address'), false, 'unconfirmed company address is omitted');
  const policy = crawlerPolicy(config, [...publicPages, clientPagePath(2)]);
  assert.match(policy.robots, /User-agent: OAI-SearchBot\nAllow: \//);
  assert.match(policy.sitemap, /https:\/\/example.com\/shine\/p3-our-work-page-2.html/);
  assert.doesNotMatch(policy.sitemap, /p6-admin|p7-clients/);
  assert.equal(crawlerPolicy({ siteUrl: null }, publicPages).sitemap, null);
  assert.equal(new JSDOM(searchMetadata(source, 'index.html', { ...config, siteUrl: null })).window.document.querySelector('[rel=canonical]'), null);
  assert.throws(() => siteBase('http://localhost:5173'));
});

test('built pages contain accurate copy, approved metrics and crawlable twelve-card pages without JavaScript', async () => {
  await build();
  const clients = JSON.parse(await readFile(new URL('../data/public-clients.json', import.meta.url), 'utf8'));
  const siteConfig = JSON.parse(await readFile(new URL('../site.config.json', import.meta.url), 'utf8'));
  const titles = new Set(), descriptions = new Set();
  for (const path of publicPages) {
    const html = await readFile(new URL(`../${path}`, import.meta.url), 'utf8');
    const doc = new JSDOM(html).window.document;
    assert.equal(doc.querySelectorAll('h1').length, 1);
    // 링크 주소(예: /hospital-law/disinfection/)는 제외하고 화면에 보이는 문구만 검사합니다.
    const visibleCopy = doc.documentElement.outerHTML.replace(/\s(?:href|src|srcset|action)="[^"]*"/g, '');
    assert.doesNotMatch(visibleCopy, /\bISO\b|살균|sanitation|sterile|disinfect/i);
    assert.ok(doc.querySelector('.related-pages a[href]'));
    assert.equal(doc.querySelector('header a[href$="p3-our-work.html#clients"]').textContent, '병원청소 실적');
    for (const nav of doc.querySelectorAll('header .desktop-nav, header .mobile-nav')) {
      assert.equal(nav.querySelector('.nav-group summary').textContent.replace(/\s+/g, ''), '원내케어소개');
      assert.ok(![...nav.querySelectorAll('a')].some(a => ['기타 진료과', '서울·경기 다른 지역'].includes(a.textContent.trim())));
    }
    titles.add(doc.title); descriptions.add(doc.querySelector('meta[name=description]').content);
    assert.ok(doc.querySelector('script[type="application/ld+json"]'));
    const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
    const business = graph.find(item => item['@id'] === `${siteConfig.siteUrl}#organization`);
    assert.deepEqual(business['@type'], ['Organization', 'LocalBusiness']);
    assert.equal(business.name, '원내케어');
    assert.equal(business.legalName, '샤인크린환경');
    assert.equal(business.telephone, siteConfig.telephone);
    assert.ok((business.alternateName || []).every(name => !/wonnaecare/i.test(name)), `${path}: alternateName must not carry English wonnaecare`);
    const websiteNode = graph.find(item => item['@type'] === 'WebSite');
    if (websiteNode) assert.ok(websiteNode.alternateName.every(name => !/wonnaecare/i.test(name)), 'WebSite.alternateName must not carry English wonnaecare');
    assert.equal(business.address.streetAddress, siteConfig.businessAddress);
    for (const district of ['강남구', '서초구', '송파구', '강동구']) {
      assert.ok(business.areaServed.some(area => area.name === `서울특별시 ${district}`), `${path}: serves ${district}`);
    }
    const service = graph.find(item => item['@type'] === 'Service');
    if (service) {
      assert.equal(service.provider['@id'], business['@id']);
      const district = {
        'area/seocho.html': '서초구',
        'area/gangnam.html': '강남구',
        'area/songpa.html': '송파구',
        'area/gangdong.html': '강동구',
        'area/gangseo.html': '강서구',
        'area/yeongdeungpo.html': '영등포구',
        'area/mapo.html': '마포구',
        'area/nowon.html': '노원구',
        'area/eunpyeong.html': '은평구',
        'area/gwanak.html': '관악구',
      }[path];
      assert.deepEqual(service.areaServed, district ? [{ '@type': 'AdministrativeArea', name: `서울특별시 ${district}` }] : business.areaServed);
    }
  }
  assert.equal(titles.size, publicPages.length); assert.equal(descriptions.size, publicPages.length);
  const main = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /98\.4%/); assert.match(main, /12<\/span>/); assert.match(main, /4<\/span>/);
  assert.match(main, /등록 거래처/); assert.match(main, new RegExp(`병원과 사무실 총 ${clients.length}곳`)); assert.doesNotMatch(main, /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳|>60<\/span>/);
  const names = [];
  const directoryTitles = new Set(), directoryDescriptions = new Set();
  for (let page = 1; page <= Math.ceil(clients.length / 12); page++) {
    const html = await readFile(new URL(`../${clientPagePath(page)}`, import.meta.url), 'utf8');
    const doc = new JSDOM(html).window.document;
    const cards = [...doc.querySelectorAll('.work-client')];
    directoryTitles.add(doc.title);
    directoryDescriptions.add(doc.querySelector('meta[name=description]').content);
    assert.equal(doc.querySelector('meta[property="og:title"]').content, doc.title);
    assert.equal(doc.querySelector('[rel=canonical]').href, new URL(clientPagePath(page), siteConfig.siteUrl).href);
    assert.equal(cards.length, clients.slice((page - 1) * 12, page * 12).length);
    assert.ok(cards.every(card => !card.hidden));
    assert.equal(doc.querySelectorAll('#client-pagination button').length, 0);
    if (clients.length > 12) assert.equal(doc.querySelector('#client-pagination [aria-current=page]').getAttribute('href'), `./${clientPagePath(page)}#client-directory`);
    names.push(...cards.map(card => card.querySelector('h3').textContent));
  }
  assert.deepEqual(names, clients.map(client => client.publicName));
  assert.equal(directoryTitles.size, Math.ceil(clients.length / 12));
  assert.equal(directoryDescriptions.size, Math.ceil(clients.length / 12));
  for (const path of ['p6-admin.html', 'p7-clients.html']) {
    const doc = new JSDOM(await readFile(new URL(`../${path}`, import.meta.url), 'utf8')).window.document;
    assert.match(doc.querySelector('meta[name=robots]').content, /noindex/);
  }
  const config = JSON.parse(await readFile(new URL('../site.config.json', import.meta.url), 'utf8'));
  const sitemap = new JSDOM(await readFile(new URL('../sitemap.xml', import.meta.url), 'utf8'), { contentType: 'application/xml' }).window.document;
  const contentRoot = fileURLToPath(new URL('../',import.meta.url));
  const law = await lawOutputs(contentRoot,config);
  assert.equal(sitemap.querySelectorAll('loc').length, publicPages.length + Math.ceil(JSON.parse(await readFile(new URL('../data/work-cases.json', import.meta.url), 'utf8')).length / 6) - 1 + Math.ceil(clients.length / 12) - 1 + (await infoOutputs(contentRoot,config)).sitemap.length + 1 + law.sitemap.length);
  for (const path of ['guide/',...law.sitemap]) assert.ok([...sitemap.querySelectorAll('loc')].some(loc=>loc.textContent===new URL(path,config.siteUrl).href));
  assert.ok([...sitemap.querySelectorAll('loc')].some(loc => loc.textContent === new URL('info/', config.siteUrl).href));
  assert.ok([...sitemap.querySelectorAll('loc')].every(loc => loc.textContent.startsWith(config.siteUrl)));
  assert.doesNotMatch(sitemap.documentElement.outerHTML, /p6-admin|p7-clients/);
  const home = new JSDOM(main).window.document;
  assert.equal(home.querySelector('[rel=canonical]').href, config.siteUrl);
  const work = new JSDOM(await readFile(new URL('../p3-our-work.html', import.meta.url), 'utf8')).window.document;
  const embedded = JSON.parse(work.querySelector('#public-client-data').textContent);
  assert.equal(embedded.length, clients.length);
  assert.ok(embedded.every(client => Object.keys(client).sort().join(',') === 'address,category,clientGroup,publicName'));
  const specialist = await readFile(new URL('../p2-why-specialist.html', import.meta.url), 'utf8');
  assert.doesNotMatch(specialist, /단일 걸레|일반 외주 미화업체|장비 구조 이해 부재/);
  assert.match(new JSDOM(specialist).window.document.body.textContent, /원내케어 병원청소 관리 기준/);
  const service = await readFile(new URL('../p1-hospital-regular-cleaning.html', import.meta.url), 'utf8');
  assert.match(service, /서울 25개 자치구/); assert.match(service, /경기 전역/);
});

test('snapshot refresh rejects unexpected fields and malformed public data', () => {
  const fields = { publicName: { stringValue: '뮤*의원' }, category: { stringValue: '피부과' }, address: { stringValue: '서울' }, clientGroup: { stringValue: '병원' } };
  assert.equal(decodePublicDocuments([{ fields }])[0].publicName, '뮤*의원');
  assert.throws(() => decodePublicDocuments([{ fields: { ...fields, cleanName: { stringValue: '원본명' } } }]));
});

test('nested content pages preserve local links, assets, breadcrumbs and all published FAQs', async () => {
  const root = new URL('../', import.meta.url);
  const documents = new Map();
  for (const path of publicPages) {
    documents.set(path, new JSDOM(await readFile(new URL(path, root), 'utf8'), { url: `https://example.com/shine/${path}` }).window.document);
  }
  for (const [path, doc] of documents) {
    const ids = [...doc.querySelectorAll('[id]')].map(node => node.id);
    assert.equal(new Set(ids).size, ids.length, `${path}: unique IDs`);
    assert.ok(doc.querySelector('meta[property="og:image"]'));
    for (const node of doc.querySelectorAll('a[href],img[src],script[src],link[rel=stylesheet]')) {
      const value = node.getAttribute(node.hasAttribute('href') ? 'href' : 'src');
      if (!value || value === '#' || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)) continue;
      const target = new URL(value, doc.URL);
      assert.ok(target.pathname.startsWith('/shine/'), `${path}: ${value} honors a hosting subpath`);
      const local = target.pathname.slice('/shine/'.length) || 'index.html';
      await access(new URL(local, root));
      if (target.hash && documents.has(local)) assert.ok(documents.get(local).getElementById(target.hash.slice(1)), `${path}: ${value} resolves to a section`);
    }
    if (path.startsWith('work/')) {
      const record = JSON.parse(await readFile(new URL('../data/work-cases.json', import.meta.url), 'utf8')).find(item => item.path === path);
      assert.ok(record);
      const expectedPhotos = { 'work/jongno-obliv-clinic.html': 4, 'work/gangnam-viece-sofa-carpet-cleaning.html': 5, 'work/mason-sofa-carpet-cleaning.html': 3, 'work/myeongdong-gongcha-restroom-cleaning.html': 5, 'work/onlif-nursing-uniform-organization.html': 2, 'work/thebookcompany-elevator-cleaning.html': 2, 'work/ian-womens-clinic-floor-wax-coating.html': 2 };
      assert.equal(doc.querySelectorAll('.work-story-photos img').length, expectedPhotos[path] ?? record.fieldSource?.records.reduce((n, r) => n + r.photoIds.length, 0) ?? 1, path);
      assert.ok([...doc.querySelectorAll('.work-story-photos img')].every(image => image.alt && image.width && image.height));
      assert.equal(doc.querySelector('meta[name=robots]'), null);
      assert.ok(doc.querySelector('.work-story-back[href="../p3-our-work.html#work-records"]'));
      assert.ok(doc.querySelector('.work-story-cta[href="../p5-estimate.html"]'));
      const graph = JSON.parse(doc.querySelector('[type="application/ld+json"]').textContent)['@graph'];
      const crumbNames = graph.find(item => item['@type'] === 'BreadcrumbList').itemListElement.map(item => item.name);
      assert.deepEqual(crumbNames.slice(0, 2), ['홈', ['work/myeongdong-gongcha-restroom-cleaning.html', 'work/payhere-office-cleaning.html', 'work/thebookcompany-meeting-table-cleaning.html', 'work/thebookcompany-large-insect-screen-cleaning.html', 'work/thebookcompany-elevator-cleaning.html'].includes(path) ? '청소 작업사례' : '병원청소 작업사례']);
      assert.ok(crumbNames[2].startsWith(record.name) && crumbNames[2].endsWith('사례'), `${path}: ${crumbNames[2]}`);
      const listing = documents.get('p3-our-work.html');
      const cases = JSON.parse(await readFile(new URL('../data/work-cases.json', import.meta.url), 'utf8')).reverse();
      const caseListing = new JSDOM(await readFile(new URL('../' + casePagePath(Math.floor(cases.findIndex(item => item.path === path) / 6) + 1), import.meta.url), 'utf8')).window.document;
      assert.ok(caseListing.querySelector(`a[href="${path}"]`));
      assert.equal(listing.querySelectorAll('[data-case]').length, 0);
      continue;
    }
    if (!path.includes('/')) continue;
    assert.equal(doc.querySelectorAll('.breadcrumbs [aria-current=page]').length, 1);
    assert.equal(doc.querySelectorAll('.section-links [aria-current=page]').length, 1);
    assert.ok(doc.querySelector('header a[aria-current=page]'));
    assert.ok(doc.querySelector('.content-cta a[href="../p5-estimate.html"]'));
    assert.doesNotMatch(doc.body.textContent, /개발·검수 메모|HERO|webp|마지막 CTA|---/);
    const graph = JSON.parse(doc.querySelector('[type="application/ld+json"]').textContent)['@graph'];
    const breadcrumb = graph.find(item => item['@type'] === 'BreadcrumbList');
    assert.equal(breadcrumb.itemListElement.at(-1).name, doc.querySelector('.breadcrumbs [aria-current=page]').textContent);
    assert.deepEqual(breadcrumb.itemListElement.map(item => item.name), [...doc.querySelectorAll('.breadcrumbs a, .breadcrumbs [aria-current=page]')].map(node => node.textContent));
    assert.equal(breadcrumb.itemListElement.length, path.startsWith('service/') ? 3 : 2);
    for (const [index, item] of breadcrumb.itemListElement.entries()) {
      assert.equal(item.position, index + 1);
      assert.ok(item.item, `${path}: breadcrumb URL is required`);
      const target = new URL(item.item);
      const local = target.pathname.slice(1) || 'index.html';
      await access(new URL(local, root));
    }
  }
  const faq = documents.get('guide/faq.html');
  assert.equal(faq.querySelectorAll('details.content-faq').length, 14);
  assert.deepEqual(['scope', 'cost', 'operations', 'contract'].map(category => faq.querySelectorAll(`#${category}-faq details`).length), [4, 4, 3, 3]);
  for (const item of faq.querySelectorAll('details.content-faq')) {
    assert.ok(item.querySelector('summary h3'));
    assert.ok(item.querySelector('p')?.textContent.trim());
  }
  assert.match(documents.get('clinic/plastic-surgery.html').body.textContent, /수술실 멸균.*포함되지 않습니다/s);
});

test('nested navigation retains destinations and supports menu closure and Escape focus', async () => {
  const dom = new JSDOM(await readFile(new URL('../area/gangnam.html', import.meta.url), 'utf8'), { url: 'https://example.com/shine/area/gangnam.html', runScripts: 'outside-only' });
  dom.window.matchMedia = () => ({ addEventListener() {} });
  const doc = dom.window.document;
  const estimate = doc.querySelector('header [data-path="p5-estimate"]');
  const destination = estimate.href;
  dom.window.eval(await readFile(new URL('../app.js', import.meta.url), 'utf8'));
  assert.equal(estimate.href, destination);
  assert.equal(destination, 'https://example.com/shine/p5-estimate.html');
  doc.querySelector('.menu-toggle').click();
  assert.equal(doc.querySelector('#mobile-nav').hidden, false);
  const summary = doc.querySelector('#mobile-nav summary');
  summary.focus();
  summary.parentElement.open = true;
  doc.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(summary.parentElement.open, false);
  assert.equal(doc.querySelector('#mobile-nav').hidden, true);
  // Escape leaves focus on the visible menu toggle when the mobile menu closes.
  assert.equal(doc.activeElement, doc.querySelector('.menu-toggle'));
});

test('hospital cleaning has four independent destinations while the overview retains its sections and legacy anchors', async () => {
  const routes = [
    ['서비스 제공 범위', 'p1-hospital-regular-cleaning.html'],
    ['병원 정기청소', 'service/hospital-regular-cleaning.html'],
    ['공간별 세부 집중청소', 'service/area-detail-cleaning.html'],
    ['병원 대청소', 'service/hospital-deep-cleaning.html'],
  ];
  for (const [label, path] of routes) {
    const doc = new JSDOM(await readFile(new URL(`../${path}`, import.meta.url), 'utf8'), { url: `https://example.com/shine/${path}` }).window.document;
    assert.match(doc.querySelector('h1').textContent, path.startsWith('service/') ? new RegExp(label === '공간별 세부 집중청소' ? '공간별 세부 집중청소' : label) : /서비스 제공 범위/);
    for (const navigation of doc.querySelectorAll('.desktop-nav,#mobile-nav')) {
      const group = [...navigation.querySelectorAll('details')].find(item => item.querySelector('summary').textContent === '병원청소');
      assert.deepEqual([...group.querySelectorAll('a')].map(link => [link.textContent, link.href]), routes.map(([name, route]) => [name, `https://example.com/shine/${route}`]));
    }
    const tabs = [...doc.querySelectorAll('.service-tabs a')];
    assert.equal(tabs.length, 4);
    assert.equal(tabs.find(link => link.getAttribute('aria-current') === 'page').textContent, label);
    if (path.startsWith('service/')) {
      assert.equal(doc.querySelectorAll('.content-faq').length, 4);
      assert.equal(doc.querySelectorAll('.service-summary article').length, 3);
      assert.ok(doc.body.textContent.includes('의료폐기물'));
    } else {
      assert.equal(doc.querySelectorAll('main section').length, 7);
      for (const id of ['service-targets', 'scope', 'regular-cleaning', 'deep-cleaning', 'service-process', 'service-area']) assert.ok(doc.getElementById(id));
      assert.deepEqual([...doc.querySelectorAll('#service-comparison th a')].map(link => link.href), routes.slice(1).map(([, route]) => `https://example.com/shine/${route}`));
      assert.doesNotMatch(doc.body.textContent, /견적 산정에 영향을 주는 핵심 요인/);
    }
  }
  const home = new JSDOM(await readFile(new URL('../index.html', import.meta.url), 'utf8'), { url: 'https://example.com/shine/' }).window.document;
  assert.deepEqual([...home.querySelectorAll('.home-services a')].map(link => link.href), routes.slice(1).map(([, route]) => `https://example.com/shine/${route}`));
});

 test('case pagination shows six newest records per page and keeps every case crawlable', async () => {
  const records = JSON.parse(await readFile(new URL('../data/work-cases.json', import.meta.url), 'utf8')).reverse();
  const found = [];
  for (let page = 1; page <= Math.ceil(records.length / 6); page++) {
    const doc = new JSDOM(await readFile(new URL('../' + casePagePath(page), import.meta.url), 'utf8')).window.document;
    const links = [...doc.querySelectorAll('.work-case-link')];
    assert.equal(links.length, records.slice((page - 1) * 6, page * 6).length);
    found.push(...links.map(link => link.getAttribute('href')));
    assert.equal(doc.querySelector('#case-pagination [aria-current=page]').getAttribute('href'), './' + casePagePath(page) + '#work-records');
    assert.ok(doc.querySelector('[rel=canonical]').href.endsWith('/' + casePagePath(page)));
  }
  assert.deepEqual(found, records.map(record => record.path));
});
