import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { llmsTxt } from '../scripts/llms-txt.mjs';
import { publicPages } from '../scripts/seo.mjs';

const root = new URL('../', import.meta.url);
const read = rel => readFile(new URL(rel, root), 'utf8');

const newAreas = [
  ['gangseo', '강서구'],
  ['yeongdeungpo', '영등포구'],
  ['mapo', '마포구'],
  ['nowon', '노원구'],
  ['eunpyeong', '은평구'],
  ['gwanak', '관악구'],
];

test('WON-DEV-11: 6 new area pages meet structural, SEO, content and forbidden-pattern requirements', async () => {
  const titles = new Set();
  const descriptions = new Set();
  const forbiddenPatterns = [
    /\d+만?[ \t]*원/,
    /사진[ \t]*(?:보고|리포트)/,
    /전·후 사진|전후 사진/,
    /24시간|365일|연중무휴/,
    /보험[ \t]*(?:가입|보장)/,
    /살균/,
    /생년월일|\d{6}-[1-4]\d{6}/,
    /15[ \t]*[~∼～–-][ \t]*20/,
    /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳/,
  ];

  for (const [slug, gu] of newAreas) {
    const path = `area/${slug}.html`;
    const html = await read(path);
    assert.doesNotMatch(html, /\{\{[^}]+\}\}/, `${path}: unreplaced placeholder`);
    const doc = new JSDOM(html).window.document;

    assert.equal(doc.querySelectorAll('h1').length, 1, `${path}: single h1`);
    titles.add(doc.title);
    const desc = doc.querySelector('meta[name="description"]')?.content || '';
    assert.ok(desc.length >= 80 && desc.length <= 160, `${path}: description length ${desc.length}`);
    descriptions.add(desc);

    assert.equal(doc.querySelector('link[rel="canonical"]')?.href, `https://www.wonnaecare.co.kr/${path}`);
    assert.equal(doc.querySelectorAll('nav.section-links a').length, 10, `${path}: 10 section links`);
    assert.ok(doc.querySelectorAll('.area-notes article').length >= 4, `${path}: >=4 area notes`);
    assert.ok(doc.querySelector('.area-facts'), `${path}: .area-facts`);
    assert.ok(doc.body.classList.contains('area-page'), `${path}: body.area-page`);

    const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
    const service = graph.find(item => item['@type'] === 'Service');
    assert.ok(service && service.name.includes(gu) && service.name.includes('업체'), `${path}: Service.name`);
    assert.deepEqual(service.areaServed, [{ '@type': 'AdministrativeArea', name: `서울특별시 ${gu}` }]);

    const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
      .map(n => JSON.parse(n.textContent))
      .find(d => d['@type'] === 'FAQPage');
    assert.ok(faqSchema);
    assert.equal(faqSchema.mainEntity.length, doc.querySelectorAll('.content-faq').length, `${path}: FAQ count`);

    const bodyText = doc.body.textContent;
    assert.ok(bodyText.includes('병원과 사무실 총 110곳'), `${path}: unified client count`);
    assert.equal(bodyText.match(/건물위생관리업\(위생관리용역업\) 영업신고 완료 \(강남구청 제2022-0003호\)/g)?.length, 1, `${path}: footer businessReport once`);
    assert.doesNotMatch(bodyText, new RegExp(`${gu}\\s*(?:지점|본사|사무소|거점|상담실)`), `${path}: no local branch claim`);
    const mainText = doc.querySelector('main').textContent;
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(mainText, pattern, `${path}: forbidden ${pattern}`);
    }
  }

  assert.equal(titles.size, 6);
  assert.equal(descriptions.size, 6);
});

test('WON-DEV-11: site-wide wiring (publicPages, llms.txt, sitemap, index, header, p1, existing areas)', async () => {
  assert.equal(publicPages.length, 52);
  const config = JSON.parse(await read('site.config.json'));
  const llms = llmsTxt(config);
  const sitemap = await read('sitemap.xml');
  const rss = await read('rss.xml');

  for (const [slug] of newAreas) {
    const path = `area/${slug}.html`;
    assert.ok(publicPages.includes(path));
    assert.ok(llms.includes(`https://www.wonnaecare.co.kr/${path}`));
    assert.ok(sitemap.includes(`https://www.wonnaecare.co.kr/${path}`));
    assert.ok(rss.includes(`https://www.wonnaecare.co.kr/${path}`));
  }

  const indexDoc = new JSDOM(await read('index.html')).window.document;
  assert.equal(indexDoc.querySelectorAll('.home-areas nav a').length, 10);

  const p1Doc = new JSDOM(await read('p1-hospital-regular-cleaning.html')).window.document;
  assert.equal(p1Doc.querySelectorAll('.seoul-district-card[href]').length, 10);

  for (const existing of ['gangnam', 'seocho', 'songpa', 'gangdong']) {
    const doc = new JSDOM(await read(`area/${existing}.html`)).window.document;
    assert.equal(doc.querySelectorAll('nav.section-links a').length, 10, `${existing}: 10 section links`);
  }
});

test('WON-DEV-11: P11-B1 estimate.css only-child & P11-B2 p3-our-work disclaimer caption', async () => {
  const estimateCss = await read('estimate.css');
  assert.ok(estimateCss.includes('.estimate-trust-stats>div:only-child{grid-column:1/-1}'));

  for (const file of ['p3-our-work.html', 'p3-our-work-page-2.html', 'p3-work-cases-page-2.html']) {
    const html = await read(file);
    assert.ok(html.includes('사례 사진은 현장에서 촬영해 확보한 실제 사진만 사용하며'), `${file}: new caption`);
    assert.equal(html.includes('작업 전·후 사진'), false, `${file}: old phrase removed`);
  }
});
