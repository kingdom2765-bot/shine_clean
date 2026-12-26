import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const root = new URL('../', import.meta.url);
const read = rel => readFile(new URL(rel, root), 'utf8');

const forbiddenPatterns = [
  /\d+만?[ \t]*원/,
  /사진[ \t]*(?:보고|리포트)/,
  /전·후 사진|전후 사진/,
  /24시간|365일|연중무휴/,
  /보험[ \t]*(?:가입|보장)/,
  /살균/,
  /ISO/,
  /1위|최고|인증/,
  /4대보험|재도급[ \t]*0[ \t]*%/,
  /생년월일|\d{6}-[1-4]\d{6}/,
  /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳/,
  /15[ \t]*[~∼～–-][ \t]*20/,
];

test('WON-DEV-14 P0-1: opening-cleaning inbound links, head/FAQ, equipment wording, wn-183, wn-189', async () => {
  const home = new JSDOM(await read('index.html')).window.document;
  assert.ok(home.querySelector('.home-quick-grid a[href="./opening-cleaning.html"]'));
  assert.ok(home.querySelector('.home-opening a[href="./opening-cleaning.html"]'));
  assert.equal(home.querySelectorAll('.home-services a').length, 3);

  for (const path of ['p1-hospital-regular-cleaning.html', 'p4-change-guide.html', 'p5-estimate.html', 'guide/faq.html']) {
    const html = await read(path);
    assert.ok(html.includes('opening-cleaning.html'), `${path}: missing opening-cleaning link`);
  }

  const openingDoc = new JSDOM(await read('opening-cleaning.html')).window.document;
  assert.ok(openingDoc.title.includes('리모델링') && openingDoc.title.includes('의원'));
  assert.ok(openingDoc.querySelector('h1').textContent.includes('리모델링'));
  assert.equal(openingDoc.querySelectorAll('.content-faq').length, 6);
  const openingCoreText = ['#stage-1', '#stage-2', '#scope-boundary', '#faq'].map(sel => openingDoc.querySelector(sel).textContent).join(' ');
  assert.ok(openingCoreText.includes('기기 본체') && openingCoreText.includes('렌즈') && openingCoreText.includes('조작부') && openingCoreText.includes('비접촉') && openingCoreText.includes('주변 바닥'));
  assert.equal(openingCoreText.includes('장비 외곽'), false);

  const wn189 = new JSDOM(await read('info/hospital-relocation-opening-cleaning-checklist/index.html')).window.document;
  assert.ok(wn189.querySelector('.info-prose table'));
  assert.equal(wn189.querySelectorAll('.info-prose a[href]').length, 3);
  const wn189Faq = [...wn189.querySelectorAll('script[type="application/ld+json"]')].map(n => JSON.parse(n.textContent)).find(d => d['@type'] === 'FAQPage');
  assert.ok(wn189Faq && wn189Faq.mainEntity.length >= 2);
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(wn189.querySelector('.info-prose').textContent, pattern, `wn-189 forbidden ${pattern}`);
  }
});

test('WON-DEV-14 P0-2: home, area/gangnam, clinic/plastic-surgery (강남 병원청소 업체·압구정역)', async () => {
  const home = new JSDOM(await read('index.html')).window.document;
  assert.ok(home.title.includes('강남 병원청소 업체') && home.title.includes('압구정역'));
  const heroFirstP = home.querySelector('.hero-body p').textContent;
  assert.ok(heroFirstP.includes('강남 병원청소 업체') && heroFirstP.includes('압구정역'));

  const gangnam = new JSDOM(await read('area/gangnam.html')).window.document;
  assert.ok(gangnam.title.includes('강남 병원청소 업체') && gangnam.title.includes('압구정역'));
  assert.ok(gangnam.querySelector('h1').textContent.includes('강남 병원청소 업체'));
  assert.ok(gangnam.querySelector('.content-lead').textContent.includes('압구정역'));
  const entityFacts = gangnam.querySelector('#gangnam-entity-facts');
  assert.ok(entityFacts && entityFacts.textContent.includes('010-8781-3412') && entityFacts.textContent.includes('제2022-0003호') && entityFacts.textContent.includes('병원과 사무실 총 110곳(2026-12-23 기준)'));
  assert.equal(gangnam.querySelectorAll('#gangnam-differentiators tbody tr').length, 5);
  assert.equal(gangnam.querySelectorAll('.content-faq').length, 16);

  const plastic = new JSDOM(await read('clinic/plastic-surgery.html')).window.document;
  const apg = plastic.querySelector('#apgujeong-plastic-surgery');
  assert.ok(apg && apg.querySelector('h2').textContent.includes('압구정역'));
  assert.equal(plastic.body.textContent.match(/병원과 사무실 총 110곳\(2026-12-23 기준\)/g)?.length, 1);
});

test('WON-DEV-14 P1-3~P1-5 & P2-6: seocho, korean-medicine, yeongdeungpo, internal-medicine, p1, wn-092, wn-187, home FAQ, p2, wn-190', async () => {
  const seocho = new JSDOM(await read('area/seocho.html')).window.document;
  assert.ok(seocho.title.includes('서초 피부과') && seocho.querySelector('h1').textContent.includes('서초 피부과'));

  const km = new JSDOM(await read('clinic/korean-medicine.html')).window.document;
  const kmLead = km.querySelector('.content-lead').textContent.trim();
  assert.ok(kmLead.length >= 40 && kmLead.length <= 65);
  assert.equal(km.querySelectorAll('#gangnam-korean-medicine-standards tbody tr').length, 5);
  assert.ok(km.querySelector('#korean-medicine-entity-facts'));
  assert.equal(km.querySelectorAll('.content-faq').length, 9);

  const ydp = new JSDOM(await read('area/yeongdeungpo.html')).window.document;
  assert.ok(ydp.querySelector('h1').textContent.includes('여의도역') && ydp.querySelector('h1').textContent.includes('국회의사당역'));
  assert.ok(ydp.querySelector('main').textContent.includes('수액실'));

  const im = new JSDOM(await read('clinic/internal-medicine.html')).window.document;
  const imSec = im.querySelector('#yeouido-yeongdeungpo-internal-care');
  assert.ok(imSec && imSec.textContent.includes('여의도') && imSec.textContent.includes('영등포') && imSec.textContent.includes('메디컬센터'));

  const p1 = new JSDOM(await read('p1-hospital-regular-cleaning.html')).window.document;
  assert.ok(p1.title.includes('복수 지점·통합 관리') && p1.title.includes('메디컬센터'));
  assert.ok(p1.querySelector('main').textContent.includes('영등포구 여의도'));
  assert.equal(p1.querySelectorAll('.faq-item').length, 9);
  assert.ok(p1.querySelector('#service-process').textContent.includes('회당 투입 인시') === false);
  assert.ok(p1.querySelector('#service-process').textContent.includes('전담 매니저 고정 배정과 결원 시 대체 투입 절차'));

  const wn092 = new JSDOM(await read('info/gangnam-dermatology-multi-branch/index.html')).window.document;
  assert.equal(wn092.title.includes('·다지점'), false);
  assert.ok(wn092.title.includes('다지점'));

  const wn187 = new JSDOM(await read('info/estimate-verification-checklist-7/index.html')).window.document;
  assert.ok(wn187.title.includes('비교') && wn187.title.includes('인시 단가'));
  assert.ok(wn187.body.textContent.includes('병원과 사무실 총 110곳(2026-12-23 기준)'));
  const wn187Graph = JSON.parse(wn187.querySelector('script[type="application/ld+json"]').textContent)['@graph'];
  assert.ok(wn187Graph.some(item => item['@type'] === 'Service'));

  const home = new JSDOM(await read('index.html')).window.document;
  const homeFaqText = [...home.querySelectorAll('.home-faq .content-faq')].map(n => n.textContent).join(' ');
  assert.doesNotMatch(homeFaqText, /사전에 보장하지 않|보장/);
  assert.ok(home.querySelector('.home-faq a[href="./info/gangnam-dermatology-multi-branch/"]'));

  const p2 = new JSDOM(await read('p2-why-specialist.html')).window.document;
  assert.equal(p2.querySelectorAll('#trust-evidence-table tbody tr').length, 5);
  const wn190 = new JSDOM(await read('info/building-hygiene-business-report-check/index.html')).window.document;
  assert.ok(wn190.querySelector('.info-prose table'));
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(wn190.querySelector('.info-prose').textContent, pattern, `wn-190 forbidden ${pattern}`);
  }
});
