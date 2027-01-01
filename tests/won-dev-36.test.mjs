import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { build } from '../scripts/build.mjs';

const root = new URL('../', import.meta.url);
const read = rel => readFile(new URL(rel, root), 'utf8');

const forbiddenPatterns = [
  /\d+만?[ \t]*원/,
  /사진[ \t]*(?:보고|리포트)/,
  /전·후 사진|전후 사진/,
  /24시간|365일|연중무휴/,
  /보험[ \t]*(?:가입|보장)/,
  /살균/,
  /\bISO\b/,
  /1위|최고|인증/,
  /4대보험|재도급[ \t]*0[ \t]*%/,
  /생년월일|\d{6}-[1-4]\d{6}/,
  /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳/,
  /15[ \t]*[~∼～–-][ \t]*20/,
];

before(async () => {
  await build();
});

test('WON-DEV-36: clinic/dentistry unit chair non-contact standard and wn-190 links', async () => {
  const html = await read('clinic/dentistry.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html, { url: 'https://www.wonnaecare.co.kr/clinic/dentistry.html' }).window.document;

  const expectedTitle = '치과 병원청소 업체 | 유니트체어 주변 바닥·정기관리 - 원내케어';
  assert.equal(doc.title, expectedTitle);
  assert.equal(doc.querySelector('meta[property="og:title"]')?.content, expectedTitle);

  const desc = doc.querySelector('meta[name="description"]')?.content || '';
  assert.ok(desc.length >= 80 && desc.length <= 160, `description length: ${desc.length}`);
  assert.ok(desc.includes('유니트체어 본체 비접촉'));

  const nonContact = doc.querySelector('#unit-chair-non-contact');
  assert.ok(nonContact, 'dentistry missing #unit-chair-non-contact');
  assert.equal(nonContact.querySelectorAll('li').length, 4);
  for (const term of [
    '비접촉·미이동',
    '풋페달',
    '배수관',
    '분무(스프레이) 금지',
    '닦기(와이핑)',
    '구역별 청소도구 분리',
    '텍스트 현장 점검표',
    '직영 팀장',
  ]) {
    assert.ok(nonContact.textContent.includes(term), `dentistry non-contact missing ${term}`);
  }

  const boundaryText = doc.querySelector('#dentistry-boundary-table')?.textContent || '';
  for (const term of ['풋페달', '배수관', '닦기(와이핑)']) {
    assert.ok(boundaryText.includes(term), `dentistry boundary table missing ${term}`);
  }

  const intentGuardLink = doc.querySelector('#dentistry-intent-guard a[href="../info/building-hygiene-business-report-check/"]');
  assert.ok(intentGuardLink, 'dentistry intent guard missing wn-190 link');
  assert.ok(intentGuardLink.textContent.includes('제2022-0003호'));

  assert.ok(
    doc.querySelector('#regular-care a[href="../info/building-hygiene-business-report-check/"]'),
    'dentistry regular-care missing wn-190 link',
  );
  assert.ok(
    doc.querySelector('#regular-care a[href="../p2-why-specialist.html#inspection-omission-standard"]'),
    'dentistry regular-care missing inspection-omission-standard link',
  );

  assert.equal(doc.querySelectorAll('details.content-faq').length, 7);
  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, 7);
  assert.ok(
    faqSchema.mainEntity.some(q => q.acceptedAnswer.text.includes('풋페달') && q.acceptedAnswer.text.includes('닦기(와이핑)')),
    'dentistry FAQ schema should cover unit chair non-contact standard',
  );

  const mainText = doc.querySelector('main').textContent;
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(mainText, pattern, `dentistry forbidden ${pattern}`);
  }
});

test('WON-DEV-36: wn-190 mutual link to clinic/dentistry and non-contact scope reference', async () => {
  const html = await read('info/building-hygiene-business-report-check/index.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html, { url: 'https://www.wonnaecare.co.kr/info/building-hygiene-business-report-check/' }).window.document;

  const prose = doc.querySelector('.info-prose');
  assert.ok(prose, 'wn-190 missing .info-prose');
  const proseLinks = [...prose.querySelectorAll('a[href]')];
  assert.ok(proseLinks.length >= 2 && proseLinks.length <= 3, `wn-190 prose link count: ${proseLinks.length}`);
  assert.ok(
    proseLinks.some(a => new URL(a.href).pathname === '/clinic/dentistry.html' && new URL(a.href).hash === '#access-limits'),
    'wn-190 prose missing link to /clinic/dentistry.html#access-limits',
  );
  assert.ok(prose.textContent.includes('유니트체어') && prose.textContent.includes('비접촉'));

  const relatedNav = doc.querySelector('.info-related-services nav');
  assert.ok(relatedNav, 'wn-190 missing .info-related-services nav');
  const dentistryServiceLink = [...relatedNav.querySelectorAll('a[href]')]
    .find(a => new URL(a.href).pathname === '/clinic/dentistry.html');
  assert.ok(dentistryServiceLink, 'wn-190 related services missing /clinic/dentistry.html');
  assert.ok(dentistryServiceLink.textContent.includes('치과 청소'));

  for (const path of ['/p2-why-specialist.html', '/p4-change-guide.html', '/guide/faq.html']) {
    assert.ok(
      [...relatedNav.querySelectorAll('a[href]')].some(a => new URL(a.href).pathname === path),
      `wn-190 related services missing ${path}`,
    );
  }

  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, 3);
  assert.ok(faqSchema.mainEntity.some(q => q.acceptedAnswer.text.includes('치과 청소') && q.acceptedAnswer.text.includes('제2022-0003호')));

  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(prose.textContent, pattern, `wn-190 forbidden ${pattern}`);
  }
});

test('WON-DEV-36: p1-hospital-regular-cleaning links to wn-190 and dentistry boundary table', async () => {
  const html = await read('p1-hospital-regular-cleaning.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html, { url: 'https://www.wonnaecare.co.kr/p1-hospital-regular-cleaning.html' }).window.document;

  const wn190Link = doc.querySelector('#service-process a[href="./info/building-hygiene-business-report-check/"]');
  assert.ok(wn190Link, 'p1 missing wn-190 link');
  assert.ok(wn190Link.textContent.includes('건물위생관리업 영업신고 확인 방법'));

  const dentistryBoundaryLink = doc.querySelector('#service-process a[href="./clinic/dentistry.html#dentistry-boundary-table"]');
  assert.ok(dentistryBoundaryLink, 'p1 missing dentistry boundary table link');
  assert.ok(dentistryBoundaryLink.textContent.includes('치과 유니트체어 주변 비접촉 작업 기준'));

  const dentistryDoc = new JSDOM(await read('clinic/dentistry.html')).window.document;
  assert.ok(dentistryDoc.querySelector('#dentistry-boundary-table'), 'dentistry missing #dentistry-boundary-table target');

  const mainText = doc.querySelector('main').textContent;
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(mainText, pattern, `p1 forbidden ${pattern}`);
  }
});
