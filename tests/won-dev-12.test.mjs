import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { llmsTxt } from '../scripts/llms-txt.mjs';
import { publicPages } from '../scripts/seo.mjs';

const root = new URL('../', import.meta.url);
const read = rel => readFile(new URL(rel, root), 'utf8');

const newSlugs = [
  'opening-cleaning-first-second-stage-guide',
  'obstetrics-gynecology-clinic-cleaning-precautions',
  'internal-medicine-clinic-cleaning-precautions',
  'dermatology-plastic-surgery-clinic-cleaning-precautions',
  'estimate-verification-checklist-7',
  'seoul-six-districts-station-hospital-cleaning-switch-checklist',
];

const forbiddenPatterns = [
  /\d+만?[ \t]*원/,
  /사진[ \t]*(?:보고|리포트)/,
  /전·후 사진|전후 사진/,
  /24시간|365일|연중무휴/,
  /보험[ \t]*(?:가입|보장)/,
  /살균/,
  /생년월일|\d{6}-[1-4]\d{6}/,
  /15[ \t]*[~∼～–-][ \t]*20/,
  /준공[ \t]*(?:실적[ \t]*)?\d+[ \t]*(?:곳|건)/,
  /4대보험|재도급[ \t]*0[ \t]*%/,
  /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳/,
];

test('WON-DEV-12: opening-cleaning.html meets structural, SEO, and forbidden-pattern requirements', async () => {
  const html = await read('opening-cleaning.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html).window.document;

  assert.equal(doc.querySelectorAll('h1').length, 1);
  assert.equal(doc.querySelector('link[rel="canonical"]')?.href, 'https://www.wonnaecare.co.kr/opening-cleaning.html');
  const desc = doc.querySelector('meta[name="description"]')?.content || '';
  assert.ok(desc.length >= 80 && desc.length <= 160);

  const graph = JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
  const service = graph.find(item => item['@type'] === 'Service');
  assert.equal(service?.name, '개원 전 준공청소');
  assert.ok(doc.querySelectorAll('.related-pages a[href]').length > 0);

  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, doc.querySelectorAll('.content-faq').length);
  assert.ok(doc.body.textContent.includes('병원과 사무실 총 110곳'));
  assert.equal(doc.body.textContent.match(/건물위생관리업\(위생관리용역업\) 영업신고 완료 \(강남구청 제2022-0003호\)/g)?.length, 1);

  const mainText = doc.querySelector('main').textContent;
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(mainText, pattern, `opening-cleaning.html: forbidden ${pattern}`);
  }
});

test('WON-DEV-12: 6 new info articles exist, pass forbidden checks, and link properly', async () => {
  const config = JSON.parse(await read('site.config.json'));
  const llms = llmsTxt(config);
  const sitemap = await read('sitemap.xml');
  const rss = await read('rss.xml');

  assert.equal(publicPages.length, 52);
  assert.ok(llms.includes('https://www.wonnaecare.co.kr/opening-cleaning.html'));
  assert.ok(sitemap.includes('https://www.wonnaecare.co.kr/opening-cleaning.html'));

  const rssItems = (rss.match(/<item>/g) || []).length;
  assert.ok(rssItems <= 50 && rssItems > 0);

  for (const slug of newSlugs) {
    const html = await read(`info/${slug}/index.html`);
    assert.doesNotMatch(html, /\{\{[^}]+\}\}/, slug);
    const doc = new JSDOM(html).window.document;
    const proseLinks = doc.querySelectorAll('.info-prose a[href]');
    assert.ok(proseLinks.length >= 2 && proseLinks.length <= 3, `${slug}: prose links ${proseLinks.length}`);
    assert.ok(llms.includes(`https://www.wonnaecare.co.kr/info/${slug}/`), `${slug}: llms`);
    assert.ok(sitemap.includes(`https://www.wonnaecare.co.kr/info/${slug}/`), `${slug}: sitemap`);

    const proseText = doc.querySelector('.info-prose').textContent;
    for (const pattern of forbiddenPatterns) {
      assert.doesNotMatch(proseText, pattern, `${slug}: forbidden ${pattern}`);
    }
  }

  const estHtml = await read('info/estimate-verification-checklist-7/index.html');
  assert.ok(estHtml.includes('1회 투입 인원 × 1회 작업시간 × 월 방문 횟수'));
});

test('WON-DEV-12: clinic cross-links and guide/cost.html AEO paragraph', async () => {
  const clinicLinks = [
    ['clinic/obstetrics-gynecology.html', '../info/obstetrics-gynecology-clinic-cleaning-precautions/'],
    ['clinic/internal-medicine.html', '../info/internal-medicine-clinic-cleaning-precautions/'],
    ['clinic/dermatology.html', '../info/dermatology-plastic-surgery-clinic-cleaning-precautions/'],
    ['clinic/plastic-surgery.html', '../info/dermatology-plastic-surgery-clinic-cleaning-precautions/'],
  ];
  for (const [page, href] of clinicLinks) {
    const doc = new JSDOM(await read(page)).window.document;
    assert.ok(doc.querySelector(`a[href="${href}"]`), `${page}: missing link ${href}`);
  }

  const costDoc = new JSDOM(await read('guide/cost.html')).window.document;
  assert.ok(costDoc.body.textContent.includes('1회 투입 인원 × 1회 작업시간 × 월 방문 횟수'));
  assert.ok(costDoc.querySelector('a[href="./info/estimate-verification-checklist-7/"]') || costDoc.querySelector('a[href="../info/estimate-verification-checklist-7/"]'));
  assert.doesNotMatch(costDoc.querySelector('main').textContent, /\d+만?[ \t]*원/);
});
