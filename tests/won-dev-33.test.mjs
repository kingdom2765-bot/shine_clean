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
  /\bISO\b/,
  /1위|최고|인증/,
  /4대보험|재도급[ \t]*0[ \t]*%/,
  /생년월일|\d{6}-[1-4]\d{6}/,
  /병원 \d+곳|사무실 \d+곳|전체 \d+곳 중 \d+곳/,
  /15[ \t]*[~∼～–-][ \t]*20/,
];

test('WON-DEV-33: p4-change-guide contract termination direct answer, inspection omission response, and internal links', async () => {
  const html = await read('p4-change-guide.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html).window.document;

  const desc = doc.querySelector('meta[name="description"]')?.content || '';
  assert.ok(desc.length >= 80 && desc.length <= 160, `description length: ${desc.length}`);
  assert.ok(desc.includes('계약 해지·교체'));

  const heroText = doc.querySelector('.replacement-hero')?.textContent || '';
  for (const term of ['계약 해지·교체 핵심 직답', '자동 갱신', '해지 통보 기한', '서면·이메일', '보안 권한']) {
    assert.ok(heroText.includes(term), `p4 hero missing ${term}`);
  }

  const guide = doc.querySelector('#contract-termination-guide');
  assert.ok(guide, 'p4 missing #contract-termination-guide');
  assert.equal(guide.querySelectorAll('tbody tr').length, 4);
  assert.ok(guide.textContent.includes('법률 전문가'));

  const p4MainText = doc.querySelector('main').textContent;
  assert.ok(p4MainText.includes('현장 점검표'));
  assert.ok(p4MainText.includes('텍스트'));

  const requiredLinks = [
    './info/gangnam-obgyn-contract-review/',
    './info/songpa-korean-medicine-correction-clause/',
    './info/hospital-cleaning-direct-vs-franchise/',
    './info/seoul-six-districts-station-hospital-cleaning-switch-checklist/',
    './info/building-hygiene-business-report-check/',
    './p1-hospital-regular-cleaning.html#service-process',
    './p2-why-specialist.html#inspection-omission-standard',
    './guide/faq.html#contract-faq',
  ];
  for (const href of requiredLinks) {
    assert.ok(doc.querySelector(`main a[href="${href}"]`), `p4 missing link ${href}`);
  }

  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, 8);
  assert.ok(faqSchema.mainEntity.some(q => q.acceptedAnswer.text.includes('자동 갱신')));

  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(p4MainText, pattern, `p4 forbidden ${pattern}`);
  }
});

test('WON-DEV-33: p2-why-specialist text inspection omission standard and p4 internal links', async () => {
  const html = await read('p2-why-specialist.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html).window.document;

  const block = doc.querySelector('#inspection-omission-standard');
  assert.ok(block, 'p2 missing #inspection-omission-standard');
  assert.equal(block.querySelectorAll('tbody tr').length, 4);
  for (const term of ['작업 전', '작업 중', '작업 후 텍스트 검수', '누락', '현장 점검표', '직영 팀장']) {
    assert.ok(block.textContent.includes(term), `p2 inspection block missing ${term}`);
  }

  assert.equal(doc.querySelectorAll('#trust-evidence-table tbody tr').length, 5);

  const requiredLinks = [
    './p4-change-guide.html#contract-termination-guide',
    './p4-change-guide.html#handover-timeline',
    './p4-change-guide.html',
    './p1-hospital-regular-cleaning.html#service-process',
    './info/hospital-cleaning-direct-vs-franchise/',
  ];
  for (const href of requiredLinks) {
    assert.ok(doc.querySelector(`main a[href="${href}"]`), `p2 missing link ${href}`);
  }

  const p2MainText = doc.querySelector('main').textContent;
  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(p2MainText, pattern, `p2 forbidden ${pattern}`);
  }
});

test('WON-DEV-33: guide/faq contract direct answer, inspection omission coverage, and p4 deep links', async () => {
  const html = await read('guide/faq.html');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  const doc = new JSDOM(html).window.document;

  assert.equal(doc.querySelectorAll('details.content-faq').length, 14);
  const faqText = doc.querySelector('main').textContent;
  for (const term of ['자동 갱신', '해지 통보 기한', '서면·이메일', '보안 권한', '법률 전문가', '텍스트 현장 점검표', '검수']) {
    assert.ok(faqText.includes(term), `faq missing ${term}`);
  }

  const requiredLinks = [
    '../p4-change-guide.html#contract-termination-guide',
    '../p4-change-guide.html#handover-timeline',
    '../p4-change-guide.html#security-return-checklist',
    '../p4-change-guide.html#comparison-table',
    '../p4-change-guide.html#switch-signals',
    '../p2-why-specialist.html#inspection-omission-standard',
    '../info/gangnam-obgyn-contract-review/',
    '../info/hospital-cleaning-direct-vs-franchise/',
  ];
  for (const href of requiredLinks) {
    assert.ok(doc.querySelector(`main a[href="${href}"]`), `faq missing link ${href}`);
  }

  const faqSchema = [...doc.querySelectorAll('script[type="application/ld+json"]')]
    .map(n => JSON.parse(n.textContent))
    .find(d => d['@type'] === 'FAQPage');
  assert.equal(faqSchema?.mainEntity?.length, 14);
  assert.ok(faqSchema.mainEntity.some(q => q.acceptedAnswer.text.includes('자동 갱신') && q.acceptedAnswer.text.includes('서면·이메일')));
  assert.ok(faqSchema.mainEntity.some(q => q.acceptedAnswer.text.includes('텍스트 현장 점검표')));

  for (const pattern of forbiddenPatterns) {
    assert.doesNotMatch(faqText, pattern, `faq forbidden ${pattern}`);
  }
});
